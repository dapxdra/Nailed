import { setColors } from '../view/colors.ts';

export interface Accessibility {
  /** No slow motion, zoom, shake or parallax, nor decorations that move on their own. */
  reduceMotion: boolean;
  /** Dark scenery behind platforms of plain colors. */
  highContrast: boolean;
}

const current: Accessibility = { reduceMotion: false, highContrast: false };

/** What the player has chosen. It can change at any moment, so read it when drawing. */
export const ACCESSIBILITY: Readonly<Accessibility> = current;

export function setAccessibility({ reduceMotion, highContrast }: Accessibility): void {
  current.reduceMotion = reduceMotion;
  current.highContrast = highContrast;
  setColors(highContrast);
}
