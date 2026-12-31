import { DEFAULT_BALANCE, Simulation } from '@nailed/core';
import { SKINS, findSkin } from '../config/skins/index.ts';
import { TEXTS } from '../config/texts.ts';
import type { PlatformService } from '../platform/PlatformService.ts';
import { MAX_VOLUME, type SaveData } from '../save/SaveData.ts';
import { CharacterView } from '../view/CharacterView.ts';
import { COLORS } from '../view/colors.ts';
import type Phaser from 'phaser';
import { centered, drawFocus, type Box, type Menu, type Screen } from './Menu.ts';

export interface HomeActions {
  play(): void;
  daily(): void;
  skins(): void;
  leaderboard(): void;
  settings(): void;
}

/** `getNotice` returns a text when the game cannot use the server. */
export function homeScreen(
  save: SaveData,
  getNotice: () => string | undefined,
  actions: HomeActions,
): Screen {
  return {
    shade: 0,
    build(menu) {
      const { width, height } = menu;
      const center = width / 2;
      const portrait = height > width;
      menu.text(center, portrait ? 170 : 96, TEXTS.title, {
        size: portrait ? 132 : 112,
        stroke: 22,
      });
      if (save.record > 0) {
        const y = portrait ? 276 : 184;
        menu.pill({ x: center - 130, y: y - 26, width: 260, height: 52 }, COLORS.pink);
        menu.text(center, y, TEXTS.record(save.record), { size: 30 });
      }
      const notice = getNotice();
      if (notice !== undefined) {
        const y = (portrait ? 276 : 184) + (save.record > 0 ? 62 : 0);
        menu.pill({ x: center - 230, y: y - 23, width: 460, height: 46 }, COLORS.navy);
        menu.text(center, y, notice, { size: 24, weight: 500 });
      }
      if (portrait) {
        const y = height - 386;
        menu.button(
          { x: center - 250, y, width: 500, height: 118 },
          TEXTS.play,
          actions.play,
          'primary',
        );
        menu.button(
          { x: center - 250, y: y + 138, width: 500, height: 84 },
          TEXTS.daily,
          actions.daily,
        );
        const box = { y: y + 236, width: 240, height: 84 };
        menu.button({ x: center - 250, ...box }, TEXTS.skins, actions.skins, 'normal', 27);
        menu.button(
          { x: center + 10, ...box },
          TEXTS.leaderboard,
          actions.leaderboard,
          'normal',
          27,
        );
      } else {
        const y = height - 130;
        menu.button(
          { x: center - 466, y, width: 290, height: 104 },
          TEXTS.play,
          actions.play,
          'primary',
        );
        const box = { y: y + 12, width: 200, height: 80 };
        menu.button({ x: center - 160, ...box }, TEXTS.daily, actions.daily, 'normal', 27);
        menu.button({ x: center + 53, ...box }, TEXTS.skins, actions.skins, 'normal', 27);
        menu.button(
          { x: center + 266, ...box },
          TEXTS.leaderboard,
          actions.leaderboard,
          'normal',
          27,
        );
      }
      iconButton(menu, { x: 24, y: 24, width: 84, height: 84 }, drawGear, actions.settings);
    },
  };
}

