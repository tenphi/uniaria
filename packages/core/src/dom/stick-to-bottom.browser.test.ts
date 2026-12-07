import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands } from 'vitest/browser';

import { createInstance, defineBehavior } from '../runtime';
import { createBinder } from './binder';
import { createStickToBottom } from './stick-to-bottom';

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerMove(selector: string, where: 'center'): Promise<void>;
  uniWheel(deltaX: number, deltaY: number): Promise<void>;
};

/** A log whose scroller is its root. */
const log = defineBehavior({
  name: 'log',
  parts: ['root'],
  props: {},
  setup(ctx) {
    return createStickToBottom(ctx, { part: 'root' });
  },
  expose: ({ api }) => ({
    isFollowing: api.isFollowing(),
    isAtBottom: api.isAtBottom(),
    hasUnseen: api.hasUnseen(),
  }),
  connect: () => ({ root: { attrs: {} } }),
});

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/**
 * Sets whether the window matches `(prefers-reduced-motion: reduce)`, which
 * some engines in CI report on their own.
 */
function prefersReducedMotion(isReduced: boolean) {
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query === '(prefers-reduced-motion: reduce)'
      ? ({ matches: isReduced, media: query } as MediaQueryList)
      : matchMedia(query),
  );
}

/** A 100px log of `count` 30px rows. */
function render(count = 10, style = '') {
  const scroller = document.createElement('div');
  scroller.style.cssText = `height: 100px; overflow-y: auto; ${style}`;
  for (let index = 0; index < count; index++) scroller.append(row(index));
  document.body.append(scroller);
  const instance = createInstance(log, {});
  const binder = createBinder(instance);
  binder.attach('root', scroller);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const state = () => instance.getState();
  const end = () => scroller.scrollHeight - scroller.clientHeight;
  /** A row's top relative to the view. */
  const topOf = (element: Element) =>
    element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  return { instance, scroller, state, end, topOf };
}

function row(index: number, height = 30) {
  const element = document.createElement('p');
  element.style.cssText = `height: ${height}px; margin: 0`;
  element.textContent = `Row ${index}`;
  return element;
}

const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

