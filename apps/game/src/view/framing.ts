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
const MARGIN_BOTTOM = 230;
/** Height of the platforms on screen: 0 is the top and 1 the bottom. */
const PLATFORM_LINE = 0.6;

/** Rescue indicator: distance above the platform, size of its bar and room for its text. */
export const INDICATOR = { above: 118, width: 260, height: 34, text: 86 } as const;
const NAIL_ZOOM = 1.18;
/** From the nail to below the feet of the character that hangs from it. */
const HANGING_HEIGHT = 120;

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

/** Gets closer to the nail, without losing the indicator, the character or the next platform. */
export function frameNail(
  jump: Framing,
  nail: { readonly x: number; readonly y: number },
  next: Platform,
  width: number,
  height: number,
): Framing {
  const highest = next.top - INDICATOR.above - INDICATOR.text;
  const lowest = nail.y + HANGING_HEIGHT;
  const zoom = Math.min(jump.zoom * NAIL_ZOOM, height / (lowest - highest));
  const growth = zoom / jump.zoom;
  // The nail stays in the same place of the screen, and everything grows around it.
  const centerX = nail.x + (jump.centerX - nail.x) / growth;
  const focusY = (highest + lowest) / 2;
  const centerY = focusY + (jump.centerY - focusY) / growth;
  const half = width / 2 / zoom;
  const halfHeight = height / 2 / zoom;
  const leftmost = nail.x - INDICATOR.width / 2 - 20;
  const rightmost = Math.max(next.right, nail.x + INDICATOR.width / 2) + 20;
  return {
    centerX: Math.min(leftmost + half, Math.max(rightmost - half, centerX)),
    centerY: Math.min(highest + halfHeight, Math.max(lowest - halfHeight, centerY)),
    zoom,
  };
}
