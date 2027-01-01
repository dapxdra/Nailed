import type { Rng } from '@nailed/core';
import type Phaser from 'phaser';

export type Graphics = Phaser.GameObjects.Graphics;

/** A flat strip of scenery that repeats sideways. Its y = 0 is the horizon. */
export interface BackgroundLayer {
  /** How much it moves with the world: 0 is infinitely far, 1 is where the platforms are. */
  readonly parallax: number;
  /** Own movement, in pixels per second. For clouds and lights. */
  readonly drift: number;
  /** Width of the drawing, which must match at both ends. */
  readonly period: number;
  draw(g: Graphics, period: number): void;
  /** What changes with the time, over the drawing. Called every frame, so it has to be small. */
  animate?(g: Graphics, time: number, period: number): void;
}

/** Song of a landscape. Notes are semitones over the root. */
export interface MusicStyle {
  /** Beats per minute. */
  readonly tempo: number;
  /** Frequency of the lowest note, in hertz. */
  readonly root: number;
  /** One chord per bar. */
  readonly chords: readonly (readonly [number, number, number])[];
  /** Melody of the last layer: a note or a silence for each half beat of two bars. */
  readonly melody: readonly (number | null)[];
  readonly wave: OscillatorType;
}

/**
 * Scenery, colors and music of a stage. It is only looks: the rules of the stage live in `core`,
 * which does not know that landscapes exist.
 */
export interface Landscape {
  readonly id: string;
  readonly name: string;
  readonly sky: number;
  /** Sun or moon, from the horizon and with `x` as a fraction of the screen. */
  readonly light?: { readonly x: number; readonly y: number; draw(g: Graphics): void };
  /** From back to front. */
  readonly layers: readonly BackgroundLayer[];
  /** Materials of the platforms. */
  readonly surface: number;
  readonly nailable: number;
  readonly hard: number;
  /** Decoration inside the platform. The zones and their limits are already drawn. */
  drawMaterial?(g: Graphics, width: number, nailDepth: number, rng: Rng): void;
  /** Always in the air, only as decoration. */
  readonly particles?: 'snow';
  /** Lines of wind and rain, that must stand out over the sky and the scenery. */
  readonly weather: number;
  /** Dust raised by a landing. */
  readonly dust: number;
  readonly music: MusicStyle;
}
