import type { Platform, Point } from '@nailed/core';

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
/** How much closer the camera gets to a nail. */
export const NAIL_ZOOM = 1.18;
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

/** Width of the menu at the right of the home screen, in landscape. */
export const HOME_MENU_WIDTH = 480;

/** Left side of that menu. The size of the screen is in logical pixels. */
export function homeMenuLeft(width: number): number {
  return Math.min(width - 40, width / 2 + 600) - HOME_MENU_WIDTH;
}

/** Where the feet of the character go in the home screen, and how big it is. */
function homeSpot(width: number, height: number): Point & { zoom: number } {
  if (height > width) {
    // Between the title and the buttons.
    const y = Math.min(height - 510, height * 0.62);
    const top = isShortHome(height) ? 270 : 340;
    return { x: width / 2, y, zoom: Math.min(2.5, Math.max(1, (y - top) / 145)) };
  }
  const left = homeMenuLeft(width);
  // The radio and the weights fit too.
  const zoom = Math.min(2.2, (left - 10) / 255);
  return { x: Math.max(left / 2 + 6, left - 400), y: height * 0.74, zoom };
}

/** Portrait screens with little room for the title. */
export function isShortHome(height: number): boolean {
  return height < 1150;
}

/** Camera of the home screen, close to the character that warms up. */
export function frameHome(feet: Readonly<Point>, width: number, height: number): Framing {
  const scale = uiScale(width, height);
  const spot = homeSpot(width / scale, height / scale);
  const zoom = spot.zoom * scale;
  return {
    centerX: feet.x - (spot.x * scale - width / 2) / zoom,
    centerY: feet.y - (spot.y * scale - height / 2) / zoom,
    zoom,
  };
}

/** What the camera needs to know about the jump from home to the run. */
export interface HomeJump {
  readonly home: Readonly<Point>;
  /** Where it lands. */
  readonly target: Readonly<Point>;
  readonly position: Readonly<Point>;
  /** From 0 at home to 1 in the run. */
  readonly travel: number;
}

/** Follows the character from the camera of the home screen to the one of the run. */
export function frameHomeJump(
  { home, target, position, travel }: HomeJump,
  run: Framing,
  width: number,
  height: number,
): Framing {
  const start = frameHome(home, width, height);
  const mix = (a: number, b: number) => a + (b - a) * travel;
  // What moves smoothly is the place of the character on the screen, so it never leaves it.
  const screenX = mix((home.x - start.centerX) * start.zoom, (target.x - run.centerX) * run.zoom);
  const screenY = mix((home.y - start.centerY) * start.zoom, (target.y - run.centerY) * run.zoom);
  const zoom = start.zoom * (run.zoom / start.zoom) ** travel;
  return {
    centerX: position.x - screenX / zoom,
    // The height of the jump is not followed: it has to look high.
    centerY: mix(home.y, target.y) - screenY / zoom,
    zoom,
  };
}

/**
 * Gets closer to the nail, without losing the indicator, the character or the next platform. With a
 * `growth` of 1 it only moves what it needs to show them.
 */
export function frameNail(
  jump: Framing,
  nail: { readonly x: number; readonly y: number },
  next: Platform,
  width: number,
  height: number,
  growth = NAIL_ZOOM,
): Framing {
  const highest = next.top - INDICATOR.above - INDICATOR.text;
  const lowest = nail.y + HANGING_HEIGHT;
  const zoom = Math.min(jump.zoom * growth, height / (lowest - highest));
  const grown = zoom / jump.zoom;
  // The nail stays in the same place of the screen, and everything grows around it.
  const centerX = nail.x + (jump.centerX - nail.x) / grown;
  const focusY = (highest + lowest) / 2;
  const centerY = focusY + (jump.centerY - focusY) / grown;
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
