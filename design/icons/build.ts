/**
 * Draws every icon of the game from the vectors in `source/`. Run it after changing one of them:
 * `pnpm icons`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

type Layer = 'background' | 'foreground' | 'monochrome' | 'favicon';

interface Drawing {
  /** From back to front. */
  readonly layers: readonly Layer[];
  /**
   * Part of the layers that fills the image. Android moves its layers and cuts them with any shape,
   * so they have a margin all around that the other icons leave out.
   */
  readonly crop: 'layer' | 'icon';
  /** Radius of the corners, as a part of the size. */
  readonly corners?: number;
}

const FULL: Drawing = { layers: ['background', 'foreground'], crop: 'icon' };
const ROUNDED: Drawing = { ...FULL, corners: 0.22 };
/** With fewer and bigger details, to be read at 32 pixels or less. */
const TINY: Drawing = { layers: ['favicon'], crop: 'layer' };

/** Of 108 dp in an adaptive icon, 72 are seen. */
const ICON_IN_LAYER = 72 / 108;

const here = (path: string): URL => new URL(path, import.meta.url);

function source(layer: Layer): string {
  const svg = readFileSync(here(`source/${layer}.svg`)).toString('base64');
  return `data:image/svg+xml;base64,${svg}`;
}

async function draw(
  page: Page,
  { layers, crop, corners = 0 }: Drawing,
  size: number,
  type: 'png' | 'jpeg' = 'png',
): Promise<Buffer> {
  const width = crop === 'icon' ? size / ICON_IN_LAYER : size;
  const start = (size - width) / 2;
  const images = layers.map(
    (layer) =>
      `<img src="${source(layer)}" style="position:absolute;left:${start}px;top:${start}px;width:${width}px;height:${width}px">`,
  );
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0"><div style="position:fixed;inset:0;overflow:hidden;border-radius:${corners * size}px">${images.join('')}</div>`,
  );
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  return type === 'jpeg'
    ? page.screenshot({ type, quality: 95 })
    : page.screenshot({ type, omitBackground: true });
}

/** An .ico file is a list of images. Windows reads PNG ones since Vista. */
function ico(images: readonly { readonly size: number; readonly png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    // 256 does not fit in a byte: it is written as 0.
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

function save(path: string, data: Buffer): void {
  const file = here(path);
  mkdirSync(new URL('.', file), { recursive: true });
  writeFileSync(file, data);
  console.log(`${path}  ${(data.length / 1024).toFixed(1)} KB`);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const icon = async (sizes: readonly number[]) => {
    const images = [];
    for (const size of sizes) {
      images.push({ size, png: await draw(page, size <= 32 ? TINY : ROUNDED, size) });
    }
    return ico(images);
  };

  const web = '../../apps/game/public';
  save(`${web}/favicon.svg`, readFileSync(here('source/favicon.svg')));
  save(`${web}/favicon.ico`, await icon([16, 32, 48]));
  save(`${web}/apple-touch-icon.png`, await draw(page, FULL, 180));

  // The names that `@capacitor/assets` looks for.
  save('mobile/icon-only.png', await draw(page, FULL, 1024));
  save(
    'mobile/icon-background.png',
    await draw(page, { layers: ['background'], crop: 'layer' }, 1024),
  );
  save(
    'mobile/icon-foreground.png',
    await draw(page, { layers: ['foreground'], crop: 'layer' }, 1024),
  );
  save(
    'mobile/icon-monochrome.png',
    await draw(page, { layers: ['monochrome'], crop: 'layer' }, 1024),
  );
  save('mobile/google-play-512.png', await draw(page, FULL, 512));

  save('steam/app-icon-184.jpg', await draw(page, FULL, 184, 'jpeg'));
  save('steam/shortcut-icon-512.png', await draw(page, ROUNDED, 512));
  save('steam/icon.ico', await icon([16, 24, 32, 48, 64, 128, 256]));
} finally {
  await browser.close();
}
