/** In units of the design guide. The feet on the ground are at (0, 0). */
export interface BodyPose {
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

export interface PolePose {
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

export const POLE_LENGTH = 215;
