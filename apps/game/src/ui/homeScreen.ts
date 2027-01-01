import { ACCESSIBILITY } from '../config/accessibility.ts';
import { TEXTS } from '../config/texts.ts';
import type { SaveData } from '../save/SaveData.ts';
import { COLORS, mixColors } from '../view/colors.ts';
import { HOME_MENU_WIDTH, homeMenuLeft, isShortHome } from '../view/framing.ts';
import { minutesToNextDay } from './challengeScreens.ts';
import {
  drawCalendar,
  drawEvent,
  drawGear,
  drawShop,
  drawTack,
  drawTrophy,
  iconButton,
  placeIcon,
  type DrawIcon,
} from './icons.ts';
import type { Logo } from './Logo.ts';
import type { Box, Menu, Screen } from './Menu.ts';

const GAP = 14;
const TILE_HEIGHT = 84;
const DAILY_HEIGHT = 92;
/** Seconds between two waves of the main button. */
const WAVE_PERIOD = 2.4;

export interface HomeActions {
  play(): void;
  daily(): void;
  skins(): void;
  leaderboard(): void;
  events(): void;
  shop(): void;
  settings(): void;
}

/** `getNotice` returns a text when the game cannot use the server. */
export function homeScreen(
  save: SaveData,
  logo: Logo,
  getNotice: () => string | undefined,
  actions: HomeActions,
): Screen {
  let time = 0;
  return {
    shade: 0,
    build(menu) {
      const { width, height } = menu;
      const portrait = height > width;
      const short = portrait && isShortHome(height);
      const column = portrait
        ? { x: width / 2 - 302, width: 604 }
        : { x: homeMenuLeft(width), width: HOME_MENU_WIDTH };
      const center = column.x + column.width / 2;
      const still = ACCESSIBILITY.reduceMotion;
      menu.animate((_g, deltaSeconds) => {
        if (!still) time += deltaSeconds;
      });

      const titleY = portrait ? (short ? 128 : 190) : height / 2 - 246;
      const titleSize = portrait ? (short ? 130 : 172) : 140;
      logo.build(menu, center, titleY, titleSize, portrait ? (short ? 480 : 610) : 470);
      const underTitle = titleY + titleSize * (portrait ? 0.68 : 0.72);
      if (save.record > 0) {
        const text = menu.text(center, underTitle, TEXTS.record(save.record), { size: 28 });
        const pillWidth = menu.fit(text, 300) + 52;
        const x = center - pillWidth / 2;
        menu.pill({ x, y: underTitle - 24, width: pillWidth, height: 48 }, COLORS.navy);
      }

      const playHeight = portrait ? 118 : 108;
      const total = playHeight + DAILY_HEIGHT + TILE_HEIGHT * 2 + GAP * 3;
      let y = portrait ? height - 38 - total : height / 2 - 112;
      const notice = getNotice();
      if (notice !== undefined) {
        // Over the wall of the platform, below the character.
        const spot = portrait
          ? { x: center, y: y - 32, width: 460 }
          : { x: column.x / 2 + 10, y: height - 44, width: 400 };
        const text = menu.text(spot.x, spot.y, notice, { size: 24, weight: 500 });
        const pillWidth = menu.fit(text, spot.width - 44) + 44;
        menu.pill(
          { x: spot.x - pillWidth / 2, y: spot.y - 22, width: pillWidth, height: 44 },
          COLORS.navy,
        );
      }

      const play = { x: column.x, y, width: column.width, height: playHeight };
      menu.button(play, TEXTS.play, actions.play, 'primary', 54);
      if (!still) menu.animate((g) => drawWave(g, play, (time % WAVE_PERIOD) / WAVE_PERIOD));
      y += playHeight + GAP;

      dailyButton(menu, { ...play, y, height: DAILY_HEIGHT }, () => time, actions.daily);
      y += DAILY_HEIGHT + GAP;

      const tiles = [
        { label: TEXTS.skins, icon: drawTack, press: actions.skins },
        { label: TEXTS.leaderboard, icon: drawTrophy, press: actions.leaderboard },
        { label: TEXTS.events, icon: drawEvent, press: actions.events, soon: true },
        { label: TEXTS.shop, icon: drawShop, press: actions.shop, soon: true },
      ];
      const tileWidth = (column.width - GAP) / 2;
      tiles.forEach(({ label, icon, press, soon = false }, i) => {
        const box = {
          x: column.x + (i % 2) * (tileWidth + GAP),
          y: y + Math.floor(i / 2) * (TILE_HEIGHT + GAP),
          width: tileWidth,
          height: TILE_HEIGHT,
        };
        menu.button(box, '', press);
        const x = box.x + 76;
        const middle = box.y + TILE_HEIGHT / 2 - 4;
        const text = menu.text(x, middle, label, { size: 27, color: COLORS.navy, align: 'left' });
        menu.fit(text, tileWidth - 90);
        animateIcon(menu, icon, box.x + 42, middle, () => time - 0.5 * i);
        if (soon) badge(menu, box);
      });

      iconButton(menu, { x: 24, y: 24, width: 84, height: 84 }, drawGear, actions.settings);
    },
  };
}

