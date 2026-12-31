import { scarf, scarfBand, type Skin } from './Skin.ts';
import { circle, ellipse, fill, line } from '../../view/shapes.ts';

const DARK = 0x14182b;
const EYE = 0x8fe36b;
const SCARF = 0xe4483b;

/** A toucan too round to fly. It jumps with a lot of pride. */
export const PICO: Skin = {
  id: 'pico',
  name: 'Pico',
  description: 'Un tucán demasiado redondo para volar. Salta con mucho orgullo.',
  voice: { wave: 'sawtooth', pitch: 520, step: 0.07 },
  loose: {
    shapes: [
      fill('M-30 18 L-68 36 L-60 50 L-22 44 Z', DARK, true),
      fill('M-8 -48 L-20 -64 L0 -58 L4 -70 L14 -46 Z', DARK, true),
    ],
    pivot: { x: 0, y: 0 },
  },
  body: [
    ellipse(0, 2, 42, 52, 0x1f2540, { outlined: true }),
    ellipse(15, 16, 24, 30, 0xfff1b8),
    ...scarfBand('M-38 2 Q0 24 38 0', SCARF),
    fill('M18 -40 Q70 -56 86 -16 Q88 -4 78 -6 Q54 -14 18 -10 Z', 0xffb21e, true),
    fill('M70 -42 Q82 -32 86 -16 Q88 -4 78 -6 Q72 -8 65 -10 Z', 0xe4483b),
    circle(9, -26, 14, EYE),
  ],
  face: {
    eyes: [circle(12, -26, 7, DARK), circle(14, -29, 2.5, 0xffffff)],
    mouth: [],
    brows: [line('M-4 -42 L20 -35', EYE, 5)],
    scared: [circle(9, -26, 15, EYE), circle(10, -26, 11, 0xffffff), circle(12, -26, 4, DARK)],
    closedEyes: { centers: [{ x: 10, y: -26 }], color: DARK, size: 7 },
  },
  arm: { color: DARK, width: 16, hand: DARK },
  leg: { color: 0xf08a12, width: 7, hipY: 48 },
  shoulder: { x: -10, y: 8 },
  // The beak needs more room.
  reach: 98,
  pole: { width: 8, color: 0x7a4a25, marks: [], leaf: 0x4e9b47 },
  trail: scarf({ x: -36, y: 4 }, SCARF, 0xfff1b8),
};
