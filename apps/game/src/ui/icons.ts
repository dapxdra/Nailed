import type Phaser from 'phaser';
import { COLORS } from '../view/colors.ts';
import type { Box, Menu } from './Menu.ts';

type Graphics = Phaser.GameObjects.Graphics;

/** Draws around (0, 0), in a square of 48. */
export type DrawIcon = (g: Graphics) => void;

const STEEL = 0xa9bacb;
const PINK_LIGHT = 0xffd8e5;
const GOLD = 0xffc21f;

/** Draws an icon somewhere else, with another size and rotation. */
export function placeIcon(
  g: Graphics,
  draw: DrawIcon,
  x: number,
  y: number,
  scale = 1,
  angle = 0,
): void {
  g.save();
  g.translateCanvas(x, y);
  g.rotateCanvas(angle);
  g.scaleCanvas(scale, scale);
  draw(g);
  g.restore();
}

export function iconButton(menu: Menu, box: Box, draw: DrawIcon, onPress: () => void): void {
  menu.button(box, '', onPress);
  menu.animate((g) => placeIcon(g, draw, box.x + box.width / 2, box.y + box.height / 2 - 4));
}

export const drawGear: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillCircle(0, 0, 19);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    g.fillCircle(20 * Math.cos(angle), 20 * Math.sin(angle), 5.5);
  }
  g.fillStyle(COLORS.white).fillCircle(0, 0, 8);
};

export const drawHouse: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillTriangle(-24, 0, 0, -22, 24, 0);
  g.fillRoundedRect(-16, -4, 32, 24, 4);
  g.fillStyle(COLORS.white).fillRect(-5, 7, 10, 13);
};

/** To look at what is behind. */
export const drawEye: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillEllipse(0, 0, 50, 32);
  g.fillStyle(COLORS.white).fillEllipse(0, 0, 40, 22);
  g.fillStyle(COLORS.navy).fillCircle(0, 0, 10);
  g.fillStyle(COLORS.white).fillCircle(3, -3, 3);
};

export const drawCheck: DrawIcon = (g) => {
  g.fillStyle(COLORS.pink).fillCircle(0, 0, 18);
  g.lineStyle(6, COLORS.white);
  g.lineBetween(-8, 0, -2, 7).lineBetween(-2, 7, 9, -6);
};

export const drawLock: DrawIcon = (g) => {
  g.lineStyle(14, COLORS.navy).beginPath();
  g.arc(0, -8, 12, Math.PI, Math.PI * 2).strokePath();
  g.fillStyle(COLORS.navy).fillRoundedRect(-23, -8, 46, 34, 10);
  g.lineStyle(6, COLORS.white).beginPath();
  g.arc(0, -8, 12, Math.PI, Math.PI * 2).strokePath();
  g.fillStyle(GOLD).fillRoundedRect(-19, -4, 38, 26, 7);
  g.fillStyle(COLORS.navy).fillCircle(0, 6, 4.5).fillRoundedRect(-2, 6, 4, 10, 2);
};

/** The face of a thumbtack. */
export const drawTack: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillRoundedRect(-24, -24, 48, 17, 8);
  g.fillRoundedRect(-16, -14, 32, 38, { tl: 4, tr: 4, bl: 15, br: 15 });
  g.fillStyle(COLORS.red).fillRoundedRect(-21, -21, 42, 11, 5);
  g.fillStyle(STEEL).fillRoundedRect(-13, -9, 26, 30, { tl: 2, tr: 2, bl: 12, br: 12 });
  g.fillStyle(COLORS.navy).fillEllipse(-4, 1, 5, 9).fillEllipse(6, 1, 5, 9);
  g.fillRoundedRect(-3, 10, 8, 3.5, 1.7);
};

export const drawTrophy: DrawIcon = (g) => {
  g.lineStyle(5, COLORS.navy).strokeCircle(-15, -10, 7).strokeCircle(15, -10, 7);
  g.fillStyle(COLORS.navy);
  g.fillRoundedRect(-17, -24, 34, 32, { tl: 4, tr: 4, bl: 16, br: 16 });
  g.fillRect(-5, 4, 10, 12).fillRoundedRect(-15, 13, 30, 11, 4);
  g.fillStyle(GOLD);
  g.fillRoundedRect(-13, -20, 26, 24, { tl: 2, tr: 2, bl: 12, br: 12 });
  g.fillStyle(COLORS.white).fillRoundedRect(-8, -16, 5, 13, 2.5);
};

export const drawCalendar: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillRoundedRect(-22, -19, 44, 42, 8);
  g.fillStyle(COLORS.white).fillRoundedRect(-18, -15, 36, 34, 5);
  g.fillStyle(COLORS.pink).fillRoundedRect(-18, -15, 36, 12, { tl: 5, tr: 5, bl: 0, br: 0 });
  g.fillStyle(COLORS.navy);
  for (const x of [-10, 10]) g.fillRoundedRect(x - 3, -25, 6, 13, 3);
  g.lineStyle(5, COLORS.navy);
  g.lineBetween(-8, 7, -2, 13).lineBetween(-2, 13, 9, 2);
};

function star(g: Graphics, radius: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const distance = i % 2 === 0 ? radius : radius * 0.52;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance - 2;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillPath();
}

/** A star between two ribbons. */
export const drawEvent: DrawIcon = (g) => {
  g.fillStyle(COLORS.pinkDark);
  g.fillTriangle(-20, 8, -2, 4, -15, 27).fillTriangle(20, 8, 2, 4, 15, 27);
  g.fillStyle(COLORS.navy);
  star(g, 25);
  g.fillStyle(GOLD);
  star(g, 18);
};

/** A stall with an awning. */
export const drawShop: DrawIcon = (g) => {
  g.fillStyle(COLORS.navy).fillRoundedRect(-19, -8, 38, 32, 4);
  g.fillStyle(PINK_LIGHT).fillRect(-15, 0, 30, 20);
  g.fillStyle(0x7b61d9).fillRoundedRect(-11, 5, 9, 15, 2);
  g.fillStyle(COLORS.white).fillRoundedRect(2, 5, 10, 8, 2);
  g.fillStyle(COLORS.navy).fillRoundedRect(-24, -24, 48, 18, 5);
  for (let i = 0; i < 5; i++) {
    const x = -22 + i * 8.8;
    g.fillCircle(x + 4.4, -4, 6.4);
  }
  for (let i = 0; i < 5; i++) {
    const x = -20.5 + i * 8.2;
    g.fillStyle(i % 2 === 0 ? COLORS.pink : COLORS.white);
    g.fillRect(x, -21, 8.2, 17).fillCircle(x + 4.1, -4.5, 4.1);
  }
};
