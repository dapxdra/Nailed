import type { Landscape } from './Landscape.ts';
import { provisionalLayers } from './scenery.ts';

// These two only have their final colors. Their scenery comes in the phase of full content.

export const JUNGLE: Landscape = {
  id: 'jungle',
  name: 'Selva',
  sky: 0xa5dcc0,
  layers: provisionalLayers(0xa5dcc0, 0x2f7a56),
  surface: 0x7bd04f,
  nailable: 0xa87b52,
  hard: 0x4a3527,
  weather: 0x2b6078,
  dust: 0xe4f2c9,
  music: {
    tempo: 112,
    root: 110,
    chords: [
      [0, 3, 7],
      [5, 8, 12],
      [0, 3, 7],
      [7, 10, 14],
    ],
    melody: [12, 12, null, 15, null, 12, 10, null, 7, null, 10, 12, null, null, 10, null],
    wave: 'triangle',
  },
};

export const CITY: Landscape = {
  id: 'city',
  name: 'Ciudad nocturna',
  sky: 0x1b1446,
  layers: provisionalLayers(0x1b1446, 0x6a55d8),
  surface: 0x6cf5e4,
  nailable: 0xa79bff,
  hard: 0x4a3bb0,
  weather: 0xa9c4ff,
  dust: 0xc9c2ff,
  music: {
    tempo: 118,
    root: 116.54,
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [3, 7, 10],
      [-2, 2, 5],
    ],
    melody: [12, null, 12, 15, null, 19, null, 17, 15, null, 14, null, 10, null, 14, null],
    wave: 'square',
  },
};
