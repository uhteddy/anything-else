import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { authenticatedRole, authUid, authUsers } from 'drizzle-orm/supabase';

const isInstructorJwt = sql`coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student'`;
const studentGameIdJwt = sql`((select auth.jwt() ->> 'game_id'))::uuid`;
const isStudentJwt = sql`(select auth.jwt() ->> 'actor') = 'student'`;

export const instructors = pgTable(
  'instructors',
  {
    id: uuid('id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    pgPolicy('instructors_can_view_self', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`${table.id} = ${authUid} AND ${isInstructorJwt}`,
    }),
  ]
);

export const questionSet = pgTable(
  'question_set',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('question_set_title_nonempty', sql`length(trim(${table.title})) > 0`),
    index('question_set_instructor_idx').on(table.instructorId),
    pgPolicy('question_set_instructor_select', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`${table.instructorId} = ${authUid} AND ${isInstructorJwt}`,
    }),
    pgPolicy('question_set_instructor_insert', {
      as: 'permissive',
      for: 'insert',
      to: authenticatedRole,
      withCheck: sql`${table.instructorId} = ${authUid} AND ${isInstructorJwt}`,
    }),
    pgPolicy('question_set_instructor_update', {
      as: 'permissive',
      for: 'update',
      to: authenticatedRole,
      using: sql`${table.instructorId} = ${authUid} AND ${isInstructorJwt}`,
      withCheck: sql`${table.instructorId} = ${authUid} AND ${isInstructorJwt}`,
    }),
    pgPolicy('question_set_instructor_delete', {
      as: 'permissive',
      for: 'delete',
      to: authenticatedRole,
      using: sql`${table.instructorId} = ${authUid} AND ${isInstructorJwt}`,
    }),
  ]
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    questionSetId: uuid('question_set_id')
      .notNull()
      .references(() => questionSet.id, { onDelete: 'cascade' }),
    question: text('question').notNull(),
    correctAnswer: text('correct_answer').notNull(),
    timeLimitSeconds: integer('time_limit_seconds').default(30).notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    unique('question_set_position_unique').on(table.questionSetId, table.position),
    check('question_position_nonnegative', sql`${table.position} >= 0`),
    check('question_time_limit_range', sql`${table.timeLimitSeconds} BETWEEN 30 AND 300`),
    check('question_text_nonempty', sql`length(trim(${table.question})) > 0`),
    check('question_answer_nonempty', sql`length(trim(${table.correctAnswer})) > 0`),
    index('questions_set_idx').on(table.questionSetId),
    pgPolicy('questions_instructor_all', {
      as: 'permissive',
      for: 'all',
      to: authenticatedRole,
      using: sql`${isInstructorJwt} AND EXISTS (SELECT 1 FROM question_set qs WHERE qs.id = ${table.questionSetId} AND qs.instructor_id = ${authUid})`,
      withCheck: sql`${isInstructorJwt} AND EXISTS (SELECT 1 FROM question_set qs WHERE qs.id = ${table.questionSetId} AND qs.instructor_id = ${authUid})`,
    }),
  ]
);

export const gamePhaseEnum = pgEnum('game_phase', [
  'LOBBY',
  'GROUPING',
  'QUESTION_OPEN',
  'QUESTION_CLOSED',
  'LEADERBOARD',
  'FINISHED',
]);

export const gradingStatusEnum = pgEnum('grading_status', [
  'PENDING',
  'GRADED',
  'NEEDS_MANUAL',
]);

export const gradedByEnum = pgEnum('graded_by', ['JEV', 'INSTRUCTOR']);

export const games = pgTable(
  'games',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pin: text('pin').notNull(),
    instructorId: uuid('instructor_id')
      .notNull()
      .references(() => instructors.id, { onDelete: 'cascade' }),
    questionSetId: uuid('question_set_id').references(() => questionSet.id, {
      onDelete: 'set null',
    }),
    groupSize: integer('group_size').default(3).notNull(),
    phase: gamePhaseEnum('phase').default('LOBBY').notNull(),
    currentQuestionIndex: integer('current_question_index').default(0).notNull(),
    questionOpenedAt: timestamp('question_opened_at', { withTimezone: true }),
    questionTimeLimitSeconds: integer('question_time_limit_seconds'),
    currentPrompt: text('current_prompt'),
    revealedAnswer: text('revealed_answer'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    check('games_pin_six_digits', sql`${table.pin} ~ '^[0-9]{6}$'`),
    check('games_group_size_range', sql`${table.groupSize} BETWEEN 2 AND 6`),
    check('games_question_index_nonnegative', sql`${table.currentQuestionIndex} >= 0`),
    uniqueIndex('games_active_pin_unique')
      .on(table.pin)
      .where(sql`${table.phase} <> 'FINISHED'`),
    uniqueIndex('games_one_active_per_instructor')
      .on(table.instructorId)
      .where(sql`${table.phase} <> 'FINISHED'`),
    index('games_instructor_idx').on(table.instructorId, table.createdAt),
    index('games_active_question_set_idx')
      .on(table.questionSetId)
      .where(sql`${table.phase} <> 'FINISHED'`),
    pgPolicy('games_select_actor', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`(${isInstructorJwt} AND ${table.instructorId} = ${authUid}) OR (${isStudentJwt} AND ${table.id} = ${studentGameIdJwt})`,
    }),
  ]
);

