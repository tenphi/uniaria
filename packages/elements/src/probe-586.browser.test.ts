/**
 * A probe for #586, never merged: which inputs each engine puts back after
 * Back when they aren't shown, and whether one gets another one's value.
 * Plain pages, without UniAria. It fails on purpose at the end: the log of a
 * failure has the lines, which start with PROBE586, and a passing test's not.
 */

import { afterAll, afterEach, expect, it } from 'vitest';
import { server } from 'vitest/browser';

import { goBackTo } from '../../core/src/dom/restored.fixture';

type Probe = Window & { visits?: number };

const lines: string[] = [];
afterAll(() => {
  throw new Error(`\n${lines.join('\n')}`);
});

afterEach(() => {
  document.body.replaceChildren();
  delete (window as Probe).visits;
});

const field = (name: string, attributes = '', isNamed = true) =>
  `<input data-field="${name}" ${isNamed ? `name="${name}"` : ''} ${attributes}>`;
const INLINE = 'type="text" style="display: none"';

/**
 * Each case: what the page has, and what it has on the way back, where that
 * differs. `script` runs in both, as the parser reaches it.
 */
const CASES: Record<
  string,
  { first: string; back?: string; css?: string; script?: string }
> = {
  'shown (control)': { first: field('a') },
  'type="hidden" (control)': { first: field('a', 'type="hidden"') },
  'hidden by the attribute': { first: field('a', 'type="text" hidden') },
  'hidden by an inline style': { first: field('a', INLINE) },
  'hidden by an inline style, against the app’s CSS': {
    first: field('a', INLINE),
    css: 'input { display: block }',
  },
  'hidden by an inline style, no name': { first: field('a', INLINE, false) },
  'a textarea hidden by an inline style': {
    first:
      '<textarea data-field="a" name="a" style="display: none"></textarea>',
  },
  // As UniAria would do it: the markup says type="hidden".
  'made a hidden text input by a script': {
    first: field('a', 'type="hidden"'),
    script: `const i = document.querySelector('[data-field]');
      i.type = 'text'; i.style.display = 'none';`,
  },
  'made one once the page is parsed': {
    first: field('a', 'type="hidden"'),
    script: `addEventListener('DOMContentLoaded', () => {
      const i = document.querySelector('[data-field]');
      i.type = 'text'; i.style.display = 'none'; });`,
  },
  'made one 100 ms after the load': {
    first: field('a', 'type="hidden"'),
    script: `addEventListener('load', () => setTimeout(() => {
      const i = document.querySelector('[data-field]');
      i.type = 'text'; i.style.display = 'none'; }, 100));`,
  },
  'hidden by an inline style, with a default': {
    first: field('a', `${INLINE} value="1"`),
  },
  'hidden, autocomplete="off"': {
    first: field('a', `${INLINE} autocomplete="off"`),
  },
  'a form with autocomplete="off"': {
    first: `</form><form autocomplete="off">${field('a', INLINE)}`,
  },
  'names, one field fewer on return': {
    first: field('a', INLINE) + field('b', INLINE) + field('c', INLINE),
    back: field('b', INLINE) + field('c', INLINE),
  },
  'names, one field more on return': {
    first: field('b', INLINE) + field('c', INLINE),
    back: field('a', INLINE) + field('b', INLINE) + field('c', INLINE),
  },
  'names, two fields swap': {
    first: field('a', INLINE) + field('b', INLINE),
    back: field('b', INLINE) + field('a', INLINE),
  },
  'names, the last field gone': {
    first: field('a', INLINE) + field('b', INLINE) + field('c', INLINE),
    back: field('a', INLINE) + field('b', INLINE),
  },
  'no names, one field fewer on return': {
    first:
      field('a', '', false) + field('b', '', false) + field('c', '', false),
    back: field('b', '', false) + field('c', '', false),
  },
  'no names, two fields swap': {
    first: field('a', '', false) + field('b', '', false),
    back: field('b', '', false) + field('a', '', false),
  },
  // #647: a one-time code must not come back.
  'one-time-code': { first: field('a', 'autocomplete="one-time-code"') },
  'one-time-code, off on pagehide': {
    first: field('a', 'autocomplete="one-time-code"'),
    script: `addEventListener('pagehide', () => {
      document.querySelector('[data-field]').autocomplete = 'off'; });`,
  },
};

const read = (page: Document) =>
  [
    ...page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      '[data-field]',
    ),
  ]
    .map((input) => {
      const isShown = page.defaultView!.getComputedStyle(input).display;
      return `${input.dataset.field}=${JSON.stringify(input.value)}${isShown === 'none' ? '' : ' (shown)'}`;
    })
    .join(' ');

it.each(Object.entries(CASES))(
  '%s',
  async (name, { first, back = first, css = '', script = '' }) => {
    (window as Probe).visits = 0;
    const markup = (html: string) =>
      JSON.stringify(html).replaceAll('<', '\\u003c');
    const { page, finishLoading } = await goBackTo(
      // The parser makes the controls, others than before on the way back.
      `<style>${css}</style><form><script>
        document.write(parent.visits++ === 0 ? ${markup(first)} : ${markup(back)});
      </script></form><script>${script}</script>`,
      async (left) => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        for (const input of left.querySelectorAll<HTMLInputElement>(
          '[data-field]',
        )) {
          input.value = `mine-${input.dataset.field}`;
        }
      },
    );
    await finishLoading();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const [visit] = page.defaultView!.performance.getEntriesByType(
      'navigation',
    ) as PerformanceNavigationTiming[];
    lines.push(
      `PROBE586 ${server.browser} | ${name} | ${read(page)} | visits ${(window as Probe).visits} | ${visit?.type}`,
    );
    // Two visits, or the browser kept the page and this says nothing.
    expect((window as Probe).visits).toBe(2);
  },
);
