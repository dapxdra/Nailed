import { describe, expect, it } from 'vitest';
import { MUSIC_LAYERS, notesAt, pitch, STEPS_PER_BAR } from '../src/audio/music.ts';
import { LANDSCAPES } from '../src/config/landscapes/index.ts';

describe('music', () => {
  it('knows the notes', () => {
    expect(pitch(440, 12)).toBeCloseTo(880);
    expect(pitch(440, 3)).toBeCloseTo(523.25);
  });

  it.each(LANDSCAPES)('adds instruments with the multiplier: $id', ({ music }) => {
    const steps = music.chords.length * STEPS_PER_BAR;
    const instruments = (layers: number) =>
      new Set(
        Array.from({ length: steps }, (_, step) => notesAt(music, step, layers))
          .flat()
          .map(({ instrument }) => instrument),
      );
    for (let layers = 2; layers <= MUSIC_LAYERS; layers++) {
      expect(instruments(layers).size).toBeGreaterThan(instruments(layers - 1).size);
    }
  });

  it.each(LANDSCAPES)('has a melody of whole bars: $id', ({ music }) => {
    expect(music.melody.length % STEPS_PER_BAR).toBe(0);
  });
});
