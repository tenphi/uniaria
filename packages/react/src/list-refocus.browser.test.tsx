/**
 * The focused item of a list whose row a render replaces, moves, hides or
 * shows again (#692): focus stays with the item, and only the item that has it
 * says so.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

const LISTS = [
  ['tabs', tabs, 'tab', 'ArrowRight'],
  ['listbox', listbox, 'option', 'ArrowDown'],
  ['menu-list', menuList, 'item', 'ArrowDown'],
  ['tag-group', tagGroup, 'tag', 'ArrowRight'],
  ['tree', tree, 'item', 'ArrowDown'],
] as const satisfies readonly (readonly [
  string,
  AnyDefinition,
  string,
  string,
])[];

interface Shown {
  readonly keys: readonly string[];
  /** The rows whose element is made anew. */
  readonly anew?: readonly string[];
  readonly isHidden?: boolean;
  /** A field that takes focus as it comes. */
  readonly hasField?: boolean;
}

let root: Root | undefined;
let set!: (shown: Shown) => void;
/** What the app does as focus leaves the list. */
let onLeave: (() => void) | undefined;
/** Without `flushSync`: React renders in a microtask of its own. */
let setLater!: (shown: Shown) => void;
const onFocusChange = vi.fn<(isFocusWithin: boolean) => void>();
const told = () => onFocusChange.mock.calls.map(([value]) => value);

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  onLeave = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

function List({
  definition,
  part,
}: {
  readonly definition: AnyDefinition;
  readonly part: string;
}) {
  const [{ keys, anew = [], isHidden, hasField }, setShown] = useState<Shown>({
    keys: ['a', 'b', 'c'],
  });
  set = (shown) => flushSync(() => setShown(shown));
  setLater = setShown;
  const list = useBehavior(definition, {
    items: keys.map((key) => ({ key, textValue: key })),
    onFocusChange: (value: unknown) => {
      onFocusChange(value as boolean);
      if (!value) onLeave?.();
    },
  }) as unknown as BehaviorHandle<typeof tabs>;
  const { root: own, list: inner } = list.parts as unknown as Record<
    string,
    object
  >;
  const rows = isHidden
    ? null
    : keys.map((key) => (
        <div
          key={anew.includes(key) ? `${key}-anew` : key}
          {...list.getItemProps(part as 'tab', key)}
          data-t={key}
        >
          {key}
        </div>
      ));
  return (
    <>
      <div {...own} aria-label="L">
        {inner ? (
          <div {...inner} aria-label="L">
            {rows}
          </div>
        ) : (
          rows
        )}
      </div>
      <button data-t="other">Other</button>
      {hasField ? <input data-t="field" autoFocus /> : null}
    </>
  );
}

