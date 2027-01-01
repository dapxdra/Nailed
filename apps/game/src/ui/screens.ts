import { TEXTS } from '../config/texts.ts';
import type { PlatformService } from '../platform/PlatformService.ts';
import { MAX_VOLUME, type SaveData } from '../save/SaveData.ts';
import { COLORS } from '../view/colors.ts';
import { drawHouse, iconButton } from './icons.ts';
import { centered, type Box, type Menu, type Screen } from './Menu.ts';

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
