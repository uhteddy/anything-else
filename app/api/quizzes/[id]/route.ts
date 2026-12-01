import { NextResponse } from 'next/server';
import { errorResponse, requireInstructor } from '@/lib/api/http';
import { deleteQuiz, getQuiz, updateQuiz } from '@/lib/game/quizzes';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    const quiz = await getQuiz(instructorId, id);
    return NextResponse.json({ quiz });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    const body = await request.json();
    const quiz = await updateQuiz(instructorId, id, {
      title: body?.title ?? '',
      questions: body?.questions ?? [],
    });
    return NextResponse.json({ quiz });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    await deleteQuiz(instructorId, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
