import {
  DEFAULT_BALANCE,
  Rng,
  Simulation,
  chargePower,
  secondsToTicks,
  simulateFlight,
  type FlightOutcome,
  type InputAction,
  type RecordedInput,
} from '../src/index.ts';

/** Charge ticks, on the way up, whose flight ends in `kind`. */
export function ticksFor(simulation: Simulation, kind: FlightOutcome['kind']): number[] {
  const { position, currentPlatform, nextPlatform } = simulation;
  const result: number[] = [];
  for (let ticks = 0; ticks <= secondsToTicks(DEFAULT_BALANCE.chargeSeconds); ticks++) {
    const power = chargePower(ticks, DEFAULT_BALANCE);
    const outcome = simulateFlight(position, power, currentPlatform, nextPlatform, DEFAULT_BALANCE);
    if (outcome.kind === kind) result.push(ticks);
  }
  return result;
}

export interface BotOptions {
  readonly seed: number;
  readonly nailChance: number;
  readonly mistakeChance: number;
  readonly maxPlatforms: number;
}

/** Plays a whole run, choosing between clean landings, nails and mistakes. */
export function playBot(options: BotOptions): { inputs: RecordedInput[]; simulation: Simulation } {
  const simulation = new Simulation(options.seed);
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
      const candidates = ticksFor(simulation, kind);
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
