/**
 * Renders the site's social preview: `social/preview.html` becomes
 * `public/social.jpg`, which `docs.config.ts` sets as `site.seo.image`. The
 * card is 1200×630, rendered at twice that for sharp previews, in the site's
 * own fonts, Onest and JetBrains Mono, which Cookbook installs. Run it after
 * a change to the card, the home page's hero or the theme's colors:
 * `pnpm -C apps/docs social`.
 *
 * A JPEG at quality 90 keeps the text sharp at a third of a PNG's size:
 * some apps, WhatsApp among them, skip a preview image over about 600 KB.
 */

import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const WIDTH = 1200;
const HEIGHT = 630;

const template = new URL('../social/preview.html', import.meta.url);
const output = fileURLToPath(new URL('../public/social.jpg', import.meta.url));

// The fonts come from Cookbook's own dependencies, as the site loads them.
const fromCookbook = createRequire(import.meta.resolve('@tenphi/cookbook'));
const font = async (family, file) => {
  const data = await readFile(fromCookbook.resolve(file));
  return `@font-face {
    font-family: '${family}';
    font-weight: 100 900;
    src: url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');
  }`;
};
const fonts = await Promise.all([
  font(
    'Onest',
    '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2',
  ),
  font(
    'JetBrains Mono',
    '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  ),
]);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
  });
  await page.setContent(await readFile(template, 'utf8'));
  await page.addStyleTag({ content: fonts.join('\n') });
  // These callbacks run in the page, so they reach its globals through
  // `globalThis`: this file is linted as Node code.
  await page.evaluate(() => globalThis.document.fonts.ready);
  const missing = await page.evaluate(() =>
    ['640 66px Onest', '19px "JetBrains Mono"'].filter(
      (each) => !globalThis.document.fonts.check(each),
    ),
  );
  if (missing.length > 0) {
    throw new Error(`The card's fonts didn't load: ${missing.join(', ')}.`);
  }
  // A card that overflows would be cut off in the image.
  const overflow = await page.evaluate(() => {
    const { documentElement, defaultView } = globalThis.document;
    return (
      documentElement.scrollWidth > defaultView.innerWidth ||
      documentElement.scrollHeight > defaultView.innerHeight
    );
  });
  if (overflow) throw new Error('The card is larger than 1200×630.');
  await page.screenshot({ path: output, type: 'jpeg', quality: 90 });
  console.log(`Wrote ${output} (${WIDTH * 2}×${HEIGHT * 2}).`);
} finally {
  await browser.close();
}
