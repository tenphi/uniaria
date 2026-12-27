/**
 * A custom element that stops and starts again as its host is moved in one
 * call: `append()` of a row that is in the page. The outer element has started
 * again before the inner one hears that it left (#622).
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './dialog';
import './popover';
import './select';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { open(): void; close(): void; isOpen: boolean };

const find = <T extends HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isShown = (id: string) => find(id).matches(':popover-open, :modal');
const active = () => document.activeElement?.id;

const overlay = (
  kind: string,
  id: string,
  content: string,
  attributes = '',
) => {
  const tag = kind === 'dialog' ? 'dialog' : 'div';
  return `<uni-${kind} id="${id}-host" ${attributes}>
    <button data-uni-part="${kind}-trigger" id="${id}-trigger">${id}</button>
    <${tag} data-uni="${kind}" id="${id}" aria-label="${id}">${content}</${tag}>
  </uni-${kind}>`;
};
const field = (id: string) => `<input id="${id}" aria-label="${id}" />`;
const list = (...rows: string[]) =>
  `<ul id="list">${rows.map((row, index) => `<li id="row${index}">${row}</li>`).join('')}</ul>`;

const press = async (id: string) => {
  await pointer.click(find(id));
  await pause(100);
};

/** Moves connected rows in one call each. */
const MOVES: [string, (row: HTMLElement) => void][] = [
  ['append(row)', (row) => row.parentElement!.append(row)],
  [
    'insertBefore(row, null)',
    (row) => row.parentElement!.insertBefore(row, null),
  ],
  [
    'append(...rows)',
    ({ parentElement: parent }) =>
      parent!.append(...Array.from(parent!.children).reverse()),
  ],
  [
    'replaceChildren(...rows)',
    ({ parentElement: parent }) =>
      parent!.replaceChildren(...Array.from(parent!.children).reverse()),
  ],
  [
    'remove() and append()',
    (row) => {
      const { parentElement: parent } = row;
      row.remove();
      parent!.append(row);
    },
  ],
];

describe.each(MOVES)('a row moved with %s', (_name, move) => {
  it.each(['dialog', 'popover'])(
    'leaves focus in the popover opened from its %s',
    async (kind) => {
      document.body.innerHTML = list(
        overlay(kind, 'P', overlay('popover', 'Q', field('in-Q'), 'non-modal')),
        'b',
      );
      await press('P-trigger');
      await press('Q-trigger');
      find('in-Q').focus();
      await keyboard.press('a');
      move(find('row0'));
      await pause(100);
      expect([isShown('P'), isShown('Q')]).toEqual([true, true]);
      expect(active()).toBe('in-Q');
      await keyboard.press('b');
      expect(find<HTMLInputElement>('in-Q').value).toBe('ab');
      await keyboard.press('Escape');
      await expect.poll(() => find<Host>('Q-host').isOpen).toBe(false);
      expect(find<Host>('P-host').isOpen).toBe(true);
      await pause(50);
      await keyboard.press('Escape');
      await expect.poll(() => find<Host>('P-host').isOpen).toBe(false);
    },
  );

  it('leaves the keys to a Select in its dialog', async () => {
    document.body.innerHTML = list(
      overlay(
        'dialog',
        'P',
        `<uni-select id="S-host"><div data-uni="select">
          <span data-element="Label">Region</span>
          <button data-element="Trigger" id="S-trigger"><span data-element="Value"></span></button>
          <div data-element="Popover" id="S"><div data-element="List">
            <div data-element="Option" data-key="a" id="a">Frankfurt</div>
            <div data-element="Option" data-key="b" id="b">Virginia</div>
          </div></div></div></uni-select>`,
      ),
      'b',
    );
    await press('P-trigger');
    await press('S-trigger');
    expect(isShown('S')).toBe(true);
    move(find('row0'));
    await pause(100);
    expect([isShown('P'), isShown('S')]).toEqual([true, true]);
    await keyboard.press('ArrowDown');
    await pause(30);
    expect(document.activeElement?.closest('#S')).not.toBeNull();
    await keyboard.press('Escape');
    await expect.poll(() => find<Host>('S-host').isOpen).toBe(false);
    expect(find<Host>('P-host').isOpen).toBe(true);
  });

  it.each([
    ['dialog', 'dialog', ''],
    ['popover', 'popover', ''],
    ['popover', 'popover', 'non-modal'],
  ])(
    'leaves what was opened later over it (%s, then %s; %s)',
    async (below, above, attributes) => {
      document.body.innerHTML =
        list(overlay(below, 'P', field('in-P'), attributes), 'b') +
        overlay(above, 'Q', field('in-Q'));
      find<Host>('P-host').setAttribute('dismissable', 'false');
      find<Host>('P-host').open();
      await pause(80);
      find<Host>('Q-host').open();
      await pause(80);
      find('in-Q').focus();
      move(find('row0'));
      await pause(100);
      expect(find<Host>('P-host').isOpen).toBe(true);
      expect([isShown('Q'), active()]).toEqual([true, 'in-Q']);
      expect(find('Q').closest('[aria-hidden="true"]')).toBeNull();
      await keyboard.press('x');
      expect(find<HTMLInputElement>('in-Q').value).toBe('x');
      await keyboard.press('Escape');
      await expect.poll(() => find<Host>('Q-host').isOpen).toBe(false);
      await expect.poll(() => isShown('P')).toBe(true);
      expect(find('P').closest('[aria-hidden="true"]')).toBeNull();
      find<Host>('P-host').close();
      await expect.poll(() => isShown('P')).toBe(false);
      await expect
        .poll(() => document.querySelector('[aria-hidden="true"], [inert]'))
        .toBeNull();
    },
  );
});

