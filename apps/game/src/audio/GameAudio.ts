import type { MusicStyle } from '../config/landscapes/Landscape.ts';
import type { Voice } from '../config/skins/Skin.ts';
import { MAX_VOLUME, type Settings } from '../save/SaveData.ts';
import { notesAt, pitch, secondsPerStep, STEPS_PER_BAR, type Note } from './music.ts';
import { playNoise, playTone, whiteNoise } from './synth.ts';

/** Notes are scheduled this long before they sound, so a slow frame does not delay them. */
const LOOK_AHEAD = 0.2;
const MUSIC_GAIN = 1.3;
const EFFECTS_GAIN = 1.8;
const OPEN_FILTER = 16_000;
const MUFFLED_FILTER = 420;

export interface AudioState {
  readonly style: MusicStyle;
  /** Layers of the music that play, from 1 to 5. */
  readonly layers: number;
  /** Everything but the marker matters less: the music sounds far away. */
  readonly muffled: boolean;
  /** From -1 to 1. */
  readonly wind: number;
  /** From 0 to 1, or undefined when not charging. */
  readonly power: number | undefined;
}

interface Nodes {
  readonly context: AudioContext;
  readonly music: GainNode;
  readonly musicFilter: BiquadFilterNode;
  readonly effects: GainNode;
  readonly wind: GainNode;
  readonly windFilter: BiquadFilterNode;
  readonly charge: GainNode;
  readonly chargeTone: OscillatorNode;
}

function volume(level: number, gain: number): number {
  return gain * (level / MAX_VOLUME) ** 1.6;
}

/** Every sound is made with code. Browsers only allow it after the first press. */
export class GameAudio {
  #nodes: Nodes | undefined;
  #settings: Readonly<Settings>;
  #voice: Voice;
  #active = true;
  #style: MusicStyle | undefined;
  #step = 0;
  #nextStepTime = 0;

  constructor(settings: Readonly<Settings>, voice: Voice) {
    this.#settings = settings;
    this.#voice = voice;
  }

  /** Call it on every press: only then the browser lets the sound start. */
  unlock(): void {
    this.#nodes ??= createNodes();
    this.applySettings(this.#settings);
    if (this.#active && this.#nodes?.context.state !== 'running') this.#resume();
  }

  setActive(active: boolean): void {
    this.#active = active;
    if (active) this.#resume();
    else void this.#nodes?.context.suspend().catch(() => undefined);
  }

  setVoice(voice: Voice): void {
    this.#voice = voice;
  }

  applySettings(settings: Readonly<Settings>): void {
    this.#settings = settings;
    const nodes = this.#nodes;
    if (!nodes) return;
    const now = nodes.context.currentTime;
    nodes.music.gain.setTargetAtTime(volume(settings.music, MUSIC_GAIN), now, 0.03);
    nodes.effects.gain.setTargetAtTime(volume(settings.effects, EFFECTS_GAIN), now, 0.03);
  }

  /** Once per frame. */
  update({ style, layers, muffled, wind, power }: AudioState): void {
    const nodes = this.#running();
    if (!nodes) return;
    const now = nodes.context.currentTime;
    const cutoff = muffled ? MUFFLED_FILTER : OPEN_FILTER;
    nodes.musicFilter.frequency.setTargetAtTime(cutoff, now, 0.05);
    const strength = Math.min(1, Math.abs(wind));
    nodes.wind.gain.setTargetAtTime(strength * 0.3, now, 0.25);
    nodes.windFilter.frequency.setTargetAtTime(280 + 520 * strength, now, 0.25);
    nodes.charge.gain.setTargetAtTime(power === undefined ? 0 : 0.05, now, 0.015);
    if (power !== undefined) {
      nodes.chargeTone.frequency.setTargetAtTime(170 + 330 * power, now, 0.01);
    }
    this.#scheduleMusic(nodes, style, layers);
  }

  press(): void {
    this.#play(({ context, effects }, start) => {
      playTone(context, effects, {
        wave: 'triangle',
        from: 520,
        to: 700,
        start,
        seconds: 0.07,
        volume: 0.25,
      });
    });
  }

