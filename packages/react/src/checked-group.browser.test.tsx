/**
 * A CheckboxGroup whose checkboxes are all checked in their markup (#633):
 * the group takes them one by one, and tells who reads it once.
 */

import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { StrictMode, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup, useCheckboxGroupState } from './checkbox-group';
import { useForm } from './form';
import { OwnerProvider } from './owner';

const KEYS = Array.from({ length: 40 }, (_, index) => String(index));
let root: Root | undefined;
let renders = 0;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function Item({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return <input {...parts.input} aria-label={value} defaultChecked />;
}

function Page() {
  const group = useCheckboxGroup();
  const value = useCheckboxGroupState(group, (state) => state.value);
  renders++;
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root} aria-label="All">
        {KEYS.map((key) => (
          <Item key={key} value={key} />
        ))}
        <output>{value.length}</output>
      </div>
    </OwnerProvider>
  );
}

it.each([
  ['rendered', false],
  ['rendered in Strict Mode', true],
  ['hydrated', false],
] as const)(
  '%s, a reader has all of them after one more render',
  async (how, isStrict) => {
    const error = vi.spyOn(console, 'error');
    const app = isStrict ? (
      <StrictMode>
        <Page />
      </StrictMode>
    ) : (
      <Page />
    );
    const container = document.createElement('div');
    document.body.append(container);
    if (how === 'hydrated') {
      container.innerHTML = renderToString(app);
      expect(container.querySelectorAll('input[checked]')).toHaveLength(
        KEYS.length,
      );
    }
    renders = 0;
    if (how === 'hydrated') root = hydrateRoot(container, app);
    else {
      root = createRoot(container);
      root.render(app);
    }
    await expect
      .poll(() => container.querySelector('output')?.textContent)
      .toBe(String(KEYS.length));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(renders).toBeLessThanOrEqual(isStrict ? 6 : 3);
    expect(container.querySelectorAll('input:checked')).toHaveLength(
      KEYS.length,
    );
    expect(error).not.toHaveBeenCalled();
  },
);

function Plan({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return (
    <input
      {...parts.input}
      id={value}
      aria-label={value}
      defaultChecked={value === 'd'}
    />
  );
}

function Plans({ keys }: { readonly keys: readonly string[] }) {
  const group = useCheckboxGroup({ name: 'plans' });
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root} aria-label="Plans">
        {keys.map((key) => (
          <Plan key={key} value={key} />
        ))}
      </div>
    </OwnerProvider>
  );
}

function FormOf({ children }: { readonly children: ReactNode }) {
  const form = useForm();
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>{children}</form>
    </OwnerProvider>
  );
}

it.each([false, true])(
  'one that joins checked counts as another is ticked in the same task (in a form: %s)',
  async (isInForm) => {
    let add!: () => void;
    function App() {
      const [keys, setKeys] = useState(['c']);
      add = () => setKeys(['c', 'd']);
      const plans = <Plans keys={keys} />;
      return isInForm ? <FormOf>{plans}</FormOf> : <form>{plans}</form>;
    }
    const wait = () => new Promise((resolve) => setTimeout(resolve, 30));
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    flushSync(() => root!.render(<App />));
    await wait();
    flushSync(add);
    container.querySelector<HTMLInputElement>('#c')!.click();
    await wait();
    const data = new FormData(container.querySelector('form')!);
    expect(data.getAll('plans')).toEqual(['c', 'd']);
  },
);

/**
 * Nothing chosen is a value too: the markup's checks don't come back over it.
 */
describe('a form that holds an empty list', () => {
  interface StepsProps {
    readonly defaultValues?: Record<string, unknown>;
    readonly defaultValue?: readonly string[];
    readonly setAt?: 'before' | 'layout';
  }
  let form!: ReturnType<typeof useForm>;
  let go!: (step: number) => void;

  function News({
    defaultValue,
  }: {
    readonly defaultValue?: readonly string[];
  }) {
    const group = useCheckboxGroup({ name: 'plans', defaultValue });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root} aria-label="Plans">
          <Plan value="c" />
          <Plan value="d" />
        </div>
      </OwnerProvider>
    );
  }
  function Steps({ defaultValues, defaultValue, setAt }: StepsProps) {
    form = useForm({ defaultValues });
    const [step, setStep] = useState(setAt === 'before' ? 2 : 1);
    go = (next) => flushSync(() => setStep(next));
    useLayoutEffect(() => {
      if (setAt === 'layout') form.actions.setValue('plans', []);
    }, [setAt]);
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          {step === 1 ? <News defaultValue={defaultValue} /> : <p>Step 2</p>}
        </form>
      </OwnerProvider>
    );
  }
  const wait = () => new Promise((resolve) => setTimeout(resolve, 30));
  const box = (id: string) =>
    document.querySelector<HTMLInputElement>(`#${id}`)!;
  const said = () => ({
    held: form.instance.getState().values.plans,
    shown: ['c', 'd'].filter((id) => box(id).checked),
    sent: new FormData(document.querySelector('form')!).getAll('plans'),
  });
  const NOTHING = { held: [], shown: [], sent: [] };

  async function mount(props: StepsProps) {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    flushSync(() => root!.render(<Steps {...props} />));
    await wait();
  }

  it.each<[string, StepsProps]>([
    ['by the form’s defaults', { defaultValues: { plans: [] } }],
    ['by the group’s default', { defaultValue: [] }],
    ['set in a layout effect', { setAt: 'layout' }],
  ])('%s', async (_name, props) => {
    await mount(props);
    expect(said()).toEqual(NOTHING);
    box('c').click();
    await wait();
    expect(said()).toEqual({ held: ['c'], shown: ['c'], sent: ['c'] });
  });

  // The form's default wins when it has the key, `undefined` too (Form spec,
  // Defaults), as `user?.plans` gives while the user loads.
  it('has no value on purpose, by its defaults', async () => {
    await mount({ defaultValues: { plans: undefined } });
    expect(said()).toEqual({ ...NOTHING, held: undefined });
    box('c').click();
    await wait();
    expect(said()).toEqual({ held: ['c'], shown: ['c'], sent: ['c'] });
  });

  it('has no value on purpose, set after the mount', async () => {
    await mount({});
    expect(said()).toEqual({ held: ['d'], shown: ['d'], sent: ['d'] });
    form.actions.setValue('plans', undefined);
    await wait();
    expect(said()).toEqual({ ...NOTHING, held: undefined });
  });

  it('set before the checkboxes are there', async () => {
    await mount({ setAt: 'before' });
    form.actions.setValue('plans', []);
    go(1);
    await wait();
    expect(said()).toEqual(NOTHING);
  });

  it('since the person unticked it all, and went on and back', async () => {
    await mount({});
    expect(said()).toEqual({ held: ['d'], shown: ['d'], sent: ['d'] });
    box('d').click();
    await wait();
    expect(said()).toEqual(NOTHING);
    go(2);
    await wait();
    go(1);
    await wait();
    expect(said()).toEqual(NOTHING);
  });
});
