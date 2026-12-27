/**
 * A list in a modal or a submenu whose rows get new elements while one has
 * focus (#692): the row that takes focus back and the popup's own focus don't
 * get in each other's way.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useListbox } from './listbox';
import { useMenu } from './menu';

let root: Root | undefined;
let next!: () => void;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const show = async (node: ReactNode) => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(node));
  await pause(100);
};
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.t;
const KEYS = ['a', 'b', 'c'];
const ITEMS = KEYS.map((key) => ({ key, textValue: key }));

function Rows() {
  const [round, setRound] = useState(0);
  next = () => flushSync(() => setRound((last) => last + 1));
  const list = useListbox({ items: ITEMS });
  return (
    <div {...list.parts.root}>
      <div {...list.parts.list} aria-label="Rows">
        {KEYS.map((key) => (
          <div
            key={key === 'b' ? `b${round}` : key}
            {...list.getItemProps('option', key)}
            data-t={key}
          >
            {key}
          </div>
        ))}
      </div>
    </div>
  );
}

function Modal() {
  const dialog = useDialog({ defaultOpen: true });
  return (
    <div {...dialog.parts.root} aria-label="Modal">
      <button data-t="first">First</button>
      <Rows />
    </div>
  );
}

it('in a modal, the row with a new element keeps focus', async () => {
  await show(<Modal />);
  for (let round = 0; round < 30; round++) {
    document.querySelector<HTMLElement>('[data-t="b"]')!.focus();
    await pause(20);
    // At any time of a frame.
    await pause(round % 17);
    next();
    await pause(50);
    expect(`${round} ${focused()}`).toBe(`${round} b`);
  }
});

function Menus() {
  const [round, setRound] = useState(0);
  const file = useMenu({ items: ITEMS });
  const more = useMenu({
    items: KEYS.map((key) => ({ key: `${key}2`, textValue: key })),
    menu: file,
    triggerKey: 'b',
    onOpenChange: (isOpen) => {
      if (!isOpen) setRound((last) => last + 1);
    },
  });
  return (
    <>
      <button {...file.parts.trigger} data-t="file">
        File
      </button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          {KEYS.map((key) => (
            <div
              key={`${key}${round}`}
              {...file.getItemProps('item', key)}
              data-t={key}
            >
              {key}
            </div>
          ))}
        </div>
      </div>
      <div {...more.parts.root}>
        <div {...more.parts.list}>
          {KEYS.map((key) => (
            <div
              key={`${key}${round}`}
              {...more.getItemProps('item', `${key}2`)}
              data-t={`${key}2`}
            >
              {key}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

it('ArrowLeft leaves a submenu whose rows get new elements as it closes', async () => {
  await show(<Menus />);
  document.querySelector<HTMLElement>('[data-t="file"]')!.focus();
  await keyboard.press('Enter');
  await keyboard.press('ArrowDown');
  await expect.poll(focused).toBe('b');
  await keyboard.press('ArrowRight');
  await expect.poll(focused).toBe('a2');
  await keyboard.press('ArrowLeft');
  await pause(400);
  expect(focused()).toBe('b');
  await keyboard.press('ArrowDown');
  expect(focused()).toBe('c');
});
