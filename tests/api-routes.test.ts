import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as actionRoute } from '@/app/api/games/[id]/action/route';
import { POST as submitAnswerRoute } from '@/app/api/games/[id]/answers/route';
import { GET as getGameRoute } from '@/app/api/games/[id]/route';
import { GET as getActiveGameRoute } from '@/app/api/games/route';
import { POST as joinRoute } from '@/app/api/games/join/route';
import { GET as getQuestionSetRoute } from '@/app/api/question-sets/[id]/route';
import { POST as createQuestionSetRoute } from '@/app/api/question-sets/route';
import { signIn } from '@/lib/auth';
import { assignGroups, createGame, openNextQuestion } from '@/lib/game/engine';
import { createQuestionSet } from '@/lib/game/questionSets';

const cookieJar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () =>
      Array.from(cookieJar.entries()).map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      if (value) cookieJar.set(name, value);
      else cookieJar.delete(name);
    },
  }),
}));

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

  beforeEach(() => cookieJar.clear());

  afterAll(async () => {
    await Promise.all(createdUsers.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('validates PIN, issues student JWT, serves snapshot, and accepts answer submission', async () => {
    const email = `api-${Date.now()}@example.com`;
    const password = 'StrongPassword123!';
    const { data } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    const instructorId = data.user!.id;
    createdUsers.push(instructorId);

    const qs = await createQuestionSet(instructorId, {
      title: 'API Question Set',
      questions: [{ question: 'Capital of France?', correctAnswer: 'Paris', timeLimitSeconds: 45 }],
    });
    const game = await createGame(instructorId, qs.id, 2);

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

    // 5. Auth boundaries on answer submission (401 missing/invalid token, 403 cross-game)
    const missingAuthRes = await submitAnswerRoute(
      new Request(`http://localhost/api/games/${game.id}/answers`, {
        method: 'POST',
        body: JSON.stringify({ answerText: 'Paris' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(missingAuthRes.status).toBe(401);

    const invalidAuthRes = await submitAnswerRoute(
      new Request(`http://localhost/api/games/${game.id}/answers`, {
        method: 'POST',
        headers: { Authorization: 'Bearer not-a-valid-jwt' },
        body: JSON.stringify({ answerText: 'Paris' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(invalidAuthRes.status).toBe(401);

    const otherGameId = '00000000-0000-0000-0000-000000000000';
    const crossGameRes = await submitAnswerRoute(
      new Request(`http://localhost/api/games/${otherGameId}/answers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ answerText: 'Paris' }),
      }),
      { params: Promise.resolve({ id: otherGameId }) }
    );
    expect(crossGameRes.status).toBe(403);

    // 6. Instructor action route rejects unauthenticated calls (401) and invalid payloads (400)
    const unauthActionRes = await actionRoute(
      new Request(`http://localhost/api/games/${game.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ type: 'start' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(unauthActionRes.status).toBe(401);

    const { error: signInError } = await signIn(email, password);
    expect(signInError).toBeNull();

    const activeGameRes = await getActiveGameRoute();
    expect(activeGameRes.status).toBe(200);
    const activeGameData = await activeGameRes.json();
    expect(activeGameData.game.id).toBe(game.id);

    const unknownActionRes = await actionRoute(
      new Request(`http://localhost/api/games/${game.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ type: 'nonexistent_action' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(unknownActionRes.status).toBe(400);

    const badBoolGradeRes = await actionRoute(
      new Request(`http://localhost/api/games/${game.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ type: 'manual_grade', answerId: 'ans-1', isCorrect: 'false' }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(badBoolGradeRes.status).toBe(400);

    const badScoreGradeRes = await actionRoute(
      new Request(`http://localhost/api/games/${game.id}/action`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'manual_grade',
          answerId: 'ans-1',
          isCorrect: true,
          accuracyScore: 'bad',
        }),
      }),
      { params: Promise.resolve({ id: game.id }) }
    );
    expect(badScoreGradeRes.status).toBe(400);

    // 7. Assign groups + open Q1 -> submit answer returns 201 and queues after() grading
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

    // 8. Input validation regressions: malformed JSON, non-object JSON, non-UUID id, non-string join/question-set fields -> 400
    const malformedJsonRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: '{not-valid-json',
      })
    );
    expect(malformedJsonRes.status).toBe(400);

    const nonObjectJsonRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: 'null',
      })
    );
    expect(nonObjectJsonRes.status).toBe(400);

    const nullUsernameRes = await joinRoute(
      new Request('http://localhost/api/games/join', {
        method: 'POST',
        body: JSON.stringify({ pin: game.pin, username: null }),
      })
    );
    expect(nullUsernameRes.status).toBe(400);

    const nonUuidGameRes = await getGameRoute(
      new Request('http://localhost/api/games/not-a-uuid'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    );
    expect(nonUuidGameRes.status).toBe(400);

    const nonUuidQuestionSetRes = await getQuestionSetRoute(
      new Request('http://localhost/api/question-sets/not-a-uuid'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    );
    expect(nonUuidQuestionSetRes.status).toBe(400);

    const nonStringQuestionSetTitleRes = await createQuestionSetRoute(
      new Request('http://localhost/api/question-sets', {
        method: 'POST',
        body: JSON.stringify({
          title: 123,
          questions: [{ question: 'Valid?', correctAnswer: 'Yes', timeLimitSeconds: 30 }],
        }),
      })
    );
    expect(nonStringQuestionSetTitleRes.status).toBe(400);

    const nonStringQuestionRes = await createQuestionSetRoute(
      new Request('http://localhost/api/question-sets', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Bad Question Fields',
          questions: [{ question: 42, correctAnswer: null, timeLimitSeconds: 30 }],
        }),
      })
    );
    expect(nonStringQuestionRes.status).toBe(400);
  });
});
