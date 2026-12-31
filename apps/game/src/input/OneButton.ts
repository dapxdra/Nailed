import type { InputAction } from '@nailed/core';

export type InputDevice = 'touch' | 'mouse' | 'keyboard' | 'gamepad';

export interface OneButtonHandlers {
  onAction(action: InputAction, time: number): void;
  /** The gamepad in use was disconnected. */
  onGamepadLost(): void;
  /** Whether a pointer is over a button of the interface, so it is not the one of the game. */
  isInterface(clientX: number, clientY: number): boolean;
}

/** Standard gamepad mapping: button 0 is A. */
const GAMEPAD_A = 0;

/** Joins touch, left click, space bar and the A button into a single button. */
export class OneButton {
  device: InputDevice = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';

  readonly #handlers: OneButtonHandlers;
  /** Everything held right now. Only the first press and the last release count. */
  readonly #held = new Set<string>();
  readonly #listeners = new AbortController();

  constructor(surface: HTMLElement, handlers: OneButtonHandlers) {
    this.#handlers = handlers;
    const { signal } = this.#listeners;

    surface.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || handlers.isInterface(event.clientX, event.clientY)) return;
        const device = event.pointerType === 'mouse' ? 'mouse' : 'touch';
        this.#press(`pointer:${event.pointerId}`, device, event.timeStamp);
      },
      { signal },
    );
    // On window, to also catch a release outside the game.
    window.addEventListener(
      'pointerup',
      (event) => this.#release(`pointer:${event.pointerId}`, event.timeStamp),
      { signal },
    );
    window.addEventListener(
      'pointercancel',
      (event) => {
        if (this.#held.delete(`pointer:${event.pointerId}`) && this.#held.size === 0) {
          this.#handlers.onAction('cancel', event.timeStamp);
        }
      },
      { signal },
    );
    surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });

    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code !== 'Space' || isFormControl(event.target)) return;
        event.preventDefault();
        if (!event.repeat) this.#press('space', 'keyboard', event.timeStamp);
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      (event) => {
        if (event.code === 'Space') this.#release('space', event.timeStamp);
      },
      { signal },
    );

    window.addEventListener(
      'gamepaddisconnected',
      () => {
        if (this.device !== 'gamepad') return;
        this.releaseAll();
        this.#handlers.onGamepadLost();
      },
      { signal },
    );
  }

  /** Gamepads have no button events: call this once per frame. */
  pollGamepads(now: number): void {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const source = `gamepad:${pad.index}`;
      const pressed = pad.buttons[GAMEPAD_A]?.pressed ?? false;
      if (pressed && !this.#held.has(source)) this.#press(source, 'gamepad', now);
      else if (!pressed && this.#held.has(source)) this.#release(source, now);
    }
  }

  /** Forgets what is held. After losing the focus, its release may never arrive. */
  releaseAll(): void {
    this.#held.clear();
  }

  destroy(): void {
    this.#listeners.abort();
  }

  #press(source: string, device: InputDevice, time: number): void {
    const first = this.#held.size === 0;
    this.#held.add(source);
    this.device = device;
    if (first) this.#handlers.onAction('press', time);
  }

  #release(source: string, time: number): void {
    if (this.#held.delete(source) && this.#held.size === 0) {
      this.#handlers.onAction('release', time);
    }
  }
}

/** The debug panel uses normal web controls. */
export function isFormControl(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && target.closest('input, textarea, button, summary') !== null
  );
}
