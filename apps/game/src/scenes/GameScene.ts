import {
  DEFAULT_BALANCE,
  Simulation,
  simulateFlight,
  type Balance,
  type EffectKind,
  type InputAction,
  type SimulationEvent,
} from '@nailed/core';
import Phaser from 'phaser';
import { GameAudio } from '../audio/GameAudio.ts';
import { landscapeAt } from '../config/landscapes/index.ts';
import { findSkin } from '../config/skins/index.ts';
import { TEXTS } from '../config/texts.ts';
import { MenuInput } from '../input/MenuInput.ts';
import { OneButton } from '../input/OneButton.ts';
import { FixedStep } from '../loop/fixedStep.ts';
import type { PlatformService } from '../platform/PlatformService.ts';
import { parseSave, serializeSave, type SaveData } from '../save/SaveData.ts';
import { Menu, type Insets, type Screen } from '../ui/Menu.ts';
import {
  gameOverScreen,
  homeScreen,
  pauseScreen,
  settingsScreen,
  skinsScreen,
} from '../ui/screens.ts';
import { BackgroundView } from '../view/BackgroundView.ts';
import { EffectsView } from '../view/EffectsView.ts';
import { frameJump, frameNail, uiScale } from '../view/framing.ts';
import { Hud, type Lesson } from '../view/Hud.ts';
import { ShadeView } from '../view/ShadeView.ts';
import { WorldView } from '../view/WorldView.ts';

/** Platforms that a new player passes with help. */
const LESSON_PLATFORMS = 2;

export class GameScene extends Phaser.Scene {
  /** Edited live by the debug panel. */
  readonly balance: Balance = { ...DEFAULT_BALANCE };
  /** Set by the debug panel to repeat the same platforms in every run. */
  fixedSeed: number | undefined;
  /** Set by the debug panel to try any stage and effect. */
  readonly simulationOptions = { startPlatform: 0, forcedEffects: [] as EffectKind[] };

  readonly #platform: PlatformService;
  readonly #save: SaveData;
  readonly #audio: GameAudio;

  #simulation!: Simulation;
  #loop!: FixedStep;
  #button!: OneButton;
  #menuInput!: MenuInput;
  #menu!: Menu;
  #background!: BackgroundView;
  #shade!: ShadeView;
  #view!: WorldView;
  #effects!: EffectsView;
  #hud!: Hud;
  /** The run is stopped in the middle, behind the pause or its settings. */
  #paused = false;
  /** Whether this run can set a record. Debug options make it not count. */
  #counts = true;
  /** The record when the run started. */
  #recordToBeat = 0;
  #previousX = 0;
  #previousY = 0;
  #previousNextLeft = 0;
  #previousNextIndex = 0;

  constructor(platform: PlatformService) {
    super('Game');
    this.#platform = platform;
    this.#save = parseSave(platform.loadSave());
    this.#audio = new GameAudio(this.#save.settings, findSkin(this.#save.skin).voice);
  }

  get seed(): number {
    return this.#simulation.seed;
  }

  create(): void {
    const background = this.add.layer();
    const world = this.add.layer();
    const hud = this.add.layer();
    this.#background = new BackgroundView(this, background);
    this.#shade = new ShadeView(this, background);
    this.#view = new WorldView(this, world, this.balance, findSkin(this.#save.skin));

    const weather = this.add.graphics();
    hud.add(weather);
    this.#effects = new EffectsView(weather);
    this.#hud = new Hud(this, hud);
    this.#menu = new Menu(this, hud);
    this.#menu.onPress = () => this.#audio.press();

    // Three cameras, from back to front. Only the one in the middle moves, and it is the main one.
    const { width, height } = this.scale;
    this.cameras.main.ignore([world, hud]);
    this.cameras.add(0, 0, width, height, true).ignore([background, hud]);
    this.cameras.add(0, 0, width, height).ignore([background, world]);

    this.#listen();
    this.#startRun();
    this.#goHome();
  }

  /** Starts another run at once. */
  restart(): void {
    this.#startRun();
    this.#menu.close();
  }

