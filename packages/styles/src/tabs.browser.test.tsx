/**
 * Tabs with the default styles, mounted through both adapters with the same
 * markup (spec: Testing → Components).
 */

import '@uniaria/elements/tabs';

import { tabs } from '@uniaria/core/tabs';
import { useBehavior } from '@uniaria/react';
import { emulateMedia, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, test } from 'vitest';

import { addStyle, contrast, rgba } from './testing/browser';
import {
  isChromium,
  mountHtml,
  mountReact,
  page,
  rootOf,
  settle,
  setUpPage,
  style,
  tabInto,
  token,
  unmount,
} from './testing/harness';

interface TabsProps {
  readonly orientation?: 'horizontal' | 'vertical';
  readonly isDisabled?: boolean;
  readonly disabledKeys?: readonly string[];
}

interface Adapter {
  /** Resolves to the root. */
  tabs(props?: TabsProps): Promise<HTMLElement>;
  unmount(): void;
}

const MANAGERS = ['npm', 'pnpm', 'yarn'];

const elements: Adapter = {
  async tabs(props = {}) {
    const attributes = [
      props.orientation ? ` orientation="${props.orientation}"` : '',
      props.isDisabled ? ' disabled' : '',
      props.disabledKeys
        ? ` disabled-keys='${JSON.stringify(props.disabledKeys)}'`
        : '',
    ].join('');
    await mountHtml(`
      <uni-tabs${attributes}>
        <div data-uni="tabs">
          <h3 data-element="Label">Installation</h3>
          <div data-element="List">
            ${MANAGERS.map(
              (key) =>
                `<button data-element="Tab" data-key="${key}">${key}</button>`,
            ).join('')}
          </div>
          ${MANAGERS.map(
            (key) =>
              `<div data-element="Panel" data-key="${key}">Run ${key} install.</div>`,
          ).join('')}
        </div>
      </uni-tabs>`);
    return rootOf('tabs');
  },
  unmount,
};

function ReactTabs(props: TabsProps) {
  const ui = useBehavior(tabs, {
    items: MANAGERS.map((key) => ({ key })),
    ...props,
  });
  return (
    <div {...ui.parts.root}>
      <h3 {...ui.parts.label}>Installation</h3>
      <div {...ui.parts.list}>
        {MANAGERS.map((key) => (
          <button key={key} data-key={key} {...ui.getItemProps('tab', key)}>
            {key}
          </button>
        ))}
      </div>
      {MANAGERS.map((key) => (
        <div key={key} data-key={key} {...ui.getItemProps('panel', key)}>
          Run {key} install.
        </div>
      ))}
    </div>
  );
}

const react: Adapter = {
  async tabs(props = {}) {
    await mountReact(<ReactTabs {...props} />);
    return rootOf('tabs');
  },
  unmount,
};

const item = (root: Element, part: string, key: string) =>
  root.querySelector<HTMLElement>(
    `[data-element="${part}"][data-key="${key}"]`,
  )!;
const tab = (root: Element, key: string) => item(root, 'Tab', key);
const panel = (root: Element, key: string) => item(root, 'Panel', key);
const list = (root: Element) =>
  root.querySelector<HTMLElement>('[data-element="List"]')!;

/** The line under the tab shown: its `::after`, a border along the list's. */
const line = (element: Element) => style(element, '::after');

setUpPage();

