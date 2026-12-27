/**
 * What a person did before hydration is asked for within the task of the
 * hydration (#595): what they do right after it meets fields that show and hold
 * their values already.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import {
  StrictMode,
  Suspense,
  startTransition,
  use,
  useEffect,
  useState,
} from 'react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useColorPicker } from './color-picker';
import { useColorSwatchGroup } from './color-swatch-group';
import { useField } from './field';
import { useFileField } from './file-field';
import { useForm } from './form';
import { useNumberField } from './number-field';
import { OwnerProvider } from './owner';
import { useSlider } from './slider';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

const roots: Root[] = [];

afterEach(async () => {
  await releaseInput();
  for (const root of roots.splice(0)) root.unmount();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Ready({ onReady }: { readonly onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

/** Resolves as the page is hydrated, in the same task. */
async function hydrate(
  app: ReactElement,
  before: (page: HTMLElement) => void,
): Promise<HTMLElement> {
  const container = document.createElement('main');
  let onReady!: () => void;
  const ready = new Promise<void>((resolve) => (onReady = resolve));
  const page = (
    <>
      {app}
      <Ready onReady={onReady} />
    </>
  );
  container.innerHTML = renderToString(page);
  document.body.append(container);
  before(container);
  roots.push(hydrateRoot(container, page));
  await ready;
  return container;
}

const inputs = (page: HTMLElement) => [
  ...page.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])'),
];
const type = (input: HTMLInputElement, text: string) => {
  input.focus();
  input.setRangeText(text, 0, input.value.length, 'end');
};

interface TextProps {
  readonly name?: string;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly hasClear?: boolean;
  onValueChange?(value: string): void;
}
function Text({ hasClear, ...props }: TextProps) {
  const { parts } = useTextField(props);
  return (
    <div {...parts.root}>
      <label {...parts.label}>{props.name}</label>
      <input {...parts.input} />
      {hasClear && <button {...parts.clear}>x</button>}
    </div>
  );
}
function Check(props: { name?: string; value?: string }) {
  const { parts } = useCheckbox(props);
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{props.value ?? props.name}</span>
    </label>
  );
}
function Boxes(props: {
  readonly name?: string;
  readonly value?: readonly string[];
  readonly defaultValue?: readonly string[];
  onValueChange?(value: readonly string[]): void;
}) {
  const group = useCheckboxGroup(props);
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Boxes</span>
        <Check value="red" />
        <Check value="blue" />
      </div>
    </OwnerProvider>
  );
}
function Volume(props: {
  readonly name?: string;
  readonly value?: number;
  onValueChange?(value: number | readonly number[]): void;
}) {
  const { parts } = useSlider(props as Parameters<typeof useSlider>[0]);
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
function Amount(props: {
  readonly name?: string;
  readonly value?: number | null;
  onValueChange?(value: number | null): void;
}) {
  const { parts } = useNumberField({ locale: 'en-US', ...props });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Amount</label>
      <input {...parts.input} />
      <input {...parts.hiddenInput} />
    </div>
  );
}
function Native({ name, children }: { name: string; children?: ReactNode }) {
  const { parts } = useField({ name });
  return (
    <div {...parts.root}>
      <label {...parts.label}>{name}</label>
      {children ? (
        <select {...parts.control}>{children}</select>
      ) : (
        <input {...parts.control} />
      )}
    </div>
  );
}

