/**
 * What a person typed or ticked in the server's HTML before Vue hydrated it
 * (#518), as in React (`packages/react/src/early-input.browser.test.tsx`).
 */

import { releaseInput } from '@uniaria/testing/browser';
import type { App, VNodeChild } from 'vue';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it } from 'vitest';

import { useCheckbox } from './checkbox';
import { useNumberField } from './number-field';
import { useSlider } from './slider';
import { useTextField } from './text-field';

let app: App | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

/** The server's HTML, which `before` uses as a person does, then hydrated. */
async function hydrate(
  setup: () => () => VNodeChild,
  before: (input: HTMLInputElement) => void,
): Promise<HTMLInputElement> {
  const Root = defineComponent({ setup });
  const container = document.createElement('div');
  container.innerHTML = await renderToString(createSSRApp(Root));
  document.body.append(container);
  const input = container.querySelector<HTMLInputElement>('input, textarea')!;
  before(input);
  app = createSSRApp(Root);
  app.mount(container);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return input;
}

/** Types as before a script runs: nothing hears an event. */
const type = (text: string) => (input: HTMLInputElement) => {
  input.focus();
  input.setRangeText(text, 0, input.value.length, 'end');
};

it.each(['input', 'textarea'])(
  'keeps the text typed into an %s, and reports it once',
  async (tag) => {
    const changes: string[] = [];
    const input = await hydrate(() => {
      const { parts } = useTextField({
        defaultValue: 'Ann',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Name'),
          h(tag, parts.input),
        ]);
    }, type('Anna'));
    expect(input.value).toBe('Anna');
    expect(changes).toEqual(['Anna']);
  },
);

it('commits a number typed and left', async () => {
  const changes: (number | null)[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useNumberField({
        locale: 'en-US',
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Amount'),
          h('input', parts.input),
        ]);
    },
    (field) => {
      type('1234')(field);
      field.blur();
    },
  );
  expect(input.value).toBe('1,234');
  expect(changes).toEqual([1234]);
});

it('keeps a tick', async () => {
  const changes: boolean[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useCheckbox({
        onSelectedChange: (isSelected) => changes.push(isSelected),
      });
      return () =>
        h('label', parts.root, [
          h('input', parts.input),
          h('span', parts.label, 'Terms'),
        ]);
    },
    (field) => field.click(),
  );
  expect(input.checked).toBe(true);
  expect(changes).toEqual([true]);
});

it.each([
  ['keeps a slider that was moved', 10, 1244.5, 1],
  ['leaves one nobody moved, past the native 100', 0, 1234.5, 0],
])('%s', async (_name, steps, expected, times) => {
  const changes: unknown[] = [];
  const input = await hydrate(
    () => {
      const { parts } = useSlider({
        defaultValue: 1234.5,
        maxValue: 2000,
        step: 0.5,
        onValueChange: (value) => changes.push(value),
      });
      return () =>
        h('div', parts.root, [
          h('span', parts.label, 'Price'),
          h('div', parts.track, [
            h('div', parts.thumb, [h('input', parts.input)]),
          ]),
        ]);
    },
    (range) => {
      if (steps > 0) range.stepUp(steps * 2);
    },
  );
  expect(Number(input.value)).toBe(expected);
  expect(changes).toEqual(Array.from({ length: times }, () => expected));
});
