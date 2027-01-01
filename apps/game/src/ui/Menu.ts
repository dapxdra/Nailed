import type Phaser from 'phaser';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import type { PointerKind } from '../input/MenuInput.ts';
import { COLORS, cssColor, FONT, mixColors } from '../view/colors.ts';
import { uiScale } from '../view/framing.ts';

type Graphics = Phaser.GameObjects.Graphics;

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Control extends Box {
  draw(g: Graphics, focused: boolean, pressed: boolean): void;
  /** `at` is where it was touched, from 0 at the left to 1 at the right. */
  press(at?: number): void;
  /** Controls with a value change it with left and right. */
  adjust?(direction: number): void;
}

export interface Screen {
  build(menu: Menu): void;
  /** Darkness over the game, from 0 to 1. */
  readonly shade: number;
  onBack?(): void;
  /** Tap or click out of every control. */
  onOutside?(): void;
  /** Presses do nothing at the beginning, so an old habit does not choose anything. */
  readonly guardSeconds?: number;
  /** Position of the first control with the focus. */
  readonly initialFocus?: number;
}

export interface TextOptions {
  readonly size: number;
  readonly color?: number;
  readonly weight?: 400 | 500 | 800;
  readonly align?: 'left' | 'center' | 'right';
  readonly stroke?: number;
  readonly wrap?: number;
}

export type ButtonStyle = 'primary' | 'normal';

const FADE_SECONDS = 0.12;
const LEAVE_SECONDS = 0.22;

/**
 * Draws the current screen and moves the focus. A screen is a function that places things with the
 * methods of this class, in a space at least 720 x 960 in portrait and 960 x 720 in landscape.
 */
export class Menu {
  /** Size of the space for the screen. */
  width = 0;
  height = 0;
  /** Only keyboards and gamepads need to see where the focus is. */
  showFocus = false;
  onPress: () => void = () => undefined;

  readonly #scene: Phaser.Scene;
  readonly #layer: Phaser.GameObjects.Layer;
  readonly #shade: Graphics;
  readonly #panels: Graphics;
  readonly #controlsGraphics: Graphics;
  readonly #animationGraphics: Graphics;
  #texts: Phaser.GameObjects.Text[] = [];
  #controls: Control[] = [];
  #animations: ((g: Graphics, deltaSeconds: number) => void)[] = [];

