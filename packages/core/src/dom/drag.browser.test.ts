import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createHostBinder } from './host-binder';
import { createDrag } from './drag';
import type { DragDetail, DragOptions } from './drag';

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
};
let isHeld = false;

type Options = Partial<Omit<DragOptions, 'part'>>;

function mount(options: Options = {}, style = '') {
  const log: string[] = [];
  const details: DragDetail[] = [];
  const record = (detail: DragDetail) => {
    details.push(detail);
    log.push(
      `${detail.type} ${detail.pointerType} ${detail.deltaX},${detail.deltaY}` +
        (detail.isCanceled ? ' canceled' : ''),
    );
  };
  const handle = defineBehavior({
    name: 'handle',
    parts: ['root'],
    props: { isDisabled: prop(false) },
    setup(ctx) {
      return createDrag(ctx, {
        part: 'root',
        isDisabled: ctx.props.isDisabled,
        onDragStart: record,
        onDrag: record,
        onDragEnd: record,
        ...options,
      });
    },
    expose: ({ api }) => ({ isDragging: api.isDragging() }),
    connect: ({ api }) => ({
      root: { attrs: { tabindex: '0' }, on: api.handlers },
    }),
  });
  const element = document.createElement('div');
  element.id = 'handle';
  element.setAttribute(
    'style',
    `width: 40px; height: 40px; margin: 40px; ${style}`,
  );
  const target = document.createElement('div');
  target.id = 'target';
  target.setAttribute('style', 'width: 40px; height: 40px; margin: 40px');
  // A custom element's host, so the binder delegates the part's listeners.
  const host = document.createElement('uni-handle');
  host.append(element);
  document.body.append(host, target);
  const instance = createInstance(handle, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', element);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const box = element.getBoundingClientRect();
  const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return { instance, binder, element, target, log, details, center };
}

const stops: (() => void)[] = [];
afterEach(async () => {
  if (isHeld) await mouse.uniPointerUp('left');
  isHeld = false;
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** A synthetic pointer event, for exact coordinates. */
function pointer(
  type: string,
  init: PointerEventInit & { x: number; y: number },
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 9,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    clientX: init.x,
    clientY: init.y,
    ...init,
  });
  on.dispatchEvent(event);
  return event;
}

describe('createDrag', () => {
  it('reports the moves of a mouse drag, measured from the press', () => {
    const { element, log, details, center, instance } = mount();
    const down = pointer('pointerdown', center, element);
    expect(down.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(element);
    expect(element.matches(':focus-visible')).toBe(false);
    expect(log).toEqual([]);
    pointer('pointermove', { x: center.x + 5, y: center.y });
    expect(instance.getState().isDragging).toBe(true);
    pointer('pointermove', { x: center.x + 12, y: center.y - 3 });
    pointer('pointerup', { x: center.x + 12, y: center.y - 3 });
    expect(log).toEqual([
      'dragstart mouse 0,0',
      'drag mouse 5,0',
      'drag mouse 7,-3',
      'dragend mouse 0,0',
    ]);
    expect(details[2]).toMatchObject({ offsetX: 12, offsetY: -3 });
    expect(details[2]?.x).toBe(center.x + 12);
    expect(details[3]).toMatchObject({ offsetX: 12, isCanceled: false });
    expect(details[0]?.target).toBe(element);
    expect(details[1]?.event.type).toBe('pointermove');
    expect(details[3]?.event.type).toBe('pointerup');
    expect(instance.getState().isDragging).toBe(false);
  });

  it('waits for the threshold before starting', () => {
    const { element, log, center } = mount({ threshold: 6 });
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 4, y: center.y + 5 });
    expect(log).toEqual([]);
    pointer('pointermove', { x: center.x + 4, y: center.y + 6 });
    pointer('pointerup', { x: center.x + 4, y: center.y + 6 });
    expect(log).toEqual([
      'dragstart mouse 0,0',
      'drag mouse 4,6',
      'dragend mouse 0,0',
    ]);
  });

  it('reports nothing for a press that lifts before the threshold', () => {
    const { element, log, center, instance } = mount({ threshold: 6 });
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 2, y: center.y });
    pointer('pointerup', { x: center.x + 2, y: center.y });
    expect(log).toEqual([]);
    expect(instance.getState().isDragging).toBe(false);
  });

  it('lets the press go when onDragStart returns false', () => {
    const { element, log, center, instance } = mount({
      onDragStart: () => false,
    });
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointermove', { x: center.x + 20, y: center.y });
    pointer('pointerup', { x: center.x + 20, y: center.y });
    expect(log).toEqual([]);
    expect(instance.getState().isDragging).toBe(false);
  });

  it('ignores another button, a second finger and other pointers', () => {
    const { element, log, center } = mount();
    pointer('pointerdown', { ...center, button: 2 }, element);
    pointer(
      'pointerdown',
      { ...center, pointerType: 'touch', isPrimary: false },
      element,
    );
    pointer('pointermove', { x: center.x + 10, y: center.y });
    expect(log).toEqual([]);
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y, pointerId: 3 });
    expect(log).toEqual([]);
    pointer('pointerup', center);
  });

  it('cancels on pointercancel', () => {
    const { element, log, center } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointercancel', { x: center.x + 10, y: center.y });
    expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
  });

  it('ends when a mouse moves with no button down', () => {
    const { element, log, center, instance } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointermove', { x: center.x + 20, y: center.y, buttons: 0 });
    expect(log).toEqual([
      'dragstart mouse 0,0',
      'drag mouse 10,0',
      'dragend mouse 0,0',
    ]);
    expect(instance.getState().isDragging).toBe(false);
  });

  it('ends a drag whose release was missed when a new one starts', () => {
    const { element, log, center } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointerdown', { ...center, pointerId: 10 }, element);
    expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
    pointer('pointermove', { x: center.x + 4, y: center.y, pointerId: 10 });
    expect(log.at(-1)).toBe('drag mouse 4,0');
    pointer('pointerup', { ...center, pointerId: 10 });
  });

  it('ends the missed drag before shouldStart hears the new press', () => {
    const order: string[] = [];
    const { element, center } = mount({
      shouldStart: (event) => {
        order.push(`shouldStart ${event.pointerId}`);
        return true;
      },
      onDragEnd: () => order.push('end'),
    });
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointerdown', { ...center, pointerId: 10 }, element);
    expect(order).toEqual(['shouldStart 9', 'end', 'shouldStart 10']);
    pointer('pointerup', { ...center, pointerId: 10 });
  });

  it('cancels on Escape only when asked, and prevents its default', () => {
    const { element, log, center } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    const ignored = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(ignored);
    expect(ignored.defaultPrevented).toBe(false);
    expect(log.at(-1)).toBe('drag mouse 10,0');
    pointer('pointerup', center);

    const other = mount({ shouldCancelOnEscape: () => true });
    pointer('pointerdown', other.center, other.element);
    pointer('pointermove', { x: other.center.x + 10, y: other.center.y });
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    other.element.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(other.log.at(-1)).toBe('dragend mouse 0,0 canceled');
    // The end carries the key that canceled it, where the pointer last was.
    expect(other.details.at(-1)?.event).toBe(escape);
    expect(other.details.at(-1)?.x).toBe(other.center.x + 10);
    // The release that follows reports nothing more.
    pointer('pointerup', other.center);
    expect(other.log.at(-1)).toBe('dragend mouse 0,0 canceled');
  });

  it('moves one step for each arrow key', () => {
    const { element, log, details } = mount();
    element.focus();
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    expect(log.filter((line) => line.startsWith('drag '))).toEqual([
      'drag keyboard 1,0',
      'drag keyboard -1,0',
      'drag keyboard 0,-1',
      'drag keyboard 0,1',
    ]);
    expect(log).toHaveLength(12);
    const box = element.getBoundingClientRect();
    expect(details[1]?.x).toBe(box.left + box.width / 2);
    expect(details[1]?.event.type).toBe('keydown');
  });

  it('leaves the arrow keys alone when the keyboard is off', () => {
    const { element, log } = mount({ allowsKeyboard: () => false });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(log).toEqual([]);
  });

  it('does nothing while disabled and cancels a drag when disabled', () => {
    const { element, log, center, instance } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    instance.setProps({ isDisabled: true });
    instance.sync();
    expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
    expect(instance.getState().isDragging).toBe(false);
    log.length = 0;
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(log).toEqual([]);
    pointer('pointerup', center);
  });

  it('cancels a drag when stopped', () => {
    const { element, log, center, instance } = mount();
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    instance.stop();
    expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
    pointer('pointermove', { x: center.x + 20, y: center.y });
    expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
  });

  it('says what ended it, canceled unless released', () => {
    const ends: string[] = [];
    const { element, center, instance } = mount({
      shouldCancelOnEscape: () => true,
      onDragStart: (detail) => {
        expect(detail.cause).toBeUndefined();
      },
      onDragEnd: (detail) => {
        ends.push(`${detail.cause}${detail.isCanceled ? ' canceled' : ''}`);
      },
    });
    const drag = () => {
      pointer('pointerdown', center, element);
      pointer('pointermove', { x: center.x + 10, y: center.y });
    };
    drag();
    pointer('pointerup', center);
    drag();
    pointer('pointermove', { x: center.x + 20, y: center.y, buttons: 0 });
    drag();
    pointer('pointercancel', center);
    drag();
    pointer('pointerdown', { ...center, pointerId: 10 }, element);
    pointer('pointerup', { ...center, pointerId: 10 });
    drag();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    drag();
    window.dispatchEvent(new FocusEvent('blur'));
    drag();
    (instance.api as { cancel(): void }).cancel();
    drag();
    instance.setProps({ isDisabled: true });
    instance.sync();
    instance.setProps({ isDisabled: false });
    instance.sync();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      }),
    );
    drag();
    instance.stop();
    expect(ends).toEqual([
      'release',
      'release',
      'pointercancel canceled',
      'press canceled',
      'escape canceled',
      'blur canceled',
      'cancel canceled',
      'disabled canceled',
      'release',
      'stop canceled',
    ]);
  });

  it('leaves a press shouldStart refuses alone', () => {
    const { element, log, center } = mount({
      shouldStart: (event) => !event.altKey,
    });
    const refused = pointer(
      'pointerdown',
      { ...center, altKey: true },
      element,
    );
    expect(refused.defaultPrevented).toBe(false);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    pointer('pointerup', { x: center.x + 10, y: center.y });
    expect(log).toEqual([]);
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 10, y: center.y });
    expect(log.at(-1)).toBe('drag mouse 10,0');
    pointer('pointerup', center);
  });

  it('drags only with the pointers asked for, without touch-action when not touch', () => {
    const { element, log, center } = mount({ pointerTypes: ['mouse'] });
    expect(element.style.touchAction).toBe('');
    const touch = pointer(
      'pointerdown',
      { ...center, pointerType: 'touch' },
      element,
    );
    expect(touch.defaultPrevented).toBe(false);
    pointer('pointermove', {
      x: center.x + 10,
      y: center.y,
      pointerType: 'touch',
    });
    expect(log).toEqual([]);
  });

  it('sets touch-action inline, unless the part has its own', () => {
    const { element, instance } = mount();
    expect(element.style.touchAction).toBe('none');
    instance.stop();
    expect(element.style.touchAction).toBe('');
    const own = mount({}, 'touch-action: pan-y');
    expect(own.element.style.touchAction).toBe('pan-y');
  });

  it('captures the pointer and prevents only the click its release causes', async () => {
    const { element, target, log } = mount();
    const clicks: boolean[] = [];
    document.addEventListener('click', (event) => {
      clicks.push(event.defaultPrevented);
    });
    await mouse.uniPointerDown('#handle', 'left');
    isHeld = true;
    await mouse.uniPointerMove('#target', 'center');
    await expect.poll(() => log.at(-1)).toMatch(/^drag mouse/);
    await mouse.uniPointerUp('left');
    isHeld = false;
    expect(log.at(-1)).toBe('dragend mouse 0,0');
    await expect.poll(() => clicks).toEqual([true]);
    target.click();
    expect(clicks).toEqual([true, false]);
    // A press that doesn't move clicks.
    await mouse.uniPointerDown('#handle', 'left');
    isHeld = true;
    await mouse.uniPointerUp('left');
    isHeld = false;
    await expect.poll(() => clicks).toEqual([true, false, false]);
    expect(element).toBeTruthy();
  });

  it('prevents the click of a release that comes after Escape canceled the drag', async () => {
    const { target, log } = mount({ shouldCancelOnEscape: () => true });
    const clicks: boolean[] = [];
    const listener = (event: MouseEvent) => {
      clicks.push(event.defaultPrevented);
    };
    document.addEventListener('click', listener);
    try {
      await mouse.uniPointerDown('#handle', 'left');
      isHeld = true;
      await mouse.uniPointerMove('#target', 'center');
      await expect.poll(() => log.at(-1)).toMatch(/^drag mouse/);
      document.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      );
      expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
      await mouse.uniPointerUp('left');
      isHeld = false;
      await expect.poll(() => clicks).toEqual([true]);
      // Only that release's: the next click goes through.
      target.click();
      expect(clicks).toEqual([true, false]);
    } finally {
      document.removeEventListener('click', listener);
    }
  });

  it('prevents the click of a release that comes after cancel()', async () => {
    const { instance, log } = mount();
    const clicks: boolean[] = [];
    const listener = (event: MouseEvent) => {
      clicks.push(event.defaultPrevented);
    };
    document.addEventListener('click', listener);
    try {
      await mouse.uniPointerDown('#handle', 'left');
      isHeld = true;
      await mouse.uniPointerMove('#target', 'center');
      await expect.poll(() => log.at(-1)).toMatch(/^drag mouse/);
      (instance.api as { cancel(): void }).cancel();
      expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
      await mouse.uniPointerUp('left');
      isHeld = false;
      await expect.poll(() => clicks).toEqual([true]);
    } finally {
      document.removeEventListener('click', listener);
    }
  });

  it('cancels a drag when the window loses focus, and prevents the click after', async () => {
    const { log } = mount();
    const clicks: boolean[] = [];
    const listener = (event: MouseEvent) => {
      clicks.push(event.defaultPrevented);
    };
    document.addEventListener('click', listener);
    try {
      await mouse.uniPointerDown('#handle', 'left');
      isHeld = true;
      await mouse.uniPointerMove('#target', 'center');
      await expect.poll(() => log.at(-1)).toMatch(/^drag mouse/);
      // An element losing focus is no window losing it.
      document.body.dispatchEvent(new FocusEvent('blur'));
      expect(log.at(-1)).toMatch(/^drag mouse/);
      window.dispatchEvent(new FocusEvent('blur'));
      expect(log.at(-1)).toBe('dragend mouse 0,0 canceled');
      await mouse.uniPointerUp('left');
      isHeld = false;
      await expect.poll(() => clicks).toEqual([true]);
    } finally {
      document.removeEventListener('click', listener);
    }
  });
});

