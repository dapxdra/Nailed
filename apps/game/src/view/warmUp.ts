import { POLE_LENGTH, type BodyPose, type PolePose } from './poses.ts';

const TURN = Math.PI * 2;

/** What the character does at home, in order, and for how many seconds. Whole repetitions. */
const ROUTINE = [
  { kind: 'stretch', seconds: 3.6 },
  { kind: 'squat', seconds: 3.3 },
  { kind: 'run', seconds: 2.4 },
  { kind: 'twirl', seconds: 2.4 },
] as const;

export type ExerciseKind = (typeof ROUTINE)[number]['kind'];

export interface Exercise {
  readonly kind: ExerciseKind;
  /** Seconds since this exercise started. */
  readonly time: number;
}

export function exerciseAt(time: number): Exercise {
  let left = time % ROUTINE.reduce((total, { seconds }) => total + seconds, 0);
  for (const { kind, seconds } of ROUTINE) {
    if (left < seconds) return { kind, time: left };
    left -= seconds;
  }
  return { kind: ROUTINE[0].kind, time: 0 };
}

/** Changes the standing pose. `reach` is the distance from the center to the shoulders. */
export function warmUp(
  body: BodyPose,
  pole: PolePose,
  { kind, time }: Exercise,
  reach: number,
): void {
  const { bodyY: standing } = body;
  switch (kind) {
    case 'stretch': {
      // The pole over the head, from one side to the other.
      const side = Math.sin((time / 1.8) * TURN);
      body.lean = 0.24 * side;
      body.bodyX = 7 * side;
      raiseArms(body, reach);
      const above = 118;
      const x = body.bodyX + Math.sin(body.lean) * above;
      placePole(pole, x, standing - Math.cos(body.lean) * above, 0.32 * side, 0.27, -5);
      break;
    }
    case 'squat': {
      const depth = (1 - Math.cos((time / 1.1) * TURN)) / 2;
      body.bodyY += 25 * depth;
      body.backHeelX -= 9;
      body.backToeX -= 9;
      body.frontHeelX += 5;
      body.frontToeX += 5;
      raiseArms(body, reach);
      body.nearBendY = 14;
      body.farBendY = 14;
      // Over the shoulders, like a barbell: its ends go down a little later.
      placePole(pole, 0, body.bodyY - 4, 0, 0.29, -9 * Math.sin((time / 1.1) * TURN));
      break;
    }
    case 'run': {
      const step = Math.sin((time / 0.48) * TURN);
      const back = Math.max(0, step);
      const front = Math.max(0, -step);
      body.bodyY -= 7 * Math.abs(step);
      body.lean = 0.05 * step;
      body.backHeelX += 10 * back;
      body.backToeX += 12 * back;
      body.backHeelY -= 25 * back;
      body.backToeY -= 21 * back;
      body.frontHeelX += 8 * front;
      body.frontToeX += 10 * front;
      body.frontHeelY -= 25 * front;
      body.frontToeY -= 21 * front;
      carry(body);
      placePole(pole, 30, body.bodyY + 6, -0.42 + 0.05 * step, 0.08, 0);
      break;
    }
    case 'twirl':
      // Whole turns, so it ends as it started.
      body.bodyY += Math.sin((time / 0.8) * TURN) * 3;
      body.lean = -0.06;
      carry(body);
      placePole(pole, 50, -114, (time / 0.8) * TURN, 0.03, 0);
      break;
  }
}

function raiseArms(body: BodyPose, reach: number): void {
  Object.assign(body, {
    nearShoulderX: -reach,
    nearShoulderY: 1,
    farShoulderX: reach,
    farShoulderY: 1,
    nearBendX: -15,
    nearBendY: 4,
    farBendX: 15,
    farBendY: 4,
  });
}

function carry(body: BodyPose): void {
  Object.assign(body, { nearShoulderX: 0, nearShoulderY: 10, nearBendX: 12, nearBendY: 22 });
}

/** `grip` is the distance from the middle to each hand, and `bend` how much the middle goes up. */
function placePole(
  pole: PolePose,
  x: number,
  y: number,
  angle: number,
  grip: number,
  bend: number,
): void {
  const dx = (Math.cos(angle) * POLE_LENGTH) / 2;
  const dy = (Math.sin(angle) * POLE_LENGTH) / 2;
  pole.baseX = x - dx;
  pole.baseY = y - dy;
  pole.tipX = x + dx;
  pole.tipY = y + dy;
  pole.bendX = x;
  pole.bendY = y + bend;
  pole.nearHand = 0.5 - grip;
  pole.farHand = 0.5 + grip;
}
