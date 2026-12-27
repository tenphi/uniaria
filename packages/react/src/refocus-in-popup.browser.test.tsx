/**
 * A list whose rows change while one has focus (#692), against what else moves
 * focus: a modal's own, a person who leaves an app that renders for it, and a
 * `blur()` of the app's.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useListbox } from './listbox';
import { useTagGroup } from './tag-group';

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

/** Items written inline, and a state of the app's that follows the focus. */
function InlineOptions() {
  const [isFocused, setFocused] = useState(false);
  const list = useListbox({
    items: KEYS.map((key) => ({ key, textValue: key })),
    onFocusChange: setFocused,
  });
  return (
    <div {...list.parts.root}>
      <div {...list.parts.list} aria-label="Rows" data-is-in={isFocused}>
        {KEYS.map((key) => (
          <div key={key} {...list.getItemProps('option', key)} data-t={key}>
            {key}
          </div>
        ))}
      </div>
    </div>
  );
}
function InlineTags() {
  const [isFocused, setFocused] = useState(false);
  const tags = useTagGroup({
    items: KEYS.map((key) => ({ key, textValue: key })),
    onFocusChange: setFocused,
  });
  return (
    <div {...tags.parts.root}>
      <div {...tags.parts.list} aria-label="Tags" data-is-in={isFocused}>
        {KEYS.map((key) => (
          <div key={key} {...tags.getItemProps('tag', key)} data-t={key}>
            {key}
          </div>
        ))}
      </div>
    </div>
  );
}

it.each(
  [InlineOptions, InlineTags].flatMap((List) => [
    [List.name, 'Tab', List, 'after'] as const,
    [List.name, 'Shift+Tab', List, 'before'] as const,
    [List.name, 'a click', List, 'after'] as const,
  ]),
)('%s: %s leaves a list whose app renders for it', async (_, how, List, to) => {
  await show(
    <>
      <input data-t="before" />
      <List />
      <input data-t="after" />
    </>,
  );
  document.querySelector<HTMLElement>('[data-t="b"]')!.focus();
  await pause(50);
  if (how === 'a click') {
    await pointer.click(document.querySelector(`[data-t="${to}"]`)!);
  } else {
    if (to === 'before') await keyboard.down('Shift');
    await keyboard.press('Tab');
    if (to === 'before') await keyboard.up('Shift');
  }
  await pause(50);
  expect(focused()).toBe(to);
});

it('a row that `onAction` moves and blurs stays without focus', async () => {
  function Actions() {
    const [keys, setKeys] = useState(KEYS);
    const list = useListbox({
      items: keys.map((key) => ({ key, textValue: key })),
      onAction: () => {
        flushSync(() => setKeys(['c', 'b', 'a']));
        document.querySelector<HTMLElement>('[data-t="b"]')!.blur();
      },
    });
    return (
      <div {...list.parts.root}>
        <div {...list.parts.list} aria-label="Rows">
          {keys.map((key) => (
            <div key={key} {...list.getItemProps('option', key)} data-t={key}>
              {key}
            </div>
          ))}
        </div>
      </div>
    );
  }
  await show(<Actions />);
  document.querySelector<HTMLElement>('[data-t="b"]')!.focus();
  await pause(50);
  await keyboard.press('Enter');
  await pause(100);
  expect(document.querySelector('[data-t]')!.textContent).toBe('c');
  expect(focused()).toBeUndefined();
});
