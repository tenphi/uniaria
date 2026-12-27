/** Modal overlays that `<KeepAlive>` takes out of the page while open (#622). */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, KeepAlive, ref } from 'vue';

import { useDialog } from './dialog';
import { usePopover } from './popover';

let app: App | undefined;
const page = document.createElement('main');
afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  page.remove();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
const $ = (id: string) => page.querySelector<HTMLElement>(`#${id}`)!;

it.each([
  ['popover', usePopover, 'div'],
  ['dialog', useDialog, 'dialog'],
] as const)('a %s that comes back has focus', async (_name, use, tag) => {
  const Overlay = defineComponent({
    setup() {
      const { parts } = use();
      return () => [
        h('button', { ...parts.trigger, id: 'open' }, 'Open'),
        h(tag, { ...parts.root, id: 'P', 'aria-label': 'P' }, [
          h('input', { id: 'in-P', 'aria-label': 'In' }),
        ]),
      ];
    },
  });
  const isHere = ref(true);
  app = createApp({
    render: () => [
      h('button', { id: 'tab', onClick: () => (isHere.value = true) }, 'Tab'),
      h(KeepAlive, () => (isHere.value ? h(Overlay) : undefined)),
    ],
  });
  document.body.append(page);
  app.mount(page);
  await settle();
  await pointer.click($('open'));
  await settle();
  $('in-P').focus();
  isHere.value = false;
  await settle();
  $('tab').focus();
  await keyboard.press('Enter');
  await settle();
  expect($('P').matches(':popover-open, :modal')).toBe(true);
  expect(document.activeElement).toBe($('in-P'));
  await keyboard.press('Escape');
  await expect.poll(() => $('P').matches(':popover-open, :modal')).toBe(false);
});
