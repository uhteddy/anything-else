import { SignJWT, jwtVerify } from 'jose';
import { GameError } from './errors';

export type StudentTokenClaims = {
  actor: 'student';
  gameId: string;
  playerId: string;
};

function getJwtSecret(override?: string): Uint8Array {
  const secret = override ?? process.env.SUPABASE_JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('SUPABASE_JWT_SECRET is required to sign/verify student tokens');
  }
  return new TextEncoder().encode(secret);
}

export async function signStudentToken(
  payload: { gameId: string; playerId: string },
  options?: { secret?: string; expiresIn?: string }
): Promise<string> {
  return new SignJWT({
    role: 'authenticated',
    actor: 'student',
    game_id: payload.gameId,
    player_id: payload.playerId,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.playerId)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(options?.expiresIn ?? '6h')
    .sign(getJwtSecret(options?.secret));
}

export async function verifyStudentToken(
  token: string,
  secret?: string
): Promise<StudentTokenClaims> {
  const secretKey = getJwtSecret(secret);
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
      audience: 'authenticated',
    });
    if (
      payload.actor !== 'student' ||
      typeof payload.game_id !== 'string' ||
      typeof payload.player_id !== 'string'
    ) {
      throw new GameError('UNAUTHORIZED', 'Invalid student token claims.', 401);
    }
    return {
      actor: 'student',
      gameId: payload.game_id,
      playerId: payload.player_id,
    };
  } catch (err) {
    if (err instanceof GameError) throw err;
    throw new GameError('UNAUTHORIZED', 'Invalid or expired student token.', 401);
  }
}
