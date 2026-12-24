/**
 * `<uni-drawer>` where its conformance scenarios can't go: flicks and two
 * fingers, whose timing needs events of the test's own, a zoomed page,
 * reduced motion, a cancelled change, what a closed drawer leaves behind, and
 * the attributes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './drawer';
import type { UniDrawerElement } from './drawer';

const hasTouch = typeof Touch === 'function';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let host: UniDrawerElement;
let root: HTMLDialogElement;

function mount(attributes = '', content = ''): void {
  document.body.innerHTML = `
    <uni-drawer ${attributes}>
      <button data-uni-part="drawer-trigger">Filters</button>
      <dialog data-uni="drawer" style="position: fixed; inset: auto auto 0 0; margin: 0; box-sizing: border-box; width: 300px; height: 300px; max-height: none; border: 0; padding: 0">
        <div data-element="Handle" style="height: 20px"></div>
        <h2 data-element="Title">Filters</h2>
        ${content}
        <button data-element="Close">Done</button>
      </dialog>
    </uni-drawer>`;
  host = document.querySelector('uni-drawer')!;
  root = document.querySelector('dialog')!;
}

const shift = () => {
  const [, y = '0'] = getComputedStyle(root).translate.split(' ');
  return Number.parseFloat(y);
};

const rests = () =>
  expect
    .poll(() => Math.abs(shift()) + root.getAnimations().length, {
      timeout: 5000,
    })
    .toBe(0);

async function open(): Promise<void> {
  host.open();
  await expect.poll(() => root.open).toBe(true);
  await rests();
}

/** Fingers on the handle, `y` px down from its centre. */
function touch(type: string, ys: readonly number[], changed = 0): Event {
  const target = root.querySelector('[data-element="Handle"]')!;
  const box = target.getBoundingClientRect();
  const all = ys.map(
    (y, identifier) =>
      new Touch({
        identifier,
        target,
        clientX: 100 + identifier * 50,
        clientY: box.top + 10 + y - shift(),
      }),
  );
  const isOver = type === 'touchend' || type === 'touchcancel';
  const event = new TouchEvent(type, {
    bubbles: true,
    cancelable: true,
    touches: isOver ? all.filter((_, index) => index !== changed) : all,
    changedTouches: [all[changed]!],
  });
  target.dispatchEvent(event);
  return event;
}

async function drag(ys: readonly number[]): Promise<void> {
  touch('touchstart', [0]);
  for (const y of ys) {
    await wait(16);
    touch('touchmove', [y]);
  }
}

beforeEach(() => mount());
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe.runIf(hasTouch)('letting go', () => {
  it('closes on a flick, before half its size', async () => {
    await open();
    const reasons: unknown[] = [];
    host.addEventListener('dismiss', (event) =>
      reasons.push((event as CustomEvent).detail.reason),
    );
    await drag([15, 40, 70, 100]);
    touch('touchend', [100]);
    expect(reasons).toEqual(['drag']);
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
  });

  it('stays on a flick back up, past half its size', async () => {
    await open();
    await drag([60, 130, 200, 230, 200, 160, 120]);
    touch('touchend', [120]);
    await rests();
    expect(root.open).toBe(true);
  });

  it('goes back when the browser cancels the touch', async () => {
    await open();
    await drag([100, 200, 250]);
    touch('touchcancel', [250]);
    await rests();
    expect(root.open).toBe(true);
  });

  it('turns around at once when the change is cancelled', async () => {
    await open();
    host.addEventListener('openchange', (event) => event.preventDefault(), {
      once: true,
    });
    await drag([100, 200, 250]);
    await wait(60);
    touch('touchend', [250]);
    const from = shift();
    await wait(100);
    expect(shift()).toBeLessThan(from);
    await rests();
    expect(root.open).toBe(true);
  });

  it('is held by a finger on its way, and goes on when it lifts', async () => {
    host.spring = { response: 2, dampingRatio: 1 };
    host.open();
    await expect.poll(() => root.open).toBe(true);
    await expect.poll(shift).toBeLessThan(250);
    touch('touchstart', [0]);
    const held = shift();
    await wait(100);
    expect(shift()).toBeCloseTo(held, 0);
    touch('touchend', [0]);
    await expect.poll(shift).toBeLessThan(held - 10);

    touch('touchstart', [0]);
    const caught = shift();
    await wait(16);
    touch('touchmove', [28]);
    expect(shift()).toBeCloseTo(caught + 20, 0);
  });
});

describe.runIf(hasTouch)('gestures that are no drag', () => {
  it('lets go when a second finger lands, and never closes for it', async () => {
    await open();
    await drag([100, 200, 260]);
    touch('touchstart', [260, 260], 1);
    expect(root.hasAttribute('data-dragging')).toBe(false);
    expect(touch('touchmove', [280, 240]).defaultPrevented).toBe(false);
    await rests();
    expect(root.open).toBe(true);
  });

  it('lets a finger move a zoomed page, except from the handle', async () => {
    mount('', '<p id="text">Text</p>');
    await open();
    vi.spyOn(window.visualViewport!, 'scale', 'get').mockReturnValue(2);
    const text = root.querySelector('#text')!;
    const send = (target: Element, type: string, y: number) => {
      const finger = new Touch({
        identifier: 0,
        target,
        clientX: 50,
        clientY: y,
      });
      const event = new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        touches: [finger],
        changedTouches: [finger],
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    send(text, 'touchstart', 100);
    expect(send(text, 'touchmove', 160)).toBe(false);
    expect(shift()).toBe(0);
    await drag([20, 60]);
    expect(shift()).toBeGreaterThan(30);
  });

  it('leaves two fingers alone from the start', async () => {
    await open();
    touch('touchstart', [0]);
    touch('touchstart', [0, 0], 1);
    expect(touch('touchmove', [60, -60]).defaultPrevented).toBe(false);
    expect(shift()).toBe(0);
  });
});

/** Swipes one finger down from `target`'s centre; says whether it moved. */
async function swipe(target: Element, by = 60): Promise<boolean> {
  const box = target.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const from = box.top + box.height / 2;
  const send = (type: string, y: number) => {
    const finger = new Touch({
      identifier: 0,
      target,
      clientX: x,
      clientY: from + y,
    });
    target.dispatchEvent(
      new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        touches: type === 'touchend' ? [] : [finger],
        changedTouches: [finger],
      }),
    );
  };
  send('touchstart', 0);
  for (let step = 1; step <= 4; step++) {
    await wait(16);
    send('touchmove', (by * step) / 4);
  }
  const hasMoved = shift() !== 0;
  await wait(60);
  send('touchend', by);
  await rests();
  return hasMoved;
}

