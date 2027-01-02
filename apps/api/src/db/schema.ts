import type { SubmitRun } from '@nailed/contracts';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });
/** Deleting a player deletes everything about them. */
const playerId = () =>
  uuid('player_id')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' });

export const players = pgTable('players', {
  id: uuid('id').primaryKey().defaultRandom(),
  nickname: text('nickname').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
});

/** Ways to prove who a player is. */
export const playerIdentities = pgTable(
  'player_identities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerId: playerId(),
    kind: text('kind', { enum: ['guest', 'steam', 'google'] }).notNull(),
    /** Hash of the token of a device, or the identifier that Steam or Google confirmed. */
    subject: text('subject').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    unique('player_identities_subject').on(table.kind, table.subject),
    index('player_identities_player').on(table.playerId),
    // A device each, but only one account of each service.
    uniqueIndex('player_identities_linked')
      .on(table.playerId, table.kind)
      .where(sql`${table.kind} <> 'guest'`),
    check('player_identities_kind', sql`${table.kind} in ('guest', 'steam', 'google')`),
  ],
);

/** Deleting the row revokes the session. */
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    playerId: playerId(),
    createdAt: time('created_at').notNull().defaultNow(),
    expiresAt: time('expires_at').notNull(),
  },
  (table) => [
    index('sessions_player').on(table.playerId),
    index('sessions_expires').on(table.expiresAt),
  ],
);

export const runs = pgTable(
  'runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerId: playerId(),
    /** `offline`: it started without the server, so it only counts for the missions. */
    mode: text('mode', { enum: ['infinite', 'daily', 'challenge', 'offline'] }).notNull(),
    platform: text('platform', { enum: ['web', 'steam', 'android', 'ios'] }).notNull(),
    /** 32 bits without sign, which do not fit in an integer. */
    seed: bigint('seed', { mode: 'number' }).notNull(),
    rulesVersion: integer('rules_version').notNull(),
    status: text('status', { enum: ['open', 'finished'] })
      .notNull()
      .default('open'),
    startedAt: time('started_at').notNull().defaultNow(),
    expiresAt: time('expires_at').notNull(),
    finishedAt: time('finished_at'),
    /** Kept only for a few days, except for the best runs. */
    inputs: jsonb('inputs').$type<SubmitRun['inputs']>(),
    ticks: integer('ticks'),
    points: integer('points'),
    platformsReached: integer('platforms_reached'),
    rescues: integer('rescues'),
    bestStreak: integer('best_streak'),
  },
  (table) => [
    index('runs_player').on(table.playerId),
    index('runs_open')
      .on(table.expiresAt)
      .where(sql`${table.status} = 'open'`),
    index('runs_with_inputs')
      .on(table.finishedAt)
      .where(sql`${table.inputs} is not null`),
    check('runs_mode', sql`${table.mode} in ('infinite', 'daily', 'challenge', 'offline')`),
    check('runs_platform', sql`${table.platform} in ('web', 'steam', 'android', 'ios')`),
    check('runs_status', sql`${table.status} in ('open', 'finished')`),
  ],
);

/** What a player has unlocked. It never changes how they play or their scores. */
export const playerSkins = pgTable(
  'player_skins',
  {
    playerId: playerId(),
    skin: text('skin').notNull(),
    /** Without any selected, the player uses the one that everybody has. */
    selected: boolean('selected').notNull().default(false),
    unlockedAt: time('unlocked_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.playerId, table.skin] }),
    uniqueIndex('player_skins_selected')
      .on(table.playerId)
      .where(sql`${table.selected}`),
  ],
);

/** The best run of each player in each table. */
export const bestScores = pgTable(
  'best_scores',
  {
    playerId: playerId(),
    board: text('board', { enum: ['global', 'weekly', 'daily'] }).notNull(),
    /** First day of the period in UTC. The global table always uses the same one. */
    period: text('period').notNull(),
    rulesVersion: integer('rules_version').notNull(),
    runId: uuid('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    platform: text('platform', { enum: ['web', 'steam', 'android', 'ios'] }).notNull(),
    points: integer('points').notNull(),
    platformsReached: integer('platforms_reached').notNull(),
    achievedAt: time('achieved_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.playerId, table.board, table.period, table.rulesVersion] }),
    // In the order of the table: in a tie, the first one wins.
    index('best_scores_top').on(
      table.board,
      table.period,
      table.rulesVersion,
      table.points.desc().nullsFirst(),
      table.achievedAt,
      table.playerId,
    ),
    index('best_scores_platform_top').on(
      table.board,
      table.period,
      table.rulesVersion,
      table.platform,
      table.points.desc().nullsFirst(),
      table.achievedAt,
      table.playerId,
    ),
    index('best_scores_run').on(table.runId),
    check('best_scores_board', sql`${table.board} in ('global', 'weekly', 'daily')`),
  ],
);

/** Runs that overtook somebody to get one of the first places, to tell it to whoever is playing. */
export const recordNews = pgTable(
  'record_news',
  {
    runId: uuid('run_id')
      .primaryKey()
      .references(() => runs.id, { onDelete: 'cascade' }),
    playerId: playerId(),
    rulesVersion: integer('rules_version').notNull(),
    points: integer('points').notNull(),
    /** The one that it had at that moment. */
    rank: integer('rank').notNull(),
    createdAt: time('created_at').notNull(),
  },
  (table) => [
    index('record_news_recent').on(table.createdAt),
    index('record_news_player').on(table.playerId),
  ],
);

/** A link to play the seed of a run, with its ghost. */
export const challenges = pgTable(
  'challenges',
  {
    code: text('code').primaryKey(),
    /** The original run. Challenging again with it only gives the link more time. */
    runId: uuid('run_id')
      .notNull()
      .unique()
      .references(() => runs.id, { onDelete: 'cascade' }),
    /** Only for the looks of the ghost. */
    skin: text('skin').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
    expiresAt: time('expires_at').notNull(),
  },
  (table) => [index('challenges_expires').on(table.expiresAt)],
);

/** How many times something was done in a window of time. In the database, for every function. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: time('window_start').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.windowStart] }),
    index('rate_limits_window').on(table.windowStart),
  ],
);