/** The six characters alive, standing still. */
export function skinsScreen(
  save: SaveData,
  choose: (id: string) => void,
  onBack: () => void,
): Screen {
  const simulation = new Simulation(1);
  const { x: feetX, y: feetY } = simulation.position;
  const views = SKINS.map((skin) => new CharacterView(DEFAULT_BALANCE, skin));
  return {
    shade: 0.55,
    initialFocus: SKINS.findIndex(({ id }) => id === save.skin),
    onBack,
    build(menu) {
      const portrait = menu.height > menu.width;
      const card = portrait ? { width: 196, height: 270 } : { width: 190, height: 262 };
      const gap = 16;
      const gridWidth = card.width * 3 + gap * 2;
      const gridHeight = card.height * 2 + gap;
      const panel = centered(menu, portrait ? 684 : 930, portrait ? 912 : 676);
      menu.panel(panel);
      const left = panel.x + (portrait ? (panel.width - gridWidth) / 2 : 32);
      const top = panel.y + 96;
      menu.text(left, panel.y + 50, TEXTS.skins, { size: 42, align: 'left' });

      SKINS.forEach((skin, i) => {
        const box: Box = {
          x: left + (i % 3) * (card.width + gap),
          y: top + Math.floor(i / 3) * (card.height + gap),
          ...card,
        };
        const chosen = skin.id === save.skin;
        menu.control({
          ...box,
          press: () => {
            choose(skin.id);
            menu.rebuild();
          },
          draw: (g, focused) => {
            if (focused) drawFocus(g, box, 24);
            g.fillStyle(chosen ? COLORS.pink : COLORS.navyLight);
            g.fillRoundedRect(box.x, box.y, box.width, box.height, 24);
            g.fillStyle(chosen ? 0xffd3e0 : 0xbfe6f5);
            g.fillRoundedRect(box.x + 8, box.y + 8, box.width - 16, box.height - 60, 18);
            if (chosen) drawCheck(g, box.x + box.width - 30, box.y + 30);
          },
        });
        menu.text(box.x + box.width / 2, box.y + box.height - 27, skin.name, { size: 28 });
        menu.animate((g, deltaSeconds) => {
          g.save();
          g.translateCanvas(box.x + box.width / 2 - 4, box.y + box.height - 70);
          g.scaleCanvas(1.05, 1.05);
          g.translateCanvas(-feetX, -feetY);
          views[i]?.draw(g, simulation, feetX, feetY, deltaSeconds);
          g.restore();
        });
      });

      const { name, description } = findSkin(save.skin);
      if (portrait) {
        const y = top + gridHeight;
        const center = panel.x + panel.width / 2;
        menu.text(center, y + 40, `${name}: ${description}`, { size: 25, weight: 500, wrap: 620 });
        menu.text(center, y + 92, TEXTS.skinsNote, { size: 23, weight: 400, color: 0xb9c4e0 });
        menu.button(
          { x: center - 170, y: y + 124, width: 340, height: 84 },
          TEXTS.done,
          onBack,
          'primary',
        );
      } else {
        const x = left + gridWidth + 24;
        const width = panel.x + panel.width - 28 - x;
        const center = x + width / 2;
        menu.text(center, top + 60, name, { size: 40 });
        menu.text(center, top + 180, description, { size: 25, weight: 500, wrap: width });
        menu.text(center, top + 350, TEXTS.skinsNote, {
          size: 22,
          weight: 400,
          color: 0xb9c4e0,
          wrap: width,
        });
        menu.button(
          { x, y: top + gridHeight - 88, width, height: 88 },
          TEXTS.done,
          onBack,
          'primary',
        );
      }
    },
  };
}

export interface PauseActions {
  resume(): void;
  restart(): void;
  settings(): void;
  home(): void;
}

export function pauseScreen(actions: PauseActions): Screen {
  return {
    shade: 0.55,
    onBack: actions.resume,
    build(menu) {
      const panel = centered(menu, 480, 530);
      menu.panel(panel);
      const x = panel.x + 50;
      const width = panel.width - 100;
      menu.text(panel.x + panel.width / 2, panel.y + 60, TEXTS.pause, { size: 52 });
      menu.button(
        { x, y: panel.y + 112, width, height: 104 },
        TEXTS.resume,
        actions.resume,
        'primary',
      );
      const box = { x, width, height: 80 };
      menu.button({ ...box, y: panel.y + 232 }, TEXTS.restart, actions.restart);
      menu.button({ ...box, y: panel.y + 326 }, TEXTS.settings, actions.settings);
      menu.button({ ...box, y: panel.y + 420 }, TEXTS.home, actions.home);
    },
  };
}

export interface RunResult {
  readonly points: number;
  readonly platforms: number;
  readonly rescues: number;
  readonly bestStreak: number;
  /** Something to celebrate, such as a record. */
  readonly highlight: string | undefined;
  /** What to beat. Shown when there is nothing to celebrate. */
  readonly goal: string;
  /** What happened with the score in the server. It changes while the screen is open. */
  getOnlineText(): string;
}

/** Returns a short answer to show in the button. */
type ButtonAction = () => Promise<string | undefined>;

export interface GameOverActions {
  retry(): void;
  share: ButtonAction;
  /** Undefined if a friend could not play this run. */
  readonly challenge: ButtonAction | undefined;
  home(): void;
}

