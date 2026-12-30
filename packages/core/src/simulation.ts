import { DEFAULT_BALANCE, TICKS_PER_SECOND, secondsToTicks, type Balance } from './balance.ts';
import { createFirstPlatform, generatePlatform } from './generator.ts';
import { Rng } from './rng.ts';
import { chargePower, createLaunch, positionAt, resolveStep, type Launch } from './trajectory.ts';
import type { InputAction, NailState, Phase, Platform, Point, SimulationEvent } from './types.ts';

/** Separates the rescue randomness, so rescues never change the platforms of a seed. */
const RESCUE_SEED_SALT = 0x9e3779b9;

export class Simulation {
  readonly seed: number;
  readonly #balance: Readonly<Balance>;
  readonly #platformRng: Rng;
  readonly #rescueRng: Rng;

  #tick = 0;
  #phase: Phase = 'idle';
  /** Ticks since the current phase started. */
  #phaseTicks = 0;
  #position: Point;
  /** Where the character stands, or stood before the current jump. */
  #takeoff: Point;
  #current: Platform;
  #next: Platform;
  #launch: Launch | undefined;
  #nail: NailState | undefined;
  #rescueFrom: Point | undefined;
  /** Pressed right after landing: the charge starts when it recovers. */
  #chargeQueued = false;
  #platformsReached = 0;
  #rescues = 0;
  #consecutiveRescues = 0;
  #events: SimulationEvent[] = [];

  constructor(seed: number, balance: Readonly<Balance> = DEFAULT_BALANCE) {
    this.seed = seed >>> 0;
    this.#balance = balance;
    this.#platformRng = new Rng(this.seed);
    this.#rescueRng = new Rng(this.seed ^ RESCUE_SEED_SALT);
    this.#current = createFirstPlatform(balance);
    this.#next = generatePlatform(this.#current, this.#platformRng, balance);
    this.#position = { x: this.#current.left + balance.startInset, y: this.#current.top };
    this.#takeoff = this.#position;
  }

  get tick(): number {
    return this.#tick;
  }
  get phase(): Phase {
    return this.#phase;
  }
  get phaseTicks(): number {
    return this.#phaseTicks;
  }
  get position(): Readonly<Point> {
    return this.#position;
  }
  get takeoff(): Readonly<Point> {
    return this.#takeoff;
  }
  get currentPlatform(): Platform {
    return this.#current;
  }
  get nextPlatform(): Platform {
    return this.#next;
  }
  get nail(): NailState | undefined {
    return this.#nail;
  }
  get platformsReached(): number {
    return this.#platformsReached;
  }
  get rescues(): number {
    return this.#rescues;
  }
  get consecutiveRescues(): number {
    return this.#consecutiveRescues;
  }

  /** Charge from 0 to 1. Zero when not charging. */
  get power(): number {
    return this.#phase === 'charging' ? chargePower(this.#phaseTicks, this.#balance) : 0;
  }

