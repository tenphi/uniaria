/**
 * `<uni-drawer>` where its conformance scenarios can't go: flicks and two
 * fingers, whose timing needs events of the test's own, a zoomed page,
 * reduced motion, a cancelled change, what a closed drawer leaves behind, and
 * the attributes.
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { pointer, releaseInput } from '@uniaria/testing/browser';

import './drawer';
import type { UniDrawerElement } from './drawer';

/** What the drawer reads of a finger. */
interface Finger {
  readonly identifier: number;
  readonly clientX: number;
  readonly clientY: number;
}

/**
 * A touch event made of a plain one, since Firefox and WebKit on a computer
 * have no touch events a page can make.
 */
function touchEvent(
  type: string,
  touches: readonly Finger[],
  changedTouches: readonly Finger[],
): Event {
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    touches,
    changedTouches,
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * How far the page's clock is ahead of the finger's. A busy machine waits
 * longer between two moves than a finger does, which would make a flick slow.
 */
let ahead = 0;

/** The time from one move of the finger to the next. */
async function untilNextMove(): Promise<void> {
  const start = performance.now();
  await wait(16);
  ahead += performance.now() - start - 16;
}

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

/** Where on the screen the first finger landed. */
let landed = 0;

/** Fingers on the handle, `y` px down from where the first one landed. */
function touch(type: string, ys: readonly number[], changed = 0): Event {
  const target = root.querySelector('[data-element="Handle"]')!;
  if (type === 'touchstart' && changed === 0) {
    landed = target.getBoundingClientRect().top + 10;
  }
  const all = ys.map((y, identifier) => ({
    identifier,
    clientX: 100 + identifier * 50,
    clientY: landed + y,
  }));
  const isOver = type === 'touchend' || type === 'touchcancel';
  const event = touchEvent(
    type,
    isOver ? all.filter((_, index) => index !== changed) : all,
    [all[changed]!],
  );
  Object.defineProperty(event, 'timeStamp', {
    value: performance.now() - ahead,
  });
  target.dispatchEvent(event);
  return event;
}

async function drag(ys: readonly number[]): Promise<void> {
  touch('touchstart', [0]);
  for (const y of ys) {
    await untilNextMove();
    touch('touchmove', [y]);
  }
}

beforeEach(() => mount());
afterEach(async () => {
  await releaseInput();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('letting go', () => {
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

describe('gestures that are no drag', () => {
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
      const fingers = [{ identifier: 0, clientX: 50, clientY: y }];
      const event = touchEvent(type, fingers, fingers);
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
    const fingers = [{ identifier: 0, clientX: x, clientY: from + y }];
    target.dispatchEvent(
      touchEvent(type, type === 'touchend' ? [] : fingers, fingers),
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

describe('who gets the finger', () => {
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

/** How far the drawer's top edge is above the bottom of the screen. */
const inView = () =>
  document.documentElement.clientHeight - root.getBoundingClientRect().top;

describe('a drawer that changes while it is open', () => {
  it('leaves the screen whole after it grew', async () => {
    await open();
    root.style.height = '600px';
    host.close();
    // Sent to its last moment, not watched frame by frame: a busy machine may
    // draw none near the end.
    const [glide] = root.getAnimations();
    glide!.currentTime = Number(glide!.effect!.getComputedTiming().endTime) - 1;
    expect(root.open).toBe(true);
    expect(inView()).toBeLessThan(1);
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
  });

  it('closes by a drag past half of what it grew to', async () => {
    await open();
    root.style.height = '600px';
    await drag([60, 120, 200]);
    await wait(60);
    touch('touchend', [200]);
    await rests();
    expect(root.open).toBe(true);
  });
});

describe('a drag that something else ends', () => {
  it('glides out when the app closes it, whatever the finger does', async () => {
    await open();
    host.spring = { response: 1, dampingRatio: 1 };
    await drag([50, 108]);
    host.close();
    await wait(30);
    const at = shift();
    touch('touchmove', [120]);
    expect(root.hasAttribute('data-dragging')).toBe(false);
    expect(shift()).toBeLessThan(at + 40);
    await wait(100);
    expect(root.open).toBe(true);
    touch('touchend', [120]);
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
  });

  it('goes back when dragging is turned off', async () => {
    await open();
    await drag([50, 108]);
    host.isDragDisabled = true;
    await wait(16);
    touch('touchmove', [150]);
    expect(root.hasAttribute('data-dragging')).toBe(false);
    await rests();
    touch('touchend', [150]);
    expect(root.open).toBe(true);
  });

  it('is at its place when its side changes', async () => {
    await open();
    await drag([50, 108]);
    host.side = 'end';
    await wait(16);
    touch('touchmove', [150]);
    expect(root.hasAttribute('data-dragging')).toBe(false);
    expect(getComputedStyle(root).translate).toMatch(/^(none|0px)/);
    expect(shift()).toBe(0);
  });
});

describe('caught where it may not stay', () => {
  it('follows from there when it can not be dismissed', async () => {
    mount('dismissable="false"');
    host.spring = { response: 2, dampingRatio: 1 };
    host.open();
    await expect.poll(() => root.open).toBe(true);
    await expect.poll(shift).toBeLessThan(250);
    touch('touchstart', [0]);
    const caught = shift();
    await wait(16);
    touch('touchmove', [-28]);
    expect(shift()).toBeCloseTo(caught - 20, 0);
    // Toward the edge it resists, from where it was caught.
    touch('touchmove', [58]);
    expect(shift()).toBeGreaterThan(caught);
    expect(shift()).toBeLessThan(caught + 30);
  });
});

it('scrolls a chat laid out from the bottom up', async () => {
  mount(
    '',
    `<div id="chat" style="display: flex; flex-direction: column-reverse; height: 120px; overflow-y: auto">
         <div style="flex: none; height: 500px"></div>
       </div>`,
  );
  await open();
  const chat = root.querySelector('#chat')!;
  expect(chat.scrollTop).toBe(0);
  expect(await swipe(chat)).toBe(false);
  chat.scrollTop = chat.clientHeight - chat.scrollHeight;
  expect(await swipe(chat)).toBe(true);
});

it('drags by a handle that hangs outside its box, with a finger and a mouse', async () => {
  const handle = root.querySelector<HTMLElement>('[data-element="Handle"]')!;
  handle.style.cssText =
    'position: absolute; top: -24px; width: 100px; height: 20px';
  await open();
  expect(await swipe(handle, 80)).toBe(true);

  const box = handle.getBoundingClientRect();
  const send = (type: string, y: number) =>
    handle.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: box.left + 50,
        clientY: box.top + 10 + y,
      }),
    );
  send('pointerdown', 0);
  send('pointermove', 80);
  expect(shift()).toBeGreaterThan(60);
  await wait(60);
  send('pointerup', 80);
  await rests();
});

it('leaves a finger on the backdrop alone, and the page still', async () => {
  if (!(await commands.uniTouchSupported())) return;
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div style="height: 3000px"></div><i id="spot" style="position: fixed; left: 150px; width: 2px; height: 2px"></i>',
  );
  await open();
  const spot = document.querySelector<HTMLElement>('#spot')!;
  const to = async (phase: 'touchStart' | 'touchMove', y: number) => {
    spot.style.top = `${y}px`;
    await commands.uniTouch(phase, '#spot');
  };
  for (const by of [15, -15]) {
    await to('touchStart', 150);
    for (let step = 1; step <= 6; step++)
      await to('touchMove', 150 + step * by);
    expect(shift()).toBe(0);
    expect(root.hasAttribute('data-dragging')).toBe(false);
    await commands.uniTouch('touchEnd');
  }
  expect(scrollY).toBe(0);
  expect(root.open).toBe(true);
  await to('touchStart', 150);
  await commands.uniTouch('touchEnd');
  await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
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

  it('waits 600 ms for an owner that never answers, then goes back', async () => {
    host.isOpen = true;
    await expect.poll(() => root.open).toBe(true);
    await drag([100, 200, 250]);
    await wait(60);
    touch('touchend', [250]);
    await wait(400);
    expect(shift()).toBeGreaterThan(200);
    await expect.poll(shift).toBe(0);
    expect(root.open).toBe(true);
  });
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

describe('snap points', () => {
  const handle = () =>
    root.querySelector<HTMLElement>('[data-element="Handle"]')!;
  /** How much of it is on the screen. */
  const seen = () => window.innerHeight - root.getBoundingClientRect().top;
  const restsAt = (size: number) =>
    expect
      .poll(
        () => Math.round(Math.abs(seen() - size)) + root.getAnimations().length,
        { timeout: 5000 },
      )
      .toBe(0);
  let changes: unknown[] = [];

  async function openAt(size: number, attributes: string, content = '') {
    mount(attributes, content);
    changes = [];
    host.addEventListener('snappointchange', (event) => {
      const { detail, reason } = event as CustomEvent & { reason: string };
      changes.push([detail, reason]);
    });
    host.open();
    await restsAt(size);
  }

  it('reads its attributes', async () => {
    await openAt(
      200,
      'snap-points="100px  200px full" default-snap-point="200px"',
    );
    expect(host.snapPoint).toBe('200px');
    expect(root.dataset.snapPoint).toBe('200px');
    expect(handle().getAttribute('role')).toBe('slider');
  });

  it('shows its focus after a key', async () => {
    await openAt(100, 'snap-points="100px full"');
    await userEvent.tab();
    expect(document.activeElement).toBe(handle());
    expect(handle().hasAttribute('data-focus-visible')).toBe(true);
    host.setAttribute('snap-points', 'full');
    await expect.poll(() => document.activeElement).toBe(root);
    expect(handle().hasAttribute('data-focus-visible')).toBe(false);
  });

  it('leaves Up and Down alone at the left edge of a left-to-right page', async () => {
    mount('side="start" snap-points="100px full"');
    host.open();
    const size = () =>
      Math.round(root.getBoundingClientRect().right) +
      root.getAnimations().length;
    await expect.poll(size, { timeout: 5000 }).toBe(100);
    expect(handle().getAttribute('aria-orientation')).toBe('horizontal');
    handle().focus();
    const taken: string[] = [];
    const note = (event: KeyboardEvent) => {
      if (event.defaultPrevented) taken.push(event.key);
    };
    window.addEventListener('keydown', note);
    onTestFinished(() => window.removeEventListener('keydown', note));
    await userEvent.keyboard('{ArrowUp}{ArrowDown}');
    expect(host.snapPoint).toBe('100px');
    await userEvent.keyboard('{ArrowRight}');
    expect(host.snapPoint).toBe('full');
    expect(taken).toEqual(['ArrowRight']);
  });

  it('passes one on a flick', async () => {
    await openAt(100, 'snap-points="100px 200px full"');
    await drag([-15, -40, -70, -95]);
    touch('touchend', [-95]);
    await restsAt(300);
    expect(changes).toEqual([['full', 'drag']]);
  });

  it('goes to the nearest when a second finger lands, never closed', async () => {
    await openAt(100, 'snap-points="100px full"');
    await drag([40, 70, 90]);
    touch('touchstart', [90, 90], 1);
    await restsAt(100);
    expect(root.open).toBe(true);
  });

  it('says what changed it', async () => {
    await openAt(
      100,
      'snap-points="100px 200px full"',
      '<div style="height: 180px"></div><button id="low">Low</button>',
    );
    handle().click();
    await restsAt(200);
    handle().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await restsAt(100);
    root.querySelector<HTMLElement>('#low')!.focus();
    await restsAt(300);
    host.close();
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
    await expect
      .poll(() => changes)
      .toEqual([
        ['200px', 'press'],
        ['100px', 'step'],
        ['full', 'focus'],
        ['100px', 'reset'],
      ]);
  });

  it('grows for a pressed button the edge cuts only once it is let go', async () => {
    await openAt(
      100,
      'snap-points="100px full"',
      '<button id="cut" style="position: absolute; top: 75px; height: 40px">Apply</button>',
    );
    const cut = root.querySelector<HTMLElement>('#cut')!;
    let clicks = 0;
    cut.addEventListener('click', () => clicks++);
    await pointer.down(cut);
    await wait(150);
    expect(seen()).toBeCloseTo(100, 0);
    await pointer.up();
    expect(clicks).toBe(1);
    // Safari focuses no button that is pressed.
    if (document.activeElement === cut) await restsAt(300);
  });

  it('reports the first of two that come out equal', async () => {
    await openAt(100, 'snap-points="100px 400px full"');
    handle().click();
    await restsAt(300);
    expect(changes).toEqual([['400px', 'press']]);
    expect(host.snapPoint).toBe('400px');
  });

  it('keeps the current one when another comes out equal', async () => {
    await openAt(
      300,
      'snap-points="400px full 100px" default-snap-point="full"',
    );
    handle().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    );
    expect(host.snapPoint).toBe('full');
    expect(changes).toEqual([]);
  });

  it('waits for the owner of a controlled one after a tap', async () => {
    mount('snap-points="100px full"');
    host.snapPoint = '100px';
    host.open();
    await restsAt(100);
    handle().click();
    let highest = 0;
    for (let index = 0; index < 40; index++) {
      highest = Math.max(highest, seen());
      await wait(20);
    }
    expect(highest).toBeCloseTo(100, 0);
  });

  it('goes back at once when the change is cancelled', async () => {
    await openAt(100, 'snap-points="100px full"');
    host.addEventListener('snappointchange', (event) => event.preventDefault());
    await drag([-60, -120, -180]);
    await wait(60);
    touch('touchend', [-180]);
    await restsAt(100);
    expect(host.snapPoint).toBe('100px');
  });

  it('stays under the finger when it grows, and is let go by its new size', async () => {
    await openAt(100, 'snap-points="100px full"');
    await drag([-60, -128]);
    const held = seen();
    expect(held).toBeCloseTo(220, 0);
    root.style.height = '600px';
    await expect.poll(seen).toBeCloseTo(held, 0);
    touch('touchmove', [-130]);
    expect(seen()).toBeCloseTo(held + 2, 0);
    await wait(60);
    touch('touchend', [-130]);
    // Nearer to 100 than to 600. Of 300 px, it would have gone to full.
    await restsAt(100);
  });

  it('stays at its size when its padding makes it higher', async () => {
    mount('snap-points="100px full"');
    host.open();
    root.style.height = '';
    await expect.poll(seen, { timeout: 5000 }).toBeCloseTo(100, 0);
    const before = root.offsetHeight;
    root.style.paddingBottom = '60px';
    expect(root.offsetHeight).toBe(before + 60);
    await expect.poll(seen).toBeCloseTo(100, 0);
  });

  it('rests at its size when it is measured on its way', async () => {
    mount('snap-points="100px full"');
    // In WebKit an animation's clock runs ahead of what was last drawn.
    const clock = Object.getOwnPropertyDescriptor(
      Animation.prototype,
      'currentTime',
    )!;
    vi.spyOn(Animation.prototype, 'currentTime', 'get').mockImplementation(
      function (this: Animation) {
        const time = clock.get!.call(this) as number | null;
        return time && time + 10;
      },
    );
    host.open();
    await expect.poll(seen).toBeGreaterThan(10);
    expect(root.getAnimations()).not.toEqual([]);
    window.dispatchEvent(new Event('resize'));
    await restsAt(100);
  });

  it('rests at its size when its box is a frame behind its translate', async () => {
    mount('snap-points="100px full"');
    const measured = Element.prototype.getBoundingClientRect;
    const place = window.innerHeight - 300;
    // As in WebKit, whose two answers may be of two moments while it moves. By
    // the box, since WebKit's computed `translate` is the animation's also
    // where an important declaration wins over it.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const { x, y, width, height } = measured.call(this);
        const isMoving =
          root.contains(this) &&
          root.getAnimations().length > 0 &&
          Math.abs(measured.call(root).y - place) > 0.5;
        return new DOMRect(x, y + (isMoving ? 6 : 0), width, height);
      },
    );
    host.open();
    await expect.poll(seen).toBeGreaterThan(10);
    expect(root.getAnimations()).not.toEqual([]);
    window.dispatchEvent(new Event('resize'));
    await restsAt(100);
  });

  it.each([
    'transition: all 200ms',
    'transition: var(--own, all 200ms)',
    'transition-property: all !important; transition-duration: 200ms',
  ])('is measured right with %s, and leaves it alone', async (transition) => {
    mount('snap-points="100px full"');
    root.style.cssText += `; ${transition}`;
    const own = () => {
      const { style } = root;
      return ['transition', 'transition-property', 'transition-duration'].map(
        (name) =>
          `${style.getPropertyValue(name)} ${style.getPropertyPriority(name)}`,
      );
    };
    const before = own();
    const transitions = () =>
      root.getAnimations().filter((each) => each instanceof CSSTransition);
    host.open();
    await restsAt(100);
    window.dispatchEvent(new Event('resize'));
    expect(transitions()).toEqual([]);
    await wait(50);
    await restsAt(100);
    expect(own()).toEqual(before);
    root.style.height = '320px';
    await expect
      .poll(() => root.style.getPropertyValue('--drawer-hidden-size'))
      .toBe('220px');
    await restsAt(100);
  });

  it('can bring its last rows into view, and stays as high as its content', async () => {
    mount(
      'snap-points="100px full"',
      `<style>
        #list::after {
          content: '';
          display: block;
          height: var(--drawer-hidden-size, 0px);
          margin-bottom: calc(-1 * var(--drawer-hidden-size, 0px));
        }
      </style>
      <div id="list"><div style="height: 200px"></div><p id="last" style="margin: 0; height: 20px">Last</p></div>`,
    );
    root.style.height = 'auto';
    root.style.overflow = 'auto';
    // The button would come after the list.
    root.querySelector('[data-element="Close"]')!.remove();
    host.open();
    const own = root.offsetHeight;
    await restsAt(100);
    const hidden = () =>
      Number.parseFloat(root.style.getPropertyValue('--drawer-hidden-size'));
    await expect.poll(hidden).toBeCloseTo(own - 100, 0);
    await wait(100);
    expect(root.offsetHeight).toBe(own);
    root.scrollTop = 10_000;
    const last = root.querySelector('#last')!.getBoundingClientRect();
    expect(last.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
  });

  it('opens at the first of a list that changed while it was closed', async () => {
    await openAt(100, 'snap-points="100px 200px"');
    handle().click();
    await restsAt(200);
    host.close();
    await expect.poll(() => root.open, { timeout: 5000 }).toBe(false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    host.setAttribute('snap-points', '200px 100px');
    host.open();
    await restsAt(200);
    expect(warn).not.toHaveBeenCalled();
  });

  it('counts a unit it does not know as full, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await openAt(300, 'snap-points="50vh 100px"');
    expect(warn.mock.calls.flat().join(' ')).toContain(
      '"50vh" is no snap point',
    );
  });

  it('warns when the current one leaves the list, and asks for nothing', async () => {
    await openAt(100, 'snap-points="100px 200px full"');
    handle().click();
    await restsAt(200);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    host.setAttribute('snap-points', '100px full');
    await restsAt(100);
    expect(warn.mock.calls.flat().join(' ')).toContain(
      `snapPoint "200px" isn't in snapPoints`,
    );
    expect(changes).toEqual([['200px', 'press']]);
  });

  it('warns about one that is not in the list', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mount('snap-points="100px full" default-snap-point="50%"');
    expect(warn.mock.calls.flat().join(' ')).toContain(
      `snapPoint "50%" isn't in snapPoints`,
    );
    expect(host.snapPoint).toBe('100px');
  });
});

describe('the keyboard on a phone', () => {
  /** What the browser says is left of the screen; a keyboard takes some. */
  const left = { height: 0, offsetTop: 0 };
  const viewport = new EventTarget();
  const own = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const KEYBOARD = 200;
  const seenAbove = (edge: number) => edge - root.getBoundingClientRect().top;
  const field = () => root.querySelector<HTMLElement>('#field')!;
  const handleValue = () =>
    root
      .querySelector('[data-element="Handle"]')!
      .getAttribute('aria-valuenow');
  const rest = (size: () => number, edge: () => number) =>
    expect
      .poll(
        () =>
          Math.round(Math.abs(seenAbove(edge()) - size())) +
          root.getAnimations().length,
        { timeout: 5000 },
      )
      .toBe(0);
  const above = () => window.innerHeight - KEYBOARD;

  function show(next: Partial<typeof left>): void {
    Object.assign(left, next);
    viewport.dispatchEvent(new Event('resize'));
  }
  const openKeyboard = () => {
    field().focus();
    show({ height: above() });
  };

  beforeEach(() => {
    Object.assign(left, { height: window.innerHeight, offsetTop: 0 });
    Object.defineProperties(viewport, {
      width: { get: () => window.innerWidth, configurable: true },
      height: { get: () => left.height, configurable: true },
      offsetTop: { get: () => left.offsetTop, configurable: true },
      offsetLeft: { value: 0, configurable: true },
      scale: { value: 1, configurable: true },
    });
    Object.defineProperty(window, 'visualViewport', {
      value: viewport,
      configurable: true,
    });
    const { matchMedia } = window;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
      const list = matchMedia.call(window, query);
      return query === '(pointer: coarse)'
        ? (Object.create(list, { matches: { value: true } }) as MediaQueryList)
        : list;
    });
  });
  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', own!);
  });

  function mountLifted(
    attributes: string,
    bottom = 'var(--keyboard-inset, 0px)',
  ) {
    mount(
      attributes,
      '<input id="field" aria-label="Name" style="position: absolute; top: 40px; left: 0">',
    );
    root.style.bottom = bottom;
  }

  it('says how much is hidden behind it, without the gap above it', async () => {
    mountLifted(
      'snap-points="100px full"',
      'calc(var(--keyboard-inset, 0px) + 8px)',
    );
    host.open();
    await rest(
      () => 100,
      () => window.innerHeight,
    );
    openKeyboard();
    await rest(() => 100, above);
    await expect
      .poll(() => root.style.getPropertyValue('--drawer-hidden-size'))
      .toBe('200px');
  });

  it('goes past the edge of the screen when it closes with it open', async () => {
    mountLifted('snap-points="100px full"');
    host.open();
    await rest(
      () => 100,
      () => window.innerHeight,
    );
    openKeyboard();
    await rest(() => 100, above);
    host.close();
    const [glide] = root.getAnimations();
    glide!.currentTime = Number(glide!.effect!.getComputedTiming().endTime) - 1;
    expect(root.getBoundingClientRect().top).toBeGreaterThan(
      window.innerHeight - 1,
    );
  });

  it('counts from its top while iOS has panned the page', async () => {
    mountLifted('snap-points="100px 50% full"');
    host.open();
    await rest(
      () => 100,
      () => window.innerHeight,
    );
    openKeyboard();
    show({ offsetTop: 80 });
    expect(root.style.getPropertyValue('--keyboard-inset')).toBe(
      `${KEYBOARD - 80}px`,
    );
    await rest(
      () => 100,
      () => above() + 80,
    );
  });

  it('works as without one where the page gets smaller itself', async () => {
    const { innerWidth, innerHeight } = window;
    mountLifted('snap-points="30% full"');
    host.open();
    await rest(
      () => window.innerHeight * 0.3,
      () => window.innerHeight,
    );
    field().focus();
    try {
      await page.viewport(innerWidth, innerHeight - KEYBOARD);
      show({ height: window.innerHeight });
      expect(root.style.getPropertyValue('--keyboard-inset')).toBe('0px');
      await rest(
        () => window.innerHeight * 0.3,
        () => window.innerHeight,
      );
    } finally {
      await page.viewport(innerWidth, innerHeight);
    }
  });

  it('stays under a finger when it opens, and goes to its size after', async () => {
    mountLifted('snap-points="100px full" default-snap-point="full"');
    host.open();
    await rest(
      () => 300,
      () => window.innerHeight,
    );
    await drag([20, 68]);
    const top = root.getBoundingClientRect().top;
    openKeyboard();
    expect(root.getBoundingClientRect().top).toBeCloseTo(top, 0);
    await wait(60);
    touch('touchmove', [-140]);
    await wait(60);
    touch('touchend', [-140]);
    await rest(() => 300, above);
  });

  it('rests above it when it opens while the drawer comes in', async () => {
    mountLifted('snap-points="100px full"');
    host.spring = { response: 1, dampingRatio: 1 };
    host.open();
    await expect.poll(() => seenAbove(window.innerHeight)).toBeGreaterThan(5);
    openKeyboard();
    await rest(() => 100, above);
  });

  it('grows for a pressed field only once it is let go', async () => {
    mountLifted('snap-points="100px full"');
    field().style.top = '60px';
    field().style.height = '60px';
    host.open();
    await rest(
      () => 100,
      () => window.innerHeight,
    );
    await pointer.down(field());
    show({ height: above() });
    await wait(150);
    expect(host.snapPoint).toBe('100px');
    await pointer.up();
    await rest(() => 300, above);
    expect(document.activeElement).toBe(field());
  });

  /** With a field that shows at half of the screen, but not above a keyboard. */
  async function openAtHalf() {
    mountLifted('snap-points="50% full"');
    root.style.height = `${Math.round(window.innerHeight * 0.6)}px`;
    field().style.top = `${Math.round(window.innerHeight / 2 - 40)}px`;
    const asked: unknown[] = [];
    host.addEventListener('snappointchange', (event) => {
      const { detail, reason } = event as CustomEvent & { reason: string };
      asked.push([detail, reason]);
    });
    return asked;
  }
  /** Glides in, as on a phone that reports each step. */
  async function glideIn() {
    field().focus();
    for (const share of [0.2, 0.4, 0.6, 0.8, 1]) {
      show({ height: window.innerHeight - KEYBOARD * share });
      await wait(20);
    }
  }

  it('asks an owner that never answers once, however often the keyboard reports', async () => {
    const asked = await openAtHalf();
    host.snapPoint = '50%';
    host.open();
    await rest(
      () => window.innerHeight / 2,
      () => window.innerHeight,
    );
    await glideIn();
    await rest(() => above() / 2, above);
    expect(asked).toEqual([['full', 'focus']]);
  });

  it('stays as large as the keyboard made it once that closes', async () => {
    const asked = await openAtHalf();
    host.open();
    await rest(
      () => window.innerHeight / 2,
      () => window.innerHeight,
    );
    await glideIn();
    const full = root.offsetHeight;
    await rest(() => full, above);
    show({ height: window.innerHeight });
    await rest(
      () => full,
      () => window.innerHeight,
    );
    expect(asked).toEqual([['full', 'focus']]);
  });

  describe('on a page that iOS has panned', () => {
    /** Pans it so that the keyboard covers less of its bottom. */
    const pan = (by: number) => show({ height: above(), offsetTop: by });
    const PANS = [0, 60, KEYBOARD - 1, KEYBOARD];

    it('has all of a tall drawer on the screen', async () => {
      mountLifted('');
      root.insertAdjacentHTML(
        'beforeend',
        `<style>
          [data-uni='drawer'][data-side='bottom'] {
            height: auto !important;
            overflow: auto;
            max-height: calc(100dvh - var(--keyboard-inset, 0px) - 1rem) !important;
          }
          [data-uni='drawer'][data-side='bottom'][data-keyboard] {
            max-height: calc(var(--visual-viewport-height) - 1rem) !important;
          }
        </style><div style="height: 2000px"></div>`,
      );
      host.open();
      await rest(
        () => root.offsetHeight,
        () => window.innerHeight,
      );
      openKeyboard();
      for (const by of PANS) {
        pan(by);
        await rest(
          () => root.offsetHeight,
          () => above() + by,
        );
        expect(root.getBoundingClientRect().top).toBeGreaterThanOrEqual(by);
      }
    });

    it('stays at half of what shows, however far', async () => {
      mountLifted('snap-points="50% full"');
      root.style.height = `${Math.round(window.innerHeight * 0.6)}px`;
      host.open();
      await rest(
        () => window.innerHeight / 2,
        () => window.innerHeight,
      );
      openKeyboard();
      for (const by of PANS) {
        pan(by);
        await rest(
          () => above() / 2,
          () => above() + by,
        );
        expect(handleValue()).toBe('50');
      }
    });

    it('stays there where the browser measures boxes from what shows', async () => {
      const measured = Element.prototype.getBoundingClientRect;
      mountLifted('snap-points="50% full"');
      root.style.height = `${Math.round(window.innerHeight * 0.6)}px`;
      host.open();
      await rest(
        () => window.innerHeight / 2,
        () => window.innerHeight,
      );
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: Element) {
          const { x, y, width, height } = measured.call(this);
          return new DOMRect(x, y - left.offsetTop, width, height);
        },
      );
      openKeyboard();
      for (const by of PANS) {
        pan(by);
        await rest(() => above() / 2, above);
      }
    });

    it('does not ask an owner that never answers again', async () => {
      const asked = await openAtHalf();
      host.snapPoint = '50%';
      host.open();
      await rest(
        () => window.innerHeight / 2,
        () => window.innerHeight,
      );
      await glideIn();
      for (const by of [...PANS, 60, 0]) {
        pan(by);
        await wait(20);
      }
      expect(asked).toEqual([['full', 'focus']]);
    });

    it('scrolls a field into view when it opens with the page panned', async () => {
      mountLifted('');
      root.style.cssText += '; height: auto; overflow: auto; max-height: 300px';
      field().style.cssText = 'display: block; margin: 200px 0 400px';
      root.insertAdjacentHTML(
        'beforeend',
        `<style>[data-uni='drawer'][data-keyboard] { max-height: 150px !important }</style>`,
      );
      host.open();
      await rest(
        () => 300,
        () => window.innerHeight,
      );
      field().focus();
      root.scrollTop = 0;
      show({ height: above(), offsetTop: KEYBOARD });
      expect(root.style.getPropertyValue('--keyboard-inset')).toBe('0px');
      await expect
        .poll(() => field().getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(window.innerHeight);
      expect(field().getBoundingClientRect().top).toBeGreaterThanOrEqual(
        root.getBoundingClientRect().top,
      );
    });
  });

  it.each(['top', 'start', 'end'])(
    'only tells the CSS of it at the %s',
    async (side) => {
      mountLifted(`side="${side}" snap-points="full 100px"`, 'auto');
      root.style.inset = side === 'top' ? '0 auto auto 0' : '0 0 auto auto';
      if (side === 'start') root.style.inset = '0 auto auto 0';
      host.open();
      await expect
        .poll(() => root.open && root.getAnimations().length, { timeout: 5000 })
        .toBe(0);
      const before = root.getBoundingClientRect();
      openKeyboard();
      expect(root.style.getPropertyValue('--keyboard-inset')).toBe(
        `${KEYBOARD}px`,
      );
      await wait(100);
      const after = root.getBoundingClientRect();
      expect([after.left, after.top]).toEqual([before.left, before.top]);
    },
  );
});

describe('a page in the background', () => {
  it('closes a drawer that gets no frames', async () => {
    await open();
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    host.close();
    await expect.poll(() => root.open).toBe(false);
  });
});
