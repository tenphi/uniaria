/**
 * Builds the scripts the site's live demos run: `demo/<page>.ts` becomes
 * `public/demo/<page>.js`, one classic script per page, which a `Preview`
 * inlines through its `scripts` prop. Each bundles its own copy of the
 * runtime, since a demo runs in a sandboxed frame of its own. One isn't a
 * demo: `hero.js`, which the home page's hero loads itself, for its
 * drawing's cards and story (`demo/hero.ts`). Built from the workspace
 * sources (the `uniaria-source` export condition, as the tests resolve
 * them), so the site needs no package build. Pass page names to rebuild only
 * those (`node scripts/build-demo.mjs select combobox`).
 *
 * A demo imports `uniaria-styles:<name>,…` for the default styles of those
 * components with their tokens, as a string (`uniaria-styles:` alone for
 * the tokens): `@uniaria/styles` builds them here in Node, as its own build
 * would.
 */

import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import {
  build,
  defaultClientConditions,
  defaultServerConditions,
  runnerImport,
} from 'vite';

const app = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv.slice(2);
const entries = (await readdir(new URL('../demo', import.meta.url)))
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
  .map((file) => file.slice(0, -'.ts'.length))
  .filter((page) => only.length === 0 || only.includes(page));

// `runnerImport` runs in its own `inline` environment, which leaves every
// package to Node: Node knows no `uniaria-source` condition and would need
// the package built, so Vite takes the workspace packages itself.
const { module: styles } = await runnerImport('@uniaria/styles/build', {
  root: app,
  configFile: false,
  logLevel: 'warn',
  environments: {
    inline: {
      resolve: {
        conditions: ['uniaria-source', ...defaultServerConditions],
        noExternal: [/^@uniaria\//],
      },
    },
  },
});

const STYLES = 'uniaria-styles:';
const defaultStyles = {
  name: 'uniaria-styles',
  resolveId: (id) => (id.startsWith(STYLES) ? `\0${id}` : null),
  load(id) {
    if (!id.startsWith(`\0${STYLES}`)) return null;
    // `uniaria-styles:` alone is the tokens only.
    const components = id
      .slice(STYLES.length + 1)
      .split(',')
      .filter(Boolean);
    return `export default ${JSON.stringify(styles.buildCss({ components }))};`;
  },
};

for (const [index, page] of entries.entries()) {
  await build({
    root: app,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    plugins: [defaultStyles],
    resolve: { conditions: ['uniaria-source', ...defaultClientConditions] },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: 'public/demo',
      emptyOutDir: index === 0 && only.length === 0,
      target: 'es2022',
      lib: {
        entry: `demo/${page}.ts`,
        formats: ['iife'],
        name: 'UniAriaDemo',
        fileName: () => `${page}.js`,
      },
    },
  });
}
