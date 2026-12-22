import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createBinder } from '../../dom';
import { createPlainPress } from '../../dom/press';
import { createInstance } from '../../runtime';
import { button } from './button';

// Real, and counted: Button makes its interactions with this one.
vi.mock('../../dom/press', { spy: true });

const stops: (() => void)[] = [];
afterEach(async () => {
  // Off the button, which the next test's would open under.
  await userEvent.unhover(document.body);
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.mocked(createPlainPress).mockClear();
});

function mount(isFocused = false) {
  const root = document.createElement('button');
  root.textContent = 'Save';
  document.body.append(root);
  if (isFocused) root.focus();
  const onPress = vi.fn();
  const instance = createInstance(button, { props: { onPress } });
  const binder = createBinder(instance);
  binder.attach('root', root);
  // The adapters attach the handlers themselves, by name.
  const { on } = instance.connect().root;
  for (const type of Object.keys(on!) as (keyof HTMLElementEventMap)[]) {
    root.addEventListener(type, (event) => {
      instance.connect().root.on![type]!(event as never);
    });
  }
  const start = () => {
    instance.batch(() => {
      instance.start();
      binder.start();
    });
  };
  const stop = () => {
    binder.stop();
    instance.stop();
  };
  start();
  stops.push(stop);
  return { root, instance, onPress, start, stop };
}

describe("Button's interactions (#457)", () => {
  it('are made with the first event', async () => {
    const { root, onPress } = mount();
    expect(root.getAttribute('data-uni')).toBe('button');
    expect(createPlainPress).not.toHaveBeenCalled();

    await userEvent.click(root);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(root.hasAttribute('data-hovered')).toBe(true);
    expect(createPlainPress).toHaveBeenCalledTimes(1);

    await userEvent.click(root);
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(createPlainPress).toHaveBeenCalledTimes(1);
  });

  it('are made at once on a root that has focus as it starts', () => {
    const { root, instance } = mount(true);
    expect(instance.getState().isFocused).toBe(true);
    expect(root.hasAttribute('data-focused')).toBe(true);
  });

  it('stay across a stop and a start, as React Strict Mode does', async () => {
    const { root, instance, onPress, start, stop } = mount();
    root.focus();
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(1);

    stop();
    start();
    expect(instance.getState().isFocused).toBe(true);
    root.blur();
    expect(root.hasAttribute('data-focused')).toBe(false);
    root.focus();
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(createPlainPress).toHaveBeenCalledTimes(1);
  });
});