/** Text fields of one state object, all of them written from its last render. */
function Fields({
  names,
  held = {},
}: {
  readonly names: readonly string[];
  readonly held?: { form?: Record<string, string> };
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  held.form = form;
  return names.map((name) => (
    <Text
      key={name}
      name={name}
      value={form[name] ?? ''}
      onValueChange={(value) => setForm({ ...form, [name]: value })}
    />
  ));
}

it.each([false, true])(
  'focus that leaves at once keeps the text of its field (Strict Mode: %s)',
  async (isStrict) => {
    const held: { form?: Record<string, string> } = {};
    const app = <Fields names={['a', 'b', 'c']} held={held} />;
    const page = await hydrate(
      isStrict ? <StrictMode>{app}</StrictMode> : app,
      (html) => {
        for (const input of inputs(html)) type(input, `my ${input.name}`);
      },
    );
    inputs(page)[2]!.blur();
    await wait(150);
    expect(held.form).toEqual({ a: 'my a', b: 'my b', c: 'my c' });
    expect(inputs(page).map((input) => input.value)).toEqual([
      'my a',
      'my b',
      'my c',
    ]);
  },
);

const SWATCHES = ['#ff0000', '#00ff00'];
function Swatches(props: {
  readonly name?: string;
  readonly value?: string | null;
  onValueChange?(value: string | null): void;
}) {
  const { parts, getItemProps } = useColorSwatchGroup({
    items: SWATCHES.map((key) => ({ key })),
    ...props,
  });
  return (
    <div {...parts.root}>
      {SWATCHES.map((key) => (
        <span key={key} {...getItemProps('swatch', key)}>
          <input {...getItemProps('input', key)} />
        </span>
      ))}
    </div>
  );
}

it.each([false, true])(
  'swatches of one state object each keep what was picked (in pickers: %s)',
  async (isInPicker) => {
    let held: Record<string, string | null> = {};
    function Picker(props: ComponentProps<typeof Swatches>) {
      const picker = useColorPicker(props);
      return (
        <OwnerProvider owner={picker}>
          <div {...picker.parts.root}>
            <Swatches />
          </div>
        </OwnerProvider>
      );
    }
    const Color = isInPicker ? Picker : Swatches;
    function App() {
      const [colors, setColors] = useState<Record<string, string | null>>({});
      held = colors;
      return ['text', 'back', 'line'].map((name) => (
        <Color
          key={name}
          name={name}
          value={colors[name] ?? null}
          onValueChange={(value) => setColors({ ...colors, [name]: value })}
        />
      ));
    }
    const page = await hydrate(<App />, (html) => {
      for (const at of [1, 2, 5]) inputs(html)[at]!.click();
    });
    await wait(60);
    expect(held).toEqual({ text: '#00ff00', back: '#ff0000', line: '#00ff00' });
    expect(inputs(page).map((input) => input.checked)).toEqual([
      ...[false, true],
      ...[true, false],
      ...[false, true],
    ]);
  },
);

describe('a press on Submit right after hydration sends', () => {
  it('31 text fields and a tick', async () => {
    const names = Array.from({ length: 31 }, (_, index) => `f${index}`);
    let sent: FormData | undefined;
    const page = await hydrate(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sent = new FormData(event.currentTarget);
        }}
      >
        <button style={{ position: 'fixed', top: 0, right: 0 }}>Send</button>
        <Fields names={names} />
        <Check name="terms" />
      </form>,
      (html) => {
        for (const input of inputs(html)) {
          if (input.type === 'checkbox') input.click();
          else type(input, input.name);
        }
      },
    );
    await pointer.click(page.querySelector('button')!);
    await expect.poll(() => sent).toBeDefined();
    expect(names.filter((name) => sent!.get(name) !== name)).toEqual([]);
    expect(sent!.has('terms')).toBe(true);
  });

  it('every kind of field of a Form', async () => {
    const sent = vi.fn();
    function App() {
      const form = useForm({ handleSubmit: (values) => void sent(values) });
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <button style={{ position: 'fixed', top: 0, right: 0 }}>
              Send
            </button>
            <Native name="plan">
              <option>free</option>
              <option>pro</option>
            </Native>
            <Native name="one" />
            <Native name="two" />
            <Native name="three" />
            <Boxes name="boxes" />
            <Volume name="volume" />
          </form>
        </OwnerProvider>
      );
    }
    const page = await hydrate(<App />, (html) => {
      html.querySelector('select')!.value = 'pro';
      for (const input of inputs(html)) {
        if (input.type === 'checkbox') input.click();
        else if (input.type === 'range') input.stepUp(30);
        else type(input, input.name);
      }
    });
    await pointer.click(page.querySelector('button')!);
    await expect.poll(() => sent.mock.calls.length).toBe(1);
    expect(sent.mock.calls[0]![0]).toEqual({
      plan: 'pro',
      one: 'one',
      two: 'two',
      three: 'three',
      boxes: ['red', 'blue'],
      volume: 30,
    });
  });
});

