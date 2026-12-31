import { scarf, scarfBand, type Skin } from './Skin.ts';
import { circle, ellipse, fill, line } from '../../view/shapes.ts';

const BLUE = 0x3b62c4;
const HORN = 0xf2b33d;
const NAVY = 0x14203f;
const SCARF = 0xee4b3e;

/** A ball of fur from the mountain. It is never cold. */
export const COPO: Skin = {
  id: 'copo',
  name: 'Copo',
  description: 'Una bola de pelo de la montaña. Nunca tiene frío.',
  voice: { wave: 'sine', pitch: 440, step: 0.06 },
  body: [
    fill('M-26 -40 Q-40 -58 -30 -72 Q-20 -60 -10 -50 Z', HORN, true),
    fill('M26 -40 Q40 -58 30 -72 Q20 -60 10 -50 Z', HORN, true),
    fill(
      'M0 -56 Q12 -62 18 -50 Q34 -52 36 -36 Q52 -30 46 -14 Q58 -2 48 12 Q54 28 40 34 ' +
        'Q36 50 20 46 Q10 58 0 50 Q-12 58 -22 46 Q-38 50 -40 34 Q-54 28 -48 12 ' +
        'Q-58 -2 -46 -14 Q-52 -30 -36 -36 Q-34 -52 -18 -50 Q-12 -62 0 -56 Z',
      0xffffff,
      true,
    ),
    fill('M-40 34 Q-36 50 -22 46 Q-12 58 0 50 Q10 58 20 46 Q36 50 40 34 Q0 48 -40 34 Z', 0xd5e4f5),
    ellipse(10, -8, 30, 24, BLUE),
    ...scarfBand('M-46 18 Q0 38 46 17', SCARF),
  ],
  face: {
    eyes: [
      circle(0, -13, 9, 0xffffff),
      circle(22, -13, 9, 0xffffff),
      circle(3, -12, 4.5, NAVY),
      circle(25, -12, 4.5, NAVY),
    ],
    mouth: [line('M0 3 Q11 11 22 3', NAVY, 4), fill('M14 6 L20 5 L17 12 Z', 0xffffff)],
    brows: [line('M-10 -26 L4 -21 M32 -26 L18 -21', NAVY, 4)],
    scared: [
      circle(-1, -14, 10, 0xffffff),
      circle(0, -14, 3.5, NAVY),
      circle(22, -14, 10, 0xffffff),
      circle(23, -14, 3.5, NAVY),
      circle(11, 6, 7, NAVY),
    ],
    closedEyes: {
      centers: [
        { x: 0, y: -12 },
        { x: 22, y: -12 },
      ],
      color: 0xffffff,
      size: 7,
    },
  },
  arm: { color: BLUE, width: 14, hand: BLUE },
  leg: { color: BLUE, width: 13, hipY: 46 },
  shoulder: { x: 26, y: 22 },
  reach: 72,
  pole: {
    width: 10,
    color: 0xe8f7ff,
    marks: [{ from: 0.03, to: 0.97, width: 3, color: BLUE }],
  },
  trail: scarf({ x: -44, y: 20 }, SCARF, 0xffffff),
};
