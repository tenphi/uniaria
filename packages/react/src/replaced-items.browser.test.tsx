/**
 * An item that keeps its key and gets another element while a person is in
 * the middle of something (#607): a React `key` that changes, a child that
 * swaps its own root, index keys in another order.
 */

import { defineBehavior } from '@uniaria/core';
import { createItemPress, createReorder } from '@uniaria/core/dom';
import {
  isTouchSupported,
  keyboard,
  pointer,
  releaseInput,
  touch,
} from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useListbox } from './listbox';
import { useMenu } from './menu';
import { mergeProps } from './merge-props';
import { useTabs } from './tabs';
import { useBehavior } from './use-behavior';

let root: Root;
let container: HTMLElement;
const told: string[] = [];

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  told.length = 0;
});

afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const show = async (node: ReactNode) => {
  flushSync(() => root.render(node));
  await pause(50);
};
const find = (id: string) => container.querySelector<HTMLElement>(`#${id}`)!;
const focusedText = () => document.activeElement?.textContent;

const FILE = ['new', 'share'].map((key) => ({ key, textValue: key }));
const SHARE = ['email', 'copy'].map((key) => ({ key, textValue: key }));

/** `share` opens a submenu, inside its item or beside the menu. */
function Menus({
  round,
  isInside = false,
  isDisabled = false,
}: {
  readonly round: number;
  readonly isInside?: boolean;
  readonly isDisabled?: boolean;
}) {
  const file = useMenu({
    items: FILE.map((item) =>
      item.key === 'share' ? { ...item, isDisabled } : item,
    ),
    onOpenChange: (isOpen, { reason }) => told.push(`${isOpen} ${reason}`),
  });
  const share = useMenu({
    items: SHARE,
    menu: file,
    triggerKey: 'share',
    onOpenChange: (isOpen, { reason }) =>
      told.push(`share ${isOpen} ${reason}`),
  });
  const submenu = (
    <div {...share.parts.root}>
      <div {...share.parts.list}>
        {SHARE.map(({ key }) => (
          <div key={key} {...share.getItemProps('item', key)}>
            {key}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <>
      <button {...file.parts.trigger} id="file">
        File
      </button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          <div {...file.getItemProps('item', 'new')}>new</div>
          <div key={round} {...file.getItemProps('item', 'share')}>
            <span id="share">share</span>
            {isInside && submenu}
          </div>
        </div>
      </div>
      {!isInside && submenu}
    </>
  );
}

describe('a menu whose item gets another element as the mouse rests on it', () => {
  const row = (text: string) =>
    [...container.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (each) => each.textContent === text,
    )!;
  /**
   * Holds the menu's delay until `endDelay()`: a busy machine can take longer
   * than its 200 ms for what a test does meanwhile.
   */
  const delays = new Map<number, () => void>();
  const endDelay = () => {
    const [...held] = delays.values();
    delays.clear();
    for (const run of held) run();
  };
  beforeEach(() => {
    delays.clear();
    let count = 0;
    const { setTimeout: start, clearTimeout: stop } = globalThis;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      run: () => void,
      ms?: number,
    ) => {
      if (ms !== 200) return start(run, ms);
      delays.set(--count, run);
      return count;
    }) as never);
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation(((id?: number) => {
      if (id === undefined || !delays.delete(id)) stop(id);
    }) as never);
  });
  afterEach(() => void vi.restoreAllMocks());

  const hover = async (next: ReactNode = <Menus round={1} />) => {
    await show(<Menus round={0} />);
    find('file').focus();
    await keyboard.press('Enter');
    await pointer.move(row('new'));
    await pointer.move(row('share'));
    await expect.poll(() => delays.size).toBe(1);
    const old = find('share');
    flushSync(() => root.render(next));
    return find('share') !== old;
  };

  it('opens its submenu all the same', async () => {
    expect(await hover()).toBe(true);
    await pause(50);
    endDelay();
    await expect.poll(() => told).toContain('share true hover');
  });

  it('opens none once the mouse has left', async () => {
    expect(await hover()).toBe(true);
    // Onto no other item, which would end the delay by itself.
    const away = document.createElement('p');
    away.style.cssText = 'position: fixed; inset: auto 0 0 auto; margin: 0';
    away.textContent = 'Away';
    document.body.append(away);
    await pointer.move(away);
    await pause(50);
    expect(delays.size).toBe(1);
    endDelay();
    await pause(50);
    expect(told.join()).not.toContain('share true');
  });

  it.each([
    ['the same', 0],
    ['another', 1],
  ])('opens none once it is disabled, on %s element', async (_, round) => {
    await hover(<Menus round={round} isDisabled />);
    await pause(50);
    endDelay();
    await pause(50);
    expect(told.join()).not.toContain('share true');
  });
});

