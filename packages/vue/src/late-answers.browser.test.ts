/**
 * Typing while the owner still has to answer older texts, and changes them
 * (#669), as in React (`packages/react/src/late-answers.browser.test.tsx`).
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { afterEach, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { useTextField } from './text-field';

let app: App | undefined;
afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

/** Texts the owner is behind while the person types. No clock decides it. */
const LATE = 3;

it.each([
  ['capitals', 'wzwzwyy', 'WZWZWYY', (text: string) => text.toUpperCase()],
  [
    'a card number',
    '123456789',
    '1234 5678 9',
    (text: string) => text.replace(/\D/g, '').replace(/(.{4})(?=.)/g, '$1 '),
  ],
])('%s that come late lose nothing', async (_name, typed, end, change) => {
  const answers: (() => void)[] = [];
  const answer = async (left: number) => {
    while (answers.length > left) {
      answers.shift()!();
      await nextTick();
    }
  };
  const Field = defineComponent({
    setup() {
      const value = ref('');
      const { parts } = useTextField(() => ({
        value: value.value,
        onValueChange: (text) =>
          void answers.push(() => (value.value = change(text))),
      }));
      return () =>
        h('div', parts.root, [
          h('input', { ...parts.input, 'aria-label': 'Text' }),
        ]);
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(Field);
  app.mount(container);
  const input = container.querySelector('input')!;
  input.focus();
  for (const key of typed) {
    await keyboard.press(key);
    await answer(LATE);
  }
  expect(input.value).toBe(typed);
  await answer(0);
  expect(input.value).toBe(end);
});

it('Enter chooses what is typed, as an answer comes right behind the last key (#751)', async () => {
  const items = ['Apple', 'Fig'].map((textValue) => ({
    key: textValue.toLowerCase(),
    textValue,
  }));
  const answers: (() => void)[] = [];
  const chosen: (readonly string[])[] = [];
  const Field = defineComponent({
    setup() {
      const text = ref('');
      const { parts, getItemProps } = useCombobox(() => ({
        items,
        inputValue: text.value,
        onInputChange: (next) =>
          void answers.push(() => (text.value = next ?? '')),
        onValueChange: (next) => void chosen.push(next),
      }));
      return () =>
        h('div', parts.root, [
          h('input', { ...parts.input, 'aria-label': 'Fruit' }),
          h('div', parts.popover, [
            h(
              'div',
              parts.list,
              items.map(({ key, textValue }) =>
                h('div', getItemProps('option', key), textValue),
              ),
            ),
          ]),
        ]);
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(Field);
  app.mount(container);
  const input = container.querySelector('input')!;
  input.focus();
  for (const key of 'fi') await keyboard.press(key);
  // Due before any timer that the next letter starts.
  setTimeout(answers.shift()!);
  input.value = 'fig';
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await keyboard.press('Enter');
  expect([chosen, input.value]).toEqual([[['fig']], 'Fig']);
  for (const answer of answers) {
    answer();
    await nextTick();
  }
  expect(input.value).toBe('Fig');
});
