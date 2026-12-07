import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { avoidKeyboard, trackViewport } from './viewport';
import type { ViewportState } from './viewport';

/**
 * A visual viewport the test moves, as a phone's moves when the on-screen
 * keyboard opens: Chromium on a desktop has no keyboard to open. Its
 * primary pointer is coarse, as a phone's is, until the test says not.
 */
function fakeViewport() {
  const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const originalMatchMedia = window.matchMedia;
  const pointer = { isCoarse: true };
  window.matchMedia = (query: string) => {
    const list = originalMatchMedia.call(window, query);
    if (query !== '(pointer: coarse)') return list;
    return Object.create(list, {
      matches: { get: () => pointer.isCoarse },
    }) as MediaQueryList;
  };
  const target = new EventTarget();
  const state = {
    width: document.documentElement.clientWidth,
    height: window.innerHeight,
    offsetTop: 0,
    offsetLeft: 0,
    scale: 1,
  };
  for (const key of Object.keys(state) as (keyof typeof state)[]) {
    Object.defineProperty(target, key, { get: () => state[key] });
  }
  Object.defineProperty(window, 'visualViewport', {
    value: target,
    configurable: true,
  });
  return {
    /** Changes the viewport and reports it as the browser does. */
    set(next: Partial<typeof state>, type: 'resize' | 'scroll' = 'resize') {
      Object.assign(state, next);
      target.dispatchEvent(new Event(type));
    },
    /** Whether the primary pointer is coarse, as on a touch screen. */
    setCoarse(isCoarse: boolean) {
      pointer.isCoarse = isCoarse;
    },
    restore() {
      window.matchMedia = originalMatchMedia;
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    },
  };
}

const KEYBOARD = 300;
const height = () => window.innerHeight;
const cleanups: (() => void)[] = [];
let viewport: ReturnType<typeof fakeViewport>;

beforeEach(() => {
  viewport = fakeViewport();
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  viewport.restore();
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
});

function field(name = 'Message') {
  const input = document.createElement('input');
  input.setAttribute('aria-label', name);
  document.body.append(input);
  return input;
}

function track() {
  const host = document.createElement('div');
  document.body.append(host);
  const seen: ViewportState[] = [];
  const stop = trackViewport(host, { onChange: (state) => seen.push(state) });
  cleanups.push(stop);
  const variable = (name: string) => host.style.getPropertyValue(name);
  return { host, seen, stop, variable, last: () => seen.at(-1)! };
}

const openKeyboard = () => viewport.set({ height: height() - KEYBOARD });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe('trackViewport', () => {
  it('writes the viewport at the start, and reports it once', () => {
    const { host, seen, variable } = track();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      keyboardHeight: 0,
      keyboardInset: 0,
      height: height(),
      offsetTop: 0,
      scale: 1,
      safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    expect(variable('--keyboard-inset')).toBe('0px');
    expect(variable('--visual-viewport-height')).toBe(`${height()}px`);
    expect(variable('--visual-viewport-top')).toBe('0px');
    expect(host.hasAttribute('data-keyboard')).toBe(false);
  });

  it('measures the keyboard a field opens, and less inset while the page pans', () => {
    const input = field();
    const { host, last, variable } = track();
    input.focus();
    openKeyboard();
    expect(last()).toMatchObject({
      keyboardHeight: KEYBOARD,
      keyboardInset: KEYBOARD,
      height: height() - KEYBOARD,
    });
    expect(variable('--keyboard-inset')).toBe(`${KEYBOARD}px`);
    expect(host.hasAttribute('data-keyboard')).toBe(true);
    // iOS scrolls the visual viewport to keep the field in view.
    viewport.set({ offsetTop: 120 }, 'scroll');
    expect(last()).toMatchObject({
      keyboardHeight: KEYBOARD,
      keyboardInset: KEYBOARD - 120,
      offsetTop: 120,
    });
    expect(variable('--visual-viewport-top')).toBe('120px');
  });

  it('drops the inset as focus leaves, before the page shows the keyboard gone', () => {
    const input = field();
    const { host, last } = track();
    input.focus();
    openKeyboard();
    input.blur();
    expect(last()).toMatchObject({ keyboardHeight: 0, keyboardInset: 0 });
    expect(host.hasAttribute('data-keyboard')).toBe(false);
    // Halfway closed, as a browser that resizes on the way reports it.
    viewport.set({ height: height() - KEYBOARD / 2 });
    expect(last().keyboardInset).toBe(0);
    viewport.set({ height: height() });
    expect(last().keyboardInset).toBe(0);
    // Gone, the inset follows the page again.
    viewport.set({ height: height() - 40 });
    expect(last().keyboardInset).toBe(40);
  });

  it('reports what the page shows a second after focus left, if it still shows a cover', async () => {
    const input = field();
    const { last } = track();
    input.focus();
    openKeyboard();
    input.blur();
    expect(last().keyboardInset).toBe(0);
    await wait(1100);
    expect(last().keyboardInset).toBe(KEYBOARD);
  });

  it('keeps the keyboard open as focus moves from one field to the next', () => {
    const first = field('First');
    const second = field('Second');
    const { seen, last } = track();
    first.focus();
    openKeyboard();
    const opened = seen.length;
    second.focus();
    expect(last()).toMatchObject({
      keyboardHeight: KEYBOARD,
      keyboardInset: KEYBOARD,
    });
    expect(
      seen.slice(opened).map((state) => state.keyboardInset),
    ).not.toContain(0);
  });

  it('reports no keyboard under a fine pointer, as when a desktop window shrinks', () => {
    viewport.setCoarse(false);
    const input = field();
    const { host, last, variable } = track();
    input.focus();
    // A desktop window resized, or DevTools docked, with a field focused.
    viewport.set({ height: height() - KEYBOARD });
    expect(last()).toMatchObject({
      keyboardHeight: 0,
      height: height() - KEYBOARD,
    });
    expect(host.hasAttribute('data-keyboard')).toBe(false);
    expect(variable('--visual-viewport-height')).toBe(
      `${height() - KEYBOARD}px`,
    );
  });

  it('counts no inset for a pinch-zoomed page without a keyboard', () => {
    const { last } = track();
    viewport.set({
      scale: 2,
      width: document.documentElement.clientWidth / 2,
      height: height() / 2,
      offsetTop: 100,
    });
    expect(last()).toMatchObject({ keyboardInset: 0, scale: 2 });
  });

  it('leaves a scrollbar out of the width', () => {
    const { last } = track();
    const width = document.documentElement.clientWidth;
    viewport.set({ width: width + 15 });
    expect(last().width).toBe(width);
  });

  it('removes what it wrote, and shares one set of listeners per window', () => {
    const input = field();
    const first = track();
    const second = track();
    first.stop();
    expect(first.variable('--keyboard-inset')).toBe('');
    expect(first.host.hasAttribute('data-keyboard')).toBe(false);
    input.focus();
    openKeyboard();
    expect(second.last().keyboardInset).toBe(KEYBOARD);
    expect(first.seen).toHaveLength(1);
    second.stop();
    const key = Symbol.for('@uniaria/viewport/v1');
    expect(key in window).toBe(false);
    // Only the hosts and the field are left: the probes went too.
    expect(document.body.children).toHaveLength(3);
  });
});

