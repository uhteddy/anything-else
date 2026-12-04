import { randomInt } from 'node:crypto';
import { and, asc, eq, inArray, lte, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { gameGroups, gamePlayers, games, groupAnswers, instructors, questions, questionSet } from '@/db/schema';
import { JEV_TIMEOUT_MS, MAX_GROUP_SIZE, MIN_GROUP_SIZE, type GamePhase } from './constants';
import { GameError } from './errors';
import { assignBalancedGroups } from './grouping';
import { getDefaultJevClient, isUsernameAppropriateWithJev, type JevClient } from './jev';
import { calculatePoints, isVerdictCorrect } from './scoring';
import { canTransition } from './stateMachine';
import { signStudentToken, type StudentTokenClaims } from './token';
import type {
  ActiveGameSummary,
  GameGroupRow,
  GamePlayerRow,
  GameRow,
  GameSnapshot,
  GroupAnswerRow,
} from './types';

type Actor = { actor: 'instructor'; instructorId: string } | StudentTokenClaims;

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

function toGameRow(g: typeof games.$inferSelect): GameRow {
  return {
    id: g.id,
    pin: g.pin,
    instructor_id: g.instructorId,
    question_set_id: g.questionSetId,
    group_size: g.groupSize,
    phase: g.phase,
    current_question_index: g.currentQuestionIndex,
    question_opened_at: g.questionOpenedAt ? g.questionOpenedAt.toISOString() : null,
    question_time_limit_seconds: g.questionTimeLimitSeconds,
    current_prompt: g.currentPrompt,
    revealed_answer: g.revealedAnswer,
    created_at: g.createdAt.toISOString(),
    finished_at: g.finishedAt ? g.finishedAt.toISOString() : null,
  };
}

function toGroupRow(g: typeof gameGroups.$inferSelect): GameGroupRow {
  return { id: g.id, game_id: g.gameId, color: g.color, total_points: g.totalPoints };
}

function toPlayerRow(p: typeof gamePlayers.$inferSelect): GamePlayerRow {
  return {
    id: p.id,
    game_id: p.gameId,
    group_id: p.groupId,
    username: p.username,
    created_at: p.createdAt.toISOString(),
  };
}

function toAnswerRow(a: typeof groupAnswers.$inferSelect): GroupAnswerRow {
  return {
    id: a.id,
    game_id: a.gameId,
    question_id: a.questionId,
    question_index: a.questionIndex,
    group_id: a.groupId,
    submitted_by_player_id: a.submittedByPlayerId,
    answer_text: a.answerText,
    elapsed_seconds: a.elapsedSeconds,
    grading_status: a.gradingStatus,
    confidence: a.confidence,
    accuracy_score: a.accuracyScore,
    is_correct: a.isCorrect,
    points: a.points,
    graded_by: a.gradedBy,
    submitted_at: a.submittedAt.toISOString(),
  };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockGameForInstructor(tx: Tx, instructorId: string, gameId: string) {
  const [game] = await tx
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.instructorId, instructorId)))
    .for('update');
  if (!game) throw new GameError('NOT_FOUND', 'Game not found.', 404);
  return game;
}

