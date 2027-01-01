const NORMAL = {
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
  /** For texts over the game. */
  greenText: 0x3ddc84,
  red: 0xee4b3e,

  ice: 0x9fe3f7,
  iceDark: 0x5fb9de,
};

type Colors = Readonly<typeof NORMAL>;

/** Darker darks and lighter lights. White can be read over the pink and the green. */
const HIGH_CONTRAST: Colors = {
  ...NORMAL,
  navy: 0x04060f,
  navyLight: 0x1b2547,
  outline: 0xffffff,
  pink: 0xc8195a,
  pinkDark: 0x7f0c37,
  yellow: 0xffe600,
  green: 0x0e9a4a,
  greenText: 0x5cffa0,
  red: 0xff5b4d,
};

const current = { ...NORMAL };

/**
 * Colors of the interface and of everything that is not a skin or a landscape. Read them when
 * drawing: they change with the high contrast.
 */
export const COLORS: Colors = current;

export function setColors(highContrast: boolean): void {
  Object.assign(current, highContrast ? HIGH_CONTRAST : NORMAL);
}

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
