/**
 * What a person typed or ticked in the server's HTML before React hydrated
 * it (#518): each field keeps it, reports it once, and settles it when focus
 * has moved on already.
 */

import { releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { useAutocomplete } from './autocomplete';
import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useCombobox } from './combobox';
import { useField } from './field';
import { useForm } from './form';
import { countStarts, hydrated } from './hydration.fixture';
import { useNumberField } from './number-field';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useSlider } from './slider';
import { useSwitch } from './switch';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

const COUNTRIES = [
  { key: 'fr', textValue: 'France' },
  { key: 'de', textValue: 'Germany' },
];

let root: Root | undefined;
let container: HTMLElement;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

// Longer than any owner here takes to answer.
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

/** The server's HTML, which `before` uses as a person does, then hydrated. */
async function hydrate(
  app: ReactElement,
  before: (input: HTMLInputElement) => void,
): Promise<HTMLInputElement> {
  const page = countStarts(app);
  container = document.createElement('div');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  const input = container.querySelector<HTMLInputElement>('input, textarea')!;
  before(input);
  root = hydrateRoot(container, page);
  await hydrated(page);
  await settle();
  return input;
}

/** Types as before a script runs: nothing hears an event. */
const type = (text: string) => (input: HTMLInputElement) => {
  input.focus();
  input.setRangeText(text, 0, input.value.length, 'end');
};
/** Types, and goes on to something else on the page. */
const typeAndLeave = (text: string) => (input: HTMLInputElement) => {
  type(text)(input);
  input.blur();
};

interface TextProps {
  readonly value?: string;
  readonly defaultValue?: string;
  readonly isReadOnly?: boolean;
  readonly name?: string;
  readonly type?: string;
  readonly isArea?: boolean;
  onValueChange?(value: string, details: { cancel(): void }): void;
}

function Name({ type: inputType, isArea, ...props }: TextProps) {
  const { parts } = useTextField(props);
  return (
    <div {...parts.root}>
      <label {...parts.label}>Name</label>
      {isArea ? (
        <textarea {...parts.input} />
      ) : (
        <input type={inputType} {...parts.input} />
      )}
    </div>
  );
}

describe('text', () => {
  it('stays, with its caret, and is reported once', async () => {
    const error = vi.spyOn(console, 'error');
    const onValueChange = vi.fn();
    const input = await hydrate(
      <StrictMode>
        <Name defaultValue="Ann" onValueChange={onValueChange} />
      </StrictMode>,
      (field) => {
        type('Anna')(field);
        field.setSelectionRange(2, 2);
      },
    );
    expect(input.value).toBe('Anna');
    expect(input.selectionStart).toBe(2);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['Anna']);
    expect(onValueChange.mock.calls[0]![1]).toMatchObject({ reason: 'input' });
    expect(error).not.toHaveBeenCalled();
  });

  it('may be taken out', async () => {
    const onValueChange = vi.fn();
    const input = await hydrate(
      <Name defaultValue="Ann" onValueChange={onValueChange} />,
      type(''),
    );
    expect(input.value).toBe('');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['']);
  });

  // With a default, React writes it over the text as it hydrates.
  it('stays in a textarea without a default', async () => {
    const onValueChange = vi.fn();
    const input = await hydrate(
      <Name isArea onValueChange={onValueChange} />,
      type('Anna\nand Ben'),
    );
    expect(input.value).toBe('Anna\nand Ben');
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it('stays while its owner takes 100 ms to store it', async () => {
    function Late() {
      const [value, setValue] = useState('');
      return (
        <Name
          value={value}
          onValueChange={(next) => setTimeout(() => setValue(next), 100)}
        />
      );
    }
    const input = await hydrate(<Late />, type('Anna'));
    expect(input.value).toBe('Anna');
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(input.value).toBe('Anna');
  });

  it('is asked of an owner that refuses it, and goes on blur', async () => {
    const onValueChange = vi.fn();
    const input = await hydrate(
      <Name value="Ann" onValueChange={onValueChange} />,
      type('Anna'),
    );
    expect(onValueChange).toHaveBeenCalledTimes(1);
    input.blur();
    await settle();
    expect(input.value).toBe('Ann');
  });

  it('is the form’s in a form', async () => {
    const submitted: unknown[] = [];
    function App() {
      const form = useForm({
        handleSubmit: (values) => {
          submitted.push(values);
        },
      });
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <Name name="name" />
          </form>
        </OwnerProvider>
      );
    }
    const input = await hydrate(<App />, type('Anna'));
    expect(input.value).toBe('Anna');
    input.form!.requestSubmit();
    await expect.poll(() => submitted).toEqual([{ name: 'Anna' }]);
  });

  it.each([
    ['a textarea', { isArea: true, defaultValue: 'a\r\nb' }, 'a\nb'],
    ['an email', { type: 'email', defaultValue: ' a@b.c ' }, 'a@b.c'],
  ])(
    'is no change where the browser only cleaned the default of %s',
    async (_name, props, shown) => {
      const onValueChange = vi.fn();
      container = document.createElement('div');
      document.body.append(container);
      root = createRoot(container);
      flushSync(() =>
        root!.render(<Name {...props} onValueChange={onValueChange} />),
      );
      await settle();
      const input =
        container.querySelector<HTMLInputElement>('input, textarea')!;
      expect(input.value).toBe(shown);
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );
});

