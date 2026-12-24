import { destroyAnnouncer } from '@uniaria/core/dom';
import { createToastQueue } from '@uniaria/core/toast-region';
import type { Toast, ToastQueue } from '@uniaria/core/toast-region';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './toast-region';
import type { UniToastRegionElement } from './toast-region';

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  warn.mockRestore();
});

/** The warnings of the toast region so far. */
const warnings = () =>
  warn.mock.calls
    .map(([message]: readonly unknown[]) => String(message))
    .filter((message: string) => message.includes('toast-region:'));

/** A region that draws each toast's title, and its close button. */
function region({
  queue,
  attributes = '',
  parent = document.body,
  hasTitle = true,
}: {
  readonly queue?: ToastQueue;
  readonly attributes?: string;
  readonly parent?: ParentNode;
  readonly hasTitle?: boolean;
} = {}): UniToastRegionElement {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-toast-region ${attributes}>
      <div data-uni="toast-region" style="inset: auto 0 0 auto; margin: 0"></div>
    </uni-toast-region>`;
  const host = container.querySelector('uni-toast-region')!;
  const root = host.firstElementChild!;
  host.addEventListener('toastschange', (event) => {
    const toasts = (event as CustomEvent<readonly Toast[]>).detail;
    root.innerHTML = toasts
      .map(
        ({ id, title, action }) => `
          <div data-element="Toast" data-key="${id}">
            ${hasTitle ? `<strong data-element="ToastTitle" data-key="${id}">${title}</strong>` : title}
            ${action ? `<button data-element="ToastAction" data-key="${id}">${action.label}</button>` : ''}
            <button data-element="ToastClose" data-key="${id}">×</button>
          </div>`,
      )
      .join('');
  });
  if (queue) host.queue = queue;
  parent.append(container);
  return host;
}

const titles = (host: Element) =>
  [...host.querySelectorAll('[data-element="ToastTitle"]')].map(
    ({ textContent }) => textContent,
  );

/** Something to move the pointer to, `x` pixels right of `element`'s center. */
function beside(element: Element, x: number): Element {
  const { left, top, width, height } = element.getBoundingClientRect();
  const spot = document.createElement('div');
  spot.style.cssText = `position: fixed; pointer-events: none; width: 2px; height: 2px; left: ${left + width / 2 + x - 1}px; top: ${top + height / 2 - 1}px`;
  document.body.append(spot);
  return spot;
}

/** Past the timers and frames a change sets off. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

describe('attributes', () => {
  it('shortcut="none" is no shortcut; without the attribute it is F8 again', async () => {
    const queue = createToastQueue();
    const host = region({ queue, attributes: 'shortcut="none"' });
    expect(host.shortcut).toBe(null);
    queue.add({ title: 'Saved' });
    await settle();
    const root = host.firstElementChild!;
    // Keys reach the test's frame only while it has focus.
    const before = document.createElement('button');
    document.body.append(before);
    before.focus();
    expect(root.hasAttribute('aria-keyshortcuts')).toBe(false);
    await keyboard.press('F8');
    expect(document.activeElement).toBe(before);
    host.removeAttribute('shortcut');
    await settle();
    expect(root.getAttribute('aria-keyshortcuts')).toBe('F8');
    await keyboard.press('F8');
    expect(document.activeElement).toBe(root.firstElementChild);
  });
});

describe('the live regions', () => {
  it('are on the page before the first toast', async () => {
    destroyAnnouncer();
    const liveRegions = () =>
      document.querySelectorAll('[data-uni-live-announcer] [aria-live]');
    expect(liveRegions()).toHaveLength(0);
    region({ queue: createToastQueue() });
    await settle();
    expect(liveRegions()).toHaveLength(2);
  });
});

it('a toast that closes in a tab nobody looks at leaves', async () => {
  // Such a tab gets no frames, and its animations don't finish (#543).
  const queue = createToastQueue();
  const host = region({ queue });
  const id = queue.add({ title: 'Saved', duration: null });
  await settle();
  const style = document.createElement('style');
  style.textContent = `[data-element="Toast"] { transition: opacity 60s }
    [data-exiting] { opacity: 0 }`;
  document.body.append(style);
  const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
  const isHidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  try {
    expect(titles(host)).toEqual(['Saved']);
    queue.close(id);
    await vi.waitFor(() => expect(titles(host)).toEqual([]));
  } finally {
    frames.mockRestore();
    isHidden.mockRestore();
  }
});

describe('swiping', () => {
  it('takes its directions as JSON', async () => {
    const queue = createToastQueue();
    const host = region({ queue, attributes: `swipe-directions='["up"]'` });
    expect(host.swipeDirections).toEqual(['up']);
    queue.add({ title: 'Saved' });
    await settle();
    const toast = host.querySelector<HTMLElement>('[data-element="Toast"]')!;
    expect(toast.style.touchAction).toBe('pan-x pinch-zoom');
    host.setAttribute('swipe-directions', '[]');
    await settle();
    expect(toast.style.touchAction).toBe('');
  });

  it('a toast that closes under the pointer leaves from there, and the next one starts at rest', async () => {
    const queue = createToastQueue();
    const host = region({ queue });
    const id = queue.add({ title: 'Saved', duration: null });
    await settle();
    const toast = host.querySelector<HTMLElement>('[data-element="Toast"]')!;
    toast.style.cssText += '; width: 200px; user-select: none';
    toast.style.transition = 'opacity 60ms';
    const style = document.createElement('style');
    style.textContent = '[data-exiting] { opacity: 0 }';
    document.body.append(style);
    const to = beside(toast, 40);
    await pointer.down(toast);
    await pointer.move(to);
    expect(toast.hasAttribute('data-swiping')).toBe(true);
    queue.close(id);
    await vi.waitFor(() =>
      expect(toast.hasAttribute('data-exiting')).toBe(true),
    );
    expect(toast.hasAttribute('data-swiping')).toBe(false);
    expect(toast.hasAttribute('data-swipe')).toBe(false);
    expect(
      Math.round(parseFloat(toast.style.getPropertyValue('--swipe-x'))),
    ).toBe(40);
    await vi.waitFor(() => expect(titles(host)).toEqual([]));
    await pointer.up();
    await pointer.moveOutside(document.body);
    queue.add({ id, title: 'Next', duration: 200 });
    await settle();
    const next = host.querySelector<HTMLElement>('[data-element="Toast"]')!;
    expect(next.style.getPropertyValue('--swipe-x')).toBe('');
    await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0));
  });
});

describe('stacks', () => {
  it('`stacked` measures the toasts, and leaves nothing behind without it', async () => {
    const queue = createToastQueue();
    const host = region({ queue, attributes: 'stacked' });
    expect(host.isStacked).toBe(true);
    queue.add({ title: 'First' });
    queue.add({ title: 'Second' });
    await settle();
    const root = host.firstElementChild as HTMLElement;
    const [second, first] = [
      ...host.querySelectorAll<HTMLElement>('[data-element="Toast"]'),
    ];
    const height = (element: HTMLElement) =>
      parseFloat(element.style.getPropertyValue('--toast-height'));
    expect(height(second!)).toBeCloseTo(
      second!.getBoundingClientRect().height,
      1,
    );
    expect(parseFloat(first!.style.getPropertyValue('--toast-offset'))).toBe(
      height(second!),
    );
    host.removeAttribute('stacked');
    await settle();
    expect(first!.getAttribute('style')).not.toMatch(
      /--toast-(index|offset|height)/,
    );
    expect(root.getAttribute('style') ?? '').not.toContain('--');
  });
});

describe('the queue', () => {
  it('another one replaces the toasts, and the first keeps its own', async () => {
    const first = createToastQueue();
    const second = createToastQueue();
    first.add({ title: 'First' });
    second.add({ title: 'Second' });
    const host = region({ queue: first });
    await settle();
    expect(titles(host)).toEqual(['First']);
    host.queue = second;
    await settle();
    expect(titles(host)).toEqual(['Second']);
    first.add({ title: 'Unseen' });
    await settle();
    expect(titles(host)).toEqual(['Second']);
    expect(first.toasts()).toHaveLength(2);
  });

  it('a region that leaves the page and comes back shows them again', async () => {
    const queue = createToastQueue();
    const host = region({ queue });
    queue.add({ title: 'Saved', duration: 250 });
    await settle();
    const { parentElement } = host;
    parentElement!.remove();
    // Nobody can see it, so its time stands still.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(queue.toasts()).toHaveLength(1);
    document.body.append(parentElement!);
    await settle();
    expect(titles(host)).toEqual(['Saved']);
    expect(host.firstElementChild!.matches(':popover-open')).toBe(true);
    await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0));
  });

  it('the page region takes over when a dialog leaves the page with its own', async () => {
    const queue = createToastQueue();
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    const inPage = region({ queue });
    const inDialog = region({ queue, parent: dialog });
    dialog.showModal();
    queue.add({ title: 'Saved' });
    await settle();
    expect([titles(inPage), titles(inDialog)]).toEqual([[], ['Saved']]);
    // Its region stops with it, so only the page's one tells.
    dialog.remove();
    await settle();
    expect(titles(inPage)).toEqual(['Saved']);
    expect(inPage.firstElementChild!.matches(':popover-open')).toBe(true);
    expect(warnings()).toEqual([]);
  });

  it('an action keeps pending when its dialog leaves the page, then closes its toast', async () => {
    const queue = createToastQueue();
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    const inPage = region({ queue });
    const inDialog = region({ queue, parent: dialog });
    dialog.showModal();
    let finish!: () => void;
    const onAction = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    queue.add({ title: 'Deleted', action: { label: 'Undo', onAction } });
    await settle();
    const undo = (host: Element) =>
      host.querySelector<HTMLElement>('[data-element="ToastAction"]')!;
    await pointer.click(undo(inDialog));
    dialog.remove();
    await settle();
    expect(titles(inPage)).toEqual(['Deleted']);
    expect(undo(inPage).getAttribute('aria-busy')).toBe('true');
    await pointer.click(undo(inPage));
    expect(onAction).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => expect(queue.toasts()).toEqual([]));
    await vi.waitFor(() => expect(titles(inPage)).toEqual([]));
  });

  it('an action that fails after its dialog left warns once and keeps its toast', async () => {
    const queue = createToastQueue();
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    const inPage = region({ queue });
    const inDialog = region({ queue, parent: dialog });
    dialog.showModal();
    let fail!: (reason: Error) => void;
    const onAction = () => new Promise<void>((_, reject) => (fail = reject));
    queue.add({ title: 'Deleted', action: { label: 'Undo', onAction } });
    await settle();
    await pointer.click(
      inDialog.querySelector<HTMLElement>('[data-element="ToastAction"]')!,
    );
    dialog.remove();
    await settle();
    fail(new Error('Offline'));
    await settle();
    expect(titles(inPage)).toEqual(['Deleted']);
    expect(inPage.querySelector('[data-element="ToastAction"]')!.ariaBusy).toBe(
      null,
    );
    const failures = warn.mock.calls.filter(([message]: readonly unknown[]) =>
      String(message).includes('Offline'),
    );
    expect(failures).toHaveLength(1);
  });

  it('a nested dialog without a region leaves the toasts to the page, inert', async () => {
    const queue = createToastQueue();
    const [outer, inner] = [1, 2].map(() => {
      const dialog = document.createElement('dialog');
      document.body.append(dialog);
      return dialog;
    });
    const inPage = region({ queue });
    const inOuter = region({ queue, parent: outer! });
    outer!.showModal();
    queue.add({ title: 'Saved' });
    await settle();
    expect(titles(inOuter)).toEqual(['Saved']);
    inner!.showModal();
    await settle();
    expect([titles(inPage), titles(inOuter)]).toEqual([['Saved'], []]);
    expect(inPage.instance!.getState().isPaused).toBe(true);
    inner!.close();
    await settle();
    expect([titles(inPage), titles(inOuter)]).toEqual([[], ['Saved']]);
  });
});

describe('time', () => {
  it('a toast updated under the pointer starts again once it leaves', async () => {
    const queue = createToastQueue();
    const host = region({ queue });
    const id = queue.add({ title: 'Uploading…', duration: null });
    await settle();
    await pointer.move(host.querySelector('strong')!);
    queue.update(id, { title: 'Uploaded', duration: 100 });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(titles(host)).toEqual(['Uploaded']);
    const away = document.createElement('div');
    away.style.cssText = 'position: fixed; inset: 0 auto auto 0; padding: 9px';
    document.body.append(away);
    await pointer.move(away);
    await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0));
  });
});

describe('development warnings', () => {
  it('a region with no queue, and one with no root', async () => {
    region();
    const bare = document.createElement('uni-toast-region');
    bare.queue = createToastQueue();
    document.body.append(bare);
    await settle();
    expect(warnings()).toEqual([
      expect.stringContaining('it has no queue'),
      expect.stringContaining('it has no root part'),
    ]);
  });

  it('a toast with no title part, once', async () => {
    const queue = createToastQueue();
    region({ queue, hasTitle: false });
    queue.add({ title: 'A' });
    queue.add({ title: 'B' });
    await settle();
    expect(warnings()).toEqual([expect.stringContaining('no toastTitle part')]);
  });

  it('two regions outside every dialog with one queue, and none with two', async () => {
    const queue = createToastQueue();
    region({ queue });
    region({ queue: createToastQueue() });
    await settle();
    expect(warnings()).toEqual([]);
    const last = region({ queue });
    await settle();
    expect(warnings()).toEqual([
      expect.stringContaining('two regions outside every dialog'),
    ]);
    queue.add({ title: 'Saved' });
    await settle();
    expect(titles(last)).toEqual(['Saved']);
  });

  it('a toast under a modal dialog that has no region, once', async () => {
    const queue = createToastQueue();
    region({ queue });
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    dialog.showModal();
    queue.add({ title: 'A' });
    await settle();
    dialog.close();
    await settle();
    dialog.showModal();
    await settle();
    expect(warnings()).toEqual([
      expect.stringContaining('inside the dialog too'),
    ]);
  });
});