/**
 * Pointer lock, stood in for: a synthetic press carries no user activation,
 * so the browser refuses a real request. `grant` says how a request ends:
 * granted at once or `later()`, or refused by a throw or a rejection.
 */
function standInLock(
  element: HTMLElement,
  grant: 'now' | 'later' | 'throw' | 'reject' = 'now',
) {
  let locked: Element | null = null;
  const lock = { requests: 0, exits: 0, later: (): void => undefined };
  const change = (to: Element | null) => {
    locked = to;
    document.dispatchEvent(new Event('pointerlockchange'));
  };
  const proto = Element.prototype as Partial<Element>;
  const hasLock = typeof proto.requestPointerLock === 'function';
  // `supportsPointerLock()` reads the prototype.
  if (!hasLock) {
    Object.defineProperty(proto, 'requestPointerLock', {
      configurable: true,
      value: () => undefined,
    });
  }
  Object.defineProperty(document, 'pointerLockElement', {
    configurable: true,
    get: () => locked,
  });
  Object.defineProperty(document, 'exitPointerLock', {
    configurable: true,
    value: () => {
      lock.exits += 1;
      if (locked) change(null);
    },
  });
  Object.defineProperty(element, 'requestPointerLock', {
    configurable: true,
    value: () => {
      lock.requests += 1;
      if (grant === 'throw') {
        throw new DOMException('Refused', 'NotAllowedError');
      }
      if (grant === 'reject') {
        document.dispatchEvent(new Event('pointerlockerror'));
        return Promise.reject(new DOMException('Refused', 'NotAllowedError'));
      }
      if (grant === 'later') {
        lock.later = () => change(element);
        return Promise.resolve();
      }
      change(element);
      return Promise.resolve();
    },
  });
  stops.push(() => {
    Reflect.deleteProperty(document, 'pointerLockElement');
    Reflect.deleteProperty(document, 'exitPointerLock');
    if (!hasLock) Reflect.deleteProperty(proto, 'requestPointerLock');
  });
  return { lock, unlock: () => change(null) };
}

