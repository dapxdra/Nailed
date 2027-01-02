import * as z from 'zod';

export * from './missions.ts';

/** Every route of this version is under it. Published clients keep using theirs. */
export const API_PATH = '/api/v1';

/** A longer run stops counting here: one hour of play. */
export const MAX_RUN_TICKS = 60 * 60 * 60;
export const MAX_RUN_INPUTS = 20_000;
export const LEADERBOARD_SIZE = 100;
/** Overtaking somebody to get one of the first places of the global table is news for everybody. */
export const NEWS_RANKS = 3;

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 16;

/**
 * Who the game is for Google. It is public: it goes in the page, and it only works from the
 * addresses that the Google Cloud project allows.
 */
export const GOOGLE_CLIENT_ID =
  '10829568209-fa09futl5fhcsukmfbfdsmobusi13atk.apps.googleusercontent.com';

export const PLATFORMS = ['web', 'steam', 'android', 'ios'] as const;
export const platformSchema = z.enum(PLATFORMS);
/** Where a run is played. The client says it, so it only serves to filter the tables. */
export type Platform = z.infer<typeof platformSchema>;

export const BOARDS = ['global', 'weekly', 'daily'] as const;
export const boardSchema = z.enum(BOARDS);
export type Board = z.infer<typeof boardSchema>;

export const ERROR_CODES = [
  'invalid_request',
  'unauthorized',
  'not_found',
  'invalid_nickname',
  'offensive_nickname',
  /** The server no longer has the rules of this client, or does not have them yet. */
  'unsupported_version',
  'already_submitted',
  'expired',
  /** Played faster than real time. */
  'too_fast',
  /** The inputs do not give the result that the client says. */
  'mismatch',
  /** The server has not seen the mission of that skin completed. */
  'skin_locked',
  /** What Google gave is wrong, old or for another session. */
  'invalid_credential',
  /** The player already has another account of Google. */
  'already_linked',
  'rate_limited',
  'internal',
] as const;
export const errorSchema = z.object({ error: z.enum(ERROR_CODES) });
export type ErrorCode = (typeof ERROR_CODES)[number];

const token = z.string().min(20).max(100);
const count = z.int().min(0);

export const sessionSchema = z.object({ token, expiresAt: z.iso.datetime() });
export type Session = z.infer<typeof sessionSchema>;

/** `POST /guests`: the only time that the server says the guest token. */
export const guestSchema = z.object({
  nickname: z.string(),
  guestToken: token,
  session: sessionSchema,
});
export type Guest = z.infer<typeof guestSchema>;

/** What any device needs to know about its player. */
export const accountSchema = z.object({
  nickname: z.string(),
  /** Accounts of other services that open this one, such as `google`. A guest has none. */
  linked: z.array(z.string()).default([]),
  /** Most points in the infinite mode. */
  record: count.default(0),
});
export type Account = z.infer<typeof accountSchema>;

/** `POST /sessions` */
export const createSessionSchema = z.object({ guestToken: token });
export const createdSessionSchema = accountSchema.extend({ session: sessionSchema });
export type CreatedSession = z.infer<typeof createdSessionSchema>;

/** `PATCH /me`. The server checks the nickname again. */
export const updateMeSchema = z.object({ nickname: z.string().max(100) });
export const meSchema = z.object({ nickname: z.string() });
export type Me = z.infer<typeof meSchema>;

/** The server and the game make the same one from a session, so a credential only serves in it. */
export function googleNonceText(sessionToken: string): string {
  return `nailed-google:${sessionToken}`;
}

/** `POST /me/google`: to get back to this account from any device. */
export const linkGoogleSchema = z.object({
  /** The ID token that Google gives to the game. */
  credential: z.string().min(100).max(5000),
  /** Accepts to join this player with the one that the account of Google already has. */
  merge: z.boolean().default(false),
});
export const linkedGoogleSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('linked'), account: accountSchema }),
  /** It belongs to another player. Nothing has changed: the player has to accept. */
  z.object({ status: z.literal('taken'), nickname: z.string(), record: count }),
]);
export type LinkedGoogle = z.infer<typeof linkedGoogleSchema>;

/** `POST /me/sign-out`: this device forgets the account. Only with a linked one, to get back. */
export const signOutSchema = z.object({ guestToken: token });

/** Only its form. The game ignores the ones that it does not know. */
const skinId = z.string().regex(/^[a-z]{1,20}$/);

/** `GET /me/skins`, and the answer to whatever changes them. */
export const playerSkinsSchema = z.object({
  /** Without the one that everybody has. */
  unlocked: z.array(skinId),
  selected: skinId,
  progress: z.object({ platforms: count, rescues: count, streak: count }),
});
export type PlayerSkins = z.infer<typeof playerSkinsSchema>;

/** `PUT /me/skin` */
export const selectSkinSchema = z.object({ skin: skinId });

/** The code of the link of a challenge. */
const challengeCode = z.string().regex(/^[A-Za-z0-9]{10}$/);

