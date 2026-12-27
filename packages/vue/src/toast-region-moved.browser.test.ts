/**
 * A ToastRegion in Vue that is moved in the page, or comes back in a
 * `<KeepAlive>`, while it has a toast (#762).
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { releaseInput } from '@uniaria/testing/browser';
import { KeepAlive, createApp, defineComponent, h, ref } from 'vue';
import type { App } from 'vue';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useToastRegion, useToastRegionState } from './toast-region';

let app: App | undefined;
let queue: ToastQueue;

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const isShown = () => {
  const region = document.querySelector<HTMLElement>('#region');
  return !!region?.matches(':popover-open') && region.offsetHeight > 0;
};
const read = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] > * > *')].map(
    (each) => each.textContent,
  );

const Region = defineComponent(() => {
  const region = useToastRegion(() => ({ queue }));
  const toasts = useToastRegionState(region, (state) => state.toasts);
  return () =>
    h(
      'div',
      { ...region.parts.root, id: 'region' },
      toasts.value.map(({ id, title }) =>
        h('div', { key: id, ...region.getItemProps('toast', id) }, [
          h('strong', region.getItemProps('toastTitle', id), String(title)),
        ]),
      ),
    );
});

beforeEach(() => {
  queue = createToastQueue();
});
afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

it('is shown again right after a move, and says its toast once', async () => {
  const box = document.body.appendChild(document.createElement('main'));
  app = createApp(Region);
  app.mount(box);
  queue.add({ title: 'Saved', duration: null });
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  document.body.append(box);
  await settle();
  expect(isShown()).toBe(true);
  await settle(300);
  expect(read()).toEqual(['Saved']);
});

it('comes back in a KeepAlive, and can be moved again', async () => {
  const isIn = ref(true);
  const box = document.body.appendChild(document.createElement('main'));
  app = createApp(
    defineComponent(
      () => () => h(KeepAlive, null, () => (isIn.value ? h(Region) : null)),
    ),
  );
  app.mount(box);
  queue.add({ title: 'Saved', duration: null });
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  isIn.value = false;
  await settle();
  isIn.value = true;
  await settle();
  expect(isShown()).toBe(true);
  document.body.append(box);
  await settle();
  expect(isShown()).toBe(true);
  expect(read()).toEqual(['Saved']);
});
