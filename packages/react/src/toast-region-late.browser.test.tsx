/**
 * A ToastRegion that has a toast before its element is in the page (#762), as
 * React renders it into a `<div>` that the app appends later, or in an effect,
 * as portals do. It is shown as it arrives.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePopover } from './popover';
import { useToastRegion, useToastRegionState } from './toast-region';

let queue: ToastQueue;
let root: Root | undefined;
let box: HTMLElement;

function Region() {
  const region = useToastRegion({ queue });
  const toasts = useToastRegionState(region, (state) => state.toasts);
  return (
    <div
      {...region.parts.root}
      className="region"
      style={{ inset: 'auto 0 0 auto', margin: 0 }}
    >
      {toasts.map(({ id, title }) => (
        <div key={id} {...region.getItemProps('toast', id)}>
          <strong {...region.getItemProps('toastTitle', id)}>{title}</strong>
          <button {...region.getItemProps('toastClose', id)}>×</button>
        </div>
      ))}
    </div>
  );
}

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const region = () => document.querySelector<HTMLElement>('.region')!;
const isShown = () =>
  region().matches(':popover-open') && region().offsetHeight > 0;
const read = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] > * > *')].map(
    (each) => each.textContent,
  );
/** Renders into an element that isn't in the page. */
function render(node: ReactNode) {
  box = document.createElement('main');
  root = createRoot(box);
  flushSync(() => root!.render(node));
}

beforeEach(() => {
  queue = createToastQueue();
});
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe.each([
  ['', (node: ReactNode) => node],
  [' in Strict Mode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
])('a region%s', (_, wrap) => {
  it('is shown as its element joins the page, and says its toast once', async () => {
    render(wrap(<Region />));
    queue.add({ title: 'Saved', duration: null });
    await settle(200);
    document.body.append(box);
    // Before the page is drawn.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(isShown()).toBe(true);
    await vi.waitFor(() => expect(read()).toEqual(['Saved']));
    queue.add({ title: 'Sent', duration: null });
    await vi.waitFor(() => expect(read()).toEqual(['Saved', 'Sent']));
    expect(isShown()).toBe(true);
  });

  it('in a portal whose element the app appends in an effect', async () => {
    queue.add({ title: 'Saved', duration: null });
    function Portal({ children }: { readonly children: ReactNode }) {
      const [target] = useState(() => document.createElement('section'));
      useEffect(() => {
        document.body.append(target);
        return () => target.remove();
      }, [target]);
      return createPortal(children, target);
    }
    render(
      wrap(
        <Portal>
          <Region />
        </Portal>,
      ),
    );
    await settle();
    expect(isShown()).toBe(true);
    await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  });
});

it('one that arrives and is moved then is shown again', async () => {
  render(<Region />);
  queue.add({ title: 'Saved', duration: null });
  await settle();
  document.body.append(box);
  await settle();
  document.body.append(box);
  await settle();
  expect(isShown()).toBe(true);
});

it('arrives above an open popover, and takes no focus', async () => {
  function Pop() {
    const { parts } = usePopover({ defaultOpen: true, isNonModal: true });
    return (
      <div
        {...parts.root}
        aria-label="Pop"
        style={{ position: 'fixed', inset: 0, margin: 0, width: '100%' }}
      >
        <button id="in">In</button>
      </div>
    );
  }
  const other = createRoot(
    document.body.appendChild(document.createElement('div')),
  );
  flushSync(() => other.render(<Pop />));
  await settle();
  const button = document.querySelector<HTMLElement>('#in')!;
  button.focus();
  render(<Region />);
  queue.add({ title: 'Saved', duration: null });
  await settle();
  document.body.append(box);
  await settle();
  const title = document.querySelector('strong')!;
  const { left, top } = title.getBoundingClientRect();
  expect(document.elementFromPoint(left + 2, top + 2)).toBe(title);
  expect(document.activeElement).toBe(button);
  await keyboard.press('F8');
  expect(region().contains(document.activeElement)).toBe(true);
  other.unmount();
});

it("a toast's time starts, and it is said, once somebody can see it", async () => {
  render(<Region />);
  queue.add({ title: 'Saved', duration: 400 });
  await settle(700);
  expect(queue.toasts()).toHaveLength(1);
  expect(read()).toEqual([]);
  document.body.append(box);
  await settle(200);
  expect(isShown()).toBe(true);
  expect(read()).toEqual(['Saved']);
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
});

it('one that leaves the page for a while keeps the time left', async () => {
  render(<Region />);
  document.body.append(box);
  queue.add({ title: 'Saved', duration: 700 });
  await settle(200);
  box.remove();
  await settle(900);
  expect(queue.toasts()).toHaveLength(1);
  document.body.append(box);
  await settle();
  expect(isShown()).toBe(true);
  expect(read()).toEqual(['Saved']);
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
});

it('one that never arrives leaves nothing, and neither does an idle one', async () => {
  const observe = vi.spyOn(MutationObserver.prototype, 'observe');
  const stop = vi.spyOn(MutationObserver.prototype, 'disconnect');
  const watching = () =>
    new Set(
      observe.mock.contexts.filter(
        (each, at) =>
          observe.mock.calls[at]![0] === document &&
          !stop.mock.contexts.includes(each),
      ),
    ).size;
  render(<Region />);
  await settle();
  expect(watching()).toBe(0);
  const id = queue.add({ title: 'Saved', duration: null });
  await settle();
  expect(watching()).toBeGreaterThan(0);
  queue.close(id);
  await settle();
  expect(watching()).toBe(0);
  queue.add({ title: 'Sent', duration: null });
  await settle();
  root!.unmount();
  root = undefined;
  await settle();
  expect(watching()).toBe(0);
});

it('knows of a modal dialog that opens after it has arrived', async () => {
  render(<Region />);
  queue.add({ title: 'Saved', duration: 500 });
  await settle();
  document.body.append(box);
  await settle();
  // Under a modal dialog nobody reaches the toast, so its time stands still.
  const dialog = document.body.appendChild(document.createElement('dialog'));
  dialog.showModal();
  await settle(700);
  expect(queue.toasts()).toHaveLength(1);
  dialog.close();
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
});

it('a region in the page shows the toasts while the later one is out of it', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const here = createRoot(
    document.body.appendChild(document.createElement('div')),
  );
  flushSync(() => here.render(<Region />));
  render(<Region />);
  queue.add({ title: 'Saved', duration: null });
  await settle();
  expect(isShown()).toBe(true);
  expect(document.querySelectorAll('strong')).toHaveLength(1);
  document.body.append(box);
  await settle();
  // The last one mounted has them, as before.
  const [first, last] = document.querySelectorAll('.region');
  expect([
    first!.matches(':popover-open'),
    last!.matches(':popover-open'),
  ]).toEqual([false, true]);
  // While that one is out of the page again, the other has them.
  box.remove();
  await settle();
  expect(first!.matches(':popover-open')).toBe(true);
  expect(document.querySelectorAll('strong')).toHaveLength(1);
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  here.unmount();
});
