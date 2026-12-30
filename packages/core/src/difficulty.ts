import type { Balance } from './balance.ts';
import type { Rng } from './rng.ts';
import type { EffectKind, PlatformEffects } from './types.ts';

export const EFFECT_KINDS: readonly EffectKind[] = ['wind', 'ice', 'rain', 'moving'];

export const NO_EFFECTS: PlatformEffects = { wind: 0, icy: false, rain: false, moveRange: 0 };

interface Stage {
  readonly from: number;
  /** The effect it introduces. */
  readonly introduces: EffectKind | undefined;
}

/** The stage for the jump made after passing `passed` platforms. */
function stageFor(passed: number, balance: Balance): Stage {
  if (passed >= balance.mixedFromPlatform) {
    return { from: balance.mixedFromPlatform, introduces: 'moving' };
  }
  if (passed >= balance.rainFromPlatform) {
    return { from: balance.rainFromPlatform, introduces: 'rain' };
  }
  if (passed >= balance.iceFromPlatform) {
    return { from: balance.iceFromPlatform, introduces: 'ice' };
  }
  if (passed >= balance.windFromPlatform) {
    return { from: balance.windFromPlatform, introduces: 'wind' };
  }
  return { from: 0, introduces: undefined };
}

/** The first jumps with a new effect are easy, so the player can learn it. */
export function isEasyJump(passed: number, balance: Balance): boolean {
  const stage = stageFor(passed, balance);
  return stage.introduces !== undefined && passed - stage.from < balance.easyPlatforms;
}

function chooseKinds(passed: number, rng: Rng, balance: Balance): readonly EffectKind[] {
  const { introduces } = stageFor(passed, balance);
  if (introduces === undefined) return [];
  if (passed < balance.mixedFromPlatform || isEasyJump(passed, balance)) return [introduces];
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
