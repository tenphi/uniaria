/**
 * Tree with the default styles in forced colors (spec: Testing →
 * Components), through the elements: the row under the focus takes the
 * system highlight, and a checked checkbox in it keeps an edge.
 */

import '@uniaria/elements/tree';

import { emulateMedia, keyboard } from '@uniaria/testing/browser';
import { afterEach, describe, expect, test } from 'vitest';

import { rgba, systemColor } from './testing/browser';
import {
  isChromium,
  mountHtml,
  page,
  settle,
  setUpPage,
  style,
  tabInto,
  unmount,
} from './testing/harness';

const row = (key: string, label: string, level: number) => `
  <div data-element="Item" data-key="${key}" data-level="${level}">
    <span data-element="ItemCheckbox" data-key="${key}"></span>
    <span data-element="ItemLabel" data-key="${key}">${label}</span>
  </div>`;

const TREE = `
  <uni-tree checkable>
    <div data-uni="tree" aria-label="Files">
      ${row('guide', 'Guide', 1)}
      ${row('readme', 'Readme', 1)}
    </div>
  </uni-tree>`;

/** A row by its key, which its id ends with. */
function item(key: string): HTMLElement {
  const element = page.container.querySelector<HTMLElement>(
    `[data-element="Item"][id$="-item-${key}"]`,
  );
  if (!element) throw new Error(`No ${key} row.`);
  return element;
}

const checkbox = (key: string) =>
  item(key).querySelector<HTMLElement>('[data-element="ItemCheckbox"]')!;

setUpPage();

describe('a tree in forced colors', () => {
  afterEach(async () => {
    unmount();
    await emulateMedia({ forcedColors: null });
  });

  test.runIf(isChromium)(
    'the focused row takes the system highlight, and its checked checkbox keeps an edge in the highlight’s text',
    async () => {
      await emulateMedia({ forcedColors: 'active' });
      await mountHtml(TREE);
      await tabInto();
      const guide = item('guide');
      expect(document.activeElement).toBe(guide);
      await keyboard.press('Space');
      await settle();
      expect(guide.hasAttribute('data-selected')).toBe(true);
      const highlight = rgba(systemColor('Highlight'));
      const text = rgba(systemColor('HighlightText'));
      expect(style(guide).forcedColorAdjust).toBe('none');
      expect(rgba(style(guide).backgroundColor)).toEqual(highlight);
      expect(rgba(style(guide).color)).toEqual(text);
      expect(rgba(style(checkbox('guide')).borderTopColor)).toEqual(text);

      // Off the row, the checked box takes the highlight's edge again,
      // and the row the system's colors.
      await keyboard.press('ArrowDown');
      await settle();
      expect(document.activeElement).toBe(item('readme'));
      expect(style(guide).forcedColorAdjust).toBe('auto');
      expect(rgba(style(checkbox('guide')).borderTopColor)).toEqual(highlight);
    },
  );
});
