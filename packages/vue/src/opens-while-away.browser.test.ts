/** Overlays that open in an app that isn't in the page yet (#701). */

import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, h, ref } from 'vue';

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

it.each([
  ['popover', usePopover, 'div'],
  ['dialog', useDialog, 'dialog'],
] as const)('a %s is shown as its app arrives', async (_name, use, tag) => {
  const errors: unknown[] = [];
  app = createApp({
    setup() {
      const { parts } = use({ defaultOpen: true });
      return () => h(tag, { ...parts.root, id: 'P', 'aria-label': 'P' });
    },
  });
  app.config.errorHandler = (error) => errors.push(error);
  app.mount(page);
  await settle();
  const root = page.querySelector<HTMLElement>('#P')!;
  const isShown = () => root.matches(':popover-open, :modal');
  expect([isShown(), document.activeElement]).toEqual([false, document.body]);
  document.body.append(page);
  await settle();
  expect([isShown(), document.activeElement]).toEqual([true, root]);
  expect(errors).toEqual([]);
});

it.each([
  ['popover', usePopover, 'div'],
  ['dialog', useDialog, 'dialog'],
] as const)(
  'a %s whose element is replaced before is shown with the new one',
  async (_name, use, tag) => {
    const round = ref(0);
    const told: boolean[] = [];
    app = createApp({
      setup() {
        const { parts } = use({
          defaultOpen: true,
          onOpenChange: (next) => told.push(next),
        });
        return () =>
          h(tag, {
            ...parts.root,
            key: round.value,
            id: 'P',
            'aria-label': 'P',
          });
      },
    });
    app.mount(page);
    await settle();
    const before = page.querySelector('#P');
    round.value++;
    await settle();
    const root = page.querySelector<HTMLElement>('#P')!;
    expect(root).not.toBe(before);
    document.body.append(page);
    await settle();
    expect(root.matches(':popover-open, :modal')).toBe(true);
    expect([document.activeElement, told]).toEqual([root, []]);
  },
);
