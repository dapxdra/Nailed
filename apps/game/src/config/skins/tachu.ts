import { scarf, scarfBand, type Skin } from './Skin.ts';
import { circle, box, ellipse, fill, line } from '../../view/shapes.ts';

const RED = 0xee4b3e;
const RED_DARK = 0xc9352b;
const NAVY = 0x14203f;
const SCARF = 0xffd23f;

/** A stubborn thumbtack. It was born to get nailed, and still panics. */
export const TACHU: Skin = {
  id: 'tachu',
  name: 'Tachu',
  description: 'Una tachuela terca. Nació para quedar clavada y aun así le da pánico.',
  voice: { wave: 'square', pitch: 330, step: 0.05 },
  body: [
    fill('M-21 -52 L21 -52 L18 16 Q14 40 0 60 Q-14 40 -18 16 Z', 0xa9bacb, true),
    fill('M-21 -52 L-10 -52 L-8 18 Q-6 40 0 60 Q-14 40 -18 16 Z', 0x8396ab),
    fill('M-26 -66 Q0 -94 26 -66 Z', RED_DARK, true),
    box(-41, -68, 82, 17, 8.5, RED, true),
    ...scarfBand('M-17 15 Q0 26 17 15', SCARF),
  ],
  face: {
    eyes: [ellipse(-1, -22, 4.5, 8, NAVY), ellipse(14, -22, 4.5, 8, NAVY)],
    mouth: [line('M0 -4 Q7 4 14 -5', NAVY, 4)],
    brows: [line('M-8 -36 L3 -31 M21 -36 L11 -31', NAVY, 4)],
    scared: [
      circle(-2, -24, 8, 0xffffff),
      circle(-1, -24, 3.2, NAVY),
      circle(15, -24, 8, 0xffffff),
      circle(16, -24, 3.2, NAVY),
      ellipse(7, -1, 5, 7, NAVY),
    ],
    closedEyes: {
      centers: [
        { x: -1, y: -22 },
        { x: 14, y: -22 },
      ],
      color: NAVY,
      size: 5,
    },
  },
  arm: { color: RED_DARK, width: 10, hand: RED_DARK },
  leg: { color: RED_DARK, width: 9, hipY: 36 },
  shoulder: { x: 14, y: 6 },
  shoulderReach: 19,
  reach: 72,
  pole: {
    width: 8,
    color: 0x5d6f86,
    marks: [{ from: 0.85, to: 1, width: 8, color: RED }],
  },
  trail: scarf({ x: -16, y: 16 }, SCARF, RED),
};
