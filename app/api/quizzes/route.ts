import { NextResponse } from 'next/server';
import { errorResponse, requireInstructor } from '@/lib/api/http';
import { createQuiz, listQuizzes } from '@/lib/game/quizzes';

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
    const body = await request.json();
    const quiz = await createQuiz(instructorId, {
      title: body?.title ?? '',
      questions: body?.questions ?? [],
    });
    return NextResponse.json({ quiz }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
