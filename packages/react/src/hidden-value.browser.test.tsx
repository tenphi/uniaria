/**
 * What a form sends for a field whose value sits in a hidden input. React
 * writes the default of an input again each time it updates the element, and
 * a hidden input has no value besides its default. So a render, whoever does
 * it and however late it commits, must leave the field's value there.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import {
  Fragment,
  StrictMode,
  memo,
  startTransition,
  useEffect,
  useState,
} from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCombobox } from './combobox';
import { useDateField } from './date-field';
import { useDatePicker } from './date-picker';
import { countStarts, hydrated } from './hydration.fixture';
import { useNumberField } from './number-field';
import { useTimeField } from './time-field';

let root: Root | undefined;

beforeEach(() => {
  vi.spyOn(console, 'error');
});
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  // No warning about what React gets as a default.
  expect(console.error).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

type InputProps = Readonly<Record<string, unknown>>;
type Hidden = (props: { readonly input: InputProps }) => ReactElement;

/** The hidden input as the page's own component, which may render alone. */
let renderInput: () => void = () => undefined;
const HiddenInput = memo(function HiddenInput({
  input,
}: {
  readonly input: InputProps;
}) {
  const [, setRenders] = useState(0);
  renderInput = () => flushSync(() => setRenders((renders) => renders + 1));
  return <input {...input} name="value" />;
});

interface FieldProps {
  readonly Hidden: Hidden | typeof HiddenInput;
  readonly isControlled?: boolean;
}

/** `defaultValue`, or the value with its owner's state. */
function useValue<T>(
  first: T,
  isControlled: boolean | undefined,
): { value?: T; defaultValue?: T; onValueChange?: (value: T) => void } {
  const [value, setValue] = useState(first);
  return isControlled
    ? { value, onValueChange: setValue }
    : { defaultValue: first };
}

