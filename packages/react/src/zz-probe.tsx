/** A probe: how a row that comes late loses its focus ring (WebKit, main). */
import { tabs } from '@uniaria/core/tabs';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterAll, afterEach, expect, it } from 'vitest';
import { server } from 'vitest/browser';

import { useBehavior } from './use-behavior';

const ITEMS = [
  { key: 'a', textValue: 'A' },
  { key: 'b', textValue: 'B' },
  { key: 'c', textValue: 'C' },
];
const log: string[] = [];
const told: string[] = [];
const KEY = Symbol.for('@uniaria/modality/v1');
const modality = () => {
  const tracker = (
    window as never as Record<symbol, { get(): string } | undefined>
  )[KEY];
  return tracker ? tracker.get() : 'no tracker';
};
for (const [name, view] of [
  ['test', window],
  ['top', window.parent],
] as const) {
  for (const type of [
    'pointermove',
    'pointerdown',
    'pointerover',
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
        log.push(
          `${Math.round(performance.now())} ${name} ${type} ${target} ${key ?? ''} ${clientX ?? ''},${clientY ?? ''} ${modality()}`,
        );
      },
      true,
    );
  }
}
let root: ReturnType<typeof createRoot> | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});
afterAll(() => {
  console.log(
    `PROBE ${server.browser}: ${told.length} without a ring\n${told.join('\n----\n') || log.slice(0, 40).join('\n')}\nPROBE END`,
  );
});
const settle = () => new Promise((r) => setTimeout(r, 40));

export function probe() {
  it.each(Array.from({ length: 12 }, (_, index) => index))(
    'probe %i',
    async (index) => {
      log.push(`== ${index}`);
      let showIt!: () => void;
      function Late({ list }: { list: ReturnType<typeof useBehavior<never>> }) {
        const [isOn, setOn] = useState(false);
        showIt = () => setOn(true);
        return isOn ? (
          <button
            autoFocus
            {...(
              list as never as { getItemProps(p: string, k: string): object }
            ).getItemProps('tab', 'b')}
            data-t="b"
          >
            b
          </button>
        ) : null;
      }
      function App() {
        const list = useBehavior(tabs, { items: ITEMS });
        return (
          <div {...list.parts.root} aria-label="L">
            <div {...list.parts.list} aria-label="L">
              <button {...list.getItemProps('tab', 'a')}>a</button>
              <Late list={list as never} />
            </div>
          </div>
        );
      }
      const page = document.body.appendChild(document.createElement('main'));
      log.push(`-- F2, hasFocus ${document.hasFocus()}`);
      await keyboard.press('F2');
      log.push('-- render');
      root = createRoot(page);
      flushSync(() => root!.render(<App />));
      await settle();
      log.push(`-- show, hasFocus ${document.hasFocus()}`);
      flushSync(() => showIt());
      await settle();
      const row = page.querySelector('[data-t="b"]')!;
      expect(document.activeElement).toBe(row);
      if (row.hasAttribute('data-focus-visible')) return;
      told.push(
        `test ${index}, :focus-visible ${row.matches(':focus-visible')}, focused ${row.hasAttribute('data-focused')}, hasFocus ${document.hasFocus()}\n${log.join('\n')}`,
      );
    },
  );
}
