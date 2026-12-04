import { NextResponse } from 'next/server';
import { errorResponse, parseJson, requireInstructor } from '@/lib/api/http';
import {
  deleteQuestionSet,
  getQuestionSet,
  updateQuestionSet,
} from '@/lib/game/questionSets';
import type { QuestionSetQuestionInput } from '@/lib/game/types';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    const questionSet = await getQuestionSet(instructorId, id);
    return NextResponse.json({ questionSet });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    const body = await parseJson(request);
    const questionSet = await updateQuestionSet(instructorId, id, {
      title: body.title as string,
      questions: body.questions as QuestionSetQuestionInput[],
    });
    return NextResponse.json({ questionSet });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id } = await params;
    await deleteQuestionSet(instructorId, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
