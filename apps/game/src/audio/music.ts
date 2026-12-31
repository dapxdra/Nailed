import type { MusicStyle } from '../config/landscapes/Landscape.ts';

/** Each step is half a beat. */
export const STEPS_PER_BAR = 8;
/** The multiplier goes from x1 to x5, and each level adds one layer. */
export const MUSIC_LAYERS = 5;

export type Instrument = 'pad' | 'bass' | 'hat' | 'kick' | 'snare' | 'arpeggio' | 'melody';

export interface Note {
  readonly instrument: Instrument;
  /** First layer that plays it. */
  readonly layer: number;
  /** In hertz. Drums have no pitch: 0. */
  readonly frequency: number;
  readonly steps: number;
}

export function secondsPerStep(style: MusicStyle): number {
  return 60 / style.tempo / 2;
}

export function pitch(root: number, semitones: number): number {
  return root * 2 ** (semitones / 12);
}

/** Notes that start in a step of the song, for a number of layers. */
export function notesAt(style: MusicStyle, step: number, layers: number): Note[] {
  const inBar = step % STEPS_PER_BAR;
  const chord = style.chords[Math.floor(step / STEPS_PER_BAR) % style.chords.length];
  if (!chord) return [];
  const notes: Note[] = [];
  const add = (instrument: Instrument, layer: number, semitones: number | null, steps: number) => {
    const frequency = semitones === null ? 0 : pitch(style.root, semitones);
    if (layer <= layers) notes.push({ instrument, layer, frequency, steps });
  };

  if (inBar === 0) for (const note of chord) add('pad', 1, note, STEPS_PER_BAR);
  if (inBar === 0 || inBar === 3 || inBar === 6) add('bass', 1, chord[0] - 12, 2);
  if (inBar % 2 === 1) add('hat', 2, null, 1);
  if (inBar === 0 || inBar === 4) add('kick', 3, null, 1);
  if (inBar === 2 || inBar === 6) add('snare', 3, null, 1);
  const order = [0, 1, 2, 1] as const;
  add('arpeggio', 4, chord[order[inBar % 4] ?? 0] + 12, 1);
  const melody = style.melody[step % style.melody.length];
  if (melody !== null && melody !== undefined) add('melody', 5, melody + 12, 2);
  return notes;
}