function Amount({ Hidden, isControlled }: FieldProps) {
  const { parts } = useNumberField({
    locale: 'en-US',
    ...useValue<number | null>(1, isControlled),
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Amount</label>
      <input {...parts.input} data-target="" />
      <Hidden input={parts.hiddenInput} />
    </div>
  );
}

const PLACES = ['0', '1', '2'];
type Segments = Pick<
  ReturnType<typeof useDateField>,
  'getItemProps'
>['getItemProps'];
const segments = (getItemProps: Segments) =>
  PLACES.map((key) => (
    <Fragment key={key}>
      <input
        {...getItemProps('segment', key)}
        {...(key === '1' ? { 'data-target': '' } : {})}
      />
      <span {...getItemProps('separator', key)} />
    </Fragment>
  ));

function Due({ Hidden, isControlled }: FieldProps) {
  const { parts, getItemProps } = useDateField({
    locale: 'en-US',
    ...useValue<string | null>('2026-04-05', isControlled),
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Due</span>
      <div {...parts.wrapper}>{segments(getItemProps)}</div>
      <Hidden input={parts.hiddenInput} />
    </div>
  );
}

function Start({ Hidden, isControlled }: FieldProps) {
  const { parts, getItemProps } = useTimeField({
    locale: 'en-US',
    ...useValue<string | null>('10:20', isControlled),
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Start</span>
      <div {...parts.wrapper}>{segments(getItemProps as Segments)}</div>
      <Hidden input={parts.hiddenInput} />
    </div>
  );
}

function Day({ Hidden, isControlled }: FieldProps) {
  const { parts, getItemProps } = useDatePicker({
    locale: 'en-US',
    ...useValue<string | null>('2026-04-05', isControlled),
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Day</span>
      <div {...parts.wrapper}>
        <div {...parts.startInput}>{segments(getItemProps as Segments)}</div>
        <button {...parts.trigger}>Open</button>
      </div>
      <Hidden input={parts.hiddenInput} />
    </div>
  );
}

const FRUIT = [
  { key: 'a', textValue: 'Apple' },
  { key: 'b', textValue: 'Banana' },
];
function Fruit({ Hidden, isControlled }: FieldProps) {
  const { parts, getItemProps } = useCombobox({
    items: FRUIT,
    ...useValue<readonly string[]>(['a'], isControlled),
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Fruit</label>
      <input {...parts.input} data-target="" />
      <div {...parts.popover}>
        <div {...parts.list}>
          {FRUIT.map(({ key, textValue }) => (
            <div key={key} {...getItemProps('option', key)}>
              {textValue}
            </div>
          ))}
        </div>
      </div>
      <Hidden input={parts.hiddenInput} />
    </div>
  );
}

/** Each field, the keys that change it, and what is sent before and after. */
const FIELDS = {
  NumberField: [Amount, ['ArrowUp'], '1', '2'],
  DateField: [Due, ['ArrowUp'], '2026-04-05', '2026-04-06'],
  TimeField: [Start, ['ArrowUp'], '10:20', '10:21'],
  DatePicker: [Day, ['ArrowUp'], '2026-04-05', '2026-04-06'],
  Combobox: [Fruit, ['ArrowDown', 'ArrowDown', 'Enter'], 'a', 'b'],
} as const;

const Plain: Hidden = ({ input }) => <input {...input} name="value" />;

const sent = () => new FormData(document.querySelector('form')!).get('value');

/** Changes the field as a person does. */
async function change(keys: readonly string[]) {
  document.querySelector<HTMLElement>('[data-target]')!.focus();
  for (const key of keys) await keyboard.press(key);
}

let renderApp: () => void = () => undefined;
/** A form that renders for a reason of its own. */
function App({ children }: { readonly children: () => ReactElement }) {
  const [renders, setRenders] = useState(0);
  renderApp = () => flushSync(() => setRenders((last) => last + 1));
  return <form data-renders={renders}>{children()}</form>;
}

function show(app: ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(app));
}

describe.each(Object.entries(FIELDS))(
  '%s sends its value',
  (_name, [Field, keys, first, next]) => {
    it.each([
      ['uncontrolled', false],
      ['controlled', true],
    ])('after its component renders again, %s', async (_case, isControlled) => {
      show(
        <StrictMode>
          <App>
            {() => <Field Hidden={Plain} isControlled={isControlled} />}
          </App>
        </StrictMode>,
      );
      expect(sent()).toBe(first);
      await change(keys);
      expect(sent()).toBe(next);
      renderApp();
      expect(sent()).toBe(next);
      renderApp();
      await nextTask();
      expect(sent()).toBe(next);
    });

    it('after only the component with the hidden input renders', async () => {
      show(<App>{() => <Field Hidden={HiddenInput} />}</App>);
      await change(keys);
      renderInput();
      expect(sent()).toBe(next);
      renderApp();
      renderInput();
      expect(sent()).toBe(next);
    });

    it('from the server’s HTML, and once that is hydrated', async () => {
      const page = countStarts(
        <App>{() => <Field Hidden={HiddenInput} />}</App>,
      );
      const container = document.createElement('div');
      container.innerHTML = renderToString(page);
      document.body.append(container);
      expect(sent()).toBe(first);
      root = hydrateRoot(container, page);
      await hydrated(page);
      expect(sent()).toBe(first);
      await change(keys);
      renderInput();
      expect(sent()).toBe(next);
    });
  },
);

/** Takes long enough to render that React yields after it. */
function Slow() {
  const end = performance.now() + 8;
  while (performance.now() < end);
  return null;
}

it('keeps a value that changes between a slow render and its commit', async () => {
  let update: () => void = () => undefined;
  let rendered = 0;
  let committed = 0;
  const Amount = ({ step }: { readonly step: number }) => {
    const { parts } = useNumberField({ defaultValue: 1 });
    rendered = step;
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Amount" />
        <button {...parts.increment}>+</button>
        <input {...parts.hiddenInput} name="value" />
      </div>
    );
  };
  const Page = () => {
    const [step, setStep] = useState(0);
    update = () => startTransition(() => setStep((last) => last + 1));
    useEffect(() => {
      committed = step;
    });
    return (
      <form>
        <Amount step={step} />
        {step > 0 && Array.from({ length: 20 }, (_, at) => <Slow key={at} />)}
      </form>
    );
  };
  show(<Page />);
  update();
  await expect.poll(() => rendered, { interval: 1 }).toBe(1);
  expect(committed).toBe(0);
  document.querySelector('button')!.click();
  expect(sent()).toBe('2');
  await expect.poll(() => committed).toBe(1);
  expect(sent()).toBe('2');
});
