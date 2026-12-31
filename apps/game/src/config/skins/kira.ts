import type { Skin } from './Skin.ts';
import { circle, ellipse, fill, line } from '../../view/shapes.ts';

const SKIN = 0x9a5e3a;
const HAIR = 0x2a1838;
const DARK = 0x1b1026;
const YELLOW = 0xffd23f;
const NAVY = 0x14203f;
const CLOTHES = 0x2b2f55;

/** An athlete that trains between cliffs. The braid grows instead of a scarf. */
export const KIRA: Skin = {
  id: 'kira',
  name: 'Kira',
  description: 'Una atleta que entrena entre acantilados. Su trenza se mueve con el viento.',
  voice: { wave: 'triangle', pitch: 390, step: 0 },
  body: [
    fill('M-22 -10 Q0 -20 24 -10 L29 34 Q0 46 -28 34 Z', 0xd42c84, true),
    fill('M-28 28 Q0 40 28 28 L29 42 Q0 54 -28 42 Z', CLOTHES, true),
    circle(4, -38, 28, SKIN, true),
    fill('M-24 -30 Q-32 -70 4 -70 Q30 -70 32 -46 Q10 -44 -2 -52 Q-6 -34 -24 -30 Z', HAIR, true),
    line('M-20 -48 Q6 -57 28 -48', YELLOW, 8),
  ],
  face: {
    eyes: [ellipse(8, -34, 4, 6, DARK), ellipse(24, -34, 4, 6, DARK)],
    mouth: [line('M10 -21 Q17 -15 24 -22', DARK, 3.5)],
    brows: [line('M1 -45 L13 -41 M30 -45 L20 -41', DARK, 3.5)],
    scared: [
      circle(8, -34, 7, 0xffffff),
      circle(9, -34, 3, NAVY),
      circle(25, -34, 7, 0xffffff),
      circle(26, -34, 3, NAVY),
      circle(17, -20, 5, DARK),
    ],
    closedEyes: {
      centers: [
        { x: 8, y: -34 },
        { x: 24, y: -34 },
      ],
      color: DARK,
      size: 5,
    },
  },
  arm: { color: 0xa81d65, width: 13, hand: SKIN },
  leg: { color: SKIN, width: 12, hipY: 44 },
  shoulder: { x: 16, y: 0 },
  reach: 72,
  pole: {
    width: 7,
    color: YELLOW,
    marks: [{ from: 0.42, to: 0.58, width: 9, color: CLOTHES }],
  },
  trail: {
    anchor: { x: -18, y: -50 },
    width: 12,
    length: 70,
    maxLength: 230,
    color: HAIR,
    stripeColor: YELLOW,
    stripeWidth: 6,
    firstStripe: 54,
    end: 'round',
  },
};
