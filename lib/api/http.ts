import { NextResponse } from 'next/server';
import { getClaims } from '@/lib/auth';
import { GameError } from '@/lib/game/errors';
import { verifyStudentToken, type StudentTokenClaims } from '@/lib/game/token';

export function errorResponse(err: unknown) {
  if (err instanceof GameError) {
    return NextResponse.json(
      { error: err.message, code: err.code, ...(err.details ?? {}) },
      { status: err.status }
    );
  }
  console.error(err);
  return NextResponse.json(
    { error: 'Internal server error', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}

export async function requireInstructor(): Promise<string> {
  const { data } = await getClaims();
  const sub = data?.claims?.sub;
  if (!sub || typeof sub !== 'string') {
    throw new GameError('UNAUTHORIZED', 'Instructor login required.', 401);
  }
  return sub;
}

export async function requireStudent(request: Request): Promise<StudentTokenClaims> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new GameError('UNAUTHORIZED', 'Missing student authorization token.', 401);
  }
  return verifyStudentToken(authHeader.slice(7).trim());
}

export async function resolveActor(
  request: Request
): Promise<{ actor: 'instructor'; instructorId: string } | StudentTokenClaims> {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return verifyStudentToken(authHeader.slice(7).trim());
  }
  const instructorId = await requireInstructor();
  return { actor: 'instructor', instructorId };
}
