import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { games, questions, questionSet } from '@/db/schema';
import { GameError } from './errors';
import type { QuizQuestionInput, QuizSummaryRow, QuizWithQuestions } from './types';

function validateQuizInput(title: unknown, items: unknown) {
  if (typeof title !== 'string') {
    throw new GameError('INVALID_INPUT', 'Quiz title must be a string.', 400);
  }
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new GameError('INVALID_INPUT', 'Quiz title cannot be empty.', 400);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
    throw new GameError('INVALID_INPUT', 'A quiz must contain between 1 and 50 questions.', 400);
  }
  const normalized = items.map((q, idx) => {
    if (
      !q ||
      typeof q !== 'object' ||
      typeof (q as { question?: unknown }).question !== 'string' ||
      typeof (q as { correctAnswer?: unknown }).correctAnswer !== 'string'
    ) {
      throw new GameError(
        'INVALID_INPUT',
        `Question ${idx + 1} must include string prompt and reference answer.`,
        400
      );
    }
    const item = q as { question: string; correctAnswer: string; timeLimitSeconds?: unknown };
    const prompt = item.question.trim();
    const answer = item.correctAnswer.trim();
    const limit = item.timeLimitSeconds ?? 30;
    if (!prompt) {
      throw new GameError('INVALID_INPUT', `Question ${idx + 1} prompt cannot be empty.`, 400);
    }
    if (!answer) {
      throw new GameError('INVALID_INPUT', `Question ${idx + 1} reference answer cannot be empty.`, 400);
    }
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 30 || limit > 300) {
      throw new GameError('INVALID_INPUT', `Question ${idx + 1} time limit must be 30–300 seconds.`, 400);
    }
    return { question: prompt, correctAnswer: answer, timeLimitSeconds: limit, position: idx };
  });
  return { cleanTitle, normalized };
}

async function isQuizLocked(quizId: string): Promise<boolean> {
  const [active] = await db
    .select({ id: games.id })
    .from(games)
    .where(and(eq(games.questionSetId, quizId), ne(games.phase, 'FINISHED')))
    .limit(1);
  return Boolean(active);
}

export async function listQuizzes(instructorId: string): Promise<QuizSummaryRow[]> {
  const rows = await db
    .select({
      id: questionSet.id,
      title: questionSet.title,
      createdAt: questionSet.createdAt,
      questionCount: sql<number>`count(distinct ${questions.id})::int`,
      activeGameCount: sql<number>`count(distinct case when ${games.phase} <> 'FINISHED' then ${games.id} end)::int`,
    })
    .from(questionSet)
    .leftJoin(questions, eq(questions.questionSetId, questionSet.id))
    .leftJoin(games, eq(games.questionSetId, questionSet.id))
    .where(eq(questionSet.instructorId, instructorId))
    .groupBy(questionSet.id)
    .orderBy(desc(questionSet.createdAt));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    questionCount: r.questionCount,
    isLocked: r.activeGameCount > 0,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getQuiz(instructorId: string, quizId: string): Promise<QuizWithQuestions> {
  const [set] = await db
    .select()
    .from(questionSet)
    .where(and(eq(questionSet.id, quizId), eq(questionSet.instructorId, instructorId)))
    .limit(1);
  if (!set) throw new GameError('NOT_FOUND', 'Quiz not found.', 404);

  const items = await db
    .select()
    .from(questions)
    .where(eq(questions.questionSetId, quizId))
    .orderBy(asc(questions.position));

  return {
    id: set.id,
    title: set.title,
    isLocked: await isQuizLocked(quizId),
    questions: items.map((q) => ({
      id: q.id,
      question: q.question,
      correctAnswer: q.correctAnswer,
      timeLimitSeconds: q.timeLimitSeconds,
      position: q.position,
    })),
  };
}

export async function createQuiz(
  instructorId: string,
  input: { title: string; questions: QuizQuestionInput[] }
): Promise<QuizWithQuestions> {
  const { cleanTitle, normalized } = validateQuizInput(input.title, input.questions);
  return db.transaction(async (tx) => {
    const [set] = await tx
      .insert(questionSet)
      .values({ instructorId, title: cleanTitle })
      .returning();

    const inserted = await tx
      .insert(questions)
      .values(normalized.map((q) => ({ ...q, questionSetId: set.id })))
      .returning();

    return {
      id: set.id,
      title: set.title,
      isLocked: false,
      questions: inserted.map((q) => ({
        id: q.id,
        question: q.question,
        correctAnswer: q.correctAnswer,
        timeLimitSeconds: q.timeLimitSeconds,
        position: q.position,
      })),
    };
  });
}

export async function updateQuiz(
  instructorId: string,
  quizId: string,
  input: { title: string; questions: QuizQuestionInput[] }
): Promise<QuizWithQuestions> {
  const { cleanTitle, normalized } = validateQuizInput(input.title, input.questions);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(questionSet)
      .where(and(eq(questionSet.id, quizId), eq(questionSet.instructorId, instructorId)))
      .limit(1);
    if (!existing) throw new GameError('NOT_FOUND', 'Quiz not found.', 404);

    const [active] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.questionSetId, quizId), ne(games.phase, 'FINISHED')))
      .limit(1);
    if (active) {
      throw new GameError('QUIZ_LOCKED', 'Cannot edit a quiz while a live game is using it.', 409);
    }

    await tx.update(questionSet).set({ title: cleanTitle }).where(eq(questionSet.id, quizId));
    await tx.delete(questions).where(eq(questions.questionSetId, quizId));
    const inserted = await tx
      .insert(questions)
      .values(normalized.map((q) => ({ ...q, questionSetId: quizId })))
      .returning();

    return {
      id: quizId,
      title: cleanTitle,
      isLocked: false,
      questions: inserted.map((q) => ({
        id: q.id,
        question: q.question,
        correctAnswer: q.correctAnswer,
        timeLimitSeconds: q.timeLimitSeconds,
        position: q.position,
      })),
    };
  });
}

export async function deleteQuiz(instructorId: string, quizId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(questionSet)
      .where(and(eq(questionSet.id, quizId), eq(questionSet.instructorId, instructorId)))
      .limit(1);
    if (!existing) throw new GameError('NOT_FOUND', 'Quiz not found.', 404);

    const [active] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.questionSetId, quizId), ne(games.phase, 'FINISHED')))
      .limit(1);
    if (active) {
      throw new GameError('QUIZ_LOCKED', 'Cannot delete a quiz while a live game is using it.', 409);
    }

    await tx.delete(questionSet).where(eq(questionSet.id, quizId));
  });
}
