/**
 * A ToastRegion that is moved in the page while it shows a toast (#762): the
 * browser closes its popover, and it is shown again at once, above what is
 * open, with the toast's focus and time as they were.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import * as React from 'react';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDialog } from './dialog';
import { usePopover } from './popover';
import { useToastRegion, useToastRegionState } from './toast-region';

let queue: ToastQueue;
let root: Root | undefined;
let box: HTMLElement;

function Region({ id = 'region' }: { readonly id?: string }) {
  const region = useToastRegion({ queue });
  const toasts = useToastRegionState(region, (state) => state.toasts);
  return (
    <div
      {...region.parts.root}
      id={id}
      style={{ inset: 'auto 0 0 auto', margin: 0 }}
    >
      {toasts.map(({ id: key, title }) => (
        <div key={key} {...region.getItemProps('toast', key)}>
          <strong {...region.getItemProps('toastTitle', key)}>{title}</strong>
          <button {...region.getItemProps('toastClose', key)}>×</button>
        </div>
      ))}
    </div>
  );
}

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const isShown = (selector = '#region') => {
  const element = $(selector);
  return element.matches(':popover-open') && element.offsetHeight > 0;
};
const read = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] > * > *')].map(
    (each) => each.textContent,
  );
async function mount(node: ReactNode) {
  box = document.body.appendChild(document.createElement('main'));
  root = createRoot(box.appendChild(document.createElement('div')));
  flushSync(() => root!.render(node));
  await settle();
}
/** Takes the element out of the page and puts it back, in one task. */
const move = (element: Element = box.firstElementChild!) =>
  element.parentElement!.append(element);

beforeEach(async () => {
  queue = createToastQueue();
  const corner = document.body.appendChild(document.createElement('div'));
  corner.style.cssText = 'position: fixed; inset: 0 auto auto 0; padding: 2px';
  await pointer.move(corner);
  corner.remove();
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
  it('is shown again right after a move, and says its toast once', async () => {
    await mount(wrap(<Region />));
    queue.add({ title: 'Saved', duration: null });
    await vi.waitFor(() => expect(read()).toEqual(['Saved']));
    for (const time of [1, 2]) {
      move();
      // Before the page is drawn again.
      await Promise.resolve();
      expect([time, isShown()]).toEqual([time, true]);
      await settle();
    }
    queue.add({ title: 'Sent', duration: null });
    await vi.waitFor(() => expect(read()).toEqual(['Saved', 'Sent']));
    expect(isShown()).toBe(true);
  });

  it('goes with its last toast, moved or not', async () => {
    await mount(wrap(<Region />));
    const id = queue.add({ title: 'Saved', duration: null });
    await settle();
    move();
    await settle();
    queue.close(id);
    await vi.waitFor(() => expect($('#region').childElementCount).toBe(0));
    expect(isShown()).toBe(false);
    move();
    await settle();
    expect(isShown()).toBe(false);
  });
});

it("a toast's time goes on: a move neither starts it anew nor ends it", async () => {
  await mount(<Region />);
  const since = performance.now();
  queue.add({ title: 'Saved', duration: 900 });
  for (let time = 0; time < 3; time++) {
    await settle(200);
    move();
  }
  expect(queue.toasts()).toHaveLength(1);
  await vi.waitFor(() => expect(queue.toasts()).toHaveLength(0), {
    timeout: 3000,
  });
  const lasted = performance.now() - since;
  expect(lasted).toBeGreaterThan(850);
  // Anew after the last move it would be 1500 at least.
  expect(lasted).toBeLessThan(1400);
});

describe('focus', () => {
  it('goes back to the toast that had it, and then where it came from', async () => {
    await mount(
      <>
        <button id="before">Before</button>
        <Region />
      </>,
    );
    queue.add({ title: 'Saved', duration: null });
    await settle();
    $('#before').focus();
    await keyboard.press('F8');
    await settle();
    const toast = document.activeElement as HTMLElement;
    expect($('#region').contains(toast)).toBe(true);
    move($('#region'));
    await settle();
    expect(document.activeElement).toBe(toast);
    await keyboard.press('Escape');
    await settle();
    expect(document.activeElement).toBe($('#before'));
  });

  it('stays in a field that a person types in', async () => {
    await mount(<Region />);
    const field = document.body.appendChild(document.createElement('input'));
    queue.add({ title: 'Saved', duration: null });
    await settle();
    $('#region button').focus();
    field.focus();
    await settle();
    const seen: string[] = [];
    field.addEventListener('blur', () => seen.push('blur'));
    move();
    await settle();
    expect([document.activeElement, seen]).toEqual([field, []]);
  });

  it('holds a toast after a move, as before it', async () => {
    await mount(<Region />);
    queue.add({ title: 'Saved', duration: 400 });
    await settle();
    await keyboard.press('F8');
    move();
    await settle(700);
    expect(queue.toasts()).toHaveLength(1);
    expect($('#region').contains(document.activeElement)).toBe(true);
  });
});

