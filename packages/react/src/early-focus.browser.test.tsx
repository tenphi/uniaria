/**
 * An item that has focus before its list starts (#635): React's `autoFocus`
 * gives it focus before UniAria knows the element. It is the focused item, as
 * after `focus()`, and nothing more is reported.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

const ITEMS = ['a', 'b', 'c'].map((key) => ({ key, textValue: key }));
const page = document.createElement('main');
let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  page.remove();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

interface ListProps {
  readonly definition: AnyDefinition;
  readonly part: string;
  readonly props?: object;
  readonly items?: typeof ITEMS;
  /** The item with `autoFocus`, if any. */
  readonly early?: string | undefined;
  /** Whether a control inside it has it instead. */
  readonly isInside?: boolean;
}

function List({
  definition,
  part,
  props,
  items = ITEMS,
  early,
  isInside = false,
}: ListProps) {
  const list = useBehavior(definition, {
    items,
    ...props,
  }) as unknown as BehaviorHandle<typeof tabs>;
  const { root: own, list: inner } = list.parts as unknown as Record<
    string,
    object
  >;
  const rows = items.map(({ key }) => (
    <button
      type="button"
      key={key}
      autoFocus={key === early && !isInside}
      {...list.getItemProps(part as 'tab', key)}
      data-t={key}
    >
      {key}
      {isInside && <input autoFocus={key === early} aria-label="In it" />}
    </button>
  ));
  return (
    <div {...own} aria-label="Letters">
      {inner ? (
        <div {...inner} aria-label="Letters">
          {rows}
        </div>
      ) : (
        rows
      )}
    </div>
  );
}

const item = (key: string) =>
  page.querySelector<HTMLElement>(`[data-t="${key}"]`)!;
const marks = () =>
  Object.fromEntries(
    ITEMS.map(({ key }) => [
      key,
      ['data-focused', 'data-focus-visible']
        .filter((name) => item(key).hasAttribute(name))
        .join(' '),
    ]),
  );
const stops = () =>
  ITEMS.filter(({ key }) => item(key).tabIndex === 0).map(({ key }) => key);

const LISTS = [
  ['tabs', { definition: tabs, part: 'tab' }],
  ['listbox', { definition: listbox, part: 'option' }],
  ['menu-list', { definition: menuList, part: 'item' }],
  ['tag-group', { definition: tagGroup, part: 'tag' }],
  ['tree', { definition: tree, part: 'item' }],
] as const satisfies readonly (readonly [string, ListProps])[];

async function show(app: ReactElement, isStrict = false) {
  document.body.append(page);
  root = createRoot(page);
  flushSync(() =>
    root!.render(isStrict ? <StrictMode>{app}</StrictMode> : app),
  );
  await settle();
}

describe.each(LISTS)('%s', (_name, list) => {
  it.each([false, true])(
    'an item with autoFocus is the focused one (StrictMode: %s)',
    async (isStrict) => {
      const onFocusChange = vi.fn();
      await show(<List {...list} props={{ onFocusChange }} />, isStrict);
      item('b').focus();
      await settle();
      const expected = [marks(), stops()];
      expect(marks().b).toBe('data-focused data-focus-visible');
      root!.unmount();
      await settle();

      await show(<List {...list} early="b" />, isStrict);
      expect(document.activeElement).toBe(item('b'));
      expect([marks(), stops()]).toEqual(expected);
      // The keys go on from it, and leaving takes the mark away.
      await keyboard.press('ArrowDown');
      (document.activeElement as HTMLElement).blur();
      await settle();
      expect(marks()).toEqual({ a: '', b: '', c: '' });
    },
  );

  it('an item with autoFocus that joins a running list is the focused one', async () => {
    await show(<List {...list} items={ITEMS.slice(0, 1)} early="b" />);
    flushSync(() => root!.render(<List {...list} early="b" />));
    await settle();
    expect(document.activeElement).toBe(item('b'));
    expect(marks().b).toBe('data-focused data-focus-visible');
    expect(stops()).toEqual(['b']);
  });

  it('focus elsewhere marks none', async () => {
    const other = document.body.appendChild(document.createElement('input'));
    other.focus();
    await show(<List {...list} />);
    expect(marks()).toEqual({ a: '', b: '', c: '' });
    other.remove();
  });
});
