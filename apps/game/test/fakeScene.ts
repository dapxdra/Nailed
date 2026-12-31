import type Phaser from 'phaser';

export interface DrawnRect {
  readonly color: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FakeGraphics {
  readonly graphics: Phaser.GameObjects.Graphics;
  /** Square and rounded rectangles, with their colors. */
  readonly rects: DrawnRect[];
  /** How many times anything was drawn. */
  calls: number;
}

/** Accepts every drawing without a screen, and remembers the rectangles. */
export function createFakeGraphics(): FakeGraphics {
  let color = 0;
  const fake: { rects: DrawnRect[]; calls: number } = { rects: [], calls: 0 };
  const graphics: unknown = new Proxy(
    {},
    {
      get:
        (_target, name) =>
        (...args: number[]) => {
          fake.calls++;
          const [x = 0, y = 0, width = 0, height = 0] = args;
          if (name === 'fillStyle') color = x;
          if (name === 'fillRect' || name === 'fillRoundedRect') {
            fake.rects.push({ color, x, y, width, height });
          }
          return graphics;
        },
    },
  );
  return Object.assign(fake, { graphics: graphics as Phaser.GameObjects.Graphics });
}

export function createFakeScene(): {
  scene: Phaser.Scene;
  layer: Phaser.GameObjects.Layer;
  drawn: FakeGraphics;
} {
  const drawn = createFakeGraphics();
  return {
    scene: { add: { graphics: () => drawn.graphics } } as unknown as Phaser.Scene,
    layer: { add: () => undefined } as unknown as Phaser.GameObjects.Layer,
    drawn,
  };
}
