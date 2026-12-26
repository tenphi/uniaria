/**
 * Rows with `autoFocus` that a list hears of late (#635): their element, their
 * list's or their component's render comes after the focus.
 */

import type { AnyDefinition } from '@uniaria/core';
import { tabs } from '@uniaria/core/tabs';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { Suspense, StrictMode, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { server } from 'vitest/browser';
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

const log: string[] = [];
const KEY = Symbol.for('@uniaria/modality/v1');
interface Tracker {
  get(): string | null;
  isFocusVisible(): boolean;
}
const modality = () => {
  const tracker = (window as never as Record<symbol, Tracker | undefined>)[KEY];
  return tracker
    ? `${tracker.get()}/${tracker.isFocusVisible()}`
    : 'no tracker';
};
const note = (text: string) =>
  log.push(
    `${Math.round(performance.now())} ${text} | ${modality()} shown ${document.querySelector(':focus-visible')?.localName} hasFocus ${document.hasFocus()}`,
  );
for (const [name, view] of [
  ['test', window],
  ['top', window.parent],
] as const) {
  for (const type of [
    'pointermove',
    'pointerdown',
    'pointerup',
    'pointerover',
    'mousemove',
    'click',
    'keydown',
    'keyup',
    'focus',
    'blur',
  ]) {
    view.addEventListener(
      type,
      (event) => {
        const { clientX, clientY, key } = event as PointerEvent & KeyboardEvent;
        const target =
          event.target === view
            ? 'window'
            : ((event.target as Element).localName ?? '#document');
        note(
          `${name} ${type} ${target} ${key ?? ''} ${clientX ?? ''},${clientY ?? ''}`,
        );
      },
      true,
    );
  }
}
new MutationObserver((records) => {
  for (const { target, attributeName } of records) {
    const element = target as HTMLElement;
    if (!element.dataset.t) continue;
    note(
      `${element.dataset.t} ${attributeName}=${element.getAttribute(attributeName!)}`,
    );
  }
}).observe(document, {
  subtree: true,
  attributes: true,
  attributeFilter: ['data-focused', 'data-focus-visible', 'tabindex'],
});
let lost = 0;
beforeEach((context) => {
  note(`== ${context.task.name}`);
});
afterAll(() => {
  // eslint-disable-next-line no-console -- a probe, taken out before the merge.
  console.log(
    `PROBE ${server.browser}: ${lost} lost\n${log.join('\n')}\nPROBE END`,
  );
});

type H = BehaviorHandle<typeof tabs>;
const LISTS = [['tabs', tabs, 'tab']] as const satisfies readonly (readonly [
  string,
  AnyDefinition,
  string,
])[];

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

const check = () => {
  note(`end: ${item('b').outerHTML}`);
  if (marks().join() !== 'b!' || stops().join() !== 'b') lost++;
};

export function probe() {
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
      note('-- F2');
      await keyboard.press('F2');
      note('-- F2 done');
      await show(<App />);
      done();
      await expect.poll(() => item('b')).not.toBeNull();
      await settle();
      expect(document.activeElement).toBe(item('b'));
      check();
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
      note('-- F2');
      await keyboard.press('F2');
      note('-- F2 done');
      await show(<App />);
      flushSync(() => showIt());
      await settle();
      expect(document.activeElement).toBe(item('b'));
      check();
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
        note('-- F2');
        await keyboard.press('F2');
        note('-- F2 done');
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
        check();
      },
    );
  });
}
