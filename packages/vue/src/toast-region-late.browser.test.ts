/**
 * A ToastRegion in Vue that has a toast before its element is in the page
 * (#762), as an app mounted in an element that is appended later.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { releaseInput } from '@uniaria/testing/browser';
import { createApp, defineComponent, h } from 'vue';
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

it('is shown as its element joins the page, and says its toast then', async () => {
  const box = document.createElement('main');
  app = createApp(Region);
  app.mount(box);
  queue.add({ title: 'Saved', duration: 400 });
  await settle(700);
  expect(read()).toEqual([]);
  document.body.append(box);
  await settle(200);
  expect(isShown()).toBe(true);
  expect(read()).toEqual(['Saved']);
  // Its time starts there.
  expect(queue.toasts()).toHaveLength(1);
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
});
