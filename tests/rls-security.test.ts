import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { gameGroups, gamePlayers, games, groupAnswers, questions, questionSet } from '@/db/schema';
import { signStudentToken } from '@/lib/game/token';

describe('Postgres RLS & Student JWT Isolation', () => {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PRIVATE_SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
  const createdUsers: string[] = [];

  afterAll(async () => {
    await Promise.all(createdUsers.map((id) => admin.auth.admin.deleteUser(id)));
  });

  it('scopes student JWT reads to own game_id, blocks questions table, and denies direct writes', async () => {
    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const { data: uA } = await admin.auth.admin.createUser({
      email: `rls-a-${runId}@example.com`,
      password: 'StrongPassword123!',
      email_confirm: true,
    });
    const { data: uB } = await admin.auth.admin.createUser({
      email: `rls-b-${runId}@example.com`,
      password: 'StrongPassword123!',
      email_confirm: true,
    });
    const instA = uA.user!.id;
    const instB = uB.user!.id;
    createdUsers.push(instA, instB);

    const [setA] = await db.insert(questionSet).values({ instructorId: instA, title: 'Question Set A' }).returning();
    const [setB] = await db.insert(questionSet).values({ instructorId: instB, title: 'Question Set B' }).returning();
    const [qA] = await db.insert(questions).values([
      { questionSetId: setA.id, question: 'Prompt A', correctAnswer: 'SECRET_A', timeLimitSeconds: 45, position: 0 },
      { questionSetId: setB.id, question: 'Prompt B', correctAnswer: 'SECRET_B', timeLimitSeconds: 45, position: 0 },
    ]).returning();

    const [gameA] = await db.insert(games).values({ pin: '100001', instructorId: instA, questionSetId: setA.id }).returning();
    const [gameB] = await db.insert(games).values({ pin: '100002', instructorId: instB, questionSetId: setB.id }).returning();
    const [groupA] = await db.insert(gameGroups).values({ gameId: gameA.id, color: 'Blue' }).returning();
    const [groupB] = await db.insert(gameGroups).values({ gameId: gameB.id, color: 'Red' }).returning();
    const [playerA] = await db.insert(gamePlayers).values({ gameId: gameA.id, groupId: groupA.id, username: 'Alice' }).returning();
    const [playerB] = await db.insert(gamePlayers).values({ gameId: gameB.id, groupId: groupB.id, username: 'Bob' }).returning();
    await db.insert(groupAnswers).values([
      {
        gameId: gameA.id,
        questionId: qA.id,
        questionIndex: 0,
        groupId: groupA.id,
        submittedByPlayerId: playerA.id,
        answerText: 'Answer A',
        elapsedSeconds: 5.2,
      },
      {
        gameId: gameB.id,
        questionIndex: 0,
        groupId: groupB.id,
        submittedByPlayerId: playerB.id,
        answerText: 'Answer B',
        elapsedSeconds: 7.1,
      },
    ]);

    const studentToken = await signStudentToken({ gameId: gameA.id, playerId: playerA.id });
    const studentClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${studentToken}` } },
      }
    );

    // 1. Student sees ONLY Game A and its players/groups/answers
    const { data: visibleGames } = await studentClient.from('games').select('*');
    expect(visibleGames).toHaveLength(1);
    expect(visibleGames![0].id).toBe(gameA.id);

    const { data: visibleGroups } = await studentClient.from('game_groups').select('*');
    expect(visibleGroups).toHaveLength(1);
    expect(visibleGroups![0].id).toBe(groupA.id);

    const { data: visiblePlayers } = await studentClient.from('game_players').select('*');
    expect(visiblePlayers).toHaveLength(1);
    expect(visiblePlayers![0].username).toBe('Alice');

    const { data: visibleAnswers } = await studentClient.from('group_answers').select('*');
    expect(visibleAnswers).toHaveLength(1);
    expect(visibleAnswers![0].answer_text).toBe('Answer A');

    // 2. Student CANNOT read reference answers in `questions` or `question_set` / `instructors` (Req 11.1)
    const { data: visibleQuestions } = await studentClient.from('questions').select('*');
    expect(visibleQuestions).toEqual([]);

    const { data: visibleStudentSets } = await studentClient.from('question_set').select('*');
    expect(visibleStudentSets).toEqual([]);

    const { data: visibleStudentInstructors } = await studentClient.from('instructors').select('*');
    expect(visibleStudentInstructors).toEqual([]);

    // 3. Student CANNOT directly write to game tables
    const { error: insertErr } = await studentClient
      .from('game_players')
      .insert({ game_id: gameA.id, username: 'Hacker' });
    expect(insertErr).not.toBeNull();

    // 4. Instructor A cannot see Instructor B's question sets, questions, or games (Req 11.2)
    const instAClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    await instAClient.auth.signInWithPassword({
      email: `rls-a-${runId}@example.com`,
      password: 'StrongPassword123!',
    });
    const { data: visibleSets } = await instAClient.from('question_set').select('*');
    expect(visibleSets).toHaveLength(1);
    expect(visibleSets![0].id).toBe(setA.id);

    const { data: instGames } = await instAClient.from('games').select('*');
    expect(instGames).toHaveLength(1);
    expect(instGames![0].id).toBe(gameA.id);

    const { data: instQuestions } = await instAClient.from('questions').select('*');
    expect(instQuestions).toHaveLength(1);
    expect(instQuestions![0].correct_answer).toBe('SECRET_A');

    const { data: instAnswers } = await instAClient.from('group_answers').select('*');
    expect(instAnswers).toHaveLength(1);
    expect(instAnswers![0].answer_text).toBe('Answer A');
  });
});