describe('createStickToBottom', () => {
  it('starts at the end and follows rows as they arrive', async () => {
    const { scroller, state, end } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    expect(state()).toEqual({
      isFollowing: true,
      isAtBottom: true,
      hasUnseen: false,
    });
    scroller.append(row(10), row(11));
    await expect.poll(() => scroller.scrollTop).toBe(end());
    expect(end()).toBe(260);
  });

  it('follows a row that grows, as a streamed reply does', async () => {
    const { scroller, end } = render();
    const last = scroller.lastElementChild as HTMLElement;
    last.style.height = '90px';
    await expect.poll(() => scroller.scrollTop).toBe(end());
    expect(end()).toBe(260);
  });

  it('lets go on a wheel up, keeps the place and reports unseen rows', async () => {
    const { scroller, state, end, topOf } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    expect(state().isFollowing).toBe(false);
    scroller.scrollTop = 100;
    await expect.poll(() => state().isAtBottom).toBe(false);
    const inView = scroller.children[4]!;
    const before = topOf(inView);
    scroller.append(row(10));
    await expect.poll(() => state().hasUnseen).toBe(true);
    expect(scroller.scrollTop).toBe(100);
    expect(topOf(inView)).toBe(before);
  });

  it('follows again at the bottom, and clears unseen', async () => {
    const { scroller, state, end } = render();
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    scroller.scrollTop = 0;
    scroller.append(row(10));
    await expect.poll(() => state().hasUnseen).toBe(true);
    scroller.scrollTop = end();
    await expect.poll(() => state().isFollowing).toBe(true);
    expect(state().hasUnseen).toBe(false);
    scroller.append(row(11));
    await expect.poll(() => scroller.scrollTop).toBe(end());
  });

  it('lets go on a scroll up, as by the scrollbar', async () => {
    const { scroller, state, end } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    await frame();
    scroller.scrollTop = 50;
    await expect.poll(() => state().isFollowing).toBe(false);
  });

  it('follows again when the scrollbar comes back to the end', async () => {
    const { scroller, state, end } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    // Following measured the end again once the rows were seen, which
    // scrolled nothing.
    await frame();
    await frame();
    scroller.scrollTop = 50;
    await expect.poll(() => state().isFollowing).toBe(false);
    scroller.scrollTop = end();
    await expect.poll(() => state().isFollowing).toBe(true);
    scroller.append(row(10));
    await expect.poll(() => scroller.scrollTop).toBe(end());
    expect(state()).toEqual({
      isFollowing: true,
      isAtBottom: true,
      hasUnseen: false,
    });
  });

  it('keeps following when a wheel scrolls a scroller inside a row', async () => {
    const { scroller, state, end } = render();
    const code = document.createElement('pre');
    code.id = 'code';
    code.style.cssText = 'height: 60px; margin: 0; overflow-y: auto';
    code.textContent = Array.from({ length: 20 }, (_, i) => `${i}`).join('\n');
    scroller.append(code);
    await expect.poll(() => scroller.scrollTop).toBe(end());
    code.scrollTop = code.scrollHeight;
    const codeTop = code.scrollTop;
    await mouse.uniPointerMove('#code', 'center');
    await mouse.uniWheel(0, -40);
    await expect.poll(() => code.scrollTop).toBeLessThan(codeTop);
    expect(state().isFollowing).toBe(true);
    scroller.append(row(10));
    await expect.poll(() => scroller.scrollTop).toBe(end());
    // At its top, the wheel goes on to the log, which lets go.
    code.scrollTop = 0;
    await mouse.uniPointerMove('#code', 'center');
    await mouse.uniWheel(0, -40);
    await expect.poll(() => state().isFollowing).toBe(false);
  });

  it('keeps the rows in view still when rows go in above', async () => {
    const { scroller, state, topOf } = render();
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    scroller.scrollTop = 60;
    await expect.poll(() => state().isAtBottom).toBe(false);
    await frame();
    const inView = scroller.children[3]!;
    const before = topOf(inView);
    scroller.prepend(row(-2), row(-1));
    await expect.poll(() => scroller.scrollTop).toBe(120);
    expect(topOf(inView)).toBe(before);
    // Nothing arrived below.
    expect(state().hasUnseen).toBe(false);
  });

  it('keeps its place when a row above the view grows', async () => {
    const { scroller, state, topOf } = render();
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    scroller.scrollTop = 120;
    await expect.poll(() => state().isAtBottom).toBe(false);
    await frame();
    const inView = scroller.children[5]!;
    const before = topOf(inView);
    (scroller.children[1] as HTMLElement).style.height = '80px';
    await expect.poll(() => scroller.scrollTop).toBe(170);
    expect(topOf(inView)).toBe(before);
  });

  it('keeps the top row in view still when it is clipped and grows', async () => {
    const { scroller, state, topOf } = render();
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    // Row 2 is clipped by 15px; row 3 is the first whose top is in view.
    scroller.scrollTop = 75;
    await expect.poll(() => state().isAtBottom).toBe(false);
    await frame();
    const next = scroller.children[3]!;
    const before = topOf(next);
    (scroller.children[2] as HTMLElement).style.height = '60px';
    await expect.poll(() => topOf(next)).toBe(before);
    expect(scroller.scrollTop).toBe(105);
  });

  it('keeps the distance from the end for content it can’t track', async () => {
    const { instance, scroller, state, end } = render(0);
    const block = document.createElement('pre');
    block.style.cssText = 'height: 400px; margin: 0';
    scroller.append(block);
    await expect.poll(() => scroller.scrollTop).toBe(end());
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    scroller.scrollTop = 200;
    await expect.poll(() => state().isAtBottom).toBe(false);
    await frame();
    const fromEnd = end() - scroller.scrollTop;
    instance.api.keepDistanceFromEnd();
    // One block that grows at its top.
    block.style.paddingTop = '50px';
    await expect.poll(() => end() - scroller.scrollTop).toBe(fromEnd);
  });

  it('scrolls to the end and follows on scrollToBottom', async () => {
    const { instance, scroller, state, end } = render();
    instance.api.release();
    scroller.scrollTop = 0;
    await expect.poll(() => state().isFollowing).toBe(false);
    instance.api.scrollToBottom();
    expect(state().isFollowing).toBe(true);
    await expect.poll(() => scroller.scrollTop).toBe(end());
    scroller.append(row(10));
    await expect.poll(() => scroller.scrollTop).toBe(end());
  });

  it('scrolls smoothly when asked, but at once under reduced motion', async () => {
    const { instance, scroller, state, end } = render();
    instance.api.release();
    scroller.scrollTop = 0;
    await expect.poll(() => state().isFollowing).toBe(false);
    prefersReducedMotion(false);
    // Recorded, not run: the animation would race the rest of the test.
    const scrollTo = vi
      .spyOn(scroller, 'scrollTo')
      .mockImplementation(() => undefined);
    instance.api.scrollToBottom({ behavior: 'smooth' });
    expect(scrollTo).toHaveBeenCalledWith({ top: end(), behavior: 'smooth' });

    scrollTo.mockClear();
    instance.api.release();
    vi.mocked(window.matchMedia).mockRestore();
    prefersReducedMotion(true);
    instance.api.scrollToBottom({ behavior: 'smooth' });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scroller.scrollTop).toBe(end());
    expect(state().isFollowing).toBe(true);
  });

  it('lets go on an up key, but not one a field inside takes', async () => {
    const { scroller, state, end } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    const input = document.createElement('input');
    scroller.append(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    );
    expect(state().isFollowing).toBe(true);
    scroller.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }),
    );
    expect(state().isFollowing).toBe(false);
  });

  it('turns the browser’s own anchoring off, unless the scroller sets it', () => {
    const { scroller } = render();
    expect(scroller.style.getPropertyValue('overflow-anchor')).toBe('none');
    document.body.replaceChildren();
    const own = render(10, 'overflow-anchor: auto;');
    expect(own.scroller.style.getPropertyValue('overflow-anchor')).toBe('auto');
  });

  it('stops following when the instance stops', async () => {
    const { scroller, end } = render();
    await expect.poll(() => scroller.scrollTop).toBe(end());
    for (const stop of stops.splice(0)) stop();
    expect(scroller.style.getPropertyValue('overflow-anchor')).toBe('');
    const top = scroller.scrollTop;
    scroller.append(row(10));
    await frame();
    await frame();
    expect(scroller.scrollTop).toBe(top);
  });
});