function Amount(props: { onValueChange(value: number | null): void }) {
  const { parts } = useNumberField({ locale: 'en-US', ...props });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Amount</label>
      <input {...parts.input} />
    </div>
  );
}

it('text in a shadow root stays while a person types on, until a late owner answers', async () => {
  const answers: (() => void)[] = [];
  function Late() {
    const [value, setValue] = useState('Ann');
    return (
      <Name
        value={value}
        onValueChange={(next) => answers.push(() => setValue(next))}
      />
    );
  }
  const page = countStarts(<Late />);
  const host = document.createElement('div');
  document.body.append(host);
  container = document.createElement('div');
  container.innerHTML = renderToString(page);
  host.attachShadow({ mode: 'open' }).append(container);
  const input = container.querySelector('input')!;
  type('Bob')(input);
  root = hydrateRoot(container, page);
  await hydrated(page);
  // Later than an owner is given to answer.
  await settle();
  expect(input.value).toBe('Bob');
  await userEvent.keyboard('x');
  expect(input.value).toBe('Bobx');
  for (const answer of answers) flushSync(answer);
  expect(input.value).toBe('Bobx');
  input.blur();
  await settle();
  expect(input.value).toBe('Bobx');
});

describe('a number', () => {
  it('is committed when focus leaves, as if typed after', async () => {
    const onValueChange = vi.fn();
    const input = await hydrate(
      <Amount onValueChange={onValueChange} />,
      type('1234'),
    );
    expect(input.value).toBe('1234');
    expect(onValueChange).not.toHaveBeenCalled();
    input.blur();
    await settle();
    expect(input.value).toBe('1,234');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([1234]);
  });

  it('is committed at once when focus left before', async () => {
    const onValueChange = vi.fn();
    const input = await hydrate(
      <Amount onValueChange={onValueChange} />,
      typeAndLeave('1234'),
    );
    expect(input.value).toBe('1,234');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([1234]);
  });
});