it.each(['dialog', 'popover'])(
  'a modal %s that comes back takes focus from the page',
  async (kind) => {
    document.body.innerHTML = `<button id="tab">Tab</button>${overlay(kind, 'P', field('in-P'))}`;
    await press('P-trigger');
    find('in-P').focus();
    const host = find('P-host');
    host.remove();
    await pause(50);
    find('tab').focus();
    document.body.append(host);
    await pause(100);
    expect([isShown('P'), active()]).toEqual([true, 'in-P']);
    await keyboard.press('Escape');
    await expect.poll(() => find<Host>('P-host').isOpen).toBe(false);
  },
);

it.each(['dialog', 'popover'])(
  'a %s out of the page for exactly one microtask keeps its focus',
  async (kind) => {
    document.body.innerHTML = overlay(kind, 'P', field('in-P'));
    await press('P-trigger');
    find('in-P').focus();
    const host = find('P-host');
    host.remove();
    await Promise.resolve();
    document.body.append(host);
    await pause(80);
    expect([isShown('P'), active()]).toEqual([true, 'in-P']);
  },
);

describe('two overlays, the later one first in the markup', () => {
  async function openBoth(attributes: string) {
    document.body.innerHTML = list(
      overlay('popover', 'Q', field('in-Q'), attributes),
      overlay(
        'popover',
        'P',
        field('in-P'),
        `${attributes} dismissable="false"`,
      ),
    );
    find<Host>('P-host').open();
    await pause(80);
    find<Host>('Q-host').open();
    await pause(80);
    find('in-Q').focus();
  }

  it.each(['', 'non-modal'])(
    'keep their order as the list leaves and comes back (%s)',
    async (attributes) => {
      await openBoth(attributes);
      const rows = find('list');
      rows.remove();
      document.body.append(rows);
      await pause(100);
      expect([isShown('Q'), active()]).toEqual([true, 'in-Q']);
      const row = find('row0');
      row.remove();
      rows.append(row);
      await pause(100);
      expect([isShown('Q'), active()]).toEqual([true, 'in-Q']);
      await keyboard.press('Escape');
      await expect.poll(() => find<Host>('Q-host').isOpen).toBe(false);
      expect(find<Host>('P-host').isOpen).toBe(true);
      await expect.poll(() => isShown('P')).toBe(true);
    },
  );

  it('and one opened while the other was away stays over it', async () => {
    document.body.innerHTML = list(
      overlay('popover', 'P', field('in-P'), 'non-modal dismissable="false"'),
      overlay('popover', 'Q', field('in-Q'), 'non-modal'),
    );
    find<Host>('P-host').open();
    await pause(80);
    const row = find('row0');
    row.remove();
    find<Host>('Q-host').open();
    await pause(80);
    find('in-Q').focus();
    find('list').append(row);
    await pause(100);
    expect([isShown('Q'), active()]).toEqual([true, 'in-Q']);
    await keyboard.press('Escape');
    await expect.poll(() => find<Host>('Q-host').isOpen).toBe(false);
    await expect.poll(() => isShown('P')).toBe(true);
  });

  it('a modal one under it has no focus from a move', async () => {
    document.body.innerHTML = list(
      overlay('popover', 'P', field('in-P'), 'dismissable="false"'),
      overlay('popover', 'Q', field('in-Q'), 'non-modal'),
    );
    find<Host>('P-host').open();
    await pause(80);
    find<Host>('Q-host').open();
    await pause(80);
    find('in-Q').focus();
    const rows = find('list');
    rows.append(...Array.from(rows.children));
    await pause(100);
    expect([isShown('Q'), active()]).toEqual([true, 'in-Q']);
    await keyboard.press('Escape');
    await expect.poll(() => find<Host>('Q-host').isOpen).toBe(false);
  });
});