export function gameOverScreen(result: RunResult, actions: GameOverActions): Screen {
  let isClosed = false;
  const leave = (action: () => void) => () => {
    isClosed = true;
    action();
  };
  const labels: { share: string; challenge: string } = {
    share: TEXTS.share,
    challenge: TEXTS.challenge,
  };
  const run = (menu: Menu, name: keyof typeof labels, action: ButtonAction) => () => {
    if (labels[name] === TEXTS.loading) return;
    labels[name] = TEXTS.loading;
    menu.rebuild();
    void action().then((answer) => {
      labels[name] = answer ?? TEXTS[name];
      if (!isClosed) menu.rebuild();
    });
  };
  const retry = leave(actions.retry);
  const home = leave(actions.home);
  return {
    shade: 0.45,
    guardSeconds: 0.25,
    onBack: home,
    onOutside: retry,
    build(menu) {
      const panel = centered(menu, 600, 676);
      const center = panel.x + panel.width / 2;
      const { y } = panel;
      menu.panel(panel);
      menu.text(center, y + 54, TEXTS.gameOver, { size: 44 });
      menu.text(center, y + 154, String(result.points), { size: 136, color: COLORS.yellow });
      if (result.highlight !== undefined) {
        const text = menu.text(center, y + 251, result.highlight, { size: 30 });
        const width = menu.fit(text, 470) + 60;
        menu.pill({ x: center - width / 2, y: y + 224, width, height: 54 }, COLORS.pink);
      } else {
        menu.fit(menu.text(center, y + 251, result.goal, { size: 30, weight: 500 }), 530);
      }
      const stats = [
        [TEXTS.platforms, result.platforms],
        [TEXTS.rescues, result.rescues],
        [TEXTS.bestStreak, result.bestStreak],
      ] as const;
      stats.forEach(([name, value], i) => {
        const x = center + (i - 1) * 180;
        menu.text(x, y + 320, String(value), { size: 40 });
        menu.text(x, y + 358, name, { size: 22, weight: 400, color: 0xb9c4e0 });
      });
      menu.text(center, y + 402, result.getOnlineText(), { size: 24, weight: 500 });
      const x = panel.x + 45;
      menu.button({ x, y: y + 434, width: 510, height: 112 }, TEXTS.retry, retry, 'primary');
      const box = { y: y + 564, width: actions.challenge ? 247 : 510, height: 80 };
      if (actions.challenge) {
        menu.button({ x, ...box }, labels.challenge, run(menu, 'challenge', actions.challenge));
      }
      const share = { x: x + 510 - box.width, ...box };
      menu.button(share, labels.share, run(menu, 'share', actions.share));
      iconButton(menu, { x: panel.x + 22, y: y + 22, width: 76, height: 76 }, drawHouse, home);
    },
  };
}

export function settingsScreen(
  save: SaveData,
  platform: PlatformService,
  onChange: () => void,
  onBack: () => void,
): Screen {
  const { settings } = save;
  return {
    shade: 0.55,
    onBack,
    build(menu) {
      const { fullscreen } = platform;
      const count = 2 + Number(platform.canVibrate) + Number(fullscreen !== undefined);
      const panel = centered(menu, 600, 236 + count * 100);
      menu.panel(panel);
      menu.text(panel.x + panel.width / 2, panel.y + 56, TEXTS.settings, { size: 48 });
      let y = panel.y + 106;
      const row = (): Box => {
        const box = { x: panel.x + 36, y, width: panel.width - 72, height: 84 };
        y += 100;
        return box;
      };
      const change = (apply: () => void) => {
        apply();
        onChange();
        menu.rebuild();
      };
      const names: [string, string] = [TEXTS.yes, TEXTS.no];
      menu.level(row(), TEXTS.music, settings.music, MAX_VOLUME, (value) =>
        change(() => (settings.music = value)),
      );
      menu.level(row(), TEXTS.effectsVolume, settings.effects, MAX_VOLUME, (value) =>
        change(() => (settings.effects = value)),
      );
      if (platform.canVibrate) {
        menu.toggle(row(), TEXTS.vibration, settings.vibration, names, () =>
          change(() => (settings.vibration = !settings.vibration)),
        );
      }
      if (fullscreen) {
        // The change of size draws the screen again.
        menu.toggle(row(), TEXTS.fullscreen, fullscreen.isActive(), names, () => {
          void fullscreen.toggle();
        });
      }
      const x = panel.x + panel.width / 2 - 170;
      menu.button({ x, y: y + 12, width: 340, height: 88 }, TEXTS.done, onBack, 'primary');
    },
  };
}

type DrawIcon = (g: Phaser.GameObjects.Graphics, x: number, y: number) => void;

function iconButton(menu: Menu, box: Box, draw: DrawIcon, onPress: () => void): void {
  menu.button(box, '', onPress);
  menu.animate((g) => draw(g, box.x + box.width / 2, box.y + box.height / 2 - 4));
}

const drawGear: DrawIcon = (g, x, y) => {
  g.fillStyle(COLORS.navy).fillCircle(x, y, 19);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    g.fillCircle(x + 20 * Math.cos(angle), y + 20 * Math.sin(angle), 5.5);
  }
  g.fillStyle(COLORS.white).fillCircle(x, y, 8);
};

const drawHouse: DrawIcon = (g, x, y) => {
  g.fillStyle(COLORS.navy).fillTriangle(x - 24, y, x, y - 22, x + 24, y);
  g.fillRoundedRect(x - 16, y - 4, 32, 24, 4);
  g.fillStyle(COLORS.white).fillRect(x - 5, y + 7, 10, 13);
};

function drawCheck(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(COLORS.pink).fillCircle(x, y, 18);
  g.lineStyle(6, COLORS.white);
  g.lineBetween(x - 8, y, x - 2, y + 7).lineBetween(x - 2, y + 7, x + 9, y - 6);
}