describe('a menu whose item with an open submenu gets another element', () => {
  it('keeps the submenu open, beside the new one, and focus in it', async () => {
    await show(<Menus round={0} />);
    find('file').focus();
    await keyboard.press('Enter');
    await keyboard.press('ArrowDown');
    await keyboard.press('ArrowRight');
    await expect.poll(focusedText).toBe('email');
    await pause(100);
    told.length = 0;
    await show(<Menus round={1} />);
    await pause(200);
    expect(told).toEqual([]);
    expect(focusedText()).toBe('email');
    await keyboard.press('ArrowDown');
    expect(focusedText()).toBe('copy');
    await keyboard.press('ArrowLeft');
    await expect.poll(focusedText).toBe('share');
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('share false');
  });

  it('keeps one rendered inside the item open too, with focus in it', async () => {
    await show(<Menus round={0} isInside />);
    find('file').focus();
    await keyboard.press('Enter');
    await keyboard.press('ArrowDown');
    await keyboard.press('ArrowRight');
    await expect.poll(focusedText).toBe('email');
    await pause(100);
    told.length = 0;
    await show(<Menus round={1} isInside />);
    await pause(200);
    expect(told).toEqual([]);
    expect(focusedText()).toBe('email');
  });
});

const KEYS = ['a', 'b', 'c'];
const itemsOf = (keys: readonly string[]) =>
  keys.map((key) => ({ key, textValue: key }));

