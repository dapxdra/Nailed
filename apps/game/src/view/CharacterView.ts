import type { Balance, Simulation, SimulationEvent } from '@nailed/core';
import Phaser from 'phaser';
import { GROUND, type Skin } from '../config/skins/Skin.ts';
import { curveAt, drawOutlines, drawShapes, strokeLine, type Point, type Shape } from './shapes.ts';
import { COLORS } from './colors.ts';
import { Ribbon } from './Ribbon.ts';

type Graphics = Phaser.GameObjects.Graphics;
type Mood = 'calm' | 'focused' | 'scared' | 'happy';

/** Pixels per unit of the design guide. */
const SIZE = 0.72;
/** Light line around the whole silhouette, to see it over any landscape. */
const OUTLINE = 5;

const POLE_LENGTH = 215;
const POLE_POINTS = 16;
const ARM_POINTS = 8;

/** When nailed, the ground of the drawing is this far below the pole. */
const HANG_DISTANCE = 158;
/** Upside down, looking at the ground that gets closer. */
const FALL_ANGLE = -2.65;
const SHOULDER_REACH = 28;

/** The scarf or the braid grows with every new platform. */
const TRAIL_PER_PLATFORM = 4.4;
/** One more stripe every five platforms. */
const STRIPE_EVERY = TRAIL_PER_PLATFORM * 5;

/** From the center of the body: horizontal position, top and bottom. */
const SPEED_LINES = [
  [-48, -163, -111],
  [-3, -181, -132],
  [42, -166, -103],
  [-22, 112, 134],
  [29, 105, 137],
] as const;

/** In units of the design guide. The feet on the ground are at (0, 0). */
interface BodyPose {
  bodyX: number;
  bodyY: number;
  /** Rotation of the body over the legs. */
  lean: number;
  /** Height of the point around which everything turns. */
  pivotY: number;
  backHeelX: number;
  backHeelY: number;
  backToeX: number;
  backToeY: number;
  frontHeelX: number;
  frontHeelY: number;
  frontToeX: number;
  frontToeY: number;
  /** Shoulders, in the drawing of the body. */
  nearShoulderX: number;
  nearShoulderY: number;
  farShoulderX: number;
  farShoulderY: number;
  /** How much each arm bends away from a straight line. */
  nearBendX: number;
  nearBendY: number;
  farBendX: number;
  farBendY: number;
  /** 1 with the hands on the pole and 0 with both in the air. */
  hold: number;
  nearHandX: number;
  nearHandY: number;
  farHandX: number;
  farHandY: number;
}

interface PolePose {
  baseX: number;
  baseY: number;
  bendX: number;
  bendY: number;
  tipX: number;
  tipY: number;
  /** Where the hands are, from the base to the tip. */
  nearHand: number;
  farHand: number;
}

function standingPose({ leg, shoulder }: Skin): BodyPose {
  const footY = -leg.width / 2;
  return {
    bodyX: 0,
    bodyY: -GROUND,
    lean: 0,
    pivotY: -GROUND,
    backHeelX: -15,
    backHeelY: footY,
    backToeX: -4,
    backToeY: footY,
    frontHeelX: 13,
    frontHeelY: footY,
    frontToeX: 25,
    frontToeY: footY,
    nearShoulderX: shoulder.x,
    nearShoulderY: shoulder.y,
    farShoulderX: 24,
    farShoulderY: -1,
    nearBendX: 0,
    nearBendY: 17,
    farBendX: 0,
    farBendY: 9,
    hold: 1,
    // Used only when falling.
    nearHandX: -70,
    nearHandY: 1 - GROUND,
    farHandX: 34,
    farHandY: -57 - GROUND,
  };
}

function createPolePose(): PolePose {
  return { baseX: 0, baseY: 0, bendX: 0, bendY: 0, tipX: 0, tipY: 0, nearHand: 0, farHand: 0 };
}

/** Moves every value of a pose towards another one. */
function approach<T extends { [K in keyof T]: number }>(pose: T, target: T, amount: number): void {
  for (const key of Object.keys(pose) as (keyof T)[]) {
    pose[key] = (pose[key] + (target[key] - pose[key]) * amount) as T[keyof T];
  }
}