describe.runIf(hasTouch)('who gets the finger', () => {
  it('leaves it to a native range, and to selected text', async () => {
    mount('', '<input type="range" id="range" /><p id="text">Some text</p>');
    await open();
    const text = root.querySelector('#text')!;
    expect(await swipe(root.querySelector('#range')!)).toBe(false);
    expect(await swipe(text)).toBe(true);
    getSelection()!.selectAllChildren(text);
    expect(await swipe(text)).toBe(false);
    getSelection()!.removeAllRanges();
  });

  it('scrolls the nearest area that can still scroll, else the drawer moves', async () => {
    mount(
      '',
      `<div id="outer" style="height: 120px; overflow-y: auto">
         <div id="inner" style="height: 60px; overflow-y: auto">
           <div id="deep" style="height: 400px"></div>
         </div>
         <div style="height: 400px"></div>
       </div>`,
    );
    await open();
    const outer = root.querySelector('#outer')!;
    const inner = root.querySelector('#inner')!;
    inner.scrollTop = 10;
    expect(await swipe(inner)).toBe(false);
    inner.scrollTop = 0;
    outer.scrollTop = 10;
    expect(await swipe(inner)).toBe(false);
    outer.scrollTop = 0;
    expect(await swipe(inner)).toBe(true);
  });

  it('leaves it to a popup opened from the drawer', async () => {
    mount('', '<div id="popup" popover="manual"><p id="item">Item</p></div>');
    await open();
    const popup = root.querySelector<HTMLElement>('#popup')!;
    popup.showPopover();
    expect(await swipe(root.querySelector('#item')!)).toBe(false);
  });
});

it('leaves a mouse press that something inside has taken', async () => {
  mount('', '<div id="space" style="height: 60px"></div>');
  await open();
  const space = root.querySelector('#space')!;
  const box = space.getBoundingClientRect();
  const send = (type: string, y: number) =>
    space.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: box.left + 100,
        clientY: box.top + 30 + y,
      }),
    );
  const press = () => {
    send('pointerdown', 0);
    send('pointermove', 60);
    const y = shift();
    send('pointerup', 60);
    return y;
  };
  expect(press()).toBeGreaterThan(40);
  await rests();
  space.addEventListener('pointerdown', (event) => event.preventDefault());
  expect(press()).toBe(0);
});

describe('reduced motion', () => {
  beforeEach(() => {
    const { matchMedia } = window;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes('prefers-reduced-motion')
        ? ({ ...matchMedia.call(window, query), matches: true } as never)
        : matchMedia.call(window, query),
    );
  });

  it('is at its place at once, and closes without moving', async () => {
    host.open();
    await expect.poll(() => root.open).toBe(true);
    expect(shift()).toBe(0);
    expect(root.getAnimations()).toEqual([]);
    host.close();
    expect(shift()).toBe(0);
    await expect.poll(() => root.open).toBe(false);
  });

  it.runIf(hasTouch)(
    'waits 600 ms for an owner that never answers, then goes back',
    async () => {
      host.isOpen = true;
      await expect.poll(() => root.open).toBe(true);
      await drag([100, 200, 250]);
      await wait(60);
      touch('touchend', [250]);
      await wait(400);
      expect(shift()).toBeGreaterThan(200);
      await expect.poll(shift).toBe(0);
      expect(root.open).toBe(true);
    },
  );
});

it('takes a new spring while it is open', async () => {
  await open();
  host.spring = { response: 60, dampingRatio: 1 };
  host.close();
  await wait(200);
  expect(shift()).toBeLessThan(20);
  host.spring = null;
  host.open();
  await expect.poll(shift).toBe(0);
});

describe('what it writes', () => {
  it('has the progress on the backdrop, and takes everything away', async () => {
    const before = root.style.cssText;
    const handle = root.querySelector<HTMLElement>('[data-element="Handle"]')!;
    await open();
    const progress = () =>
      Number(getComputedStyle(root).getPropertyValue('--drawer-progress'));
    expect(progress()).toBe(1);
    expect(root.style.overscrollBehavior).toBe('contain');
    expect(handle.style.touchAction).toBe('none');
    host.close();
    await expect.poll(progress).toBeLessThan(0.8);
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
    expect(root.style.cssText).toBe(before);
    expect(handle.style.touchAction).toBe('');
  });

  it('reads its attributes', () => {
    mount('side="end" drag-disabled');
    expect(host.side).toBe('end');
    expect(host.isDragDisabled).toBe(true);
    expect(root.dataset.side).toBe('end');
    host.setAttribute('side', 'none');
    expect(root.dataset.side).toBeUndefined();
  });
});
