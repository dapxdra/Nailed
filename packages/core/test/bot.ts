import {
  DEFAULT_BALANCE,
  Rng,
  Simulation,
  chargePower,
  isPerfect,
  secondsToTicks,
  simulateFlight,
  type FlightOutcome,
  type InputAction,
  type RecordedInput,
  type SimulationOptions,
} from '../src/index.ts';

export type Outcome = FlightOutcome['kind'] | 'perfect' | 'slipped';

/** Charge ticks, on the way up, whose jump ends in `kind` if the button is pressed now. */
export function ticksFor(simulation: Simulation, kind: Outcome): number[] {
  const { position, currentPlatform, nextPlatform, nextPlatformTicks } = simulation;
  const slide = nextPlatform.icy ? DEFAULT_BALANCE.iceSlideDistance : 0;
  const result: number[] = [];
  for (let ticks = 0; ticks <= secondsToTicks(DEFAULT_BALANCE.chargeSeconds); ticks++) {
    const power = chargePower(ticks, DEFAULT_BALANCE);
    const outcome = simulateFlight(
      position,
      power,
      currentPlatform,
      nextPlatform,
      DEFAULT_BALANCE,
      nextPlatformTicks + ticks,
    );
    if (outcome.kind !== 'landed') {
      if (outcome.kind === kind) result.push(ticks);
    } else if (outcome.x + slide > nextPlatform.right) {
      if (kind === 'slipped') result.push(ticks);
    } else if (kind === 'landed') {
      result.push(ticks);
    } else if (kind === 'perfect' && isPerfect(outcome.x, nextPlatform, DEFAULT_BALANCE)) {
      result.push(ticks);
    }
  }
  return result;
}

export interface BotOptions {
  readonly seed: number;
  readonly nailChance: number;
  readonly mistakeChance: number;
  readonly maxPlatforms: number;
  /** How often it aims for the center. */
  readonly perfectChance?: number;
  readonly simulation?: SimulationOptions;
}

/** Plays a whole run, choosing between clean landings, nails and mistakes. */
export function playBot(options: BotOptions): { inputs: RecordedInput[]; simulation: Simulation } {
  const simulation = new Simulation(options.seed, DEFAULT_BALANCE, options.simulation);
  const rng = new Rng(options.seed ^ 0x5bd1e995);
  const inputs: RecordedInput[] = [];
  let releaseAfter: number | undefined;
  let missRescue = false;

  while (simulation.phase !== 'gameOver' && simulation.tick < 60 * 60 * 10) {
    let action: InputAction | undefined;
    if (simulation.phase === 'idle') {
      const giveUp =
        simulation.platformsReached >= options.maxPlatforms || rng.next() < options.mistakeChance;
      const kind = giveUp ? 'missed' : rng.next() < options.nailChance ? 'nailed' : 'landed';
      const perfect = kind === 'landed' && rng.next() < (options.perfectChance ?? 0);
      const candidates = ticksFor(simulation, perfect ? 'perfect' : kind);
      releaseAfter = candidates[rng.int(0, candidates.length - 1)] ?? 0;
      missRescue = rng.next() < options.mistakeChance;
      action = 'press';
    } else if (simulation.phase === 'charging' && simulation.phaseTicks === releaseAfter) {
      action = 'release';
    } else if (simulation.phase === 'nailed' && simulation.nail) {
      const { greenStart, greenEnd, impactTicks } = simulation.nail;
      const inGreen = simulation.marker >= greenStart && simulation.marker <= greenEnd;
      if (simulation.phaseTicks >= impactTicks && inGreen !== missRescue) action = 'press';
    }
    if (action) inputs.push({ tick: simulation.tick, action });
    simulation.step(action ? [action] : []);
  }
  return { inputs, simulation };
}
