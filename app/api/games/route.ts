import { NextResponse } from 'next/server';
import { errorResponse, parseJson, requireInstructor } from '@/lib/api/http';
import { createGame, getActiveGame } from '@/lib/game/engine';

export async function GET() {
  try {
    const instructorId = await requireInstructor();
    const game = await getActiveGame(instructorId);
    return NextResponse.json({ game });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const instructorId = await requireInstructor();
    const body = await parseJson(request);
    const game = await createGame(
      instructorId,
      String(body.questionSetId ?? ''),
      body.groupSize !== undefined ? Number(body.groupSize) : 3
    );
    return NextResponse.json({ game }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
