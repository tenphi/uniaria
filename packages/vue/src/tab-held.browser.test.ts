/**
 * Tab in a Menu whose `isOpen` is the app's own state (#763), in Vue, which
 * takes out what the app renders only while it is open at another time than
 * React does.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';

import { useMenu } from './menu';

const ITEMS = ['a', 'b'].map((key) => ({ key, textValue: key }));

let app: App | undefined;
afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
const $ = (id: string) => document.getElementById(id)!;
const focused = () => {
  const active = document.activeElement as HTMLElement;
  return active.dataset.t ?? active.id;
};

async function show(own: 'popup' | 'list' | null, hasField = false) {
  const isOpen = ref(false);
  const isAsked = ref(false);
  const Menu = defineComponent(() => {
    const { parts, getItemProps } = useMenu(() => ({
      items: ITEMS,
      isOpen: isOpen.value,
      onOpenChange: (next: boolean) => {
        isOpen.value = next;
        isAsked.value = !next;
      },
    }));
    const list = () =>
      h(
        'div',
        parts.list,
        ITEMS.map(({ key }) =>
          h('div', { ...getItemProps('item', key), key, 'data-t': key }, key),
        ),
      );
    return () => [
      hasField && isAsked.value
        ? h('input', {
            id: 'new',
            onVnodeMounted: ({ el }: { el: unknown }) =>
              (el as HTMLElement).focus(),
          })
        : null,
      h('button', { ...parts.trigger, id: 'trigger' }, 'Letters'),
      own !== 'popup' || isOpen.value
        ? h('div', parts.root, own !== 'list' || isOpen.value ? [list()] : [])
        : null,
    ];
  });
  app = createApp(() => [h(Menu), h('input', { id: 'after' })]);
  app.mount(document.body.appendChild(document.createElement('main')));
  await settle();
  $('trigger').focus();
  await keyboard.press('Enter');
  await vi.waitFor(() => expect(focused()).toBe('a'));
}

it.each([null, 'popup', 'list'] as const)(
  'moves on from the trigger, with this rendered only while open: %s',
  async (own) => {
    await show(own);
    await keyboard.tab();
    await settle();
    expect(focused()).toBe('after');
  },
);

it.each([null, 'popup', 'list'] as const)(
  'leaves focus in a field before it that takes it, with own: %s',
  async (own) => {
    await show(own, true);
    await keyboard.tab();
    await settle();
    expect(focused()).toBe('new');
  },
);