describe.each(LISTS)('%s', (_name, definition, part, next) => {
  describe.each(['the page', 'a shadow root'])('in %s', (where) => {
    const show = async () => {
      onFocusChange.mockClear();
      const host = document.body.appendChild(document.createElement('div'));
      const at =
        where === 'the page' ? host : host.attachShadow({ mode: 'open' });
      root = createRoot(at);
      flushSync(() =>
        root!.render(<List definition={definition} part={part} />),
      );
      await settle();
      const tree = (where === 'the page' ? document : at) as ShadowRoot;
      const row = (key: string) =>
        at.querySelector<HTMLElement>(`[data-t="${key}"]`)!;
      await keyboard.press('F2');
      row('b').focus();
      await settle();
      const state = () => ({
        focus: (tree.activeElement as HTMLElement | null)?.dataset.t ?? null,
        marked: [...at.querySelectorAll<HTMLElement>('[data-focused]')].map(
          (each) => each.dataset.t,
        ),
      });
      expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      return { row, state };
    };

    it('a focused row with a new element keeps focus, and the keys go on', async () => {
      const { state } = await show();
      set({ keys: ['a', 'b', 'c'], anew: ['b'] });
      await settle();
      expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      // Of the lists that tell of focus: nothing after the first.
      expect(told().slice(1)).toEqual([]);
      await keyboard.press(next);
      await settle();
      expect(state()).toEqual({ focus: 'c', marked: ['c'] });
    });

    it('a focused row that moves keeps focus', async () => {
      const { row, state } = await show();
      // Left once on purpose, and focused again.
      row('b').blur();
      row('b').focus();
      await settle();
      onFocusChange.mockClear();
      for (const keys of [
        ['b', 'c', 'a'],
        ['c', 'a', 'b'],
        ['a', 'b', 'c'],
      ]) {
        set({ keys });
        await settle();
        expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      }
      expect(told()).toEqual([]);
    });

    it.each([
      ['replaces', { keys: ['a', 'b', 'c'], anew: ['b'] }],
      ['moves', { keys: ['b', 'c', 'a'] }],
    ])(
      'focus that the app takes as it %s the row stays there',
      async (_how, shown) => {
        const { state } = await show();
        set({ ...shown, hasField: true });
        await settle();
        expect(state()).toEqual({ focus: 'field', marked: [] });
      },
    );

    it.each([
      ['moves', { keys: ['c', 'b', 'a'] }],
      ['replaces', { keys: ['a', 'b', 'c'], anew: ['b'] }],
    ])(
      'a row that the app blurs as it %s it stays without focus',
      async (how, shown) => {
        // Tabs has a rule of its own: the tab shown takes focus then.
        if (definition === tabs && how === 'replaces') return;
        const { row, state } = await show();
        // In an event, as an app does: React renders as it ends.
        const other = row('other');
        for (const order of ['blur first', 'blur last', 'at once']) {
          row('b').focus();
          await settle();
          other.addEventListener(
            'click',
            () => {
              if (order === 'blur last') setLater(shown);
              row('b').blur();
              if (order === 'blur first') setLater(shown);
              if (order === 'at once') set(shown);
            },
            { once: true },
          );
          other.click();
          await settle();
          expect({ order, ...state() }).toEqual({
            order,
            focus: null,
            marked: [],
          });
          set({ keys: ['a', 'b', 'c'] });
          await settle();
        }
      },
    );

    it.each(['Tab', 'a click'])(
      '%s leaves a list whose app sorts it as focus goes',
      async (how) => {
        for (const shown of [
          { keys: ['c', 'b', 'a'] },
          { keys: ['a', 'b', 'c'], anew: ['b'] },
        ]) {
          const { row, state } = await show();
          onLeave = () => set(shown);
          // One that has no `onFocusChange` hears of it natively.
          row('b').addEventListener('blur', onLeave, { once: true });
          if (how === 'Tab') await keyboard.press('Tab');
          else await pointer.click(row('other'));
          await settle();
          expect(state()).toEqual({ focus: 'other', marked: [] });
          onLeave = undefined;
          root!.unmount();
          document.body.replaceChildren();
        }
      },
    );

    it('a clicked row that moves shows no ring', async () => {
      const { row, state } = await show();
      await pointer.click(row('a'));
      await settle();
      set({ keys: ['b', 'c', 'a'] });
      set({ keys: ['a', 'b', 'c'], anew: ['a'] });
      await settle();
      expect(state()).toEqual({ focus: 'a', marked: ['a'] });
      expect(row('a').matches(':focus-visible')).toBe(false);
    });

    it.each(['elsewhere', 'nowhere'])(
      'a row that was gone comes back without focus, which is %s',
      async (at) => {
        const { row, state } = await show();
        set({ keys: ['a', 'b', 'c'], isHidden: true });
        await settle();
        if (at === 'elsewhere') row('other').focus();
        await settle();
        set({ keys: ['a', 'b', 'c'] });
        await settle();
        expect(state()).toEqual({
          focus: at === 'elsewhere' ? 'other' : null,
          marked: [],
        });
      },
    );
  });
});
