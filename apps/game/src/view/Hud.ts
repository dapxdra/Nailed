import type { Balance, EffectKind, LandingKind, Platform, Simulation } from '@nailed/core';
import type Phaser from 'phaser';
import type { InputDevice } from '../input/OneButton.ts';
import { COLORS, cssColor } from './colors.ts';

const BUTTON_NAMES: Record<InputDevice, string> = {
  touch: 'Toca',
  mouse: 'Haz clic',
  keyboard: 'Pulsa espacio',
  gamepad: 'Pulsa A',
};

const EFFECT_NAMES: Record<EffectKind, string> = {
  wind: '¡Viento! Te empuja en el aire',
  ice: '¡Hielo! Resbalas al aterrizar',
  rain: '¡Lluvia! Menos tiempo de rescate',
  moving: '¡Plataformas móviles!',
};

const POPUPS: Record<Exclude<LandingKind, 'hopped'>, { text: string; color: number }> = {
  landed: { text: '', color: COLORS.white },
  perfect: { text: '¡Perfecto! ', color: COLORS.pole },
  rescued: { text: '¡Rescate! ', color: COLORS.green },
};

const POPUP_SECONDS = 0.9;
const BANNER_SECONDS = 2.4;
const WIND_LEVELS = 3;

function effectsOf(platform: Platform): EffectKind[] {
  const kinds: EffectKind[] = [];
  if (platform.wind !== 0) kinds.push('wind');
  if (platform.icy) kinds.push('ice');
  if (platform.rain) kinds.push('rain');
  if (platform.moveRange > 0) kinds.push('moving');
  return kinds;
}

/** Texts and indicators over the game, in screen coordinates. */
export class Hud {
  readonly #graphics: Phaser.GameObjects.Graphics;
  readonly #points: Phaser.GameObjects.Text;
  readonly #multiplier: Phaser.GameObjects.Text;
  readonly #wind: Phaser.GameObjects.Text;
  readonly #message: Phaser.GameObjects.Text;
  readonly #popup: Phaser.GameObjects.Text;

