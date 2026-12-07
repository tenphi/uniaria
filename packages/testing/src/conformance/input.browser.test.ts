/**
 * The runner's real input where scenarios can't pin it down: timing that
 * depends on when each browser's command returns, targets the page shows
 * only through a shadow root, and what a touch leaves for the next
 * scenario.
 */

import { modalityTracker } from '@uniaria/core/dom';
import { afterEach, expect, test } from 'vitest';

import {
  isTouchSupported,
  pointer,
  releaseInput,
  touch,
  wheelArrival,
} from './input';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

test('pointer presses an element inside shadow roots, not one like it in the page', async () => {
  document.body.innerHTML = '<p><button type="button">Page</button></p>';
  const outer = document.createElement('div');
  document.body.append(outer);
  const outerRoot = outer.attachShadow({ mode: 'open' });
  outerRoot.innerHTML = '<button type="button">Outer</button><div></div>';
  const inner = outerRoot.querySelector('div')!;
  const innerRoot = inner.attachShadow({ mode: 'open' });
  innerRoot.innerHTML = '<span></span><button type="button">Inner</button>';
  const clicked: string[] = [];
  document.addEventListener('click', (event) => {
    clicked.push((event.composedPath()[0] as Element).textContent ?? '');
  });

  await pointer.click(outerRoot.querySelector('button')!);
  await pointer.click(innerRoot.querySelector('button')!);
  expect(clicked).toEqual(['Outer', 'Inner']);
});

test('pointer.wheel resolves in a task after its event, once every listener has it', async () => {
  // Firefox's wheel command can return before the event: then resolving in
  // the runner's capture listener let a scenario go on in the microtasks
  // after it, before its own listeners had the event. The wheel is
  // dispatched from script because a real one can't be made to come after
  // the command in the other browsers.
  let isResolved = false;
  const arrival = wheelArrival().then(() => {
    isResolved = true;
  });
  document.body.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
  await Promise.resolve();
  expect(isResolved).toBe(false);
  await arrival;
  expect(isResolved).toBe(true);
});

test('after a touch, releaseInput waits until the page takes the mouse for a mouse', async (context) => {
  if (!(await isTouchSupported())) context.skip('touch is Chromium only');
  // In a fast run, the next scenario's mouse came while the page still took
  // it for the one iOS emulates after a touch, and hovered nothing.
  document.body.innerHTML = '<button type="button">Tap</button>';
  const tracker = modalityTracker(window);
  await touch.tap(document.querySelector('button')!);
  // Not checked here: on a loaded machine the moment can pass before the
  // tap's command returns, and then there is nothing to wait for.
  await releaseInput();
  expect(tracker.isEmulatingMouse()).toBe(false);
});