describe('behind a field that its owner controls', () => {
  function Behind({ children }: { readonly children: ReactNode }) {
    const [text, setText] = useState('');
    return (
      <>
        <Text name="first" value={text} onValueChange={setText} />
        {children}
      </>
    );
  }
  const before =
    (use: (input: HTMLInputElement) => void) => (html: HTMLElement) => {
      const [first, second] = inputs(html);
      type(first!, 'first');
      use(second!);
    };
  const second = (page: HTMLElement) => inputs(page)[1]!;

  it('a slider moved to its end stays there', async () => {
    const page = await hydrate(
      <Behind>
        <Volume />
      </Behind>,
      before((input) => {
        input.focus();
        input.stepUp(20);
      }),
    );
    expect(document.activeElement).toBe(second(page));
    await keyboard.press('End');
    await wait(150);
    expect(second(page).value).toBe('100');
  });

  it.each(['Clear', 'Escape', 'Reset'])(
    '%s empties a text field',
    async (how) => {
      const page = await hydrate(
        <form onSubmit={(event) => event.preventDefault()}>
          <Behind>
            <Text name="second" hasClear />
          </Behind>
          <button type="reset">Reset</button>
        </form>,
        before((input) => type(input, 'second')),
      );
      const buttons = [...page.querySelectorAll('button')];
      if (how === 'Escape') await keyboard.press('Escape');
      else await pointer.click(buttons[how === 'Clear' ? 0 : 1]!);
      await wait(150);
      expect(second(page).value).toBe('');
    },
  );

  it('a step counts from the number that was typed', async () => {
    const page = await hydrate(
      <Behind>
        <Amount />
      </Behind>,
      before((input) => type(input, '41')),
    );
    await keyboard.press('ArrowUp');
    await wait(150);
    expect(second(page).value).toBe('42');
  });

  it('Enter adds the tag that was typed', async () => {
    const onValueChange = vi.fn();
    function Tags() {
      const { parts } = useTagField({ onValueChange });
      return (
        <div {...parts.root}>
          <label {...parts.label}>Tags</label>
          <input {...parts.input} />
        </div>
      );
    }
    const page = await hydrate(
      <Behind>
        <Tags />
      </Behind>,
      before((input) => type(input, 'red')),
    );
    await keyboard.press('Enter');
    await wait(150);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([['red']]);
    expect(second(page).value).toBe('');
  });
});

it('a box that is ticked soon after joins the one that was ticked early', async () => {
  function Owned() {
    const [value, setValue] = useState<readonly string[]>([]);
    return <Boxes value={value} onValueChange={setValue} />;
  }
  const page = await hydrate(<Owned />, (html) => inputs(html)[0]!.click());
  await wait(40);
  inputs(page)[1]!.click();
  await wait(150);
  expect(inputs(page).map((input) => input.checked)).toEqual([true, true]);
});

it('a tick that hydrates its boundary stays, reported once', async () => {
  const onSelectedChange = vi.fn();
  let load!: () => void;
  const loaded = new Promise<void>((resolve) => (load = resolve));
  let isServer = true;
  function Lazy() {
    if (!isServer) use(loaded);
    const { parts } = useCheckbox({ onSelectedChange });
    return (
      <label {...parts.root}>
        <input {...parts.input} />
        <span {...parts.label}>Lazy</span>
      </label>
    );
  }
  const app = (
    <Suspense fallback={null}>
      <Lazy />
    </Suspense>
  );
  const container = document.createElement('main');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  isServer = false;
  roots.push(hydrateRoot(container, app));
  await wait(20);
  startTransition(load);
  inputs(container)[0]!.click();
  await wait(200);
  expect(inputs(container)[0]!.checked).toBe(true);
  expect(onSelectedChange.mock.calls.map(([value]) => value)).toEqual([true]);
});

it('a second root is not held up by an owner that refuses in the first', async () => {
  await hydrate(<Text name="fixed" value="fixed" />, (html) =>
    type(inputs(html)[0]!, 'x'),
  );
  const onValueChange = vi.fn();
  function Owned() {
    const [value, setValue] = useState<readonly string[]>([]);
    return (
      <Boxes
        value={value}
        onValueChange={(next) => {
          onValueChange(next);
          setValue(next);
        }}
      />
    );
  }
  const page = await hydrate(<Owned />, (html) => inputs(html)[0]!.click());
  await wait(0);
  expect(inputs(page)[0]!.checked).toBe(true);
  expect(onValueChange).toHaveBeenCalledOnce();
});

it('numbers in a Form are formatted, and nothing is announced', async () => {
  function App() {
    const form = useForm();
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Amount name="a" />
          <Amount name="b" />
        </form>
      </OwnerProvider>
    );
  }
  const page = await hydrate(<App />, (html) => {
    for (const input of inputs(html)) {
      type(input, '1234');
      input.blur();
    }
  });
  await wait(300);
  expect(inputs(page).map((input) => input.value)).toEqual(['1,234', '1,234']);
  const said = [
    ...document.querySelectorAll('[data-uni-live-announcer] [aria-live] > *'),
  ];
  expect(said.map((each) => each.outerHTML)).toEqual([]);
});

