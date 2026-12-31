import { scarf, scarfBand, type Skin } from './Skin.ts';
import { box, circle, fill, line } from '../../view/shapes.ts';

const GREY = 0x46536f;
const ORANGE = 0xf47b20;
const YELLOW = 0xffe14d;
const NAVY = 0x14203f;
const LIGHT = 0x6cf5e4;
const SCARF = 0x2fcfc0;
const BANDS = 11;

/** A delivery robot. Its face is a screen that shows what it feels. */
export const VOLTA: Skin = {
  id: 'volta',
  name: 'Volta',
  description: 'Un robot de reparto. Su cara es una pantalla que muestra lo que siente.',
  voice: { wave: 'square', pitch: 660, step: 0.04 },
  loose: {
    shapes: [line('M-4 -44 L-10 -68', GREY, 6, true), circle(-11, -74, 9, YELLOW, true)],
    pivot: { x: -4, y: -44 },
  },
  body: [
    box(-54, -28, 20, 40, 6, GREY, true),
    box(-41, -48, 82, 86, 20, ORANGE, true),
    fill('M-41 14 L41 14 L41 18 Q41 38 21 38 L-21 38 Q-41 38 -41 18 Z', 0xcf5d0c),
    box(-22, -36, 60, 42, 13, NAVY),
    circle(-20, 29, 4, YELLOW),
    circle(-6, 30, 4, YELLOW),
    ...scarfBand('M-39 13 Q0 21 39 13', SCARF),
  ],
  face: {
    eyes: [box(-10, -26, 11, 17, 5, LIGHT), box(16, -26, 11, 17, 5, LIGHT)],
    mouth: [line('M3 -4 L14 -4', LIGHT, 4)],
    brows: [line('M-13 -30 L3 -25 M30 -30 L14 -25', LIGHT, 4)],
    scared: [
      line('M-12 -26 L-2 -19 L-12 -12 M28 -26 L18 -19 L28 -12', LIGHT, 5),
      line('M0 -3 L4 -6 L8 -3 L12 -6 L16 -3', LIGHT, 3),
    ],
    closedEyes: {
      centers: [
        { x: -4.5, y: -18 },
        { x: 21.5, y: -18 },
      ],
      color: LIGHT,
      size: 6,
    },
  },
  arm: { color: GREY, width: 11, hand: GREY },
  leg: { color: GREY, width: 11, hipY: 40 },
  shoulder: { x: 28, y: 22 },
  reach: 72,
  pole: {
    width: 9,
    color: NAVY,
    marks: Array.from({ length: BANDS }, (_, i) => ({
      from: (i + 0.4) / BANDS,
      to: (i + 0.9) / BANDS,
      width: 9,
      color: YELLOW,
    })),
  },
  trail: scarf({ x: -38, y: 14 }, SCARF, NAVY),
};
