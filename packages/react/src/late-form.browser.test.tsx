/**
 * A form that React renders after its field, or names in a later render:
 * a reset reaches the fields it has then, and no other (#666). Every kind of
 * field; `packages/elements/src/late-form.browser.test.ts` has the elements.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { Suspense, startTransition, useState } from 'react';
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
import { useDatePicker } from './date-picker';
import { useFileField } from './file-field';
import { useForm } from './form';
import { useNumberField } from './number-field';
import { useNumberInput } from './number-input';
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
import { useTextInput } from './text-input';
import { useTimeField } from './time-field';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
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
          <button {...parts.clear}>Clear</button>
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
  kind<string | null>(
    'time field',
    ({ form, value, set }) => {
      const { getItemProps } = useTimeField({
        locale: 'en-GB',
        value,
        onValueChange: set,
      });
      return ['0', '1'].map((key) => (
        <input key={key} {...getItemProps('segment', key)} form={form} />
      ));
    },
    null,
    '10:30:00',
  ),
  kind<string | null>(
    'date picker',
    ({ form, value, set }) => {
      const { getItemProps } = useDatePicker({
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

/** What a person does to change each, from its first control on. */
const DATE = [...'04052026'];
const KEYS: Readonly<Record<string, readonly string[]>> = {
  slider: ['ArrowRight'],
  'color swatch group': ['ArrowRight'],
  'color channel field': ['1', 'Enter'],
  'color field': [...'#00ff00', 'Enter'],
  'color picker': ['Enter'],
  'text field': ['b'],
  'number field': ['7', 'Enter'],
  checkbox: [' '],
  switch: [' '],
  select: ['f'],
  combobox: [...'fig', 'Enter'],
  'tag field': [...'fig', 'Enter'],
  'date field': DATE,
  'time field': [...'1030'],
  'date picker': DATE,
  'one-time code': ['1'],
  rating: ['ArrowRight'],
};

