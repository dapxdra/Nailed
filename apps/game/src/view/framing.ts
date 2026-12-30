import type { Platform } from '@nailed/core';

export interface Framing {
  readonly centerX: number;
  readonly centerY: number;
  readonly zoom: number;
}

const PORTRAIT_WIDTH = 720;
const LANDSCAPE_HEIGHT = 720;
/** Room for the character behind the takeoff point, and after the next platform. */
const MARGIN_LEFT = 110;
const MARGIN_RIGHT = 50;
/** Room for the highest jump, and for the deepest nail. */
const MARGIN_TOP = 360;
const MARGIN_BOTTOM = 200;
/** Height of the platforms on screen: 0 is the top and 1 the bottom. */
const PLATFORM_LINE = 0.6;

/** Screen pixels per logical pixel, for a 720 x 1280 portrait or a 720 px tall landscape. */
export function uiScale(width: number, height: number): number {
  return width < height
    ? Math.min(width / PORTRAIT_WIDTH, height / 960)
    : Math.min(height / LANDSCAPE_HEIGHT, width / 960);
}

/** Camera that always shows the whole next platform, zooming out only when it does not fit. */
export function frameJump(
  takeoffX: number,
  current: Platform,
  next: Platform,
  width: number,
  height: number,
): Framing {
  const left = takeoffX - MARGIN_LEFT;
  const right = next.right + next.moveRange + MARGIN_RIGHT;
  const highest = Math.min(current.top, next.top);
  const lowest = Math.max(current.top, next.top);
  const line = (highest + lowest) / 2;
  const zoom = Math.min(
    uiScale(width, height),
    width / (right - left),
    (height * PLATFORM_LINE) / (line - highest + MARGIN_TOP),
    (height * (1 - PLATFORM_LINE)) / (lowest - line + MARGIN_BOTTOM),
  );
  return {
    centerX: (left + right) / 2,
    centerY: line - ((PLATFORM_LINE - 0.5) * height) / zoom,
    zoom,
  };
}