/** A character and its pole. Only reads the simulation: every movement here is decoration. */
export class CharacterView {
  readonly #balance: Balance;
  readonly #skin: Skin;
  readonly #trail: Ribbon;
  /** Poses go smoothly from the last one to the one they should have. */
  readonly #body: BodyPose;
  readonly #pole = createPolePose();
  readonly #poleTarget = createPolePose();

  #fresh = true;
  #time = 0;
  /** Where the feet are, in the world. */
  #x = 0;
  #y = 0;
  #lastX = 0;
  #lastY = 0;
  #velocityX = 0;
  #velocityY = 0;
  #offsetX = 0;
  #offsetY = 0;
  /** Rotation of everything but the pole. */
  #angle = 0;
  /** Spring that bends the knees on landing. 0 is at rest. */
  #squash = 0;
  #squashSpeed = 0;
  /** Spring that swings the light parts. */
  #swing = 0;
  #swingSpeed = 0;
  #scaleX = 1;
  #scaleY = 1;
  /** Vibration of the pole after a hit or a release. */
  #shake = 0;
  #happyTime = 0;
  #fallTime = 0;
  /** After the end of the run it keeps falling out of the screen. */
  #fallSpeed = 0;
  #trailLength: number;

  constructor(balance: Balance, skin: Skin) {
    this.#balance = balance;
    this.#skin = skin;
    this.#body = standingPose(skin);
    this.#trail = new Ribbon(skin.trail.width, 775);
    this.#trailLength = skin.trail.length;
  }

  /** Center of the body, in the world. */
  get center(): Point {
    return this.#toWorld(this.#fromBody(0, 0));
  }

  reset(): void {
    this.#fresh = true;
    this.#offsetX = 0;
    this.#offsetY = 0;
    this.#angle = 0;
    this.#squash = 0;
    this.#squashSpeed = 0;
    this.#swing = 0;
    this.#swingSpeed = 0;
    this.#velocityX = 0;
    this.#velocityY = 0;
    this.#shake = 0;
    this.#happyTime = 0;
    this.#fallTime = 0;
    this.#fallSpeed = 0;
    this.#trailLength = this.#skin.trail.length;
  }

  onEvent(event: SimulationEvent): void {
    switch (event) {
      case 'launched':
        this.#squashSpeed = -7;
        this.#shake = 1;
        break;
      case 'landed':
      case 'hopped':
        this.#squashSpeed = 11;
        break;
      case 'perfect':
        this.#squashSpeed = 13;
        this.#happyTime = 0.9;
        break;
      case 'nailed':
        this.#squashSpeed = -9;
        this.#shake = 2.2;
        this.#turnPole();
        break;
      case 'rescueStarted':
        this.#happyTime = 1.1;
        this.#turnPole();
        break;
      case 'rescued':
        this.#squashSpeed = 12;
        break;
      default:
        break;
    }
  }

  draw(g: Graphics, simulation: Simulation, x: number, y: number, deltaSeconds: number): void {
    this.#update(simulation, x, y, deltaSeconds);
    const { trail } = this.#skin;
    const falling = isFalling(simulation);
    const mood = this.#moodFor(simulation);
    // First the outline of everything, so it surrounds the silhouette without crossing it.
    this.#trail.drawOutline(g, trail, COLORS.outline, OUTLINE * SIZE);
    this.#enter(g);
    if (falling) this.#drawSpeedLines(g);
    this.#drawPole(g, OUTLINE);
    this.#drawArms(g, OUTLINE);
    this.#drawBody(g, mood, OUTLINE);
    g.restore();

    this.#trail.draw(g, trail, STRIPE_EVERY);
    this.#enter(g);
    this.#drawPole(g, 0);
    if (!falling) this.#drawFarArm(g, 0);
    this.#drawBody(g, mood, 0);
    if (falling) this.#drawFarArm(g, 0);
    this.#drawNearArm(g, 0);
    g.restore();
  }

  /** Puts the origin on the feet, in units of the design guide. */
  #enter(g: Graphics): void {
    g.save();
    g.translateCanvas(this.#x, this.#y);
    g.scaleCanvas(SIZE, SIZE);
  }

  #update(simulation: Simulation, x: number, y: number, deltaSeconds: number): void {
    this.#time += deltaSeconds;
    this.#happyTime = Math.max(0, this.#happyTime - deltaSeconds);
    this.#fallTime = isFalling(simulation) ? this.#fallTime + deltaSeconds : 0;
    if (this.#fresh) {
      this.#lastX = x;
      this.#lastY = y;
    }
    this.#updateVelocity(x, y, deltaSeconds);