  launch(): void {
    this.#play(({ context, effects }, start) => {
      playNoise(context, effects, {
        start,
        seconds: 0.24,
        volume: 0.22,
        filter: 'bandpass',
        frequency: 500,
        to: 2200,
      });
    });
    this.#speak([0, 5], 0.16);
  }

  land(): void {
    this.#play((nodes, start) => thump(nodes, start, 0.5));
  }

  /** Each perfect of the streak sounds higher. */
  perfect(streak: number): void {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const base = scale[Math.min(streak, scale.length) - 1] ?? 0;
    this.#play((nodes, start) => {
      thump(nodes, start, 0.35);
      [0, 4, 7].forEach((interval, i) => {
        playTone(nodes.context, nodes.effects, {
          wave: 'sine',
          from: pitch(659.26, base + interval),
          start: start + i * 0.055,
          seconds: 0.32,
          volume: 0.24,
        });
      });
    });
    this.#speak([4, 7, 12], 0.12);
  }

  /** The dry hit of the pole going into the wall. */
  nail(): void {
    this.#play(({ context, effects }, start) => {
      playNoise(context, effects, {
        start,
        seconds: 0.045,
        volume: 0.8,
        filter: 'bandpass',
        frequency: 1500,
      });
      playTone(context, effects, {
        wave: 'square',
        from: 420,
        to: 190,
        start,
        seconds: 0.05,
        volume: 0.4,
      });
      playTone(context, effects, {
        wave: 'triangle',
        from: 210,
        to: 55,
        start,
        seconds: 0.16,
        volume: 0.9,
      });
    });
    this.#speak([7, 8, 7, 8], 0.14, 0.12);
  }

  rescue(): void {
    this.#play(({ context, effects }, start) => {
      [0, 7, 12].forEach((interval, i) => {
        playTone(context, effects, {
          wave: 'triangle',
          from: pitch(440, interval),
          start: start + i * 0.06,
          seconds: 0.2,
          volume: 0.3,
        });
      });
    });
  }

  fall(): void {
    this.#play(({ context, effects }, start) => {
      const { wave, pitch: from } = this.#voice;
      playTone(context, effects, {
        wave,
        from: from * 1.7,
        to: from * 0.45,
        start,
        seconds: 0.55,
        volume: loudness(wave) * 0.2,
      });
    });
  }

  record(): void {
    this.#play(({ context, effects }, start) => {
      [0, 4, 7, 12, 7, 12].forEach((interval, i) => {
        playTone(context, effects, {
          wave: 'triangle',
          from: pitch(523.25, interval),
          start: start + 0.1 + i * 0.09,
          seconds: i === 5 ? 0.6 : 0.16,
          volume: 0.28,
        });
      });
    });
  }

  /** The skin says something short: some notes over its own pitch. */
  #speak(intervals: readonly number[], volume: number, delay = 0): void {
    this.#play(({ context, effects }, now) => {
      const { wave, pitch: base, step } = this.#voice;
      const start = now + delay;
      const loud = loudness(wave) * volume;
      if (step === 0) {
        // Slow talkers slide from the first note to the last.
        const from = pitch(base, intervals[0] ?? 0);
        const to = pitch(base, (intervals.at(-1) ?? 0) + 3);
        playTone(context, effects, { wave, from, to, start, seconds: 0.2, volume: loud });
        return;
      }
      intervals.forEach((interval, i) => {
        const from = pitch(base, interval);
        const seconds = step + 0.03;
        const at = start + i * step;
        playTone(context, effects, { wave, from, start: at, seconds, volume: loud });
      });
    });
  }

  #play(sound: (nodes: Nodes, start: number) => void): void {
    const nodes = this.#running();
    if (nodes && this.#settings.effects > 0) sound(nodes, nodes.context.currentTime);
  }

  #running(): Nodes | undefined {
    return this.#nodes?.context.state === 'running' ? this.#nodes : undefined;
  }

  #resume(): void {
    // It fails without a press, and then the next one tries again.
    void this.#nodes?.context.resume().catch(() => undefined);
  }

  #scheduleMusic(nodes: Nodes, style: MusicStyle, layers: number): void {
    const now = nodes.context.currentTime;
    // First time, or after a long stop.
    if (this.#nextStepTime < now - 0.1) this.#nextStepTime = now + 0.05;
    while (this.#nextStepTime < now + LOOK_AHEAD) {
      // A new song waits for the next bar.
      if (this.#style !== style && (!this.#style || this.#step % STEPS_PER_BAR === 0)) {
        this.#style = style;
        this.#step = 0;
      }
      const current = this.#style ?? style;
      const seconds = secondsPerStep(current);
      if (this.#settings.music > 0) {
        for (const note of notesAt(current, this.#step, layers)) {
          playNote(nodes, current, note, this.#nextStepTime, seconds * note.steps);
        }
      }
      this.#step++;
      this.#nextStepTime += seconds;
    }
  }
}

/** Waves with more harmonics sound louder. */
function loudness(wave: OscillatorType): number {
  return wave === 'square' || wave === 'sawtooth' ? 0.45 : 1;
}

function thump({ context, effects }: Nodes, start: number, volume: number): void {
  playTone(context, effects, { wave: 'sine', from: 170, to: 60, start, seconds: 0.12, volume });
  playNoise(context, effects, {
    start,
    seconds: 0.07,
    volume: volume * 0.4,
    filter: 'lowpass',
    frequency: 900,
  });
}

function playNote(
  { context, music }: Nodes,
  style: MusicStyle,
  { instrument, frequency }: Note,
  start: number,
  seconds: number,
): void {
  const tone = (wave: OscillatorType, volume: number, attack: number, length = seconds) =>
    playTone(context, music, { wave, from: frequency, start, seconds: length, volume, attack });
  switch (instrument) {
    case 'pad':
      tone('triangle', 0.08, 0.12, seconds * 1.05);
      break;
    case 'bass':
      tone('triangle', 0.34, 0.01, seconds * 0.8);
      break;
    case 'arpeggio':
      tone('sine', 0.12, 0.005);
      break;
    case 'melody':
      tone(style.wave, 0.17 * loudness(style.wave), 0.01, seconds * 0.9);
      break;
    case 'hat':
      playNoise(context, music, {
        start,
        seconds: 0.04,
        volume: 0.1,
        filter: 'highpass',
        frequency: 7000,
      });
      break;
    case 'snare':
      playNoise(context, music, {
        start,
        seconds: 0.11,
        volume: 0.2,
        filter: 'bandpass',
        frequency: 1900,
      });
      break;
    case 'kick':
      playTone(context, music, {
        wave: 'sine',
        from: 140,
        to: 45,
        start,
        seconds: 0.14,
        volume: 0.55,
      });
      break;
  }
}

function createNodes(): Nodes | undefined {
  if (typeof AudioContext === 'undefined') return undefined;
  const context = new AudioContext({ latencyHint: 'interactive' });
  // It only acts if many sounds meet, to avoid distortion.
  const limiter = context.createDynamicsCompressor();
  limiter.connect(context.destination);

  const music = new GainNode(context, { gain: 0 });
  const musicFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: OPEN_FILTER });
  music.connect(musicFilter).connect(limiter);
  const effects = new GainNode(context, { gain: 0 });
  effects.connect(limiter);

  const wind = new GainNode(context, { gain: 0 });
  const windFilter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 300, Q: 0.8 });
  const windNoise = context.createBufferSource();
  windNoise.buffer = whiteNoise(context);
  windNoise.loop = true;
  windNoise.connect(windFilter).connect(wind).connect(effects);
  windNoise.start();

  const charge = new GainNode(context, { gain: 0 });
  const chargeTone = new OscillatorNode(context, { type: 'triangle', frequency: 170 });
  chargeTone.connect(charge).connect(effects);
  chargeTone.start();

  return { context, music, musicFilter, effects, wind, windFilter, charge, chargeTone };
}
