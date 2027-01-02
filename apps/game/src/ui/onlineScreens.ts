import {
  BOARDS,
  PLATFORMS,
  type Board,
  type Leaderboard,
  type LeaderboardEntry,
  type Platform,
} from '@nailed/contracts';
import { TEXTS } from '../config/texts.ts';
import type { Online } from '../online/Online.ts';
import { COLORS } from '../view/colors.ts';
import { centered, type Box, type Menu, type Screen } from './Menu.ts';

const PAGE_SIZE = 10;
const ROW_HEIGHT = 48;
const MUTED = 0xb9c4e0;

export interface LeaderboardActions {
  account(): void;
  back(): void;
}

export function leaderboardScreen(
  online: Online,
  initialBoard: Board,
  rebuild: () => void,
  actions: LeaderboardActions,
): Screen {
  let board = initialBoard;
  let platform: Platform | undefined;
  let page = 0;
  let table: Leaderboard | undefined;
  let message = '';
  let requests = 0;

  const load = async () => {
    const request = ++requests;
    page = 0;
    table = undefined;
    message = TEXTS.loading;
    let result: Leaderboard | undefined;
    try {
      result = await online.getLeaderboard(board, platform);
    } catch {
      // Without it, the screen says why.
    }
    // The player may have chosen another one meanwhile.
    if (request !== requests) return;
    table = result;
    const reason = online.status === 'outdated' ? TEXTS.outdated : TEXTS.noConnection;
    message = !result ? reason : result.entries.length === 0 ? TEXTS.noScores : '';
    rebuild();
  };
  const change = (apply: () => void) => () => {
    apply();
    void load();
    rebuild();
  };
  void load();

  const drawControls = (menu: Menu, boards: Box[], filter: Box, account: Box) => {
    BOARDS.forEach((name, i) => {
      const box = boards[i];
      if (!box) return;
      const style = name === board ? 'primary' : 'normal';
      menu.button(
        box,
        TEXTS.boards[name],
        change(() => (board = name)),
        style,
        26,
      );
    });
    const options = [undefined, ...PLATFORMS];
    const next = options[(options.indexOf(platform) + 1) % options.length];
    const name = platform ? TEXTS.platformNames[platform] : TEXTS.allPlatforms;
    menu.button(
      filter,
      TEXTS.filter(name),
      change(() => (platform = next)),
      'normal',
      24,
    );
    menu.button(account, TEXTS.account, actions.account, 'normal', 26);
  };

  const drawTable = (menu: Menu, x: number, y: number, width: number) => {
    const bottom = y + PAGE_SIZE * ROW_HEIGHT;
    const entries = table?.entries ?? [];
    entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((entry, i) => {
      drawEntry(menu, { x, y: y + i * ROW_HEIGHT, width, height: ROW_HEIGHT - 6 }, entry);
    });
    if (message) {
      menu.text(x + width / 2, (y + bottom) / 2, message, { size: 32, weight: 500 });
    }
    const own: Box = { x, y: bottom + 12, width, height: 52 };
    if (table?.you) drawEntry(menu, own, table.you);
    else if (table) {
      const middle = own.y + own.height / 2;
      menu.text(x + width / 2, middle, TEXTS.notRanked, { size: 24, weight: 400, color: MUTED });
    }
  };

  const drawPager = (menu: Menu, x: number, y: number, width: number, height: number) => {
    const pages = Math.max(1, Math.ceil((table?.entries.length ?? 0) / PAGE_SIZE));
    const turn = (amount: number) => () => {
      page = (page + amount + pages) % pages;
      rebuild();
    };
    const box = { y, width: 84, height };
    menu.button({ x, ...box }, '‹', turn(-1));
    menu.button({ x: x + width - 84, ...box }, '›', turn(1));
    menu.text(x + width / 2, y + height / 2, TEXTS.page(page + 1, pages), { size: 28 });
  };

  return {
    shade: 0.55,
    onBack: actions.back,
    build(menu) {
      const portrait = menu.height > menu.width;
      const panel = centered(menu, portrait ? 684 : 930, portrait ? 912 : 676);
      const { x, y } = panel;
      menu.panel(panel);
      menu.text(x + 32, y + 50, TEXTS.leaderboard, { size: portrait ? 42 : 34, align: 'left' });
      if (portrait) {
        const width = panel.width - 64;
        const box = { y: y + 98, height: 68 };
        drawControls(
          menu,
          [
            { x: x + 32, width: 128, ...box },
            { x: x + 172, width: 146, ...box },
            { x: x + 330, width: 124, ...box },
          ],
          { x: x + 466, width: width - 434, ...box },
          { x: x + panel.width - 232, y: y + 18, width: 200, height: 64 },
        );
        drawTable(menu, x + 32, y + 186, width);
        drawPager(menu, x + 32, y + 802, 290, 80);
        const done = { x: x + width - 268, y: y + 802, width: 300, height: 80 };
        menu.button(done, TEXTS.done, actions.back, 'primary', 32);
      } else {
        const box = { x: x + 32, width: 270, height: 68 };
        drawControls(
          menu,
          [
            { ...box, y: y + 96 },
            { ...box, y: y + 176 },
            { ...box, y: y + 256 },
          ],
          { ...box, y: y + 360 },
          { ...box, y: y + 440 },
        );
        const done = { ...box, y: y + 564, height: 80 };
        menu.button(done, TEXTS.done, actions.back, 'primary', 32);
        drawTable(menu, x + 334, y + 28, 564);
        drawPager(menu, x + 334, y + 584, 564, 64);
      }
    },
  };
}

