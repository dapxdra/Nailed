import type Phaser from 'phaser';

type Graphics = Phaser.GameObjects.Graphics;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A flat piece of a drawing, ready to paint. */
export interface Shape {
  readonly paths: readonly (readonly Point[])[];
  readonly color: number;
  /** Thickness of a line. Without it, the shape is filled. */
  readonly width: number | undefined;
  /** Whether it is part of the silhouette, which has an ink outline. */
  readonly outlined: boolean;
}

const CURVE_STEPS = 8;
const COMMANDS = /([MLHVQZ])([^MLHVQZ]*)/g;

/** Reads the subset of SVG paths used by the design guide: absolute M, L, H, V, Q and Z. */
export function parsePath(path: string): Point[][] {
  const paths: Point[][] = [];
  let points: Point[] = [];
  let x = 0;
  let y = 0;
  const lineTo = (nextX: number, nextY: number): void => {
    x = nextX;
    y = nextY;
    points.push({ x, y });
  };
  for (const [, command, text = ''] of path.matchAll(COMMANDS)) {
    const n = (text.match(/-?[\d.]+/g) ?? []).map(Number);
    const at = (i: number): number => {
      const value = n[i];
      if (value === undefined) throw new Error(`Incomplete path: ${path}`);
      return value;
    };
    switch (command) {
      case 'M':
        points = [];
        paths.push(points);
        lineTo(at(0), at(1));
        break;
      case 'L':
        for (let i = 0; i < n.length; i += 2) lineTo(at(i), at(i + 1));
        break;
      case 'H':
        lineTo(at(0), y);
        break;
      case 'V':
        lineTo(x, at(0));
        break;
      case 'Q':
        for (let i = 0; i < n.length; i += 4) {
          const from = { x, y };
          const bend = { x: at(i), y: at(i + 1) };
          const to = { x: at(i + 2), y: at(i + 3) };
          for (let step = 1; step <= CURVE_STEPS; step++) {
            const point = curveAt(from, bend, to, step / CURVE_STEPS);
            lineTo(point.x, point.y);
          }
        }
        break;
      default:
        break;
    }
  }
  return paths;
}

/** Point of a curve with one bend. `t` goes from 0 to 1. */
export function curveAt(from: Point, bend: Point, to: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * bend.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * bend.y + t * t * to.y,
  };
}

export function fill(path: string, color: number, outlined = false): Shape {
  return { paths: parsePath(path), color, width: undefined, outlined };
}

export function line(path: string, color: number, width: number, outlined = false): Shape {
  return { paths: parsePath(path), color, width, outlined };
}

export function ellipse(
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: number,
  { degrees = 0, outlined = false } = {},
): Shape {
  const steps = Math.max(radiusX, radiusY) > 20 ? 36 : 20;
  const angle = (degrees * Math.PI) / 180;
  const points = Array.from({ length: steps }, (_, i) => {
    const turn = (i / steps) * Math.PI * 2;
    const dx = Math.cos(turn) * radiusX;
    const dy = Math.sin(turn) * radiusY;
    return {
      x: x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: y + dx * Math.sin(angle) + dy * Math.cos(angle),
    };
  });
  return { paths: [points], color, width: undefined, outlined };
}

export function circle(x: number, y: number, radius: number, color: number, outlined = false) {
  return ellipse(x, y, radius, radius, color, { outlined });
}

export function box(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  color: number,
  outlined = false,
): Shape {
  const right = x + width;
  const bottom = y + height;
  const r = radius;
  return fill(
    `M${x + r} ${y} L${right - r} ${y} Q${right} ${y} ${right} ${y + r} ` +
      `L${right} ${bottom - r} Q${right} ${bottom} ${right - r} ${bottom} ` +
      `L${x + r} ${bottom} Q${x} ${bottom} ${x} ${bottom - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y} Z`,
    color,
    outlined,
  );
}

export function drawShapes(g: Graphics, shapes: readonly Shape[]): void {
  for (const { paths, color, width } of shapes) {
    for (const points of paths) {
      if (width === undefined) {
        g.fillStyle(color);
        trace(g, points);
        g.closePath();
        g.fillPath();
      } else {
        strokeLine(g, points, width, color);
      }
    }
  }
}

/** All the outlines go before all the shapes, so they surround the whole silhouette. */
export function drawOutlines(
  g: Graphics,
  shapes: readonly Shape[],
  color: number,
  outline: number,
): void {
  for (const { paths, width, outlined } of shapes) {
    if (!outlined) continue;
    for (const points of paths) {
      if (width === undefined) {
        g.lineJoin('round');
        g.lineStyle(outline * 2, color);
        trace(g, points);
        g.closePath();
        g.strokePath();
      } else {
        strokeLine(g, points, width + outline * 2, color);
      }
    }
  }
}

/** Line with round joints and ends. */
export function strokeLine(
  g: Graphics,
  points: readonly Point[],
  width: number,
  color: number,
): void {
  g.lineJoin('round');
  g.lineStyle(width, color);
  trace(g, points);
  g.strokePath();
  g.fillStyle(color);
  for (const end of [points[0], points.at(-1)]) {
    if (end) g.fillCircle(end.x, end.y, width / 2);
  }
}

function trace(g: Graphics, points: readonly Point[]): void {
  g.beginPath();
  points.forEach(({ x, y }, i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
}
