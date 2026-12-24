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

import { useAutocomplete } from './autocomplete';
import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useCombobox } from './combobox';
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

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
  onValueChange?(value: string): void;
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

  it('counts in its group', async () => {
    const onValueChange = vi.fn();
    function Color({ value }: { value: string }) {
      const { parts } = useCheckbox({ value });
      return (
        <label {...parts.root}>
          <input {...parts.input} />
          <span {...parts.label}>{value}</span>
        </label>
      );
    }
    function Colors() {
      const group = useCheckboxGroup({ onValueChange });
      return (
        <OwnerProvider owner={group}>
          <div {...group.parts.root}>
            <span {...group.parts.label}>Colors</span>
            <Color value="red" />
            <Color value="blue" />
          </div>
        </OwnerProvider>
      );
    }
    const input = await hydrate(<Colors />, (field) => field.click());
    expect(input.checked).toBe(true);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([['red']]);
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