  #scale = 1;
  #width = 0;
  #multiplierY = 0;
  #windY = 0;
  #popupTime = 0;
  #popupX = 0;
  #popupY = 0;
  /** Effects already explained in this run. */
  readonly #seen = new Set<EffectKind>();
  #banner = '';
  #bannerTime = 0;
  #bannerVisible = false;
  #platform: Platform | undefined;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const text = (originX: number, originY: number) => {
      const object = scene.add.text(0, 0, '', {
        fontFamily: 'system-ui, sans-serif',
        fontStyle: 'bold',
        align: 'center',
      });
      layer.add(object.setOrigin(originX, originY));
      return object;
    };
    this.#graphics = scene.add.graphics();
    layer.add(this.#graphics);
    this.#points = text(0.5, 0);
    this.#multiplier = text(1, 0.5);
    this.#wind = text(0.5, 0);
    this.#message = text(0.5, 0.5);
    this.#popup = text(0.5, 1);
  }

  reset(): void {
    this.#seen.clear();
    this.#banner = '';
    this.#bannerTime = 0;
    this.#popupTime = 0;
    this.#platform = undefined;
  }

  layout(width: number, height: number, scale: number, safeTop: number): void {
    this.#scale = scale;
    this.#width = width;
    this.#points.setFontSize(72 * scale).setPosition(width / 2, safeTop + 14 * scale);
    this.#multiplierY = safeTop + 116 * scale;
    this.#multiplier.setFontSize(32 * scale).setPosition(width / 2 - 8 * scale, this.#multiplierY);
    this.#windY = safeTop + 164 * scale;
    this.#wind.setFontSize(26 * scale).setPosition(width / 2, this.#windY + 18 * scale);
    this.#message.setFontSize(38 * scale);
    this.#message.setPosition(width / 2, Math.max(height * 0.27, safeTop + 272 * scale));
    this.#popup.setFontSize(36 * scale);
  }

  /** Shows the points of a landing, at a position of the world. */
  showLanding(kind: Exclude<LandingKind, 'hopped'>, gained: number, x: number, y: number): void {
    const { text, color } = POPUPS[kind];
    this.#popup.setText(`${text}+${gained}`).setColor(cssColor(color));
    this.#popupTime = POPUP_SECONDS;
    this.#popupX = x;
    this.#popupY = y;
  }

  update(
    simulation: Simulation,
    balance: Balance,
    camera: Phaser.Cameras.Scene2D.Camera,
    paused: boolean,
    device: InputDevice,
    deltaSeconds: number,
  ): void {
    const { phase, score, nextPlatform } = simulation;
    this.#points.setText(String(score.points));
    this.#graphics.clear();

    const stopped = paused || phase === 'gameOver';
    this.#drawMultiplier(simulation, balance);
    this.#drawWind(stopped ? 0 : nextPlatform.wind / Math.max(1, balance.maxWind));
    if (!paused) this.#updatePopup(camera, deltaSeconds);
    // It waits for the points of the last landing, and never covers a rescue.
    const rescuing = phase === 'nailed' || phase === 'rescuing';
    this.#bannerVisible = !rescuing && this.#popupTime === 0;
    this.#updateBanner(nextPlatform, stopped || !this.#bannerVisible ? 0 : deltaSeconds);
    this.#message.setText(this.#messageFor(simulation, paused, BUTTON_NAMES[device]));
  }

  #messageFor(simulation: Simulation, paused: boolean, button: string): string {
    const { phase, platformsReached, rescues, score } = simulation;
    if (paused) return `Pausa\n${button} para seguir`;
    if (phase === 'gameOver') {
      return [
        '¡Caíste!',
        `Plataformas ${platformsReached} · Rescates ${rescues}`,
        `Mejor racha de perfectos: ${score.bestStreak}`,
        `${button} para reintentar`,
      ].join('\n');
    }
    if (this.#bannerTime > 0) return this.#bannerVisible ? this.#banner : '';
    if (platformsReached > 0) return '';
    if (phase === 'idle') return 'Mantén presionado';
    return phase === 'charging' ? 'Suelta para saltar' : '';
  }

  /** The multiplier, and one box for each perfect landing towards the next one. */
  #drawMultiplier(simulation: Simulation, balance: Balance): void {
    const { multiplier, streak } = simulation.score;
    const scale = this.#scale;
    const color = multiplier > 1 ? COLORS.pole : COLORS.white;
    this.#multiplier.setText(`x${multiplier}`).setColor(cssColor(color));

    const total = balance.perfectsPerMultiplier;
    const filled = multiplier >= balance.maxMultiplier ? total : streak % total;
    const size = 16 * scale;
    const g = this.#graphics;
    for (let i = 0; i < total; i++) {
      const x = this.#width / 2 + 8 * scale + i * (size + 7 * scale);
      const y = this.#multiplierY - size / 2;
      if (i < filled) g.fillStyle(COLORS.pole).fillRect(x, y, size, size);
      else g.lineStyle(2 * scale, COLORS.white, 0.6).strokeRect(x, y, size, size);
    }
  }

  /** An arrow whose length and number tell the strength. */
  #drawWind(wind: number): void {
    this.#wind.setVisible(wind !== 0);
    if (wind === 0) return;
    const strength = Math.min(1, Math.abs(wind));
    const level = Math.max(1, Math.ceil(strength * WIND_LEVELS));
    this.#wind.setText(`Viento ${level}/${WIND_LEVELS}`);

    const g = this.#graphics;
    const scale = this.#scale;
    const direction = Math.sign(wind);
    const half = (30 + 70 * strength) * scale * direction;
    const head = 26 * scale * direction;
    const center = this.#width / 2;
    const y = this.#windY;
    g.lineStyle(9 * scale, COLORS.white).lineBetween(center - half, y, center + half - head / 2, y);
    g.fillStyle(COLORS.white).fillTriangle(
      center + half + head / 2,
      y,
      center + half - head / 2,
      y - 16 * scale,
      center + half - head / 2,
      y + 16 * scale,
    );
  }

  #updatePopup(camera: Phaser.Cameras.Scene2D.Camera, deltaSeconds: number): void {
    this.#popupTime = Math.max(0, this.#popupTime - deltaSeconds);
    const left = this.#popupTime / POPUP_SECONDS;
    this.#popup.setVisible(left > 0);
    if (left === 0) return;
    // Follow the world while the camera moves, and rise at the same time.
    const { width, height } = camera;
    const x = (this.#popupX - camera.scrollX - width / 2) * camera.zoom + width / 2;
    const y = (this.#popupY - camera.scrollY - height / 2) * camera.zoom + height / 2;
    const margin = this.#popup.width / 2 + 8;
    this.#popup.setAlpha(Math.min(1, left * 2.5));
    this.#popup.setPosition(
      Math.min(width - margin, Math.max(margin, x)),
      y - (60 + 50 * (1 - left)) * this.#scale,
    );
  }

  /** Explains each effect the first time it appears. */
  #updateBanner(next: Platform, deltaSeconds: number): void {
    this.#bannerTime = Math.max(0, this.#bannerTime - deltaSeconds);
    if (this.#platform === next) return;
    this.#platform = next;
    const fresh = effectsOf(next).filter((kind) => !this.#seen.has(kind));
    if (fresh.length === 0) return;
    for (const kind of fresh) this.#seen.add(kind);
    this.#banner = fresh.map((kind) => EFFECT_NAMES[kind]).join('\n');
    this.#bannerTime = BANNER_SECONDS;
  }
}
