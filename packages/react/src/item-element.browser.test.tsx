/**
 * A focused item whose element is replaced (a `key` that changes) and whose
 * key stays (#601): the instance hears that the old element is gone, then of
 * the new one. In between nobody is told anything, and the item keeps its
 * tab stop.
 */

import { releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useMenu } from './menu';
import { useTabs } from './tabs';
import { useTagField } from './tag-field';

const KEYS = ['a', 'b', 'c'];
const ITEMS = KEYS.map((key) => ({ key, textValue: key }));

const told: string[] = [];
const tell = (name: string) => (value: unknown) => {
  told.push(`${name} ${JSON.stringify(value)}`);
};
let renders = 0;

interface ListProps {
  /** Another one is another element for `b`. */
  readonly round: number;
}
const reactKey = (key: string, round: number) =>
  key === 'b' ? `b-${round}` : key;

function Options({ round }: ListProps) {
  renders++;
  const ui = useListbox({
    items: ITEMS,
    selectionMode: 'multiple',
    onValueChange: tell('value'),
    onFocusChange: tell('focus'),
  });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.list} aria-label="Letters">
        {KEYS.map((key) => (
          <div
            key={reactKey(key, round)}
            {...ui.getItemProps('option', key)}
            data-row={key}
          >
            {key}
          </div>
        ))}
      </div>
    </div>
  );
}

function TabRow({ round }: ListProps) {
  renders++;
  const ui = useTabs({
    items: ITEMS,
    defaultValue: 'b',
    onValueChange: tell('value'),
  });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.list} aria-label="Letters">
        {KEYS.map((key) => (
          <button
            key={reactKey(key, round)}
            {...ui.getItemProps('tab', key)}
            data-row={key}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

function Menu({ round }: ListProps) {
  renders++;
  const ui = useMenu({
    items: ITEMS,
    defaultOpen: true,
    onOpenChange: tell('open'),
  });
  return (
    <>
      <button {...ui.parts.trigger}>Letters</button>
      <div {...ui.parts.root}>
        <div {...ui.parts.list}>
          {KEYS.map((key) => (
            <div
              key={reactKey(key, round)}
              {...ui.getItemProps('item', key)}
              data-row={key}
            >
              {key}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Tags({ round }: ListProps) {
  renders++;
  const ui = useTagField({
    defaultValue: KEYS,
    onValueChange: tell('value'),
    onFocusChange: tell('focus'),
  });
  return (
    <div {...ui.parts.root}>
      <label {...ui.parts.label}>Letters</label>
      <input {...ui.parts.input} />
      <div {...ui.parts.tagList}>
        {KEYS.map((key) => (
          <div
            key={reactKey(key, round)}
            {...ui.getItemProps('tag', key)}
            data-row={key}
          >
            <div {...ui.getItemProps('tagCell', key)}>{key}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

/** Longer than a check that focus left for good takes. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe.each([
  ['', (node: ReactNode) => node],
  [' in StrictMode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
] as const)('a focused item gets another element%s', (_mode, wrap) => {
  // The browser takes focus off a removed element, and the item takes it again
  // (#692). Nobody is told that it left, until it goes to something outside.
  it.each([
    ['an option', Options, ['focus false']],
    ['a tab', TabRow, []],
    ['a menu item', Menu, null],
    ['a tag', Tags, ['focus false']],
  ] as const)('%s', async (_name, List, left) => {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    const show = async (round: number) => {
      flushSync(() => root!.render(wrap(<List round={round} />)));
      await settle();
    };
    const row = (key: string) =>
      container.querySelector<HTMLElement>(`[data-row="${key}"]`)!;
    await show(0);
    row('b').focus();
    await settle();
    told.length = 0;
    const old = row('b');
    renders = 0;
    await show(1);
    expect(row('b')).not.toBe(old);
    expect(told).toEqual([]);
    expect(renders).toBe(_mode === '' ? 1 : 2);
    expect(KEYS.map((key) => row(key).tabIndex)).toEqual([-1, 0, -1]);
    await expect.poll(() => document.activeElement === row('b')).toBe(true);
    expect(row('b').hasAttribute('data-focused')).toBe(true);
    // A menu's focus is a trap.
    if (left === null) return;
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    await settle();
    expect(told).toEqual(left);
    expect(row('b').hasAttribute('data-focused')).toBe(false);
  });
});
