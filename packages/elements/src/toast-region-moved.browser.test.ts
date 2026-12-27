/**
 * `<uni-toast-region>` whose host the page moves while it shows a toast (#762).
 * The element stops and starts again then.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { Toast, ToastQueue } from '@uniaria/core/toast-region';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import './dialog';
import './toast-region';
import type { UniToastRegionElement } from './toast-region';

let queue: ToastQueue;
let host: UniToastRegionElement;

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const root = () => host.firstElementChild as HTMLElement;
const isShown = () =>
  root().matches(':popover-open') && root().offsetHeight > 0;
const read = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] > * > *')].map(
    (each) => each.textContent,
  );

beforeEach(async () => {
  queue = createToastQueue();
  document.body.innerHTML = `<button id="before">Before</button><main><uni-toast-region>
    <div data-uni="toast-region" style="inset: auto 0 0 auto; margin: 0"></div></uni-toast-region></main><section></section>`;
  host = document.querySelector('uni-toast-region')!;
  // Keeps the elements of the toasts that stay, as a page's own code would.
  host.addEventListener('toastschange', (event) => {
    const toasts = (event as CustomEvent<readonly Toast[]>).detail;
    for (const each of [...root().children]) {
      if (!toasts.some(({ id }) => id === each.getAttribute('data-key'))) {
        each.remove();
      }
    }
    for (const { id, title } of toasts) {
      if (root().querySelector(`[data-element="Toast"][data-key="${id}"]`)) {
        continue;
      }
      root().insertAdjacentHTML(
        'beforeend',
        `<div data-element="Toast" data-key="${id}">
          <strong data-element="ToastTitle" data-key="${id}">${title}</strong>
          <button data-element="ToastClose" data-key="${id}">×</button></div>`,
      );
    }
  });
  host.queue = queue;
  await settle();
});
afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const move = () => document.querySelector('section')!.append(host);

it('is shown again right after a move, and says its toast once', async () => {
  queue.add({ title: 'Saved', duration: null });
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  move();
  await settle();
  expect(isShown()).toBe(true);
  await settle(300);
  expect(read()).toEqual(['Saved']);
});

it("a toast's time goes on", async () => {
  const since = performance.now();
  queue.add({ title: 'Saved', duration: 900 });
  for (let time = 0; time < 3; time++) {
    await settle(200);
    move();
  }
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
  const lasted = performance.now() - since;
  expect(lasted).toBeGreaterThan(850);
  expect(lasted).toBeLessThan(1400);
});

it('its toast keeps the focus it had', async () => {
  queue.add({ title: 'Saved', duration: null });
  await settle();
  document.getElementById('before')!.focus();
  await keyboard.press('F8');
  const toast = document.activeElement;
  expect(root().contains(toast)).toBe(true);
  move();
  await settle();
  expect(document.activeElement).toBe(toast);
  await keyboard.press('Escape');
  await settle();
  expect(document.activeElement?.id).toBe('before');
});

it('takes no focus as it comes back later', async () => {
  queue.add({ title: 'Saved', duration: null });
  await settle();
  await keyboard.press('F8');
  expect(root().contains(document.activeElement)).toBe(true);
  host.remove();
  await settle();
  move();
  await settle();
  expect([isShown(), document.activeElement]).toEqual([true, document.body]);
});

it('removed for good, it leaves nothing, and takes no focus', async () => {
  queue.add({ title: 'Saved', duration: null });
  await settle();
  host.remove();
  await settle();
  expect(root().matches(':popover-open')).toBe(false);
  const before = document.getElementById('before')!;
  before.focus();
  move();
  await settle();
  expect([isShown(), document.activeElement]).toEqual([true, before]);
});

it('comes back above the dialog it is in, as that is moved with it', async () => {
  const main = document.querySelector('main')!;
  const dialog = document.createElement('uni-dialog');
  dialog.innerHTML =
    '<dialog data-uni="dialog" aria-label="Dialog"><button id="in">In</button></dialog>';
  main.append(dialog);
  dialog.firstElementChild!.append(host);
  await settle();
  (dialog as unknown as { isOpen: boolean }).isOpen = true;
  await settle();
  queue.add({ title: 'Saved', duration: null });
  await settle();
  const isOnTop = () => {
    const title = root().querySelector('strong')!;
    const { left, top } = title.getBoundingClientRect();
    return document.elementFromPoint(left + 2, top + 2) === title;
  };
  expect([dialog.firstElementChild!.matches(':modal'), isOnTop()]).toEqual([
    true,
    true,
  ]);
  document.querySelector('section')!.append(dialog);
  await settle(200);
  expect([dialog.firstElementChild!.matches(':modal'), isOnTop()]).toEqual([
    true,
    true,
  ]);
  expect(read()).toEqual(['Saved']);
});
