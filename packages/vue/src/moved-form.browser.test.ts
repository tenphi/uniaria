/**
 * A form that Vue moves to another root with its fields: a `Teleport` whose
 * target changes keeps the components as they are, and tells them nothing.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { App, PropType, VNode } from 'vue';
import { createApp, defineComponent, h, nextTick, ref, Teleport } from 'vue';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useRating } from './rating';
import { useTextField } from './text-field';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
type Seen = (value: unknown, change: { readonly reason: string }) => void;

const Check = defineComponent(
  (props: { readonly value: string }) => {
    const { parts } = useCheckbox(() => ({ value: props.value }));
    return () => h('input', { ...parts.input, 'aria-label': props.value });
  },
  { props: { value: { type: String, required: true } } },
);
const Pick = defineComponent(
  (props: { readonly value: string }) => {
    const { parts } = useRadio(() => ({ value: props.value }));
    return () => h('input', { ...parts.input, 'aria-label': props.value });
  },
  { props: { value: { type: String, required: true } } },
);

/** Each field, what a person does in it, and the value it starts with. */
const FIELDS: readonly [string, (onChange: Seen) => () => VNode, unknown][] = [
  [
    'text field',
    (onChange) => {
      const { parts } = useTextField({
        defaultValue: 'a',
        onValueChange: onChange,
      });
      return () => h('div', parts.root, h('input', parts.input));
    },
    'a',
  ],
  [
    'checkbox group',
    (onChange) => {
      const group = useCheckboxGroup({
        defaultValue: ['a'],
        onValueChange: onChange,
      });
      return () =>
        h('div', group.parts.root, [
          h(Check, { value: 'a' }),
          h(Check, { value: 'b' }),
        ]);
    },
    ['a'],
  ],
  [
    'radio group',
    (onChange) => {
      const group = useRadioGroup({
        defaultValue: 'a',
        onValueChange: onChange,
      });
      return () =>
        h('div', group.parts.root, [
          h(Pick, { value: 'a' }),
          h(Pick, { value: 'b' }),
        ]);
    },
    'a',
  ],
  [
    'rating',
    (onChange) => {
      const { parts, getItemProps } = useRating({
        defaultValue: 1,
        onValueChange: onChange,
      });
      return () =>
        h(
          'div',
          parts.root,
          ['1', '2'].map((key) => h('input', getItemProps('input', key))),
        );
    },
    1,
  ],
];

describe('a form in a Teleport that goes to a shadow root', () => {
  it.each(FIELDS)('resets a %s', async (_, setup, first) => {
    const onChange = vi.fn<Seen>();
    const Field = defineComponent({
      props: { onSeen: { type: Function as PropType<Seen>, required: true } },
      setup: (props) => setup(props.onSeen),
    });
    const here = document.body.appendChild(document.createElement('div'));
    const there = document.body
      .appendChild(document.createElement('div'))
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('div'));
    const target = ref(here);
    app = createApp(() =>
      h(Teleport, { to: target.value }, [
        h('form', h(Field, { onSeen: onChange })),
      ]),
    );
    app.mount(document.createElement('div'));
    await settle();
    const form = here.querySelector('form')!;
    target.value = there;
    await nextTick();
    expect(there.contains(form)).toBe(true);

    const input = [...form.querySelectorAll('input')].at(-1)!;
    if (input.type === 'text') input.value = 'b';
    else input.checked = true;
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(onChange).toHaveBeenCalledOnce();
    // Without a name, it sends nothing.
    expect([...new FormData(form).keys()]).toEqual([]);
    form.reset();
    await settle();
    expect(
      onChange.mock.calls
        .slice(1)
        .map(([value, { reason }]) => [value, reason]),
    ).toEqual([[first, 'reset']]);
  });
});
