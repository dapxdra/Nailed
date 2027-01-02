import {
  addRun,
  FREE_SKIN,
  MISSIONS,
  type Account,
  type Board,
  type Challenge,
  type MissionSkin,
  type PlayerSkins,
  type Run,
} from '@nailed/contracts';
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
import { ACCESSIBILITY, setAccessibility } from '../config/accessibility.ts';
import { landscapeAt } from '../config/landscapes/index.ts';
import { findSkin } from '../config/skins/index.ts';
import { setLanguage, TEXTS } from '../config/texts.ts';
import { MenuInput } from '../input/MenuInput.ts';
import { OneButton } from '../input/OneButton.ts';
import { FixedStep } from '../loop/fixedStep.ts';
import { Api, OnlineError } from '../online/api.ts';
import { GhostRun } from '../online/GhostRun.ts';
import { dayOf, Online, type RunGoal, type SubmitResult } from '../online/Online.ts';
import { RunRecorder } from '../online/RunRecorder.ts';
import type { PlatformService, ShareResult } from '../platform/PlatformService.ts';
import {
  forgetPlayer,
  helpsMissions,
  isNewPlayer,
  isUnlocked,
  parseSave,
  serializeSave,
  updateProgress,
  type SaveData,
} from '../save/SaveData.ts';
import { askNickname } from '../ui/askNickname.ts';
import { challengeScreen, dailyScreen } from '../ui/challengeScreens.ts';
import { homeScreen } from '../ui/homeScreen.ts';
import { Logo } from '../ui/Logo.ts';
import { Menu, type Insets, type Screen } from '../ui/Menu.ts';
import {
  accountScreen,
  deleteAccountScreen,
  leaderboardScreen,
  questionScreen,
} from '../ui/onlineScreens.ts';
import { gameOverScreen, minimizedScreen, pauseScreen, settingsScreen } from '../ui/screens.ts';
import { newSkinScreen, skinsScreen } from '../ui/skinScreens.ts';
import { soonScreen } from '../ui/soonScreen.ts';
import { BackgroundView } from '../view/BackgroundView.ts';
import { EffectsView } from '../view/EffectsView.ts';
import { frameHomeJump, frameJump, frameNail, NAIL_ZOOM, uiScale } from '../view/framing.ts';
import { Hud, type Lesson } from '../view/Hud.ts';
import { Intro } from '../view/Intro.ts';
import { RecordPlane } from '../view/RecordPlane.ts';
import { ShadeView } from '../view/ShadeView.ts';
import { WorldView } from '../view/WorldView.ts';

/** Platforms that a new player passes with help. */
const LESSON_PLATFORMS = 2;

