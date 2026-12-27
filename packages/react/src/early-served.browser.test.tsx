/**
 * What the server ticked, noted before React hydrates (#688): under an `id` of
 * the app's own, against an empty value that the client saved, and in a native
 * control.
 */

import { useState } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useColorSwatchGroup } from './color-swatch-group';
import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';
import { countStarts, hydrated } from './hydration.fixture';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useRating } from './rating';
import { useTextField } from './text-field';

let root: Root | undefined;
let isServer = false;
let form!: FormHandle;
const onChange = vi.fn<(value: unknown) => void>();
const told = () => onChange.mock.calls.map(([value]) => value);

beforeEach(() => onChange.mockClear());
afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

/** Another value on the client, as one from localStorage. */
const useSaved = <T,>(server: T, saved: T): T =>
  useState(() => (isServer ? server : saved))[0];

async function hydrate(content: ReactElement): Promise<HTMLInputElement[]> {
  const app = countStarts(content);
  const page = document.createElement('main');
  isServer = true;
  page.innerHTML = renderToString(app);
  isServer = false;
  document.body.append(page);
  root = hydrateRoot(page, app, { onRecoverableError: () => undefined });
  await hydrated(app);
  await settle();
  return [...page.querySelectorAll('input')];
}
const checked = (inputs: readonly HTMLInputElement[]) =>
  inputs.map((input) => input.checked);