describe('a search text', () => {
  function Search({ log }: { log: string[] }) {
    const { parts, getItemProps } = useAutocomplete({
      items: COUNTRIES,
      onInputChange: (text) => log.push(text),
    });
    return (
      <div {...parts.root}>
        <label {...parts.label}>Search</label>
        <input {...parts.input} />
        <div {...parts.list}>
          {COUNTRIES.map(({ key, textValue }) => (
            <div key={key} {...getItemProps('option', key)}>
              {textValue}
            </div>
          ))}
        </div>
      </div>
    );
  }
  it('filters the list', async () => {
    const log: string[] = [];
    const input = await hydrate(<Search log={log} />, type('fra'));
    expect(input.value).toBe('fra');
    expect(log).toEqual(['fra']);
    const shown = Array.from(
      container.querySelectorAll<HTMLElement>('[role="option"]'),
    ).filter((option) => !option.hidden);
    expect(shown.map((option) => option.textContent)).toEqual(['France']);
  });

  function Country({ log }: { log: unknown[] }) {
    const { parts, getItemProps } = useCombobox({
      items: COUNTRIES,
      onValueChange: (value) => log.push(value),
    });
    return (
      <div {...parts.root}>
        <label {...parts.label}>Country</label>
        <input {...parts.input} />
        <div {...parts.popover}>
          <div {...parts.list}>
            {COUNTRIES.map(({ key, textValue }) => (
              <div key={key} {...getItemProps('option', key)}>
                {textValue}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  it('picks the only match of a combo box once focus is gone', async () => {
    const log: unknown[] = [];
    const input = await hydrate(<Country log={log} />, type('fra'));
    expect(input.value).toBe('fra');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(log).toEqual([]);
    input.blur();
    await settle();
    expect(input.value).toBe('France');
    expect(log).toHaveLength(1);
  });

  it('picks it at once when focus left before', async () => {
    const log: unknown[] = [];
    const input = await hydrate(<Country log={log} />, typeAndLeave('fra'));
    expect(input.value).toBe('France');
    expect(log).toHaveLength(1);
  });

  function Tags({
    log,
    shouldCommitOnBlur = true,
  }: {
    log: unknown[];
    shouldCommitOnBlur?: boolean;
  }) {
    const { parts } = useTagField({
      shouldCommitOnBlur,
      onValueChange: (value) => log.push(value),
    });
    return (
      <div {...parts.root}>
        <label {...parts.label}>Tags</label>
        <input {...parts.input} />
      </div>
    );
  }

  it('is a tag once focus is gone, unless a blur adds none', async () => {
    const log: unknown[] = [];
    let input = await hydrate(<Tags log={log} />, typeAndLeave('red'));
    expect(input.value).toBe('');
    expect(log).toEqual([['red']]);
    root!.unmount();
    input = await hydrate(
      <Tags log={log} shouldCommitOnBlur={false} />,
      typeAndLeave('red'),
    );
    expect(input.value).toBe('red');
    expect(log).toHaveLength(1);
  });
});

describe('a tick', () => {
  function Terms({ hook, ...props }: ToggleProps) {
    const { parts } = hook(props);
    return (
      <label {...parts.root}>
        <input {...parts.input} />
        <span {...parts.label}>Terms</span>
      </label>
    );
  }
  interface ToggleProps {
    readonly hook: typeof useCheckbox | typeof useSwitch;
    readonly isSelected?: boolean;
    readonly defaultSelected?: boolean;
    onSelectedChange(isSelected: boolean): void;
  }

  it.each([
    ['checkbox', useCheckbox],
    ['switch', useSwitch],
  ] as const)('in a %s stays, and is reported once', async (_name, hook) => {
    const changes: boolean[] = [];
    const onSelectedChange = (isOn: boolean) => changes.push(isOn);
    let input = await hydrate(
      <Terms hook={hook} onSelectedChange={onSelectedChange} />,
      (field) => field.click(),
    );
    expect(input.checked).toBe(true);
    expect(changes).toEqual([true]);
    root!.unmount();
    input = await hydrate(
      <Terms hook={hook} defaultSelected onSelectedChange={onSelectedChange} />,
      (field) => field.click(),
    );
    expect(input.checked).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('goes back when the owner refuses it', async () => {
    const onSelectedChange = vi.fn();
    const input = await hydrate(
      <Terms
        hook={useCheckbox}
        isSelected={false}
        onSelectedChange={onSelectedChange}
      />,
      (field) => field.click(),
    );
    expect(onSelectedChange).toHaveBeenCalledTimes(1);
    expect(input.checked).toBe(false);
  });

  describe('in a group', () => {
    function Color({ value }: { value: string }) {
      const { parts } = useCheckbox({ value });
      return (
        <label {...parts.root}>
          <input {...parts.input} />
          <span {...parts.label}>{value}</span>
        </label>
      );
    }
    interface ColorsProps {
      readonly value?: readonly string[];
      readonly defaultValue?: readonly string[];
      onValueChange(value: readonly string[]): void;
    }
    function Colors(props: ColorsProps) {
      const group = useCheckboxGroup(props);
      return (
        <OwnerProvider owner={group}>
          <div {...group.parts.root}>
            <span {...group.parts.label}>Colors</span>
            <Color value="red" />
            <Color value="blue" />
            <Color value="green" />
          </div>
        </OwnerProvider>
      );
    }
    const boxes = () => [...container.querySelectorAll('input')];
    const checked = () => boxes().map((box) => box.checked);
    /** Ticks blue and green, and takes red out where it is on. */
    const change = (first: HTMLInputElement) => {
      if (first.checked) first.click();
      for (const box of boxes().slice(1)) box.click();
    };

    it('counts there', async () => {
      const onValueChange = vi.fn();
      const input = await hydrate(
        <Colors onValueChange={onValueChange} />,
        (field) => field.click(),
      );
      expect(input.checked).toBe(true);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
        ['red'],
      ]);
    });

    it('is one change with the others', async () => {
      const onValueChange = vi.fn();
      await hydrate(
        <StrictMode>
          <Colors defaultValue={['red']} onValueChange={onValueChange} />
        </StrictMode>,
        change,
      );
      expect(checked()).toEqual([false, true, true]);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
        ['blue', 'green'],
      ]);
      expect(onValueChange.mock.calls[0]![1]).toMatchObject({
        reason: 'press',
      });
    });

    it('is asked of the owner once with the others', async () => {
      const asked: unknown[] = [];
      function Owned({ isFixed = false }) {
        const [value, setValue] = useState<readonly string[]>([]);
        return (
          <Colors
            value={value}
            onValueChange={(next) => {
              asked.push(next);
              if (!isFixed) setValue(next);
            }}
          />
        );
      }
      await hydrate(<Owned />, change);
      expect(checked()).toEqual([false, true, true]);
      root!.unmount();
      await hydrate(<Owned isFixed />, change);
      expect(checked()).toEqual([false, false, false]);
      expect(asked).toEqual([
        ['blue', 'green'],
        ['blue', 'green'],
      ]);
    });
  });
});

describe('a radio picked', () => {
  function Plan({ value }: { value: string }) {
    const { parts } = useRadio({ value });
    return (
      <label {...parts.root}>
        <input {...parts.input} />
        <span {...parts.label}>{value}</span>
      </label>
    );
  }
  interface PlansProps {
    readonly name?: string;
    readonly value?: string | null;
    readonly defaultValue?: string;
    readonly isReadOnly?: boolean;
    onValueChange(value: string | null): void;
  }
  function Plans(props: PlansProps) {
    const group = useRadioGroup(props);
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <span {...group.parts.label}>Plan</span>
          <Plan value="pro" />
          <Plan value="free" />
        </div>
      </OwnerProvider>
    );
  }
  /** Picks the last radio, which the first one's default would uncheck. */
  const pickLast = (radio: HTMLInputElement) =>
    [...radio.closest('div')!.querySelectorAll('input')].at(-1)!.click();
  const checked = () =>
    Array.from(container.querySelectorAll('input'), (radio) => radio.checked);

  it('replaces the default', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <StrictMode>
        <Plans defaultValue="free" onValueChange={onValueChange} />
      </StrictMode>,
      (radio) => radio.click(),
    );
    expect(checked()).toEqual([true, false]);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['pro']);
    expect(onValueChange.mock.calls[0]![1]).toMatchObject({ reason: 'press' });
  });

  it('replaces a default that comes before it', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <StrictMode>
        <Plans defaultValue="pro" onValueChange={onValueChange} />
      </StrictMode>,
      pickLast,
    );
    expect(checked()).toEqual([false, true]);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['free']);
  });

  it('counts in its own form only', async () => {
    const onValueChange = vi.fn();
    const groups = [1, 2].map((key) => (
      <form key={key}>
        <Plans name="plan" defaultValue="pro" onValueChange={onValueChange} />
      </form>
    ));
    await hydrate(<>{groups}</>, () => {
      for (const form of container.querySelectorAll('form')) {
        pickLast(form.querySelector('input')!);
      }
    });
    expect(checked()).toEqual([false, true, false, true]);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
      'free',
      'free',
    ]);
  });

  it('is asked of an owner whose radio comes before it', async () => {
    const asked: unknown[] = [];
    function Owned({ isFixed = false }) {
      const [value, setValue] = useState<string | null>('pro');
      return (
        <Plans
          value={value}
          onValueChange={(next) => {
            asked.push(next);
            if (!isFixed) setValue(next);
          }}
        />
      );
    }
    await hydrate(<Owned />, pickLast);
    expect(checked()).toEqual([false, true]);
    root!.unmount();
    await hydrate(<Owned isFixed />, pickLast);
    expect(checked()).toEqual([true, false]);
    expect(asked).toEqual(['free', 'free']);
  });

  it('is asked of the owner, who may refuse it', async () => {
    function Owned() {
      const [value, setValue] = useState<string | null>(null);
      return <Plans value={value} onValueChange={setValue} />;
    }
    await hydrate(<Owned />, (radio) => radio.click());
    expect(checked()).toEqual([true, false]);
    root!.unmount();
    const onValueChange = vi.fn();
    await hydrate(
      <Plans value="free" onValueChange={onValueChange} />,
      (radio) => radio.click(),
    );
    expect(checked()).toEqual([false, true]);
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it('goes back in a read-only group', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <Plans defaultValue="free" isReadOnly onValueChange={onValueChange} />,
      (radio) => radio.click(),
    );
    expect(checked()).toEqual([false, true]);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('a slider moved', () => {
  interface PriceProps {
    readonly maxValue?: number;
    readonly isDisabled?: boolean;
    onValueChange(value: unknown): void;
    onValueCommit(value: unknown): void;
  }
  function Price(props: PriceProps) {
    const { parts } = useSlider({ defaultValue: [20, 80], ...props });
    return (
      <div {...parts.root}>
        <span {...parts.label}>Price</span>
        <output {...parts.output} />
        <div {...parts.track}>
          <div {...parts.thumb}>
            <input {...parts.input} />
          </div>
          <div {...parts.endThumb}>
            <input {...parts.endInput} />
          </div>
        </div>
      </div>
    );
  }

  it('keeps its value, and commits it once', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const input = await hydrate(
      <Price onValueChange={onValueChange} onValueCommit={onValueCommit} />,
      (range) => range.stepUp(5),
    );
    expect(input.value).toBe('25');
    expect(container.querySelector('output')!.textContent).toBe('25–80');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
      [25, 80],
    ]);
    expect(onValueCommit).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0.3, 1, 0.01, 0],
    [0.7, 1, 0.01, 1],
    [264, 360, 1, 100],
    [264, 360, 1, null],
  ])(
    'one at %d of %d in steps of %d keeps a move to %d',
    async (value, max, step, to) => {
      const onValueChange = vi.fn();
      function Amount() {
        const { parts } = useSlider({
          defaultValue: value,
          maxValue: max,
          step,
          onValueChange,
        });
        return (
          <div {...parts.root}>
            <span {...parts.label}>Amount</span>
            <div {...parts.track}>
              <div {...parts.thumb}>
                <input {...parts.input} />
              </div>
            </div>
          </div>
        );
      }
      const input = await hydrate(<Amount />, (range) => {
        if (to !== null) range.value = String(to);
      });
      expect(input.value).toBe(String(to ?? value));
      expect(onValueChange.mock.calls.map(([next]) => next)).toEqual(
        to === null ? [] : [to],
      );
    },
  );

  it('reports nothing when nobody moved it', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const input = await hydrate(
      <Price
        maxValue={1000}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
      () => undefined,
    );
    expect(input.value).toBe('20');
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommit).not.toHaveBeenCalled();
  });
});

