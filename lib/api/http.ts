import { NextResponse } from 'next/server';
import { getClaims } from '@/lib/auth';
import { GameError } from '@/lib/game/errors';
import { verifyStudentToken, type StudentTokenClaims } from '@/lib/game/token';

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

export async function parseJson(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new GameError('INVALID_INPUT', 'Invalid JSON request body.', 400);
    }
    throw err;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GameError('INVALID_INPUT', 'Invalid JSON request body.', 400);
  }
  return parsed as Record<string, unknown>;
}

export function errorResponse(err: unknown) {
  if (err instanceof GameError) {
    return NextResponse.json(
      { error: err.message, code: err.code, ...(err.details ?? {}) },
      { status: err.status }
    );
  }
  if (getPgCode(err) === '22P02') {
    return NextResponse.json(
      { error: 'Invalid identifier format.', code: 'INVALID_INPUT' },
      { status: 400 }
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
  if (!sub || typeof sub !== 'string' || data?.claims?.actor === 'student') {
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
