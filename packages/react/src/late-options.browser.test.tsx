/**
 * A native `<select>` in a form whose options come after it started, or are
 * replaced (#623): the browser chooses anew without an event, and the form
 * holds what the page shows.
 */

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';
import { OwnerProvider } from './owner';

const page = document.createElement('main');
let root: Root | undefined;
let form: FormHandle;
let setOptions: (options: readonly string[]) => void;
const onValueChange = vi.fn();
const onValuesChange = vi.fn();

afterEach(() => {
  root?.unmount();
  root = undefined;
  page.remove();
  onValueChange.mockClear();
  onValuesChange.mockClear();
});

interface Setup {
  readonly options?: readonly string[];
  readonly field?: Parameters<typeof useField>[0];
  readonly form?: Parameters<typeof useForm>[0];
}

function Country({
  options,
  ...props
}: { readonly options: readonly string[] } & NonNullable<Setup['field']>) {
  const { parts } = useField({ name: 'country', onValueChange, ...props });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Country</label>
      <select {...parts.control}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option || 'Pick one'}
          </option>
        ))}
      </select>
    </div>
  );
}

function App({ options: first = [], field, form: props }: Setup) {
  const [options, set] = useState(first);
  setOptions = set;
  form = useForm({ onValuesChange, ...props });
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>
        <Country options={options} {...field} />
      </form>
    </OwnerProvider>
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
async function show(setup: Setup) {
  document.body.append(page);
  root = createRoot(page);
  flushSync(() =>
    root!.render(
      <StrictMode>
        <App {...setup} />
      </StrictMode>,
    ),
  );
  await settle();
}
async function load(...options: string[]) {
  flushSync(() => setOptions(options));
  await settle();
}
const select = () => page.querySelector('select')!;
/** What the page shows, what the browser would send, and what the form holds. */
const country = () => {
  const { values, fields } = form.instance.getState();
  const { isDirty, isTouched, errors } = fields.country!;
  return {
    shown: select().value,
    sent: new FormData(page.querySelector('form')!).get('country'),
    held: values.country,
    isDirty,
    isTouched,
    errors,
  };
};
const untouched = (value: string) => ({
  shown: value,
  sent: value,
  held: value,
  isDirty: false,
  isTouched: false,
  errors: [],
});

describe('options that come late', () => {
  it.each<[string, Setup, string]>([
    ['no default: the first one', {}, 'a'],
    ["the field's default", { field: { defaultValue: 'b' } }, 'b'],
    ["the form's default", { form: { defaultValues: { country: 'b' } } }, 'b'],
  ])('end as those from the start, with %s', async (_name, setup, value) => {
    await show({ ...setup, options: ['a', 'b', 'c'] });
    expect(country()).toEqual(untouched(value));
    root!.unmount();

    await show(setup);
    await load('a', 'b', 'c');
    expect(country()).toEqual(untouched(value));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValuesChange).not.toHaveBeenCalled();
  });

  it('in two steps: a default waits for its own', async () => {
    await show({ field: { defaultValue: 'b' } });
    await load('');
    expect(country().held).toBe('b');
    await load('', 'a', 'b');
    expect(country()).toEqual(untouched('b'));
  });

  it('after a placeholder, with no default', async () => {
    await show({ options: ['loading'] });
    expect(country().held).toBe('loading');
    await load('a', 'b');
    expect(country()).toEqual(untouched('a'));
  });

  it('fill a required field, unless the first one is empty', async () => {
    await show({ field: { isRequired: true } });
    await form.actions.validate();
    expect(country().errors).toHaveLength(1);
    await load('a', 'b');
    expect(country()).toEqual(untouched('a'));
    await expect(form.actions.validate()).resolves.toMatchObject({
      isValid: true,
    });
    root!.unmount();

    await show({ field: { isRequired: true } });
    await load('', 'a');
    await expect(form.actions.validate()).resolves.toMatchObject({
      isValid: false,
    });
  });

  it('leave a default that the form gets later its say', async () => {
    await show({});
    await load('a', 'b');
    form.actions.setDefaultValues({ country: 'b' });
    await settle();
    expect(country()).toEqual(untouched('b'));
  });
});

describe('options that are replaced', () => {
  it('no default: the form follows the first one', async () => {
    await show({ options: ['a', 'b'] });
    await load('p', 'q');
    expect(country()).toEqual(untouched('p'));
    expect(onValuesChange).not.toHaveBeenCalled();
  });

  it.each<[string, Setup]>([
    ['a default', { field: { defaultValue: 'b' } }],
    ['no default', {}],
  ])('a pick that is gone gives way: %s', async (_name, setup) => {
    await show({ ...setup, options: ['a', 'b', 'c'] });
    await userEvent.selectOptions(select(), 'c');
    await settle();
    onValueChange.mockClear();
    onValuesChange.mockClear();
    await load('p', 'q');
    expect(country()).toMatchObject({ shown: 'p', sent: 'p', held: 'p' });
    expect(country().isTouched).toBe(true);
    // The value changed, though no person changed it.
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValuesChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ names: ['country'], source: 'program' }),
    );
  });

  it('a pick that is still there stays, also through a time with none', async () => {
    await show({ options: ['a', 'b', 'c'] });
    await userEvent.selectOptions(select(), 'c');
    await load('p', 'c');
    expect(country()).toMatchObject({ shown: 'c', sent: 'c', held: 'c' });
    await load();
    expect(country().held).toBe('c');
    await load('a', 'b', 'c');
    expect(country()).toMatchObject({ shown: 'c', sent: 'c', held: 'c' });
  });
});