function Letters({ keys }: { readonly keys: readonly string[] }) {
  const ui = useMenu({ items: itemsOf(keys), defaultOpen: true });
  return (
    <>
      <button {...ui.parts.trigger}>Letters</button>
      <div {...ui.parts.root}>
        <div {...ui.parts.list}>
          {keys.map((key, index) => (
            <div key={index} {...ui.getItemProps('item', key)}>
              {key}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Options({ keys }: { readonly keys: readonly string[] }) {
  const ui = useListbox({ items: itemsOf(keys) });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.list} aria-label="Letters">
        {keys.map((key, index) => (
          <div key={index} {...ui.getItemProps('option', key)}>
            {key}
          </div>
        ))}
      </div>
    </div>
  );
}

function TabRow({ keys }: { readonly keys: readonly string[] }) {
  const ui = useTabs({ items: itemsOf(keys), defaultValue: 'a' });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.list} aria-label="Letters">
        {keys.map((key, index) => (
          <button key={index} {...ui.getItemProps('tab', key)}>
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

it.each([
  ['a menu', Letters],
  ['a listbox', Options],
  ['a tab list', TabRow],
] as const)(
  'the item that has focus in %s is the focused one, when index keys change their order',
  async (_name, List) => {
    await show(<List keys={KEYS} />);
    const rows = () =>
      [
        ...container.querySelectorAll<HTMLElement>(
          '[role="menuitem"], [role="option"], [role="tab"]',
        ),
      ].map((row) => ({
        text: row.textContent,
        stop: row.tabIndex,
        isFocused: row.hasAttribute('data-focused'),
        hasFocus: row === document.activeElement,
      }));
    container
      .querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="option"], [role="tab"]',
      )[0]!
      .focus();
    await pause(50);
    await show(<List keys={['c', 'b', 'a']} />);
    // The browser's focus stays on its element, which is another item's now.
    const there = rows().filter((row) => row.hasFocus);
    expect(there).toEqual([
      { text: 'c', stop: 0, isFocused: true, hasFocus: true },
    ]);
    expect(rows().filter((row) => row.isFocused || row.stop === 0)).toEqual(
      there,
    );
  },
);

it.each([
  ['a menu', Letters],
  ['a listbox', Options],
  ['a tab list', TabRow],
] as const)(
  'focus in %s stays on the element of a removed item, now the next one’s',
  async (_name, List) => {
    await show(<List keys={KEYS} />);
    const rows = () => [
      ...container.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="option"], [role="tab"]',
      ),
    ];
    rows()[1]!.focus();
    await pause(50);
    await show(<List keys={['a', 'c']} />);
    const focused = rows().filter((row) => row.hasAttribute('data-focused'));
    expect(focused).toEqual([document.activeElement]);
  },
);

const reorderable = defineBehavior({
  name: 'reorder-list',
  parts: ['root'],
  itemParts: ['row', 'grip'],
  props: {},
  setup: (ctx) =>
    createReorder(ctx, {
      item: 'row',
      handle: 'grip',
      keys: () => KEYS,
      onReorder: () => undefined,
      message: ({ type }) => {
        told.push(type);
        return '';
      },
    }),
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: ({ api }, part, key) =>
    part === 'row' ? api.itemProps(key) : api.handleProps(key),
});

function Rows({
  round,
  keys = KEYS,
}: {
  readonly round: number;
  readonly keys?: readonly string[];
}) {
  const ui = useBehavior(reorderable, {});
  return (
    <div {...ui.parts.root}>
      {keys.map((key) => (
        <div
          key={key === 'a' ? `a-${round}` : key}
          {...ui.getItemProps('row', key)}
          id={key}
          style={{ height: 40 }}
        >
          <button {...ui.getItemProps('grip', key)} id={`grip-${key}`}>
            {key}
          </button>
        </div>
      ))}
    </div>
  );
}

describe('a dragged row that gets another element', () => {
  it('by mouse: the drag goes on and drops', async () => {
    await show(<Rows round={0} />);
    await pointer.down(find('grip-a'));
    await pointer.move(find('b'));
    expect(told[0]).toBe('grab');
    await show(<Rows round={1} />);
    await pointer.move(find('c'));
    await pointer.up();
    await expect.poll(() => told.at(-1)).toBe('drop');
    expect(find('a').hasAttribute('data-dragging')).toBe(false);
  });

  it('by touch: the drag goes on and drops', async ({ skip }) => {
    if (!(await isTouchSupported())) skip();
    await show(<Rows round={0} />);
    await touch.down(find('grip-a'));
    await touch.move(find('b'));
    expect(told[0]).toBe('grab');
    await show(<Rows round={1} />);
    await touch.move(find('c'));
    await touch.up();
    await expect.poll(() => told.at(-1)).toBe('drop');
    expect(find('a').hasAttribute('data-dragging')).toBe(false);
  });

  it('by touch: the drag ends as the finger lifts, though the row is gone', async ({
    skip,
  }) => {
    if (!(await isTouchSupported())) skip();
    await show(<Rows round={0} />);
    await touch.down(find('grip-a'));
    await touch.move(find('b'));
    expect(told[0]).toBe('grab');
    // Still in the order, but not rendered.
    await show(<Rows round={0} keys={['b', 'c']} />);
    await touch.up();
    await expect.poll(() => told.at(-1)).toMatch(/drop|cancel/);
  });
});

it('a tab whose element comes later keeps the consumer’s own type', async () => {
  function Late({ hasTab }: { readonly hasTab: boolean }) {
    const ui = useTabs({ items: itemsOf(KEYS), defaultValue: 'a' });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.list} aria-label="Letters">
          {KEYS.filter((key) => hasTab || key !== 'c').map((key) => (
            <button key={key} {...ui.getItemProps('tab', key)} type="submit">
              {key}
            </button>
          ))}
        </div>
      </div>
    );
  }
  await show(<Late hasTab={false} />);
  await show(<Late hasTab />);
  expect(
    [...container.querySelectorAll('button')].map((tab) => tab.type),
  ).toEqual(['submit', 'submit', 'submit']);
});

