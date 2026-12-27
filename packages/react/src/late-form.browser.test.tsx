/**
 * A form that React renders after its field, or names in a later render:
 * a reset reaches the fields it has then, and no other (#666). Every kind of
 * field; `packages/elements/src/late-form.browser.test.ts` has the elements.
 */

import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useColorChannelField } from './color-channel-field';
import { useColorField } from './color-field';
import { useColorPicker } from './color-picker';
import { useColorSwatchGroup } from './color-swatch-group';
import { useCombobox } from './combobox';
import { useDateField } from './date-field';
import { useFileField } from './file-field';
import { useForm } from './form';
import { useNumberField } from './number-field';
import { useOneTimeCodeField } from './one-time-code-field';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useRating } from './rating';
import { useSelect } from './select';
import { useSlider } from './slider';
import { useSwitch } from './switch';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  root.unmount();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const ITEMS = [{ key: 'fig', textValue: 'Fig' }];
const SWATCHES = [{ key: '#ff0000' }, { key: '#00ff00' }];
const file = new File(['a'], 'a.txt');

interface FieldProps<V> {
  readonly form: string | undefined;
  readonly value: V;
  readonly set: (value: V) => void;
}

/** A field, the value it is changed to, and the one that a reset asks for. */
function kind<V>(
  name: string,
  Field: (props: FieldProps<V>) => ReactNode,
  first: V,
  changed: V,
) {
  return { name, Field, first, changed } as {
    readonly name: string;
    readonly Field: (props: FieldProps<unknown>) => ReactNode;
    readonly first: unknown;
    readonly changed: unknown;
  };
}

