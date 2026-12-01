import { describe, expect, it } from 'vitest';
import { GROUP_COLORS } from '@/lib/game/constants';
import { GameError } from '@/lib/game/errors';
import { assignBalancedGroups } from '@/lib/game/grouping';
import { calculatePoints, isVerdictCorrect } from '@/lib/game/scoring';
import { canTransition } from '@/lib/game/stateMachine';
import { signStudentToken, verifyStudentToken } from '@/lib/game/token';

describe('Scoring (SRS 6.3, 7.1-7.2)', () => {
  it('applies 0.65 confidence threshold for verdict', () => {
    expect(isVerdictCorrect(0.649)).toBe(false);
    expect(isVerdictCorrect(0.65)).toBe(true);
    expect(isVerdictCorrect(1)).toBe(true);
  });

  it('matches SRS 7.2.2 worked examples', () => {
    expect(calculatePoints({ isCorrect: true, accuracyScore: 1, elapsedSeconds: 0, timeLimitSeconds: 60 })).toBe(1000);
    expect(calculatePoints({ isCorrect: true, accuracyScore: 1, elapsedSeconds: 60, timeLimitSeconds: 60 })).toBe(500);
    expect(calculatePoints({ isCorrect: true, accuracyScore: 0.8, elapsedSeconds: 30, timeLimitSeconds: 60 })).toBe(600);
  });

  it('returns 0 when incorrect and clamps out-of-range elapsed time or accuracy', () => {
    expect(calculatePoints({ isCorrect: false, accuracyScore: 1, elapsedSeconds: 0, timeLimitSeconds: 60 })).toBe(0);
    expect(calculatePoints({ isCorrect: true, accuracyScore: 1, elapsedSeconds: 90, timeLimitSeconds: 60 })).toBe(500);
    expect(calculatePoints({ isCorrect: true, accuracyScore: 1.5, elapsedSeconds: -5, timeLimitSeconds: 60 })).toBe(1000);
  });
});

describe('Balanced Grouping (SRS 4.4)', () => {
  it('distributes players so no two groups differ by more than 1 and assigns unique colors', () => {
    const players = Array.from({ length: 10 }, (_, i) => `p-${i}`);
    const result = assignBalancedGroups(players, 3, () => 0.5);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.groups).toHaveLength(4);
    const sizes = result.groups.map((g) => g.memberIds.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(10);

    const colors = new Set(result.groups.map((g) => g.color));
    expect(colors.size).toBe(4);
    expect(GROUP_COLORS).toHaveLength(12);
  });

  it('returns minimum group size when students exceed 12 groups (SRS 4.4.3)', () => {
    const players = Array.from({ length: 25 }, (_, i) => `p-${i}`);
    const result = assignBalancedGroups(players, 2);
    expect(result).toEqual({ ok: false, minGroupSize: 3 });
  });
});

describe('State Machine (SRS 3.4, 5.9)', () => {
  it('allows legal forward transitions and early finish', () => {
    expect(canTransition('LOBBY', 'GROUPING')).toBe(true);
    expect(canTransition('GROUPING', 'QUESTION_OPEN')).toBe(true);
    expect(canTransition('QUESTION_OPEN', 'QUESTION_CLOSED')).toBe(true);
    expect(canTransition('QUESTION_CLOSED', 'LEADERBOARD')).toBe(true);
    expect(canTransition('LEADERBOARD', 'QUESTION_OPEN')).toBe(true);
    expect(canTransition('LEADERBOARD', 'FINISHED')).toBe(true);
    expect(canTransition('LOBBY', 'FINISHED')).toBe(true);
  });

  it('rejects illegal transitions and transitions out of FINISHED', () => {
    expect(canTransition('LOBBY', 'QUESTION_OPEN')).toBe(false);
    expect(canTransition('QUESTION_OPEN', 'LEADERBOARD')).toBe(false);
    expect(canTransition('FINISHED', 'LOBBY')).toBe(false);
    expect(canTransition('FINISHED', 'FINISHED')).toBe(false);
  });
});

describe('Student Scoped JWT', () => {
  const secret = 'test-secret-key-with-at-least-32-characters-long';

  it('signs and verifies claims scoped to gameId and playerId', async () => {
    const token = await signStudentToken(
      { gameId: '11111111-1111-1111-1111-111111111111', playerId: '22222222-2222-2222-2222-222222222222' },
      { secret }
    );
    const claims = await verifyStudentToken(token, secret);
    expect(claims).toEqual({
      actor: 'student',
      gameId: '11111111-1111-1111-1111-111111111111',
      playerId: '22222222-2222-2222-2222-222222222222',
    });
  });

  it('rejects tampered or wrong-secret tokens', async () => {
    const token = await signStudentToken(
      { gameId: '11111111-1111-1111-1111-111111111111', playerId: '22222222-2222-2222-2222-222222222222' },
      { secret }
    );
    await expect(verifyStudentToken(token, 'wrong-secret-key-with-32-characters-min')).rejects.toThrow();
  });

  it('propagates a non-GameError when JWT secret is missing or too short', async () => {
    const token = await signStudentToken(
      { gameId: '11111111-1111-1111-1111-111111111111', playerId: '22222222-2222-2222-2222-222222222222' },
      { secret }
    );

    const shortErr = await verifyStudentToken(token, 'short').catch((e: unknown) => e);
    expect(shortErr).toBeInstanceOf(Error);
    expect(shortErr).not.toBeInstanceOf(GameError);

    const prev = process.env.SUPABASE_JWT_SECRET;
    delete process.env.SUPABASE_JWT_SECRET;
    try {
      const missingErr = await verifyStudentToken(token).catch((e: unknown) => e);
      expect(missingErr).toBeInstanceOf(Error);
      expect(missingErr).not.toBeInstanceOf(GameError);
    } finally {
      if (prev !== undefined) process.env.SUPABASE_JWT_SECRET = prev;
    }
  });
});
