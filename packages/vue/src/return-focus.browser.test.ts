/**
 * Focus after an action in a menu, in Vue, which renders a microtask after
 * the action (React's `return-focus.browser.test.tsx` covers more cases).
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useMenu } from './menu';

const ITEMS = [{ key: 'rename', textValue: 'Rename' }];

let app: App | undefined;
let container: HTMLElement;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const Dialog = defineComponent({
  props: { isOpen: { type: Boolean, required: true } },
  emits: ['openChange'],
  setup(props, { emit }) {
    const { parts } = useDialog(() => ({
      isOpen: props.isOpen,
      onOpenChange: (isOpen: boolean) => emit('openChange', isOpen),
    }));
    return () =>
      h('dialog', { 'aria-label': 'Rename', ...parts.root }, [
        h('button', parts.close, 'Close'),
      ]);
  },
});

/** A menu whose item opens a dialog, or focuses the field with none. */
const FileMenu = defineComponent({
  props: { dialog: { type: String, default: undefined } },
  setup(props) {
    const isOpen = ref(false);
    const { parts, getItemProps } = useMenu({
      items: ITEMS,
      onAction: () => {
        if (props.dialog) isOpen.value = true;
        else document.getElementById('name')!.focus();
      },
    });
    return () => [
      h('button', parts.trigger, 'File'),
      h('div', parts.root, [
        h('div', parts.list, [
          h('div', getItemProps('item', 'rename'), 'Rename'),
        ]),
      ]),
      h('input', { id: 'name', 'aria-label': 'Name' }),
      props.dialog === 'mounted' || isOpen.value
        ? h(Dialog, {
            isOpen: isOpen.value,
            onOpenChange: (next: boolean) => (isOpen.value = next),
          })
        : null,
    ];
  },
});

const focused = () => document.activeElement?.textContent;
const isModal = () => document.querySelector('dialog:modal') !== null;
/** The task in which a menu returns focus, and one more. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function chooseRename(dialog?: string): Promise<void> {
  container = document.createElement('div');
  document.body.append(container);
  app = createApp({ render: () => h(FileMenu, { dialog }) });
  app.mount(container);
  await nextTick();
  container.querySelector('button')!.focus();
  await keyboard.press('Enter');
  await expect.poll(focused).toBe('Rename');
  await keyboard.press('Enter');
}

describe('focus after a menu item’s action', () => {
  it.each(['mounted', 'rendered while open'])(
    'goes back to the menu’s trigger from a dialog it opened, %s (#523)',
    async (dialog) => {
      await chooseRename(dialog);
      await expect.poll(isModal).toBe(true);
      await settle();
      await keyboard.press('Escape');
      await expect.poll(isModal).toBe(false);
      await expect.poll(focused).toBe('File');
    },
  );

  it('stays in a field the action focused (#524)', async () => {
    await chooseRename();
    // A popover closes frames after its action, late on a busy machine.
    await expect.poll(() => document.querySelector(':popover-open')).toBe(null);
    await settle();
    expect(document.activeElement?.id).toBe('name');
  });
});
