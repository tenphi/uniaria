/**
 * The runner's real input where scenarios can't pin it down: timing that
 * depends on when each browser's command returns, targets the page shows
 * only through a shadow root, and what a touch leaves for the next
 * scenario.
 */

import { modalityTracker } from '@uniaria/core/dom';
import { afterEach, expect, test, vi } from 'vitest';
import { commands, server } from 'vitest/browser';

import {
  deliverKeyDown,
  isTouchSupported,
  keyboard,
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

test('pointer finds its element when a live region goes before it meanwhile', async () => {
  // The announcer prepends its container on a page's first announcement,
  // such as a toast's as the pointer goes to it.
  document.body.innerHTML =
    '<p><button type="button">First</button></p><p><button type="button">Second</button></p>';
  const clicked: string[] = [];
  document.addEventListener('click', (event) => {
    clicked.push((event.target as Element).textContent ?? '');
  });

  const click = pointer.click(document.querySelectorAll('button')[1]!);
  document.body.prepend(document.createElement('div'));
  await click;
  expect(clicked).toEqual(['Second']);
});

test('pointer.move resolves once the mouse is there, also from a place next to it', async () => {
  // The mouse goes in two steps. Taken for the last one, the first let the
  // next input go before the second.
  const spots = [100, 103, 104, 112, 180].map((left) => {
    const spot = document.createElement('div');
    spot.style.cssText = `position:fixed;top:50px;left:${left}px;width:20px;height:20px`;
    document.body.append(spot);
    return spot;
  });
  let last = 0;
  const hear = (event: PointerEvent) => {
    last = event.clientX;
  };
  window.addEventListener('pointermove', hear);
  try {
    for (const index of [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 0]) {
      await pointer.move(spots[index]!);
      const { left, width } = spots[index]!.getBoundingClientRect();
      expect(last).toBe(left + width / 2);
    }
  } finally {
    window.removeEventListener('pointermove', hear);
  }
});

test('keyboard.type presses a key for each character', async () => {
  document.body.innerHTML = '<input />';
  const input = document.querySelector('input')!;
  const keys: string[] = [];
  for (const type of ['keydown', 'keyup'] as const) {
    input.addEventListener(type, ({ code }) => keys.push(`${type} ${code}`));
  }
  input.focus();
  await keyboard.type('a 1');
  expect(input.value).toBe('a 1');
  expect(keys).toEqual(
    ['KeyA', 'Space', 'Digit1'].flatMap((code) => [
      `keydown ${code}`,
      `keyup ${code}`,
    ]),
  );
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

test('a key the page around the test got is sent again, and does nothing there', async () => {
  // WebKit can send the first key of a file to the page around it (#105,
  // #538). Dispatched from script, because it can't be made to happen.
  const heard: string[] = [];
  const outer = (event: KeyboardEvent) => heard.push(`outer ${event.type}`);
  const own = (event: KeyboardEvent) => heard.push(`own ${event.type}`);
  const dispatch = (target: Document, type: string) =>
    target.body.dispatchEvent(
      new KeyboardEvent(type, { key: 'a', bubbles: true, cancelable: true }),
    );
  const around = window.parent.document;
  for (const type of ['keydown', 'keyup'] as const) {
    around.addEventListener(type, outer);
    document.addEventListener(type, own);
  }
  let sends = 0;
  try {
    await deliverKeyDown(
      document,
      async () => {
        sends++;
        dispatch(sends < 3 ? around : document, 'keydown');
      },
      async () => {
        dispatch(around, 'keyup');
      },
    );
    expect(sends).toBe(3);
    expect(heard).toEqual(['own keydown']);
    // Later keys of that page are its own again.
    dispatch(around, 'keydown');
    expect(heard).toEqual(['own keydown', 'outer keydown']);
  } finally {
    for (const type of ['keydown', 'keyup'] as const) {
      around.removeEventListener(type, outer);
      document.removeEventListener(type, own);
    }
  }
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

test('a key reaches the page right after focus has left it and come back', async () => {
  // While the page is busy, WebKit sent one Escape in five to the page around:
  // the dialog stayed open. So the first key after the way back is watched for
  // there, as the first key of all is.
  const around = window.parent;
  const outside = around.document.body.appendChild(
    around.document.createElement('button'),
  );
  const listen = vi.spyOn(around, 'addEventListener');
  const isWatched = () =>
    listen.mock.calls.some(([type]) => type === 'keydown');
  try {
    for (let times = 0; times < 6; times += 1) {
      document.body.innerHTML =
        '<dialog aria-label="Delete file"><button type="button">Delete</button></dialog>';
      const dialog = document.querySelector('dialog')!;
      dialog.showModal();
      await keyboard.press('Shift');
      outside.focus();
      await expect.poll(() => document.hasFocus()).toBe(false);
      // Until the browser has heard that focus left.
      await new Promise((resolve) => setTimeout(resolve, 60));
      listen.mockClear();
      dialog.querySelector('button')!.focus();
      const press = keyboard.press('Escape');
      setTimeout(() => {
        const start = performance.now();
        while (performance.now() - start < 150);
      });
      await press;
      await expect.poll(() => dialog.open).toBe(false);
      expect(isWatched()).toBe(true);
    }
  } finally {
    listen.mockRestore();
    outside.remove();
  }
});

test('releaseInput takes the mouse off what is next to come under it', async () => {
  // The next test often puts its own element in the same place. WebKit then
  // reported a hover nobody made, and a tooltip opened (#505).
  const PLACE =
    '<button type="button" style="position: fixed; left: 100px; top: 100px">Here</button>';
  document.body.innerHTML = PLACE;
  await pointer.move(document.querySelector('button')!);
  expect(document.querySelector('button:hover')).not.toBeNull();
  await releaseInput();
  document.body.innerHTML = PLACE;
  const heard: string[] = [];
  const next = document.querySelector('button')!;
  for (const type of ['pointerover', 'pointermove', 'mouseover']) {
    next.addEventListener(type, () => heard.push(type));
  }
  // A page looks for what is under the mouse again as it renders.
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(heard).toEqual([]);
  expect(document.querySelector('button:hover')).toBeNull();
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

// A click was a press command, then a release command sent from this page
// once the press returned. On a loaded runner the round trip between them
// lasted long enough to count as a hold, and a stepper repeated (#443). Here
// the page is kept busy, as a loaded runner does: by the press itself, or by
// a task it queues. A release sent after the press waits for that, one sent
// with the press doesn't. The events' `timeStamp` is when the browser took
// the input, not when the page got around to it.
test.for([
  ['pointer.click', 'the press', 'pointerdown', 'pointerup', pointer.click],
  ['pointer.click', 'a task', 'pointerdown', 'pointerup', pointer.click],
  ['touch.tap', 'the press', 'touchstart', 'touchend', touch.tap],
  ['touch.tap', 'a task', 'touchstart', 'touchend', touch.tap],
] as const)(
  '%s releases without waiting for a page that %s keeps busy',
  async ([name, cause, down, up, press], context) => {
    if (name === 'touch.tap' && !(await isTouchSupported())) {
      context.skip('touch is Chromium only');
    }
    if (cause === 'the press' && server.browser === 'firefox') {
      context.skip("Playwright's Firefox takes one input at a time");
    }
    const BUSY = 600;
    document.body.innerHTML = '<button type="button">Step</button>';
    const button = document.querySelector('button')!;
    const stamps: Record<string, number> = {};
    const keepBusy = () => {
      const end = performance.now() + BUSY;
      while (performance.now() < end) {
        // Keep the main thread busy.
      }
    };
    button.addEventListener(down, (event) => {
      stamps.down = event.timeStamp;
      if (cause === 'the press') keepBusy();
      else setTimeout(keepBusy);
    });
    button.addEventListener(up, (event) => {
      stamps.up = event.timeStamp;
    });

    await press(button);
    await expect.poll(() => stamps.up).toBeDefined();
    expect(stamps.up! - stamps.down!).toBeLessThan(BUSY / 2);
  },
);

test('pointer.down resolves once the page has the press, however late the command answers', async () => {
  // A stepper held for 250 ms had repeated, which takes 400: the command's
  // answer had taken the rest, on a runner serving eight WebKit pages.
  const LATE = 600;
  document.body.innerHTML = '<button type="button">Step</button>';
  const button = document.querySelector('button')!;
  const heard: string[] = [];
  let pressedAt = 0;
  for (const type of ['pointerdown', 'mousedown', 'focus']) {
    button.addEventListener(type, () => heard.push(type));
  }
  button.addEventListener('pointerdown', () => {
    pressedAt = performance.now();
  });
  const press = commands.uniPointerDown;
  const late = vi
    .spyOn(commands, 'uniPointerDown')
    .mockImplementation(async (...args) => {
      await press(...args);
      await new Promise((resolve) => setTimeout(resolve, LATE));
    });
  try {
    await pointer.down(button);
    expect(performance.now() - pressedAt).toBeLessThan(LATE / 2);
    // Every listener has it, and what the press does by default is done.
    expect(heard.slice(0, 2)).toEqual(['pointerdown', 'mousedown']);
  } finally {
    late.mockRestore();
  }
});
