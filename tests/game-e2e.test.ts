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
  gradeManually,
  joinGame,
  openNextQuestion,
  submitAnswer,
} from '@/lib/game/engine';
import { GameError } from '@/lib/game/errors';
import type { JevClient } from '@/lib/game/jev';
import {
  createQuestionSet,
  deleteQuestionSet,
  updateQuestionSet,
} from '@/lib/game/questionSets';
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
    buildChannel: (topic: string, onEvent: () => void) => RealtimeChannel,
    timeoutMs = 35_000
  ): Promise<RealtimeChannel> {
    const deadline = Date.now() + timeoutMs;
    let attempt = 0;

    while (Date.now() < deadline) {
      attempt += 1;
      let eventReceived = false;
      let pgSubscribed = false;
      let pgError: string | null = null;

      const channel = buildChannel(`rt-${gameId}-${attempt}-${Date.now()}`, () => {
        eventReceived = true;
      });

      channel.on(
        'system',
        {},
        (payload: { extension?: string; status?: string; message?: string }) => {
          if (payload?.extension === 'postgres_changes') {
            if (payload.status === 'ok') {
              pgSubscribed = true;
            } else if (payload.status === 'error') {
              pgError = payload.message ?? 'postgres_changes error';
            }
          }
        }
      );

      // `channel.subscribe` fires SUBSCRIBED on Phoenix channel join (~25ms), before
      // PostgreSQL CDC finishes subscribing (~2–10s after `supabase db reset`). Wait for
      // Realtime's explicit `system` ack (`extension: 'postgres_changes', status: 'ok'`)
      // instead of tearing down the channel mid-handshake.
      const subscribeOutcome = await new Promise<'ready' | 'retry'>((resolve) => {
        let joined = false;
        const finish = (outcome: 'ready' | 'retry') => {
          clearInterval(poll);
          clearTimeout(timer);
          resolve(outcome);
        };
        const remainingMs = Math.max(1_000, deadline - Date.now());
        const timer = setTimeout(() => finish('retry'), Math.min(15_000, remainingMs));
        const poll = setInterval(() => {
          if (pgError) finish('retry');
          else if (joined && pgSubscribed) finish('ready');
        }, 25);

        channel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            joined = true;
            if (pgSubscribed) finish('ready');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            finish('retry');
          }
        });
      });

      if (subscribeOutcome !== 'ready') {
        await client.removeChannel(channel);
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }

      // Verify end-to-end WAL delivery on this channel with a harmless no-op UPDATE probe.
      const probeDeadline = Math.min(deadline, Date.now() + 5_000);
      while (Date.now() < probeDeadline && !eventReceived) {
        await db
          .update(games)
          .set({ groupSize: sql`${games.groupSize}` })
          .where(eq(games.id, gameId));
        const waitUntil = Math.min(probeDeadline, Date.now() + 500);
        while (Date.now() < waitUntil && !eventReceived) {
          await new Promise((r) => setTimeout(r, 25));
        }
      }

      if (eventReceived) return channel;
      await client.removeChannel(channel);
    }

    throw new Error('Supabase Realtime postgres_changes did not become ready in time');
  }

  afterAll(async () => {
    await Promise.all(createdUsers.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('runs full game loop with live Realtime replication, 1-answer-per-group concurrency lock, and Jev scoring', async () => {
    const instructorId = await createInstructor('happy');
    const qs = await createQuestionSet(instructorId, {
      title: 'Biology Live',
      questions: [
        {
          question: 'Why do plants need sunlight?',
          correctAnswer: 'Photosynthesis converts water and CO2 into glucose and oxygen.',
          timeLimitSeconds: 60,
        },
        {
          question: 'What organelle makes ATP?',
          correctAnswer: 'Mitochondria generate ATP via cellular respiration.',
          timeLimitSeconds: 45,
        },
      ],
    });

    const game = await createGame(instructorId, qs.id, 2);
    expect(game.pin).toMatch(/^\d{6}$/);
    expect(game.phase).toBe('LOBBY');

    // 4 students join and receive scoped JWTs
    const s1 = await joinGame(game.pin, 'Alice');
    const s2 = await joinGame(game.pin, 'Bob');
    const s3 = await joinGame(game.pin, 'Cara');
    const s4 = await joinGame(game.pin, 'Dan');

    // Duplicate username in LOBBY is rejected (Req 4.1.3)
    await expect(joinGame(game.pin, 'alice')).rejects.toMatchObject({ code: 'USERNAME_TAKEN' });

    // Subscribe student 1 via real Supabase Realtime using their scoped JWT
    const rtClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${s1.token}` } },
      }
    );
    await rtClient.realtime.setAuth(s1.token);

    const observedPhases: string[] = [];
    const channel = await subscribeUntilRealtimeReady(rtClient, game.id, (topic, onEvent) =>
      rtClient
        .channel(topic)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${game.id}` },
          (payload) => {
            onEvent();
            observedPhases.push((payload.new as { phase: string }).phase);
          }
        )
    );
    observedPhases.length = 0;

    try {
      // Assign balanced groups (4 students, size 2 -> 2 groups of 2)
      await assignGroups(instructorId, game.id);
      const afterGroups = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
      expect(afterGroups.game.phase).toBe('GROUPING');
      expect(afterGroups.groups).toHaveLength(2);

      // Open Q1: revealed_answer must remain null (Req 11.1)
      await openNextQuestion(instructorId, game.id);
      const s1Claims = await verifyStudentToken(s1.token);
      const snapQ1 = await getGameSnapshot(s1Claims, game.id);
      expect(snapQ1.game.phase).toBe('QUESTION_OPEN');
      expect(snapQ1.game.current_prompt).toBe('Why do plants need sunlight?');
      expect(snapQ1.game.revealed_answer).toBeNull();

      // Find two teammates in the same group and one player in the other group
      const group0Id = snapQ1.groups[0].id;
      const group1Id = snapQ1.groups[1].id;
      const byId = new Map([s1, s2, s3, s4].map((s) => [s.playerId, s]));
      const g0Players = snapQ1.players.filter((p) => p.group_id === group0Id).map((p) => byId.get(p.id)!);
      const g1Player = snapQ1.players.filter((p) => p.group_id === group1Id).map((p) => byId.get(p.id)!)[0];

      // Concurrent teammate submission race: exactly 1 succeeds, 1 gets ALREADY_ANSWERED
      const claimsA = await verifyStudentToken(g0Players[0].token);
      const claimsB = await verifyStudentToken(g0Players[1].token);
      const race = await Promise.allSettled([
        submitAnswer(claimsA, 'Photosynthesis turns sunlight into glucose.'),
        submitAnswer(claimsB, 'Photosynthesis second teammate racing click.'),
      ]);
      const fulfilled = race.filter((r) => r.status === 'fulfilled');
      const rejected = race.filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(GameError);
      expect(((rejected[0] as PromiseRejectedResult).reason as GameError).code).toBe('ALREADY_ANSWERED');

      // Second group submits -> auto-closes Q1 and reveals reference answer (Req 5.5)
      const claimsG1 = await verifyStudentToken(g1Player.token);
      const sub2 = await submitAnswer(claimsG1, 'Wrong guess');
      expect(sub2.autoClosed).toBe(true);

      // Grade both via injected deterministic Jev client
      const mockJev: JevClient = {
        async evaluate({ studentAnswer }) {
          return studentAnswer.includes('Photosynthesis')
            ? { confidence: 0.95, accuracyScore: 1.0 }
            : { confidence: 0.2, accuracyScore: 0.1 };
        },
      };
      const sub1AnswerId = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof submitAnswer>>>).value.answer.id;
      await gradeAnswerWithJev(sub1AnswerId, mockJev);
      await gradeAnswerWithJev(sub2.answer.id, mockJev);

      const closedSnap = await getGameSnapshot(s1Claims, game.id);
      expect(closedSnap.game.phase).toBe('QUESTION_CLOSED');
      expect(closedSnap.game.revealed_answer).toContain('Photosynthesis');
      const g0Score = closedSnap.groups.find((g) => g.id === group0Id)!.total_points;
      const g1Score = closedSnap.groups.find((g) => g.id === group1Id)!.total_points;
      expect(g0Score).toBeGreaterThanOrEqual(500);
      expect(g1Score).toBe(0);

      // Advance to LEADERBOARD -> Q2 -> close -> LEADERBOARD -> FINISHED
      await advancePhase(instructorId, game.id); // -> LEADERBOARD
      await advancePhase(instructorId, game.id); // -> Q2 QUESTION_OPEN
      await closeQuestion(instructorId, game.id); // -> Q2 QUESTION_CLOSED
      await advancePhase(instructorId, game.id); // -> Q2 LEADERBOARD
      await advancePhase(instructorId, game.id); // -> FINISHED

      const finalSnap = await getGameSnapshot(s1Claims, game.id);
      expect(finalSnap.game.phase).toBe('FINISHED');
      // All student-related data (players and submitted answers) is deleted when a game finishes,
      // while anonymous group scores remain for Final Standings.
      expect(finalSnap.players).toHaveLength(0);
      expect(finalSnap.answers).toHaveLength(0);
      expect(finalSnap.groups.find((g) => g.id === group0Id)!.total_points).toBe(g0Score);
      expect(finalSnap.groups.find((g) => g.id === group1Id)!.total_points).toBe(0);

      // Post-game actions from students are rejected (Req 11.3)
      await expect(submitAnswer(claimsA, 'Late answer')).rejects.toMatchObject({ code: 'GAME_FINISHED' });

      // Confirm live Realtime events arrived on the student's JWT-authenticated channel
      const expectedPhases = ['GROUPING', 'QUESTION_OPEN', 'QUESTION_CLOSED', 'FINISHED'];
      const deadline = Date.now() + 5000;
      while (
        Date.now() < deadline &&
        !expectedPhases.every((phase) => observedPhases.includes(phase))
      ) {
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(observedPhases).toContain('GROUPING');
      expect(observedPhases).toContain('QUESTION_OPEN');
      expect(observedPhases).toContain('QUESTION_CLOSED');
      expect(observedPhases).toContain('FINISHED');
    } finally {
      await rtClient.removeChannel(channel);
      await rtClient.realtime.disconnect();
    }
  }, 45_000);

  it('handles Jev outage via NEEDS_MANUAL backup grading, instructor override, rejoin, and question set lock', async () => {
    const instructorId = await createInstructor('fallback');
    const qs = await createQuestionSet(instructorId, {
      title: 'Physics Lock Test',
      questions: [
        { question: 'State Newton second law.', correctAnswer: 'F = m * a', timeLimitSeconds: 60 },
      ],
    });

    const game = await createGame(instructorId, qs.id, 2);

    // Editing or deleting question set is blocked while game is active (Req 2.8)
    await expect(updateQuestionSet(instructorId, qs.id, { title: 'Changed', questions: [{ question: 'Q', correctAnswer: 'A', timeLimitSeconds: 30 }] }))
      .rejects.toMatchObject({ code: 'QUESTION_SET_LOCKED' });
    await expect(deleteQuestionSet(instructorId, qs.id)).rejects.toMatchObject({ code: 'QUESTION_SET_LOCKED' });

    // Another instructor targeting an active question set gets NOT_FOUND (does not leak QUESTION_SET_LOCKED)
    const otherInstructorId = await createInstructor('other');
    await expect(
      updateQuestionSet(otherInstructorId, qs.id, {
        title: 'Cross Tenant',
        questions: [{ question: 'Q', correctAnswer: 'A', timeLimitSeconds: 30 }],
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const s1 = await joinGame(game.pin, 'Nova');
    const s2 = await joinGame(game.pin, 'Orion');
    const s3 = await joinGame(game.pin, 'Lyra');
    await assignGroups(instructorId, game.id);
    await openNextQuestion(instructorId, game.id);

    // Mid-game rejoin restores original player and group (Req 10.3)
    const rejoined = await joinGame(game.pin, 'nova');
    expect(rejoined.playerId).toBe(s1.playerId);
    expect(rejoined.groupId).toBeTruthy();

    const snap = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    const g0 = snap.groups[0].id;
    const g1 = snap.groups[1].id;
    const byId = new Map([s1, s2, s3].map((s) => [s.playerId, s]));
    const pG0 = snap.players.find((p) => p.group_id === g0)!;
    const pG1 = snap.players.find((p) => p.group_id === g1)!;

    const subA = await submitAnswer(await verifyStudentToken(byId.get(pG0.id)!.token), 'Force equals mass times acceleration');
    const subB = await submitAnswer(await verifyStudentToken(byId.get(pG1.id)!.token), 'Energy is mass');

    // Simulate Jev disconnection
    const failingJev: JevClient = {
      async evaluate() {
        throw new Error('ECONNREFUSED');
      },
    };
    await gradeAnswerWithJev(subA.answer.id, failingJev);
    await gradeAnswerWithJev(subB.answer.id, failingJev);

    // Advancing to LEADERBOARD is blocked while NEEDS_MANUAL answers remain
    await expect(advancePhase(instructorId, game.id)).rejects.toMatchObject({ code: 'UNGRADED_ANSWERS' });

    // Instructor manually grades both backup answers
    await gradeManually(instructorId, game.id, subA.answer.id, { isCorrect: true, accuracyScore: 1 });
    await gradeManually(instructorId, game.id, subB.answer.id, { isCorrect: false });

    const afterManual = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    const ansA = afterManual.answers.find((a) => a.id === subA.answer.id)!;
    const ansB = afterManual.answers.find((a) => a.id === subB.answer.id)!;
    expect(ansA.grading_status).toBe('GRADED');
    expect(ansA.graded_by).toBe('INSTRUCTOR');
    expect(ansA.points).toBeGreaterThanOrEqual(500);
    expect(ansB.points).toBe(0);

    // Instructor overrides answer B to partial credit (Req 6.5) -> group total updates cleanly
    await gradeManually(instructorId, game.id, subB.answer.id, { isCorrect: true, accuracyScore: 0.5 });
    const afterOverride = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    expect(afterOverride.groups.find((g) => g.id === g1)!.total_points).toBeGreaterThan(0);

    // End game -> student data purged, question set unlocks and can now be deleted (Req 2.7-2.8)
    await endGame(instructorId, game.id);
    const endedSnap = await getGameSnapshot({ actor: 'instructor', instructorId }, game.id);
    expect(endedSnap.players).toHaveLength(0);
    expect(endedSnap.answers).toHaveLength(0);
    await deleteQuestionSet(instructorId, qs.id);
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