/** `POST /runs` */
const runBase = { platform: platformSchema, rulesVersion: z.int().min(1) };
export const createRunSchema = z.discriminatedUnion('mode', [
  /** A seed that nobody has seen. It counts for the global and the weekly tables. */
  z.object({ mode: z.literal('infinite'), ...runBase }),
  /** The seed of today, the same for everybody. It counts for the daily table. */
  z.object({ mode: z.literal('daily'), ...runBase }),
  /** The seed of the run of a friend. It does not count for any table. */
  z.object({ mode: z.literal('challenge'), challenge: challengeCode, ...runBase }),
]);
export type CreateRun = z.infer<typeof createRunSchema>;
export const runSchema = z.object({
  runId: z.uuid(),
  seed: z.int().min(0).max(0xffffffff),
  rulesVersion: z.int().min(1),
  expiresAt: z.iso.datetime(),
});
export type Run = z.infer<typeof runSchema>;

/** Short, because a long run has hundreds of them. */
export const INPUT_CODES = { press: 0, release: 1, cancel: 2 } as const;
/** The action of each code. */
export const INPUT_ACTIONS = ['press', 'release', 'cancel'] as const;
/** Ticks already simulated when the action happened, and the action. */
const input = z.tuple([z.int().min(0).max(MAX_RUN_TICKS), z.int().min(0).max(2)]);

/** `POST /runs/:id/submit` */
export const submitRunSchema = z.object({
  /** Ticks simulated when the run ended or the player left it. */
  ticks: z.int().min(1).max(MAX_RUN_TICKS),
  inputs: z.array(input).max(MAX_RUN_INPUTS),
  /** What the client saw. The server calculates its own, and both must match. */
  points: count,
});
export type SubmitRun = z.infer<typeof submitRunSchema>;
export const submittedRunSchema = z.object({
  points: count,
  /**
   * Position in each table with the best score of the player. Null without points, and in the
   * tables for which its mode does not count.
   */
  ranks: z.object({ global: count.nullable(), weekly: count.nullable(), daily: count.nullable() }),
  skins: playerSkinsSchema,
});
export type SubmittedRun = z.infer<typeof submittedRunSchema>;

/**
 * `POST /runs/offline`: a run that started without the server, with a seed of the client. It only
 * counts for the missions. The client chooses its identifier, so sending it twice counts once.
 */
export const submitOfflineRunSchema = submitRunSchema.extend({
  ...runBase,
  runId: z.uuid(),
  seed: runSchema.shape.seed,
});
export type SubmitOfflineRun = z.infer<typeof submitOfflineRunSchema>;

/** `POST /challenges`. The run must belong to the player and be finished. */
export const createChallengeSchema = z.object({
  runId: z.uuid(),
  /** How the ghost looks. With one that is not unlocked, it is the one that everybody has. */
  skin: skinId,
});
export type CreateChallenge = z.infer<typeof createChallengeSchema>;
export const createdChallengeSchema = z.object({
  code: challengeCode,
  expiresAt: z.iso.datetime(),
});
export type CreatedChallenge = z.infer<typeof createdChallengeSchema>;

/** `GET /challenges/:code`: the run of the friend, to beat it and to show its ghost. */
export const challengeCodeSchema = challengeCode;
export const challengeSchema = z.object({
  code: challengeCode,
  nickname: z.string(),
  skin: z.string(),
  seed: z.int().min(0).max(0xffffffff),
  rulesVersion: z.int().min(1),
  points: count,
  platforms: count,
  ticks: submitRunSchema.shape.ticks,
  inputs: submitRunSchema.shape.inputs,
});
export type Challenge = z.infer<typeof challengeSchema>;

const entry = z.object({
  rank: z.int().min(1),
  nickname: z.string(),
  points: count,
  platforms: count,
  platform: platformSchema,
  isYou: z.boolean(),
});
export type LeaderboardEntry = z.infer<typeof entry>;

/** `GET /leaderboards/:board` */
export const leaderboardQuerySchema = z.object({
  rulesVersion: z.coerce.number().int().min(1),
  platform: platformSchema.optional(),
});
export const leaderboardSchema = z.object({
  entries: z.array(entry).max(LEADERBOARD_SIZE),
  /** The player, even out of the first ones. */
  you: entry.nullable(),
});
export type Leaderboard = z.infer<typeof leaderboardSchema>;

/** `GET /news`: the records of the last minute, from the oldest. Everybody gets the same answer. */
export const newsQuerySchema = z.object({ rulesVersion: z.coerce.number().int().min(1) });
const recordNews = z.object({
  /** Its player knows it, so they can skip their own. */
  runId: z.uuid(),
  nickname: z.string(),
  points: count,
  rank: z.int().min(1),
});
export type RecordNews = z.infer<typeof recordNews>;
export const newsSchema = z.object({ records: z.array(recordNews) });
export type News = z.infer<typeof newsSchema>;
