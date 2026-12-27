/**
 * ToastRegion in React, its toasts rendered from its state as its docs page
 * does (ToastRegion spec, Public state). The conformance suite mounts it
 * without StrictMode, which starts a component, stops it and starts it again:
 * the queue must keep its toasts, their time and one announcement over that.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useToastRegion, useToastRegionState } from './toast-region';

let renders = 0;

function Toasts({ queue }: { readonly queue: ToastQueue }) {
  const region = useToastRegion({ queue });
  const toasts = useToastRegionState(region, (state) => state.toasts);
  renders++;
  return (
    <div {...region.parts.root}>
      {toasts.map(({ id, title }) => (
        <div key={id} {...region.getItemProps('toast', id)}>
          <strong {...region.getItemProps('toastTitle', id)}>{title}</strong>
          <button {...region.getItemProps('toastClose', id)}>×</button>
        </div>
      ))}
    </div>
  );
}

let root: Root | undefined;

function render(node: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(node));
  return container;
}

// The mouse rests where the file before left it, and a toast under it waits.
beforeEach(async () => {
  const corner = document.createElement('div');
  corner.style.cssText = 'position: fixed; inset: 0 auto auto 0; padding: 2px';
  document.body.append(corner);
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

const titles = (container: ParentNode) =>
  [...container.querySelectorAll('strong')].map((each) => each.textContent);
/** What the live regions hold, each message once per announcement. */
const read = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] > * > *')].map(
    (each) => each.textContent,
  );
const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

describe('in StrictMode', () => {
  it('shows what the queue already had, once, and warns about nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const queue = createToastQueue();
    queue.add({ title: 'Saved', duration: 400 });
    const container = render(
      <StrictMode>
        <Toasts queue={queue} />
      </StrictMode>,
    );
    await settle();
    expect(titles(container)).toEqual(['Saved']);
    // A live region that just joined the page speaks a moment later.
    await vi.waitFor(() => expect(read()).toEqual(['Saved']));
    expect(container.querySelector('[popover]')!.matches(':popover-open')).toBe(
      true,
    );
    await vi.waitFor(() => expect(titles(container)).toEqual([]));
    expect(queue.toasts()).toEqual([]);
    expect(read()).toEqual(['Saved']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('a region that unmounts leaves its toasts to the next one', async () => {
    const queue = createToastQueue();
    let setKey!: (key: number) => void;
    function App() {
      const [key, set] = useState(0);
      setKey = set;
      return <Toasts key={key} queue={queue} />;
    }
    const container = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    queue.add({ title: 'Saved', duration: null });
    await vi.waitFor(() => expect(titles(container)).toEqual(['Saved']));
    flushSync(() => setKey(1));
    await vi.waitFor(() => expect(titles(container)).toEqual(['Saved']));
    expect(queue.toasts()).toHaveLength(1);
  });
});

it('renders once for each toast that comes or goes, and for nothing else', async () => {
  const queue = createToastQueue();
  const container = render(<Toasts queue={queue} />);
  renders = 0;
  queue.add({ title: 'Saved', duration: null });
  await settle();
  expect(renders).toBe(1);
  await pointer.move(container.querySelector('strong')!);
  await settle();
  expect(renders).toBe(1);
  await pointer.click(container.querySelector('button')!);
  await vi.waitFor(() => expect(titles(container)).toEqual([]));
  await settle();
  expect(renders).toBe(2);
});
