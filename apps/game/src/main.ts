import '@fontsource/rubik/latin-400.css';
import '@fontsource/rubik/latin-500.css';
import '@fontsource/rubik/latin-800.css';
import Phaser from 'phaser';
import { createWebPlatform } from './platform/web.ts';
import { GameScene } from './scenes/GameScene.ts';
import { FONT } from './view/colors.ts';

/** More than this costs a lot of pixels on phones and is hard to notice. */
const MAX_PIXEL_RATIO = 2;

const container = document.querySelector<HTMLElement>('#game');
if (!container) throw new Error('Missing #game element');
const parent = container;

function canvasSize(): { width: number; height: number; zoom: number } {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  return {
    width: Math.max(1, Math.round(parent.clientWidth * ratio)),
    height: Math.max(1, Math.round(parent.clientHeight * ratio)),
    zoom: 1 / ratio,
  };
}

/** Canvas texts do not update when a font arrives, so it has to be ready before. */
async function loadFonts(): Promise<void> {
  const loaded = Promise.all(
    [400, 500, 800].map((weight) => document.fonts.load(`${weight} 32px ${FONT}`)),
  );
  // Without them the game still works, so it never waits too long.
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([loaded.catch(() => undefined), timeout]);
}

await loadFonts();
const scene = new GameScene(createWebPlatform());
const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#8fd8f2',
  banner: false,
  // One canvas pixel per screen pixel: the RESIZE mode looks blurry on phones.
  scale: { parent, mode: Phaser.Scale.NONE, ...canvasSize() },
  // OneButton reads every device, with the exact time of each press.
  input: false,
  // GameAudio makes every sound.
  audio: { noAudio: true },
  scene,
});

const resizeObserver = new ResizeObserver(() => {
  if (!game.isBooted) return;
  const { width, height, zoom } = canvasSize();
  game.scale.resize(width, height);
  // In this order: with a zoom of 1, resize() leaves the old CSS size and setZoom() updates it.
  game.scale.setZoom(zoom);
});
resizeObserver.observe(parent);

if (import.meta.env.DEV) {
  void import('./debug/DebugPanel.ts').then(({ createDebugPanel }) => createDebugPanel(scene));
}

if (import.meta.hot) {
  import.meta.hot.accept(() => window.location.reload());
}
