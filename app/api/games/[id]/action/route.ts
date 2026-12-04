import { NextResponse } from 'next/server';
import { errorResponse, parseJson, requireInstructor } from '@/lib/api/http';
import {
  advancePhase,
  assignGroups,
  closeQuestion,
  endGame,
  gradeManually,
  openNextQuestion,
  removePlayer,
} from '@/lib/game/engine';
import { GameError } from '@/lib/game/errors';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const instructorId = await requireInstructor();
    const { id: gameId } = await params;
    const body = await parseJson(request);

    switch (body.type) {
      case 'assign_groups': {
        const game = await assignGroups(
          instructorId,
          gameId,
          body.groupSize !== undefined ? Number(body.groupSize) : undefined
        );
        return NextResponse.json({ game });
      }
      case 'start': {
        const game = await openNextQuestion(instructorId, gameId);
        return NextResponse.json({ game });
      }
      case 'close_question': {
        const game = await closeQuestion(instructorId, gameId);
        return NextResponse.json({ game });
      }
      case 'advance': {
        const game = await advancePhase(instructorId, gameId);
        return NextResponse.json({ game });
      }
      case 'manual_grade': {
        if (typeof body.isCorrect !== 'boolean') {
          throw new GameError('INVALID_INPUT', 'isCorrect must be a boolean.', 400);
        }
        if (
          body.accuracyScore !== undefined &&
          (typeof body.accuracyScore !== 'number' || !Number.isFinite(body.accuracyScore))
        ) {
          throw new GameError(
            'INVALID_INPUT',
            'accuracyScore must be a finite number between 0 and 1.',
            400
          );
        }
        const answer = await gradeManually(instructorId, gameId, String(body.answerId ?? ''), {
          isCorrect: body.isCorrect,
          accuracyScore: body.accuracyScore,
        });
        return NextResponse.json({ answer });
      }
      case 'remove_player': {
        await removePlayer(instructorId, gameId, String(body.playerId ?? ''));
        return NextResponse.json({ ok: true });
      }
      case 'end': {
        const game = await endGame(instructorId, gameId);
        return NextResponse.json({ game });
      }
      default:
        throw new GameError('INVALID_INPUT', 'Unknown game action type.', 400);
    }
  } catch (err) {
    return errorResponse(err);
  }
}
