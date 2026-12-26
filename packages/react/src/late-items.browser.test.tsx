/**
 * An item with focus whose element comes later than its list (#676): a row
 * that hydrates after it, or a new element under the same key.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { releaseInput } from '@uniaria/testing/browser';
import { Suspense } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

type Handle = BehaviorHandle<typeof tabs>;
const itemsOf = (keys: readonly string[]) =>
  keys.map((key) => ({ key, textValue: key }));
const page = document.createElement('main');
let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  page.remove();
  page.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const row = (key: string) =>
  page.querySelector<HTMLElement>(`[data-t="${key}"]`)!;

interface ListProps {
  readonly definition: AnyDefinition;
  readonly part: string;
  readonly keys: readonly string[];
  readonly props?: object;
  readonly children: (list: Handle) => ReactNode;
}
function List({ definition, keys, props, children }: ListProps) {
  const list = useBehavior(definition, {
    items: itemsOf(keys),
    ...props,
  }) as unknown as Handle;
  const parts = list.parts as unknown as Record<string, object | undefined>;
  return (
    <div {...parts.root} aria-label="Letters">
      {parts.list ? (
        <div {...parts.list} aria-label="Letters">
          {children(list)}
        </div>
      ) : (
        children(list)
      )}
    </div>
  );
}

const LISTS = [
  ['tabs', { definition: tabs, part: 'tab' }],
  ['listbox', { definition: listbox, part: 'option' }],
  ['menu-list', { definition: menuList, part: 'item' }],
  ['tag-group', { definition: tagGroup, part: 'tag' }],
  ['tree', { definition: tree, part: 'item' }],
] as const;

describe.each(LISTS)('%s', (_name, { definition, part }) => {
  const keys = ['a', 'b', 'c'];

  it('knows the row that had focus before it hydrated', async () => {
    let isWaiting = false;
    let go!: () => void;
    const ready = new Promise<void>((resolve) => (go = resolve));
    function Rows({ list }: { readonly list: Handle }) {
      // Hydrates later than the list around it.
      if (isWaiting) throw ready;
      return keys.map((key) => (
        <button
          type="button"
          key={key}
          {...list.getItemProps(part as 'tab', key)}
          data-t={key}
        >
          {key}
        </button>
      ));
    }
    const app: ReactElement = (
      <List definition={definition} part={part} keys={keys}>
        {(list) => (
          <Suspense fallback={null}>
            <Rows list={list} />
          </Suspense>
        )}
      </List>
    );
    page.innerHTML = renderToString(app);
    document.body.append(page);
    row('b').focus();
    const focused = row('b');
    isWaiting = true;
    root = hydrateRoot(page, app);
    await settle();
    isWaiting = false;
    go();
    await expect.poll(() => row('b').hasAttribute('data-focused')).toBe(true);
    expect(row('b')).toBe(focused);
    expect(document.activeElement).toBe(focused);
    expect(keys.map((key) => row(key).tabIndex)).toEqual([-1, 0, -1]);
  });

  it('looks once for all the rows of a render', async () => {
    const many = Array.from({ length: 200 }, (_, index) => `k${index}`);
    let reads = 0;
    const show = (isShown: boolean) =>
      flushSync(() =>
        root!.render(
          <List definition={definition} part={part} keys={many}>
            {(list) => (
              <>
                {/* Focus in the list that no item has. */}
                <input data-t="other" />
                {isShown &&
                  many.map((key) => (
                    <button
                      type="button"
                      key={key}
                      {...list.getItemProps(part as 'tab', key)}
                    />
                  ))}
              </>
            )}
          </List>,
        ),
      );
    document.body.append(page);
    root = createRoot(page);
    show(false);
    await settle();
    row('other').focus();
    await settle();
    const { get } = Object.getOwnPropertyDescriptor(
      Document.prototype,
      'activeElement',
    )!;
    Object.defineProperty(document, 'activeElement', {
      configurable: true,
      get() {
        reads++;
        return get!.call(document) as Element | null;
      },
    });
    try {
      show(true);
      await settle();
    } finally {
      Reflect.deleteProperty(document, 'activeElement');
    }
    // React and the parts read it too, but none of them for each row.
    expect(reads).toBeLessThan(40);
  });
});

describe('a focused item gets a new element with autoFocus, and is removed', () => {
  it.each([
    ['listbox', listbox, 'option'],
    ['tag-group', tagGroup, 'tag'],
  ] as const)('%s', async (_name, definition, part) => {
    const told: boolean[] = [];
    const show = (keys: readonly string[], round: number) =>
      flushSync(() =>
        root!.render(
          <List
            definition={definition}
            part={part}
            keys={keys}
            props={{ onFocusChange: (isIn: boolean) => told.push(isIn) }}
          >
            {(list) =>
              keys.map((key) => (
                <button
                  type="button"
                  key={key === 'b' ? `b${round}` : key}
                  autoFocus={key === 'b' && round > 0}
                  {...list.getItemProps(part as 'tab', key)}
                  data-t={key}
                >
                  {key}
                </button>
              ))
            }
          </List>,
        ),
      );
    document.body.append(page);
    root = createRoot(page);
    show(['a', 'b', 'c'], 0);
    await settle();
    row('b').focus();
    await settle();
    const before = row('b');
    show(['a', 'b', 'c'], 1);
    await settle();
    expect(row('b')).not.toBe(before);
    expect(document.activeElement).toBe(row('b'));
    told.length = 0;
    show(['a', 'c'], 1);
    await settle();
    expect(document.activeElement).toBe(row('c'));
    expect(told).toEqual([]);
  });
});
