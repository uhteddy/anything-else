import { after, NextResponse } from 'next/server';
import { errorResponse, parseJson, requireStudent } from '@/lib/api/http';
import { gradeAnswerWithJev, submitAnswer } from '@/lib/game/engine';
import { GameError } from '@/lib/game/errors';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const student = await requireStudent(request);
    const { id: gameId } = await params;
    if (student.gameId !== gameId) {
      throw new GameError('UNAUTHORIZED', 'Token does not match this game.', 403);
    }

    const body = await parseJson(request);
    if (typeof body.answerText !== 'string') {
      throw new GameError('INVALID_INPUT', 'Answer must be a string.', 400);
    }
    const { answer, autoClosed } = await submitAnswer(student, body.answerText);

    after(() => gradeAnswerWithJev(answer.id));

    return NextResponse.json({ answer, autoClosed }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
