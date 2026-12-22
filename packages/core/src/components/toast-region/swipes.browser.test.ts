/**
 * What ToastRegion's scenarios leave out of swiping, since real input can't
 * time it on a busy machine: flicks, which need events with times of their
 * own. And what a toast is allowed while a finger holds it.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { createHostBinder } from '../../dom/host-binder';
import { createInstance, defineBehavior } from '../../runtime';
import { createSwipes } from './swipes';
import type { Swipes, ToastSwipeDirection } from './swipes';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** One toast of 200 by 40 px, with the word "Saved" at its start. */
function mount({
  directions = ['end'],
  style = '',
}: {
  readonly directions?: readonly ToastSwipeDirection[];
  readonly style?: string;
} = {}) {
  const allowed = { canDismiss: true };
  const dismissed: string[] = [];
  let swipes!: Swipes;
  const toasts = defineBehavior({
    name: 'toasts',
    parts: ['root'],
    itemParts: ['toast'],
    props: {},
    setup(ctx) {
      swipes = createSwipes(ctx, {
        toast: (key) => ctx.itemElement('toast', key) as HTMLElement | null,
        directions: () => directions,
        canDismiss: () => allowed.canDismiss,
        onDismiss: (key) => dismissed.push(key),
      });
      return swipes;
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, _part, key) => ({
      attrs: { 'data-swipe': api.of(key)?.direction },
      on: {
        pointerdown: (event: PointerEvent) => api.onPointerDown(key, event),
      },
    }),
  });
  const toast = document.createElement('div');
  toast.style.cssText = `position: fixed; left: 50px; top: 50px; width: 200px; height: 40px; ${style}`;
  toast.textContent = 'Saved';
  const host = document.createElement('uni-toasts');
  const root = document.createElement('div');
  root.append(toast);
  host.append(root);
  document.body.append(host);
  const instance = createInstance(toasts, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  binder.attachItem('toast', 'a', toast);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  return { toast, swipes, dismissed, allowed };
}

let time = 0;

function send(
  type: string,
  on: EventTarget,
  [x, y]: readonly [number, number],
  pointerType = 'touch',
) {
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType,
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, 'timeStamp', { value: time });
  on.dispatchEvent(event);
}

/** Presses at 150, 70 and moves to each x in turn, `gap` ms apart. */
function swipe(toast: Element, stops: readonly number[], gap = 16) {
  time = performance.now();
  send('pointerdown', toast, [150, 70]);
  let last = 150;
  for (const x of stops) {
    time += gap;
    last = 150 + x;
    send('pointermove', document, [last, 70]);
  }
  return {
    release(rest = 0) {
      time += rest;
      send('pointerup', document, [last, 70]);
    },
  };
}

describe('createSwipes', () => {
  it('a flick closes a toast short of half its width', () => {
    const { toast, swipes, dismissed } = mount();
    const gesture = swipe(toast, [10, 25, 45]);
    expect(swipes.of('a')).toEqual({ x: 45, y: 0, isSwiping: true });
    gesture.release();
    expect(dismissed).toEqual(['a']);
    expect(swipes.of('a')).toEqual({
      x: 45,
      y: 0,
      isSwiping: false,
      direction: 'end',
    });
  });

  it('the same distance with a rest before letting go puts it back', () => {
    const { toast, swipes, dismissed } = mount();
    swipe(toast, [10, 25, 45]).release(100);
    expect(dismissed).toEqual([]);
    expect(swipes.of('a')).toBeUndefined();
    expect(swipes.isSwiping()).toBe(false);
  });

  it('a flick back puts it back, even past half', () => {
    const { toast, swipes, dismissed } = mount();
    swipe(toast, [80, 150, 140, 125, 110]).release();
    expect(dismissed).toEqual([]);
    expect(swipes.of('a')).toBeUndefined();
  });

  it('a flick against the allowed direction puts it back', () => {
    const { toast, dismissed } = mount();
    swipe(toast, [-10, -40, -90]).release();
    expect(dismissed).toEqual([]);
  });

  it('a mouse swipes from text only when the text can’t be selected', () => {
    const point = [58, 60] as const;
    const press = (toast: Element) => {
      time = performance.now();
      send('pointerdown', toast, point, 'mouse');
      time += 100;
      send('pointermove', document, [point[0] + 60, point[1]], 'mouse');
    };
    const selectable = mount();
    press(selectable.toast);
    expect(selectable.swipes.isSwiping()).toBe(false);
    send('pointerup', document, point, 'mouse');
    selectable.toast.remove();

    const label = mount({
      style: '-webkit-user-select: none; user-select: none',
    });
    press(label.toast);
    expect(label.swipes.isSwiping()).toBe(true);
  });

  it('a toast that stopped being dismissable in the meantime goes back', () => {
    const { toast, swipes, dismissed, allowed } = mount();
    const gesture = swipe(toast, [60, 150]);
    allowed.canDismiss = false;
    gesture.release();
    expect(dismissed).toEqual([]);
    expect(swipes.of('a')).toBeUndefined();
  });

  it('one that closes on its own stays where it is, and forgets the finger', () => {
    const { toast, swipes, dismissed } = mount();
    const gesture = swipe(toast, [60, 90]);
    swipes.release('a');
    expect(swipes.of('a')).toEqual({ x: 90, y: 0, isSwiping: false });
    gesture.release();
    expect(dismissed).toEqual([]);
    expect(swipes.of('a')).toEqual({ x: 90, y: 0, isSwiping: false });
    swipes.keep([]);
    expect(swipes.of('a')).toBeUndefined();
  });

  it('takes its touch-action off a toast that can’t be swiped any more', () => {
    const { toast, swipes, allowed } = mount();
    swipes.followTouch('a');
    expect(toast.style.touchAction).toBe('pan-y pinch-zoom');
    allowed.canDismiss = false;
    swipes.followTouch('a');
    expect(toast.style.touchAction).toBe('');
    toast.style.touchAction = 'none';
    allowed.canDismiss = true;
    swipes.followTouch('a');
    expect(toast.style.touchAction).toBe('none');
  });
});
