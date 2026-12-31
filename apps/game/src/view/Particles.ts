import type Phaser from 'phaser';
import { COLORS } from './colors.ts';

type Shape = 'puff' | 'splinter' | 'star';

interface Particle {
  shape: Shape;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  gravity: number;
  size: number;
  angle: number;
  spin: number;
  color: number;
  life: number;
  duration: number;
}

const POOL_SIZE = 90;

/** Small decorations that fly around. The objects are reused, so it creates no garbage. */
export class Particles {
  readonly #pool: Particle[] = Array.from({ length: POOL_SIZE }, () => ({
    shape: 'puff',
    x: 0,
    y: 0,
    velocityX: 0,
    velocityY: 0,
    gravity: 0,
    size: 0,
    angle: 0,
    spin: 0,
    color: 0,
    life: 0,
    duration: 1,
  }));
  #next = 0;

  clear(): void {
    for (const particle of this.#pool) particle.life = 0;
  }

  dust(x: number, y: number, color: number, strength: number): void {
    const count = Math.round(5 + 7 * strength);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.#emit('puff', x + side * random(4, 16), y - 3, {
        velocityX: side * random(40, 170) * (0.5 + strength / 2),
        velocityY: -random(10, 70),
        gravity: -20,
        size: random(6, 13),
        color,
        duration: random(0.3, 0.6),
      });
    }
  }

  splinters(x: number, y: number, light: number, dark: number): void {
    for (let i = 0; i < 16; i++) {
      this.#emit(i < 11 ? 'splinter' : 'puff', x, y + random(-8, 8), {
        velocityX: -random(90, 480),
        velocityY: random(-420, 120),
        gravity: 1100,
        size: random(6, 13),
        color: i % 3 === 0 ? dark : light,
        duration: random(0.5, 0.95),
      });
    }
  }

  sparkles(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const speed = random(170, 330);
      this.#emit('star', x, y, {
        velocityX: Math.cos(angle) * speed,
        velocityY: Math.sin(angle) * speed - 90,
        gravity: 420,
        size: random(7, 12),
        color: i % 3 === 0 ? COLORS.white : i % 3 === 1 ? COLORS.yellow : COLORS.pink,
        duration: random(0.5, 0.85),
      });
    }
  }

  draw(g: Phaser.GameObjects.Graphics, deltaSeconds: number): void {
    for (const p of this.#pool) {
      if (p.life <= 0) continue;
      p.life -= deltaSeconds;
      if (p.life <= 0) continue;
      p.velocityY += p.gravity * deltaSeconds;
      p.x += p.velocityX * deltaSeconds;
      p.y += p.velocityY * deltaSeconds;
      p.angle += p.spin * deltaSeconds;
      const left = p.life / p.duration;
      if (p.shape === 'puff') {
        g.fillStyle(p.color, Math.min(1, left * 1.6) * 0.9);
        g.fillCircle(p.x, p.y, p.size * (0.45 + 0.55 * left));
      } else if (p.shape === 'splinter') {
        drawSplinter(g, p, Math.min(1, left * 3));
      } else {
        drawStar(g, p, Math.min(1, left * 2));
      }
    }
  }

  #emit(
    shape: Shape,
    x: number,
    y: number,
    values: Pick<Particle, 'velocityX' | 'velocityY' | 'gravity' | 'size' | 'color' | 'duration'>,
  ): void {
    const particle = this.#pool[this.#next];
    this.#next = (this.#next + 1) % POOL_SIZE;
    if (!particle) return;
    Object.assign(particle, values, { shape, x, y });
    particle.angle = random(0, Math.PI * 2);
    particle.spin = random(-12, 12);
    particle.life = values.duration;
  }
}

function random(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function drawSplinter(g: Phaser.GameObjects.Graphics, p: Particle, alpha: number): void {
  const dx = Math.cos(p.angle) * p.size;
  const dy = Math.sin(p.angle) * p.size;
  g.lineStyle(6, p.color, alpha);
  g.lineBetween(p.x - dx, p.y - dy, p.x + dx, p.y + dy);
}

/** Four points, with two crossed diamonds. */
function drawStar(g: Phaser.GameObjects.Graphics, p: Particle, alpha: number): void {
  const long = p.size;
  const short = p.size * 0.34;
  g.fillStyle(p.color, alpha);
  g.fillTriangle(p.x - short, p.y, p.x + short, p.y, p.x, p.y - long);
  g.fillTriangle(p.x - short, p.y, p.x + short, p.y, p.x, p.y + long);
  g.fillTriangle(p.x, p.y - short, p.x, p.y + short, p.x - long, p.y);
  g.fillTriangle(p.x, p.y - short, p.x, p.y + short, p.x + long, p.y);
}
