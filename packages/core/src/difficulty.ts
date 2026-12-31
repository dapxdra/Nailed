import type { Balance } from './balance.ts';
import type { Rng } from './rng.ts';
import type { EffectKind, PlatformEffects } from './types.ts';

export const EFFECT_KINDS: readonly EffectKind[] = ['wind', 'ice', 'rain', 'moving'];

export const NO_EFFECTS: PlatformEffects = { wind: 0, icy: false, rain: false, moveRange: 0 };

export interface Stage {
  /** 0 for the first one. */
  readonly index: number;
  /** Platforms passed when it starts. */
  readonly from: number;
  /** The effects of all its jumps. The last stage mixes them instead. */
  readonly effects: readonly EffectKind[] | 'mixed';
  /** Whether it is the first time that one of its effects appears. */
  readonly isNew: boolean;
}

/** The stage for the jump made after passing `passed` platforms. The same for every player. */
export function stageAt(passed: number, balance: Balance): Stage {
  const stages: readonly Omit<Stage, 'index'>[] = [
    { from: 0, effects: [], isNew: false },
    { from: balance.windFromPlatform, effects: ['wind'], isNew: true },
    { from: balance.iceFromPlatform, effects: ['ice'], isNew: true },
    { from: balance.rainFromPlatform, effects: ['wind', 'rain'], isNew: true },
    { from: balance.movingFromPlatform, effects: ['moving'], isNew: true },
    { from: balance.mixedFromPlatform, effects: 'mixed', isNew: false },
  ];
  const index = Math.max(0, stages.filter(({ from }) => passed >= from).length - 1);
  const stage = stages[index];
  if (!stage) throw new Error('There are no stages');
  return { ...stage, index };
}

/** The first jumps with a new effect are easy, so the player can learn it. */
export function isEasyJump(passed: number, balance: Balance): boolean {
  const { isNew, from } = stageAt(passed, balance);
  return isNew && passed - from < balance.easyPlatforms;
}

function chooseKinds(passed: number, rng: Rng, balance: Balance): readonly EffectKind[] {
  const { effects } = stageAt(passed, balance);
  if (effects !== 'mixed') return effects;
  const first = rng.int(0, EFFECT_KINDS.length - 1);
  // 0 means a single effect. Otherwise, how many places after the first one the second is.
  const second = rng.int(0, 1) * rng.int(1, EFFECT_KINDS.length - 1);
  return EFFECT_KINDS.filter(
    (_, i) => i === first || (second > 0 && i === (first + second) % EFFECT_KINDS.length),
  );
}

export function chooseEffects(
  passed: number,
  rng: Rng,
  balance: Balance,
  forced: readonly EffectKind[] = [],
): PlatformEffects {
  const kinds = forced.length > 0 ? forced : chooseKinds(passed, rng, balance);
  const easy = isEasyJump(passed, balance);
  let { wind, moveRange } = NO_EFFECTS;
  if (kinds.includes('wind')) {
    const strength = rng.int(balance.minWind, easy ? balance.easyMaxWind : balance.maxWind);
    wind = rng.int(0, 1) === 0 ? -strength : strength;
  }
  if (kinds.includes('moving')) {
    moveRange = easy ? balance.minMoveRange : rng.int(balance.minMoveRange, balance.maxMoveRange);
  }
  return { wind, moveRange, icy: kinds.includes('ice'), rain: kinds.includes('rain') };
}
