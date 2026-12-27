/**
 * A draft that the app puts into its form while a part of the page hydrates
 * later (#688): it stays, and nobody is told of a change that no person made.
 * React keeps what the server's control shows, and writes the draft to its
 * default, so the control looks changed.
 */

import { Suspense, use, useEffect } from 'react';
import type { ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useColorSwatchGroup } from './color-swatch-group';
import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useRating } from './rating';
import { useSlider } from './slider';
import { useSwitch } from './switch';
import { useTextField } from './text-field';

let root: Root | undefined;
let gate: Promise<void> | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  gate = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const SWATCHES = ['#ff0000', '#00ff00', '#0000ff'];

interface Props {
  readonly onChange: (value: unknown) => void;
}

function Toggle({
  onChange,
  use: useToggle,
}: Props & { readonly use: typeof useCheckbox | typeof useSwitch }) {
  const { parts } = useToggle({ name: 'f', onSelectedChange: onChange });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>News</span>
    </label>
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
function Boxes({ onChange }: Props) {
  const group = useCheckboxGroup({ name: 'f', onValueChange: onChange });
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
function Radio({ value }: { readonly value: string }) {
  const { parts } = useRadio({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}
function Radios({ onChange }: Props) {
  const group = useRadioGroup({ name: 'f', onValueChange: onChange });
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Radios</span>
        <Radio value="a" />
        <Radio value="b" />
      </div>
    </OwnerProvider>
  );
}
function Stars({ onChange }: Props) {
  const { parts, getItemProps } = useRating({
    name: 'f',
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Stars</span>
      {['1', '2', '3'].map((key) => (
        <span key={key} {...getItemProps('star', key)}>
          <input {...getItemProps('input', key)} />
        </span>
      ))}
    </div>
  );
}
function Swatches({ onChange }: Props) {
  const { parts, getItemProps } = useColorSwatchGroup({
    items: SWATCHES.map((key) => ({ key })),
    name: 'f',
    onValueChange: onChange,
  });
  return (
    <div {...parts.root}>
      <span {...parts.label}>Color</span>
      {SWATCHES.map((key) => (
        <span key={key} {...getItemProps('swatch', key)}>
          <input {...getItemProps('input', key)} />
        </span>
      ))}
    </div>
  );
}
function Volume({ onChange }: Props) {
  const { parts } = useSlider({ name: 'f', onValueChange: onChange });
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
function Name({ onChange }: Props) {
  const { parts } = useTextField({ name: 'f', onValueChange: onChange });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Name</label>
      <input {...parts.input} />
    </div>
  );
}
function Native({ onChange }: Props) {
  const { parts } = useField({ name: 'f', onValueChange: onChange });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Native</label>
      <input type="checkbox" {...parts.control} />
    </div>
  );
}

type Inputs = readonly HTMLInputElement[];
/**
 * The form's value, the draft, what the page shows, what a person does, and
 * the value then.
 */
type Kind = [
  string,
  (props: Props) => ReactElement,
  unknown,
  unknown,
  (inputs: Inputs) => unknown,
  (inputs: Inputs) => void,
  unknown,
];
const isOn = ([input]: Inputs) => input!.checked;
const click =
  (at: number) =>
  (inputs: Inputs): void =>
    inputs[at]!.click();
const ticks = (all: Inputs) => ['a', 'b'].filter((_, at) => all[at]!.checked);
const Check = (p: Props) => <Toggle use={useCheckbox} {...p} />;
const Switch = (p: Props) => <Toggle use={useSwitch} {...p} />;
const FIELDS: Kind[] = [
  ['a checkbox', Check, false, true, isOn, click(0), true],
  ['a ticked checkbox', Check, true, false, isOn, click(0), false],
  ['a switch', Switch, false, true, isOn, click(0), true],
  ['a group', Boxes, ['b'], ['a'], ticks, click(0), ['b', 'a']],
  ['an empty group', Boxes, [], ['a'], ticks, click(1), ['b']],
  [
    'radios',
    Radios,
    'a',
    'b',
    (all) => ['a', 'b'].find((_, at) => all[at]!.checked),
    click(1),
    'b',
  ],
  [
    'stars',
    Stars,
    1,
    3,
    (all) => all.findIndex((each) => each.checked) + 1,
    click(1),
    2,
  ],
  [
    'swatches',
    Swatches,
    '#ff0000',
    '#0000ff',
    (all) => SWATCHES.find((_, at) => all[at]!.checked),
    click(1),
    '#00ff00',
  ],
  [
    'a slider',
    Volume,
    20,
    70,
    ([input]) => Number(input!.value),
    ([input]) => (input!.value = '40'),
    40,
  ],
  [
    'a text',
    Name,
    'Bob',
    'Ann',
    ([input]) => input!.value,
    ([input]) => (input!.value = 'Ed'),
    'Ed',
  ],
  ['a native box', Native, false, true, isOn, click(0), true],
];

let form!: FormHandle;
/** The shell's effects ran, so the draft is in the form. */
let isShellReady = false;
function Gate({ children }: { readonly children: ReactElement }) {
  if (gate) use(gate);
  return children;
}
function Page({
  held,
  draft,
  children,
}: {
  readonly held: unknown;
  readonly draft: unknown;
  readonly children: ReactElement;
}) {
  form = useForm({ defaultValues: { f: held } });
  useEffect(() => {
    form.actions.setValue('f', draft);
    isShellReady = true;
  }, [draft]);
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>
        <Suspense fallback={null}>
          <Gate>{children}</Gate>
        </Suspense>
      </form>
    </OwnerProvider>
  );
}

describe.each(FIELDS)(
  '%s',
  (_name, Field, held, draft, shown, change, changed) => {
    /** Hydrates the shell, then the field; `before` uses the server's page. */
    const hydrate = async (
      next: unknown,
      before?: (inputs: Inputs) => void,
    ) => {
      const onChange = vi.fn();
      const warn = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      const app = (
        <Page held={held} draft={next}>
          <Field onChange={onChange} />
        </Page>
      );
      const box = document.createElement('main');
      box.innerHTML = renderToString(app);
      document.body.append(box);
      const inputs = [...box.querySelectorAll('input')].filter(
        (input) => input.type !== 'hidden',
      );
      let open!: () => void;
      gate = new Promise((resolve) => (open = resolve));
      before?.(inputs);
      isShellReady = false;
      root = hydrateRoot(box, app, { onRecoverableError: () => undefined });
      // React decides when it hydrates, so no time is long enough.
      await expect.poll(() => isShellReady).toBe(true);
      expect(form.instance.getState().fields.f).toBeUndefined();
      open();
      await expect.poll(() => form.instance.getState().fields.f).toBeDefined();
      // For what must not happen after it.
      await settle();
      expect(inputs.every((input) => input.isConnected)).toBe(true);
      // The app overrides nothing: its server had another value (#709).
      const warnings = warn.mock.calls
        .map(([text]) => String(text))
        .filter((text) => text.includes('[uniaria]'));
      return {
        inputs,
        calls: onChange.mock.calls.map(([value]) => value),
        warnings,
      };
    };

    it('keeps the draft, and tells nobody', async () => {
      const { inputs, calls, warnings } = await hydrate(draft);
      expect(warnings).toEqual([]);
      const { value, isTouched } = form.instance.getState().fields.f!;
      expect({ value, isTouched, calls, shown: shown(inputs) }).toEqual({
        value: draft,
        isTouched: false,
        calls: [],
        shown: draft,
      });
    });

    it("tells a person's own change once, and keeps it", async () => {
      const { inputs, calls, warnings } = await hydrate(held, change);
      expect(warnings).toEqual([]);
      const { value, isTouched } = form.instance.getState().fields.f!;
      expect({ value, isTouched, calls, shown: shown(inputs) }).toEqual({
        value: changed,
        isTouched: true,
        calls: [changed],
        shown: Array.isArray(changed)
          ? [...(changed as string[])].sort()
          : changed,
      });
    });
  },
);