/** The owner's answers, given by hand (#716). */
describe.each(KINDS)('$name, whose app answers late', (each) => {
  const { name, Field, first } = each;
  let value: unknown;
  let asked: unknown[];
  let answers: (() => void)[];
  beforeEach(async () => {
    asked = [];
    answers = [];
    function App() {
      const [current, setCurrent] = useState(first);
      value = current;
      return (
        <form id="a" onSubmit={(event) => event.preventDefault()}>
          <Field
            form="a"
            value={current}
            set={(next) => {
              asked.push(next);
              answers.push(() => setCurrent(() => next));
            }}
          />
        </form>
      );
    }
    flushSync(() => root.render(<App />));
    await settle();
  });
  const change = async () => {
    const control = container.querySelector<HTMLElement>(
      'input:not([type=hidden]), button',
    )!;
    if (name === 'file field') {
      const data = new DataTransfer();
      data.items.add(file);
      (control as HTMLInputElement).files = data.files;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
    control.focus();
    if (control instanceof HTMLInputElement && control.type === 'text') {
      control.select();
    }
    for (const key of KEYS[name] ?? []) await keyboard.press(key);
    await settle();
    expect(asked.length).toBeGreaterThan(0);
  };
  const reset = async () => {
    container.querySelector('form')!.reset();
    await settle();
  };
  const answer = async () => {
    for (const each of answers.splice(0)) flushSync(each);
    await settle();
  };

  it('is asked for its first value by a reset before the answer', async () => {
    await change();
    const before = asked.length;
    await reset();
    // Another one right after asks for nothing more.
    await reset();
    expect(asked.slice(before)).toEqual([first]);
    await answer();
    expect(value).toEqual(first);
  });

  it('is asked for nothing more once it answered', async () => {
    await change();
    await answer();
    await reset();
    await answer();
    const before = asked.length;
    await reset();
    expect([value, asked.length]).toEqual([first, before]);
  });
});

type Typed = string | number | null;
/** Controls that keep what is typed until their owner answers. */
const TYPED: readonly [
  string,
  (props: {
    readonly value: Typed;
    readonly onValueChange: (
      value: Typed,
      change: { readonly reason: string; cancel(): void },
    ) => void;
  }) => ReactNode,
  Typed,
  Typed,
][] = [
  [
    'text field',
    ({ value, onValueChange }) => {
      const { parts } = useTextField({ value: value as string, onValueChange });
      return <input {...parts.input} aria-label="a" />;
    },
    'a',
    '8',
  ],
  [
    'text input',
    ({ value, onValueChange }) => {
      const { parts } = useTextInput({ value: value as string, onValueChange });
      return <input {...parts.root} aria-label="a" />;
    },
    'a',
    '8',
  ],
  [
    'number field',
    ({ value, onValueChange }) => {
      const { parts } = useNumberField({
        value: value as number,
        onValueChange,
      });
      return <input {...parts.input} aria-label="a" />;
    },
    5,
    8,
  ],
  [
    'number input',
    ({ value, onValueChange }) => {
      const { parts } = useNumberInput({
        value: value as number,
        onValueChange,
      });
      return <input {...parts.input} aria-label="a" />;
    },
    5,
    8,
  ],
];

describe.each(TYPED)('typed into a %s right after a reset', (...given) => {
  const [, Field, first, typed] = given;
  let value: Typed;
  let set: (value: Typed) => void;
  let asked: Typed[];
  let answers: (() => void)[];
  let isCancelled: boolean;
  const input = () => container.querySelector('input')!;
  const type = async (key: string) => {
    input().select();
    await keyboard.press(key);
  };
  const reset = async () => {
    container.querySelector('form')!.reset();
    await settle();
  };
  /** What shows after each answer. */
  const answer = () =>
    answers.splice(0).map((each) => {
      flushSync(each);
      return input().value;
    });
  beforeEach(async () => {
    asked = [];
    answers = [];
    isCancelled = false;
    function App() {
      const [current, setCurrent] = useState(first);
      value = current;
      set = (next) => flushSync(() => setCurrent(next));
      return (
        <form onSubmit={(event) => event.preventDefault()}>
          <Field
            value={current}
            onValueChange={(next, change) => {
              asked.push(next);
              if (change.reason === 'reset' && isCancelled) change.cancel();
              else answers.push(() => setCurrent(next));
            }}
          />
        </form>
      );
    }
    flushSync(() => root.render(<App />));
    await settle();
    input().focus();
  });

  it('stays, with a change from before the reset on its way too', async () => {
    await type('7');
    await keyboard.press('Enter');
    await reset();
    await type('8');
    const count = answers.length;
    expect(answer()).toEqual(Array.from({ length: count }, () => '8'));
    await keyboard.press('Enter');
    answer();
    expect([value, input().value]).toEqual([typed, '8']);
  });

  it('stays, with the reset alone on its way', async () => {
    set(typeof first === 'number' ? 9 : 'z');
    await reset();
    await type('8');
    expect(new Set(answer())).toEqual(new Set(['8']));
  });

  it('goes with the next reset, where the owner refuses it', async () => {
    await type('8');
    answers = [];
    await reset();
    expect(input().value).toBe(String(first));
  });

  it('goes as the owner sets a value of its own after a cancelled reset', async () => {
    const own = typeof first === 'number' ? 9 : 'z';
    set(own);
    isCancelled = true;
    await reset();
    await type('8');
    answers = [];
    set(first);
    expect(input().value).toBe(String(first));
  });
});

describe('a slider right after a reset that has no answer yet', () => {
  let asked: unknown[];
  let commits: unknown[];
  let answers: (() => void)[];
  const thumbs = () => [
    ...container.querySelectorAll<HTMLInputElement>('input'),
  ];
  const show = (first: number | readonly number[]) => {
    asked = [];
    commits = [];
    answers = [];
    function App() {
      const [value, setValue] = useState(first);
      const { parts } = useSlider({
        value,
        onValueChange(next) {
          asked.push(next);
          answers.push(() => setValue(next));
        },
        onValueCommit: (next) => commits.push(next),
      });
      return (
        <form>
          <input {...parts.input} aria-label="From" />
          {Array.isArray(first) && (
            <input {...parts.endInput} aria-label="To" />
          )}
        </form>
      );
    }
    flushSync(() => root.render(<App />));
  };
  const answer = () => {
    for (const each of answers.splice(0)) flushSync(each);
  };
  const reset = async () => {
    container.querySelector('form')!.reset();
    await settle();
  };

  it('asks for the value that it still shows', async () => {
    show(20);
    thumbs()[0]!.focus();
    await keyboard.press('End');
    answer();
    expect(commits).toEqual([100]);
    await reset();
    await keyboard.press('End');
    expect(asked).toEqual([100, 20, 100]);
    answer();
    await settle();
    // The app may have stored the reset's value, so 100 is committed again.
    expect([thumbs()[0]!.value, commits]).toEqual(['100', [100, 100]]);
  });

  it.each([
    ['End', true, 100],
    ['End', false, 100],
    ['ArrowLeft', true, 99],
    ['ArrowLeft', false, 19],
  ])('commits %s once, an app that is late: %s', async (key, isLate, last) => {
    show(20);
    thumbs()[0]!.focus();
    await keyboard.press('End');
    answer();
    commits = [];
    await reset();
    if (!isLate) answer();
    await keyboard.press(key);
    answer();
    await settle();
    expect(commits).toEqual([last]);
  });

  it('commits nothing with a key that changes nothing', async () => {
    show(0);
    thumbs()[0]!.focus();
    await keyboard.press('End');
    answer();
    await reset();
    answer();
    await settle();
    await keyboard.press('Home');
    await settle();
    expect([asked, commits]).toEqual([[100, 0], [100]]);
  });

  it('moves one thumb, and the other one goes back', async () => {
    show([20, 80]);
    thumbs()[0]!.focus();
    await keyboard.press('ArrowRight');
    answer();
    await reset();
    thumbs()[1]!.focus();
    await keyboard.press('ArrowRight');
    expect(asked).toEqual([
      [21, 80],
      [20, 80],
      [20, 81],
    ]);
  });
});

it('a reset before the answer goes back to the text of a combo box', async () => {
  const asked: string[] = [];
  const answers: (() => void)[] = [];
  function App() {
    const [inputValue, setInputValue] = useState('');
    const { parts } = useCombobox({
      items: ITEMS,
      inputValue,
      onInputChange(text = '', { reason }) {
        asked.push(`${reason} ${text}`);
        answers.push(() => setInputValue(text));
      },
    });
    return (
      <form>
        <input {...parts.input} aria-label="a" />
      </form>
    );
  }
  flushSync(() => root.render(<App />));
  await settle();
  const input = container.querySelector('input')!;
  input.focus();
  await keyboard.press('p');
  container.querySelector('form')!.reset();
  await settle();
  for (const answer of answers) flushSync(answer);
  await settle();
  expect([asked, input.value]).toEqual([['input p', 'reset '], '']);
});

it('a reset wins over a value whose render React has not committed', async () => {
  let load!: () => void;
  const page = new Promise<void>((done) => (load = done));
  let isLoaded = false;
  /** Suspends, as a page that loads what it shows does. */
  const Results = () => {
    if (!isLoaded) throw page;
    return null;
  };
  function App() {
    const [query, setQuery] = useState('');
    const { parts } = useTextField({
      value: query,
      onValueChange: (value) => startTransition(() => setQuery(value)),
    });
    return (
      <form>
        <input {...parts.input} aria-label="Search" />
        <output>{query}</output>
        {query === 'b' && <Results />}
      </form>
    );
  }
  flushSync(() =>
    root.render(
      <Suspense>
        <App />
      </Suspense>,
    ),
  );
  await settle();
  const input = container.querySelector('input')!;
  input.focus();
  await keyboard.press('b');
  await settle();
  container.querySelector('form')!.reset();
  await settle();
  isLoaded = true;
  load();
  await settle();
  expect([input.value, container.querySelector('output')!.textContent]).toEqual(
    ['', ''],
  );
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
