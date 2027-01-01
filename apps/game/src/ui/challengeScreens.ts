import type { Challenge, LeaderboardEntry } from '@nailed/contracts';
import { RULES_VERSION } from '@nailed/core';
import { TEXTS } from '../config/texts.ts';
import { OnlineError } from '../online/api.ts';
import { dayOf, type Online } from '../online/Online.ts';
import type { SaveData } from '../save/SaveData.ts';
import { COLORS } from '../view/colors.ts';
import { centered, type Menu, type Screen } from './Menu.ts';

const MUTED = 0xb9c4e0;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const DATE = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Until the daily challenge changes. */
export function minutesToNextDay(now = Date.now()): number {
  return Math.ceil((DAY_MS - (now % DAY_MS)) / MINUTE_MS);
}

export interface DailyActions {
  play(): void;
  leaderboard(): void;
  back(): void;
}

/** The challenge of today, which needs the server. */
export function dailyScreen(online: Online, save: SaveData, actions: DailyActions): Screen {
  let own: LeaderboardEntry | null = null;
  let loadedDay = '';

  const loadPosition = async (menu: Menu, day: string) => {
    loadedDay = day;
    own = null;
    try {
      const { you } = await online.getLeaderboard('daily', undefined);
      if (loadedDay !== day || !you) return;
      own = you;
      if (menu.isShowing(screen)) menu.rebuild();
    } catch {
      // The best of this device is enough.
    }
  };

  const screen: Screen = {
    shade: 0.55,
    onBack: actions.back,
    build(menu) {
      const now = Date.now();
      const minutesLeft = minutesToNextDay(now);
      const day = dayOf(now);
      if (day !== loadedDay) void loadPosition(menu, day);
      menu.animate(() => {
        if (minutesToNextDay() !== minutesLeft) menu.rebuild();
      });

      const panel = centered(menu, 560, 640);
      const { y } = panel;
      const center = panel.x + panel.width / 2;
      menu.panel(panel);
      menu.text(center, y + 60, TEXTS.daily, { size: 48 });
      menu.text(center, y + 116, DATE.format(now), { size: 30, color: COLORS.yellow });
      menu.pill({ x: center - 150, y: y + 148, width: 300, height: 46 }, COLORS.navyLight);
      const left = TEXTS.dailyEnds(Math.floor(minutesLeft / 60), minutesLeft % 60);
      menu.text(center, y + 171, left, { size: 24, weight: 500 });
      menu.text(center, y + 238, TEXTS.dailyRules, { size: 24, weight: 400, color: MUTED });

      const best = Math.max(own?.points ?? 0, save.daily.day === day ? save.daily.points : 0);
      const lines = best > 0 ? [TEXTS.dailyBest(best)] : [TEXTS.dailyFirst];
      if (own) lines.push(TEXTS.dailyRank(own.rank));
      menu.text(center, y + 312, lines.join(' · '), { size: 28, weight: 500 });

      const box = { x: panel.x + 50, width: panel.width - 100 };
      const main = { ...box, y: y + 356, height: 108 };
      if (online.hasRun({ mode: 'daily' })) {
        menu.button(main, TEXTS.play, actions.play, 'primary');
      } else if (online.status === 'offline') {
        const message = { size: 24, weight: 500 } as const;
        menu.text(center, y + 374, TEXTS.dailyOffline, message);
        const retry = { ...box, y: y + 398, height: 68 };
        menu.button(retry, TEXTS.tryAgain, () => online.retry(), 'primary', 28);
      } else {
        const outdated = online.status === 'outdated';
        menu.text(center, y + 410, outdated ? TEXTS.outdated : TEXTS.loading, { size: 30 });
      }
      menu.button({ ...box, y: y + 482, height: 64 }, TEXTS.leaderboard, actions.leaderboard);
      menu.button({ ...box, y: y + 558, height: 64 }, TEXTS.home, actions.back);
    },
  };
  return screen;
}

export interface ChallengeActions {
  /** The challenge can be played: it is shown behind the screen. */
  ready(challenge: Challenge): void;
  accept(): void;
  back(): void;
}

/** What the link of a friend opens. */
export function challengeScreen(online: Online, code: string, actions: ChallengeActions): Screen {
  let challenge: Challenge | undefined;
  let message = '';
  let canRetry = false;
  let isLoading = false;

  const load = async (menu: Menu) => {
    isLoading = true;
    message = TEXTS.loading;
    canRetry = false;
    try {
      const found = await online.getChallenge(code);
      if (!menu.isShowing(screen)) return;
      if (found.rulesVersion === RULES_VERSION) {
        challenge = found;
        actions.ready(found);
      } else {
        const isOld = found.rulesVersion < RULES_VERSION;
        message = isOld ? TEXTS.challengeErrors.old : TEXTS.outdated;
      }
    } catch (error) {
      const reason = error instanceof OnlineError ? error.code : 'offline';
      const isGone = reason === 'not_found' || reason === 'invalid_request';
      if (isGone) message = TEXTS.challengeErrors.not_found;
      else if (reason === 'expired') message = TEXTS.challengeErrors.expired;
      else {
        message = TEXTS.noConnection;
        canRetry = true;
      }
    }
    if (menu.isShowing(screen)) menu.rebuild();
  };

  const screen: Screen = {
    shade: 0.45,
    onBack: actions.back,
    build(menu) {
      if (!isLoading) void load(menu);
      const panel = centered(menu, 580, 500);
      const { y } = panel;
      const center = panel.x + panel.width / 2;
      const box = { x: panel.x + 50, width: panel.width - 100 };
      menu.panel(panel);
      if (challenge) {
        const { nickname, points, platforms } = challenge;
        const title = menu.text(center, y + 64, TEXTS.challenger(nickname), { size: 44 });
        menu.fit(title, 520);
        const goal = TEXTS.challengeGoal(points, platforms);
        menu.text(center, y + 134, goal, { size: 32, color: COLORS.yellow });
        menu.text(center, y + 214, TEXTS.challengeRules, {
          size: 24,
          weight: 400,
          color: MUTED,
          wrap: 480,
        });
        const accept = { ...box, y: y + 278, height: 108 };
        menu.button(accept, TEXTS.acceptChallenge, actions.accept, 'primary');
      } else {
        menu.text(center, y + 64, TEXTS.friendChallenge, { size: 40 });
        menu.text(center, y + 180, message, { size: 30, weight: 500, wrap: 480 });
        if (canRetry) {
          const again = () => {
            void load(menu);
            menu.rebuild();
          };
          menu.button({ ...box, y: y + 290, height: 96 }, TEXTS.tryAgain, again, 'primary', 32);
        }
      }
      menu.button({ ...box, y: y + 404, height: 68 }, TEXTS.home, actions.back);
    },
  };
  return screen;
}
