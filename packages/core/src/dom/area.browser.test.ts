import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createArea } from './area';
import type { Area, AreaOptions, AreaValue } from './area';
import { createHostBinder } from './host-binder';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

interface MountOptions {
  readonly value?: AreaValue;
  readonly options?: Partial<AreaOptions>;
  readonly dir?: 'ltr' | 'rtl';
  readonly isDisabled?: boolean;
  /** What the area is put in; the body. */
  readonly parent?: HTMLElement;
  /**
   * A controlled value, which the consumer passes back a microtask after
   * each change, as a framework's render does: `accept` says which.
   */
  readonly controlled?: {
    readonly accept?: (asked: AreaValue) => AreaValue;
  };
}

/**
 * A 200 × 100 px area whose value is uncontrolled unless `controlled`,
 * with its thumb and inputs.
 */
function mount({
  value = { x: 0.5, y: 0.5 },
  options = {},
  dir = 'ltr',
  isDisabled = false,
  parent = document.body,
  controlled,
}: MountOptions = {}) {
  const changes: { value: AreaValue; change: ChangeOptions }[] = [];
  const commits: { value: AreaValue; change: ChangeOptions }[] = [];
  const definition = defineBehavior({
    name: 'area',
    parts: ['root', 'thumb', 'xInput', 'yInput'],
    props: {
      value: bindable<AreaValue>(value),
      isDisabled: prop(isDisabled),
    },
    setup(ctx) {
      return createArea(ctx, {
        area: 'root',
        xInput: 'xInput',
        yInput: 'yInput',
        value: () => ctx.props.value.get(),
        onChange: (next, change) => {
          changes.push({ value: next, change });
          return ctx.props.value.set(next, change);
        },
        onCommit: (next, change) => commits.push({ value: next, change }),
        isDisabled: () => ctx.props.isDisabled(),
        ...options,
      });
    },
    expose: ({ props }) => ({ value: props.value.get() }),
    connect: ({ api }) => ({
      root: api.areaProps(),
      thumb: api.thumbProps(),
      xInput: api.inputProps('x'),
      yInput: api.inputProps('y'),
    }),
  });
  const host = document.createElement('uni-area');
  const root = document.createElement('div');
  root.dir = dir;
  root.setAttribute(
    'style',
    'position: relative; width: 200px; height: 100px; margin: 20px',
  );
  const thumb = document.createElement('div');
  thumb.setAttribute('style', 'position: absolute; width: 10px; height: 10px');
  const xInput = document.createElement('input');
  const yInput = document.createElement('input');
  thumb.append(xInput, yInput);
  root.append(thumb);
  host.append(root);
  parent.append(host);
  const onValueChange = (asked: AreaValue) =>
    queueMicrotask(() => {
      instance.setProps({
        ...instance.getProps(),
        value: controlled?.accept?.(asked) ?? asked,
      });
      instance.sync();
    });
  const instance = createInstance(definition, {
    props: controlled ? { value, onValueChange } : {},
  });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  binder.attach('thumb', thumb);
  binder.attach('xInput', xInput);
  binder.attach('yInput', yInput);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const setProps = (props: { isDisabled?: boolean }) => {
    instance.setProps(props);
    instance.sync();
  };
  /** A point on the area, from its top left, as fractions of its size. */
  const at = (fx: number, fy: number) => {
    const box = root.getBoundingClientRect();
    return { x: box.left + fx * box.width, y: box.top + fy * box.height };
  };
  return {
    instance,
    root,
    thumb,
    xInput,
    yInput,
    changes,
    commits,
    setProps,
    at,
    value: () => instance.getState().value,
  };
}

function key(target: Element, name: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function keyUp(target: Element, name: string) {
  target.dispatchEvent(
    new KeyboardEvent('keyup', { key: name, bubbles: true, composed: true }),
  );
}

function pointer(
  type: string,
  point: { x: number; y: number },
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 3,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: point.x,
    clientY: point.y,
  });
  on.dispatchEvent(event);
  return event;
}

