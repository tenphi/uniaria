import { afterEach, describe, expect, it } from 'vitest';

import { createBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { numberInput } from './number-input';

// NumberInput has no element and no conformance suite of its own:
// NumberField's covers it through composition (composition spec). These
// cover NumberInput on its own in a disabled fieldset (Field spec, A
// disabled fieldset, step 2).

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** Lets the fieldset's change reach the input, and the flush after it. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

/**
 * A started NumberInput at 5 inside a `<fieldset>`, its listeners
 * delegated from the set as a custom element's would be.
 */
function start(props: Record<string, unknown> = {}) {
  const set = document.createElement('fieldset');
  set.innerHTML = `<legend>Quantity</legend>
<div id="root">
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
  for (const part of ['root', 'input', 'increment', 'decrement'] as const) {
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
    input: byId('input') as HTMLInputElement,
    increment: byId('increment'),
    state,
    key,
    changes,
  };
}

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
