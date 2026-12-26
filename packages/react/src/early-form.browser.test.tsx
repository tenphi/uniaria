/**
 * What a person did in a Form's fields before the page's scripts ran (#623):
 * the form has it, and the field reports it once, as outside a form.
 */

import { StrictMode, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useCombobox } from './combobox';
import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';
import { countStarts, hydrated } from './hydration.fixture';
import { useNumberField } from './number-field';
import { useOneTimeCodeField } from './one-time-code-field';
import { OwnerProvider } from './owner';
import { useSlider } from './slider';
import { useSwitch } from './switch';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root | undefined;
let container: HTMLElement;

const pageLanguage = document.documentElement.lang;
afterEach(() => {
  document.documentElement.lang = pageLanguage;
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

type Early = (control: HTMLInputElement) => void;

/** The server's HTML, which `before` uses as a person does, then hydrated. */
async function hydrate(app: ReactElement, before: Early) {
  const page = countStarts(app);
  container = document.createElement('div');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  const control = container.querySelector<HTMLInputElement>(
    'input:not([type="hidden"]), textarea, select',
  )!;
  before(control);
  root = hydrateRoot(container, page);
  await hydrated(page);
  await settle();
  return control;
}

/** Types as before a script runs: nothing hears an event. */
const type =
  (text: string): Early =>
  (input) => {
    input.focus();
    input.setRangeText(text, 0, input.value.length, 'end');
  };
const typeAndLeave =
  (text: string): Early =>
  (input) => {
    type(text)(input);
    input.blur();
  };
const pick =
  (value: string): Early =>
  (control) => {
    control.value = value;
  };
const tick: Early = (input) => input.click();

type Report = (value: unknown, details: { cancel(): void }) => void;
interface Props {
  readonly onChange: Report;
  /** What the owner holds, or the field's default. */
  readonly own?: Record<string, unknown>;
}

function Text({ onChange, own, isArea }: Props & { isArea?: boolean }) {
  const { parts } = useTextField({
    name: 'field',
    ...own,
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Text</label>
      {isArea ? <textarea {...parts.input} /> : <input {...parts.input} />}
    </div>
  );
}
function Code({ onChange, own }: Props) {
  const { parts, getItemProps } = useOneTimeCodeField({
    name: 'field',
    ...own,
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Code</label>
      <div {...parts.wrapper}>
        {['0', '1', '2', '3', '4', '5'].map((key) => (
          <span key={key} {...getItemProps('slot', key)} />
        ))}
        <input {...parts.input} />
      </div>
    </div>
  );
}
function Toggle({
  onChange,
  own,
  use,
}: Props & { readonly use: typeof useCheckbox | typeof useSwitch }) {
  const { parts } = use({ name: 'field', ...own, onSelectedChange: onChange });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>On</span>
    </label>
  );
}
function Amount({ onChange, own }: Props) {
  const { parts } = useNumberField({
    name: 'field',
    locale: 'en-US',
    ...own,
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Amount</label>
      <input {...parts.input} />
      <input {...parts.hiddenInput} />
    </div>
  );
}
function Native({
  onChange,
  own,
  tag: Tag = 'input',
  type: inputType,
}: Props & { tag?: 'input' | 'select'; type?: string }) {
  const { parts } = useField({
    name: 'field',
    ...own,
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Native</label>
      <Tag {...parts.control} type={inputType}>
        {Tag === 'select'
          ? ['a', 'b'].map((key) => <option key={key}>{key}</option>)
          : undefined}
      </Tag>
    </div>
  );
}

const FIELDS: [string, (props: Props) => ReactElement, Early, unknown][] = [
  ['a text', (props) => <Text {...props} />, type('Ann'), 'Ann'],
  ['a text left', (props) => <Text {...props} />, typeAndLeave('Ann'), 'Ann'],
  ['lines', (props) => <Text isArea {...props} />, type('a\nb'), 'a\nb'],
  ['a code', (props) => <Code {...props} />, type('123456'), '123456'],
  ['a tick', (p) => <Toggle use={useCheckbox} {...p} />, tick, true],
  ['a switch', (p) => <Toggle use={useSwitch} {...p} />, tick, true],
  ['a number', (props) => <Amount {...props} />, typeAndLeave('1234'), 1234],
  ['a native text', (p) => <Native {...p} />, type('Ann'), 'Ann'],
  ['a native box', (p) => <Native type="checkbox" {...p} />, tick, true],
  ['a select', (p) => <Native tag="select" {...p} />, pick('b'), 'b'],
];

let form!: FormHandle;
function Page({
  children,
  ...options
}: { readonly children: ReactElement } & NonNullable<
  Parameters<typeof useForm>[0]
>) {
  form = useForm(options);
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>{children}</form>
    </OwnerProvider>
  );
}

describe.each([false, true])('in a Form (Strict Mode: %s)', (isStrict) => {
  const wrap = (page: ReactElement) =>
    isStrict ? <StrictMode>{page}</StrictMode> : page;

  it.each(FIELDS)('%s is reported once', async (_name, field, early, value) => {
    const onChange = vi.fn();
    const onValuesChange = vi.fn();
    const validate = vi.fn(() => undefined);
    await hydrate(
      wrap(
        <Page validationTrigger="change" onValuesChange={onValuesChange}>
          {field({ onChange, own: { validate } })}
        </Page>,
      ),
      early,
    );
    expect(onChange.mock.calls.map(([each]) => each)).toEqual([value]);
    const { values, fields, isDirty } = form.instance.getState();
    expect(values).toEqual({ field: value });
    expect(isDirty).toBe(true);
    expect(fields.field).toMatchObject({ isTouched: true, status: 'valid' });
    expect(onValuesChange).toHaveBeenCalledOnce();
    expect(onValuesChange.mock.calls[0]![0]).toMatchObject({ source: 'user' });
  });

  it.each(FIELDS)(
    '%s that nobody changed reports nothing',
    async (_n, field) => {
      const onChange = vi.fn();
      const onValuesChange = vi.fn();
      await hydrate(
        wrap(
          <Page onValuesChange={onValuesChange}>{field({ onChange })}</Page>,
        ),
        () => undefined,
      );
      expect(onChange).not.toHaveBeenCalled();
      expect(onValuesChange).not.toHaveBeenCalled();
      expect(form.instance.getState().isDirty).toBe(false);
    },
  );
});

it('an app that keeps a copy of a text has it from the start', async () => {
  function App() {
    const [copy, setCopy] = useState('');
    return (
      <Page>
        <>
          <Text onChange={(value) => setCopy(value as string)} />
          <output>{copy}</output>
        </>
      </Page>
    );
  }
  await hydrate(<App />, type('Ann'));
  expect(container.querySelector('output')!.textContent).toBe('Ann');
});

describe('with the blur trigger', () => {
  const Checked = ({ children }: { readonly children: ReactElement }) => (
    <Page validationTrigger="blur">{children}</Page>
  );
  const own = { validate: () => 'No' };
  const errors = () => form.instance.getState().fields.field!.errors;

  it.each([
    ['a text', Text],
    ['a number', Amount],
  ])('%s that focus has left is checked, in silence', async (_name, Field) => {
    await hydrate(
      <Checked>
        <Field onChange={() => undefined} own={own} />
      </Checked>,
      typeAndLeave('12'),
    );
    expect(errors()).toEqual(['No']);
    // Several fields can have one. A blur's is said 150 ms later.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const live = [...document.querySelectorAll('[aria-live]')];
    expect(live.map((region) => region.textContent).join('')).toBe('');
  });

  it('a text that has focus is checked once focus leaves', async () => {
    const input = await hydrate(
      <Checked>
        <Text onChange={() => undefined} own={own} />
      </Checked>,
      type('12'),
    );
    expect(errors()).toEqual([]);
    input.blur();
    await settle();
    expect(errors()).toEqual(['No']);
  });
});

it('a number that has focus is taken by a submit, as one typed later', async () => {
  const onChange = vi.fn();
  const sent = vi.fn();
  await hydrate(
    <Page handleSubmit={(values) => void sent(values)}>
      <Amount onChange={onChange} />
    </Page>,
    type('1234'),
  );
  expect(onChange).not.toHaveBeenCalled();
  form.actions.submit();
  await settle();
  expect(sent.mock.calls[0]![0]).toEqual({ field: 1234 });
  expect(onChange.mock.calls.map(([value]) => value)).toEqual([1234]);
});

describe.each([false, true])('a number (Strict Mode: %s)', (isStrict) => {
  const wrap = (page: ReactElement) =>
    isStrict ? <StrictMode>{page}</StrictMode> : page;

  // The page's language is read, and the form takes the field's default, while
  // the field starts: neither may take the text from the person.
  it.each<[string, string, Record<string, unknown>, Record<string, unknown>]>([
    ['a page in English', 'en', { locale: undefined }, {}],
    ['a default of the form', 'en', { locale: undefined }, { field: 5 }],
    ['a default of its own', 'en-US', { defaultValue: 5 }, {}],
    ['both', 'en', { locale: undefined, defaultValue: 5 }, {}],
  ])(
    'that has focus stays, and is taken on blur: %s',
    async (_name, language, own, defaultValues) => {
      document.documentElement.lang = language;
      const onChange = vi.fn();
      const input = await hydrate(
        wrap(
          <Page defaultValues={defaultValues}>
            <Amount onChange={onChange} own={own} />
          </Page>,
        ),
        type('1234'),
      );
      expect(input.value).toBe('1234');
      expect(onChange).not.toHaveBeenCalled();
      input.blur();
      await settle();
      expect(input.value).toBe('1,234');
      expect(form.instance.getState().values).toEqual({ field: 1234 });
      expect(onChange.mock.calls.map(([value]) => value)).toEqual([1234]);
    },
  );

  it.each([
    ['0,5', 0.5],
    ['1.234,5', 1234.5],
  ])('is read in the language of the page: %s', async (text, value) => {
    document.documentElement.lang = 'de';
    for (const early of [type(text), typeAndLeave(text)]) {
      const onChange = vi.fn();
      const input = await hydrate(
        wrap(
          <Page>
            <Amount onChange={onChange} own={{ locale: undefined }} />
          </Page>,
        ),
        early,
      );
      input.blur();
      await settle();
      expect(input.value).toBe(text);
      expect(form.instance.getState().values).toEqual({ field: value });
      expect(onChange.mock.calls.map(([each]) => each)).toEqual([value]);
      root!.unmount();
      document.body.replaceChildren();
    }
  });
});

it('text taken out is reported, though only the form has a default', async () => {
  for (const [Field, start] of [
    [Text, 'Ann'],
    [Code, '123456'],
  ] as const) {
    const onChange = vi.fn();
    await hydrate(
      <Page defaultValues={{ field: start }}>
        <Field onChange={onChange} />
      </Page>,
      type(''),
    );
    expect(onChange.mock.calls.map(([value]) => value)).toEqual(['']);
    expect(form.instance.getState().values).toEqual({ field: '' });
    root!.unmount();
    document.body.replaceChildren();
  }
});

it('a number taken out and an empty option picked are changes, not "no value"', async () => {
  const pickNone = (props: Props) => {
    const Choice = () => {
      const { parts } = useField({
        name: 'field',
        onValueChange: props.onChange,
      });
      return (
        <div {...parts.root}>
          <label {...parts.label}>Choice</label>
          <select {...parts.control} defaultValue="a">
            <option value="">None</option>
            <option value="a">A</option>
          </select>
        </div>
      );
    };
    return <Choice />;
  };
  for (const [field, start, early, value] of [
    [(p: Props) => <Amount {...p} />, 5, typeAndLeave(''), null],
    [pickNone, 'a', pick(''), ''],
  ] as const) {
    const onChange = vi.fn();
    const control = await hydrate(
      <Page defaultValues={{ field: start }}>{field({ onChange })}</Page>,
      early,
    );
    expect(control.value).toBe('');
    expect(onChange.mock.calls.map(([each]) => each)).toEqual([value]);
    expect(form.instance.getState().values).toEqual({ field: value });
    root!.unmount();
    document.body.replaceChildren();
  }
});

// The server showed the form's value, so the field's own default is a change.
it.each<[string, ReactElement, unknown, Early, unknown]>([
  [
    'text',
    <Text onChange={() => undefined} own={{ defaultValue: '' }} />,
    'Ann',
    typeAndLeave(''),
    '',
  ],
  [
    'a number',
    <Amount onChange={() => undefined} own={{ defaultValue: 7 }} />,
    5,
    typeAndLeave('7'),
    7,
  ],
  [
    'a tick',
    <Toggle
      use={useCheckbox}
      onChange={() => undefined}
      own={{ defaultSelected: false }}
    />,
    true,
    tick,
    false,
  ],
  [
    'a switch',
    <Toggle
      use={useSwitch}
      onChange={() => undefined}
      own={{ defaultSelected: true }}
    />,
    false,
    tick,
    true,
  ],
])(
  '%s that ends on the default of its own is reported and checked',
  async (_name, field, start, early, value) => {
    const onChange = vi.fn();
    const props = field.props as Props;
    await hydrate(
      <Page defaultValues={{ field: start }} validationTrigger="blur">
        <field.type
          {...props}
          onChange={onChange}
          own={{ ...props.own, validate: () => 'No' }}
        />
      </Page>,
      early,
    );
    expect(onChange.mock.calls.map(([each]) => each)).toEqual([value]);
    const { values, fields } = form.instance.getState();
    expect(values).toEqual({ field: value });
    expect(fields.field).toMatchObject({ errors: ['No'], isTouched: true });
  },
);

const FRUIT = ['Apple', 'Cherry'].map((key) => ({ key, textValue: key }));
function Fruit() {
  const { parts, getItemProps } = useCombobox({
    items: FRUIT,
    name: 'field',
    validate: () => 'No',
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Fruit</label>
      <input {...parts.input} />
      <div {...parts.popover}>
        <div {...parts.list}>
          {FRUIT.map(({ key }) => (
            <div key={key} {...getItemProps('option', key)}>
              {key}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Tags() {
  const { parts } = useTagField({ name: 'field', validate: () => 'No' });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Tags</label>
      <input {...parts.input} />
    </div>
  );
}
function Several() {
  const { parts } = useField({ name: 'field', validate: () => 'No' });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Several</label>
      <select multiple {...parts.control}>
        <option>a</option>
        <option>b</option>
      </select>
    </div>
  );
}
function Volume() {
  const { parts } = useSlider({ name: 'field', validate: () => 'No' });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Volume</span>
      <div {...parts.track}>
        <div {...parts.thumb}>
          <input {...parts.input} />
        </div>
      </div>
    </div>
  );
}
function Box({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}
function Boxes() {
  const group = useCheckboxGroup({ name: 'field', validate: () => 'No' });
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Boxes</span>
        <Box value="a" />
        <Box value="b" />
      </div>
    </OwnerProvider>
  );
}
it.each<[string, () => ReactElement, Early, unknown]>([
  ['a combo box', Fruit, typeAndLeave('Cherry'), 'Cherry'],
  ['a tag field', Tags, typeAndLeave('Ann'), ['Ann']],
  [
    'a list of options',
    Several,
    (control) => {
      (control as unknown as HTMLSelectElement).options[1]!.selected = true;
    },
    ['b'],
  ],
  ['a slider', Volume, (input) => input.stepUp(5), 5],
  ['a checkbox group', Boxes, tick, ['a']],
])(
  '%s that focus has left is checked, if it checks on blur',
  async (_name, Field, early, value) => {
    await hydrate(
      <Page validationTrigger="blur">
        <Field />
      </Page>,
      (control) => {
        early(control);
        control.blur();
      },
    );
    const { fields, values } = form.instance.getState();
    expect(values).toEqual({ field: value });
    expect(fields.field).toMatchObject({ errors: ['No'], isTouched: true });
  },
);

// What an app learns only in the browser, and sets right then.
it.each(['its locale', 'its currency', "the page's language", 'a record'])(
  'a number that has focus outlives a change of %s',
  async (what) => {
    document.documentElement.lang = 'en';
    const onChange = vi.fn();
    function App() {
      const [isKnown, setKnown] = useState(false);
      useEffect(() => {
        const timer = setTimeout(() => {
          setKnown(true);
          if (what === "the page's language") {
            document.documentElement.lang = 'de';
          }
        }, 10);
        return () => clearTimeout(timer);
      }, []);
      const own =
        what === 'its locale'
          ? { locale: isKnown ? 'de-DE' : 'en-US' }
          : what === 'its currency' && isKnown
            ? { formatOptions: { style: 'currency', currency: 'EUR' } }
            : { locale: undefined };
      return (
        <Page
          defaultValues={what === 'a record' && isKnown ? { field: 3 } : {}}
        >
          <Amount onChange={onChange} own={own} />
        </Page>
      );
    }
    const input = await hydrate(<App />, type('12'));
    expect(input.value).toBe('12');
    input.blur();
    await settle();
    expect(form.instance.getState().values).toEqual({ field: 12 });
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([12]);
  },
);

it('a disabled or read-only text goes to the form without a report', async () => {
  for (const own of [{ isDisabled: true }, { isReadOnly: true }]) {
    const onChange = vi.fn();
    await hydrate(
      <Page>
        <Text onChange={onChange} own={own} />
      </Page>,
      (input) => (input.value = 'Ann'),
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(form.instance.getState().values).toEqual({ field: 'Ann' });
    root!.unmount();
  }
});