describe('a native control in a Field', () => {
  interface PlanProps {
    readonly value?: unknown;
    readonly name?: string;
    readonly isDisabled?: boolean;
    readonly isMultiple?: boolean;
    readonly markup?: readonly string[];
    onValueChange?(value: unknown): void;
  }
  function Plan({ isMultiple, markup, ...props }: PlanProps) {
    const { parts } = useField(props);
    return (
      <div {...parts.root}>
        <label {...parts.label}>Plan</label>
        <select {...parts.control} multiple={isMultiple} defaultValue={markup}>
          <option>free</option>
          <option>team</option>
          <option>pro</option>
        </select>
      </div>
    );
  }
  /** The page has no input: the select, as a person used it. */
  const pick =
    (...keys: readonly string[]) =>
    () => {
      for (const option of select().options) {
        option.selected = keys.includes(option.value);
      }
    };
  const select = () => container.querySelector('select')!;
  const picked = () =>
    Array.from(select().selectedOptions, (option) => option.value);

  it('reports what a person picked, once', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <StrictMode>
        <Plan onValueChange={onValueChange} />
      </StrictMode>,
      pick('pro'),
    );
    expect(picked()).toEqual(['pro']);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['pro']);
    expect(onValueChange.mock.calls[0]![1]).toMatchObject({ reason: 'input' });
  });

  it('asks its owner', async () => {
    const asked: unknown[] = [];
    function Owned({ isFixed = false, first = 'team' as unknown }) {
      const [value, setValue] = useState(first);
      return (
        <Plan
          value={value}
          isMultiple={Array.isArray(first)}
          onValueChange={(next) => {
            asked.push(next);
            if (!isFixed) setValue(next);
          }}
        />
      );
    }
    await hydrate(<Owned />, pick('pro'));
    expect(picked()).toEqual(['pro']);
    root!.unmount();
    await hydrate(<Owned isFixed />, pick('pro'));
    expect(picked()).toEqual(['team']);
    root!.unmount();
    await hydrate(<Owned first={['free']} />, pick('free', 'pro'));
    expect(picked()).toEqual(['free', 'pro']);
    expect(asked).toEqual(['pro', 'pro', ['free', 'pro']]);
  });

  it('reports nothing that nobody picked, and nothing while disabled', async () => {
    const onValueChange = vi.fn();
    for (const app of [
      <Plan onValueChange={onValueChange} />,
      <Plan value="team" onValueChange={onValueChange} />,
      <Plan value={['team', 'pro']} isMultiple onValueChange={onValueChange} />,
      <Plan markup={['pro']} isMultiple onValueChange={onValueChange} />,
    ]) {
      await hydrate(app, () => undefined);
      root!.unmount();
    }
    await hydrate(
      <Plan value="team" isDisabled onValueChange={onValueChange} />,
      pick('pro'),
    );
    expect(picked()).toEqual(['team']);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

it('fields of one state object all keep their text', async () => {
  const reports: string[] = [];
  let held = {};
  function Address() {
    const [form, setForm] = useState({ first: '', last: '', city: '' });
    held = form;
    return (
      <>
        {(['first', 'last', 'city'] as const).map((name) => (
          <Name
            key={name}
            name={name}
            value={form[name]}
            onValueChange={(value) => {
              reports.push(value);
              setForm({ ...form, [name]: value });
            }}
          />
        ))}
      </>
    );
  }
  const inputs = () => [...container.querySelectorAll('input')];
  await hydrate(
    <StrictMode>
      <Address />
    </StrictMode>,
    () => {
      for (const input of inputs()) type(`my ${input.name}`)(input);
      // Focus is in the last one, whose caret stays.
      inputs()[2]!.setSelectionRange(1, 1);
    },
  );
  await settle();
  const texts = ['my first', 'my last', 'my city'];
  expect(inputs().map((input) => input.value)).toEqual(texts);
  expect(Object.values(held)).toEqual(texts);
  expect(reports).toEqual(texts);
  expect(inputs()[2]!.selectionStart).toBe(1);
});

describe('behind an owner that has to answer', () => {
  const inputs = () => [...container.querySelectorAll('input')];

  it('a number that was left is committed in its turn', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <>
        <Name value="fixed" />
        <Amount onValueChange={onValueChange} />
      </>,
      () => {
        for (const input of inputs()) typeAndLeave('1234')(input);
      },
    );
    expect(inputs()[1]!.value).toBe('1,234');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([1234]);
  });

  it('a field that is gone asks nothing', async () => {
    const onValueChange = vi.fn();
    function Page() {
      const [isShown, setShown] = useState(true);
      return (
        <>
          <Name value="fixed" onValueChange={() => setShown(false)} />
          {isShown && <Name value="" onValueChange={onValueChange} />}
        </>
      );
    }
    await hydrate(<Page />, () => {
      for (const input of inputs()) type('Ann')(input);
    });
    expect(inputs()).toHaveLength(1);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('a refused change goes back, though focus had left', () => {
  type Refusal = 'ignored' | 'cancelled' | 'cancelled, no owner';
  const refuse = vi.fn();
  /** The value's props: an owner that says nothing, or a cancelled change. */
  const refusing = <T,>(how: Refusal, value: T) => ({
    ...(how === 'cancelled, no owner' ? { defaultValue: value } : { value }),
    onValueChange: (next: T, details: { cancel(): void }) => {
      refuse(next);
      if (how !== 'ignored') details.cancel();
    },
  });
  function Seats({ how }: { readonly how: Refusal }) {
    const { parts } = useNumberField({
      locale: 'en-US',
      ...refusing<number | null>(how, 5),
    });
    return (
      <div {...parts.root}>
        <label {...parts.label}>Seats</label>
        <input {...parts.input} />
      </div>
    );
  }
  const wrap = (field: ReactElement, isStrict: boolean) =>
    isStrict ? <StrictMode>{field}</StrictMode> : field;

  afterEach(() => refuse.mockClear());

  for (const how of ['ignored', 'cancelled', 'cancelled, no owner'] as const) {
    it.each([false, true])(`a text, ${how} (Strict Mode: %s)`, async (is) => {
      const input = await hydrate(
        wrap(<Name {...refusing(how, 'Ann')} />, is),
        typeAndLeave('Ben'),
      );
      expect(input.value).toBe('Ann');
      expect(refuse.mock.calls).toEqual([['Ben']]);
    });

    it.each([false, true])(`a number, ${how} (Strict Mode: %s)`, async (is) => {
      const input = await hydrate(
        wrap(<Seats how={how} />, is),
        typeAndLeave('7'),
      );
      expect(input.value).toBe('5');
      expect(refuse.mock.calls).toEqual([[7]]);
    });
  }

  it('one that still has focus stays until focus leaves', async () => {
    const input = await hydrate(
      <Name {...refusing('ignored', 'Ann')} />,
      type('Ben'),
    );
    expect(input.value).toBe('Ben');
    input.blur();
    await settle();
    expect(input.value).toBe('Ann');
  });
});