describe('createArea with a pointer', () => {
  it('moves to a press, follows a drag, and commits once on release', () => {
    const { root, xInput, at, value, changes, commits, thumb } = mount();
    pointer('pointerdown', at(0.25, 0.25), root);
    // y runs bottom to top.
    expect(value()).toEqual({ x: 0.25, y: 0.75 });
    expect(changes[0]!.change).toMatchObject({
      reason: 'press',
      source: 'mouse',
    });
    expect(document.activeElement).toBe(xInput);
    expect(xInput.matches(':focus-visible')).toBe(false);
    expect(root.hasAttribute('data-dragging')).toBe(true);
    pointer('pointermove', at(0.9, 0.6));
    expect(value()).toEqual({ x: 0.9, y: 0.4 });
    expect(changes.at(-1)!.change.reason).toBe('drag');
    expect(thumb.style.getPropertyValue('--area-x')).toBe('90%');
    expect(thumb.style.getPropertyValue('--area-y')).toBe('60%');
    expect(commits).toEqual([]);
    // Past the edge, it stays at the bounds.
    pointer('pointermove', at(1.5, 1.5));
    expect(value()).toEqual({ x: 1, y: 0 });
    pointer('pointerup', at(1.5, 1.5));
    expect(commits).toHaveLength(1);
    expect(commits[0]).toMatchObject({
      value: { x: 1, y: 0 },
      change: { reason: 'drag' },
    });
    expect(root.hasAttribute('data-dragging')).toBe(false);
  });

  it('commits a drag on a controlled value with the reason drag', async () => {
    const { root, at, commits } = mount({ controlled: {} });
    pointer('pointerdown', at(0.25, 0.25), root);
    await Promise.resolve();
    pointer('pointermove', at(0.9, 0.6));
    await Promise.resolve();
    pointer('pointerup', at(0.9, 0.6));
    expect(commits).toHaveLength(1);
    expect(commits[0]!.change.reason).toBe('drag');
  });

  it('commits a press released without moving, with the reason press', () => {
    const { root, at, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    pointer('pointerup', at(0.1, 0.1));
    expect(commits).toHaveLength(1);
    expect(commits[0]!.change.reason).toBe('press');
  });

  it('puts the value back on Escape, without a commit', () => {
    const { root, xInput, at, value, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    pointer('pointermove', at(0.2, 0.2));
    expect(key(xInput, 'Escape').defaultPrevented).toBe(true);
    expect(value()).toEqual({ x: 0.5, y: 0.5 });
    pointer('pointerup', at(0.2, 0.2));
    expect(commits).toEqual([]);
  });

  it('puts back a value off the step grid exactly on Escape', () => {
    // A color's saturation and brightness rarely sit on a step.
    const { root, xInput, at, value } = mount({
      value: { x: 0.4273, y: 0.6181 },
    });
    pointer('pointerdown', at(0.1, 0.1), root);
    pointer('pointermove', at(0.2, 0.2));
    key(xInput, 'Escape');
    expect(value()).toEqual({ x: 0.4273, y: 0.6181 });
  });

  it('puts the value back when the window loses focus, without a commit', () => {
    const { root, at, value, changes, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    pointer('pointermove', at(0.2, 0.2));
    expect(value()).toEqual({ x: 0.2, y: 0.8 });
    window.dispatchEvent(new FocusEvent('blur'));
    expect(value()).toEqual({ x: 0.5, y: 0.5 });
    expect(changes.at(-1)!.change).toMatchObject({
      reason: 'drag',
      source: 'mouse',
    });
    pointer('pointerup', at(0.2, 0.2));
    expect(commits).toEqual([]);
  });

  it('puts back a press that never moved when the window loses focus', () => {
    const { root, at, value, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    expect(value()).toEqual({ x: 0.1, y: 0.9 });
    window.dispatchEvent(new FocusEvent('blur'));
    expect(value()).toEqual({ x: 0.5, y: 0.5 });
    pointer('pointerup', at(0.1, 0.1));
    expect(commits).toEqual([]);
  });

  it('commits what a drag reached when the browser cancels the pointer', () => {
    const { root, at, value, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    pointer('pointermove', at(0.2, 0.2));
    pointer('pointercancel', at(0.2, 0.2));
    expect(value()).toEqual({ x: 0.2, y: 0.8 });
    expect(commits).toEqual([
      { value: { x: 0.2, y: 0.8 }, change: expect.anything() },
    ]);
  });

  it('ends a press as the instance stops, so no release after commits', () => {
    const { root, at, instance, commits } = mount();
    pointer('pointerdown', at(0.1, 0.1), root);
    instance.stop();
    // Finished at the stop, as a drag is.
    expect(commits).toEqual([
      { value: { x: 0.1, y: 0.9 }, change: expect.anything() },
    ]);
    pointer('pointerup', at(0.1, 0.1));
    expect(commits).toHaveLength(1);
    instance.start();
    expect((instance.api as unknown as Area).isDragging()).toBe(false);
  });

  it('runs x from the right in a right-to-left page', () => {
    const { root, at, value } = mount({ dir: 'rtl' });
    pointer('pointerdown', at(0.25, 0.5), root);
    expect(value().x).toBe(0.75);
    pointer('pointerup', at(0.25, 0.5));
  });

  it('drags on touch instead of scrolling, and ignores a disabled area', () => {
    const { root, at, value } = mount({ isDisabled: true });
    expect(root.style.touchAction).toBe('none');
    pointer('pointerdown', at(0.1, 0.1), root);
    expect(value()).toEqual({ x: 0.5, y: 0.5 });
    expect(root.hasAttribute('data-disabled')).toBe(true);
  });
});

describe('createArea with the keyboard', () => {
  it('steps each axis, ten steps with Shift, and commits on release', () => {
    const { xInput, yInput, value, changes, commits } = mount();
    xInput.focus();
    expect(key(xInput, 'ArrowRight').defaultPrevented).toBe(true);
    expect(value()).toEqual({ x: 0.51, y: 0.5 });
    expect(changes[0]!.change).toMatchObject({
      reason: 'step',
      source: 'keyboard',
    });
    key(xInput, 'ArrowLeft', { shiftKey: true });
    expect(value()).toEqual({ x: 0.41, y: 0.5 });
    keyUp(xInput, 'ArrowLeft');
    expect(commits).toHaveLength(1);
    expect(commits[0]!.value).toEqual({ x: 0.41, y: 0.5 });
    // Up and Down change y, and move focus to its input.
    key(xInput, 'ArrowUp');
    expect(value()).toEqual({ x: 0.41, y: 0.51 });
    expect(document.activeElement).toBe(yInput);
    key(yInput, 'PageDown');
    expect(value()).toEqual({ x: 0.41, y: 0.41 });
    key(yInput, 'End');
    expect(value()).toEqual({ x: 1, y: 0.41 });
    expect(document.activeElement).toBe(xInput);
    key(xInput, 'Home');
    expect(value()).toEqual({ x: 0, y: 0.41 });
    keyUp(xInput, 'Home');
    expect(commits).toHaveLength(2);
    expect(commits[1]!.value).toEqual({ x: 0, y: 0.41 });
  });

  it('swaps Left and Right in a right-to-left page, and leaves other keys', () => {
    const { xInput, value } = mount({ dir: 'rtl' });
    xInput.focus();
    key(xInput, 'ArrowRight');
    expect(value().x).toBe(0.49);
    expect(key(xInput, 'a').defaultPrevented).toBe(false);
    expect(key(xInput, 'ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
  });

  it('snaps to each axis step within its range', () => {
    const { xInput, yInput, value, instance } = mount({
      value: { x: 10, y: 0 },
      options: {
        x: () => ({ min: 0, max: 360, step: 5 }),
        y: () => ({ min: 0, max: 100, step: 1 }),
      },
    });
    xInput.focus();
    key(xInput, 'ArrowRight', { shiftKey: true });
    expect(value()).toEqual({ x: 60, y: 0 });
    key(yInput, 'ArrowDown');
    expect(value()).toEqual({ x: 60, y: 0 });
    expect(instance.api.set({ x: 72.4, y: 33.3 })).toBe(true);
    expect(value()).toEqual({ x: 70, y: 33 });
    expect(instance.api.set({ x: 71, y: 33.2 })).toBe(false);
    expect(xInput.min).toBe('0');
    expect(xInput.max).toBe('360');
    expect(xInput.step).toBe('5');
    expect(xInput.value).toBe('70');
  });

  it('keeps tiny steps, written in exponent form', () => {
    const { xInput, value, instance } = mount({
      value: { x: 0, y: 0 },
      options: {
        x: () => ({ min: 0, max: 1e-6, step: 1e-7 }),
        y: () => ({ min: 0, max: 1, step: 2.5e-8 }),
      },
    });
    expect(instance.api.set({ x: 3e-7, y: 5.1e-8 })).toBe(true);
    expect(value()).toEqual({ x: 3e-7, y: 5e-8 });
    xInput.focus();
    key(xInput, 'ArrowRight');
    expect(value().x).toBe(4e-7);
  });
});

describe('createArea for screen readers', () => {
  it('lists one 2D slider until a key changes the value', () => {
    const { xInput, yInput } = mount();
    expect(xInput.type).toBe('range');
    expect(xInput.getAttribute('aria-roledescription')).toBe('2D slider');
    expect(xInput.getAttribute('aria-valuetext')).toBe('X 50%, Y 50%');
    expect(yInput.getAttribute('aria-valuetext')).toBe('Y 50%, X 50%');
    expect(xInput.hasAttribute('tabindex')).toBe(false);
    expect(xInput.hasAttribute('aria-hidden')).toBe(false);
    expect(yInput.getAttribute('tabindex')).toBe('-1');
    expect(yInput.getAttribute('aria-hidden')).toBe('true');
    expect(xInput.getAttribute('aria-orientation')).toBe('horizontal');
    expect(yInput.getAttribute('aria-orientation')).toBe('vertical');
    expect(xInput.style.opacity).toBe('0');
    expect(xInput.style.pointerEvents).toBe('none');
    xInput.focus();
    key(xInput, 'ArrowUp');
    // After a key: both show, each saying only its own axis, and the y
    // input is the Tab stop.
    expect(document.activeElement).toBe(yInput);
    expect(yInput.getAttribute('aria-valuetext')).toBe('Y 51%');
    expect(xInput.getAttribute('aria-hidden')).toBeNull();
    expect(yInput.hasAttribute('tabindex')).toBe(false);
    expect(xInput.getAttribute('tabindex')).toBe('-1');
    yInput.blur();
    expect(xInput.getAttribute('aria-hidden')).toBe('true');
    expect(yInput.getAttribute('aria-valuetext')).toBe('Y 51%, X 50%');
  });

  it('says what valueText and the labels give', () => {
    const { xInput } = mount({
      options: {
        x: () => ({ label: 'Saturation' }),
        y: () => ({ label: 'Brightness' }),
      },
    });
    expect(xInput.getAttribute('aria-valuetext')).toBe(
      'Saturation 50%, Brightness 50%',
    );
    const custom = mount({
      options: {
        valueText: (value, axis) => `${axis} is ${value[axis]}`,
        roleDescription: () => 'Farbfläche',
      },
    });
    expect(custom.xInput.getAttribute('aria-valuetext')).toBe(
      'x is 0.5, y is 0.5',
    );
    expect(custom.xInput.getAttribute('aria-roledescription')).toBe(
      'Farbfläche',
    );
  });

  it('keeps both inputs reachable on a phone, where a swipe sets one', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
    const { xInput, yInput, value, commits } = mount();
    expect(yInput.hasAttribute('tabindex')).toBe(false);
    expect(yInput.hasAttribute('aria-hidden')).toBe(false);
    yInput.value = '0.6';
    yInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(value()).toEqual({ x: 0.5, y: 0.6 });
    expect(commits).toHaveLength(1);
    expect(commits[0]!.change.reason).toBe('input');
    expect(xInput.value).toBe('0.5');
  });

  it('commits a swipe on a controlled value once the value arrives', async () => {
    const { yInput, value, commits } = mount({ controlled: {} });
    yInput.value = '0.6';
    yInput.dispatchEvent(new Event('input', { bubbles: true }));
    // Not yet: the consumer passes the value back on its next render.
    expect(commits).toEqual([]);
    await Promise.resolve();
    expect(value()).toEqual({ x: 0.5, y: 0.6 });
    expect(yInput.value).toBe('0.6');
    expect(commits).toHaveLength(1);
    expect(commits[0]).toMatchObject({
      value: { x: 0.5, y: 0.6 },
      change: { reason: 'input' },
    });
  });

  it('commits no swipe the controlled value turns down or the consumer refuses', async () => {
    const refused = mount({
      controlled: { accept: () => ({ x: 0.5, y: 0.5 }) },
    });
    refused.yInput.value = '0.6';
    refused.yInput.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    expect(refused.value()).toEqual({ x: 0.5, y: 0.5 });
    expect(refused.yInput.value).toBe('0.5');
    expect(refused.commits).toEqual([]);

    const refusing = mount({
      controlled: {},
      options: { onChange: (_value, change) => change.cancel() },
    });
    refusing.yInput.value = '0.6';
    refusing.yInput.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    expect(refusing.value()).toEqual({ x: 0.5, y: 0.5 });
    // The app sets it itself, later.
    refusing.instance.setProps({ value: { x: 0.5, y: 0.6 } });
    refusing.instance.sync();
    expect(refusing.commits).toEqual([]);
  });

  it('puts a swipe that did not take back on the input', () => {
    const { xInput, value, setProps } = mount();
    setProps({ isDisabled: true });
    expect(xInput.disabled).toBe(true);
    xInput.value = '0.9';
    xInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(value().x).toBe(0.5);
    expect(xInput.value).toBe('0.5');
  });
});

describe('createArea that is read-only', () => {
  it('takes focus and says its value, and nothing moves it', () => {
    let isReadOnly = true;
    const { root, xInput, at, changes, instance } = mount({
      options: { isReadOnly: () => isReadOnly },
    });
    expect(xInput.getAttribute('aria-readonly')).toBe('true');
    expect(xInput.disabled).toBe(false);
    expect(root.hasAttribute('data-readonly')).toBe(true);
    pointer('pointerdown', at(0.25, 0.25), root);
    pointer('pointermove', at(0.75, 0.25));
    pointer('pointerup', at(0.75, 0.25));
    // The native range would step.
    expect(key(xInput, 'ArrowRight').defaultPrevented).toBe(true);
    xInput.value = '0.9';
    xInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(xInput.value).toBe('0.5');
    expect(changes).toEqual([]);
    expect(instance.getState().value).toEqual({ x: 0.5, y: 0.5 });
    isReadOnly = false;
    key(xInput, 'ArrowRight');
    expect(changes).toHaveLength(1);
  });
});

describe('createArea, one axis at a time (#641)', () => {
  const axis = { min: 0, max: 100, step: 1 };
  const options = { x: () => axis, y: () => axis };
  const value = { x: 67.26, y: 88.63 };

  it('a key leaves the other axis where it is', () => {
    const { xInput, yInput, changes } = mount({ value, options });
    key(xInput, 'ArrowRight');
    key(yInput, 'ArrowDown');
    expect(changes.map((each) => each.value)).toEqual([
      { x: 68, y: 88.63 },
      { x: 68, y: 88 },
    ]);
  });

  it('a swipe does too, and the text is its axis alone then', () => {
    const { xInput, changes } = mount({ value, options });
    expect(xInput.getAttribute('aria-valuetext')).toBe('X 67.26%, Y 88.63%');
    xInput.value = '70';
    xInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(changes.map((each) => each.value)).toEqual([{ x: 70, y: 88.63 }]);
    expect(xInput.getAttribute('aria-valuetext')).toBe('X 70%');
  });

  it('a press puts both on their steps', () => {
    const { root, at, changes } = mount({ value, options });
    pointer('pointerdown', at(0.2513, 0.2513), root);
    pointer('pointerup', at(0.2513, 0.2513));
    expect(changes[0]!.value).toEqual({ x: 25, y: 75 });
  });

  it("its inputs show the value again after their form's reset", async () => {
    const form = document.createElement('form');
    document.body.append(form);
    const { xInput, yInput } = mount({ value, options, parent: form });
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect([xInput.value, yInput.value]).toEqual(['67', '89']);
    // Nothing for the browser to put back after Back.
    expect(xInput.autocomplete).toBe('off');
  });

  it('also of a form that comes later (#666)', async () => {
    const { xInput, yInput } = mount({ value, options });
    xInput.setAttribute('form', 'late');
    yInput.setAttribute('form', 'late');
    const form = document.createElement('form');
    form.id = 'late';
    document.body.append(form);
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect([xInput.value, yInput.value]).toEqual(['67', '89']);
  });
});

it('createArea takes a press back while its owner has not answered (#646)', async () => {
  const { root, xInput, at, changes, commits, value } = mount({
    controlled: {},
  });
  pointer('pointerdown', at(0.25, 0.25), root);
  key(xInput, 'Escape');
  key(xInput, 'Escape');
  pointer('pointerup', at(0.25, 0.25));
  await Promise.resolve();
  await Promise.resolve();
  expect(changes.map((each) => each.value)).toEqual([
    { x: 0.25, y: 0.75 },
    { x: 0.5, y: 0.5 },
  ]);
  expect(value()).toEqual({ x: 0.5, y: 0.5 });
  expect(commits).toEqual([]);
});

describe('createArea whose owner answers after the end (#671)', () => {
  const answers = async () => {
    for (let times = 0; times < 3; times++) await Promise.resolve();
  };

  it('commits a press and a key once their value arrives', async () => {
    const { root, xInput, at, commits } = mount({ controlled: {} });
    pointer('pointerdown', at(0.25, 0.25), root);
    pointer('pointerup', at(0.25, 0.25));
    expect(commits).toEqual([]);
    await answers();
    expect(commits.map((each) => each.value)).toEqual([{ x: 0.25, y: 0.75 }]);
    expect(commits[0]!.change.reason).toBe('press');
    key(xInput, 'ArrowRight');
    keyUp(xInput, 'ArrowRight');
    await answers();
    expect(commits.map((each) => each.value).slice(1)).toEqual([
      { x: 0.26, y: 0.75 },
    ]);
  });

  it('commits no value that `set()` gave, nor in the press after it', () => {
    const { instance, root, at, commits, value } = mount();
    expect(instance.api.set({ x: 0.75, y: 0.75 })).toBe(true);
    expect(commits).toEqual([]);
    pointer('pointerdown', at(0.75, 0.25), root);
    pointer('pointerup', at(0.75, 0.25));
    expect(value()).toEqual({ x: 0.75, y: 0.75 });
    expect(commits).toEqual([]);
  });

  it('commits what a drag reached where the owner has a limit', async () => {
    const { root, at, commits } = mount({
      controlled: { accept: (next) => ({ ...next, x: Math.min(next.x, 0.6) }) },
    });
    pointer('pointerdown', at(0.25, 0.25), root);
    await answers();
    pointer('pointermove', at(0.6, 0.25));
    await answers();
    pointer('pointermove', at(0.9, 0.25));
    await answers();
    pointer('pointerup', at(0.9, 0.25));
    await answers();
    expect(commits.map((each) => each.value)).toEqual([{ x: 0.6, y: 0.75 }]);
  });
});

describe('createArea while its owner has not answered (#699)', () => {
  const swipe = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const asked = (changes: readonly { value: AreaValue }[]) =>
    changes.map(({ value }) => [value.x, value.y]);
  afterEach(() => void vi.useRealTimers());

  it('one axis leaves what was asked for on the other', () => {
    const { xInput, yInput, changes } = mount({ controlled: {} });
    swipe(xInput, '0.2');
    swipe(yInput, '0.8');
    key(xInput, 'End');
    key(yInput, 'PageDown');
    expect(asked(changes)).toEqual([
      [0.2, 0.5],
      [0.2, 0.8],
      [1, 0.8],
      // A key counts from the value that shows.
      [1, 0.4],
    ]);
  });

  it('for a second, or until focus leaves', () => {
    vi.useFakeTimers();
    const refuse = { accept: () => ({ x: 0.5, y: 0.5 }) };
    const { xInput, yInput, changes } = mount({ controlled: refuse });
    swipe(xInput, '0.2');
    vi.advanceTimersByTime(999);
    swipe(yInput, '0.8');
    // From the change of x, which the one of y doesn't keep up.
    vi.advanceTimersByTime(1);
    swipe(yInput, '0.7');
    xInput.focus();
    swipe(xInput, '0.3');
    xInput.blur();
    swipe(yInput, '0.6');
    expect(asked(changes)).toEqual([
      [0.2, 0.5],
      [0.2, 0.8],
      [0.5, 0.7],
      [0.3, 0.7],
      [0.5, 0.6],
    ]);
  });

  describe('with its answers given one by one', () => {
    const start = { x: 0.2, y: 0.8 };
    /** Refuses in silence, until it `answers`. */
    const area = () => {
      // All of it is within the second, however long the page takes.
      vi.useFakeTimers({ toFake: ['Date'] });
      let now = start;
      const accept = () => now;
      const mounted = mount({ value: start, controlled: { accept } });
      const { instance, changes } = mounted;
      const answer = (x: number) => {
        now = { ...now, x };
        instance.setProps({ ...instance.getProps(), value: now });
        instance.sync();
      };
      return { ...mounted, answer, last: () => asked(changes).at(-1) };
    };

    it('a value that it has taken back stays back', () => {
      const { xInput, yInput, answer, last } = area();
      swipe(xInput, '0.3');
      answer(0.3);
      answer(0.2);
      swipe(yInput, '0.6');
      expect(last()).toEqual([0.2, 0.6]);
    });

    it('an answer to one step leaves the later ones waiting', () => {
      const { xInput, yInput, answer, last } = area();
      for (const x of ['0.4', '0.35', '0.3']) swipe(xInput, x);
      answer(0.4);
      swipe(yInput, '0.6');
      expect(last()).toEqual([0.3, 0.6]);
    });

    it('Escape in a drag leaves the axes where they were asked to go', () => {
      const { root, xInput, yInput, at, last } = area();
      swipe(xInput, '0.3');
      pointer('pointerdown', at(0.7, 0.7), root);
      key(xInput, 'Escape');
      pointer('pointerup', at(0.7, 0.7));
      expect(last()).toEqual([0.3, 0.8]);
      swipe(yInput, '0.6');
      expect(last()).toEqual([0.3, 0.6]);
    });
  });

  it('and not once the owner set that axis, whatever to', async () => {
    const accept = ({ y }: AreaValue) => ({ x: 0.4, y });
    const { xInput, yInput, changes } = mount({ controlled: { accept } });
    swipe(xInput, '0.2');
    await Promise.resolve();
    swipe(yInput, '0.8');
    expect(asked(changes)).toEqual([
      [0.2, 0.5],
      [0.4, 0.8],
    ]);
  });
});
