/**
 * Renders the site's social preview: `social/preview.html` becomes
 * `public/social.jpg`, which `docs.config.ts` sets as `site.seo.image`. The
 * card is 1200×630, rendered at twice that for sharp previews, in the site's
 * own font, Onest, which Cookbook installs. Its picture is
 * the home page hero's blueprint, screenshot from the built site (`dist/`)
 * with reduced motion, so it shows the drawing's last, still frame and
 * follows the hero without a copy to keep in step. `pnpm -C apps/docs social`
 * builds the site, then runs this. Run it after a change to the card, the
 * hero or the theme's colors.
 *
 * A JPEG at quality 90 keeps the text sharp at a third of a PNG's size:
 * some apps, WhatsApp among them, skip a preview image over about 600 KB.
 */

import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const WIDTH = 1200;
const HEIGHT = 630;

const template = new URL('../social/preview.html', import.meta.url);
const output = fileURLToPath(new URL('../public/social.jpg', import.meta.url));
const site = fileURLToPath(new URL('../dist/', import.meta.url));

// The font comes from Cookbook's own dependencies, as the site loads it.
const fromCookbook = createRequire(import.meta.resolve('@tenphi/cookbook'));
const font = async (family, file) => {
  const data = await readFile(fromCookbook.resolve(file));
  return `@font-face {
    font-family: '${family}';
    font-weight: 100 900;
    src: url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');
  }`;
};
const onest = await font(
  'Onest',
  '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2',
);

/** Serves the built site, since its pages load assets from the root. */
const serve = async (root) => {
  const types = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    let path = join(root, normalize(decodeURIComponent(pathname)));
    try {
      if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
      const body = await readFile(path);
      response.writeHead(200, {
        'content-type': types[extname(path)] ?? 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() };
};

try {
  await stat(join(site, 'index.html'));
} catch {
  throw new Error('Build the site first: pnpm -C apps/docs build.');
}

const browser = await chromium.launch();
const server = await serve(site);
try {
  // The hero's drawing, without the link cards under it, in the light theme.
  const home = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  await home.goto(server.url);
  await home.addStyleTag({
    content:
      '[data-element="HomeBlueprint"] [data-element="Cards"] { display: none !important }',
  });
  await home.evaluate(() => globalThis.document.fonts.ready);
  const drawing = home.locator('[data-element="HomeBlueprint"]');
  // Clear the page behind it, so its rounded corners sit on the card.
  await drawing.evaluate((element) => {
    for (let each = element.parentElement; each; each = each.parentElement) {
      each.style.setProperty('background', 'transparent', 'important');
    }
  });
  const blueprint = await drawing.screenshot({ omitBackground: true });

  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
  });
  await page.setContent(await readFile(template, 'utf8'));
  await page.addStyleTag({ content: onest });
  await page.evaluate(
    (source) => {
      const image = globalThis.document.querySelector('[data-blueprint]');
      image.src = source;
      return image.decode();
    },
    `data:image/png;base64,${blueprint.toString('base64')}`,
  );
  // These callbacks run in the page, so they reach its globals through
  // `globalThis`: this file is linted as Node code.
  await page.evaluate(() => globalThis.document.fonts.ready);
  const missing = await page.evaluate(() =>
    ['640 66px Onest'].filter((each) => !globalThis.document.fonts.check(each)),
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
  server.close();
}