    const { phase, currentPlatform } = simulation;
    const amount = 1 - Math.exp(-26 * deltaSeconds);
    this.#offsetX += (this.#targetOffset(simulation, x) - this.#offsetX) * amount;
    if (phase === 'gameOver') {
      this.#fallSpeed += this.#balance.gravity * deltaSeconds;
      this.#offsetY = Math.min(4000, this.#offsetY + this.#fallSpeed * deltaSeconds);
    } else {
      this.#fallSpeed = Math.max(0, this.#velocityY);
      const target = phase === 'nailed' ? HANG_DISTANCE * SIZE : 0;
      if (phase !== 'falling') this.#offsetY += (target - this.#offsetY) * amount;
    }
    this.#x = x + this.#offsetX;
    this.#y = y + this.#offsetY;
    this.#updateAngle(simulation, amount, deltaSeconds);
    this.#updateSprings(deltaSeconds);
    this.#updateBody(simulation, deltaSeconds);
    this.#updatePole(simulation, x, y, deltaSeconds);

    const { trail } = this.#skin;
    const grown = trail.length + TRAIL_PER_PLATFORM * currentPlatform.index;
    this.#trailLength +=
      (Math.min(trail.maxLength, grown) - this.#trailLength) * (this.#fresh ? 1 : amount * 0.3);
    const anchor = this.#toWorld(this.#fromBody(trail.anchor.x, trail.anchor.y));
    if (this.#fresh) {
      this.#trail.reset(anchor.x, anchor.y, this.#trailLength);
      this.#fresh = false;
    }
    const breeze = -800 + simulation.nextPlatform.wind * 3.75 + Math.sin(this.#time * 5) * 325;
    const floor = isGrounded(simulation)
      ? { y: y - trail.width * 0.7, left: currentPlatform.left, right: currentPlatform.right }
      : undefined;
    this.#trail.update(anchor.x, anchor.y, this.#trailLength, breeze, floor, deltaSeconds);
  }

  #updateVelocity(x: number, y: number, deltaSeconds: number): void {
    if (deltaSeconds <= 0) return;
    const beforeX = this.#velocityX;
    const beforeY = this.#velocityY;
    const follow = 1 - Math.exp(-30 * deltaSeconds);
    this.#velocityX += ((x - this.#lastX) / deltaSeconds - beforeX) * follow;
    this.#velocityY += ((y - this.#lastY) / deltaSeconds - beforeY) * follow;
    this.#lastX = x;
    this.#lastY = y;
    // The light parts stay behind when the body speeds up, and go on when it stops.
    this.#swingSpeed -= (this.#velocityX - beforeX) * 0.012 - (this.#velocityY - beforeY) * 0.008;
  }

