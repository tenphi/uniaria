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

/**
 * Whether a press reached the page's `up` handler before a timer it started
 * on `down` fired, while the page stayed busy right after the press: a
 * runner that releases only once the page has heard back from the press
 * releases after the timer, as a loaded machine's runner does.
 */
async function isReleasedBeforeTimer(
  target: Element,
  down: string,
  up: string,
  press: () => Promise<void>,
): Promise<boolean> {
  const order: string[] = [];
  target.addEventListener(down, () => {
    order.push('down');
    setTimeout(() => order.push('timer'), 50);
    setTimeout(() => {
      const end = performance.now() + 300;
      while (performance.now() < end);
    });
  });
  target.addEventListener(up, () => order.push('up'));
  await press();
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(order).toContain('up');
  return order.indexOf('up') < order.indexOf('timer');
}

test('pointer.click releases the button without waiting for the page, so a busy page takes it for a click', async () => {
  // A held stepper repeats 400ms after the press, and a long press fires
  // after 500ms. The release used to wait for the press's command to
  // return to the page, so on a loaded runner a NumberField stepper
  // stepped twice for one click.
  document.body.innerHTML = '<button type="button">Step</button>';
  const button = document.querySelector('button')!;
  expect(
    await isReleasedBeforeTimer(button, 'pointerdown', 'pointerup', () =>
      pointer.click(button),
    ),
  ).toBe(true);
});

test('touch.tap lifts the finger without waiting for the page, so a busy page takes it for a tap', async (context) => {
  if (!(await isTouchSupported())) context.skip('touch is Chromium only');
  document.body.innerHTML = '<button type="button">Step</button>';
  const button = document.querySelector('button')!;
  expect(
    await isReleasedBeforeTimer(button, 'touchstart', 'touchend', () =>
      touch.tap(button),
    ),
  ).toBe(true);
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

test('after a native drag the browser left open, releaseInput lets the next press start with a pointerdown', async () => {
  // A drag over text that is already selected drags it. WebKit ends that
  // drag with `dragend` and no `pointerup` or `pointercancel`, so it still
  // takes the button for held: its next press came as a `pointermove`, and
  // the next scenario's press started nothing.
  document.body.innerHTML = `
    <span id="text" style="position: fixed; left: 100px; top: 200px; width: 40px; height: 20px">Width</span>
    <span id="mark" style="position: fixed; left: 139px; top: 209px; width: 2px; height: 2px; pointer-events: none"></span>`;
  const text = document.getElementById('text')!;
  const mark = document.getElementById('mark')!;
  for (let i = 0; i < 2; i++) {
    await pointer.down(text);
    await pointer.move(mark);
    await pointer.up();
  }
  await releaseInput();

  const pressed: string[] = [];
  const record = (event: PointerEvent) => {
    if (event.buttons !== 0) pressed.push(event.type);
  };
  document.addEventListener('pointerdown', record);
  document.addEventListener('pointermove', record);
  try {
    await pointer.down(text);
    await pointer.up();
  } finally {
    document.removeEventListener('pointerdown', record);
    document.removeEventListener('pointermove', record);
  }
  expect(pressed).toEqual(['pointerdown']);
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
