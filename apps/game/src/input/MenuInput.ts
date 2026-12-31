import { isFormControl } from './OneButton.ts';

export type PointerKind = 'down' | 'move' | 'up' | 'cancel';

export interface MenuHandlers {
  onMove(dx: number, dy: number): void;
  onConfirm(): void;
  /** Esc, or B. */
  onBack(): void;
  /** Start, or P. */
  onPause(): void;
  onPointer(kind: PointerKind, clientX: number, clientY: number, isMouse: boolean): void;
}

const KEY_MOVES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

/** Standard gamepad mapping. */
const PAD = { a: 0, b: 1, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;
const STICK_THRESHOLD = 0.55;

/** Directions, confirm, back and pointer. It sends everything: the game decides if it is useful. */
export class MenuInput {
  readonly #handlers: MenuHandlers;
  readonly #listeners = new AbortController();
  /** Buttons and directions that were already pressed in the last frame. */
  readonly #held = new Set<string>();

  constructor(surface: HTMLElement, handlers: MenuHandlers) {
    this.#handlers = handlers;
    const { signal } = this.#listeners;
    const pointer = (kind: PointerKind) => (event: PointerEvent) => {
      if (kind === 'down' && event.button !== 0) return;
      handlers.onPointer(kind, event.clientX, event.clientY, event.pointerType === 'mouse');
    };
    surface.addEventListener('pointerdown', pointer('down'), { signal });
    surface.addEventListener('pointermove', pointer('move'), { signal });
    window.addEventListener('pointerup', pointer('up'), { signal });
    window.addEventListener('pointercancel', pointer('cancel'), { signal });
    window.addEventListener('keydown', (event) => this.#onKey(event), { signal });
  }

  /** Gamepads have no events: call this once per frame. */
  pollGamepads(): void {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const [stickX = 0, stickY = 0] = pad.axes;
      const isDown = (button: number) => pad.buttons[button]?.pressed ?? false;
      const check = (name: string, down: boolean, action: () => void) => {
        const key = `${pad.index}:${name}`;
        if (!down) this.#held.delete(key);
        else if (!this.#held.has(key)) {
          this.#held.add(key);
          action();
        }
      };
      const { onMove, onConfirm, onBack, onPause } = this.#handlers;
      check('left', isDown(PAD.left) || stickX < -STICK_THRESHOLD, () => onMove(-1, 0));
      check('right', isDown(PAD.right) || stickX > STICK_THRESHOLD, () => onMove(1, 0));
      check('up', isDown(PAD.up) || stickY < -STICK_THRESHOLD, () => onMove(0, -1));
      check('down', isDown(PAD.down) || stickY > STICK_THRESHOLD, () => onMove(0, 1));
      check('a', isDown(PAD.a), onConfirm);
      check('b', isDown(PAD.b), onBack);
      check('start', isDown(PAD.start), onPause);
    }
  }

  destroy(): void {
    this.#listeners.abort();
  }

  #onKey(event: KeyboardEvent): void {
    if (isFormControl(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    const { onMove, onConfirm, onBack, onPause } = this.#handlers;
    const move = KEY_MOVES[event.code];
    if (move) onMove(...move);
    else if (event.repeat) return;
    else if (event.code === 'Enter' || event.code === 'Space') onConfirm();
    else if (event.code === 'Escape') onBack();
    else if (event.code === 'KeyP') onPause();
    else return;
    event.preventDefault();
  }
}