it('a row that is its own handle keeps the touch-action a drag needs', async () => {
  function Own({ keys }: { readonly keys: readonly string[] }) {
    const ui = useBehavior(reorderable, {});
    return (
      <div {...ui.parts.root}>
        {keys.map((key, index) => (
          <button
            key={index}
            {...mergeProps(
              ui.getItemProps('row', key),
              ui.getItemProps('grip', key),
            )}
          >
            {key}
          </button>
        ))}
      </div>
    );
  }
  const actions = () =>
    [...container.querySelectorAll('button')].map(
      (row) => row.style.touchAction,
    );
  await show(<Own keys={['a', 'b']} />);
  expect(actions()).toEqual(['none', 'none']);
  await show(<Own keys={['b', 'a', 'c']} />);
  expect(actions()).toEqual(['none', 'none', 'none']);
});

const holdable = defineBehavior({
  name: 'hold-list',
  parts: ['root'],
  itemParts: ['row'],
  props: {},
  setup: (ctx) =>
    createItemPress(ctx, {
      part: 'row',
      isDisabled: () => false,
      onLongPress: (key: string) => void told.push(`long ${key}`),
      onPress: (key: string) => void told.push(`press ${key}`),
      longPressDelay: 200,
    }),
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: ({ api }, _part, key) => api.itemProps(key),
});

it('an item that goes away while it is held has no long press', async () => {
  function Held({ keys }: { readonly keys: readonly string[] }) {
    const ui = useBehavior(holdable, {});
    return (
      <div {...ui.parts.root}>
        {keys.map((key) => (
          <button key={key} {...ui.getItemProps('row', key)} id={key}>
            {key}
          </button>
        ))}
      </div>
    );
  }
  await show(<Held keys={['a', 'b']} />);
  await pointer.down(find('a'));
  await show(<Held keys={['b']} />);
  await pause(300);
  await pointer.up();
  expect(told).toEqual([]);
  // The next press is one of its own.
  await pointer.click(find('b'));
  expect(told).toEqual(['press b']);
});

/** The same orders on each run. */
function randomOrders(seed: number, count: number): string[][] {
  let state = seed;
  const next = (below: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
  return Array.from({ length: count }, () => {
    const keys = ['a', 'b', 'c', 'd', 'e', 'f'];
    const order: string[] = [];
    for (let left = 1 + next(6); left > 0; left--) {
      order.push(keys.splice(next(keys.length), 1)[0]!);
    }
    return order;
  });
}

it.each([
  ['a menu', Letters],
  ['a listbox', Options],
  ['a tab list', TabRow],
] as const)(
  '%s under index keys keeps focus on its element, and one tab stop',
  async (_name, List) => {
    const rows = () => [
      ...container.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="option"], [role="tab"]',
      ),
    ];
    const wrong: string[] = [];
    let before: readonly string[] = KEYS;
    await show(<List keys={KEYS} />);
    for (const order of randomOrders(7, 60)) {
      const at = rows()[before.length >> 1]!;
      at.focus();
      await pause(5);
      flushSync(() => root.render(<List keys={order} />));
      await pause(10);
      const name = `${before.join('')} → ${order.join('')}`;
      const active = document.activeElement as HTMLElement;
      // An item that left hands focus to its neighbour, by the data.
      const hasLeft = !order.includes(before[before.length >> 1]!);
      if (
        hasLeft ? !rows().includes(active) : at.isConnected && active !== at
      ) {
        wrong.push(`${name}: focus on ${active.textContent!.slice(0, 9)}`);
      }
      if (rows().filter((row) => row.tabIndex === 0).length !== 1) {
        wrong.push(`${name}: tab stops`);
      }
      const marked = rows().filter((row) => row.hasAttribute('data-focused'));
      if (marked.some((row) => row !== active)) wrong.push(`${name}: ring`);
      before = order;
    }
    expect(wrong).toEqual([]);
  },
);
