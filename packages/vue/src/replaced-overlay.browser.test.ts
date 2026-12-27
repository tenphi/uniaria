/** An open overlay whose element is replaced by another `:key` (#724). */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick, onUpdated, ref } from 'vue';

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
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
const $ = (id: string) => page.querySelector<HTMLElement>(`#${id}`);
const isShown = (id: string) => $(id)!.matches(':modal, :popover-open');

it.each([
  ['dialog', useDialog, 'dialog'],
  ['popover', usePopover, 'div'],
] as const)(
  'a %s stays open with another element, and closes without one',
  async (_name, use, tag) => {
    const round = ref(0);
    const isThere = ref(true);
    const told: string[] = [];
    let open!: () => void;
    app = createApp(
      defineComponent({
        setup() {
          const { parts, actions } = use({
            onOpenChange: (next, { reason }) => {
              told.push(`${next} ${reason}`);
            },
          });
          open = () => actions.open();
          return () =>
            isThere.value
              ? h(
                  tag,
                  {
                    ...parts.root,
                    key: round.value,
                    id: 'A',
                    'aria-label': 'A',
                  },
                  [h('input', { id: 'in-A', 'aria-label': 'In' })],
                )
              : undefined;
        },
      }),
    );
    document.body.append(page);
    app.mount(page);
    open();
    await pause();
    const before = $('A');
    told.length = 0;
    round.value++;
    await nextTick();
    await pause();
    expect($('A')).not.toBe(before);
    expect([isShown('A'), told]).toEqual([true, []]);
    expect($('A')!.contains(document.activeElement)).toBe(true);
    await keyboard.press('Escape');
    await expect.poll(() => isShown('A')).toBe(false);
    open();
    await pause();
    told.length = 0;
    isThere.value = false;
    await pause();
    expect(told).toEqual(['false browser']);
  },
);

it('a dialog over a modal popover stays readable with another element (#745)', async () => {
  const round = ref(0);
  const open: (() => void)[] = [];
  app = createApp(
    defineComponent({
      setup() {
        const below = usePopover();
        const over = useDialog();
        open.push(
          () => below.actions.open(),
          () => over.actions.open(),
        );
        return () => [
          h('div', { ...below.parts.root, id: 'A', 'aria-label': 'A' }),
          h('p', { id: 'page' }, 'Page'),
          h('dialog', {
            ...over.parts.root,
            key: round.value,
            id: 'B',
            'aria-label': 'B',
          }),
        ];
      },
    }),
  );
  document.body.append(page);
  app.mount(page);
  for (const each of open) {
    each();
    await pause();
  }
  const isReadable = (id: string) => !$(id)!.closest('[aria-hidden="true"]');
  const before = $('B');
  round.value++;
  await pause();
  expect($('B')).not.toBe(before);
  expect([isShown('A'), isShown('B')]).toEqual([true, true]);
  expect(['A', 'B', 'page'].filter(isReadable)).toEqual(['A', 'B']);
});

it.each([
  ['dialog', useDialog, 'dialog'],
  ['popover', usePopover, 'div'],
] as const)(
  'an open %s reports nothing when all of it goes right after its element',
  async (_name, use, tag) => {
    const isThere = ref(true);
    const told: string[] = [];
    app = createApp(
      defineComponent({
        setup() {
          const { parts } = use({
            defaultOpen: true,
            onOpenChange: (next, { reason }) => {
              told.push(`${next} ${reason}`);
            },
          });
          // In the same update, before the overlay could tell.
          onUpdated(() => app!.unmount());
          return () =>
            isThere.value
              ? h(tag, { ...parts.root, id: 'A', 'aria-label': 'A' })
              : undefined;
        },
      }),
    );
    document.body.append(page);
    app.mount(page);
    await pause();
    expect(isShown('A')).toBe(true);
    isThere.value = false;
    await pause();
    app = undefined;
    expect([$('A'), told]).toEqual([null, []]);
  },
);