async function recalcGroupTotal(tx: Tx, groupId: string) {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${groupAnswers.points}), 0)::int` })
    .from(groupAnswers)
    .where(eq(groupAnswers.groupId, groupId));
  await tx
    .update(gameGroups)
    .set({ totalPoints: row?.total ?? 0 })
    .where(eq(gameGroups.id, groupId));
}

/** Deletes all student-related data (submitted answers and player rows) when games finish. */
async function purgeStudentData(tx: Tx, gameIds: string[]) {
  if (gameIds.length === 0) return;
  await tx.delete(groupAnswers).where(inArray(groupAnswers.gameId, gameIds));
  await tx.delete(gamePlayers).where(inArray(gamePlayers.gameId, gameIds));
}

export async function getActiveGame(instructorId: string): Promise<ActiveGameSummary | null> {
  const [row] = await db
    .select({
      id: games.id,
      pin: games.pin,
      phase: games.phase,
      questionSetId: games.questionSetId,
      questionSetTitle: questionSet.title,
      createdAt: games.createdAt,
      playerCount: sql<number>`count(distinct ${gamePlayers.id})::int`,
    })
    .from(games)
    .leftJoin(questionSet, eq(questionSet.id, games.questionSetId))
    .leftJoin(gamePlayers, eq(gamePlayers.gameId, games.id))
    .where(and(eq(games.instructorId, instructorId), ne(games.phase, 'FINISHED')))
    .groupBy(games.id, questionSet.title)
    .limit(1);

  if (!row) return null;
  return {
    id: row.id,
    pin: row.pin,
    phase: row.phase,
    questionSetId: row.questionSetId,
    questionSetTitle: row.questionSetTitle ?? 'Untitled Question Set',
    playerCount: row.playerCount,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createGame(
  instructorId: string,
  questionSetId: string,
  groupSize = 3
): Promise<GameRow> {
  if (!Number.isInteger(groupSize) || groupSize < MIN_GROUP_SIZE || groupSize > MAX_GROUP_SIZE) {
    throw new GameError('INVALID_INPUT', 'Group size must be between 2 and 6.', 400);
  }

  const [set] = await db
    .select()
    .from(questionSet)
    .where(and(eq(questionSet.id, questionSetId), eq(questionSet.instructorId, instructorId)))
    .limit(1);
  if (!set) throw new GameError('NOT_FOUND', 'Question set not found.', 404);

  const setQuestions = await db
    .select({ id: questions.id })
    .from(questions)
    .where(eq(questions.questionSetId, questionSetId))
    .limit(1);
  if (setQuestions.length === 0) {
    throw new GameError('INVALID_INPUT', 'Question set must have at least one question.', 400);
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
    try {
      return await db.transaction(async (tx) => {
        // Serialize concurrent createGame calls for the same instructor and enforce 1 active game.
        await tx
          .select({ id: instructors.id })
          .from(instructors)
          .where(eq(instructors.id, instructorId))
          .for('update');

        const finishedPrior = await tx
          .update(games)
          .set({ phase: 'FINISHED', finishedAt: new Date() })
          .where(and(eq(games.instructorId, instructorId), ne(games.phase, 'FINISHED')))
          .returning({ id: games.id });
        await purgeStudentData(
          tx,
          finishedPrior.map((g) => g.id)
        );

        const [created] = await tx
          .insert(games)
          .values({ pin, instructorId, questionSetId, groupSize, phase: 'LOBBY' })
          .returning();
        return toGameRow(created);
      });
    } catch (err) {
      if (getPgCode(err) === '23505') continue;
      throw err;
    }
  }
  throw new GameError('INVALID_INPUT', 'Unable to allocate unique game PIN. Try again.', 500);
}

export async function checkPin(pin: string): Promise<{ gameId: string; phase: GamePhase }> {
  const cleanPin = pin.trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    throw new GameError('INVALID_PIN', 'Game PIN must be 6 digits.', 400);
  }
  const [game] = await db
    .select({ id: games.id, phase: games.phase })
    .from(games)
    .where(and(eq(games.pin, cleanPin), ne(games.phase, 'FINISHED')))
    .limit(1);
  if (!game) {
    throw new GameError('INVALID_PIN', 'No active game found for that PIN.', 404);
  }
  return { gameId: game.id, phase: game.phase };
}

export async function joinGame(
  pin: string,
  rawUsername: string,
  jevClient: JevClient = getDefaultJevClient()
) {
  const cleanPin = pin.trim();
  const username = rawUsername.trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    throw new GameError('INVALID_PIN', 'Game PIN must be 6 digits.', 400);
  }
  if (username.length < 2 || username.length > 24) {
    throw new GameError('INVALID_INPUT', 'Username must be between 2 and 24 characters.', 400);
  }

  // Pre-check LOBBY joins against Jev outside the DB lock so network latency never holds FOR UPDATE.
  const [preview] = await db
    .select({ id: games.id, phase: games.phase })
    .from(games)
    .where(and(eq(games.pin, cleanPin), ne(games.phase, 'FINISHED')))
    .limit(1);
  if (!preview) {
    throw new GameError('INVALID_PIN', 'No active game found for that PIN.', 404);
  }

  if (preview.phase === 'LOBBY') {
    const existingRows = await db
      .select({ username: gamePlayers.username })
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, preview.id));
    const existingUsernames = existingRows.map((r) => r.username);
    if (existingUsernames.some((u) => u.toLowerCase() === username.toLowerCase())) {
      throw new GameError('USERNAME_TAKEN', 'That username is already taken in this game.', 409);
    }

    const appropriate = await isUsernameAppropriateWithJev(
      { username, existingUsernames },
      jevClient
    );
    if (!appropriate) {
      throw new GameError(
        'INAPPROPRIATE_USERNAME',
        'Please choose a school-appropriate nickname.',
        400
      );
    }
  }

  const result = await db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(games)
      .where(and(eq(games.pin, cleanPin), ne(games.phase, 'FINISHED')))
      .for('update');
    if (!game) {
      throw new GameError('INVALID_PIN', 'No active game found for that PIN.', 404);
    }

    if (game.phase === 'LOBBY') {
      try {
        const [player] = await tx
          .insert(gamePlayers)
          .values({ gameId: game.id, username })
          .returning();
        return { game, player };
      } catch (err) {
        if (getPgCode(err) === '23505') {
          throw new GameError('USERNAME_TAKEN', 'That username is already taken in this game.', 409);
        }
        throw err;
      }
    }

    // Active game past LOBBY -> support seamless Rejoin by PIN + username (Req 10.3)
    const [existing] = await tx
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, game.id), sql`lower(${gamePlayers.username}) = lower(${username})`))
      .limit(1);

    if (!existing) {
      throw new GameError('GAME_NOT_IN_LOBBY', 'This game has already started.', 409);
    }
    return { game, player: existing };
  });

  const token = await signStudentToken({
    gameId: result.game.id,
    playerId: result.player.id,
  });

  return {
    gameId: result.game.id,
    playerId: result.player.id,
    groupId: result.player.groupId,
    pin: result.game.pin,
    username: result.player.username,
    token,
  };
}

export async function removePlayer(instructorId: string, gameId: string, playerId: string) {
  await db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (game.phase !== 'LOBBY') {
      throw new GameError('INVALID_TRANSITION', 'Players can only be removed in the lobby.', 409);
    }
    await tx
      .delete(gamePlayers)
      .where(and(eq(gamePlayers.id, playerId), eq(gamePlayers.gameId, gameId)));
  });
}

export async function assignGroups(
  instructorId: string,
  gameId: string,
  newGroupSize?: number
): Promise<GameRow> {
  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (!canTransition(game.phase, 'GROUPING')) {
      throw new GameError('INVALID_TRANSITION', 'Groups can only be assigned from the lobby.', 409);
    }

    const groupSize = newGroupSize ?? game.groupSize;
    if (!Number.isInteger(groupSize) || groupSize < MIN_GROUP_SIZE || groupSize > MAX_GROUP_SIZE) {
      throw new GameError('INVALID_INPUT', 'Group size must be between 2 and 6.', 400);
    }

    const players = await tx
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameId))
      .orderBy(asc(gamePlayers.createdAt));

    if (players.length === 0) {
      throw new GameError('NO_PLAYERS', 'At least one student must join before assigning groups.', 400);
    }

    const assignment = assignBalancedGroups(
      players.map((p) => p.id),
      groupSize
    );
    if (!assignment.ok) {
      throw new GameError(
        'GROUP_LIMIT_EXCEEDED',
        `Too many groups (max 12). Increase group size to at least ${assignment.minGroupSize}.`,
        400,
        { minGroupSize: assignment.minGroupSize }
      );
    }

    await tx.delete(gameGroups).where(eq(gameGroups.gameId, gameId));

    for (const grp of assignment.groups) {
      const [insertedGroup] = await tx
        .insert(gameGroups)
        .values({ gameId, color: grp.color, totalPoints: 0 })
        .returning();

      for (const memberId of grp.memberIds) {
        await tx
          .update(gamePlayers)
          .set({ groupId: insertedGroup.id })
          .where(eq(gamePlayers.id, memberId));
      }
    }

    const [updated] = await tx
      .update(games)
      .set({ groupSize, phase: 'GROUPING' })
      .where(eq(games.id, gameId))
      .returning();

    return toGameRow(updated);
  });
}

export async function openNextQuestion(instructorId: string, gameId: string): Promise<GameRow> {
  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (!canTransition(game.phase, 'QUESTION_OPEN')) {
      throw new GameError('INVALID_TRANSITION', `Cannot open question from phase ${game.phase}.`, 409);
    }
    if (!game.questionSetId) {
      throw new GameError('NOT_FOUND', 'Question set no longer available.', 404);
    }

    const nextIndex = game.phase === 'GROUPING' ? 0 : game.currentQuestionIndex + 1;
    const setQuestions = await tx
      .select()
      .from(questions)
      .where(eq(questions.questionSetId, game.questionSetId))
      .orderBy(asc(questions.position));

    const nextQuestion = setQuestions[nextIndex];
    if (!nextQuestion) {
      const [finished] = await tx
        .update(games)
        .set({ phase: 'FINISHED', finishedAt: new Date() })
        .where(eq(games.id, gameId))
        .returning();
      await purgeStudentData(tx, [gameId]);
      return toGameRow(finished);
    }

    const [updated] = await tx
      .update(games)
      .set({
        phase: 'QUESTION_OPEN',
        currentQuestionIndex: nextIndex,
        questionOpenedAt: new Date(),
        questionTimeLimitSeconds: nextQuestion.timeLimitSeconds,
        currentPrompt: nextQuestion.question,
        revealedAnswer: null,
      })
      .where(eq(games.id, gameId))
      .returning();

    return toGameRow(updated);
  });
}

export async function submitAnswer(student: StudentTokenClaims, rawText: string) {
  const answerText = rawText.trim();
  if (!answerText) {
    throw new GameError('INVALID_INPUT', 'Answer cannot be empty.', 400);
  }

  const result = await db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(games)
      .where(eq(games.id, student.gameId))
      .for('update');
    if (!game) throw new GameError('NOT_FOUND', 'Game not found.', 404);
    if (game.phase === 'FINISHED') {
      throw new GameError('GAME_FINISHED', 'This game has already finished.', 403);
    }
    if (game.phase !== 'QUESTION_OPEN' || !game.questionOpenedAt || !game.questionTimeLimitSeconds) {
      throw new GameError('QUESTION_CLOSED', 'This question is not accepting answers.', 409);
    }

    const [player] = await tx
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.id, student.playerId), eq(gamePlayers.gameId, game.id)))
      .limit(1);
    if (!player || !player.groupId) {
      throw new GameError('UNAUTHORIZED', 'You are not assigned to a group in this game.', 403);
    }

    const setQuestions = game.questionSetId
      ? await tx
          .select()
          .from(questions)
          .where(eq(questions.questionSetId, game.questionSetId))
          .orderBy(asc(questions.position))
      : [];
    const currentQuestion = setQuestions[game.currentQuestionIndex];
    if (!currentQuestion) {
      throw new GameError('NOT_FOUND', 'Current question not found.', 404);
    }

    const elapsedSeconds = (Date.now() - game.questionOpenedAt.getTime()) / 1000;
    if (elapsedSeconds > game.questionTimeLimitSeconds) {
      await tx
        .update(games)
        .set({ phase: 'QUESTION_CLOSED', revealedAnswer: currentQuestion.correctAnswer })
        .where(eq(games.id, game.id));
      return { expired: true as const };
    }

    let inserted: typeof groupAnswers.$inferSelect;
    try {
      const [row] = await tx
        .insert(groupAnswers)
        .values({
          gameId: game.id,
          questionId: currentQuestion.id,
          questionIndex: game.currentQuestionIndex,
          groupId: player.groupId,
          submittedByPlayerId: player.id,
          answerText,
          elapsedSeconds: Math.max(0, Math.min(elapsedSeconds, game.questionTimeLimitSeconds)),
          gradingStatus: 'PENDING',
        })
        .returning();
      inserted = row;
    } catch (err) {
      if (getPgCode(err) === '23505') {
        throw new GameError('ALREADY_ANSWERED', 'Your group has already submitted an answer.', 409);
      }
      throw err;
    }

    const [{ count: groupCount }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(gameGroups)
      .where(eq(gameGroups.gameId, game.id));

    const [{ count: answerCount }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(groupAnswers)
      .where(
        and(
          eq(groupAnswers.gameId, game.id),
          eq(groupAnswers.questionIndex, game.currentQuestionIndex)
        )
      );

    let autoClosed = false;
    if (groupCount > 0 && answerCount >= groupCount) {
      await tx
        .update(games)
        .set({ phase: 'QUESTION_CLOSED', revealedAnswer: currentQuestion.correctAnswer })
        .where(eq(games.id, game.id));
      autoClosed = true;
    }

    return {
      expired: false as const,
      answer: toAnswerRow(inserted),
      autoClosed,
    };
  });

  if (result.expired) {
    throw new GameError('QUESTION_CLOSED', 'Time is up for this question.', 409);
  }

  return {
    answer: result.answer,
    autoClosed: result.autoClosed,
  };
}

export async function gradeAnswerWithJev(
  answerId: string,
  jevClient: JevClient = getDefaultJevClient()
): Promise<void> {
  const [context] = await db
    .select({
      answer: groupAnswers,
      question: questions,
      gamePhase: games.phase,
    })
    .from(groupAnswers)
    .innerJoin(games, eq(games.id, groupAnswers.gameId))
    .leftJoin(questions, eq(questions.id, groupAnswers.questionId))
    .where(eq(groupAnswers.id, answerId))
    .limit(1);

  if (
    !context ||
    context.gamePhase === 'FINISHED' ||
    context.answer.gradingStatus !== 'PENDING' ||
    !context.question
  ) {
    return;
  }

  try {
    const evaluation = await jevClient.evaluate({
      prompt: context.question.question,
      referenceAnswer: context.question.correctAnswer,
      studentAnswer: context.answer.answerText,
    });

    const isCorrect = isVerdictCorrect(evaluation.confidence);
    const points = calculatePoints({
      isCorrect,
      accuracyScore: evaluation.accuracyScore,
      elapsedSeconds: context.answer.elapsedSeconds,
      timeLimitSeconds: context.question.timeLimitSeconds,
    });

    await db.transaction(async (tx) => {
      const [game] = await tx
        .select({ id: games.id, phase: games.phase })
        .from(games)
        .where(eq(games.id, context.answer.gameId))
        .for('update');
      if (!game || game.phase === 'FINISHED') return;

      const [fresh] = await tx
        .select()
        .from(groupAnswers)
        .where(eq(groupAnswers.id, answerId))
        .for('update');
      if (!fresh || fresh.gradedBy === 'INSTRUCTOR') return;

      await tx
        .update(groupAnswers)
        .set({
          gradingStatus: 'GRADED',
          gradedBy: 'JEV',
          confidence: evaluation.confidence,
          accuracyScore: evaluation.accuracyScore,
          isCorrect,
          points,
        })
        .where(eq(groupAnswers.id, answerId));

      await recalcGroupTotal(tx, fresh.groupId);
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[Jev] Grading failed; falling back to manual grading:', err);
    }
    await db.transaction(async (tx) => {
      const [game] = await tx
        .select({ id: games.id, phase: games.phase })
        .from(games)
        .where(eq(games.id, context.answer.gameId))
        .for('update');
      if (!game || game.phase === 'FINISHED') return;

      await tx
        .update(groupAnswers)
        .set({ gradingStatus: 'NEEDS_MANUAL' })
        .where(and(eq(groupAnswers.id, answerId), eq(groupAnswers.gradingStatus, 'PENDING')));
    });
  }
}

export async function closeQuestion(instructorId: string, gameId: string): Promise<GameRow> {
  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (game.phase === 'QUESTION_CLOSED') {
      return toGameRow(game);
    }
    if (!canTransition(game.phase, 'QUESTION_CLOSED')) {
      throw new GameError('INVALID_TRANSITION', `Cannot close question from phase ${game.phase}.`, 409);
    }

    let revealedAnswer = game.revealedAnswer;
    if (game.questionSetId) {
      const setQuestions = await tx
        .select()
        .from(questions)
        .where(eq(questions.questionSetId, game.questionSetId))
        .orderBy(asc(questions.position));
      revealedAnswer = setQuestions[game.currentQuestionIndex]?.correctAnswer ?? null;
    }

    const cutoff = new Date(Date.now() - JEV_TIMEOUT_MS);
    await tx
      .update(groupAnswers)
      .set({ gradingStatus: 'NEEDS_MANUAL' })
      .where(
        and(
          eq(groupAnswers.gameId, gameId),
          eq(groupAnswers.questionIndex, game.currentQuestionIndex),
          eq(groupAnswers.gradingStatus, 'PENDING'),
          lte(groupAnswers.submittedAt, cutoff)
        )
      );

    const [updated] = await tx
      .update(games)
      .set({ phase: 'QUESTION_CLOSED', revealedAnswer })
      .where(eq(games.id, gameId))
      .returning();

    return toGameRow(updated);
  });
}

export async function gradeManually(
  instructorId: string,
  gameId: string,
  answerId: string,
  input: { isCorrect: boolean; accuracyScore?: number }
): Promise<GroupAnswerRow> {
  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (game.phase === 'FINISHED') {
      throw new GameError('GAME_FINISHED', 'Cannot change grades after the game finishes.', 409);
    }

    const [existing] = await tx
      .select()
      .from(groupAnswers)
      .where(and(eq(groupAnswers.id, answerId), eq(groupAnswers.gameId, gameId)))
      .for('update');
    if (!existing) throw new GameError('NOT_FOUND', 'Group answer not found.', 404);

    let timeLimitSeconds = game.questionTimeLimitSeconds ?? 30;
    if (existing.questionId) {
      const [q] = await tx
        .select({ timeLimitSeconds: questions.timeLimitSeconds })
        .from(questions)
        .where(eq(questions.id, existing.questionId))
        .limit(1);
      if (q) timeLimitSeconds = q.timeLimitSeconds;
    }

    const accuracy = Math.min(
      1,
      Math.max(0, input.accuracyScore ?? (input.isCorrect ? 1 : 0))
    );
    const points = calculatePoints({
      isCorrect: input.isCorrect,
      accuracyScore: accuracy,
      elapsedSeconds: existing.elapsedSeconds,
      timeLimitSeconds,
    });

    const [updated] = await tx
      .update(groupAnswers)
      .set({
        gradingStatus: 'GRADED',
        gradedBy: 'INSTRUCTOR',
        isCorrect: input.isCorrect,
        accuracyScore: accuracy,
        points,
      })
      .where(eq(groupAnswers.id, answerId))
      .returning();

    await recalcGroupTotal(tx, existing.groupId);
    return toAnswerRow(updated);
  });
}

export async function advancePhase(instructorId: string, gameId: string): Promise<GameRow> {
  const [current] = await db
    .select({ phase: games.phase })
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.instructorId, instructorId)))
    .limit(1);
  if (!current) throw new GameError('NOT_FOUND', 'Game not found.', 404);

  if (current.phase === 'LEADERBOARD') {
    return openNextQuestion(instructorId, gameId);
  }

  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (game.phase !== 'QUESTION_CLOSED') {
      throw new GameError('INVALID_TRANSITION', `Cannot advance from phase ${game.phase}.`, 409);
    }

    const ungraded = await tx
      .select({ id: groupAnswers.id })
      .from(groupAnswers)
      .where(
        and(
          eq(groupAnswers.gameId, gameId),
          eq(groupAnswers.questionIndex, game.currentQuestionIndex),
          ne(groupAnswers.gradingStatus, 'GRADED')
        )
      )
      .limit(1);

    if (ungraded.length > 0) {
      throw new GameError(
        'UNGRADED_ANSWERS',
        'Grade all remaining group answers before showing the leaderboard.',
        409
      );
    }

    const [updated] = await tx
      .update(games)
      .set({ phase: 'LEADERBOARD' })
      .where(eq(games.id, gameId))
      .returning();

    return toGameRow(updated);
  });
}

export async function endGame(instructorId: string, gameId: string): Promise<GameRow> {
  return db.transaction(async (tx) => {
    const game = await lockGameForInstructor(tx, instructorId, gameId);
    if (game.phase === 'FINISHED') {
      await purgeStudentData(tx, [gameId]);
      return toGameRow(game);
    }

    const [updated] = await tx
      .update(games)
      .set({ phase: 'FINISHED', finishedAt: new Date() })
      .where(eq(games.id, gameId))
      .returning();
    await purgeStudentData(tx, [gameId]);
    return toGameRow(updated);
  });
}

export async function getGameSnapshot(actor: Actor, gameId: string): Promise<GameSnapshot> {
  if (actor.actor === 'student' && actor.gameId !== gameId) {
    throw new GameError('UNAUTHORIZED', 'Token is not authorized for this game.', 403);
  }

  const [game] = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
  if (!game) throw new GameError('NOT_FOUND', 'Game not found.', 404);
  if (actor.actor === 'instructor' && game.instructorId !== actor.instructorId) {
    throw new GameError('UNAUTHORIZED', 'You do not own this game.', 403);
  }

  const [groups, players, answers, totalRow] = await Promise.all([
    db.select().from(gameGroups).where(eq(gameGroups.gameId, gameId)).orderBy(asc(gameGroups.color)),
    db.select().from(gamePlayers).where(eq(gamePlayers.gameId, gameId)).orderBy(asc(gamePlayers.createdAt)),
    db.select().from(groupAnswers).where(eq(groupAnswers.gameId, gameId)).orderBy(asc(groupAnswers.submittedAt)),
    game.questionSetId
      ? db.select({ count: sql<number>`count(*)::int` }).from(questions).where(eq(questions.questionSetId, game.questionSetId))
      : Promise.resolve([{ count: 0 }]),
  ]);

  return {
    game: toGameRow(game),
    groups: groups.map(toGroupRow),
    players: players.map(toPlayerRow),
    answers: answers.map(toAnswerRow),
    totalQuestions: totalRow[0]?.count ?? 0,
    serverNow: Date.now(),
  };
}
