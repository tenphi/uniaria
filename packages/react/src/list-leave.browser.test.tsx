/**
 * An app removes the focused row of a list just as a person leaves it (#726):
 * focus goes where they sent it. Where the row goes with focus still in it,
 * focus moves on to the next one, as before.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

/** With the row that focus goes to: Tabs' is the one shown. */
const LISTS = [
  ['tabs', tabs, 'tab', 'a'],
  ['listbox', listbox, 'option', 'c'],
  ['menu-list', menuList, 'item', 'c'],
  ['tag-group', tagGroup, 'tag', 'c'],
  ['tree', tree, 'item', 'c'],
] as const satisfies readonly (readonly [
  string,
  AnyDefinition,
  string,
  string,
])[];

let root: Root | undefined;
let drop!: () => void;
let onLeave: (() => void) | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  onLeave = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

function List({
  definition,
  part,
}: {
  readonly definition: AnyDefinition;
  readonly part: string;
}) {
  const [keys, setKeys] = useState(['a', 'b', 'c']);
  drop = () => flushSync(() => setKeys(['a', 'c']));
  const list = useBehavior(definition, {
    items: keys.map((key) => ({ key, textValue: key })),
    onFocusChange: (isWithin: unknown) => {
      if (!isWithin) onLeave?.();
    },
  }) as unknown as BehaviorHandle<typeof tabs>;
  const { root: own, list: inner } = list.parts as unknown as Record<
    string,
    object
  >;
  const rows = keys.map((key) => (
    <div key={key} {...list.getItemProps(part as 'tab', key)} data-t={key}>
      {key}
      <input data-t={`${key}-field`} tabIndex={-1} />
    </div>
  ));
  return (
    <>
      <button data-t="before">Before</button>
      <div {...own} aria-label="L">
        {inner ? (
          <div {...inner} aria-label="L">
            {rows}
          </div>
        ) : (
          rows
        )}
      </div>
      <button data-t="after">After</button>
    </>
  );
}

function Modal({ children }: { readonly children: ReactNode }) {
  const dialog = useDialog({ defaultOpen: true });
  return (
    <div {...dialog.parts.root} aria-label="Modal">
      <button data-t="first">First</button>
      {children}
    </div>
  );
}

const PLACES = ['the page', 'a shadow root', 'a dialog'] as const;
const LEAVES = [
  ['Tab', 'after'],
  ['Shift+Tab', 'before'],
  ['a click', 'after'],
] as const;

describe.each(LISTS)('%s', (_name, definition, part, following) => {
  describe.each(PLACES)('in %s', (where) => {
    const show = async (from = 'b') => {
      const host = document.body.appendChild(document.createElement('main'));
      const at = (
        where === 'a shadow root' ? host.attachShadow({ mode: 'open' }) : host
      ) as HTMLElement;
      root = createRoot(at);
      const list = <List definition={definition} part={part} />;
      flushSync(() =>
        root!.render(where === 'a dialog' ? <Modal>{list}</Modal> : list),
      );
      await settle();
      const find = (id: string) =>
        at.querySelector<HTMLElement>(`[data-t="${id}"]`)!;
      find(from).focus();
      await settle();
      const focused = () =>
        (
          (at.getRootNode() as Document | ShadowRoot)
            .activeElement as HTMLElement | null
        )?.dataset.t;
      expect(focused()).toBe(from);
      return { find, focused };
    };

    it.each(
      ['blur', 'focusout', 'onFocusChange'].flatMap((event) =>
        LEAVES.map(([how, to]) => [event, how, to] as const),
      ),
    )('removed on %s: %s goes on', async (event, how, to) => {
      const { find, focused } = await show();
      if (event === 'onFocusChange') onLeave = () => drop();
      else find('b').addEventListener(event, () => drop(), { once: true });
      if (how === 'a click') await pointer.click(find(to));
      else {
        if (how === 'Shift+Tab') await keyboard.down('Shift');
        await keyboard.press('Tab');
        if (how === 'Shift+Tab') await keyboard.up('Shift');
      }
      await settle();
      expect(focused()).toBe(to);
    });

    it('removed on a change of its field: a click goes on', async () => {
      const { find, focused } = await show('b-field');
      await keyboard.type('x');
      find('b-field').addEventListener('change', () => drop(), { once: true });
      await pointer.click(find('after'));
      await settle();
      expect(focused()).toBe('after');
    });

    it.each(['a key', 'a timer', 'a click elsewhere'])(
      'removed by %s, with focus in it: focus moves on',
      async (how) => {
        const { find, focused } = await show();
        if (how === 'a key') {
          find('b').addEventListener('keydown', () => drop(), { once: true });
          await keyboard.press('F2');
        } else if (how === 'a timer') drop();
        else {
          // One that takes no focus, as a toolbar's button.
          const other = find('after');
          other.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            drop();
          });
          other.addEventListener('mousedown', (event) =>
            event.preventDefault(),
          );
          await pointer.click(other);
        }
        await settle();
        expect(focused()).toBe(following);
      },
    );
  });
});

describe.each([
  ['tag-group', tagGroup, 'tag'],
  ['tree', tree, 'item'],
] as const)('%s', (_name, definition, part) => {
  // Focus hasn't left the row, so it moves on as the row goes.
  it.each([
    ['Tab', 'its button'],
    ['Shift+Tab', 'the row'],
  ])('a row removed as %s goes from its field to %s', async (how) => {
    let remove!: () => void;
    let next: string | undefined;
    function Rows() {
      const [keys, setKeys] = useState(['a', 'b', 'c']);
      remove = () => flushSync(() => setKeys(['a', 'c']));
      const list = useBehavior(definition as AnyDefinition, {
        items: keys.map((key) => ({ key, textValue: key })),
      }) as unknown as BehaviorHandle<typeof tabs>;
      const { root: own, list: inner } = list.parts as unknown as Record<
        string,
        object
      >;
      const rows = keys.map((key) => (
        <div key={key} {...list.getItemProps(part as 'tab', key)} data-t={key}>
          {key === 'b' ? (
            <>
              <input data-t="field" />
              <button data-t="button">Go</button>
            </>
          ) : (
            key
          )}
        </div>
      ));
      return (
        <div {...own} aria-label="L">
          {inner ? (
            <div {...inner} aria-label="L">
              {rows}
            </div>
          ) : (
            rows
          )}
        </div>
      );
    }
    root = createRoot(
      document.body.appendChild(document.createElement('main')),
    );
    flushSync(() => root!.render(<Rows />));
    await settle();
    const field = document.querySelector<HTMLElement>('[data-t="field"]')!;
    field.focus();
    await settle();
    field.addEventListener(
      'blur',
      (event) => {
        next = (event.relatedTarget as HTMLElement | null)?.dataset.t;
        remove();
      },
      { once: true },
    );
    if (how === 'Shift+Tab') await keyboard.down('Shift');
    await keyboard.press('Tab');
    if (how === 'Shift+Tab') await keyboard.up('Shift');
    await settle();
    expect(next).toBe(how === 'Tab' ? 'button' : 'b');
    expect((document.activeElement as HTMLElement).dataset.t).toBe('c');
  });
});