const NONE: readonly string[] = [];
const KINDS = [
  kind<number | readonly number[]>(
    'slider',
    ({ form, value, set }) => {
      const { parts } = useSlider({ value, onValueChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    20,
    70,
  ),
  kind<string | null>(
    'color swatch group',
    ({ form, value, set }) => {
      const { parts, getItemProps } = useColorSwatchGroup({
        items: SWATCHES,
        name: 'swatch',
        value,
        onValueChange: set,
      });
      return (
        <div {...parts.root}>
          {SWATCHES.map(({ key }) => (
            <span key={key} {...getItemProps('swatch', key)}>
              <input {...getItemProps('input', key)} form={form} />
            </span>
          ))}
        </div>
      );
    },
    '#ff0000',
    '#00ff00',
  ),
  kind<string | null>(
    'color channel field',
    ({ form, value, set }) => {
      const { parts } = useColorChannelField({
        channel: 'red',
        value,
        onValueChange: set,
      });
      return (
        <div {...parts.root}>
          <input {...parts.input} form={form} aria-label="a" />
          <input {...parts.hiddenInput} form={form} />
        </div>
      );
    },
    '#ff0000',
    '#000000',
  ),
  kind<string | null>(
    'color field',
    ({ form, value, set }) => {
      const { parts } = useColorField({ value, onValueChange: set });
      return (
        <div {...parts.root}>
          <input {...parts.input} form={form} aria-label="a" />
          <input {...parts.hiddenInput} form={form} />
        </div>
      );
    },
    '#ff0000',
    '#00ff00',
  ),
  kind<string | null>(
    'color picker',
    ({ form, value, set }) => {
      const { parts } = useColorPicker({ value, onValueChange: set });
      return (
        <div {...parts.root}>
          <input {...parts.hiddenInput} form={form} />
        </div>
      );
    },
    '#ff0000',
    '#00ff00',
  ),
  kind(
    'text field',
    ({ form, value, set }) => {
      const { parts } = useTextField({ value, onValueChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    '',
    'Ada',
  ),
  kind<number | null>(
    'number field',
    ({ form, value, set }) => {
      const { parts } = useNumberField({ value, onValueChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    1,
    7,
  ),
  kind(
    'checkbox',
    ({ form, value, set }) => {
      const { parts } = useCheckbox({
        isSelected: value,
        onSelectedChange: set,
      });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    false,
    true,
  ),
  kind(
    'switch',
    ({ form, value, set }) => {
      const { parts } = useSwitch({ isSelected: value, onSelectedChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    false,
    true,
  ),
  kind(
    'select',
    ({ form, value, set }) => {
      const { parts } = useSelect({ items: ITEMS, value, onValueChange: set });
      return (
        <>
          <button {...parts.trigger} aria-label="a" />
          <select {...parts.hiddenSelect} form={form} />
        </>
      );
    },
    NONE,
    ['fig'],
  ),
  kind(
    'combobox',
    ({ form, value, set }) => {
      const { parts } = useCombobox({
        items: ITEMS,
        value,
        onValueChange: set,
      });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    NONE,
    ['fig'],
  ),
  kind(
    'tag field',
    ({ form, value, set }) => {
      const { parts } = useTagField({
        allowsCustomValue: true,
        value,
        onValueChange: set,
      });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    NONE,
    ['fig'],
  ),
  kind<string | null>(
    'date field',
    ({ form, value, set }) => {
      const { getItemProps } = useDateField({
        locale: 'en-US',
        value,
        onValueChange: set,
      });
      return ['0', '1', '2'].map((key) => (
        <input key={key} {...getItemProps('segment', key)} form={form} />
      ));
    },
    null,
    '2026-04-05',
  ),
  kind<readonly File[]>(
    'file field',
    ({ form, value, set }) => {
      const { parts } = useFileField({ value, onValueChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    [],
    [file],
  ),
  kind(
    'one-time code',
    ({ form, value, set }) => {
      const { parts } = useOneTimeCodeField({ value, onValueChange: set });
      return <input {...parts.input} form={form} aria-label="a" />;
    },
    '',
    '12',
  ),
  kind<number | null>(
    'rating',
    ({ form, value, set }) => {
      const { parts, getItemProps } = useRating({ value, onValueChange: set });
      return (
        <div {...parts.root}>
          {['1', '2', '3', '4', '5'].map((key) => (
            <input key={key} {...getItemProps('input', key)} form={form} />
          ))}
        </div>
      );
    },
    null,
    3,
  ),
];

type Shown = readonly [form?: string, ...forms: string[]];

describe.each(KINDS)('$name', ({ Field, first, changed }) => {
  let value: unknown;
  let asked: unknown[];
  let set!: (value: unknown) => void;
  function App({
    form,
    forms = [],
  }: {
    readonly form?: string;
    readonly forms?: readonly string[];
  }) {
    const [current, setCurrent] = useState(first);
    value = current;
    set = setCurrent;
    return (
      <>
        <Field
          form={form}
          value={current}
          set={(next) => {
            asked.push(next);
            setCurrent(next);
          }}
        />
        {forms.map((id) => (
          <form key={id} id={id} />
        ))}
      </>
    );
  }
  const show = async (form?: string, ...forms: readonly string[]) => {
    flushSync(() => root.render(<App {...(form && { form })} forms={forms} />));
    await settle();
  };
  const change = async () => {
    asked = [];
    flushSync(() => set(changed));
    await settle();
    expect(value).toEqual(changed);
  };
  const reset = async (id: string) => {
    container.querySelector<HTMLFormElement>(`#${id}`)!.reset();
    await settle();
  };

  // The field's `form`, then the forms on the page: before the change, after.
  it.each<[string, Shown, Shown]>([
    ['there from the start', ['a', 'a'], ['a', 'a']],
    ['that renders later', ['a'], ['a', 'a']],
    ['that is named later', [undefined, 'a'], ['a', 'a']],
    ['that is named instead of another', ['b', 'b', 'a'], ['a', 'b', 'a']],
  ])(
    'asks for its first value as a form %s is reset',
    async (_, before, after) => {
      await show(...before);
      await change();
      await show(...after);
      await reset('a');
      expect(value).toEqual(first);
      expect(asked).toEqual([first]);
    },
  );

  it('keeps its value as a form that it had is reset', async () => {
    await show('a', 'a', 'b');
    await change();
    await show('b', 'a', 'b');
    await reset('a');
    expect([value, asked]).toEqual([changed, []]);
  });
});

it('in a Form that holds its value, goes back to what the form has', async () => {
  const seen: unknown[] = [];
  let form!: ReturnType<typeof useForm>;
  function Name() {
    const { parts } = useTextField({
      name: 'name',
      onValueChange: (value) => seen.push(value),
    });
    return (
      <div {...parts.root}>
        <input {...parts.input} form="late" aria-label="Name" />
      </div>
    );
  }
  function App({ hasForm }: { readonly hasForm: boolean }) {
    form = useForm({ defaultValues: { name: 'Ada' } });
    return (
      <OwnerProvider owner={form}>
        <Name />
        {hasForm && <form {...form.parts.root} id="late" />}
      </OwnerProvider>
    );
  }
  flushSync(() => root.render(<App hasForm={false} />));
  await settle();
  flushSync(() => form.actions.setValue('name', 'Bo'));
  flushSync(() => root.render(<App hasForm />));
  await settle();
  const input = container.querySelector('input')!;
  expect(input.value).toBe('Bo');
  seen.length = 0;
  container.querySelector('form')!.reset();
  await settle();
  expect(input.value).toBe('Ada');
  expect(form.instance.getState()).toMatchObject({ values: { name: 'Ada' } });
  expect(seen.length).toBeLessThanOrEqual(1);
});

const PLACES: readonly [string, () => Node][] = [
  ['the same place', () => document.body],
  [
    'a shadow root',
    () =>
      document.body
        .appendChild(document.createElement('div'))
        .attachShadow({ mode: 'open' }),
  ],
  [
    'another document',
    () =>
      document.body.appendChild(document.createElement('iframe'))
        .contentDocument!.body,
  ],
];

describe.each(PLACES)(
  'a form that moves to %s with its fields',
  (_, placeOf) => {
    it('resets them, and sends what is being typed', async () => {
      const seen: unknown[] = [];
      const numbers: unknown[] = [];
      function App() {
        const text = useTextField({
          defaultValue: 'start',
          onValueChange: (value, { reason }) => seen.push([value, reason]),
        });
        const number = useNumberField({
          onValueChange: (value) => numbers.push(value),
        });
        return (
          <form onSubmit={(event) => event.preventDefault()}>
            <input {...text.parts.input} aria-label="a" />
            <input {...number.parts.input} aria-label="b" />
          </form>
        );
      }
      flushSync(() => root.render(<App />));
      await settle();
      // React keeps the fields as they are, and tells them nothing.
      placeOf().appendChild(container);
      await settle();
      const form = container.querySelector('form')!;
      const [text, number] = form.querySelectorAll('input');
      const type = (input: HTMLInputElement, value: string) => {
        input.value = value;
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
      };
      type(text!, 'typed');
      await settle();
      form.reset();
      await settle();
      expect(text!.value).toBe('start');
      expect(seen.at(-1)).toEqual(['start', 'reset']);
      type(number!, '42');
      form.requestSubmit();
      expect(numbers).toEqual([42]);
    });
  },
);

function Check({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return <input {...parts.input} aria-label={value} />;
}
function Pick({ value }: { readonly value: string }) {
  const { parts } = useRadio({ value });
  return <input {...parts.input} aria-label={value} />;
}
type Seen = (value: unknown, change: { readonly reason: string }) => void;
/** Each, and the value it starts with. */
const GROUPS: readonly [
  string,
  (props: { onChange: Seen }) => ReactNode,
  unknown,
][] = [
  [
    'checkbox group',
    ({ onChange }) => {
      const group = useCheckboxGroup({
        defaultValue: ['a'],
        onValueChange: onChange,
      });
      return (
        <OwnerProvider owner={group}>
          <div {...group.parts.root}>
            <Check value="a" />
            <Check value="b" />
          </div>
        </OwnerProvider>
      );
    },
    ['a'],
  ],
  [
    'radio group',
    ({ onChange }) => {
      const group = useRadioGroup({
        defaultValue: 'a',
        onValueChange: onChange,
      });
      return (
        <OwnerProvider owner={group}>
          <div {...group.parts.root}>
            <Pick value="a" />
            <Pick value="b" />
          </div>
        </OwnerProvider>
      );
    },
    'a',
  ],
  [
    'rating',
    ({ onChange }) => {
      const { parts, getItemProps } = useRating({
        defaultValue: 1,
        onValueChange: onChange,
      });
      return (
        <div {...parts.root}>
          {['1', '2'].map((key) => (
            <input key={key} {...getItemProps('input', key)} />
          ))}
        </div>
      );
    },
    1,
  ],
];

describe.each(PLACES)('a form that moves to %s with a group', (_, placeOf) => {
  it.each(GROUPS)(
    'resets a %s, which sends nothing',
    async (_name, Group, first) => {
      const onChange = vi.fn<Seen>();
      const App = () => (
        <form>
          <Group onChange={onChange} />
        </form>
      );
      flushSync(() => root.render(<App />));
      await settle();
      placeOf().appendChild(container);
      await settle();
      const form = container.querySelector('form')!;
      const inputs = [...form.querySelectorAll('input')];
      const two = inputs.at(-1);
      const states = () => inputs.map((input) => input.checked);
      two!.checked = true;
      two!.dispatchEvent(new Event('input', { bubbles: true }));
      two!.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      expect(states().at(-1)).toBe(true);
      // Without a name.
      expect([...new FormData(form).keys()]).toEqual([]);
      onChange.mockClear();
      form.reset();
      await settle();
      expect(states()).toEqual([true, false]);
      expect(
        onChange.mock.calls.map(([value, { reason }]) => [value, reason]),
      ).toEqual([[first, 'reset']]);
    },
  );
});