interface Submission {
  readonly run: Run;
  readonly result: Promise<SubmitResult>;
}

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
  readonly #online: Online;

  #simulation!: Simulation;
  #loop!: FixedStep;
  #button!: OneButton;
  #menuInput!: MenuInput;
  #menu!: Menu;
  #background!: BackgroundView;
  #shade!: ShadeView;
  #plane!: RecordPlane;
  #view!: WorldView;
  #effects!: EffectsView;
  #hud!: Hud;
  readonly #logo = new Logo();
  /** While the character is at home, or jumping from there to the run. */
  #intro: Intro | undefined;
  /** The button was pressed before landing, and it is still down. */
  #pressedInIntro = false;
  /** The run is stopped in the middle, behind the pause or its settings. */
  #paused = false;
  /** What the current run is for. */
  #goal: RunGoal = { mode: 'infinite' };
  /** The one of the last link, for the runs with that goal. */
  #challenge: Challenge | undefined;
  /** Whether this run can set a record. Debug options make it not count. */
  #counts = true;
  /** Undefined if the run does not count or it has already ended. */
  #recorder: RunRecorder | undefined;
  /** The one of the server. A run that started without it only counts in the device. */
  #run: Run | undefined;
  /** Unlocked skins that the player has not seen yet. */
  readonly #newSkins: MissionSkin[] = [];
  /** What the server answers about this run, once sent. */
  #submission: Submission | undefined;
  /** What the end of the run says about the server. */
  #onlineText = '';
  /** The day when the run started, in UTC. */
  #day = '';
  /** The record of its mode when the run started. */
  #recordToBeat = 0;
  #previousX = 0;
  #previousY = 0;
  #previousNextLeft = 0;
  #previousNextIndex = 0;

  constructor(platform: PlatformService) {
    super('Game');
    this.#platform = platform;
    this.#save = parseSave(platform.loadSave(), platform.preferences);
    this.#applySettings();
    this.#audio = new GameAudio(this.#save.settings, findSkin(this.#save.skin).voice);
    this.#online = new Online(new Api(), platform, platform.id);
    this.#online.selectSkin(this.#save.skin);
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
    this.#plane = new RecordPlane(this, background);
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
    this.#online.onChange = () => this.#onOnlineChange();
    this.#online.onAccount = (account) => this.#onAccount(account);
    this.#online.onSkins = (skins) => this.#onSkins(skins);
    this.#startRun();
    const code = this.#platform.getChallengeCode();
    if (code === undefined) this.#goHome();
    else {
      this.#showHome();
      this.#openChallenge(code);
    }
  }

  /** Starts another run at once. */
  restart(): void {
    // Without connection there is no daily challenge.
    if (this.#goal.mode === 'daily' && this.#isNormalRun() && !this.#online.hasRun(this.#goal)) {
      this.#openDaily();
      return;
    }
    this.#intro = undefined;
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
    if (!this.#menu.isOpen && !this.#intro) {
      alpha = this.#loop.advance(now, (actions) => this.#tick(actions));
    }

    const deltaSeconds = Math.min(deltaMs, 100) / 1000;
    this.#updateIntro(deltaSeconds, now);
    this.#updateNews();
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
        if (this.#menu.isOpen) return;
        if (this.#intro) this.#pressedInIntro = action === 'press';
        else this.#loop.push(action, time);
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
      onActive: () => {
        this.#audio.setActive(true);
        void this.#online.prepare();
      },
      onConnected: () => this.#online.retry(),
    });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.#layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.#layout, this);
      this.#button.destroy();
      this.#menuInput.destroy();
      stopWatching();
    });
  }

  // The server.

  #onOnlineChange(): void {
    // The first run is shown before the server answers. Nobody has played it yet.
    const isWaiting = this.#menu.isOpen && !this.#paused && this.#simulation.tick === 0;
    if (isWaiting && !this.#run && this.#online.hasRun(this.#goal)) this.#startRun();
    if (this.#menu.isOpen) this.#menu.rebuild();
  }

  /** Only while somebody plays, and never over the first lessons. */
  #updateNews(): void {
    if (this.#menu.isOpen || this.#intro || !this.#save.tutorialDone) return;
    const { news, status } = this.#online;
    if (status === 'online') void news.update();
    if (this.#plane.isBusy) return;
    const record = news.take();
    if (record) this.#plane.show(record);
  }

  /** For the debug panel. */
  showTestRecord(): void {
    this.#plane.show({ runId: '', nickname: 'Ana', points: 1250, rank: 1 });
  }

  #notice(): string | undefined {
    const { status } = this.#online;
    if (status === 'offline') return TEXTS.localOnly;
    return status === 'outdated' ? TEXTS.outdated : undefined;
  }

  /** The record may be from another device. */
  #onAccount({ record }: Account): void {
    if (record <= this.#save.record) return;
    this.#save.record = record;
    this.#storeSave();
  }

  /** The server may know of runs that this device has forgotten. */
  #onSkins({ unlocked, selected, progress }: PlayerSkins): void {
    const isNewDevice = this.#save.progress.platforms === 0;
    this.#newSkins.push(...updateProgress(this.#save, progress, unlocked));
    if (isNewDevice && selected !== this.#save.skin && isUnlocked(this.#save, selected)) {
      this.#chooseSkin(selected);
    }
    this.#storeSave();
    if (this.#menu.isOpen) this.#menu.rebuild();
  }

  /** Counts the run as it is now for the missions. Returns whether it helped with any. */
  #updateMissions(): boolean {
    const progress = addRun(this.#save.progress, this.#simulation);
    const helps = helpsMissions(this.#save, progress);
    this.#newSkins.push(...updateProgress(this.#save, progress));
    this.#storeSave();
    return helps;
  }

  /** Sends the run as it is now. It does nothing the second time. */
  #submitRun(): void {
    const recorder = this.#recorder;
    const simulation = this.#simulation;
    const run = this.#run;
    this.#recorder = undefined;
    if (!recorder || simulation.score.points === 0) return;
    const helps = this.#updateMissions();
    if (!run) {
      this.#onlineText = this.#notice() ?? TEXTS.localRun;
      if (helps) void this.#online.submitOffline(simulation.seed, recorder.finish(simulation));
      return;
    }
    this.#onlineText = TEXTS.sending;
    const submission = this.#online.submit(run, recorder.finish(simulation));
    this.#submission = { run, result: submission };
    void submission.then((result) => {
      // The player may be in another run already.
      if (this.#simulation !== simulation) return;
      // A challenge has no table: it compares both runs instead.
      if (this.#goal.mode === 'challenge') return;
      this.#onlineText = describeResult(result);
      this.#menu.rebuild();
    });
  }

  #openLeaderboard(board: Board, onBack: () => void): void {
    this.#online.retry();
    this.#menu.open(
      leaderboardScreen(this.#online, board, () => this.#menu.rebuild(), {
        account: () => this.#openAccount(() => this.#openLeaderboard(board, onBack)),
        back: onBack,
      }),
    );
  }

  #openAccount(onBack: () => void, message?: string): void {
    const describe = (error: unknown): string => {
      const code = error instanceof OnlineError ? error.code : undefined;
      if (code === 'offline') return TEXTS.noConnection;
      const texts: Partial<Record<string, string>> = TEXTS.errors;
      return texts[code ?? ''] ?? TEXTS.unknownError;
    };
    const rename = (nickname: string) =>
      this.#online.rename(nickname).then(() => undefined, describe);
    const deleteAccount = async () => {
      try {
        await this.#online.deleteAccount();
      } catch (error) {
        return describe(error);
      }
      // The one on the screen was of the deleted player.
      this.#startRun();
      return undefined;
    };
    const say = (text: string | undefined) => {
      message = text;
      if (this.#menu.isShowing(screen)) this.#menu.rebuild();
    };
    const ask = this.#platform.askGoogle;
    const saveWithGoogle = async (askGoogle: NonNullable<typeof ask>) => {
      try {
        say(TEXTS.loading);
        const credential = await askGoogle(await this.#online.getGoogleNonce());
        if (credential === undefined) return say(undefined);
        // Without anything to lose, there is nothing to ask.
        const answer = await this.#online.linkGoogle(credential, isNewPlayer(this.#save));
        say(undefined);
        if (answer.status === 'taken') this.#askToJoin(answer, credential, describe, onBack);
      } catch (error) {
        say(describe(error));
      }
    };
    const screen = accountScreen(this.#online, () => message, {
      saveWithGoogle: ask && (() => void saveWithGoogle(ask)),
      rename: () => askNickname(this.#online.nickname, rename),
      signOut: () => this.#askToSignOut(describe, onBack),
      delete: () =>
        this.#menu.open(
          deleteAccountScreen(
            () => this.#menu.rebuild(),
            deleteAccount,
            () => this.#openAccount(onBack),
          ),
        ),
      back: onBack,
    });
    this.#menu.open(screen);
  }

  #askToJoin(
    { nickname, record }: { nickname: string; record: number },
    credential: string,
    describe: (error: unknown) => string,
    onBack: () => void,
  ): void {
    this.#menu.open(
      questionScreen(() => this.#menu.rebuild(), {
        title: TEXTS.accountTaken,
        text: TEXTS.accountTakenText(record, nickname),
        accept: TEXTS.joinAccounts,
        run: () => this.#online.linkGoogle(credential, true).then(() => undefined, describe),
        done: () => this.#openAccount(onBack, TEXTS.accountsJoined),
        back: () => this.#openAccount(onBack),
      }),
    );
  }

  #askToSignOut(describe: (error: unknown) => string, onBack: () => void): void {
    this.#menu.open(
      questionScreen(() => this.#menu.rebuild(), {
        title: TEXTS.signOut,
        text: TEXTS.signOutText,
        accept: TEXTS.signOut,
        run: () => this.#online.signOut().then(() => undefined, describe),
        done: () => {
          // The next player of this device starts from nothing.
          forgetPlayer(this.#save);
          this.#newSkins.length = 0;
          this.#chooseSkin(FREE_SKIN);
          this.#startRun();
          this.#openAccount(onBack);
        },
        back: () => this.#openAccount(onBack),
      }),
    );
  }

  // Screens.

  #goHome(): void {
    void this.#online.prepare({ mode: 'infinite' });
    this.#showHome();
    this.#menu.open(
      homeScreen(this.#save, this.#logo, () => this.#notice(), {
        play: () => this.#play(),
        daily: () => this.#openDaily(),
        skins: () => this.#openSkins(),
        leaderboard: () => this.#openLeaderboard('global', () => this.#goHome()),
        events: () => this.#menu.open(soonScreen('events', () => this.#goHome())),
        shop: () => this.#menu.open(soonScreen('shop', () => this.#goHome())),
        settings: () => this.#openSettings(() => this.#goHome()),
      }),
    );
  }

  /** The character warms up next to the run that is ready. */
  #showHome(): void {
    if (this.#intro) return;
    this.#intro = new Intro(this.#simulation.position, this.balance.gravity);
    this.#view.home.show(this.#intro.platform);
    this.#logo.restart();
    this.#moveCamera(1);
  }

  /** From home, the character jumps to the run. From any other place it is already there. */
  #enterRun(): void {
    if (this.#intro && ACCESSIBILITY.reduceMotion) {
      // It appears there, without the jump.
      this.#intro = undefined;
      this.#view.settle();
      this.#moveCamera(1);
    }
    if (!this.#intro) {
      this.#loop.resume(performance.now());
      this.#menu.close();
      return;
    }
    this.#pressedInIntro = false;
    this.#intro.leap();
    this.#menu.dismiss();
  }

  #updateIntro(deltaSeconds: number, now: number): void {
    const intro = this.#intro;
    for (const event of intro?.update(deltaSeconds) ?? []) {
      if (event === 'landed') {
        this.#finishIntro(now);
      } else {
        this.#audio.launch();
        this.#view.onEvent(event, this.#simulation, intro?.position);
      }
    }
  }

  #finishIntro(now: number): void {
    this.#intro = undefined;
    this.#view.onEvent('landed', this.#simulation);
    this.#audio.land();
    this.#loop.resume(now);
    // Someone in a hurry is already charging the first jump.
    if (this.#pressedInIntro) this.#loop.push('press', now);
  }

  /** The run that is behind the menu. */
  #play(): void {
    // It may have been waiting for hours.
    if (this.#run && !this.#online.isUseful(this.#run)) this.#startRun();
    this.#enterRun();
  }

  /** After any mode: the next run is a normal one. */
  #leaveRun(): void {
    this.#platform.forgetChallengeCode();
    this.#startRun({ mode: 'infinite' });
    this.#goHome();
  }

  #openDaily(): void {
    void this.#online.prepare({ mode: 'daily' });
    this.#menu.open(
      dailyScreen(this.#online, this.#save, {
        play: () => {
          this.#startRun({ mode: 'daily' });
          this.#enterRun();
        },
        leaderboard: () => this.#openLeaderboard('daily', () => this.#openDaily()),
        back: () => (this.#goal.mode === 'infinite' ? this.#goHome() : this.#leaveRun()),
      }),
    );
  }

  #openChallenge(code: string): void {
    this.#menu.open(
      challengeScreen(this.#online, code, {
        ready: (challenge) => {
          this.#challenge = challenge;
          this.#startRun({ mode: 'challenge', challenge: code });
        },
        accept: () => this.#play(),
        back: () => this.#leaveRun(),
      }),
    );
  }

  #openSkins(): void {
    const choose = (id: string) => this.#chooseSkin(id);
    this.#menu.open(skinsScreen(this.#save, choose, () => this.#goHome()));
  }

  #chooseSkin(id: string): void {
    this.#save.skin = id;
    this.#storeSave();
    this.#online.selectSkin(id);
    const skin = findSkin(id);
    this.#audio.setVoice(skin.voice);
    this.#view.setSkin(skin);
  }

  /** Shows the skins that the run has unlocked, one after another, and then goes on. */
  #celebrate(next: () => void): void {
    const id = this.#newSkins.shift();
    if (id === undefined) {
      next();
      return;
    }
    const later = () => this.#celebrate(next);
    const use = () => {
      this.#chooseSkin(id);
      later();
    };
    this.#audio.record();
    const mission = TEXTS.missions[id](MISSIONS[id].goal);
    this.#menu.open(newSkinScreen(findSkin(id), mission, { use, later }));
  }

  /** What does not depend on the sound. The texts and the colors are read when drawing. */
  #applySettings(): void {
    const { settings } = this.#save;
    setLanguage(settings.language);
    setAccessibility(settings);
    document.documentElement.lang = settings.language;
  }

  #openSettings(onBack: () => void): void {
    const onChange = () => {
      const { highContrast } = ACCESSIBILITY;
      this.#storeSave();
      this.#applySettings();
      if (ACCESSIBILITY.highContrast !== highContrast) {
        this.#view.redraw();
        this.#layout();
      }
      this.#audio.applySettings(this.#save.settings);
      this.#audio.press();
    };
    this.#menu.open(settingsScreen(this.#save, this.#platform, onChange, onBack));
  }

  #pause(): void {
    if (this.#menu.isOpen || this.#simulation.phase === 'gameOver') return;
    if (this.#intro) {
      this.#pressedInIntro = false;
      this.#finishIntro(performance.now());
      this.#view.settle();
    }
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
      restart: () => {
        this.#submitRun();
        this.#celebrate(() => this.restart());
      },
      settings: () => this.#openSettings(() => this.#menu.open(this.#createPauseScreen())),
      home: () => {
        this.#submitRun();
        this.#celebrate(() => this.#leaveRun());
      },
    });
  }

  #endRun(): void {
    this.#storeRecord();
    this.#submitRun();
    this.#celebrate(() => this.#showGameOver());
  }

  #showGameOver(): void {
    const { score, platformsReached, rescues } = this.#simulation;
    const isDaily = this.#goal.mode === 'daily';
    const ending = this.#describeEnding();
    if (ending.highlight !== undefined) this.#audio.record();
    const share = async () => {
      const text = isDaily
        ? TEXTS.shareDailyText(score.points)
        : TEXTS.shareText(score.points, platformsReached);
      return describeShare(await this.#platform.share(text));
    };
    const submission = this.#submission;
    const screen: Screen = gameOverScreen(
      {
        points: score.points,
        platforms: platformsReached,
        rescues,
        bestStreak: score.bestStreak,
        ...ending,
        getOnlineText: () => this.#onlineText,
      },
      {
        retry: () => this.restart(),
        share,
        // Its ghost would show how to play the seed of today.
        challenge: submission && !isDaily ? this.#createChallenge(submission) : undefined,
        minimize: () =>
          this.#menu.open(
            minimizedScreen({
              show: () => this.#menu.open(screen),
              retry: () => this.restart(),
            }),
          ),
        home: () => this.#leaveRun(),
      },
    );
    this.#menu.open(screen);
  }

  /** What the end of the run compares the points with. */
  #describeEnding(): { highlight: string | undefined; goal: string } {
    const { points } = this.#simulation.score;
    if (this.#goal.mode === 'challenge' && this.#challenge) {
      const { nickname, points: rival } = this.#challenge;
      const difference = points - rival;
      this.#onlineText = '';
      if (difference > 0) this.#onlineText = TEXTS.beatenBy(difference);
      if (difference < 0) this.#onlineText = TEXTS.notBeaten(-difference);
      return {
        highlight: difference > 0 ? TEXTS.beaten(nickname) : undefined,
        goal: difference === 0 ? TEXTS.tied(nickname) : TEXTS.rivalPoints(nickname, rival),
      };
    }
    const isRecord = this.#counts && points > this.#recordToBeat;
    if (this.#goal.mode === 'daily') {
      return {
        highlight: isRecord ? TEXTS.newDailyBest : undefined,
        goal: TEXTS.dailyBest(this.#save.daily.points),
      };
    }
    return {
      highlight: isRecord ? TEXTS.newRecord : undefined,
      goal: TEXTS.record(this.#save.record),
    };
  }

  /** Makes a link to play against this run, and shares it. */
  #createChallenge({ run, result }: Submission) {
    let code: string | undefined;
    return async (): Promise<string> => {
      const isFirstTry = code === undefined;
      try {
        // The server needs the run before the challenge.
        await result;
        code ??= await this.#online.createChallenge(run.runId, this.#save.skin);
      } catch (error) {
        const isOffline = error instanceof OnlineError && error.code === 'offline';
        return isOffline ? TEXTS.noConnection : TEXTS.unknownError;
      }
      const { points } = this.#simulation.score;
      const answer = await this.#platform.share(TEXTS.challengeText(points), code);
      if (answer === 'copied') return TEXTS.challengeCopied;
      // Some browsers only share right after a press, and the link took too long. Now it is ready.
      if (answer === 'failed') return isFirstTry ? TEXTS.challengeReady : TEXTS.shareFailed;
      return TEXTS.challenge;
    };
  }

  /** The record of the infinite mode, or the best of the day. The seed of a challenge is known. */
  #storeRecord(): void {
    const { points } = this.#simulation.score;
    if (!this.#counts || points <= this.#recordOf(this.#goal)) return;
    if (this.#goal.mode === 'daily') this.#save.daily = { day: this.#day, points };
    else this.#save.record = points;
    this.#storeSave();
  }

  #recordOf({ mode }: RunGoal): number {
    const { record, daily } = this.#save;
    if (mode === 'daily') return daily.day === this.#day ? daily.points : 0;
    return mode === 'infinite' ? record : Infinity;
  }

  #storeSave(): void {
    this.#platform.storeSave(serializeSave(this.#save));
  }

  // The run.

  /** With the run that the server has already given, or with a local one. It never waits. */
  #startRun(goal = this.#goal): void {
    this.#goal = goal;
    const challenge = goal.mode === 'challenge' ? this.#challenge : undefined;
    const counts = this.#isNormalRun();
    const run = counts ? this.#online.takeRun(goal) : undefined;
    const known = run?.seed ?? this.fixedSeed ?? challenge?.seed;
    const seed = known ?? crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    this.#simulation = new Simulation(seed, this.balance, this.simulationOptions);
    this.#loop = new FixedStep(performance.now());
    this.#paused = false;
    this.#counts = counts;
    this.#recorder = counts ? new RunRecorder() : undefined;
    this.#run = run;
    this.#submission = undefined;
    this.#onlineText = '';
    this.#day = dayOf(Date.now());
    this.#recordToBeat = this.#recordOf(goal);
    this.#rememberPosition();
    this.#view.reset();
    if (!this.#intro) this.#view.home.hide();
    // With other rules it would jump to other places.
    const ghost = counts && challenge ? new GhostRun(challenge) : undefined;
    this.#view.ghost.show(ghost, findSkin(challenge?.skin ?? this.#save.skin));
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
    if (this.#simulation.phase !== 'gameOver') {
      this.#recorder?.record(this.#simulation.tick, actions);
    }
    for (const event of this.#simulation.step(actions)) {
      this.#onEvent(event, this.#simulation.score.points - points);
    }
    this.#view.ghost.tick(this.#simulation);
    if (this.#recorder?.isFull(this.#simulation)) this.#submitRun();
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
        if (!ACCESSIBILITY.reduceMotion) this.cameras.main.shake(140, 0.012, true);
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
        this.#endRun();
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
    this.#plane.update(simulation.phase === 'nailed', viewSeconds);
    const drawnNextLeft = previousNextLeft + (nextLeft - previousNextLeft) * alpha;
    this.#view.ghost.draw(simulation, drawnNextLeft, alpha, viewSeconds);
    this.#view.draw(
      simulation,
      this.#previousX + (x - this.#previousX) * alpha,
      this.#previousY + (y - this.#previousY) * alpha,
      drawnNextLeft,
      viewSeconds,
      this.#intro,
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
        visible: !this.#menu.isOpen && !this.#intro,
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
    let target = jump;
    if (phase === 'nailed') {
      const growth = ACCESSIBILITY.reduceMotion ? 1 : NAIL_ZOOM;
      target = frameNail(jump, position, nextPlatform, width, height, growth);
    }
    if (this.#intro) {
      target = frameHomeJump(this.#intro, jump, width, height);
      // It already moves smoothly, together with the jump.
      amount = 1;
    }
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
    this.#plane.layout(width, height, scale, insets.top);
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

function describeShare(result: ShareResult): string | undefined {
  if (result === 'copied') return TEXTS.copied;
  return result === 'failed' ? TEXTS.shareFailed : undefined;
}

function describeResult(result: SubmitResult): string {
  switch (result.kind) {
    case 'ranked': {
      const { global, weekly, daily } = result.ranks;
      if (daily) return TEXTS.dailyRank(daily);
      return global && weekly ? TEXTS.ranks(global, weekly) : TEXTS.sent;
    }
    case 'saved':
      return TEXTS.sent;
    case 'queued':
      return TEXTS.queued;
    case 'rejected':
      return TEXTS.notCounted;
  }
}