function drawEntry(menu: Menu, box: Box, entry: LeaderboardEntry): void {
  const { x, y, width, height } = box;
  const middle = y + height / 2;
  menu.pill(box, entry.isYou ? COLORS.pink : COLORS.navyLight);
  const size = 25;
  menu.text(x + 62, middle, String(entry.rank), { size, align: 'right' });
  const nickname = menu.text(x + 82, middle, entry.nickname, { size, weight: 500, align: 'left' });
  // The widest ones would cover the platform.
  menu.fit(nickname, width - 300);
  menu.text(x + width - 130, middle, TEXTS.platformNames[entry.platform], {
    size: 20,
    weight: 400,
    align: 'right',
    color: entry.isYou ? COLORS.white : MUTED,
  });
  menu.text(x + width - 24, middle, String(entry.points), {
    size,
    align: 'right',
    color: entry.isYou ? COLORS.white : COLORS.yellow,
  });
}

export interface AccountActions {
  /** Undefined where the player cannot sign in with Google. */
  readonly saveWithGoogle: (() => void) | undefined;
  rename(): void;
  signOut(): void;
  delete(): void;
  back(): void;
}

/** `getMessage` says what is happening, or what went wrong. */
export function accountScreen(
  online: Online,
  getMessage: () => string | undefined,
  actions: AccountActions,
): Screen {
  return {
    shade: 0.55,
    onBack: actions.back,
    build(menu) {
      const connected = online.nickname !== '';
      const isLinked = online.linked.includes('google');
      const { saveWithGoogle } = actions;
      const buttons: [string, () => void][] = [];
      if (connected) {
        if (!isLinked && saveWithGoogle) buttons.push([TEXTS.saveWithGoogle, saveWithGoogle]);
        buttons.push([TEXTS.changeNickname, actions.rename]);
        if (isLinked) buttons.push([TEXTS.signOut, actions.signOut]);
        buttons.push([TEXTS.deleteAccount, actions.delete]);
      }
      const panel = centered(menu, 560, 336 + buttons.length * 96);
      const { y } = panel;
      const center = panel.x + panel.width / 2;
      menu.panel(panel);
      menu.text(center, y + 58, TEXTS.account, { size: 44 });
      const isOffline = online.status === 'offline' || online.status === 'outdated';
      const waiting = isOffline ? TEXTS.noConnection : TEXTS.loading;
      menu.text(center, y + 126, connected ? online.nickname : waiting, {
        size: 38,
        color: connected ? COLORS.yellow : MUTED,
      });
      if (connected) {
        const message = getMessage();
        const state = isLinked ? TEXTS.savedWithGoogle : TEXTS.guest;
        const color = isLinked ? COLORS.greenText : MUTED;
        const text = menu.text(center, y + 176, message ?? state, {
          size: 24,
          weight: 500,
          color: message === undefined ? color : COLORS.white,
        });
        menu.fit(text, panel.width - 60);
      }
      const box = { x: panel.x + 50, width: panel.width - 100, height: 84 };
      buttons.forEach(([label, onPress], i) => {
        menu.button({ ...box, y: y + 216 + i * 96 }, label, onPress);
      });
      const last = y + 216 + buttons.length * 96;
      menu.button({ ...box, y: last }, TEXTS.done, actions.back, 'primary', 32);
    },
  };
}

