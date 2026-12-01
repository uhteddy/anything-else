import { after, NextResponse } from 'next/server';
import { errorResponse, requireStudent } from '@/lib/api/http';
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

    const body = await request.json();
    const { answer, autoClosed } = await submitAnswer(student, String(body?.answerText ?? ''));

    after(() => gradeAnswerWithJev(answer.id));

    return NextResponse.json({ answer, autoClosed }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