  /** Position of the rescue marker, from 0 to 1. */
  get marker(): number {
    if (this.#phase !== 'nailed' || !this.#nail) return 0;
    const ticks = Math.max(0, this.#phaseTicks - this.#nail.impactTicks);
    const half = Math.max(1, secondsToTicks(this.#balance.markerPeriodSeconds) / 2);
    const phase = ticks % (half * 2);
    return (phase <= half ? phase : half * 2 - phase) / half;
  }

  /** Part of the rescue window still left, from 1 to 0. */
  get rescueTimeLeft(): number {
    if (this.#phase !== 'nailed' || !this.#nail) return 0;
    const ticks = Math.max(0, this.#phaseTicks - this.#nail.impactTicks);
    return Math.max(0, 1 - ticks / this.#nail.windowTicks);
  }

  /** Applies the actions of this tick, in order, and advances 1/60 of a second. */
  step(actions: readonly InputAction[] = []): readonly SimulationEvent[] {
    this.#events = [];
    if (this.#phase === 'gameOver') return this.#events;
    for (const action of actions) this.#apply(action);
    this.#tick++;
    this.#phaseTicks++;
    this.#advance();
    return this.#events;
  }

  #enter(phase: Phase, event?: SimulationEvent): void {
    this.#phase = phase;
    this.#phaseTicks = 0;
    if (event) this.#events.push(event);
  }

  #apply(action: InputAction): void {
    switch (action) {
      case 'press':
        if (this.#phase === 'idle') this.#enter('charging', 'chargeStarted');
        else if (this.#phase === 'landed') this.#chargeQueued = true;
        else if (this.#phase === 'nailed') this.#tryRescue();
        break;
      case 'release':
        this.#chargeQueued = false;
        if (this.#phase === 'charging') {
          this.#launch = createLaunch(this.#position, this.power, this.#balance);
          this.#enter('flying', 'launched');
        }
        break;
      case 'cancel':
        this.#chargeQueued = false;
        if (this.#phase === 'charging') this.#enter('idle', 'chargeCancelled');
        break;
    }
  }

  #tryRescue(): void {
    const nail = this.#nail;
    // A press during the impact freeze is ignored instead of wasting the only attempt.
    if (!nail || this.#phaseTicks < nail.impactTicks) return;
    const marker = this.marker;
    if (marker >= nail.greenStart && marker <= nail.greenEnd) {
      this.#rescueFrom = this.#position;
      this.#enter('rescuing', 'rescueStarted');
    } else {
      this.#failRescue();
    }
  }

  #failRescue(): void {
    this.#events.push('rescueFailed');
    this.#launch = { ...this.#position, velocityX: 0, velocityY: 0 };
    this.#enter('falling', 'fell');
  }

  #advance(): void {
    switch (this.#phase) {
      case 'flying':
        this.#advanceFlight();
        break;
      case 'landed':
        this.#advanceLanding();
        break;
      case 'nailed':
        this.#advanceNail();
        break;
      case 'rescuing':
        this.#advanceRescue();
        break;
      case 'falling':
        this.#advanceFall();
        break;
      default:
        break;
    }
  }

  #advanceFlight(): void {
    if (!this.#launch) return;
    const from = this.#position;
    const to = positionAt(this.#launch, this.#phaseTicks, this.#balance.gravity);
    const outcome = resolveStep(from, to, this.#current, this.#next, this.#balance.nailDepth);
    switch (outcome.kind) {
      case 'none':
        this.#position = to;
        break;
      case 'landed':
        this.#consecutiveRescues = 0;
        this.#reachNext(outcome.x, 'landed');
        break;
      case 'hopped':
        // No progress, so it does not restore the rescue time either.
        this.#standAt(outcome.x, 'hopped');
        break;
      case 'nailed':
        this.#nailAt(outcome.y);
        break;
      case 'missed': {
        const { velocityX, velocityY } = this.#launch;
        const fallSpeed = velocityY + (this.#balance.gravity * this.#phaseTicks) / TICKS_PER_SECOND;
        this.#position = this.#keepOutOfWall(from, to);
        const hitWall = this.#position !== to;
        // Same parabola, unless the wall stops it: then it drops straight down.
        this.#launch = {
          ...this.#position,
          velocityX: hitWall ? 0 : velocityX,
          velocityY: hitWall ? Math.max(0, fallSpeed) : fallSpeed,
        };
        this.#enter('falling', 'fell');
        break;
      }
    }
  }

  #keepOutOfWall(from: Point, to: Point): Point {
    const wall = this.#next.left;
    return from.x <= wall && to.x > wall && to.y > this.#next.top ? { x: wall, y: to.y } : to;
  }

  #nailAt(y: number): void {
    const balance = this.#balance;
    const seconds = Math.max(
      balance.minRescueSeconds,
      balance.rescueSeconds - balance.rescueSecondsStep * this.#consecutiveRescues,
    );
    const greenStart = this.#rescueRng.range(balance.greenZoneMinStart, balance.greenZoneMaxStart);
    this.#position = { x: this.#next.left, y };
    this.#nail = {
      x: this.#next.left,
      y,
      greenStart,
      greenEnd: greenStart + balance.greenZoneSize,
      impactTicks: secondsToTicks(balance.impactPauseSeconds),
      windowTicks: secondsToTicks(seconds),
    };
    this.#enter('nailed', 'nailed');
  }

  #advanceNail(): void {
    const nail = this.#nail;
    if (!nail) return;
    const ticks = this.#phaseTicks - nail.impactTicks;
    if (ticks <= 0) return;
    const slip = (this.#balance.nailSlipDistance * ticks) / nail.windowTicks;
    this.#position = { x: nail.x, y: nail.y + slip };
    if (ticks >= nail.windowTicks) this.#failRescue();
  }

  #advanceRescue(): void {
    const from = this.#rescueFrom;
    if (!from) return;
    const total = secondsToTicks(this.#balance.rescueJumpSeconds);
    const target = this.#next;
    const landingX = Math.min(target.right, target.left + this.#balance.rescueLandingInset);
    if (this.#phaseTicks >= total) {
      this.#rescues++;
      this.#consecutiveRescues++;
      this.#reachNext(landingX, 'rescued');
      return;
    }
    const p = this.#phaseTicks / total;
    // Up first and forward at the end, to go around the corner instead of through it.
    this.#position = {
      x: from.x + (landingX - from.x) * p * p * p,
      y: from.y + (target.top - from.y) * p - 4 * this.#balance.rescueJumpHeight * p * (1 - p),
    };
  }

  #reachNext(x: number, event: 'landed' | 'rescued'): void {
    this.#platformsReached++;
    this.#current = this.#next;
    this.#next = generatePlatform(this.#current, this.#platformRng, this.#balance);
    this.#standAt(x, event);
  }

  #standAt(x: number, event: 'landed' | 'rescued' | 'hopped'): void {
    this.#position = { x, y: this.#current.top };
    this.#takeoff = this.#position;
    this.#launch = undefined;
    this.#nail = undefined;
    this.#rescueFrom = undefined;
    this.#chargeQueued = false;
    this.#enter('landed', event);
  }

  #advanceLanding(): void {
    if (this.#phaseTicks < secondsToTicks(this.#balance.landingSeconds)) return;
    if (this.#chargeQueued) {
      this.#chargeQueued = false;
      this.#enter('charging', 'chargeStarted');
    } else {
      this.#enter('idle');
    }
  }

  #advanceFall(): void {
    if (!this.#launch) return;
    const to = positionAt(this.#launch, this.#phaseTicks, this.#balance.gravity);
    this.#position = this.#keepOutOfWall(this.#position, to);
    if (this.#phaseTicks >= secondsToTicks(this.#balance.fallSeconds)) {
      this.#enter('gameOver', 'gameOver');
    }
  }
}
