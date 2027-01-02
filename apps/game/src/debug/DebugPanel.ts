import { DEFAULT_BALANCE, EFFECT_KINDS, type Balance, type EffectKind } from '@nailed/core';
import type { GameScene } from '../scenes/GameScene.ts';

const STYLE = `
#debug { position: fixed; top: env(safe-area-inset-top, 0px); right: 0; z-index: 10; max-width: 300px;
  font: 13px system-ui, sans-serif; color: #fff; background: #0b132bee; border-radius: 0 0 0 8px; }
#debug summary { padding: 10px 14px; cursor: pointer; user-select: none; }
#debug .body { padding: 0 12px 12px; max-height: 70vh; overflow-y: auto; }
#debug label { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 4px 0; }
#debug input[type='number'] { width: 92px; font: inherit; font-size: 16px; }
#debug input:invalid { outline: 2px solid #ef476f; }
#debug button { font: inherit; padding: 8px; margin: 4px 4px 4px 0; }
#debug textarea { width: 100%; height: 90px; box-sizing: border-box; }
`;

const EFFECT_LABELS: Record<EffectKind, string> = {
  wind: 'viento',
  ice: 'hielo',
  rain: 'lluvia',
  moving: 'móviles',
};

/** Lowest value that does not break the simulation. */
function minimumFor(key: keyof Balance): number {
  if (key.endsWith('Seconds')) return 0.02;
  if (key === 'gravity' || key.endsWith('Speed')) return 50;
  if (key.endsWith('Width')) return 20;
  if (key === 'perfectsPerMultiplier' || key === 'maxMultiplier') return 1;
  return 0;
}

/** Development only: edits the balance of the running game. */
export function createDebugPanel(scene: GameScene): void {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const panel = document.createElement('details');
  panel.id = 'debug';
  const summary = document.createElement('summary');
  summary.textContent = 'Debug';
  showFrameRate(summary);
  const body = document.createElement('div');
  body.className = 'body';
  panel.append(summary, body);

  const seedInput = addNumber(body, 'seed (vacío = al azar)', '', 0, (value) => {
    scene.fixedSeed = value;
  });
  seedInput.max = '4294967295';
  seedInput.step = '1';

  const options = scene.simulationOptions;
  addNumber(body, 'empezar en la plataforma', '0', 0, (value) => {
    options.startPlatform = Math.floor(value ?? 0);
    scene.restart();
  });
  for (const kind of EFFECT_KINDS) {
    addCheckbox(body, `forzar ${EFFECT_LABELS[kind]}`, (checked) => {
      options.forcedEffects = options.forcedEffects.filter((other) => other !== kind);
      if (checked) options.forcedEffects.push(kind);
      scene.restart();
    });
  }

  const output = document.createElement('textarea');
  output.readOnly = true;
  output.hidden = true;

  addButton(body, 'Reiniciar', () => scene.restart());
  addButton(body, 'Repetir semilla', () => {
    scene.fixedSeed = scene.seed;
    seedInput.value = String(scene.seed);
    scene.restart();
  });
  addButton(body, 'Avión de récord', () => scene.showTestRecord());
  addButton(body, 'Copiar valores', () => {
    output.value = JSON.stringify(scene.balance, null, 2);
    // The clipboard needs HTTPS, so on a phone in the local network the text stays selected.
    output.hidden = false;
    output.select();
    void navigator.clipboard?.writeText(output.value).catch(() => undefined);
  });
  const inputs = new Map<keyof Balance, HTMLInputElement>();
  addButton(body, 'Valores iniciales', () => {
    Object.assign(scene.balance, DEFAULT_BALANCE);
    for (const [key, input] of inputs) input.value = String(DEFAULT_BALANCE[key]);
    scene.restart();
  });
  body.append(output);

  for (const key of Object.keys(DEFAULT_BALANCE) as (keyof Balance)[]) {
    const input = addNumber(body, key, String(scene.balance[key]), minimumFor(key), (value) => {
      if (value !== undefined) scene.balance[key] = value;
    });
    inputs.set(key, input);
  }
  document.body.append(panel);
}

/** Average speed of the last second, and its slowest frame. */
function showFrameRate(element: HTMLElement): void {
  let start = performance.now();
  let previous = start;
  let frames = 0;
  let slowest = 0;
  const onFrame = (now: number): void => {
    frames++;
    slowest = Math.max(slowest, now - previous);
    previous = now;
    if (now - start >= 1000) {
      const fps = Math.round((frames * 1000) / (now - start));
      element.textContent = `Debug · ${fps} FPS · peor ${Math.round(slowest)} ms`;
      start = now;
      frames = 0;
      slowest = 0;
    }
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
}

function addNumber(
  parent: HTMLElement,
  name: string,
  value: string,
  min: number,
  onChange: (value: number | undefined) => void,
): HTMLInputElement {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'decimal';
  input.step = 'any';
  input.min = String(min);
  input.value = value;
  input.addEventListener('input', () => {
    if (input.validity.valid) onChange(input.value === '' ? undefined : input.valueAsNumber);
  });
  label.append(name, input);
  parent.append(label);
  return input;
}

function addCheckbox(
  parent: HTMLElement,
  name: string,
  onChange: (checked: boolean) => void,
): void {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => {
    onChange(input.checked);
    // Give the space bar back to the game.
    input.blur();
  });
  label.append(name, input);
  parent.append(label);
}

function addButton(parent: HTMLElement, text: string, onClick: () => void): void {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', () => {
    onClick();
    // Give the space bar back to the game.
    button.blur();
  });
  parent.append(button);
}
