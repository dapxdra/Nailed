/** What a player has done in all their runs, as far as the missions need to know. */
export interface Progress {
  /** Most platforms in a run. */
  readonly platforms: number;
  /** Rescues of all the runs. */
  readonly rescues: number;
  /** Most perfect landings in a row. */
  readonly streak: number;
}

export interface Mission {
  readonly kind: keyof Progress;
  readonly goal: number;
}

export const NO_PROGRESS: Progress = { platforms: 0, rescues: 0, streak: 0 };

/** Everybody has it from the beginning. */
export const FREE_SKIN = 'tachu';

/**
 * How to get every other skin. They are only looks, so no mission gives an advantage. The game uses
 * them to tell the player at once, and the server to decide on its own.
 */
export const MISSIONS = {
  pico: { kind: 'platforms', goal: 20 },
  lento: { kind: 'rescues', goal: 15 },
  /** The first platform after the snowy mountain. */
  copo: { kind: 'platforms', goal: 41 },
  volta: { kind: 'streak', goal: 10 },
  /** The first platform of the city. */
  kira: { kind: 'platforms', goal: 61 },
} as const satisfies Record<string, Mission>;

export type MissionSkin = keyof typeof MISSIONS;

export const MISSION_SKINS = Object.keys(MISSIONS) as MissionSkin[];

export function isComplete({ kind, goal }: Mission, progress: Progress): boolean {
  return progress[kind] >= goal;
}

/** Progress after one more run. */
export function addRun(
  progress: Progress,
  run: { platformsReached: number; rescues: number; score: { bestStreak: number } },
): Progress {
  return {
    platforms: Math.max(progress.platforms, run.platformsReached),
    rescues: progress.rescues + run.rescues,
    streak: Math.max(progress.streak, run.score.bestStreak),
  };
}