it('a list with several picks shows the late ones that the form holds', async () => {
  function Inner({ options }: { readonly options: readonly string[] }) {
    const { parts } = useField({ name: 'country' });
    return (
      <select {...parts.control} multiple aria-label="Countries">
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  function Several() {
    const [options, set] = useState<readonly string[]>([]);
    setOptions = set;
    form = useForm({ defaultValues: { country: ['b', 'c'] } });
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Inner options={options} />
        </form>
      </OwnerProvider>
    );
  }
  document.body.append(page);
  root = createRoot(page);
  flushSync(() => root!.render(<Several />));
  await settle();
  await load('a', 'b', 'c');
  expect(
    Array.from(select().selectedOptions).map((option) => option.value),
  ).toEqual(['b', 'c']);
});

describe('options that come in steps', () => {
  it('a default wins when its own comes', async () => {
    await show({ field: { defaultValue: 'b' } });
    await load('a');
    expect(country()).toMatchObject({ held: 'b', isDirty: false });
    await load('a', 'b');
    expect(country()).toEqual(untouched('b'));
    await load('a', 'b', 'c');
    expect(country()).toEqual(untouched('b'));
  });

  it('a pick made in between stays', async () => {
    await show({ field: { defaultValue: 'b' } });
    await load('a', 'c');
    await userEvent.selectOptions(select(), 'c');
    await load('a', 'b', 'c');
    expect(country()).toMatchObject({ shown: 'c', sent: 'c', held: 'c' });
    expect(onValueChange.mock.calls.map(([value]) => value as string)).toEqual([
      'c',
    ]);
  });
});

it.each([
  ['before', 'q'],
  ['after', 'q'],
  ['before', 'a'],
  ['after', 'a'],
])(
  'setValue() in the same task, %s the options are replaced: %s',
  async (order, value) => {
    await show({ options: ['b', 'c'] });
    if (order === 'before') form.actions.setValue('country', value);
    flushSync(() => setOptions(['p', 'q', 'a']));
    if (order === 'after') form.actions.setValue('country', value);
    await settle();
    expect(country()).toMatchObject({ shown: value, sent: value, held: value });
  },
);

describe('outside a form', () => {
  async function plain(props: { value?: string; defaultValue?: string }) {
    function Plain() {
      const [options, set] = useState<readonly string[]>([]);
      setOptions = set;
      return <Country options={options} {...props} />;
    }
    document.body.append(page);
    root = createRoot(page);
    flushSync(() => root!.render(<Plain />));
    await settle();
    await load('a', 'b');
  }

  it('a controlled value is shown once its option is there', async () => {
    await plain({ value: 'b' });
    expect(select().value).toBe('b');
    // Its owner alone can change it: nothing is chosen, as at the start.
    await load('p', 'q');
    expect(select().selectedIndex).toBe(-1);
    await load('b', 'q');
    expect(select().value).toBe('b');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('without one, the browser alone decides', async () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    await plain({ defaultValue: 'b' });
    expect(select().value).toBe('a');
    expect(onValueChange).not.toHaveBeenCalled();
    expect(
      observe.mock.calls.filter(
        ([node, options]) => node === select() && options?.childList,
      ),
    ).toEqual([]);
    observe.mockRestore();
  });
});

it.each(['select', 'input'] as const)(
  'the default of a %s is not checked: nobody changed it',
  async (Tag) => {
    const validate = vi.fn(() => 'No');
    function Checked() {
      const { parts } = useField({ name: 'field', validate });
      return (
        <div {...parts.root}>
          <label {...parts.label}>Field</label>
          {Tag === 'select' ? (
            <select {...parts.control}>
              <option>a</option>
            </select>
          ) : (
            <input {...parts.control} defaultValue="a" />
          )}
        </div>
      );
    }
    function App() {
      form = useForm({ validationTrigger: 'change' });
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <Checked />
          </form>
        </OwnerProvider>
      );
    }
    document.body.append(page);
    root = createRoot(page);
    flushSync(() => root!.render(<App />));
    await settle();
    expect(form.instance.getState().values).toEqual({ field: 'a' });
    expect(validate).not.toHaveBeenCalled();
    expect(form.instance.getState().fields.field!.errors).toEqual([]);
  },
);