  override update(_time: number, deltaMs: number): void {
    // Same clock as the input events.
    const now = performance.now();
    // In this order: a press that closes a menu must not start a jump.
    this.#button.pollGamepads(now);
    this.#menuInput.pollGamepads();

    let alpha = 1;
    if (!this.#menu.isOpen) {
      alpha = this.#loop.advance(now, (actions) => this.#tick(actions));
    }

    const deltaSeconds = Math.min(deltaMs, 100) / 1000;
    // Decorations stop with the game, but not behind the other menus.
    this.#draw(alpha, deltaSeconds, this.#paused ? 0 : deltaSeconds);
    this.#updateAudio();
    this.#menu.update(deltaSeconds);
  }

  #listen(): void {
    const surface = this.game.canvas.parentElement;
    if (!surface) throw new Error('The game canvas has no parent');
    this.#button = new OneButton(surface, {
      onAction: (action, time) => {
        this.#audio.unlock();
        // What is pressed in a menu never reaches the game, not even after closing it.
        if (!this.#menu.isOpen) this.#loop.push(action, time);
      },
      onGamepadLost: () => this.#pause(),
      isInterface: (x, y) => !this.#menu.isOpen && this.#hud.isOverPause(...this.#toCanvas(x, y)),
    });
    // After the button, so it still sees the menu open.
    this.#menuInput = new MenuInput(surface, {
      onMove: (dx, dy) => this.#menu.move(dx, dy),
      onConfirm: () => this.#menu.confirm(),
      onBack: () => (this.#menu.isOpen ? this.#menu.back() : this.#pause()),
      onPause: () => (this.#menu.isOpen ? undefined : this.#pause()),
      onPointer: (kind, clientX, clientY, isMouse) => {
        const [x, y] = this.#toCanvas(clientX, clientY);
        if (this.#menu.isOpen) this.#menu.pointer(kind, x, y, isMouse);
        else if (kind === 'down' && this.#hud.isOverPause(x, y)) this.#pause();
        // Phones only allow the sound when the finger goes up.
        if (kind === 'up') this.#audio.unlock();
      },
    });
    const stopWatching = this.#platform.watchLifecycle({
      onInactive: () => {
        this.#button.releaseAll();
        this.#pause();
        this.#audio.setActive(false);
      },
      onActive: () => this.#audio.setActive(true),
    });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.#layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.#layout, this);
      this.#button.destroy();
      this.#menuInput.destroy();
      stopWatching();
    });
  }

  // Screens.

  #goHome(): void {
    this.#menu.open(
      homeScreen(this.#save, {
        play: () => {
          this.#loop.resume(performance.now());
          this.#menu.close();
        },
        skins: () => this.#openSkins(),
        settings: () => this.#openSettings(() => this.#goHome()),
      }),
    );
  }

  #openSkins(): void {
    const choose = (id: string) => {
      this.#save.skin = id;
      this.#storeSave();
      const skin = findSkin(id);
      this.#audio.setVoice(skin.voice);
      this.#view.setSkin(skin);
    };
    this.#menu.open(skinsScreen(this.#save, choose, () => this.#goHome()));
  }

  #openSettings(onBack: () => void): void {
    const onChange = () => {
      this.#storeSave();
      this.#audio.applySettings(this.#save.settings);
      this.#audio.press();
    };
    this.#menu.open(settingsScreen(this.#save, this.#platform, onChange, onBack));
  }

  #pause(): void {
    if (this.#menu.isOpen || this.#simulation.phase === 'gameOver') return;
    // Without jumping: whatever was being charged is lost.
    this.#loop.clearActions();
    this.#loop.push('cancel', performance.now());
    this.#paused = true;
    // The player may close the game from here.
    this.#storeRecord();
    this.#menu.open(this.#createPauseScreen());
  }

  #createPauseScreen(): Screen {
    return pauseScreen({
      resume: () => {
        this.#paused = false;
        this.#loop.resume(performance.now());
        this.#menu.close();
      },
      restart: () => this.restart(),
      settings: () => this.#openSettings(() => this.#menu.open(this.#createPauseScreen())),
      home: () => {
        this.#startRun();
        this.#goHome();
      },
    });
  }

  #showGameOver(): void {
    const { score, platformsReached, rescues } = this.#simulation;
    this.#storeRecord();
    const isRecord = this.#counts && score.points > this.#recordToBeat;
    if (isRecord) this.#audio.record();
    const share = async () => {
      const result = await this.#platform.share(TEXTS.shareText(score.points, platformsReached));
      return {
        copied: TEXTS.copied,
        failed: TEXTS.shareFailed,
        shared: undefined,
        cancelled: undefined,
      }[result];
    };
    this.#menu.open(
      gameOverScreen(
        {
          points: score.points,
          platforms: platformsReached,
          rescues,
          bestStreak: score.bestStreak,
          record: this.#save.record,
          isRecord,
        },
        {
          retry: () => this.restart(),
          share,
          home: () => {
            this.#startRun();
            this.#goHome();
          },
        },
      ),
    );
  }

  #storeRecord(): void {
    const { points } = this.#simulation.score;
    if (!this.#counts || points <= this.#save.record) return;
    this.#save.record = points;
    this.#storeSave();
  }

  #storeSave(): void {
    this.#platform.storeSave(serializeSave(this.#save));
  }

  // The run.

  #startRun(): void {
    const seed = this.fixedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    this.#simulation = new Simulation(seed, this.balance, this.simulationOptions);
    this.#loop = new FixedStep(performance.now());
    this.#paused = false;
    this.#counts = this.#isNormalRun();
    this.#recordToBeat = this.#save.record;
    this.#rememberPosition();
    this.#view.reset();
    this.#effects.reset();
    this.#hud.reset();
    this.#background.show(this.#landscape(), true);
    this.cameras.main.resetFX();
    this.#layout();
  }

  #isNormalRun(): boolean {
    const { startPlatform, forcedEffects } = this.simulationOptions;
    const keys = Object.keys(DEFAULT_BALANCE) as (keyof Balance)[];
    return (
      this.fixedSeed === undefined &&
      startPlatform === 0 &&
      forcedEffects.length === 0 &&
      keys.every((key) => this.balance[key] === DEFAULT_BALANCE[key])
    );
  }

  #tick(actions: readonly InputAction[]): void {
    this.#rememberPosition();
    const { points } = this.#simulation.score;
    for (const event of this.#simulation.step(actions)) {
      this.#onEvent(event, this.#simulation.score.points - points);
    }
  }

  #onEvent(event: SimulationEvent, gained: number): void {
    this.#view.onEvent(event, this.#simulation);
    const { position, score, platformsReached } = this.#simulation;
    switch (event) {
      case 'launched':
        this.#audio.launch();
        break;
      case 'hopped':
        this.#audio.land();
        break;
      case 'landed':
      case 'perfect':
      case 'rescued':
        if (event === 'perfect') {
          this.#audio.perfect(score.streak);
          this.#vibrate([18]);
        } else {
          this.#audio.land();
        }
        this.#hud.showLanding(event, gained, position.x, position.y);
        this.#background.show(this.#landscape());
        if (!this.#save.tutorialDone && platformsReached >= LESSON_PLATFORMS) {
          this.#save.tutorialDone = true;
          this.#storeSave();
        }
        break;
      case 'nailed':
        this.cameras.main.shake(140, 0.012, true);
        this.#audio.nail();
        this.#hud.showNail();
        this.#vibrate([70]);
        break;
      case 'rescueStarted':
        this.#audio.rescue();
        this.#vibrate([25]);
        break;
      case 'fell':
        this.#audio.fall();
        this.#vibrate([30, 40, 60]);
        break;
      case 'gameOver':
        this.#showGameOver();
        break;
      default:
        break;
    }
  }

  #vibrate(pattern: readonly number[]): void {
    if (this.#save.settings.vibration) this.#platform.vibrate(pattern);
  }

  /** In the first run: hold until the jump is long enough, and then release. */
  #lesson(): Lesson | undefined {
    const { phase, power, position, currentPlatform, nextPlatform, nextPlatformTicks } =
      this.#simulation;
    if (this.#save.tutorialDone) return undefined;
    if (phase === 'idle') return 'hold';
    if (phase !== 'charging') return undefined;
    const { kind } = simulateFlight(
      position,
      power,
      currentPlatform,
      nextPlatform,
      this.balance,
      nextPlatformTicks,
    );
    return kind === 'landed' ? 'release' : 'hold';
  }

  // Drawing.

  #landscape() {
    return landscapeAt(this.#simulation.currentPlatform.index, this.balance);
  }

  /** `viewSeconds` is 0 while everything is stopped. */
  #draw(alpha: number, deltaSeconds: number, viewSeconds: number): void {
    const simulation = this.#simulation;
    const { x, y } = simulation.position;
    const nextLeft = this.#nextLeft();
    // A platform that has just appeared has no previous position.
    const sameNext = this.#previousNextIndex === simulation.nextPlatform.index;
    const previousNextLeft = sameNext ? this.#previousNextLeft : nextLeft;
    this.#moveCamera(1 - Math.exp(-9 * deltaSeconds));
    const camera = this.cameras.main;
    this.#background.update(camera.scrollX + camera.width / 2, viewSeconds);
    this.#shade.update(simulation.phase === 'nailed', viewSeconds);
    this.#view.draw(
      simulation,
      this.#previousX + (x - this.#previousX) * alpha,
      this.#previousY + (y - this.#previousY) * alpha,
      previousNextLeft + (nextLeft - previousNextLeft) * alpha,
      viewSeconds,
    );
    const { width, height } = this.scale;
    this.#effects.draw(
      simulation.nextPlatform,
      this.#landscape(),
      this.balance,
      width,
      height,
      uiScale(width, height),
      viewSeconds,
    );
    this.#hud.update(
      {
        simulation,
        balance: this.balance,
        camera,
        device: this.#button.device,
        lesson: this.#lesson(),
        visible: !this.#menu.isOpen,
      },
      viewSeconds,
    );
  }

  #updateAudio(): void {
    const { phase, score, nextPlatform, power } = this.#simulation;
    const isOpen = this.#menu.isOpen;
    this.#audio.update({
      style: this.#landscape().music,
      layers: isOpen ? 1 : score.multiplier,
      muffled: this.#paused || (phase === 'nailed' && !isOpen),
      wind: isOpen ? 0 : nextPlatform.wind / Math.max(1, this.balance.maxWind),
      power: phase === 'charging' && !isOpen ? power : undefined,
    });
  }

  #rememberPosition(): void {
    this.#previousX = this.#simulation.position.x;
    this.#previousY = this.#simulation.position.y;
    this.#previousNextLeft = this.#nextLeft();
    this.#previousNextIndex = this.#simulation.nextPlatform.index;
  }

  #nextLeft(): number {
    return this.#simulation.nextPlatform.left + this.#simulation.nextPlatformOffset;
  }

  #moveCamera(amount: number): void {
    const { width, height } = this.scale;
    const { takeoff, currentPlatform, nextPlatform, phase, position } = this.#simulation;
    const jump = frameJump(takeoff.x, currentPlatform, nextPlatform, width, height);
    const target =
      phase === 'nailed' ? frameNail(jump, position, nextPlatform, width, height) : jump;
    const camera = this.cameras.main;
    const zoom = camera.zoom + (target.zoom - camera.zoom) * amount;
    const centerX = camera.scrollX + width / 2;
    const centerY = camera.scrollY + height / 2;
    camera.setZoom(zoom);
    camera.setScroll(
      centerX + (target.centerX - centerX) * amount - width / 2,
      centerY + (target.centerY - centerY) * amount - height / 2,
    );
  }

  #layout(): void {
    const { width, height } = this.scale;
    const insets = this.#safeArea();
    const scale = uiScale(width, height);
    this.#background.layout(width, height, scale);
    this.#shade.layout(width, height);
    this.#hud.layout(width, height, scale, insets);
    this.#menu.layout(width, height, insets);
    this.#moveCamera(1);
  }

  /** From the CSS pixels of an event to the pixels of the canvas. */
  #toCanvas(clientX: number, clientY: number): [number, number] {
    const { left, top } = this.game.canvas.getBoundingClientRect();
    return [(clientX - left) / this.scale.zoom, (clientY - top) / this.scale.zoom];
  }

  /** Space of the notch and the rounded corners, in canvas pixels. */
  #safeArea(): Insets {
    const style = getComputedStyle(document.documentElement);
    const read = (side: string) =>
      (Number.parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0) / this.scale.zoom;
    return {
      top: read('top'),
      right: read('right'),
      bottom: read('bottom'),
      left: read('left'),
    };
  }
}