function Box({ value, id }: { readonly value: string; readonly id?: string }) {
  const { parts } = useCheckbox({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} {...(id ? { id } : {})} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}
function Boxes({ saved }: { readonly saved: readonly string[] }) {
  const group = useCheckboxGroup({
    name: 'f',
    defaultValue: useSaved<readonly string[]>(['a'], saved),
    onValueChange: onChange,
  });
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
function Radio({
  value,
  id,
}: {
  readonly value: string;
  readonly id?: string;
}) {
  const { parts } = useRadio({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} {...(id ? { id } : {})} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}
function Radios({
  saved,
  hasIds,
}: {
  readonly saved: string | null;
  readonly hasIds?: boolean;
}) {
  const group = useRadioGroup({
    name: 'f',
    defaultValue: useSaved<string | null>('a', saved),
    onValueChange: onChange,
  });
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Radios</span>
        <Radio value="a" {...(hasIds ? { id: 'mine-a' } : {})} />
        <Radio value="b" {...(hasIds ? { id: 'mine-b' } : {})} />
      </div>
    </OwnerProvider>
  );
}

interface SwatchesProps {
  readonly saved: string | null;
  readonly hasIds?: boolean;
}
const SWATCHES = ['#ff0000', '#00ff00'];
function Swatches({ saved, hasIds }: SwatchesProps) {
  const { parts, getItemProps } = useColorSwatchGroup({
    items: SWATCHES.map((key) => ({ key })),
    name: 'f',
    defaultValue: useSaved<string | null>('#ff0000', saved),
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Color</span>
      {SWATCHES.map((key) => (
        <span key={key} {...getItemProps('swatch', key)}>
          <input
            {...getItemProps('input', key)}
            {...(hasIds ? { id: `mine-${key}` } : {})}
          />
        </span>
      ))}
    </div>
  );
}

it("a box with the app's own id keeps the saved value", async () => {
  function App() {
    const { parts } = useCheckbox({
      name: 'f',
      defaultSelected: useSaved(false, true),
      onSelectedChange: onChange,
    });
    return (
      <label {...parts.root}>
        <input {...parts.input} id="mine" />
        <span {...parts.label}>News</span>
      </label>
    );
  }
  expect(checked(await hydrate(<App />))).toEqual([true]);
  expect(told()).toEqual([]);
});

it("radios with the app's own ids keep the saved value", async () => {
  expect(checked(await hydrate(<Radios saved="b" hasIds />))).toEqual([
    false,
    true,
  ]);
  expect(told()).toEqual([]);
});

it("swatches with the app's own ids keep the saved color", async () => {
  const inputs = await hydrate(<Swatches saved="#00ff00" hasIds />);
  expect(checked(inputs)).toEqual([false, true]);
  expect(told()).toEqual([]);
});

it.each([
  ['swatches', <Swatches key="" saved={null} />],
  ['checkboxes', <Boxes key="" saved={[]} />],
  ['radios', <Radios key="" saved={null} />],
])('a saved value of no %s stays, also after a reset', async (_name, field) => {
  const inputs = await hydrate(<form>{field}</form>);
  expect(checked(inputs)).toEqual([false, false]);
  expect(told()).toEqual([]);
  inputs[1]!.click();
  expect(checked(inputs)).toEqual([false, true]);
  document.querySelector('form')!.reset();
  await settle();
  expect(checked(inputs)).toEqual([false, false]);
});

it('a native box with a saved default of its own tells nobody', async () => {
  function App() {
    const { parts } = useField({ name: 'f', onValueChange: onChange });
    return (
      <div {...parts.root}>
        <label {...parts.label}>News</label>
        <input
          type="checkbox"
          {...parts.control}
          defaultChecked={useSaved(false, true)}
        />
      </div>
    );
  }
  await hydrate(<App />);
  expect(told()).toEqual([]);
});

it('swatches take a default that the app changes later', async () => {
  let set!: (color: string) => void;
  function App() {
    const [color, setColor] = useState('#ff0000');
    set = (next) => flushSync(() => setColor(next));
    return (
      <form>
        <Changing color={color} />
      </form>
    );
  }
  function Changing({ color }: { readonly color: string }) {
    const { parts, getItemProps } = useColorSwatchGroup({
      items: SWATCHES.map((key) => ({ key })),
      name: 'f',
      defaultValue: color,
      onValueChange: onChange,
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
  const inputs = await hydrate(<App />);
  inputs[1]!.click();
  set('#00ff00');
  inputs[0]!.click();
  document.querySelector('form')!.reset();
  await settle();
  expect(checked(inputs)).toEqual([false, true]);
  expect(told()).toEqual(['#00ff00', '#ff0000', '#00ff00']);
});

it('a native box takes a default that the app changes later', async () => {
  let set!: (isOn: boolean) => void;
  function App() {
    const [isOn, setOn] = useState(false);
    set = (next) => flushSync(() => setOn(next));
    form = useForm({});
    const { parts } = useField({ name: 'f', form });
    return (
      <form {...form.parts.root}>
        <div {...parts.root}>
          <label {...parts.label}>News</label>
          <input type="checkbox" {...parts.control} defaultChecked={isOn} />
        </div>
      </form>
    );
  }
  const [box] = await hydrate(<App />);
  set(true);
  await settle();
  form.actions.reset();
  await settle();
  expect(box!.checked).toBe(true);
  expect(form.instance.getState()).toMatchObject({
    isDirty: false,
    values: { f: true },
  });
});

it('only a page that hydrates is searched, once for all', async () => {
  function Stars() {
    const { parts } = useRating({ isReadOnly: true, value: 3 });
    return <div {...parts.root} />;
  }
  const app = (
    <>
      {Array.from({ length: 50 }, (_, at) => (
        <div key={at}>
          <Stars />
          <Box value="a" />
        </div>
      ))}
    </>
  );
  const page = document.body.appendChild(document.createElement('main'));
  const served = countStarts(app);
  page.innerHTML = renderToString(served);
  await settle();
  const search = vi.spyOn(Document.prototype, 'querySelectorAll');
  const looks = () =>
    search.mock.calls.filter(([selector]) => selector.includes('checkbox'))
      .length;
  const client = createRoot(
    document.body.appendChild(document.createElement('main')),
  );
  flushSync(() => client.render(app));
  await settle();
  expect(looks()).toBe(0);
  client.unmount();
  root = hydrateRoot(page, served);
  await hydrated(served);
  await settle();
  expect(looks()).toBe(1);
});

it('a field that gives up its name stays out of what others get', async () => {
  let setName!: (name: string | undefined) => void;
  let one!: ReturnType<typeof useTextField>;
  function Field({ name, isOne }: { name: string | undefined; isOne?: true }) {
    const field = useTextField(name === undefined ? {} : { name });
    if (isOne) one = field;
    return (
      <div {...field.parts.root}>
        <label {...field.parts.label}>Name</label>
        <input {...field.parts.input} />
      </div>
    );
  }
  function App() {
    const [name, set] = useState<string | undefined>('one');
    setName = (next) => flushSync(() => set(next));
    form = useForm({});
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Field name={name} isOne />
          <Field name="two" />
        </form>
      </OwnerProvider>
    );
  }
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<App />));
  await settle();
  setName(undefined);
  form.actions.setValue('two', 'warm');
  await settle();
  const before = one.instance.getSnapshot();
  for (let at = 0; at < 5; at++) form.actions.setValue('two', `v${at}`);
  await settle();
  expect(one.instance.getSnapshot()).toBe(before);
});
