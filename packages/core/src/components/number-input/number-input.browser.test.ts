import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { numberInput } from './number-input';

// NumberInput has no element and no conformance suite of its own:
// NumberField's covers it through composition (composition spec). These
// cover NumberInput on its own in a disabled fieldset (Field spec, A
// disabled fieldset, step 2), its scrub area included, and the focus a tap
// gives a stepper.

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** Lets the fieldset's change reach the input, and the flush after it. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

/** Touch, which only Chromium takes in the harness. */
const touch = commands as unknown as {
  uniTouchSupported(): Promise<boolean>;
  uniTouch(phase: 'touchStart' | 'touchEnd', selector?: string): Promise<void>;
};

/** A synthetic mouse event at `x`, on the scrub area's row. */
const mouse = (type: string, x: number, on: EventTarget = document) =>
  on.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 7,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: 210,
    }),
  );

/**
 * A started NumberInput at 5 inside a `<fieldset>`, its listeners
 * delegated from the set as a custom element's would be. Its scrub area is
 * 40 by 20 at (100, 200).
 */
function start(props: Record<string, unknown> = {}) {
  const set = document.createElement('fieldset');
  set.innerHTML = `<legend>Quantity</legend>
<div id="root">
  <span id="scrubArea" style="position: fixed; left: 100px; top: 200px; width: 40px; height: 20px">Qty</span>
  <button type="button" id="decrement">-</button>
  <input id="input" aria-label="Quantity">
  <button type="button" id="increment">+</button>
</div>`;
  document.body.append(set);
  const byId = (id: string) => set.querySelector<HTMLElement>(`#${id}`)!;
  const changes: (number | null)[] = [];
  const instance = createInstance(numberInput, {
    props: {
      defaultValue: 5,
      onValueChange: (value: number | null) => changes.push(value),
      ...props,
    } as never,
    env: { document },
  });
  const binder = createBinder(instance, { host: set });
  for (const part of [
    'root',
    'scrubArea',
    'input',
    'increment',
    'decrement',
  ] as const) {
    binder.attach(part, byId(part));
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const state = () =>
    instance.getState() as {
      value: number | null;
      isDisabled: boolean;
      canIncrement: boolean;
      canDecrement: boolean;
      isScrubbing: boolean;
    };
  const key = (name: string) =>
    byId('input').dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
      }),
    );
  return {
    set: set as HTMLFieldSetElement,
    root: byId('root'),
    scrubArea: byId('scrubArea'),
    input: byId('input') as HTMLInputElement,
    increment: byId('increment'),
    state,
    key,
    changes,
  };
}

describe('a tap on a stepper', () => {
  it('focuses the button without :focus-visible', async () => {
    if (!(await touch.uniTouchSupported())) return;
    const { increment, state } = start();
    await settle();
    await touch.uniTouch('touchStart', '#increment');
    await touch.uniTouch('touchEnd');
    await expect.poll(() => state().value).toBe(6);
    expect(document.activeElement).toBe(increment);
    expect(increment.matches(':focus-visible')).toBe(false);
  });
});

describe('in a disabled fieldset', () => {
  it('follows the set live, and leaves the input to the browser', async () => {
    const { set, root, input, increment, state } = start();
    set.disabled = true;
    await settle();
    expect(state()).toMatchObject({
      isDisabled: true,
      canIncrement: false,
      canDecrement: false,
    });
    expect(root.hasAttribute('data-disabled')).toBe(true);
    expect(input.hasAttribute('data-disabled')).toBe(true);
    expect(input.matches(':disabled')).toBe(true);
    expect(input.hasAttribute('disabled')).toBe(false);
    // The steppers stay out of the tab order, disabled as with isDisabled.
    expect(increment.getAttribute('aria-disabled')).toBe('true');
    expect(increment.hasAttribute('disabled')).toBe(false);

    // The browser enables the input with the set, in the same task.
    set.disabled = false;
    expect(input.matches(':disabled')).toBe(false);
    await settle();
    expect(state()).toMatchObject({
      isDisabled: false,
      canIncrement: true,
      canDecrement: true,
    });
    expect(root.hasAttribute('data-disabled')).toBe(false);
    expect(increment.hasAttribute('aria-disabled')).toBe(false);
  });

  it('takes no keys while the set is disabled', async () => {
    const { set, state, key, changes } = start();
    set.disabled = true;
    await settle();
    key('ArrowUp');
    await settle();
    expect(changes).toEqual([]);
    expect(state().value).toBe(5);

    set.disabled = false;
    await settle();
    key('ArrowUp');
    await settle();
    expect(changes).toEqual([6]);
  });

  it('scrubs nothing while the set is disabled, and ends a scrub it disables', async () => {
    Reflect.set(window, FALLBACKS, { pointerLock: false });
    stops.push(() => Reflect.deleteProperty(window, FALLBACKS));
    const { set, scrubArea, state, changes } = start();
    expect(scrubArea.style.touchAction).toBe('none');
    mouse('pointerdown', 120, scrubArea);
    mouse('pointermove', 130);
    expect(state().isScrubbing).toBe(true);
    expect(changes).toEqual([10]);

    // The set turning disabled ends the scrub where it is.
    set.disabled = true;
    await settle();
    expect(state().isScrubbing).toBe(false);
    expect(scrubArea.hasAttribute('data-scrubbing')).toBe(false);
    expect(scrubArea.style.touchAction).toBe('');
    expect(scrubArea.style.getPropertyValue('user-select')).toBe('');
    mouse('pointermove', 150);
    mouse('pointerup', 150);
    expect(changes).toEqual([10]);

    // While it stays disabled, no scrub starts.
    mouse('pointerdown', 120, scrubArea);
    mouse('pointermove', 140);
    expect(state().isScrubbing).toBe(false);
    mouse('pointerup', 140);
    expect(changes).toEqual([10]);
    expect(state().value).toBe(10);
  });

  it('keeps its own isDisabled as the native disabled', async () => {
    const { set, input, state } = start({ isDisabled: true });
    set.disabled = true;
    await settle();
    set.disabled = false;
    await settle();
    expect(input.hasAttribute('disabled')).toBe(true);
    expect(state().isDisabled).toBe(true);
  });
});