describe.each([
  ['elements', elements],
  ['react', react],
] as const)('%s', (_name, adapter) => {
  afterEach(async () => {
    await releaseInput();
    await pointer.move(page.sentinel);
    adapter.unmount();
    page.container.removeAttribute('dir');
    page.container.removeAttribute('style');
  });

  test('the tab shown takes the accent text and a 2-pixel line in it; the others neither', async () => {
    const root = await adapter.tabs();
    const shown = tab(root, 'npm');
    expect(rgba(style(shown).color)).toEqual(rgba(token('accent-text')));
    expect(line(shown).content).not.toBe('none');
    expect(parseFloat(line(shown).borderBottomWidth)).toBe(2);
    expect(line(shown).borderBottomColor).toBe(style(shown).color);
    expect(
      contrast(style(shown).color, style(document.body).backgroundColor),
    ).toBeGreaterThanOrEqual(4.5);
    const other = tab(root, 'pnpm');
    expect(line(other).content).toBe('none');
    expect(rgba(style(other).color)).toEqual(rgba(token('text-soft')));
  });

  test('the line lies on the list border, under the tab shown', async () => {
    const root = await adapter.tabs();
    const shown = tab(root, 'npm').getBoundingClientRect();
    const box = list(root).getBoundingClientRect();
    const border = parseFloat(style(list(root)).borderBottomWidth);
    expect(border).toBeGreaterThan(0);
    // The tab's margin is the room between its bottom and the border.
    const margin = parseFloat(style(tab(root, 'npm')).marginBottom);
    expect(shown.bottom + margin).toBeCloseTo(box.bottom - border, 0);
    expect(parseFloat(line(tab(root, 'npm')).bottom)).toBeCloseTo(-margin, 0);
  });

  test('a disabled tab takes the disabled text and no hover', async () => {
    const root = await adapter.tabs({ disabledKeys: ['yarn'] });
    const yarn = tab(root, 'yarn');
    expect(rgba(style(yarn).color)).toEqual(rgba(token('disabled-text')));
    await pointer.move(yarn);
    await settle();
    expect(style(yarn).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    await pointer.move(tab(root, 'pnpm'));
    await settle();
    expect(rgba(style(tab(root, 'pnpm')).backgroundColor)).toEqual(
      rgba(token('surface-hover')),
    );
  });

  test('a focus ring shows on the tab on focus-visible only, 2 pixels at 3:1', async () => {
    const root = await adapter.tabs();
    const shown = tab(root, 'npm');
    expect(parseFloat(style(shown).outlineWidth)).toBe(0);
    await tabInto();
    expect(shown.hasAttribute('data-focus-visible')).toBe(true);
    const ring = style(shown);
    expect(ring.outlineStyle).toBe('solid');
    expect(parseFloat(ring.outlineWidth)).toBeGreaterThanOrEqual(2);
    expect(
      contrast(ring.outlineColor, style(document.body).backgroundColor),
    ).toBeGreaterThanOrEqual(3);

    await pointer.click(tab(root, 'pnpm'));
    await settle();
    expect(parseFloat(style(tab(root, 'pnpm')).outlineWidth)).toBe(0);
  });

  test('every tab is at least 24 by 24 pixels', async () => {
    const root = await adapter.tabs();
    for (const key of MANAGERS) {
      const box = tab(root, key).getBoundingClientRect();
      expect(box.width, key).toBeGreaterThanOrEqual(24);
      expect(box.height, key).toBeGreaterThanOrEqual(24);
    }
  });

  test('hidden panels stay hidden, and the panel shown sits under the list', async () => {
    const root = await adapter.tabs();
    expect(style(panel(root, 'pnpm')).display).toBe('none');
    expect(style(panel(root, 'yarn')).display).toBe('none');
    const shown = panel(root, 'npm');
    expect(style(shown).display).not.toBe('none');
    expect(shown.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      list(root).getBoundingClientRect().bottom,
    );
  });

  test('vertical, the list is a column at the start, its border and the line at its end, mirrored right to left', async () => {
    let root = await adapter.tabs({ orientation: 'vertical' });
    const isBeside = () =>
      panel(root, 'npm').getBoundingClientRect().left >=
      list(root).getBoundingClientRect().right;
    expect(isBeside()).toBe(true);
    expect(tab(root, 'pnpm').getBoundingClientRect().top).toBeGreaterThan(
      tab(root, 'npm').getBoundingClientRect().top,
    );
    expect(parseFloat(style(list(root)).borderRightWidth)).toBeGreaterThan(0);
    expect(parseFloat(line(tab(root, 'npm')).borderRightWidth)).toBe(2);

    adapter.unmount();
    page.container.dir = 'rtl';
    root = await adapter.tabs({ orientation: 'vertical' });
    expect(
      list(root).getBoundingClientRect().left >=
        panel(root, 'npm').getBoundingClientRect().right,
    ).toBe(true);
    expect(parseFloat(style(list(root)).borderLeftWidth)).toBeGreaterThan(0);
    expect(parseFloat(line(tab(root, 'npm')).borderLeftWidth)).toBe(2);
  });

  test('the same selector, loaded later, wins over a tab in every state', async () => {
    const remove = addStyle(
      '[data-uni="tabs"] [data-element="Tab"] { color: rgb(1, 2, 3); }',
    );
    const root = await adapter.tabs({ disabledKeys: ['yarn'] });
    for (const key of MANAGERS) {
      expect(style(tab(root, key)).color, key).toBe('rgb(1, 2, 3)');
    }
    remove();
  });

  describe('media', () => {
    afterEach(() => emulateMedia({ forcedColors: null, reducedMotion: null }));

    test('with reduced motion, no transition runs', async () => {
      await emulateMedia({ reducedMotion: 'no-preference' });
      const root = await adapter.tabs();
      const durations = () =>
        style(tab(root, 'npm')).transitionDuration.split(', ');
      expect(durations().some((duration) => duration !== '0s')).toBe(true);
      await emulateMedia({ reducedMotion: 'reduce' });
      expect(durations().every((duration) => duration === '0s')).toBe(true);
    });

    test.runIf(isChromium)(
      'in forced colors, the line under the tab shown, the list border and the ring stay visible',
      async () => {
        await emulateMedia({ forcedColors: 'active' });
        const background = style(document.body).backgroundColor;
        const root = await adapter.tabs();
        const shown = tab(root, 'npm');
        expect(line(shown).borderBottomColor).not.toBe(background);
        expect(style(list(root)).borderBottomColor).not.toBe(background);
        expect(line(tab(root, 'pnpm')).content).toBe('none');
        await tabInto();
        expect(parseFloat(style(shown).outlineWidth)).toBeGreaterThanOrEqual(2);
        expect(style(shown).outlineColor).not.toBe(background);
      },
    );
  });

  test('at 200% text with WCAG 1.4.12 spacing, no tab clips its text', async () => {
    page.container.style.cssText =
      'font-size: 200%; line-height: 1.5; letter-spacing: 0.12em; word-spacing: 0.16em;';
    const remove = addStyle(
      '[data-uni] * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }',
    );
    const root = await adapter.tabs();
    for (const key of MANAGERS) {
      // The text, not the line under the tab shown, which overflows it on
      // purpose.
      const box = tab(root, key).getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(tab(root, key));
      const text = range.getBoundingClientRect();
      expect(text.top, key).toBeGreaterThanOrEqual(box.top - 1);
      expect(text.bottom, key).toBeLessThanOrEqual(box.bottom + 1);
      expect(text.left, key).toBeGreaterThanOrEqual(box.left - 1);
      expect(text.right, key).toBeLessThanOrEqual(box.right + 1);
    }
    remove();
  });

  test('at 320 pixels wide, a list of many tabs scrolls inside itself', async () => {
    page.container.style.cssText = 'inline-size: 320px;';
    const root = await adapter.tabs();
    list(root).style.cssText = 'inline-size: 120px;';
    expect(root.getBoundingClientRect().width).toBeLessThanOrEqual(320);
    expect(list(root).scrollWidth).toBeGreaterThan(list(root).clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });
});

describe('nested tabs', () => {
  afterEach(() => {
    unmount();
  });

  /** Tabs inside the first panel of tabs of the other orientation. */
  async function nested(outer: 'horizontal' | 'vertical'): Promise<{
    readonly inner: HTMLElement;
  }> {
    const inner = outer === 'vertical' ? 'horizontal' : 'vertical';
    const markup = (orientation: string, id: string, content: string) => `
      <uni-tabs orientation="${orientation}">
        <div data-uni="tabs" id="${id}">
          <div data-element="List">
            <button data-element="Tab" data-key="a">A</button>
            <button data-element="Tab" data-key="b">B</button>
          </div>
          <div data-element="Panel" data-key="a">${content}</div>
          <div data-element="Panel" data-key="b">B</div>
        </div>
      </uni-tabs>`;
    await mountHtml(
      markup(outer, 'outer', markup(inner, 'inner', 'Inner content')),
    );
    return { inner: page.container.querySelector<HTMLElement>('#inner')! };
  }

  // A root's state reaching into tabs nested in one of its panels would
  // lay the inner tabs out in the outer orientation.
  test('horizontal tabs in a vertical panel keep their row and their line under the tab', async () => {
    const { inner } = await nested('vertical');
    expect(style(list(inner)).flexDirection).toBe('row');
    expect(parseFloat(style(list(inner)).borderBottomWidth)).toBeGreaterThan(0);
    expect(parseFloat(style(list(inner)).borderRightWidth)).toBe(0);
    expect(parseFloat(line(tab(inner, 'a')).borderBottomWidth)).toBe(2);
    expect(parseFloat(line(tab(inner, 'a')).borderRightWidth)).toBe(0);
    expect(
      panel(inner, 'a').getBoundingClientRect().top,
    ).toBeGreaterThanOrEqual(list(inner).getBoundingClientRect().bottom);
  });

  test('vertical tabs in a horizontal panel keep their column and their line at the end', async () => {
    const { inner } = await nested('horizontal');
    expect(style(list(inner)).flexDirection).toBe('column');
    expect(parseFloat(style(list(inner)).borderRightWidth)).toBeGreaterThan(0);
    expect(parseFloat(style(list(inner)).borderBottomWidth)).toBe(0);
    expect(parseFloat(line(tab(inner, 'a')).borderRightWidth)).toBe(2);
    expect(parseFloat(line(tab(inner, 'a')).borderBottomWidth)).toBe(0);
    expect(
      panel(inner, 'a').getBoundingClientRect().left,
    ).toBeGreaterThanOrEqual(list(inner).getBoundingClientRect().right);
  });
});