const moves = (details: DragDetail[]) =>
  details.map((detail) => [
    detail.type,
    detail.offsetX,
    detail.offsetY,
    detail.isPointerLocked,
  ]);

describe('createDrag with pointer lock', () => {
  it('locks the pointer once a mouse drag starts, moves by movementX while locked and unlocks at the end', () => {
    const { element, details, center } = mount({
      shouldLockPointer: () => true,
    });
    const { lock } = standInLock(element);
    pointer('pointerdown', center, element);
    expect(lock.requests).toBe(0);
    pointer('pointermove', { x: center.x + 5, y: center.y });
    expect(lock.requests).toBe(1);
    expect(document.pointerLockElement).toBe(element);
    // Locked, the pointer stays put and only reports its movement.
    pointer('pointermove', {
      x: center.x + 5,
      y: center.y,
      movementX: 10,
      movementY: -4,
    });
    expect(details.at(-1)?.x).toBe(center.x + 5);
    expect(details.at(-1)?.deltaX).toBe(10);
    pointer('pointerup', { x: center.x + 5, y: center.y });
    expect(lock.exits).toBe(1);
    expect(document.pointerLockElement).toBe(null);
    expect(moves(details)).toEqual([
      ['dragstart', 5, 0, false],
      ['drag', 5, 0, false],
      ['drag', 15, -4, true],
      ['dragend', 15, -4, true],
    ]);
  });

  it('goes on from where the offsets were when the lock ends during a drag', () => {
    const { element, details, center } = mount({
      shouldLockPointer: () => true,
    });
    const { unlock } = standInLock(element);
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 5, y: center.y });
    pointer('pointermove', { x: center.x + 5, y: center.y, movementX: 10 });
    unlock();
    // The pointer shows again where it was locked: its first position
    // counts from the offsets the lock reached.
    pointer('pointermove', { x: center.x + 7, y: center.y });
    pointer('pointermove', { x: center.x + 9, y: center.y });
    pointer('pointerup', { x: center.x + 9, y: center.y });
    expect(moves(details).slice(2)).toEqual([
      ['drag', 15, 0, true],
      ['drag', 17, 0, false],
      ['dragend', 17, 0, false],
    ]);
  });

  it('keeps the next drags’ locks after a lock lost during a drag', () => {
    const { element, center } = mount({ shouldLockPointer: () => true });
    const { lock, unlock } = standInLock(element);
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 5, y: center.y });
    expect(document.pointerLockElement).toBe(element);
    // The browser lets go of it mid-drag (Escape under lock).
    unlock();
    pointer('pointermove', { x: center.x + 7, y: center.y });
    pointer('pointerup', { x: center.x + 7, y: center.y });
    for (const _drag of [2, 3]) {
      const exits = lock.exits;
      pointer('pointerdown', center, element);
      pointer('pointermove', { x: center.x + 5, y: center.y });
      expect(document.pointerLockElement).toBe(element);
      expect(lock.exits).toBe(exits);
      pointer('pointerup', { x: center.x + 5, y: center.y });
      expect(document.pointerLockElement).toBe(null);
      expect(lock.exits).toBe(exits + 1);
    }
  });

  it('leaves alone a lock it didn’t ask for', () => {
    const { element, details, center } = mount();
    const { lock } = standInLock(element);
    // Something else locked the pointer to the part.
    element.requestPointerLock();
    pointer('pointerdown', center, element);
    pointer('pointermove', {
      x: center.x + 5,
      y: center.y,
      movementX: 40,
    });
    pointer('pointerup', { x: center.x + 5, y: center.y });
    expect(moves(details)).toEqual([
      ['dragstart', 5, 0, false],
      ['drag', 5, 0, false],
      ['dragend', 5, 0, false],
    ]);
    expect(lock.exits).toBe(0);
    expect(document.pointerLockElement).toBe(element);
  });

  it('gives back at once a lock granted after the drag ended', () => {
    const { element, center } = mount({ shouldLockPointer: () => true });
    const { lock } = standInLock(element, 'later');
    pointer('pointerdown', center, element);
    pointer('pointermove', { x: center.x + 5, y: center.y });
    pointer('pointerup', { x: center.x + 5, y: center.y });
    expect(lock.requests).toBe(1);
    expect(lock.exits).toBe(0);
    lock.later();
    expect(lock.exits).toBe(1);
    expect(document.pointerLockElement).toBe(null);
  });

  it('leaves the drag following the pointer when the lock is refused', async () => {
    for (const grant of ['throw', 'reject'] as const) {
      const { element, details, center } = mount({
        shouldLockPointer: () => true,
      });
      const { lock } = standInLock(element, grant);
      pointer('pointerdown', center, element);
      pointer('pointermove', { x: center.x + 5, y: center.y });
      pointer('pointermove', { x: center.x + 9, y: center.y, movementX: 50 });
      pointer('pointerup', { x: center.x + 9, y: center.y });
      await Promise.resolve();
      expect(lock.requests).toBe(1);
      expect(moves(details)).toEqual([
        ['dragstart', 5, 0, false],
        ['drag', 5, 0, false],
        ['drag', 9, 0, false],
        ['dragend', 9, 0, false],
      ]);
      for (const stop of stops.splice(0)) stop();
      document.body.replaceChildren();
    }
  });

  it('locks only for a mouse, only when asked, and only where the browser has pointer lock', () => {
    const drag = (options: Options, pointerType = 'mouse') => {
      const { element, center } = mount(options);
      const { lock } = standInLock(element);
      pointer('pointerdown', { ...center, pointerType }, element);
      pointer('pointermove', { x: center.x + 5, y: center.y, pointerType });
      pointer('pointerup', { x: center.x + 5, y: center.y, pointerType });
      const requests = lock.requests;
      for (const stop of stops.splice(0)) stop();
      document.body.replaceChildren();
      return requests;
    };
    expect(drag({})).toBe(0);
    expect(drag({ shouldLockPointer: () => false })).toBe(0);
    expect(drag({ shouldLockPointer: () => true }, 'pen')).toBe(0);
    expect(drag({ shouldLockPointer: () => true })).toBe(1);
    const fallbacks = Symbol.for('@uniaria/fallbacks/v1');
    Reflect.set(window, fallbacks, { pointerLock: false });
    try {
      expect(drag({ shouldLockPointer: () => true })).toBe(0);
    } finally {
      Reflect.deleteProperty(window, fallbacks);
    }
  });
});
