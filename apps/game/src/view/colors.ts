/** Colors of the interface and of everything that is not a skin or a landscape. */
export const COLORS = {
  navy: 0x14203f,
  navyLight: 0x2c3a66,
  white: 0xffffff,
  /** Outline of the character and the pole, the same for every skin and landscape. */
  outline: 0xfffaf0,

  /** Center of the platforms and multiplier. */
  pink: 0xff3d7f,
  pinkDark: 0xc4225a,
  yellow: 0xffe14d,
  green: 0x3ddc84,
  red: 0xee4b3e,

  ice: 0x9fe3f7,
  iceDark: 0x5fb9de,
} as const;

export const FONT = 'Rubik, system-ui, sans-serif';

export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** Color between two others. `amount` goes from 0 to 1. */
export function mixColors(from: number, to: number, amount: number): number {
  let result = 0;
  for (const shift of [16, 8, 0]) {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    result |= Math.round(a + (b - a) * amount) << shift;
  }
  return result;
}
