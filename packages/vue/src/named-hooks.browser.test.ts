import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useButton } from './button';
import { useSwitch, useSwitchState } from './switch';

let app: App | undefined;
let container: HTMLElement | undefined;

function mount(component: ReturnType<typeof defineComponent>): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  app = createApp(component);
  app.mount(container);
  return container;
}

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
});

describe('named composables', () => {
  it('useButton renders as useBehavior(button) does', () => {
    const element = mount(
      defineComponent({
        setup() {
          const save = useButton();
          return () => h('button', save.parts.root, 'Save');
        },
      }),
    ).querySelector('button')!;
    expect(element.getAttribute('data-uni')).toBe('button');
    expect(element.getAttribute('type')).toBe('button');
  });

  it('useSwitchState follows one value of the state', async () => {
    const onSelectedChange = vi.fn();
    const container = mount(
      defineComponent({
        setup() {
          const wifi = useSwitch({ defaultSelected: false, onSelectedChange });
          const isSelected = useSwitchState(wifi, (state) => state.isSelected);
          return () =>
            h('label', wifi.parts.root, [
              h('input', wifi.parts.input),
              h('span', wifi.parts.label, 'Wi-Fi'),
              h('output', isSelected.value ? 'on' : 'off'),
            ]);
        },
      }),
    );
    expect(container.querySelector('output')!.textContent).toBe('off');
    const input = container.querySelector('input')!;
    input.focus();
    // WebKit on a busy CI runner can take a while to settle focus and run
    // the key, so wait for each step instead of asserting at once.
    await expect.poll(() => document.activeElement).toBe(input);
    await keyboard.press(' ');
    await vi.waitFor(
      () => expect(container.querySelector('output')!.textContent).toBe('on'),
      { timeout: 5000 },
    );
    expect(onSelectedChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: 'press', source: 'keyboard' }),
    );
  });
});