describe('with something open', () => {
  function Pop() {
    const { parts } = usePopover({ defaultOpen: true, isNonModal: true });
    return (
      <div
        {...parts.root}
        id="pop"
        aria-label="Pop"
        style={{ position: 'fixed', inset: 0, margin: 0, width: '100%' }}
      >
        <button>In</button>
      </div>
    );
  }
  /** What is drawn on top where the toast is. */
  const onTop = () => {
    const { left, top } = $('#region strong').getBoundingClientRect();
    return document.elementFromPoint(left + 2, top + 2);
  };

  it('comes back above a popover', async () => {
    await mount(
      <>
        <Region />
        <Pop />
      </>,
    );
    queue.add({ title: 'Saved', duration: null });
    await settle();
    expect(onTop()).toBe($('#region strong'));
    move($('#region'));
    await settle();
    expect(onTop()).toBe($('#region strong'));
  });

  it('is shown again under an open modal dialog of the page', async () => {
    await mount(<Region />);
    queue.add({ title: 'Saved', duration: null });
    await settle();
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.innerHTML = '<button id="in">In</button>';
    dialog.showModal();
    await settle();
    move();
    await settle();
    expect(isShown()).toBe(true);
    expect(document.activeElement).toBe($('#in'));
    dialog.close();
    await settle();
    await pointer.click($('#region button'));
    await vi.waitFor(() => expect(queue.toasts()).toEqual([]));
  });

  it("a dialog's region is shown in the dialog again, as both are moved", async () => {
    function Both() {
      const { parts } = useDialog({ defaultOpen: true });
      return (
        <>
          <Region id="page" />
          <dialog {...parts.root} id="dialog" aria-label="Dialog">
            <button id="in">In</button>
            <Region id="inside" />
          </dialog>
        </>
      );
    }
    await mount(<Both />);
    queue.add({ title: 'Saved', duration: null });
    await vi.waitFor(() => expect(isShown('#inside')).toBe(true));
    move();
    await settle();
    expect($('#dialog').matches(':modal')).toBe(true);
    expect([isShown('#inside'), isShown('#page')]).toEqual([true, false]);
    expect(onTopOf('#inside')).toBe(true);
    await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  });
  const onTopOf = (selector: string) => {
    const title = $(`${selector} strong`);
    const { left, top } = title.getBoundingClientRect();
    return document.elementFromPoint(left + 2, top + 2) === title;
  };
});

it('a moved dialog that waits under a popover has no toasts until it is back', async () => {
  function Dialog() {
    const { parts } = useDialog({ defaultOpen: true });
    return (
      <dialog {...parts.root} aria-label="Dialog">
        <Region id="inner" />
      </dialog>
    );
  }
  let close!: () => void;
  function Pop() {
    const [isOpen, setOpen] = useState(true);
    close = () => flushSync(() => setOpen(false));
    const { parts } = usePopover({ isOpen, onOpenChange: setOpen });
    return (
      <div {...parts.root} aria-label="Pop">
        <button>In</button>
      </div>
    );
  }
  await mount(
    <>
      <Region id="page" />
      <Dialog />
    </>,
  );
  const other = createRoot(
    document.body.appendChild(document.createElement('div')),
  );
  flushSync(() => other.render(<Pop />));
  await settle();
  queue.add({ title: 'Saved', duration: null });
  await settle();
  const shown = () => ['#page', '#inner'].map((each) => isShown(each));
  expect(shown()).toEqual([false, true]);
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  move();
  await settle();
  expect(shown()).toEqual([true, false]);
  close();
  await settle();
  expect(shown()).toEqual([false, true]);
  other.unmount();
});

it('`moveBefore()` keeps it shown: nothing is done', async ({ skip }) => {
  if (!('moveBefore' in Element.prototype)) skip();
  await mount(<Region />);
  queue.add({ title: 'Saved', duration: null });
  await settle();
  const toggles: unknown[] = [];
  $('#region').addEventListener('beforetoggle', (event) =>
    toggles.push((event as ToggleEvent).newState),
  );
  const { parentElement } = $('#region');
  (
    parentElement as unknown as { moveBefore(a: Node, b: null): void }
  ).moveBefore($('#region'), null);
  await settle();
  expect([isShown(), toggles]).toEqual([true, []]);
});

it('watches the page only while it has a toast', async () => {
  const observe = vi.spyOn(MutationObserver.prototype, 'observe');
  const stop = vi.spyOn(MutationObserver.prototype, 'disconnect');
  /** The observers of the page, for moves and for modal dialogs. */
  const watching = () =>
    new Set(
      observe.mock.contexts.filter(
        (each, at) =>
          observe.mock.calls[at]![0] === document &&
          !stop.mock.contexts.includes(each),
      ),
    ).size;
  await mount(<Region />);
  expect(watching()).toBe(0);
  const id = queue.add({ title: 'Saved', duration: null });
  await settle();
  expect(watching()).toBeGreaterThan(0);
  queue.close(id);
  await settle();
  expect(watching()).toBe(0);
});

const { Activity } = React as unknown as {
  Activity?: React.FC<{ mode: 'visible' | 'hidden'; children: ReactNode }>;
};
it.skipIf(!Activity)('a hidden Activity that comes back shows it', async () => {
  const Mode = Activity!;
  let setMode!: (mode: 'visible' | 'hidden') => void;
  function App() {
    const [mode, set] = useState<'visible' | 'hidden'>('visible');
    setMode = set;
    return (
      <Mode mode={mode}>
        <Region />
      </Mode>
    );
  }
  await mount(<App />);
  queue.add({ title: 'Saved', duration: null });
  await vi.waitFor(() => expect(read()).toEqual(['Saved']));
  flushSync(() => setMode('hidden'));
  await settle();
  expect(isShown()).toBe(false);
  move();
  flushSync(() => setMode('visible'));
  await settle();
  expect(isShown()).toBe(true);
  move();
  await settle();
  expect(isShown()).toBe(true);
  expect(read()).toEqual(['Saved']);
});
