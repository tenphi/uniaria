import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PointerType, PressEvent } from './press';
import { createRepeatPress } from './repeat-press';

function press(
  type: PressEvent['type'],
  pointerType: PointerType = 'mouse',
  target = {} as Element,
): PressEvent {
  return {
    type,
    pointerType,
    target,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    x: 0,
    y: 0,
  };
}

/** A repeat press on a counter that stops at `max`. */
function setup(max = Infinity) {
  let stop: (() => void) | undefined;
  let batches = 0;
  const ctx = {
    batch: <T>(fn: () => T) => {
      batches++;
      return fn();
    },
    effect: (effect: () => void | (() => void)) => {
      stop = effect() ?? undefined;
    },
  };
  let count = 0;
  const repeat = createRepeatPress(ctx, {
    onStep: () => {
      if (count >= max) return false;
      count++;
      return true;
    },
  });
  return {
    repeat,
    count: () => count,
    batches: () => batches,
    stop: () => stop?.(),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createRepeatPress', () => {
  it('steps at once, then after 400 ms every 60 ms while held', () => {
    const { repeat, count, batches } = setup();
    repeat.onPressStart(press('pressstart'));
    expect(count()).toBe(1);
    vi.advanceTimersByTime(399);
    expect(count()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(count()).toBe(2);
    vi.advanceTimersByTime(120);
    expect(count()).toBe(4);
    // Each timed step runs in a batch.
    expect(batches()).toBe(3);
    repeat.onPressEnd(press('pressend'));
    repeat.onPress(press('press'));
    vi.advanceTimersByTime(1000);
    expect(count()).toBe(4);
  });

  it('repeats a held key the same way', () => {
    const { repeat, count } = setup();
    repeat.onPressStart(press('pressstart', 'keyboard'));
    vi.advanceTimersByTime(460);
    expect(count()).toBe(3);
  });

  it('stops repeating at a bound, while the press stays held', () => {
    const { repeat, count } = setup(3);
    repeat.onPressStart(press('pressstart'));
    vi.advanceTimersByTime(2000);
    expect(count()).toBe(3);
    expect(repeat.isHeld()).toBe(true);
    repeat.onPressEnd(press('pressend'));
    expect(repeat.isHeld()).toBe(false);
  });

  it('never repeats when the first step fails', () => {
    const { repeat, count } = setup(0);
    repeat.onPressStart(press('pressstart'));
    vi.advanceTimersByTime(2000);
    expect(count()).toBe(0);
  });

  it('steps a touch tap once, on release', () => {
    const { repeat, count } = setup();
    repeat.onPressStart(press('pressstart', 'touch'));
    expect(count()).toBe(0);
    vi.advanceTimersByTime(300);
    repeat.onPressEnd(press('pressend', 'touch'));
    repeat.onPress(press('press', 'touch'));
    expect(count()).toBe(1);
  });

  it('repeats a held touch after 600 ms, adding no step on release', () => {
    const { repeat, count } = setup();
    repeat.onPressStart(press('pressstart', 'touch'));
    vi.advanceTimersByTime(599);
    expect(count()).toBe(0);
    vi.advanceTimersByTime(61);
    expect(count()).toBe(2);
    repeat.onPressEnd(press('pressend', 'touch'));
    repeat.onPress(press('press', 'touch'));
    expect(count()).toBe(2);
  });

  it('steps nothing for a touch that leaves, as for a scroll', () => {
    const { repeat, count } = setup();
    repeat.onPressStart(press('pressstart', 'touch'));
    repeat.onPressEnd(press('pressend', 'touch'));
    vi.advanceTimersByTime(1000);
    expect(count()).toBe(0);
  });

  it('serves one held press at a time', () => {
    const { repeat, count } = setup();
    repeat.onPressStart(press('pressstart'));
    vi.advanceTimersByTime(200);
    // Another button of the same repeat press.
    repeat.onPressStart(press('pressstart'));
    expect(count()).toBe(2);
    vi.advanceTimersByTime(399);
    expect(count()).toBe(2);
    vi.advanceTimersByTime(1);
    expect(count()).toBe(3);
  });

  it('prevents the context menu only while held', () => {
    const { repeat } = setup();
    const menu = () => {
      let isPrevented = false;
      repeat.handlers.contextmenu!({
        preventDefault: () => (isPrevented = true),
      } as unknown as PointerEvent);
      return isPrevented;
    };
    expect(menu()).toBe(false);
    repeat.onPressStart(press('pressstart'));
    expect(menu()).toBe(true);
    repeat.onPressEnd(press('pressend'));
    expect(menu()).toBe(false);
  });

  it('stops with the instance', () => {
    const { repeat, count, stop } = setup();
    repeat.onPressStart(press('pressstart'));
    stop();
    vi.advanceTimersByTime(1000);
    expect(count()).toBe(1);
    expect(repeat.isHeld()).toBe(false);
  });

  describe('ends a hold the press never ends', () => {
    /** A document and window as far as the repeat press listens to them. */
    function inDocument() {
      const view = new EventTarget();
      const doc = Object.assign(new EventTarget(), { defaultView: view });
      const target = { ownerDocument: doc } as unknown as Element;
      const fire = (on: EventTarget, type: string, fields = {}) =>
        on.dispatchEvent(Object.assign(new Event(type), fields));
      return { view, doc, target, fire };
    }

    it('when the window loses focus', () => {
      const { repeat, count } = setup();
      const { view, target, fire } = inDocument();
      repeat.onPressStart(press('pressstart', 'mouse', target));
      fire(view, 'blur');
      vi.advanceTimersByTime(1000);
      expect(count()).toBe(1);
      expect(repeat.isHeld()).toBe(false);
    });

    it('on Escape, and no other key', () => {
      const { repeat, count } = setup();
      const { doc, target, fire } = inDocument();
      repeat.onPressStart(press('pressstart', 'keyboard', target));
      fire(doc, 'keydown', { key: 'Shift' });
      expect(repeat.isHeld()).toBe(true);
      fire(doc, 'keydown', { key: 'Escape' });
      vi.advanceTimersByTime(1000);
      expect(count()).toBe(1);
    });

    it('when a mouse moves with no button down', () => {
      const { repeat } = setup();
      const { doc, target, fire } = inDocument();
      repeat.onPressStart(press('pressstart', 'mouse', target));
      fire(doc, 'pointermove', { pointerType: 'mouse', buttons: 1 });
      fire(doc, 'pointermove', { pointerType: 'pen', buttons: 0 });
      expect(repeat.isHeld()).toBe(true);
      fire(doc, 'pointermove', { pointerType: 'mouse', buttons: 0 });
      expect(repeat.isHeld()).toBe(false);
    });

    it('adding no step when the touch then lifts', () => {
      const { repeat, count } = setup();
      const { view, target, fire } = inDocument();
      repeat.onPressStart(press('pressstart', 'touch', target));
      fire(view, 'blur');
      repeat.onPressEnd(press('pressend', 'touch', target));
      repeat.onPress(press('press', 'touch', target));
      expect(count()).toBe(0);
    });

    it('and stops listening once released', () => {
      const { repeat, count } = setup();
      const { view, target, fire } = inDocument();
      repeat.onPressStart(press('pressstart', 'touch', target));
      repeat.onPressEnd(press('pressend', 'touch', target));
      fire(view, 'blur');
      repeat.onPress(press('press', 'touch', target));
      expect(count()).toBe(1);
    });
  });

  it('numbers the steps of each hold from 1', () => {
    const counts: number[] = [];
    const repeat = createRepeatPress(
      { batch: (fn) => fn(), effect: () => undefined },
      {
        onStep: (_event, count) => {
          counts.push(count);
          return true;
        },
      },
    );
    repeat.onPressStart(press('pressstart'));
    vi.advanceTimersByTime(520);
    repeat.onPressEnd(press('pressend'));
    expect(counts).toEqual([1, 2, 3, 4]);
    // A touch tap's one step, on release, is a new hold's first.
    counts.length = 0;
    repeat.onPressStart(press('pressstart', 'touch'));
    repeat.onPressEnd(press('pressend', 'touch'));
    repeat.onPress(press('press', 'touch'));
    expect(counts).toEqual([1]);
  });

  it('takes other timings', () => {
    let count = 0;
    const repeat = createRepeatPress(
      { batch: (fn) => fn(), effect: () => undefined },
      {
        onStep: () => {
          count++;
          return true;
        },
        delay: 100,
        touchDelay: 200,
        interval: 10,
      },
    );
    repeat.onPressStart(press('pressstart'));
    vi.advanceTimersByTime(120);
    expect(count).toBe(4);
    repeat.onPressEnd(press('pressend'));
    count = 0;
    repeat.onPressStart(press('pressstart', 'touch'));
    vi.advanceTimersByTime(199);
    expect(count).toBe(0);
    vi.advanceTimersByTime(1);
    expect(count).toBe(1);
  });
});
