import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { games } from '@/db/schema';
import {
  advancePhase,
  assignGroups,
  closeQuestion,
  createGame,
  endGame,
  getActiveGame,
  getGameSnapshot,
  gradeAnswerWithJev,
  joinGame,
  openNextQuestion,
  submitAnswer,
} from '@/lib/game/engine';
import { GameError } from '@/lib/game/errors';
import type { JevClient } from '@/lib/game/jev';
import { createQuestionSet, deleteQuestionSet } from '@/lib/game/questionSets';
import { verifyStudentToken } from '@/lib/game/token';

describe('Realtime Game Engine E2E (Local Supabase + Live Realtime)', () => {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PRIVATE_SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
  const createdUsers: string[] = [];

  async function createInstructor(tag: string) {
    const email = `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: 'StrongPassword123!',
      email_confirm: true,
    });
    if (error || !data.user) throw error ?? new Error('Failed to create instructor');
    createdUsers.push(data.user.id);
    return data.user.id;
  }

  async function subscribeUntilRealtimeReady(
    client: { removeChannel(channel: RealtimeChannel): Promise<unknown> },
    gameId: string,
    buildChannel: (topic: string, onReady: () => void) => RealtimeChannel,
    timeoutMs = 35_000
  ): Promise<RealtimeChannel> {
    const deadline = Date.now() + timeoutMs;
    let attempt = 0;

    while (Date.now() < deadline) {
      attempt += 1;
      let ready = false;
      const channel = buildChannel(`rt-${gameId}-${attempt}-${Date.now()}`, () => {
        ready = true;
      });

      const subscribed = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), 5_000);
        channel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(timer);
            resolve(true);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            clearTimeout(timer);
            resolve(false);
          }
        });
      });

      if (!subscribed) {
        await client.removeChannel(channel);
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }

      // After a fresh `supabase db reset`, Realtime restarts its container and can report
      // SUBSCRIBED for ~15–30s before its PostgresCdcRls worker and Muster router finish
      // converging. Probe with a no-op UPDATE on `games` until a real WAL event arrives,
      // re-subscribing if the cold slot missed the initial registration.
      const attemptDeadline = Math.min(deadline, Date.now() + 2_500);
      while (Date.now() < attemptDeadline && !ready) {
        await db
          .update(games)
          .set({ groupSize: sql`${games.groupSize}` })
          .where(eq(games.id, gameId));
        const waitUntil = Math.min(attemptDeadline, Date.now() + 250);
        while (Date.now() < waitUntil && !ready) {
          await new Promise((r) => setTimeout(r, 25));
        }
      }

      if (ready) return channel;
      await client.removeChannel(channel);
    }

    throw new Error('Supabase Realtime postgres_changes did not become ready in time');
  }

  afterAll(async () => {
    await Promise.all(createdUsers.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('commits QUESTION_CLOSED and revealed_answer when a submission arrives after the time limit expires', async () => {
    const instructorId = await createInstructor('expired');
    const qs = await createQuestionSet(instructorId, {
      title: 'Expiry Test',
      questions: [
        {
          question: 'What is the boiling point of water at sea level?',
          correctAnswer: '100 degrees Celsius',
          timeLimitSeconds: 30,
        },
      ],
    });

    const game = await createGame(instructorId, qs.id, 2);
    const s1 = await joinGame(game.pin, 'Sol');
    await assignGroups(instructorId, game.id);
    await openNextQuestion(instructorId, game.id);

    // Backdate questionOpenedAt beyond the 30s limit so the question is expired
    await db
      .update(games)
      .set({ questionOpenedAt: new Date(Date.now() - 35_000) })
      .where(eq(games.id, game.id));

    const claims = await verifyStudentToken(s1.token);
    await expect(submitAnswer(claims, '100 C')).rejects.toMatchObject({ code: 'QUESTION_CLOSED' });

    const snap = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    expect(snap.game.phase).toBe('QUESTION_CLOSED');
    expect(snap.game.revealed_answer).toBe('100 degrees Celsius');
    expect(snap.answers).toHaveLength(0);
  });

  it('does not mutate answers or group scores when gradeAnswerWithJev finishes after endGame', async () => {
    const instructorId = await createInstructor('post-finish-jev');
    const qs = await createQuestionSet(instructorId, {
      title: 'Post-Finish Guard Test',
      questions: [
        {
          question: 'What gas do plants release during photosynthesis?',
          correctAnswer: 'Oxygen',
          timeLimitSeconds: 60,
        },
      ],
    });

    const game = await createGame(instructorId, qs.id, 2);
    const s1 = await joinGame(game.pin, 'Ivy');
    const s2 = await joinGame(game.pin, 'Jude');
    const s3 = await joinGame(game.pin, 'Kira');
    await assignGroups(instructorId, game.id);
    await openNextQuestion(instructorId, game.id);

    const openSnap = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    const byId = new Map([s1, s2, s3].map((s) => [s.playerId, s]));
    const pG0 = openSnap.players.find((p) => p.group_id === openSnap.groups[0]!.id)!;
    const pG1 = openSnap.players.find((p) => p.group_id === openSnap.groups[1]!.id)!;
    const sub1 = await submitAnswer(await verifyStudentToken(byId.get(pG0.id)!.token), 'Oxygen');
    const sub2 = await submitAnswer(await verifyStudentToken(byId.get(pG1.id)!.token), 'Oxygen');

    // 1. In-flight race: endGame completes while both a succeeding and failing Jev evaluation are running
    let entered = 0;
    let release!: () => void;
    const bothEntered = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waitBothAndEnd = async () => {
      entered += 1;
      if (entered === 2) {
        await endGame(instructorId, game.id);
        release();
      } else {
        await bothEntered;
      }
    };

    await Promise.all([
      gradeAnswerWithJev(sub1.answer.id, {
        async evaluate() {
          await waitBothAndEnd();
          return { confidence: 0.99, accuracyScore: 1.0 };
        },
      }),
      gradeAnswerWithJev(sub2.answer.id, {
        async evaluate() {
          await waitBothAndEnd();
          throw new Error('ECONNREFUSED');
        },
      }),
    ]);

    // 2. Post-finish Jev calls must also leave state untouched
    await gradeAnswerWithJev(sub1.answer.id, {
      async evaluate() {
        return { confidence: 0.99, accuracyScore: 1.0 };
      },
    });
    await gradeAnswerWithJev(sub2.answer.id, {
      async evaluate() {
        throw new Error('ECONNREFUSED');
      },
    });

    const finalSnap = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    expect(finalSnap.game.phase).toBe('FINISHED');
    expect(finalSnap.players).toHaveLength(0);
    expect(finalSnap.answers).toHaveLength(0);
    for (const grp of finalSnap.groups) {
      expect(grp.total_points).toBe(0);
    }
  });

  it('delivers live game_players and group_answers Realtime events to the authenticated instructor client', async () => {
    const email = `e2e-host-rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
    const password = 'StrongPassword123!';
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (createErr || !created.user) throw createErr ?? new Error('Failed to create instructor');
    const instructorId = created.user.id;
    createdUsers.push(instructorId);

    const qs = await createQuestionSet(instructorId, {
      title: 'Host Realtime Test',
      questions: [{ question: 'What is H2O?', correctAnswer: 'Water', timeLimitSeconds: 60 }],
    });
    const game = await createGame(instructorId, qs.id, 2);

    const hostClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    const { data: sessionData, error: signInErr } = await hostClient.auth.signInWithPassword({
      email,
      password,
    });
    expect(signInErr).toBeNull();
    await hostClient.realtime.setAuth(sessionData.session!.access_token);

    const seenPlayers: string[] = [];
    const seenAnswerStatuses: string[] = [];
    const channel = await subscribeUntilRealtimeReady(hostClient, game.id, (topic, onReady) =>
      hostClient
        .channel(topic)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${game.id}` },
          () => {
            onReady();
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'game_players', filter: `game_id=eq.${game.id}` },
          (payload) => {
            seenPlayers.push((payload.new as { username: string }).username);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'group_answers', filter: `game_id=eq.${game.id}` },
          (payload) => {
            seenAnswerStatuses.push(
              `${payload.eventType}:${(payload.new as { grading_status: string }).grading_status}`
            );
          }
        )
    );

    try {
      const s1 = await joinGame(game.pin, 'HostRTAlice');
      await assignGroups(instructorId, game.id);
      await openNextQuestion(instructorId, game.id);
      const sub = await submitAnswer(await verifyStudentToken(s1.token), 'Water');
      await gradeAnswerWithJev(sub.answer.id, {
        async evaluate() {
          return { confidence: 0.99, accuracyScore: 1 };
        },
      });

      const deadline = Date.now() + 5000;
      while (
        Date.now() < deadline &&
        (!seenPlayers.includes('HostRTAlice') ||
          !seenAnswerStatuses.includes('INSERT:PENDING') ||
          !seenAnswerStatuses.includes('UPDATE:GRADED'))
      ) {
        await new Promise((r) => setTimeout(r, 25));
      }

      expect(seenPlayers).toContain('HostRTAlice');
      expect(seenAnswerStatuses).toContain('INSERT:PENDING');
      expect(seenAnswerStatuses).toContain('UPDATE:GRADED');
    } finally {
      await hostClient.removeChannel(channel);
      await hostClient.realtime.disconnect();
    }
  }, 45_000);

  it('enforces one active game per instructor and moderates lobby usernames with Jev fail-open', async () => {
    const instructorId = await createInstructor('single-active');
    const qs1 = await createQuestionSet(instructorId, {
      title: 'Question Set One',
      questions: [{ question: 'Q1?', correctAnswer: 'A1', timeLimitSeconds: 30 }],
    });
    const qs2 = await createQuestionSet(instructorId, {
      title: 'Question Set Two',
      questions: [{ question: 'Q2?', correctAnswer: 'A2', timeLimitSeconds: 30 }],
    });

    const game1 = await createGame(instructorId, qs1.id, 2);
    expect((await getActiveGame(instructorId))?.id).toBe(game1.id);
    await joinGame(game1.pin, 'AutoPurgeStudent');

    // Starting a second game automatically finishes game1, deletes its student data, and unlocks qs1
    const game2 = await createGame(instructorId, qs2.id, 2);
    expect((await getActiveGame(instructorId))?.id).toBe(game2.id);
    const g1After = await getGameSnapshot({ actor: 'instructor', instructorId }, game1.id);
    expect(g1After.game.phase).toBe('FINISHED');
    expect(g1After.players).toHaveLength(0);
    expect(g1After.answers).toHaveLength(0);
    await deleteQuestionSet(instructorId, qs1.id);

    // Jev username moderation passes existing classroom names as context
    const seenContexts: Array<{ username: string; existingUsernames: string[] }> = [];
    const strictJev: JevClient = {
      async evaluate() {
        return { confidence: 1, accuracyScore: 1 };
      },
      async checkUsername(input) {
        seenContexts.push(input);
        return input.username !== 'PEEPEEPOO' && !(input.existingUsernames.includes('Ben') && input.username === 'Dover');
      },
    };

    await joinGame(game2.pin, 'Ben', strictJev);
    await expect(joinGame(game2.pin, 'PEEPEEPOO', strictJev)).rejects.toMatchObject({
      code: 'INAPPROPRIATE_USERNAME',
    });
    await expect(joinGame(game2.pin, 'Dover', strictJev)).rejects.toMatchObject({
      code: 'INAPPROPRIATE_USERNAME',
    });
    expect(seenContexts[2]).toEqual({ username: 'Dover', existingUsernames: ['Ben'] });

    // If Jev is down during join, approve by default (fail-open)
    const downJev: JevClient = {
      async evaluate() {
        throw new Error('down');
      },
      async checkUsername() {
        throw new Error('ECONNREFUSED');
      },
    };
    const fallbackJoined = await joinGame(game2.pin, 'FallbackKid', downJev);
    expect(fallbackJoined.username).toBe('FallbackKid');

    await endGame(instructorId, game2.id);
    expect(await getActiveGame(instructorId)).toBeNull();
  });
});
