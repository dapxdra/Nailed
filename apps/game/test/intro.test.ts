import { DEFAULT_BALANCE, NO_EFFECTS, Simulation, type Platform } from '@nailed/core';
import { describe, expect, it } from 'vitest';
import { setAccessibility } from '../src/config/accessibility.ts';
import { frameHomeJump, frameJump } from '../src/view/framing.ts';
import { Intro, type IntroEvent } from '../src/view/Intro.ts';
import { exerciseAt } from '../src/view/warmUp.ts';

const FRAME = 1 / 60;
const target = new Simulation(1).position;
const create = () => new Intro(target, DEFAULT_BALANCE.gravity);

/** Every frame until it lands. */
function leap(intro: Intro, onFrame: (events: readonly IntroEvent[]) => void): void {
  intro.leap();
  for (let i = 0; i < 200; i++) {
    const events = intro.update(FRAME);
    onFrame(events);
    if (events.includes('landed')) return;
  }
  throw new Error('It never landed');
}

describe('home intro', () => {
  it('warms up without moving until the run starts', () => {
    const intro = create();
    for (let i = 0; i < 2000; i++) expect(intro.update(FRAME)).toEqual([]);
    expect(intro.position).toEqual(intro.home);
    expect(intro.travel).toBe(0);
    expect(intro.state.phase).toBe('idle');
    expect(intro.state.exercise).toBeDefined();
  });

  it('only stands with less motion', () => {
    setAccessibility({ reduceMotion: true, highContrast: false });
    expect(create().state.exercise).toBeUndefined();
    setAccessibility({ reduceMotion: false, highContrast: false });
  });

  it('lands exactly where the run starts, in little more than a second', () => {
    const intro = create();
    const events: IntroEvent[] = [];
    let seconds = 0;
    leap(intro, (happened) => {
      events.push(...happened);
      seconds += FRAME;
    });
    expect(events).toEqual(['launched', 'landed']);
    expect(intro.position.x).toBeCloseTo(target.x, 6);
    expect(intro.position.y).toBeCloseTo(target.y, 6);
    expect(intro.travel).toBe(1);
    expect(seconds).toBeLessThan(1.2);
  });

  it('gives both events even if a frame lasts longer than the jump', () => {
    const intro = create();
    intro.leap();
    expect(intro.update(5)).toEqual(['launched', 'landed']);
  });

  it('jumps over the empty space between both platforms', () => {
    const intro = create();
    expect(intro.platform.right).toBeLessThan(new Simulation(1).currentPlatform.left);
    expect(intro.platform.left).toBeLessThan(intro.home.x);
  });

  it.each([
    ['phone', 780, 1688],
    ['tablet', 768, 1024],
    ['16:9', 1920, 1080],
    ['Steam Deck', 1280, 800],
    ['low phone', 1688, 780],
    ['ultrawide', 3440, 1440],
  ])('keeps the character on the screen: %s', (_name, w, h) => {
    const current: Platform = { index: 0, left: 0, right: 180, top: 0, ...NO_EFFECTS };
    for (const gap of [DEFAULT_BALANCE.minGap, DEFAULT_BALANCE.maxGap]) {
      const next: Platform = { ...current, index: 1, left: 180 + gap, right: 360 + gap };
      const run = frameJump(target.x, current, next, w, h);
      const intro = create();
      const check = () => {
        const view = frameHomeJump(intro, run, w, h);
        const x = (intro.position.x - view.centerX) * view.zoom + w / 2;
        const y = (intro.position.y - view.centerY) * view.zoom + h / 2;
        // Its body, from the feet to the hat.
        expect(x - 32 * view.zoom).toBeGreaterThan(0);
        expect(x + 32 * view.zoom).toBeLessThan(w);
        expect(y - 115 * view.zoom).toBeGreaterThan(0);
        expect(y).toBeLessThan(h);
      };
      check();
      leap(intro, check);
      // The run goes on from there without any jump of the camera.
      const last = frameHomeJump(intro, run, w, h);
      expect(last.centerX).toBeCloseTo(run.centerX, 6);
      expect(last.centerY).toBeCloseTo(run.centerY, 6);
      expect(last.zoom).toBeCloseTo(run.zoom, 6);
    }
  });
});

describe('warm-up routine', () => {
  it('goes through four exercises and starts again', () => {
    const kinds = new Set<string>();
    for (let time = 0; time < 11.7; time += 0.1) kinds.add(exerciseAt(time).kind);
    expect([...kinds]).toEqual(['stretch', 'squat', 'run', 'twirl']);
    expect(exerciseAt(11.75).kind).toBe('stretch');
  });
});
