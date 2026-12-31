import Phaser from 'phaser';
import type { Trail } from '../config/skins/Skin.ts';

/** Where a ribbon can rest. It hangs from both ends. */
export interface Floor {
  readonly y: number;
  readonly left: number;
  readonly right: number;
}

const SEGMENTS = 16;
const PASSES = 10;
/** Same step for every frame rate, so the cloth always behaves the same. */
const STEP = 1 / 120;

interface Node {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

/** A piece of cloth that hangs from a point and follows it. Its length can change. */
export class Ribbon {
  readonly #width: number;
  readonly #gravity: number;
  readonly #nodes: Node[] = Array.from({ length: SEGMENTS + 1 }, () => ({
    x: 0,
    y: 0,
    oldX: 0,
    oldY: 0,
  }));
  readonly #points = this.#nodes.map(() => new Phaser.Math.Vector2());
  #length = 1;
  #elapsed = 0;
  #time = 0;
  /** Where it hangs from. */
  #x = 0;
  #y = 0;

  constructor(width: number, gravity: number) {
    this.#width = width;
    this.#gravity = gravity;
  }

  reset(x: number, y: number, length: number): void {
    this.#x = x;
    this.#y = y;
    this.#length = length;
    const segment = length / SEGMENTS;
    this.#nodes.forEach((node, i) => {
      node.x = node.oldX = x - i * segment * 0.85;
      node.y = node.oldY = y + i * segment * 0.5;
    });
  }

  update(
    x: number,
    y: number,
    length: number,
    breeze: number,
    floor: Floor | undefined,
    deltaSeconds: number,
  ): void {
    this.#length = length;
    this.#elapsed = Math.min(this.#elapsed + deltaSeconds, 0.1);
    const steps = Math.floor(this.#elapsed / STEP);
    this.#elapsed -= steps * STEP;
    const startX = this.#x;
    const startY = this.#y;
    for (let i = 1; i <= steps; i++) {
      // Share the movement among the steps, or it would be pulled in jerks.
      this.#x = startX + ((x - startX) * i) / steps;
      this.#y = startY + ((y - startY) * i) / steps;
      this.#simulate(breeze, floor);
    }
    const first = this.#nodes[0];
    if (first) {
      first.x = x;
      first.y = y;
    }
  }

  drawOutline(g: Phaser.GameObjects.Graphics, { end }: Trail, color: number, size: number): void {
    this.#nodes.forEach((node, i) => this.#points[i]?.set(node.x, node.y));
    g.lineJoin('round');
    this.#drawEnd(g, end, color, size);
    g.lineStyle(this.#width + size * 2, color).strokePoints(this.#points);
  }

  /** `stripeEvery` is the distance between stripes, so a longer ribbon shows more of them. */
  draw(
    g: Phaser.GameObjects.Graphics,
    { color, stripeColor, stripeWidth, firstStripe, end }: Trail,
    stripeEvery: number,
  ): void {
    this.#nodes.forEach((node, i) => this.#points[i]?.set(node.x, node.y));
    g.lineJoin('round');
    this.#drawEnd(g, end, color, 0);
    g.lineStyle(this.#width, color).strokePoints(this.#points);

    const segment = this.#length / SEGMENTS;
    g.lineStyle(stripeWidth, stripeColor);
    for (let at = firstStripe; at < this.#length - 3; at += stripeEvery) {
      const index = Math.min(SEGMENTS - 1, Math.floor(at / segment));
      const a = this.#nodes[index];
      const b = this.#nodes[index + 1];
      if (!a || !b) continue;
      const t = at / segment - index;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const size = this.#width / 2 / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
      const dx = -(b.y - a.y) * size;
      const dy = (b.x - a.x) * size;
      g.lineBetween(x - dx, y - dy, x + dx, y + dy);
    }
  }

  /** Round, like hair, or with two points, like a pennant. */
  #drawEnd(g: Phaser.GameObjects.Graphics, end: Trail['end'], color: number, grow: number): void {
    const last = this.#nodes[SEGMENTS];
    const before = this.#nodes[SEGMENTS - 1];
    if (!last || !before) return;
    if (end === 'round') {
      g.fillStyle(color).fillCircle(last.x, last.y, this.#width / 2 + grow);
      return;
    }
    const length = Math.hypot(last.x - before.x, last.y - before.y) || 1;
    const dx = (last.x - before.x) / length;
    const dy = (last.y - before.y) / length;
    const quarter = this.#width / 4;
    g.lineStyle(this.#width / 2 + grow * 2, color);
    for (const side of [-1, 1]) {
      const x = last.x - dy * quarter * side;
      const y = last.y + dx * quarter * side;
      const reach = 5 + grow;
      const open = 2 * side;
      g.lineBetween(x - dx, y - dy, x + dx * reach - dy * open, y + dy * reach + dx * open);
    }
  }

  #simulate(breeze: number, floor: Floor | undefined): void {
    const segment = this.#length / SEGMENTS;
    this.#time += STEP;
    for (const [i, node] of this.#nodes.entries()) {
      // Waves that travel to the end, or it would look like a stick.
      const wave = 1 + 1.5 * Math.sin(this.#time * 7 - i * 0.6);
      const velocityX = (node.x - node.oldX) * 0.97;
      const velocityY = (node.y - node.oldY) * 0.97;
      node.oldX = node.x;
      node.oldY = node.y;
      node.x += velocityX + breeze * wave * STEP * STEP;
      node.y += velocityY + this.#gravity * STEP * STEP;
    }
    for (let pass = 0; pass < PASSES; pass++) {
      const first = this.#nodes[0];
      if (first) {
        first.x = this.#x;
        first.y = this.#y;
      }
      for (let i = 1; i <= SEGMENTS; i++) {
        const a = this.#nodes[i - 1];
        const b = this.#nodes[i];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 0.001;
        const correction = (distance - segment) / distance;
        const share = i === 1 ? 1 : 0.5;
        b.x -= dx * correction * share;
        b.y -= dy * correction * share;
        if (i > 1) {
          a.x += dx * correction * 0.5;
          a.y += dy * correction * 0.5;
        }
      }
    }
    if (!floor) return;
    for (const node of this.#nodes) {
      if (node.x >= floor.left && node.x <= floor.right) node.y = Math.min(node.y, floor.y);
    }
  }
}
