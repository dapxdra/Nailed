import { isComplete, MISSIONS, type MissionSkin } from '@nailed/contracts';
import { DEFAULT_BALANCE, Simulation } from '@nailed/core';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import { SKINS, findSkin } from '../config/skins/index.ts';
import type { Skin } from '../config/skins/Skin.ts';
import { TEXTS } from '../config/texts.ts';
import { isUnlocked, type SaveData } from '../save/SaveData.ts';
import { CharacterView, type CharacterState } from '../view/CharacterView.ts';
import { COLORS, mixColors } from '../view/colors.ts';
import { drawConfetti } from './confetti.ts';
import { drawCheck, drawLock, placeIcon } from './icons.ts';
import { centered, drawFocus, type Box, type Screen } from './Menu.ts';

const SOFT = 0xb9c4e0;

/** What a locked skin asks for, and how far the player is. */
function missionOf(id: string, { progress }: SaveData) {
  const skin = id as MissionSkin;
  const mission = MISSIONS[skin];
  const value = isComplete(mission, progress) ? mission.goal : progress[mission.kind];
  return {
    text: TEXTS.missions[skin](mission.goal),
    progress: TEXTS.missionProgress(value, mission.goal),
    fraction: value / mission.goal,
  };
}

/** The six characters alive, standing still. The locked ones say how to get them. */
export function skinsScreen(
  save: SaveData,
  choose: (id: string) => void,
  onBack: () => void,
): Screen {
  const simulation = new Simulation(1);
  const { x: feetX, y: feetY } = simulation.position;
  const views = SKINS.map((skin) => new CharacterView(DEFAULT_BALANCE, skin));
  /** The one with its details on the screen. It may be locked. */
  let shown = save.skin;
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
        const center = box.x + box.width / 2;
        const inside = {
          x: box.x + 8,
          y: box.y + 8,
          width: box.width - 16,
          height: box.height - 60,
        };
        const mission = isUnlocked(save, skin.id) ? undefined : missionOf(skin.id, save);
        const chosen = skin.id === save.skin;
        menu.control({
          ...box,
          press: () => {
            shown = skin.id;
            if (!mission) choose(skin.id);
            menu.rebuild();
          },
          draw: (g, focused) => {
            if (focused) drawFocus(g, box, 24);
            const isShown = skin.id === shown;
            const border = mixColors(COLORS.navyLight, COLORS.white, isShown ? 0.6 : 0);
            g.fillStyle(chosen ? COLORS.pink : border);
            g.fillRoundedRect(box.x, box.y, box.width, box.height, 24);
            if (isShown && !chosen) {
              g.fillStyle(COLORS.navyLight);
              g.fillRoundedRect(box.x + 4, box.y + 4, box.width - 8, box.height - 8, 20);
            }
            g.fillStyle(chosen ? 0xffd3e0 : 0xbfe6f5);
            g.fillRoundedRect(inside.x, inside.y, inside.width, inside.height, 18);
            if (chosen) placeIcon(g, drawCheck, box.x + box.width - 30, box.y + 30);
          },
        });
        const nameColor = mission ? SOFT : COLORS.white;
        menu.text(center, box.y + box.height - 27, skin.name, { size: 28, color: nameColor });
        menu.animate((g, deltaSeconds) => {
          g.save();
          g.translateCanvas(center - 4, box.y + box.height - 70);
          g.scaleCanvas(1.05, 1.05);
          g.translateCanvas(-feetX, -feetY);
          views[i]?.draw(g, simulation, feetX, feetY, deltaSeconds);
          g.restore();
        });
        if (!mission) return;
        const bottom = inside.y + inside.height;
        const bar = { x: inside.x + 16, y: bottom - 26, width: inside.width - 32, height: 12 };
        menu.text(center, bottom - 48, mission.progress, { size: 28 });
        menu.animate((g) => {
          g.fillStyle(COLORS.navy, 0.55);
          g.fillRoundedRect(inside.x, inside.y, inside.width, inside.height, 18);
          placeIcon(g, drawLock, box.x + box.width - 38, box.y + 40);
          g.fillStyle(COLORS.navy).fillRoundedRect(bar.x, bar.y, bar.width, bar.height, 6);
          if (mission.fraction <= 0) return;
          g.fillStyle(COLORS.yellow);
          g.fillRoundedRect(bar.x, bar.y, Math.max(12, bar.width * mission.fraction), 12, 6);
        });
      });

      const { name } = findSkin(shown);
      const mission = isUnlocked(save, shown) ? undefined : missionOf(shown, save);
      const about =
        mission?.text ?? TEXTS.skinDescriptions[shown as keyof typeof TEXTS.skinDescriptions];
      if (portrait) {
        const y = top + gridHeight;
        const center = panel.x + panel.width / 2;
        menu.text(center, y + 40, `${name}: ${about}`, {
          size: 25,
          weight: 500,
          wrap: 620,
          ...(mission && { color: COLORS.yellow }),
        });
        menu.text(center, y + 92, TEXTS.skinsNote, { size: 23, weight: 400, color: SOFT });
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
        if (mission) {
          menu.text(center, top + 106, TEXTS.mission, { size: 24, color: COLORS.yellow });
        }
        menu.text(center, top + 200, about, { size: 25, weight: 500, wrap: width });
        if (mission) menu.text(center, top + 290, mission.progress, { size: 34 });
        menu.text(center, top + 366, TEXTS.skinsNote, {
          size: 22,
          weight: 400,
          color: SOFT,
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

/** Seconds between two jumps of joy. */
const HOP_PERIOD = 1.6;

/** The player has just completed the mission of a skin. */
export function newSkinScreen(
  skin: Skin,
  mission: string,
  actions: { use(): void; later(): void },
): Screen {
  const simulation = new Simulation(1);
  const { x: feetX, y: feetY } = simulation.position;
  const view = new CharacterView(DEFAULT_BALANCE, skin);
  let time = 0;
  let hops = 0;
  return {
    shade: 0.6,
    // The player was still pressing to save the run.
    guardSeconds: 0.6,
    onBack: actions.later,
    build(menu) {
      const panel = centered(menu, 560, 700);
      const center = panel.x + panel.width / 2;
      const { y } = panel;
      menu.panel(panel);
      menu.text(center, y + 56, TEXTS.newSkin, { size: 44, color: COLORS.yellow });
      const box = { x: center - 230, y: y + 100, width: 460, height: 300 };
      menu.animate((g, deltaSeconds) => {
        // With less motion it only hops once.
        const still = ACCESSIBILITY.reduceMotion;
        if (!still) time += deltaSeconds;
        if (time >= hops * HOP_PERIOD) {
          hops++;
          view.onEvent('perfect');
        }
        g.fillStyle(0xbfe6f5).fillRoundedRect(box.x, box.y, box.width, box.height, 26);
        for (let i = 0; i < 12; i++) {
          // A light that turns behind the character.
          const angle = time * 0.4 + (i * Math.PI) / 6;
          const ray = (turn: number) => [
            center + Math.cos(angle + turn) * 142,
            box.y + 150 + Math.sin(angle + turn) * 142,
          ];
          const [x1 = 0, y1 = 0] = ray(-0.12);
          const [x2 = 0, y2 = 0] = ray(0.12);
          g.fillStyle(COLORS.white, 0.5).fillTriangle(center, box.y + 150, x1, y1, x2, y2);
        }
        drawConfetti(g, box, time);
        const { phase, phaseTicks, power, currentPlatform, nextPlatform } = simulation;
        const state: CharacterState = {
          ...{ phase, phaseTicks, power, currentPlatform, nextPlatform },
          ...(!still && { exercise: { kind: 'twirl', time } }),
        };
        g.fillStyle(COLORS.navy, 0.25).fillEllipse(center, box.y + 262, 120, 16);
        g.save();
        g.translateCanvas(center - 6, box.y + 262);
        g.scaleCanvas(1.35, 1.35);
        g.translateCanvas(-feetX, -feetY);
        view.draw(g, state, feetX, feetY, deltaSeconds);
        g.restore();
      });
      menu.text(center, y + 440, skin.name, { size: 46 });
      menu.text(center, y + 490, mission, { size: 24, weight: 500, color: SOFT, wrap: 480 });
      const x = center - 205;
      const use = { x, y: y + 522, width: 410, height: 82 };
      menu.button(use, TEXTS.useSkin(skin.name), actions.use, 'primary', 36);
      menu.button({ x, y: y + 614, width: 410, height: 62 }, TEXTS.later, actions.later);
    },
  };
}