  #screen: Screen | undefined;
  #focus = 0;
  #pressed: Control | undefined;
  #pointerDown = false;
  #time = 0;
  /** Seconds left of a screen that is already closed but still fading. */
  #leaving = 0;
  #leavingShade = 0;
  #scale = 1;
  #left = 0;
  #top = 0;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.#scene = scene;
    this.#layer = layer;
    const graphics = () => {
      const g = scene.add.graphics();
      layer.add(g);
      return g;
    };
    this.#shade = graphics();
    this.#panels = graphics();
    this.#controlsGraphics = graphics();
    this.#animationGraphics = graphics();
  }

  get isOpen(): boolean {
    return this.#screen !== undefined;
  }

  /** For what arrives late, when the player may be somewhere else. */
  isShowing(screen: Screen): boolean {
    return this.#screen === screen;
  }

  open(screen: Screen): void {
    this.#screen = screen;
    this.#focus = screen.initialFocus ?? 0;
    this.#time = 0;
    this.#pressed = undefined;
    this.#pointerDown = false;
    this.rebuild();
    this.#fade();
  }

  close(): void {
    this.#screen = undefined;
    this.rebuild();
  }

  /** Like `close`, but what is on the screen fades. */
  dismiss(): void {
    this.#leavingShade = this.#screen?.shade ?? 0;
    this.#screen = undefined;
    this.#leaving = LEAVE_SECONDS;
  }

  layout(width: number, height: number, insets: Insets): void {
    const areaWidth = width - insets.left - insets.right;
    const areaHeight = height - insets.top - insets.bottom;
    this.#scale = uiScale(areaWidth, areaHeight);
    this.#left = insets.left;
    this.#top = insets.top;
    this.width = areaWidth / this.#scale;
    this.height = areaHeight / this.#scale;
    this.#shade.clear().fillStyle(COLORS.navy).fillRect(0, 0, width, height);
    for (const g of [this.#panels, this.#controlsGraphics, this.#animationGraphics]) {
      g.setPosition(insets.left, insets.top).setScale(this.#scale);
    }
    this.rebuild();
  }

  /** Draws the screen again after something changed. The focus stays. */
  rebuild(): void {
    this.#leaving = 0;
    for (const text of this.#texts) text.destroy();
    this.#texts = [];
    this.#controls = [];
    this.#animations = [];
    this.#panels.clear();
    this.#animationGraphics.clear();
    this.#shade.setVisible(this.#screen !== undefined);
    this.#screen?.build(this);
    this.#focus = Math.min(this.#focus, Math.max(0, this.#controls.length - 1));
    this.#drawControls();
  }

  update(deltaSeconds: number): void {
    if (!this.#screen) {
      if (this.#leaving > 0) this.#leave(deltaSeconds);
      return;
    }
    const fading = this.#time <= FADE_SECONDS;
    this.#time += deltaSeconds;
    if (fading) this.#fade();
    this.#animate(deltaSeconds);
  }

  #animate(deltaSeconds: number): void {
    if (this.#animations.length === 0) return;
    this.#animationGraphics.clear();
    for (const animation of this.#animations) animation(this.#animationGraphics, deltaSeconds);
  }

  #leave(deltaSeconds: number): void {
    this.#leaving -= deltaSeconds;
    if (this.#leaving <= 0) {
      this.rebuild();
      return;
    }
    this.#animate(deltaSeconds);
    this.#setAlpha(this.#leaving / LEAVE_SECONDS, this.#leavingShade);
  }

  // Input.

  move(dx: number, dy: number): void {
    const from = this.#controls[this.#focus];
    if (!from) return;
    this.showFocus = true;
    if (dx !== 0 && from.adjust) {
      from.adjust(dx);
      return;
    }
    const centerX = from.x + from.width / 2;
    const centerY = from.y + from.height / 2;
    let best = Infinity;
    let target = this.#focus;
    this.#controls.forEach((control, i) => {
      const x = control.x + control.width / 2 - centerX;
      const y = control.y + control.height / 2 - centerY;
      const forward = x * dx + y * dy;
      if (forward <= 1) return;
      // Prefers what is straight ahead.
      const distance = forward + 2.5 * Math.abs(x * dy + y * dx);
      if (distance < best) {
        best = distance;
        target = i;
      }
    });
    this.#focus = target;
    this.#drawControls();
  }

  confirm(): void {
    this.showFocus = true;
    const control = this.#controls[this.#focus];
    if (control) this.#press(control);
  }

  back(): void {
    if (this.#isGuarded()) return;
    this.#screen?.onBack?.();
  }

  pointer(kind: PointerKind, screenX: number, screenY: number, isMouse: boolean): void {
    const x = (screenX - this.#left) / this.#scale;
    const y = (screenY - this.#top) / this.#scale;
    const index = this.#controls.findIndex(
      (c) => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height,
    );
    const control = this.#controls[index];
    switch (kind) {
      case 'move':
        // The mouse shows what is under it.
        if (!isMouse || !control || index === this.#focus) return;
        this.#focus = index;
        break;
      case 'down':
        this.showFocus = false;
        this.#pointerDown = true;
        this.#pressed = control;
        if (control) this.#focus = index;
        break;
      case 'up': {
        const pressed = this.#pressed;
        const wasDown = this.#pointerDown;
        this.#pressed = undefined;
        this.#pointerDown = false;
        this.#drawControls();
        if (!wasDown) return;
        if (pressed && pressed === control) this.#press(pressed, (x - pressed.x) / pressed.width);
        else if (!pressed && !control && !this.#isGuarded()) this.#screen?.onOutside?.();
        return;
      }
      case 'cancel':
        this.#pressed = undefined;
        this.#pointerDown = false;
        break;
    }
    this.#drawControls();
  }

  // What screens use to place things.

  control(control: Control): void {
    this.#controls.push(control);
  }

  /** Called every frame while the screen is open. */
  animate(draw: (g: Graphics, deltaSeconds: number) => void): void {
    this.#animations.push(draw);
  }

  panel({ x, y, width, height }: Box): void {
    this.#panels
      .fillStyle(COLORS.outline)
      .fillRoundedRect(x - 5, y - 5, width + 10, height + 10, 39);
    this.#panels.fillStyle(COLORS.navy).fillRoundedRect(x, y, width, height, 34);
  }

  pill({ x, y, width, height }: Box, color: number): void {
    this.#panels.fillStyle(color).fillRoundedRect(x, y, width, height, height / 2);
  }

  /** `x` is the side given by `align`, and `y` is the middle. */
  text(x: number, y: number, content: string, options: TextOptions): Phaser.GameObjects.Text {
    const {
      size,
      color = COLORS.white,
      weight = 800,
      align = 'center',
      stroke = 0,
      wrap,
    } = options;
    const text = this.#scene.add.text(
      this.#left + x * this.#scale,
      this.#top + y * this.#scale,
      content,
      {
        fontFamily: FONT,
        fontSize: size * this.#scale,
        fontStyle: String(weight),
        color: cssColor(color),
        align,
        ...(stroke > 0 && {
          stroke: cssColor(COLORS.navy),
          strokeThickness: stroke * this.#scale,
        }),
        ...(wrap !== undefined && { wordWrap: { width: wrap * this.#scale } }),
      },
    );
    text.setOrigin({ left: 0, center: 0.5, right: 1 }[align], 0.5);
    this.#layer.add(text);
    this.#texts.push(text);
    return text;
  }

  /** Moves the middle of a centered text, for animations. */
  moveText(text: Phaser.GameObjects.Text, x: number, y: number): void {
    text.setPosition(this.#left + x * this.#scale, this.#top + y * this.#scale);
  }

  /** Makes a text smaller if it is wider than the space. Returns its width. */
  fit(text: Phaser.GameObjects.Text, width: number): number {
    text.setScale(Math.min(1, (width * this.#scale) / text.width));
    return text.displayWidth / this.#scale;
  }

  button(
    box: Box,
    label: string,
    onPress: () => void,
    style: ButtonStyle = 'normal',
    maxSize = style === 'primary' ? 46 : 32,
  ): void {
    const { x, y, width, height } = box;
    const primary = style === 'primary';
    const face = primary ? COLORS.pink : COLORS.white;
    const edge = primary ? COLORS.pinkDark : 0xb9c4e0;
    const radius = Math.min(26, height / 2);
    this.control({
      ...box,
      press: onPress,
      draw: (g, focused, pressed) => {
        if (focused) drawFocus(g, box, radius);
        // It goes down when pressed.
        const down = pressed ? 6 : 0;
        g.fillStyle(edge).fillRoundedRect(x, y + 8, width, height - 8, radius);
        g.fillStyle(face).fillRoundedRect(x, y + down, width, height - 8, radius);
      },
    });
    const size = Math.min(maxSize, height * 0.44, (width * 1.55) / label.length);
    this.text(x + width / 2, y + height / 2 - 3, label, {
      size,
      color: primary ? COLORS.white : COLORS.navy,
    });
  }

  toggle(box: Box, label: string, value: boolean, names: [string, string], change: () => void) {
    const middle = box.y + box.height / 2;
    const name = this.text(box.x + box.width - 116, middle, value ? names[0] : names[1], {
      size: 28,
      weight: 500,
      align: 'right',
    });
    this.#row(box, label, 116 + this.fit(name, 80), {
      press: change,
      drawValue: (g, x, y) => {
        g.fillStyle(value ? COLORS.green : offColor());
        g.fillRoundedRect(x - 78, y - 21, 78, 42, 21);
        g.fillStyle(COLORS.white).fillCircle(value ? x - 21 : x - 57, y, 16);
      },
    });
  }

  /** One of several values, between two arrows. `change` gets 1 for the next one. */
  choice(box: Box, label: string, value: string, change: (direction: number) => void) {
    const right = box.x + box.width - 24;
    const name = this.text(0, 0, value, { size: 28, weight: 500 });
    const width = this.fit(name, 170);
    const center = right - 24 - width / 2;
    this.moveText(name, center, box.y + box.height / 2);
    this.#row(box, label, width + 72, {
      press: () => change(1),
      adjust: change,
      drawValue: (g, _x, y) => {
        g.fillStyle(COLORS.yellow);
        for (const side of [-1, 1]) {
          const base = center + side * (width / 2 + 10);
          g.fillTriangle(base, y - 10, base, y + 10, base + side * 13, y);
        }
      },
    });
  }

  /** A value from 0 to `max`, with one bar for each step. */
  level(box: Box, label: string, value: number, max: number, change: (value: number) => void) {
    const barWidth = 26;
    const gap = 8;
    const total = max * (barWidth + gap) - gap;
    const start = box.x + box.width - 24 - total;
    const set = (next: number) => change(Math.min(max, Math.max(0, next)));
    this.#row(box, label, total + 24, {
      press: (at) => {
        if (at === undefined) set(value >= max ? 0 : value + 1);
        else {
          const touched = Math.ceil((box.x + at * box.width - start) / (barWidth + gap));
          // Touching the label turns it off and on.
          set(touched < 0 ? (value > 0 ? 0 : max) : touched === value ? value - 1 : touched);
        }
      },
      adjust: (direction) => set(value + direction),
      drawValue: (g, _x, y) => {
        for (let i = 0; i < max; i++) {
          const height = 20 + i * 6;
          g.fillStyle(i < value ? COLORS.green : offColor());
          g.fillRoundedRect(start + i * (barWidth + gap), y + 22 - height, barWidth, height, 6);
        }
      },
    });
  }

  /** `used` is the room for the value, at the right. */
  #row(
    box: Box,
    label: string,
    used: number,
    value: Pick<Control, 'press' | 'adjust'> & {
      drawValue(g: Graphics, right: number, middle: number): void;
    },
  ): void {
    const { x, y, width, height } = box;
    const { press, adjust, drawValue } = value;
    this.control({
      ...box,
      press,
      ...(adjust && { adjust }),
      draw: (g, focused) => {
        if (focused) drawFocus(g, box, 22);
        g.fillStyle(COLORS.navyLight).fillRoundedRect(x, y, width, height, 22);
        if (ACCESSIBILITY.highContrast) {
          g.lineStyle(3, COLORS.white).strokeRoundedRect(x, y, width, height, 22);
        }
        drawValue(g, x + width - 24, y + height / 2);
      },
    });
    const text = this.text(x + 26, y + height / 2, label, { size: 30, weight: 500, align: 'left' });
    this.fit(text, width - used - 26 - 14);
  }

  #press(control: Control, at?: number): void {
    if (this.#isGuarded()) return;
    this.onPress();
    control.press(at);
  }

  #isGuarded(): boolean {
    return this.#time < (this.#screen?.guardSeconds ?? 0);
  }

  #drawControls(): void {
    const g = this.#controlsGraphics.clear();
    this.#controls.forEach((control, i) => {
      control.draw(g, this.showFocus && i === this.#focus, control === this.#pressed);
    });
  }

  #fade(): void {
    this.#setAlpha(Math.min(1, this.#time / FADE_SECONDS), this.#screen?.shade ?? 0);
  }

  #setAlpha(amount: number, shade: number): void {
    this.#shade.setAlpha(amount * shade);
    for (const object of [
      this.#panels,
      this.#controlsGraphics,
      this.#animationGraphics,
      ...this.#texts,
    ]) {
      object.setAlpha(amount);
    }
  }
}

/** What is off in the settings. */
function offColor(): number {
  return mixColors(COLORS.navyLight, COLORS.white, ACCESSIBILITY.highContrast ? 0.45 : 0.25);
}

export function centered(menu: Menu, width: number, height: number): Box {
  return { x: (menu.width - width) / 2, y: (menu.height - height) / 2, width, height };
}

export function drawFocus(g: Graphics, { x, y, width, height }: Box, radius: number): void {
  g.fillStyle(COLORS.yellow).fillRoundedRect(x - 7, y - 7, width + 14, height + 14, radius + 7);
}
