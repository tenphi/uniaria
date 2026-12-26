/** An item that holds a submenu doesn't have the focus in it. */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { useMenu, useMenuState } from './menu';

let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  document.body.replaceChildren();
});
const settle = () => new Promise((r) => setTimeout(r, 60));
const FILE = ['rename', 'share'].map((key) => ({ key, textValue: key }));
const SHARE = ['email', 'copy'].map((key) => ({ key, textValue: key }));
let seen: unknown[] = [];
function App() {
  const file = useMenu({ items: FILE });
  const share = useMenu({ items: SHARE, menu: file, triggerKey: 'share' });
  const focusedKey = useMenuState(file, (s) => s.focusedKey);
  if (seen.at(-1) !== focusedKey) seen.push(focusedKey);
  return (
    <>
      <button {...file.parts.trigger}>Actions</button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          <div {...file.getItemProps('item', 'rename')}>Rename</div>
          <div {...file.getItemProps('item', 'share')}>
            Share
            <div {...share.parts.root}>
              <div {...share.parts.list}>
                <div {...share.getItemProps('item', 'email')}>Email</div>
                <div {...share.getItemProps('item', 'copy')}>Copy</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
const marks = () =>
  [
    ...document.querySelectorAll<HTMLElement>('[role^=menuitem][data-focused]'),
  ].map((e) => e.firstChild!.textContent);
it('only the item with focus says so, and so does the state', async () => {
  const page = document.body.appendChild(document.createElement('main'));
  root = createRoot(page);
  flushSync(() => root!.render(<App />));
  await settle();
  page.querySelector('button')!.focus();
  await keyboard.press('Enter');
  await settle();
  await keyboard.press('ArrowDown');
  await settle();
  seen = ['share'];
  await keyboard.press('ArrowRight');
  await settle();
  expect(document.activeElement!.textContent).toBe('Email');
  expect([marks(), seen]).toEqual([['Email'], ['share', null]]);
});
