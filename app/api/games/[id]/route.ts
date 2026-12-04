import { NextResponse } from 'next/server';
import { errorResponse, resolveActor } from '@/lib/api/http';
import { getGameSnapshot } from '@/lib/game/engine';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const actor = await resolveActor(request);
    const { id } = await params;
    const snapshot = await getGameSnapshot(actor, id);
    return NextResponse.json(snapshot);
  } catch (err) {
    return errorResponse(err);
  }
}
