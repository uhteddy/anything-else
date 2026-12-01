import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/api/http';
import { checkPin, joinGame } from '@/lib/game/engine';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const pin = String(body?.pin ?? '');
    if (body?.username === undefined) {
      const check = await checkPin(pin);
      return NextResponse.json(check);
    }
    const joined = await joinGame(pin, String(body.username));
    return NextResponse.json(joined, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
