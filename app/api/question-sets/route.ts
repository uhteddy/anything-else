import { NextResponse } from 'next/server';
import { errorResponse, parseJson, requireInstructor } from '@/lib/api/http';
import { createQuestionSet, listQuestionSets } from '@/lib/game/questionSets';
import type { QuestionSetQuestionInput } from '@/lib/game/types';

export async function GET() {
  try {
    const instructorId = await requireInstructor();
    const questionSets = await listQuestionSets(instructorId);
    return NextResponse.json({ questionSets });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const instructorId = await requireInstructor();
    const body = await parseJson(request);
    const questionSet = await createQuestionSet(instructorId, {
      title: body.title as string,
      questions: body.questions as QuestionSetQuestionInput[],
    });
    return NextResponse.json({ questionSet }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
