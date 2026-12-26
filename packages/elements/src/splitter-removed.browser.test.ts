/**
 * Panels, handles and splitters that go away while a person drags a handle
 * or holds a key on it (#630).
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import './splitter';
import type { UniSplitterElement } from './splitter';

const errors: string[] = [];
const onError = (event: ErrorEvent) => {
  errors.push(event.message);
  event.preventDefault();
};
beforeEach(() => {
  errors.length = 0;
  window.addEventListener('error', onError);
});
afterEach(async () => {
  await releaseInput();
  window.removeEventListener('error', onError);
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const KEYS = ['a', 'b', 'c'];
const find = (element: string, key: string) =>
  document.querySelector<HTMLElement>(
    `[data-element="${element}"][data-key="${key}"]`,
  )!;

async function show(attributes = '') {
  document.body.innerHTML = `<style>[data-element="Handle"]:not([role]) { display: none }</style><uni-splitter ${attributes}>
    <div data-uni="splitter" style="width: 600px; height: 50px">
      ${KEYS.map(
        (key) => `<div data-element="Panel" data-key="${key}"></div>
          ${key === 'c' ? '' : `<div data-element="Handle" data-key="${key}" aria-label="${key}" style="flex: none; width: 4px"></div>`}`,
      ).join('')}
    </div>
  </uni-splitter>`;
  const host = document.querySelector<UniSplitterElement>('uni-splitter')!;
  await settle();
  const commits: Record<string, number>[] = [];
  host.addEventListener('layoutcommit', (event) => {
    commits.push((event as CustomEvent).detail as Record<string, number>);
  });
  return { host, commits };
}

/** Moves the pointer to a point of the page. */
async function moveTo(x: number, y: number) {
  const spot = document.createElement('i');
  spot.style.cssText = `position: fixed; left: ${x - 1}px; top: ${y - 1}px;
    width: 2px; height: 2px; pointer-events: none`;
  document.body.append(spot);
  await pointer.move(spot);
  spot.remove();
}

/** Presses handle `key` and moves it a little, with the button still down. */
async function dragFrom(key: string) {
  const box = find('Handle', key).getBoundingClientRect();
  await pointer.down(find('Handle', key));
  await moveTo(box.left + 12, 25);
  expect(find('Handle', key).hasAttribute('data-dragging')).toBe(true);
  return box;
}

const pageCursor = () => getComputedStyle(document.body).cursor;

/** No drag, no error and no cursor stay, whatever the pointer does next. */
async function expectOver(x: number) {
  for (const by of [30, 60]) await moveTo(x + by, 25);
  await moveTo(300, 300);
  await pointer.up();
  await settle();
  expect(errors).toEqual([]);
  expect(document.querySelector('[data-dragging]')).toBeNull();
  expect(pageCursor()).toBe('auto');
}

function expectFilled(host: UniSplitterElement, keys: readonly string[]) {
  const { layout, isDragging } = host.instance.getState();
  expect(isDragging).toBe(false);
  expect(Object.keys(layout)).toEqual(keys);
  expect(
    Object.values(layout).reduce((total, size) => total + size, 0),
  ).toBeCloseTo(100);
  const widths = keys.map(
    (key) => find('Panel', key).getBoundingClientRect().width,
  );
  // Within .05 px: WebKit lays each panel out in 64ths of a pixel.
  expect(widths.reduce((total, width) => total + width, 0)).toBeCloseTo(
    600 - 4 * document.querySelectorAll('[data-element="Handle"][role]').length,
    1,
  );
}

describe('a panel removed while a handle is dragged', () => {
  it.each([
    [['a'], 'a'],
    [['b'], 'b'],
    [['a'], 'b'],
    [['b'], 'a'],
    [['b', 'c'], 'a'],
    [['c'], 'b'],
    [['c'], 'a'],
  ])('%o, dragging %s', async (gone, dragged) => {
    for (const isInMarkup of [false, true]) {
      errors.length = 0;
      const { host, commits } = await show();
      const box = await dragFrom(dragged);
      const left = KEYS.filter((key) => !gone.includes(key));
      if (isInMarkup) {
        for (const key of gone) {
          find('Panel', key).remove();
          find('Handle', key)?.remove();
        }
      } else {
        host.panels = left.map((key) => ({ key }));
        for (const key of gone) find('Panel', key).hidden = true;
      }
      await settle();
      expect(host.instance.getState().isDragging).toBe(false);
      const { layout } = host.instance.getState();
      await expectOver(box.left);
      expect(host.instance.getState().layout).toEqual(layout);
      expectFilled(host, left);
      expect(commits).toHaveLength(1);
    }
  });

  it('commits nothing for a press that moved nothing', async () => {
    const { host, commits } = await show();
    const { left } = find('Handle', 'a').getBoundingClientRect();
    await pointer.down(find('Handle', 'a'));
    host.panels = [{ key: 'b' }, { key: 'c' }];
    find('Panel', 'a').hidden = true;
    await settle();
    await expectOver(left);
    expectFilled(host, ['b', 'c']);
    expect(commits).toEqual([]);
  });

  it('a panel added ends it too', async () => {
    const { host, commits } = await show();
    host.panels = [{ key: 'a' }, { key: 'b' }];
    find('Panel', 'c').hidden = true;
    await settle();
    const box = await dragFrom('a');
    find('Panel', 'c').hidden = false;
    host.panels = KEYS.map((key) => ({ key }));
    await settle();
    await expectOver(box.left);
    expectFilled(host, KEYS);
    expect(commits).toHaveLength(1);
  });

  it('goes on while the panels are given again, the same ones', async () => {
    const { host, commits } = await show();
    await dragFrom('a');
    host.panels = KEYS.map((key) => ({ key }));
    await settle();
    expect(find('Handle', 'a').hasAttribute('data-dragging')).toBe(true);
    await pointer.up();
    expect(commits).toHaveLength(1);
    expectFilled(host, KEYS);
  });
});

it('a handle removed while it is dragged ends the drag', async () => {
  const { host, commits } = await show();
  const box = await dragFrom('a');
  find('Handle', 'a').remove();
  await settle();
  const { layout } = host.instance.getState();
  await expectOver(box.left);
  expect(host.instance.getState().layout).toEqual(layout);
  expectFilled(host, KEYS);
  expect(commits).toEqual([layout]);
});

it('the splitter removed while a handle is dragged', async () => {
  const { host, commits } = await show();
  const box = await dragFrom('b');
  host.remove();
  await settle();
  await expectOver(box.left);
  expect(commits).toHaveLength(1);
});

it('a panel removed while a key is held on its handle', async () => {
  for (const gone of KEYS) {
    const { host, commits } = await show();
    const handle = find('Handle', gone === 'a' ? 'b' : 'a');
    handle.focus();
    const press = (type: string, repeat = false) =>
      handle.dispatchEvent(
        new KeyboardEvent(type, { key: 'ArrowRight', repeat, bubbles: true }),
      );
    press('keydown');
    press('keydown', true);
    const left = KEYS.filter((key) => key !== gone);
    host.panels = left.map((key) => ({ key }));
    find('Panel', gone).hidden = true;
    await settle();
    expectFilled(host, left);
    press('keyup');
    await settle();
    expect(errors).toEqual([]);
    expect(commits, gone).toHaveLength(1);
    expect(Object.keys(commits[0]!)).toEqual(left);
  }
});
