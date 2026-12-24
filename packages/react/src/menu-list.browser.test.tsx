/**
 * MenuList in React: what the first render can't know. It runs before the
 * list has an element, so it names a shortcut's keys as other platforms do,
 * and a Mac's have to follow once the list attaches (#517).
 */

import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useMenuList } from './menu-list';

const ITEMS = [{ key: 'copy', textValue: 'Copy', shortcut: 'mod+c' }];

let root: Root | undefined;
afterEach(() => {
  root?.unmount();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function List() {
  const list = useMenuList({ items: ITEMS });
  return (
    <div {...list.parts.root} aria-label="Edit">
      <div {...list.getItemProps('item', 'copy')}>Copy</div>
    </div>
  );
}

it('says Command for a shortcut on a Mac', async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  flushSync(() => root!.render(<List />));
  const item = host.querySelector('[role=menuitem]')!;
  await expect
    .poll(() => item.getAttribute('aria-keyshortcuts'))
    .toBe('Meta+C');
  await expect
    .poll(
      () =>
        document.getElementById(item.getAttribute('aria-describedby') ?? '')
          ?.textContent,
    )
    .toBe('Command C');
});
