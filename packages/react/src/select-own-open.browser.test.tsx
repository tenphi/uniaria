/**
 * A Select or Menu whose list the app renders by its own `isOpen` (#702), in
 * the commit that opens it: focus goes to the option, as in one that is
 * always there.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useMenu } from './menu';
import { useSelect } from './select';

let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const KEYS = ['a', 'b', 'c'];
const ITEMS = KEYS.map((key) => ({ key, textValue: key }));
const pause = () => new Promise((resolve) => setTimeout(resolve, 80));
const $ = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;

function Select() {
  const [isOpen, setOpen] = useState(false);
  const { parts, getItemProps } = useSelect({
    items: ITEMS,
    defaultValue: ['b'],
    isOpen,
    onOpenChange: setOpen,
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Letter</span>
      <button {...parts.trigger} id="trigger">
        <span {...parts.value} />
      </button>
      <div {...parts.popover} id="popup">
        {isOpen && (
          <div {...parts.list}>
            {KEYS.map((key) => (
              <div key={key} {...getItemProps('option', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Menu() {
  const [isOpen, setOpen] = useState(false);
  const { parts, getItemProps } = useMenu({
    items: ITEMS,
    isOpen,
    onOpenChange: setOpen,
  });
  return (
    <>
      <button {...parts.trigger} id="trigger">
        Letters
      </button>
      <div {...parts.root} id="popup">
        {isOpen && (
          <div {...parts.list}>
            {KEYS.map((key) => (
              <div key={key} {...getItemProps('item', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

describe.each([
  ['Select', Select, 'b', 'c'],
  ['Menu', Menu, 'a', 'b'],
] as const)('%s', (_name, Overlay, first, next) => {
  it.each([
    ['a click', false],
    ['a click', true],
    ['ArrowDown', false],
    ['ArrowDown', true],
  ])('opened with %s (Strict Mode: %s)', async (how, isStrict) => {
    root = createRoot(
      document.body.appendChild(document.createElement('main')),
    );
    flushSync(() =>
      root!.render(
        isStrict ? (
          <StrictMode>
            <Overlay />
          </StrictMode>
        ) : (
          <Overlay />
        ),
      ),
    );
    await pause();
    for (let round = 0; round < 2; round++) {
      if (how === 'a click') await pointer.click($('trigger'));
      else {
        $('trigger').focus();
        await keyboard.press('ArrowDown');
      }
      await pause();
      const focused = document.activeElement as HTMLElement;
      expect(focused.dataset.t).toBe(first);
      expect(focused.hasAttribute('data-focused')).toBe(true);
      expect(focused.tabIndex).toBe(0);
      await keyboard.press('ArrowDown');
      expect((document.activeElement as HTMLElement).dataset.t).toBe(next);
      await keyboard.press('Escape');
      await pause();
      expect(document.activeElement).toBe($('trigger'));
    }
  });
});
