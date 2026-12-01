import { NextResponse } from 'next/server';
import { errorResponse, parseJson, requireInstructor } from '@/lib/api/http';
import { createQuiz, listQuizzes } from '@/lib/game/quizzes';
import type { QuizQuestionInput } from '@/lib/game/types';

export async function GET() {
  try {
    const instructorId = await requireInstructor();
    const quizzes = await listQuizzes(instructorId);
    return NextResponse.json({ quizzes });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const instructorId = await requireInstructor();
    const body = await parseJson(request);
    const quiz = await createQuiz(instructorId, {
      title: body.title as string,
      questions: body.questions as QuizQuestionInput[],
    });
    return NextResponse.json({ quiz }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
