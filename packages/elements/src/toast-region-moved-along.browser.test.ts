/**
 * `<uni-toast-region>` that is moved together with the `<uni-dialog>` it is in,
 * or with one beside it (#762). Each host stops and starts again on its own, in
 * the order of the markup, so each sees the others half moved.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { Toast, ToastQueue } from '@uniaria/core/toast-region';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './dialog';
import './popover';
import './toast-region';
import type { UniToastRegionElement } from './toast-region';

let queue: ToastQueue;

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.getElementById(id)!;

const region = (id: string) =>
  `<uni-toast-region id="${id}"><div data-uni="toast-region" style="inset: auto 0 0 auto; margin: 0"></div></uni-toast-region>`;
const dialog = (id: string, content: string) =>
  `<uni-dialog id="${id}"><dialog data-uni="dialog" aria-label="${id}"><button id="${id}-in">In</button>${content}</dialog></uni-dialog>`;
const popover = `<uni-popover id="pop"><button data-element="Trigger">Open</button>
  <div data-uni="popover" aria-label="Pop"><button id="pop-in">In</button></div></uni-popover>`;

/** Renders the toasts into each region, and keeps the elements that stay. */
function render(html: string) {
  document.body.innerHTML = `<button id="before">Before</button><main>${html}</main><section></section>`;
  for (const host of document.querySelectorAll<UniToastRegionElement>(
    'uni-toast-region',
  )) {
    const root = host.firstElementChild!;
    host.addEventListener('toastschange', (event) => {
      const toasts = (event as CustomEvent<readonly Toast[]>).detail;
      for (const each of [...root.children]) {
        if (!toasts.some(({ id }) => id === each.getAttribute('data-key'))) {
          each.remove();
        }
      }
      for (const { id, title } of toasts) {
        if (root.querySelector(`[data-key="${id}"]`)) continue;
        root.insertAdjacentHTML(
          'beforeend',
          `<div data-element="Toast" data-key="${id}">
            <strong data-element="ToastTitle" data-key="${id}">${title}</strong></div>`,
        );
      }
    });
    host.queue = queue;
  }
}
async function open(id: string) {
  ($(id) as unknown as { isOpen: boolean }).isOpen = true;
  await settle();
}
/** Adds a toast and goes to it by the shortcut. */
async function focusToast(id: string) {
  queue.add({ title: 'Saved', duration: null });
  await settle();
  await keyboard.press('F8');
  const toast = document.activeElement as HTMLElement;
  expect($(id).contains(toast)).toBe(true);
  expect(toast.dataset.element).toBe('Toast');
  return toast;
}

beforeEach(() => {
  queue = createToastQueue();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('in a dialog that is moved', () => {
  const section = () => document.querySelector('section')!;
  it.each([
    ['at once', () => section().append($('dialog'))],
    [
      'by remove() and append()',
      () => {
        const host = $('dialog');
        host.remove();
        section().append(host);
      },
    ],
    [
      'through a fragment',
      () => {
        const fragment = document.createDocumentFragment();
        fragment.append($('dialog'));
        section().append(fragment);
      },
    ],
  ])('%s, its toast keeps focus', async (_, move) => {
    render(dialog('dialog', region('inner')));
    await settle();
    await open('dialog');
    const toast = await focusToast('inner');
    move();
    await settle(150);
    expect(document.activeElement).toBe(toast);
  });

  it('later, the dialog itself has focus, not its first button', async () => {
    render(dialog('dialog', region('inner')));
    await settle();
    await open('dialog');
    await focusToast('inner');
    const host = $('dialog');
    host.remove();
    await settle();
    section().append(host);
    await settle(150);
    expect(document.activeElement).toBe(host.firstElementChild);
  });
});

describe('the region of the page and a dialog with its own, moved together', () => {
  const inner = dialog('dialog', region('inner'));
  it.each([
    ['first', region('page') + inner],
    ['last', inner + region('page')],
  ])('the page has its %s: the same toast keeps focus', async (_, html) => {
    render(html);
    await settle();
    await open('dialog');
    const toast = await focusToast('inner');
    document.body.append(document.querySelector('main')!);
    await settle(150);
    expect(document.activeElement).toBe(toast);
    expect(document.querySelectorAll('[data-element="Toast"]')).toHaveLength(1);
  });

  it('a dialog that waits under a popover has no toasts until it is back', async () => {
    render(region('page') + inner + popover);
    document.querySelector('section')!.append($('pop'));
    await settle();
    await open('dialog');
    await open('pop');
    queue.add({ title: 'Saved', duration: null });
    await settle();
    const count = (id: string) =>
      $(id).querySelectorAll(':popover-open [data-element="Toast"]').length;
    expect([count('page'), count('inner')]).toEqual([0, 1]);
    document.body.append(document.querySelector('main')!);
    await settle(150);
    expect([count('page'), count('inner')]).toEqual([1, 0]);
    ($('pop') as unknown as { isOpen: boolean }).isOpen = false;
    await settle(150);
    expect([count('page'), count('inner')]).toEqual([0, 1]);
  });
});

describe('beside a modal popover, moved together', () => {
  it.each([
    ['before', region('page') + popover],
    ['after', popover + region('page')],
  ])('%s it, its toast keeps focus', async (_, html) => {
    render(html);
    await settle();
    await open('pop');
    const toast = await focusToast('page');
    document.body.append(document.querySelector('main')!);
    await settle(150);
    expect(document.activeElement).toBe(toast);
  });
});
