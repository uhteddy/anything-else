import { NextResponse } from 'next/server';
import { errorResponse, parseJson } from '@/lib/api/http';
import { checkPin, joinGame } from '@/lib/game/engine';
import { GameError } from '@/lib/game/errors';

export async function POST(request: Request) {
  try {
    const body = await parseJson(request);
    if (typeof body.pin !== 'string') {
      throw new GameError('INVALID_INPUT', 'Game PIN must be a string.', 400);
    }
    if (body.username === undefined) {
      const check = await checkPin(body.pin);
      return NextResponse.json(check);
    }
    if (typeof body.username !== 'string') {
      throw new GameError('INVALID_INPUT', 'Username must be a string.', 400);
    }
    const joined = await joinGame(body.pin, body.username);
    return NextResponse.json(joined, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
