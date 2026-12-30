export const COLORS = {
  platform: 0x3d5a80,
  platformTop: 0x98c1d9,
  character: 0xee6c4d,
  characterDark: 0x9c3d28,
  pole: 0xffd166,
  panel: 0x0b132b,
  white: 0xffffff,
  green: 0x2dc653,
  red: 0xef476f,
  ice: 0xe0fbfc,
  rain: 0x9db4c0,
} as const;

export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
