import type { Skin } from './Skin.ts';
import { COPO } from './copo.ts';
import { KIRA } from './kira.ts';
import { LENTO } from './lento.ts';
import { PICO } from './pico.ts';
import { TACHU } from './tachu.ts';
import { VOLTA } from './volta.ts';

/** To add a skin, write its file and put it here. The first one is the initial one. */
export const SKINS = [TACHU, PICO, LENTO, COPO, VOLTA, KIRA] as const satisfies Skin[];
export const DEFAULT_SKIN: Skin = TACHU;

export function findSkin(id: string): Skin {
  return SKINS.find((skin) => skin.id === id) ?? DEFAULT_SKIN;
}