export const gameGroups = pgTable(
  'game_groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    color: text('color').notNull(),
    totalPoints: integer('total_points').default(0).notNull(),
  },
  (table) => [
    unique('game_groups_game_color_unique').on(table.gameId, table.color),
    check('game_groups_points_nonnegative', sql`${table.totalPoints} >= 0`),
    index('game_groups_game_idx').on(table.gameId),
    pgPolicy('game_groups_select_actor', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`(${isStudentJwt} AND ${table.gameId} = ${studentGameIdJwt}) OR (${isInstructorJwt} AND EXISTS (SELECT 1 FROM games g WHERE g.id = ${table.gameId} AND g.instructor_id = ${authUid}))`,
    }),
  ]
);

export const gamePlayers = pgTable(
  'game_players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').references(() => gameGroups.id, { onDelete: 'set null' }),
    username: text('username').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('game_players_username_length', sql`length(trim(${table.username})) BETWEEN 2 AND 24`),
    uniqueIndex('game_players_game_username_unique').on(
      table.gameId,
      sql`lower(${table.username})`
    ),
    index('game_players_game_group_idx').on(table.gameId, table.groupId),
    pgPolicy('game_players_select_actor', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`(${isStudentJwt} AND ${table.gameId} = ${studentGameIdJwt}) OR (${isInstructorJwt} AND EXISTS (SELECT 1 FROM games g WHERE g.id = ${table.gameId} AND g.instructor_id = ${authUid}))`,
    }),
  ]
);

export const groupAnswers = pgTable(
  'group_answers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    gameId: uuid('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id').references(() => questions.id, { onDelete: 'set null' }),
    questionIndex: integer('question_index').notNull(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => gameGroups.id, { onDelete: 'cascade' }),
    submittedByPlayerId: uuid('submitted_by_player_id')
      .notNull()
      .references(() => gamePlayers.id, { onDelete: 'cascade' }),
    answerText: text('answer_text').notNull(),
    elapsedSeconds: doublePrecision('elapsed_seconds').notNull(),
    gradingStatus: gradingStatusEnum('grading_status').default('PENDING').notNull(),
    confidence: doublePrecision('confidence'),
    accuracyScore: doublePrecision('accuracy_score'),
    isCorrect: boolean('is_correct'),
    points: integer('points').default(0).notNull(),
    gradedBy: gradedByEnum('graded_by'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('group_answers_one_per_group_question').on(
      table.gameId,
      table.questionIndex,
      table.groupId
    ),
    check('group_answers_qindex_nonnegative', sql`${table.questionIndex} >= 0`),
    check('group_answers_text_nonempty', sql`length(trim(${table.answerText})) > 0`),
    check('group_answers_elapsed_nonnegative', sql`${table.elapsedSeconds} >= 0`),
    check('group_answers_points_nonnegative', sql`${table.points} >= 0`),
    index('group_answers_game_q_idx').on(table.gameId, table.questionIndex),
    pgPolicy('group_answers_select_actor', {
      as: 'permissive',
      for: 'select',
      to: authenticatedRole,
      using: sql`(${isStudentJwt} AND ${table.gameId} = ${studentGameIdJwt}) OR (${isInstructorJwt} AND EXISTS (SELECT 1 FROM games g WHERE g.id = ${table.gameId} AND g.instructor_id = ${authUid}))`,
    }),
  ]
);

export const instructorRelations = relations(instructors, ({ many }) => ({
  questionSets: many(questionSet),
  games: many(games),
}));

export const questionSetRelations = relations(questionSet, ({ one, many }) => ({
  instructor: one(instructors, {
    fields: [questionSet.instructorId],
    references: [instructors.id],
  }),
  questions: many(questions),
}));

export const questionRelations = relations(questions, ({ one }) => ({
  questionSet: one(questionSet, {
    fields: [questions.questionSetId],
    references: [questionSet.id],
  }),
}));
