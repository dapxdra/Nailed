import { scarf, scarfBand, type Skin } from './Skin.ts';
import { circle, ellipse, fill, line } from '../../view/shapes.ts';

const BROWN_DARK = 0x5e3a24;
const NOSE = 0x3a2214;
const NAVY = 0x14203f;
const SCARF = 0xf2643d;
const KNOTS = [0.13, 0.37, 0.61, 0.85];

/** A sloth with moss on its head. Hanging is what it does best. */
export const LENTO: Skin = {
  id: 'lento',
  name: 'Lento',
  description: 'Un perezoso con musgo en la cabeza. Colgarse es lo suyo.',
  voice: { wave: 'triangle', pitch: 190, step: 0 },
  body: [
    ellipse(-2, 20, 36, 36, 0x7d5236, { outlined: true }),
    ellipse(6, 24, 22, 25, 0xb98a5e),
    ...scarfBand('M-28 4 Q4 20 34 3', SCARF),
    ellipse(4, -28, 40, 33, 0x8f6040, { outlined: true }),
    fill('M-26 -52 Q-22 -74 -8 -62 Q0 -80 10 -63 Q26 -74 26 -52 Q0 -64 -26 -52 Z', 0x4e9b47, true),
    ellipse(12, -25, 28, 22, 0xf0d9b0),
    ellipse(0, -27, 11, 8, BROWN_DARK, { degrees: -22 }),
    ellipse(25, -27, 11, 8, BROWN_DARK, { degrees: 22 }),
  ],
  face: {
    eyes: [circle(2, -28, 4, 0xffffff), circle(25, -28, 4, 0xffffff)],
    mouth: [ellipse(13, -19, 6, 4, NOSE), line('M4 -11 Q13 -5 22 -11', NOSE, 3)],
    brows: [line('M-8 -40 L6 -35 M33 -40 L19 -35', BROWN_DARK, 4)],
    scared: [
      ellipse(0, -28, 12, 11, BROWN_DARK),
      ellipse(25, -28, 12, 11, BROWN_DARK),
      circle(1, -29, 8, 0xffffff),
      circle(2, -29, 3, NAVY),
      circle(24, -29, 8, 0xffffff),
      circle(25, -29, 3, NAVY),
      ellipse(13, -17, 5, 3.5, NOSE),
      circle(13, -8, 5, NOSE),
    ],
    closedEyes: {
      centers: [
        { x: 1, y: -27 },
        { x: 24, y: -27 },
      ],
      color: 0xffffff,
      size: 5,
    },
  },
  arm: { color: BROWN_DARK, width: 14, hand: BROWN_DARK },
  leg: { color: BROWN_DARK, width: 13, hipY: 46 },
  shoulder: { x: -20, y: 12 },
  reach: 72,
  pole: {
    width: 10,
    color: 0x5f9e3a,
    marks: KNOTS.map((at) => ({ from: at, to: at + 0.02, width: 11.5, color: 0x355f1e })),
  },
  trail: scarf({ x: -26, y: 6 }, SCARF, 0xffe0a3),
};