it('a field whose boundary suspends before its turn asks once it is back', async () => {
  let load!: () => void;
  const loaded = new Promise<void>((resolve) => (load = resolve));
  const onValueChange = vi.fn();
  function Lazy({ isLoading }: { readonly isLoading: boolean }) {
    if (isLoading) use(loaded);
    return null;
  }
  function App() {
    const [first, setFirst] = useState('');
    const [second, setSecond] = useState('');
    return (
      <>
        <Text value={first} onValueChange={setFirst} />
        <Suspense fallback="…">
          <Lazy isLoading={first !== ''} />
          <Text
            value={second}
            onValueChange={(value) => {
              onValueChange(value);
              setSecond(value);
            }}
          />
        </Suspense>
      </>
    );
  }
  const page = await hydrate(<App />, (html) => {
    for (const input of inputs(html)) type(input, 'early');
  });
  await wait(50);
  // React hides what is suspended, and stops it.
  expect(inputs(page)[1]!.checkVisibility()).toBe(false);
  expect(onValueChange).not.toHaveBeenCalled();
  load();
  // React keeps a fallback for 300 ms.
  await vi.waitFor(() => {
    expect(inputs(page)[1]!.checkVisibility()).toBe(true);
  }, 5000);
  await wait(50);
  expect(inputs(page).map((input) => input.value)).toEqual(['early', 'early']);
  expect(onValueChange.mock.calls).toEqual([['early']]);
});

it('a callback that hydrates another island lets each field keep its turn', async () => {
  const names = ['a', 'b', 'c'];
  const first: { form?: Record<string, string> } = {};
  const second: { form?: Record<string, string> } = {};
  const all = (html: HTMLElement) => {
    for (const input of inputs(html)) type(input, 'early');
  };
  const island = document.createElement('main');
  const other = <Fields names={names} held={second} />;
  island.innerHTML = renderToString(other);
  document.body.append(island);
  all(island);
  let isHydrated = false;
  function App() {
    const [form, setForm] = useState<Record<string, string>>({});
    first.form = form;
    return names.map((name) => (
      <Text
        key={name}
        name={name}
        value={form[name] ?? ''}
        onValueChange={(value) => {
          setForm({ ...form, [name]: value });
          if (isHydrated) return;
          isHydrated = true;
          roots.push(hydrateRoot(island, other));
          // Hydrates it before the callback returns.
          flushSync(() => undefined);
        }}
      />
    ));
  }
  await hydrate(<App />, all);
  await wait(100);
  const early = { a: 'early', b: 'early', c: 'early' };
  expect([first.form, second.form]).toEqual([early, early]);
});

it('files and text of one state object are all kept', async () => {
  const pick = (input: HTMLInputElement, name: string) => {
    const data = new DataTransfer();
    data.items.add(new File([name], name));
    input.files = data.files;
  };
  const calls: string[] = [];
  let held!: Record<string, readonly File[] | string>;
  function Files(props: {
    readonly value: readonly File[];
    onValueChange(value: readonly File[]): void;
  }) {
    const { parts } = useFileField(props);
    return (
      <div {...parts.root}>
        <span {...parts.label}>Files</span>
        <label {...parts.trigger}>
          Choose
          <input {...parts.input} />
        </label>
        <span {...parts.value} />
      </div>
    );
  }
  function App() {
    const [form, setForm] = useState<typeof held>({ a: [], text: '', b: [] });
    held = form;
    const set = (name: string) => (value: readonly File[] | string) => {
      calls.push(name);
      setForm({ ...form, [name]: value });
    };
    return (
      <>
        <Files value={form.a as readonly File[]} onValueChange={set('a')} />
        <Text value={form.text as string} onValueChange={set('text')} />
        <Files value={form.b as readonly File[]} onValueChange={set('b')} />
      </>
    );
  }
  const page = await hydrate(<App />, (html) => {
    const [a, text, b] = inputs(html);
    pick(a!, 'a.txt');
    type(text!, 'hello');
    pick(b!, 'b.txt');
  });
  await wait(50);
  expect(calls).toEqual(['a', 'text', 'b']);
  const names = (files: unknown) =>
    [...(files as Iterable<File>)].map(({ name }) => name);
  expect([names(held.a), held.text, names(held.b)]).toEqual([
    ['a.txt'],
    'hello',
    ['b.txt'],
  ]);
  const [a, , b] = inputs(page);
  expect([names(a!.files), names(b!.files)]).toEqual([['a.txt'], ['b.txt']]);
});