export interface Question {
  readonly title: string;
  readonly text: string;
  readonly accept: string;
  /** Returns what went wrong, or nothing. */
  run(): Promise<string | undefined>;
  done(): void;
  back(): void;
}

/** Asks before doing something in the server, and waits for it. */
export function questionScreen(rebuild: () => void, question: Question): Screen {
  let message = question.text;
  let isBusy = false;
  const accept = async () => {
    isBusy = true;
    message = TEXTS.loading;
    rebuild();
    const error = await question.run();
    if (error === undefined) return question.done();
    isBusy = false;
    message = error;
    rebuild();
  };
  return {
    shade: 0.55,
    guardSeconds: 0.25,
    onBack: () => (isBusy ? undefined : question.back()),
    build(menu) {
      const panel = centered(menu, 600, 500);
      const { y } = panel;
      const center = panel.x + panel.width / 2;
      menu.panel(panel);
      menu.fit(menu.text(center, y + 58, question.title, { size: 42 }), 540);
      menu.text(center, y + 184, message, { size: 26, weight: 500, wrap: 510 });
      if (isBusy) return;
      const box = { x: panel.x + 50, width: panel.width - 100, height: 84 };
      menu.button({ ...box, y: y + 290 }, question.accept, () => void accept(), 'primary', 32);
      menu.button({ ...box, y: y + 386 }, TEXTS.cancel, question.back);
    },
  };
}

/** `deleteAccount` returns what went wrong, or nothing. */
export function deleteAccountScreen(
  rebuild: () => void,
  deleteAccount: () => Promise<string | undefined>,
  onBack: () => void,
): Screen {
  let state: 'asking' | 'deleting' | 'deleted' = 'asking';
  let message: string = TEXTS.confirmDelete;
  const start = async () => {
    state = 'deleting';
    message = TEXTS.loading;
    rebuild();
    const error = await deleteAccount();
    state = error === undefined ? 'deleted' : 'asking';
    message = error ?? TEXTS.accountDeleted;
    rebuild();
  };
  return {
    shade: 0.55,
    // An old habit must not delete anything.
    guardSeconds: 0.25,
    onBack: () => (state === 'deleting' ? undefined : onBack()),
    build(menu) {
      const panel = centered(menu, 580, 440);
      const { y } = panel;
      const center = panel.x + panel.width / 2;
      menu.panel(panel);
      menu.text(center, y + 58, TEXTS.deleteAccount, { size: 42 });
      menu.text(center, y + 154, message, { size: 26, weight: 500, wrap: 480 });
      if (state === 'deleting') return;
      const box = { x: panel.x + 50, width: panel.width - 100, height: 84 };
      const label = state === 'deleted' ? TEXTS.done : TEXTS.cancel;
      menu.button({ ...box, y: y + 230 }, label, onBack, 'primary', 32);
      if (state === 'asking') {
        menu.button({ ...box, y: y + 326 }, TEXTS.confirmDeleteButton, () => void start());
      }
    },
  };
}