function dailyButton(menu: Menu, box: Box, getTime: () => number, press: () => void): void {
  const minutes = minutesToNextDay();
  const middle = box.y + box.height / 2 - 4;
  menu.button(box, '', press);
  const x = box.x + 86;
  menu.text(x, middle - 14, TEXTS.daily, { size: 31, color: COLORS.navy, align: 'left' });
  const ends = TEXTS.dailyEnds(Math.floor(minutes / 60), minutes % 60);
  const soft = mixColors(COLORS.navy, COLORS.white, ACCESSIBILITY.highContrast ? 0 : 0.35);
  menu.text(x, middle + 19, ends, { size: 21, weight: 500, color: soft, align: 'left' });
  animateIcon(menu, drawCalendar, box.x + 46, middle, () => getTime() + 1);
  const right = box.x + box.width - 40;
  menu.animate((g) => {
    if (minutesToNextDay() !== minutes) menu.rebuild();
    // An arrow that asks to go in.
    const arrow = right + Math.sin(getTime() * 4) * 3;
    g.lineStyle(7, COLORS.pink);
    g.lineBetween(arrow - 6, middle - 12, arrow + 6, middle);
    g.lineBetween(arrow + 6, middle, arrow - 6, middle + 12);
    g.fillStyle(COLORS.pink).fillCircle(arrow + 6, middle, 3.5);
  });
}

/** Every icon hops a little, one after another. */
function animateIcon(
  menu: Menu,
  icon: DrawIcon,
  x: number,
  y: number,
  getTime: () => number,
): void {
  menu.animate((g) => {
    const time = ((getTime() % 4) + 4) % 4;
    const move = time < 0.5 ? Math.sin((time / 0.5) * Math.PI) : 0;
    const turn = time < 0.5 ? Math.sin((time / 0.5) * Math.PI * 2) * 0.14 : 0;
    placeIcon(g, icon, x, y - move * 6, 1 + move * 0.08, turn);
  });
}

function badge(menu: Menu, { x, y, width }: Box): void {
  const box = { x: x + width - 84, y: y - 11, width: 88, height: 30 };
  const middle = box.y + box.height / 2;
  menu.animate((g) => {
    g.fillStyle(COLORS.navy).fillRoundedRect(box.x - 3, box.y - 3, box.width + 6, 36, 18);
    g.fillStyle(COLORS.yellow).fillRoundedRect(box.x, box.y, box.width, box.height, 15);
  });
  menu.text(box.x + box.width / 2, middle, TEXTS.soon, { size: 20, color: COLORS.navy });
}

/** A ring that grows from the main button, and a reflection that crosses it. */
function drawWave(g: Parameters<Parameters<Menu['animate']>[0]>[0], box: Box, t: number): void {
  const { x, y, width, height } = box;
  if (t < 0.45) {
    const grown = t / 0.45;
    const out = 3 + grown * 15;
    g.lineStyle(5, COLORS.white, (1 - grown) * 0.85);
    g.strokeRoundedRect(x - out, y - out, width + out * 2, height + out * 2, 26 + out);
  }
  const shine = (t - 0.45) / 0.3;
  if (shine <= 0 || shine >= 1) return;
  const slant = 30;
  const left = x + 26 + (width - 52 - slant * 2) * shine;
  const bottom = y + height - 10;
  g.fillStyle(COLORS.white, 0.28 * Math.sin(shine * Math.PI));
  g.fillTriangle(left + slant, y + 3, left + slant * 2, y + 3, left, bottom);
  g.fillTriangle(left + slant * 2, y + 3, left + slant, bottom, left, bottom);
}
