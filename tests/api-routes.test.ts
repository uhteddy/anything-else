import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { POST as joinRoute } from '@/app/api/games/join/route';
import { GET as getGameRoute } from '@/app/api/games/[id]/route';
import { POST as submitAnswerRoute } from '@/app/api/games/[id]/answers/route';
import { assignGroups, createGame, openNextQuestion } from '@/lib/game/engine';
import { createQuiz } from '@/lib/game/quizzes';

const afterCallbacks: Array<() => Promise<void> | void> = [];
vi.mock('next/server', async () => {
  const actual = await vi.importActual<typeof import('next/server')>('next/server');
  return {
    ...actual,
    after: (cb: () => Promise<void> | void) => {
      afterCallbacks.push(cb);
    },
  };
});

describe('Game HTTP Route Handlers', () => {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PRIVATE_SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
  const createdUsers: string[] = [];

  afterAll(async () => {
    await Promise.all(createdUsers.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('validates PIN, issues student JWT, serves snapshot, and accepts answer submission', async () => {
    const { data } = await admin.auth.admin.createUser({
      email: `api-${Date.now()}@example.com`,
      password: 'StrongPassword123!',
      email_confirm: true,
    });
    const instructorId = data.user!.id;
    createdUsers.push(instructorId);

    const quiz = await createQuiz(instructorId, {
      title: 'API Quiz',
      questions: [{ question: 'Capital of France?', correctAnswer: 'Paris', timeLimitSeconds: 45 }],
    });
    const game = await createGame(instructorId, quiz.id, 2);

    // 1. Invalid PIN returns 404
    const badPinRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: JSON.stringify({ pin: '999999' }),
      })
    );
    expect(badPinRes.status).toBe(404);

    // 2. Valid PIN check returns 200
    const pinCheckRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: JSON.stringify({ pin: game.pin }),
      })
    );
    expect(pinCheckRes.status).toBe(200);

    // 3. Join returns 201 + JWT token
    const joinRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: JSON.stringify({ pin: game.pin, username: 'Sam' }),
      })
    );
    expect(joinRes.status).toBe(201);
    const { token } = await joinRes.json();
    expect(typeof token).toBe('string');

    // 4. Snapshot succeeds with Bearer JWT
    const snapRes = await getGameRoute(
      new Request(`http://localhost/api/games/${game.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(snapRes.status).toBe(200);
    const snap = await snapRes.json();
    expect(snap.game.pin).toBe(game.pin);

    // 5. Assign groups + open Q1 -> submit answer returns 201 and queues after() grading
    await assignGroups(instructorId, game.id);
    await openNextQuestion(instructorId, game.id);
    afterCallbacks.length = 0;

    const ansRes = await submitAnswerRoute(
      new Request(`http://localhost/api/games/${game.id}/answers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ answerText: 'Paris' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(ansRes.status).toBe(201);
    expect(afterCallbacks).toHaveLength(1);
    await afterCallbacks[0]();
  });
});
