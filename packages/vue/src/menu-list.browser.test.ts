/**
 * MenuList in Vue: what the first render can't know. It runs before the list
 * has an element, so it names a shortcut's keys as other platforms do, and a
 * Mac's have to follow once the list attaches (#517).
 */

import { afterEach, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h } from 'vue';
import type { App } from 'vue';

import { useMenuList } from './menu-list';

const ITEMS = [{ key: 'copy', textValue: 'Copy', shortcut: 'mod+c' }];

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const List = defineComponent(() => {
  const list = useMenuList({ items: ITEMS });
  return () =>
    h('div', { ...list.parts.root, 'aria-label': 'Edit' }, [
      h('div', list.getItemProps('item', 'copy'), 'Copy'),
    ]);
});

it('says Command for a shortcut on a Mac', async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  const host = document.body.appendChild(document.createElement('div'));
  app = createApp(List);
  app.mount(host);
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