  #targetOffset(simulation: Simulation, x: number): number {
    const { phase, nextPlatform } = simulation;
    const { reach } = this.#skin;
    if (phase === 'nailed') return -reach * SIZE;
    if (phase === 'rescuing') return -15;
    // Falling along the wall, keep the whole body outside.
    if (isFalling(simulation) && x <= nextPlatform.left) {
      return Math.min(0, nextPlatform.left - x - (reach + 22) * SIZE);
    }
    return 0;
  }

  #updateAngle(simulation: Simulation, amount: number, deltaSeconds: number): void {
    const { phase, phaseTicks } = simulation;
    if (isFalling(simulation)) {
      const target = FALL_ANGLE + Math.sin(this.#fallTime * 9) * 0.16;
      this.#angle += (target - this.#angle) * (1 - Math.exp(-14 * deltaSeconds));
      return;
    }
    if (phase === 'rescuing') {
      // A whole somersault over the edge.
      const total = Math.max(1, this.#balance.rescueJumpSeconds * 60);
      this.#angle = Math.min(1, phaseTicks / total) * Math.PI * 2;
      return;
    }
    if (this.#angle > Math.PI) this.#angle -= Math.PI * 2;
    let target = 0;
    if (phase === 'flying') target = 0.35 - 0.32 * this.#flight().reaching;
    else if (phase === 'nailed') target = 0.1 + Math.sin(this.#time * 6) * 0.14;
    this.#angle += (target - this.#angle) * amount * 0.6;
  }

  /** Moments of a jump: pushes off, tucks the legs at the top and reaches for the ground. */
  #flight(): { rising: number; tucked: number; reaching: number } {
    const fall = Phaser.Math.Clamp(this.#velocityY / 700, -1, 1);
    const rising = Math.max(0, -fall);
    const reaching = Math.max(0, fall);
    return { rising, tucked: 1 - rising - reaching, reaching };
  }

  #updateSprings(deltaSeconds: number): void {
    const steps = Math.max(1, Math.ceil(deltaSeconds * 120));
    const step = deltaSeconds / steps;
    for (let i = 0; i < steps; i++) {
      this.#squashSpeed += (-420 * this.#squash - 17 * this.#squashSpeed) * step;
      this.#squash += this.#squashSpeed * step;
      this.#swingSpeed += (-600 * this.#swing - 11 * this.#swingSpeed) * step;
      this.#swing = Phaser.Math.Clamp(this.#swing + this.#swingSpeed * step, -0.4, 0.4);
    }
    this.#shake *= Math.exp(-5.5 * deltaSeconds);
  }

  #updateBody(simulation: Simulation, deltaSeconds: number): void {
    const { phase, power } = simulation;
    const pose = standingPose(this.#skin);
    const time = this.#time;
    const reach = this.#skin.shoulderReach ?? SHOULDER_REACH;
    let bend = 0;
    switch (phase) {
      case 'idle':
      case 'landed':
        pose.bodyY += Math.sin(time * 3.2) * 1.3;
        break;
      case 'charging':
        // Sits back and pulls the pole down with the whole body.
        bend = power;
        pose.bodyX = -20 * power;
        pose.bodyY += 11 * power;
        pose.lean = -0.14 * power;
        pose.backHeelX -= 22 * power;
        pose.backToeX -= 22 * power;
        pose.frontHeelX -= 6 * power;
        pose.frontToeX -= 6 * power;
        pose.nearShoulderX -= pose.nearShoulderX * power;
        pose.nearShoulderY += (9 - pose.nearShoulderY) * power;
        pose.nearBendY = 17 + 24 * power;
        break;
      case 'flying': {
        const { rising, tucked, reaching } = this.#flight();
        const mix = (a: number, b: number, c: number) => a * rising + b * tucked + c * reaching;
        pose.backHeelX = mix(-34, -28, -8);
        pose.backHeelY = mix(-10, -15, -7);
        pose.backToeX = mix(-42, -38, 3);
        pose.backToeY = mix(-16, -20, -10);
        pose.frontHeelX = mix(-4, 6, 24);
        pose.frontHeelY = mix(-2, -9, -9);
        pose.frontToeX = mix(-14, -4, 34);
        pose.frontToeY = mix(-6, -14, -15);
        Object.assign(pose, { nearShoulderX: 0, nearShoulderY: 10, nearBendX: 12, nearBendY: 25 });
        break;
      }
      case 'rescuing':
        Object.assign(pose, {
          backHeelX: -20,
          backHeelY: -22,
          backToeX: -30,
          backToeY: -26,
          frontHeelX: 12,
          frontHeelY: -18,
          frontToeX: 2,
          frontToeY: -22,
          nearShoulderX: 0,
          nearShoulderY: 10,
          nearBendY: 25,
        });
        break;
      case 'nailed': {
        // Hangs from both arms and kicks, looking for the ground.
        const kick = Math.sin(time * 13) * 9;
        Object.assign(pose, {
          pivotY: -HANG_DISTANCE,
          backHeelX: -20 + kick,
          backHeelY: -5,
          backToeX: -10 + kick,
          backToeY: -2,
          frontHeelX: 26 + kick,
          frontHeelY: -8,
          frontToeX: 34 + kick,
          frontToeY: -3,
          nearShoulderX: -reach,
          nearShoulderY: 1,
          farShoulderX: reach,
          farShoulderY: 7,
          nearBendX: -18,
          nearBendY: 4,
          farBendX: 16,
          farBendY: -1,
        });
        break;
      }
      default: {
        const wave = Math.sin(this.#fallTime * 20);
        const kick = Math.cos(this.#fallTime * 17) * 8;
        Object.assign(pose, {
          backHeelX: -34 + kick,
          backHeelY: -10,
          backToeX: -26 + kick,
          backToeY: 2,
          frontHeelX: 34 + kick,
          frontHeelY: -12,
          frontToeX: 44 + kick,
          frontToeY: -4,
          nearShoulderX: 2 - reach,
          nearShoulderY: 6,
          farShoulderX: reach - 2,
          farShoulderY: 6,
          nearBendX: 11,
          nearBendY: 25,
          farBendX: 20,
          farBendY: 15,
          hold: 0,
          nearHandY: pose.nearHandY + wave * 16,
          farHandX: pose.farHandX + wave * 14,
        });
      }
    }
    const speed = phase === 'charging' ? 60 : isGrounded(simulation) ? 45 : 22;
    approach(this.#body, pose, this.#fresh ? 1 : 1 - Math.exp(-speed * deltaSeconds));
    const squash = Phaser.Math.Clamp(this.#squash, -0.3, 0.35) * 0.4;
    this.#scaleX = (1 + squash) * (1 + 0.05 * bend);
    this.#scaleY = (1 - squash) * (1 - 0.09 * bend);
  }

  #updatePole(simulation: Simulation, x: number, y: number, deltaSeconds: number): void {
    const { phase, power, currentPlatform, nextPlatform } = simulation;
    const pose = this.#poleTarget;
    const originX = (x - this.#x) / SIZE;
    const originY = (y - this.#y) / SIZE;
    if (phase === 'nailed') {
      // Stuck by its base, and the free end bends with the weight.
      Object.assign(pose, {
        baseX: originX + 8,
        baseY: originY,
        bendX: originX - 60,
        bendY: originY - 28,
        tipX: originX - 143,
        tipY: originY + 9,
        nearHand: 0.72,
        farHand: 0.34,
      });
    } else if (phase === 'flying') {
      this.#aimPole(pose, Phaser.Math.Clamp(this.#velocityY / 1000 - 0.2, -0.9, 0.2));
    } else if (phase === 'rescuing') {
      this.#aimPole(pose, this.#angle);
    } else if (isFalling(simulation)) {
      // Out of the hands, on the side without a wall.
      const side = x <= nextPlatform.left ? -1 : 1;
      Object.assign(pose, {
        baseX: side * 78,
        baseY: -8,
        bendX: side * 101,
        bendY: -85,
        tipX: side * 89,
        tipY: -178,
        nearHand: 0.5,
        farHand: 0.6,
      });
    } else {
      // Planted on the ground, in front of the character, who pulls its end down over the head.
      const edge = (currentPlatform.right - 4 - x) / SIZE;
      const baseX = Math.min(54, Math.max(8, edge));
      Object.assign(pose, {
        baseX,
        baseY: originY,
        bendX: baseX + 8 * power,
        bendY: -90 - 14 * power,
        tipX: baseX - 104 * power,
        tipY: -180 + 24 * power,
        nearHand: 0.36 + 0.18 * power,
        farHand: 0.45 + 0.02 * power,
      });
    }
    // While charging it follows closely, because its shape tells the power.
    const speed = phase === 'charging' ? 60 : phase === 'nailed' ? 45 : 20;
    approach(this.#pole, pose, this.#fresh ? 1 : 1 - Math.exp(-speed * deltaSeconds));
  }

  /** Carried with both hands, pointing in a direction. */
  #aimPole(pose: PolePose, angle: number): void {
    // Level, it goes by its middle. Pointing up, by its end.
    const up = Phaser.Math.Clamp(-angle / 0.9, 0, 1);
    const grip = 0.52 + 0.24 * up;
    const hands = this.#rotate(54 + 6 * up, -GROUND - 4 - 16 * up);
    const dx = Math.cos(angle) * POLE_LENGTH;
    const dy = Math.sin(angle) * POLE_LENGTH;
    pose.baseX = hands.x - dx * grip;
    pose.baseY = hands.y - dy * grip;
    pose.tipX = hands.x + dx * (1 - grip);
    pose.tipY = hands.y + dy * (1 - grip);
    pose.bendX = (pose.baseX + pose.tipX) / 2 + 9 * up;
    pose.bendY = (pose.baseY + pose.tipY) / 2 + 9 * up;
    pose.nearHand = grip - 0.07;
    pose.farHand = grip + 0.07;
  }

  /**
   * It gets nailed by the end that was planted, so its tip stays free. Turning it changes nothing
   * but the decorations of its ends, and nobody sees it spin.
   */
  #turnPole(): void {
    const p = this.#pole;
    [p.baseX, p.tipX] = [p.tipX, p.baseX];
    [p.baseY, p.tipY] = [p.tipY, p.baseY];
    p.nearHand = 1 - p.nearHand;
    p.farHand = 1 - p.farHand;
  }

  #toWorld({ x, y }: Point): Point {
    return { x: this.#x + x * SIZE, y: this.#y + y * SIZE };
  }

  /** Turns a point around the pivot. */
  #rotate(x: number, y: number): Point {
    const cos = Math.cos(this.#angle);
    const sin = Math.sin(this.#angle);
    const { pivotY } = this.#body;
    return { x: x * cos - (y - pivotY) * sin, y: pivotY + x * sin + (y - pivotY) * cos };
  }

  /** The knees absorb the landings. */
  #bodyY(): number {
    return this.#body.bodyY + Phaser.Math.Clamp(this.#squash, -0.12, 0.45) * 42;
  }

  /** From the drawing of the body to the feet. */
  #fromBody(x: number, y: number): Point {
    const { bodyX, lean } = this.#body;
    const cos = Math.cos(lean);
    const sin = Math.sin(lean);
    const localX = x * this.#scaleX;
    const localY = y * this.#scaleY;
    return this.#rotate(
      bodyX + localX * cos - localY * sin,
      this.#bodyY() + localX * sin + localY * cos,
    );
  }

  #poleAt(t: number): Point {
    const p = this.#pole;
    const base = { x: p.baseX, y: p.baseY };
    const point = curveAt(base, { x: p.bendX, y: p.bendY }, { x: p.tipX, y: p.tipY }, t);
    // The vibration is strongest at the free end.
    return { x: point.x, y: point.y + Math.sin(this.#time * 62) * this.#shake * 11 * t };
  }

  #polePart(from: number, to: number): Point[] {
    const steps = Math.max(1, Math.ceil((to - from) * POLE_POINTS));
    return Array.from({ length: steps + 1 }, (_, i) =>
      this.#poleAt(from + ((to - from) * i) / steps),
    );
  }

  /** With an `outline`, only that. Without it, the pole itself. */
  #drawPole(g: Graphics, outline: number): void {
    const { width, color, marks, leaf } = this.#skin.pole;
    const whole = this.#polePart(0, 1);
    if (outline > 0) {
      strokeLine(g, whole, width + outline * 2, COLORS.outline);
      if (leaf !== undefined) this.#drawLeaf(g, COLORS.outline, outline);
      return;
    }
    strokeLine(g, whole, width, color);
    for (const mark of marks) {
      const points = this.#polePart(mark.from, mark.to);
      if (mark.to === 1) {
        strokeLine(g, points, mark.width, mark.color);
        continue;
      }
      g.lineStyle(mark.width, mark.color);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (a && b) g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    if (leaf !== undefined) this.#drawLeaf(g, leaf, 0);
  }

  #drawLeaf(g: Graphics, color: number, grow: number): void {
    const tip = this.#poleAt(1);
    const before = this.#poleAt(0.94);
    g.save();
    g.translateCanvas(tip.x, tip.y);
    g.rotateCanvas(Math.atan2(tip.y - before.y, tip.x - before.x) + 0.7);
    g.fillStyle(color).fillEllipse(9, 0, 24 + grow * 2, 13 + grow * 2);
    g.restore();
  }

  #drawArms(g: Graphics, outline: number): void {
    this.#drawFarArm(g, outline);
    this.#drawNearArm(g, outline);
  }

  #drawNearArm(g: Graphics, outline: number): void {
    const p = this.#body;
    const free = this.#rotate(p.nearHandX, p.nearHandY);
    const shoulder = this.#fromBody(p.nearShoulderX, p.nearShoulderY);
    const bend = { x: p.nearBendX, y: p.nearBendY };
    this.#drawArm(g, shoulder, free, this.#poleAt(this.#pole.nearHand), bend, outline);
  }

  #drawFarArm(g: Graphics, outline: number): void {
    const p = this.#body;
    const free = this.#rotate(p.farHandX, p.farHandY);
    const shoulder = this.#fromBody(p.farShoulderX, p.farShoulderY);
    const bend = { x: p.farBendX, y: p.farBendY };
    this.#drawArm(g, shoulder, free, this.#poleAt(this.#pole.farHand), bend, outline);
  }

  /** Arms without elbows, like in the design guide. */
  #drawArm(g: Graphics, from: Point, free: Point, held: Point, away: Point, outline: number): void {
    const { color, width, hand } = this.#skin.arm;
    const { hold } = this.#body;
    const to = {
      x: free.x + (held.x - free.x) * hold,
      y: free.y + (held.y - free.y) * hold,
    };
    const cos = Math.cos(this.#angle);
    const sin = Math.sin(this.#angle);
    const bend = {
      x: (from.x + to.x) / 2 + away.x * cos - away.y * sin,
      y: (from.y + to.y) / 2 + away.x * sin + away.y * cos,
    };
    const points = Array.from({ length: ARM_POINTS + 1 }, (_, i) =>
      curveAt(from, bend, to, i / ARM_POINTS),
    );
    const only = outline > 0;
    strokeLine(g, points, width + outline * 2, only ? COLORS.outline : color);
    g.fillStyle(only ? COLORS.outline : hand).fillCircle(to.x, to.y, width * 0.56 + outline);
  }

  #drawBody(g: Graphics, mood: Mood, outline: number): void {
    const { body, loose, leg } = this.#skin;
    const p = this.#body;
    const only = outline > 0;
    const legs = [
      [
        this.#fromBody(-13, leg.hipY),
        this.#rotate(p.backHeelX, p.backHeelY),
        this.#rotate(p.backToeX, p.backToeY),
      ],
      [
        this.#fromBody(13, leg.hipY),
        this.#rotate(p.frontHeelX, p.frontHeelY),
        this.#rotate(p.frontToeX, p.frontToeY),
      ],
    ];
    for (const points of legs) {
      strokeLine(g, points, leg.width + outline * 2, only ? COLORS.outline : leg.color);
    }
    const draw = (shapes: readonly Shape[]): void => {
      if (only) drawOutlines(g, shapes, COLORS.outline, outline);
      else drawShapes(g, shapes);
    };
    this.#enterBody(g);
    if (loose) {
      const { x, y } = loose.pivot;
      g.save();
      g.translateCanvas(x, y);
      g.rotateCanvas(this.#swing);
      g.translateCanvas(-x, -y);
      draw(loose.shapes);
      g.restore();
    }
    draw(body);
    if (!only) this.#drawFace(g, mood);
    g.restore();
  }

  /** Puts the origin on the center of the body, with its rotation. */
  #enterBody(g: Graphics): void {
    const origin = this.#fromBody(0, 0);
    g.save();
    g.translateCanvas(origin.x, origin.y);
    g.rotateCanvas(this.#angle + this.#body.lean);
    g.scaleCanvas(this.#scaleX, this.#scaleY);
  }

  #drawFace(g: Graphics, mood: Mood): void {
    const { face } = this.#skin;
    if (mood === 'scared') {
      drawShapes(g, face.scared);
      return;
    }
    const blinking = mood === 'calm' && this.#time % 3.4 < 0.13;
    if (mood === 'happy' || blinking) {
      const { centers, color, size } = face.closedEyes;
      const lift = blinking ? 0 : size * 0.55;
      for (const { x, y } of centers) {
        const points = [
          { x: x - size, y: y + lift },
          { x, y: y - lift },
          { x: x + size, y: y + lift },
        ];
        strokeLine(g, points, 4, color);
      }
    } else {
      drawShapes(g, face.eyes);
    }
    drawShapes(g, face.mouth);
    if (mood === 'focused') drawShapes(g, face.brows);
  }

  /** White lines that say how fast it falls. */
  #drawSpeedLines(g: Graphics): void {
    const { x, y } = this.#fromBody(0, 0);
    g.lineStyle(5, COLORS.white, Math.min(1, this.#fallTime * 20) * 0.9);
    for (const [i, [offsetX, top, bottom]] of SPEED_LINES.entries()) {
      const move = Math.sin(this.#time * 23 + i * 2) * 9;
      g.lineBetween(x + offsetX, y + top + move, x + offsetX, y + bottom + move);
    }
  }

  #moodFor(simulation: Simulation): Mood {
    if (isFalling(simulation) || simulation.phase === 'nailed') return 'scared';
    if (this.#happyTime > 0) return 'happy';
    return simulation.phase === 'charging' ? 'focused' : 'calm';
  }
}

function isGrounded({ phase }: Simulation): boolean {
  return phase === 'idle' || phase === 'charging' || phase === 'landed';
}

function isFalling({ phase }: Simulation): boolean {
  return phase === 'falling' || phase === 'gameOver';
}
