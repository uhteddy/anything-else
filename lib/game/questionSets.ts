import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { games, questions, questionSet } from '@/db/schema';
import { GameError } from './errors';
import type {
  QuestionSetQuestionInput,
  QuestionSetSummaryRow,
  QuestionSetWithQuestions,
} from './types';

function validateQuestionSetInput(title: unknown, items: unknown) {
  if (typeof title !== 'string') {
    throw new GameError('INVALID_INPUT', 'Question set title must be a string.', 400);
  }
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new GameError('INVALID_INPUT', 'Question set title cannot be empty.', 400);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
    throw new GameError('INVALID_INPUT', 'A question set must contain between 1 and 50 questions.', 400);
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

async function isQuestionSetLocked(questionSetId: string): Promise<boolean> {
  const [active] = await db
    .select({ id: games.id })
    .from(games)
    .where(and(eq(games.questionSetId, questionSetId), ne(games.phase, 'FINISHED')))
    .limit(1);
  return Boolean(active);
}

export async function listQuestionSets(instructorId: string): Promise<QuestionSetSummaryRow[]> {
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

export async function getQuestionSet(
  instructorId: string,
  questionSetId: string
): Promise<QuestionSetWithQuestions> {
  const [set] = await db
    .select()
    .from(questionSet)
    .where(and(eq(questionSet.id, questionSetId), eq(questionSet.instructorId, instructorId)))
    .limit(1);
  if (!set) throw new GameError('NOT_FOUND', 'Question set not found.', 404);

  const items = await db
    .select()
    .from(questions)
    .where(eq(questions.questionSetId, questionSetId))
    .orderBy(asc(questions.position));

  return {
    id: set.id,
    title: set.title,
    isLocked: await isQuestionSetLocked(questionSetId),
    questions: items.map((q) => ({
      id: q.id,
      question: q.question,
      correctAnswer: q.correctAnswer,
      timeLimitSeconds: q.timeLimitSeconds,
      position: q.position,
    })),
  };
}

export async function createQuestionSet(
  instructorId: string,
  input: { title: string; questions: QuestionSetQuestionInput[] }
): Promise<QuestionSetWithQuestions> {
  const { cleanTitle, normalized } = validateQuestionSetInput(input.title, input.questions);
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

export async function updateQuestionSet(
  instructorId: string,
  questionSetId: string,
  input: { title: string; questions: QuestionSetQuestionInput[] }
): Promise<QuestionSetWithQuestions> {
  const { cleanTitle, normalized } = validateQuestionSetInput(input.title, input.questions);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(questionSet)
      .where(and(eq(questionSet.id, questionSetId), eq(questionSet.instructorId, instructorId)))
      .limit(1);
    if (!existing) throw new GameError('NOT_FOUND', 'Question set not found.', 404);

    const [active] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.questionSetId, questionSetId), ne(games.phase, 'FINISHED')))
      .limit(1);
    if (active) {
      throw new GameError(
        'QUESTION_SET_LOCKED',
        'Cannot edit a question set while a live game is using it.',
        409
      );
    }

    await tx
      .update(questionSet)
      .set({ title: cleanTitle })
      .where(eq(questionSet.id, questionSetId));
    await tx.delete(questions).where(eq(questions.questionSetId, questionSetId));
    const inserted = await tx
      .insert(questions)
      .values(normalized.map((q) => ({ ...q, questionSetId })))
      .returning();

    return {
      id: questionSetId,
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

export async function deleteQuestionSet(
  instructorId: string,
  questionSetId: string
): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(questionSet)
      .where(and(eq(questionSet.id, questionSetId), eq(questionSet.instructorId, instructorId)))
      .limit(1);
    if (!existing) throw new GameError('NOT_FOUND', 'Question set not found.', 404);

    const [active] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.questionSetId, questionSetId), ne(games.phase, 'FINISHED')))
      .limit(1);
    if (active) {
      throw new GameError(
        'QUESTION_SET_LOCKED',
        'Cannot delete a question set while a live game is using it.',
        409
      );
    }

    await tx.delete(questionSet).where(eq(questionSet.id, questionSetId));
  });
}
