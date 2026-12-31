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
    fill('M-27 -52 L27 -52 L23 16 Q18 40 0 60 Q-18 40 -23 16 Z', 0xa9bacb, true),
    fill('M-27 -52 L-13 -52 L-10 18 Q-8 40 0 60 Q-18 40 -23 16 Z', 0x8396ab),
    fill('M-30 -66 Q0 -94 30 -66 Z', RED_DARK, true),
    box(-48, -68, 96, 18, 9, RED, true),
    ...scarfBand('M-22 15 Q0 27 22 15', SCARF),
  ],
  face: {
    eyes: [ellipse(2, -22, 5, 8, NAVY), ellipse(20, -22, 5, 8, NAVY)],
    mouth: [line('M4 -4 Q12 4 20 -5', NAVY, 4)],
    brows: [line('M-6 -36 L6 -31 M28 -36 L16 -31', NAVY, 4)],
    scared: [
      circle(0, -24, 9, 0xffffff),
      circle(1, -24, 3.5, NAVY),
      circle(20, -24, 9, 0xffffff),
      circle(21, -24, 3.5, NAVY),
      ellipse(10, 0, 6, 8, NAVY),
    ],
    closedEyes: {
      centers: [
        { x: 2, y: -22 },
        { x: 20, y: -22 },
      ],
      color: NAVY,
      size: 6,
    },
  },
  arm: { color: RED_DARK, width: 11, hand: RED_DARK },
  leg: { color: RED_DARK, width: 10, hipY: 36 },
  shoulder: { x: 18, y: 6 },
  reach: 72,
  pole: {
    width: 8,
    color: 0x5d6f86,
    marks: [{ from: 0.85, to: 1, width: 8, color: RED }],
  },
  trail: scarf({ x: -20, y: 16 }, SCARF, RED),
};
