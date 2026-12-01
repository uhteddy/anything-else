import { NextResponse } from 'next/server';
import { errorResponse, requireInstructor } from '@/lib/api/http';
import { createGame } from '@/lib/game/engine';

export async function POST(request: Request) {
  try {
    const instructorId = await requireInstructor();
    const body = await request.json();
    const game = await createGame(
      instructorId,
      String(body?.questionSetId ?? ''),
      body?.groupSize !== undefined ? Number(body.groupSize) : 3
    );
    return NextResponse.json({ game }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