describe('avoidKeyboard', () => {
  function bar(style = '') {
    const element = document.createElement('div');
    element.textContent = 'Composer';
    element.style.cssText = `position: fixed; left: 0; bottom: 0; width: 200px; height: 40px; ${style}`;
    document.body.append(element);
    return element;
  }

  it('lifts an element the keyboard covers, and puts it back as focus leaves', () => {
    const input = field();
    const element = bar();
    cleanups.push(avoidKeyboard(element));
    expect(element.style.translate).toBe('');
    input.focus();
    openKeyboard();
    expect(element.style.translate).toBe(`0px -${KEYBOARD}px`);
    expect(element.hasAttribute('data-keyboard')).toBe(true);
    expect(element.getBoundingClientRect().bottom).toBeCloseTo(
      height() - KEYBOARD,
      0,
    );
    input.blur();
    expect(element.style.translate).toBe('');
    expect(element.hasAttribute('data-keyboard')).toBe(false);
  });

  it('keeps its own translate, percentages too', () => {
    const input = field();
    const centered = bar('left: 50%; translate: -50%');
    const raised = bar('bottom: 20px; translate: 0 -50%');
    const own = raised.style.translate;
    cleanups.push(avoidKeyboard(centered), avoidKeyboard(raised));
    input.focus();
    openKeyboard();
    expect(centered.style.translate).toBe(`-50% -${KEYBOARD}px`);
    // 20px up already, and half its 40px: 40px of the 300 aren't covered.
    expect(raised.style.translate).toBe(`0px calc(-50% - ${KEYBOARD - 40}px)`);
    input.blur();
    expect(centered.style.translate).toBe('-50%');
    expect(raised.style.translate).toBe(own);
  });

  it('lifts less while the page pans, and leaves an element below the page alone', () => {
    const input = field();
    const element = bar();
    const below = bar(`bottom: auto; top: ${height() + 10}px`);
    cleanups.push(avoidKeyboard(element), avoidKeyboard(below));
    input.focus();
    openKeyboard();
    viewport.set({ offsetTop: 100 }, 'scroll');
    return new Promise<void>((done) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          expect(element.style.translate).toBe(`0px -${KEYBOARD - 100}px`);
          expect(below.style.translate).toBe('');
          done();
        });
      });
    });
  });

  it('lifts again when bound again while a transition takes it down', async () => {
    const input = field();
    const element = bar('transition: translate 200ms linear');
    const stop = avoidKeyboard(element);
    input.focus();
    openKeyboard();
    expect(element.style.translate).toBe(`0px -${KEYBOARD}px`);
    await wait(250);
    // Bound again, as an effect that runs again does, with the keyboard
    // still open: the cleanup starts a transition back down.
    stop();
    cleanups.push(avoidKeyboard(element));
    expect(element.style.translate).toBe(`0px -${KEYBOARD}px`);
    await wait(250);
    expect(element.getBoundingClientRect().bottom).toBeCloseTo(
      height() - KEYBOARD,
      0,
    );
    input.blur();
    expect(element.style.translate).toBe('');
  });

  it('lifts nothing under a fine pointer', () => {
    viewport.setCoarse(false);
    const input = field();
    const element = bar();
    cleanups.push(avoidKeyboard(element));
    input.focus();
    openKeyboard();
    expect(element.style.translate).toBe('');
    expect(element.hasAttribute('data-keyboard')).toBe(false);
  });

  it('puts its own translate back on cleanup', () => {
    const input = field();
    const element = bar('translate: 4px');
    const stop = avoidKeyboard(element);
    input.focus();
    openKeyboard();
    expect(element.style.translate).not.toBe('4px');
    stop();
    expect(element.style.translate).toBe('4px');
    expect(element.hasAttribute('data-keyboard')).toBe(false);
    expect(document.body.children).toHaveLength(2);
  });
});
