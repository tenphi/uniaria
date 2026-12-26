/**
 * Rows with `autoFocus` that a list hears of late (#635): their element, their
 * list's or their component's render comes after the focus.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { Suspense, StrictMode, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

const ITEMS = ['a', 'b', 'c'].map((key) => ({ key, textValue: key }));
let page: HTMLElement;
let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});
const settle = () => new Promise((r) => setTimeout(r, 40));

type H = BehaviorHandle<typeof tabs>;
const LISTS = [
  ['tabs', tabs, 'tab'],
  ['listbox', listbox, 'option'],
  ['menu-list', menuList, 'item'],
  ['tag-group', tagGroup, 'tag'],
  ['tree', tree, 'item'],
] as const satisfies readonly (readonly [string, AnyDefinition, string])[];

function use(definition: AnyDefinition, props: object = {}) {
  return useBehavior(definition, { items: ITEMS, ...props }) as unknown as H;
}
function Box({ list, children }: { list: H; children: ReactNode }) {
  const { root: own, list: inner } = list.parts as unknown as Record<
    string,
    object
  >;
  return (
    <div {...own} aria-label="L">
      {inner ? (
        <div {...inner} aria-label="L">
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
function Row({
  list,
  part,
  id,
  early,
}: {
  list: H;
  part: string;
  id: string;
  early?: boolean;
}) {
  return (
    <button
      type="button"
      autoFocus={early}
      {...list.getItemProps(part as 'tab', id)}
      data-t={id}
    >
      {id}
    </button>
  );
}
const item = (key: string, from: ParentNode = page) =>
  from.querySelector<HTMLElement>(`[data-t="${key}"]`)!;
const marks = (from: ParentNode = page) =>
  [...from.querySelectorAll<HTMLElement>('[data-t]')]
    .filter((e) => e.hasAttribute('data-focused'))
    .map(
      (e) => e.dataset.t + (e.hasAttribute('data-focus-visible') ? '!' : ''),
    );
const stops = (from: ParentNode = page) =>
  [...from.querySelectorAll<HTMLElement>('[data-t]')]
    .filter((e) => e.tabIndex === 0)
    .map((e) => e.dataset.t);

async function show(app: ReactElement, into?: Element | DocumentFragment) {
  if (!into) {
    page = document.body.appendChild(document.createElement('main'));
  }
  root = createRoot(into ?? page);
  flushSync(() => root!.render(app));
  await settle();
}

describe.each(LISTS)('%s', (_n, definition, part) => {
  it('finds a row that Suspense held back', async () => {
    let done!: () => void;
    let isDone = false;
    const wait = new Promise<void>(
      (r) =>
        (done = () => {
          isDone = true;
          r();
        }),
    );
    function Late({ list }: { list: H }) {
      if (!isDone) throw wait;
      return <Row list={list} part={part} id="b" early />;
    }
    function App() {
      const list = use(definition);
      return (
        <Box list={list}>
          <Row list={list} part={part} id="a" />
          <Suspense fallback={<span>…</span>}>
            <Late list={list} />
          </Suspense>
        </Box>
      );
    }
    await keyboard.press('F2');
    await show(<App />);
    done();
    await expect.poll(() => item('b')).not.toBeNull();
    await settle();
    expect(document.activeElement).toBe(item('b'));
    expect([marks(), stops()]).toEqual([['b!'], ['b']]);
  });

  it('finds a row that its own component shows later', async () => {
    let showIt!: () => void;
    function Late({ list }: { list: H }) {
      const [isOn, setOn] = useState(false);
      showIt = () => setOn(true);
      return isOn ? <Row list={list} part={part} id="b" early /> : null;
    }
    function App() {
      const list = use(definition);
      return (
        <Box list={list}>
          <Row list={list} part={part} id="a" />
          <Late list={list} />
        </Box>
      );
    }
    await keyboard.press('F2');
    await show(<App />);
    flushSync(() => showIt());
    await settle();
    expect(document.activeElement).toBe(item('b'));
    expect([marks(), stops()]).toEqual([['b!'], ['b']]);
  });

  it.each([false, true])(
    'finds a row of a list that renders later (Strict Mode: %s)',
    async (isStrict) => {
      let load!: () => void;
      function App() {
        const [isLoaded, setLoaded] = useState(false);
        load = () => setLoaded(true);
        const list = use(definition);
        return isLoaded ? (
          <Box list={list}>
            {ITEMS.map(({ key }) => (
              <Row
                key={key}
                list={list}
                part={part}
                id={key}
                early={key === 'b'}
              />
            ))}
          </Box>
        ) : (
          <p>Loading</p>
        );
      }
      await keyboard.press('F2');
      await show(
        isStrict ? (
          <StrictMode>
            <App />
          </StrictMode>
        ) : (
          <App />
        ),
      );
      flushSync(() => load());
      await settle();
      expect(document.activeElement).toBe(item('b'));
      expect([marks(), stops()]).toEqual([['b!'], ['b']]);
    },
  );

  it.each([
    [true, 'from the start'],
    [false, 'from the start'],
    [true, 'once it was rendered'],
  ])(
    'finds a row that joins in a shadow root, with focus there before: %s, the list there %s',
    async (isThere, since) => {
      let add!: () => void;
      function App() {
        const [items, setItems] = useState(ITEMS.slice(0, 1));
        add = () => setItems(ITEMS);
        const list = use(definition, { items });
        return (
          <>
            <button data-add="">Add</button>
            <Box list={list}>
              {items.map(({ key }) => (
                <Row
                  key={key}
                  list={list}
                  part={part}
                  id={key}
                  early={key === 'b'}
                />
              ))}
            </Box>
          </>
        );
      }
      const host = document.body.appendChild(document.createElement('div'));
      const shadow = host.attachShadow({ mode: 'open' });
      page = host;
      await keyboard.press('F2');
      const box = document.createElement('main');
      if (since === 'from the start') shadow.append(box);
      await show(<App />, box);
      shadow.append(box);
      if (isThere) shadow.querySelector<HTMLElement>('[data-add]')!.focus();
      flushSync(() => add());
      await settle();
      expect(shadow.activeElement).toBe(item('b', shadow));
      expect([marks(shadow), stops(shadow)]).toEqual([['b!'], ['b']]);
    },
  );

  it('finds the row that replaces the focused one', async () => {
    let swap!: () => void;
    function App() {
      const [items, setItems] = useState(ITEMS.slice(0, 1));
      swap = () => setItems(ITEMS.slice(1));
      const list = use(definition, { items });
      return (
        <Box list={list}>
          {items.map(({ key }) => (
            <Row
              key={key}
              list={list}
              part={part}
              id={key}
              early={key === 'b'}
            />
          ))}
        </Box>
      );
    }
    await keyboard.press('F2');
    await show(<App />);
    item('a').focus();
    await settle();
    flushSync(() => swap());
    await settle();
    expect(document.activeElement).toBe(item('b'));
    expect([marks(), stops()]).toEqual([['b!'], ['b']]);
  });

  it.each([
    ['a person', 'a row that replaces it'],
    ['autoFocus', 'a row that replaces it'],
    ['a person', 'a button outside'],
    ['autoFocus', 'a button outside'],
    ['a person', 'a button that comes with it'],
    ['autoFocus', 'a button that comes with it'],
  ])('a row focused by %s goes, and focus stays on %s', async (who, where) => {
    let remove!: () => void;
    function App() {
      const [isGone, setGone] = useState(false);
      remove = () => setGone(true);
      const middle = where === 'a row that replaces it' ? ['e'] : [];
      const keys = ['a', ...(isGone ? middle : ['b']), 'c'];
      const list = use(definition, {
        items: keys.map((key) => ({ key, textValue: key })),
      });
      return (
        <>
          <Box list={list}>
            {keys.map((key) => (
              <Row
                key={key}
                list={list}
                part={part}
                id={key}
                early={key === 'e' || (key === 'b' && who === 'autoFocus')}
              />
            ))}
          </Box>
          <button id="outside">Outside</button>
          {isGone && where === 'a button that comes with it' ? (
            <button id="undo" autoFocus>
              Undo
            </button>
          ) : null}
        </>
      );
    }
    await keyboard.press('F2');
    await show(<App />);
    if (who === 'a person') item('b').focus();
    await settle();
    expect(marks()).toEqual(['b!']);
    flushSync(() => remove());
    if (where === 'a button outside') {
      document.querySelector<HTMLElement>('#outside')!.focus();
    }
    await settle();
    const active = document.activeElement as HTMLElement;
    if (where === 'a row that replaces it') {
      expect(active).toBe(item('e'));
      expect([marks(), stops()]).toEqual([['e!'], ['e']]);
    } else {
      expect(active.id).toBe(where === 'a button outside' ? 'outside' : 'undo');
      expect(marks()).toEqual([]);
    }
  });

  it('finds a row that joins while another has focus', async () => {
    let add!: () => void;
    function App() {
      const [items, setItems] = useState(ITEMS.slice(0, 1));
      add = () => setItems(ITEMS);
      const list = use(definition, { items });
      return (
        <Box list={list}>
          {items.map(({ key }) => (
            <Row
              key={key}
              list={list}
              part={part}
              id={key}
              early={key === 'b'}
            />
          ))}
        </Box>
      );
    }
    await keyboard.press('F2');
    await show(<App />);
    item('a').focus();
    await settle();
    flushSync(() => add());
    await settle();
    expect(document.activeElement).toBe(item('b'));
    expect([marks(), stops()]).toEqual([['b!'], ['b']]);
  });
});
