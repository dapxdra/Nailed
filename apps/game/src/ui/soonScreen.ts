import { ACCESSIBILITY } from '../config/accessibility.ts';
import { TEXTS } from '../config/texts.ts';
import { COLORS } from '../view/colors.ts';
import { drawConfetti } from './confetti.ts';
import { drawEvent, drawShop, placeIcon } from './icons.ts';
import { centered, type Screen } from './Menu.ts';

const WINDOW = { width: 460, height: 230 };

/** For what is announced in the home screen and does not exist yet. */
export function soonScreen(kind: 'events' | 'shop', onBack: () => void): Screen {
  let time = 0;
  const icon = kind === 'events' ? drawEvent : drawShop;
  return {
    shade: 0.55,
    onBack,
    onOutside: onBack,
    build(menu) {
      const panel = centered(menu, 560, 652);
      const center = panel.x + panel.width / 2;
      const { y } = panel;
      menu.panel(panel);
      menu.text(center, y + 56, TEXTS[kind], { size: 48 });

      const left = center - WINDOW.width / 2;
      const top = y + 100;
      menu.animate((g, deltaSeconds) => {
        if (!ACCESSIBILITY.reduceMotion) time += deltaSeconds;
        g.fillStyle(COLORS.navyLight);
        g.fillRoundedRect(left, top, WINDOW.width, WINDOW.height, 26);
        drawConfetti(g, { x: left, y: top, ...WINDOW }, time);
        const hop = Math.abs(Math.sin(time * 2.6));
        g.fillStyle(COLORS.navy, 0.45);
        g.fillEllipse(center, top + 196, 130 - hop * 28, 18 - hop * 4);
        const angle = Math.sin(time * 2.6) * 0.06;
        placeIcon(g, icon, center, top + 112 - hop * 14, 3.1, angle);
      });

      // A sign that hangs from the window and swings.
      const hook = top + WINDOW.height - 4;
      const length = 62;
      const sign = menu.text(center, hook + length, TEXTS.comingSoon, {
        size: 34,
        color: COLORS.navy,
      });
      const signWidth = menu.fit(sign, 380) + 64;
      menu.animate((g) => {
        const angle = Math.sin(time * 1.9) * 0.05;
        g.save();
        g.translateCanvas(center, hook);
        g.rotateCanvas(angle);
        g.lineStyle(5, 0xb9c4e0);
        g.lineBetween(-90, 0, -90, length - 26).lineBetween(90, 0, 90, length - 26);
        g.fillStyle(COLORS.outline);
        g.fillRoundedRect(-signWidth / 2 - 5, length - 37, signWidth + 10, 74, 20);
        g.fillStyle(COLORS.yellow);
        g.fillRoundedRect(-signWidth / 2, length - 32, signWidth, 64, 16);
        g.fillStyle(COLORS.navy);
        for (const side of [-1, 1]) g.fillCircle(side * (signWidth / 2 - 14), length, 4);
        g.restore();
        sign.setRotation(angle);
        menu.moveText(sign, center - Math.sin(angle) * length, hook + Math.cos(angle) * length);
      });

      const text = kind === 'events' ? TEXTS.eventsSoon : TEXTS.shopSoon;
      menu.text(center, y + 482, text, { size: 25, weight: 500 });
      const button = { x: center - 170, y: y + 540, width: 340, height: 84 };
      menu.button(button, TEXTS.understood, onBack, 'primary', 36);
    },
  };
}
