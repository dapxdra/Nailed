import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene.ts';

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

const scene = new GameScene();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#14213d',
  banner: false,
  // One canvas pixel per screen pixel: the RESIZE mode looks blurry on phones.
  scale: { parent, mode: Phaser.Scale.NONE, ...canvasSize() },
  // OneButton reads every device, with the exact time of each press.
  input: false,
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
