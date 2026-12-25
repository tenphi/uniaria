/**
 * Fields in a form while another window or tab is in front (#588). The
 * browser tells the focused element that focus is gone, and keeps it
 * focused. A script that moves focus meanwhile fires no event at all: only
 * the window's `focus`, as the person comes back, tells the field.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { useDateField } from './date-field';
import { useForm } from './form';
import { useNumberField } from './number-field';
import { OwnerProvider } from './owner';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

function Count() {
  const { parts } = useNumberField({ name: 'count', isRequired: true });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Count</label>
      <input {...parts.input} id="count" />
    </div>
  );
}

function Due() {
  const { parts, getItemProps } = useDateField({
    name: 'due',
    locale: 'en-US',
  });
  return (
    <div {...parts.root} id="due">
      <span {...parts.label}>Due</span>
      <div {...parts.wrapper}>
        {['0', '1', '2'].map((key) => (
          <span key={key}>
            <input {...getItemProps('segment', key)} />
            <span {...getItemProps('separator', key)} />
          </span>
        ))}
      </div>
      <input {...parts.hiddenInput} />
    </div>
  );
}

function Email() {
  const { parts } = useTextField({ name: 'email', isRequired: true });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Email</label>
      <input {...parts.input} id="email" />
    </div>
  );
}

function People() {
  const { parts } = useTagField({ name: 'people', allowsCustomValue: true });
  return (
    <div {...parts.root}>
      <label {...parts.label}>People</label>
      <input {...parts.input} id="people" />
    </div>
  );
}

function City() {
  const { parts, getItemProps } = useCombobox({
    name: 'city',
    items: [{ key: 'rome', textValue: 'Rome' }],
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>City</label>
      <input {...parts.input} id="city" />
      <div {...parts.popover} id="cities">
        <div {...parts.list}>
          <div {...getItemProps('option', 'rome')}>Rome</div>
        </div>
      </div>
    </div>
  );
}

const DEFAULTS: Record<string, unknown> = {
  count: 5,
  due: '2026-04-05',
  email: '',
  people: [],
};

function mount(defaultValues = DEFAULTS) {
  let subscribe!: (listener: () => void) => void;
  let state!: () => {
    values: Record<string, unknown>;
    fields: Record<string, { isTouched: boolean; status: string } | undefined>;
  };
  function App() {
    const form = useForm({ defaultValues });
    state = () => form.instance.getState() as ReturnType<typeof state>;
    subscribe = (listener) => void form.instance.subscribe(listener);
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Count />
          <Due />
          <Email />
          <People />
          <City />
          <button type="button" id="other">
            Other
          </button>
        </form>
      </OwnerProvider>
    );
  }
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  root.render(<App />);
  return {
    subscribe: (listener: () => void) => subscribe(listener),
    value: (name: string) => state().values[name],
    field: (name: string) => state().fields[name],
  };
}

const find = <T extends HTMLElement = HTMLInputElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const settled = () => new Promise((resolve) => setTimeout(resolve, 60));
const EVENTS = ['focusout', 'blur', 'focusin', 'focus'] as const;

/**
 * Goes to another window, runs `meanwhile` with no focus event reaching the
 * page, and comes back as the browser does: the window's `focus` first, then
 * the focused element's.
 */
async function goAway(meanwhile?: () => void) {
  const left = document.activeElement!;
  left.dispatchEvent(new FocusEvent('blur'));
  left.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  window.dispatchEvent(new FocusEvent('blur'));
  await settled();
  const silence = (event: Event) => event.stopImmediatePropagation();
  for (const type of EVENTS) window.addEventListener(type, silence, true);
  meanwhile?.();
  for (const type of EVENTS) window.removeEventListener(type, silence, true);
  await settled();
}

function comeBack() {
  window.dispatchEvent(new FocusEvent('focus'));
  const now = document.activeElement!;
  if (now === document.body) return;
  now.dispatchEvent(new FocusEvent('focus'));
  now.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
}

const month = () => find('#due input[type="text"]');
const type = async (text: string) => {
  for (const key of text) await keyboard.press(key);
};

/** Each field: how it is entered, typed in, and what it holds once left. */
const FIELDS = [
  ['a number', 'count', () => find('#count'), '12', 5, 12],
  ['a date', 'due', month, '1', '2026-04-05', '2026-01-05'],
  ['a tag', 'people', () => find('#people'), 'ada', [], ['ada']],
  ['an option', 'city', () => find('#city'), 'rome', undefined, 'rome'],
] as const;

it.each(FIELDS)(
  'commits %s once the person is back, when a script moved focus meanwhile',
  async (_, name, control, text, before, after) => {
    for (const move of [
      () => find('#other').focus(),
      () => (document.activeElement as HTMLElement).blur(),
    ]) {
      const form = mount();
      await expect.poll(() => find('#other')).not.toBeNull();
      await settled();
      control().focus();
      if (name === 'count') control().select();
      await type(text);
      await goAway(move);
      expect(form.value(name) ?? undefined).toEqual(before);
      expect(form.field(name)?.isTouched).toBe(false);
      comeBack();
      expect(form.value(name)).toEqual(after);
      expect(form.field(name)?.isTouched).toBe(true);
      root!.unmount();
      document.body.replaceChildren();
    }
  },
);

it('checks a number the form had none of with what was typed, not before', async () => {
  const form = mount({ ...DEFAULTS, count: null });
  await expect.poll(() => find('#other')).not.toBeNull();
  await settled();
  const seen = new Set<string | undefined>();
  form.subscribe(() => seen.add(form.field('count')?.status));
  find('#count').focus();
  await type('12');
  await goAway(() => find('#other').focus());
  comeBack();
  await expect.poll(() => form.field('count')?.status).toBe('valid');
  expect(seen).not.toContain('invalid');
});

it.each(FIELDS)(
  'goes on with %s when the person comes back to it',
  async (_, name, control, text, before) => {
    const form = mount();
    await expect.poll(() => find('#other')).not.toBeNull();
    await settled();
    control().focus();
    if (name === 'count') control().select();
    await type(text);
    await goAway();
    comeBack();
    await settled();
    expect(form.value(name) ?? undefined).toEqual(before);
    expect(form.field(name)?.isTouched).toBe(false);
  },
);

it('checks a required field once the person is back, when a script moved focus meanwhile', async () => {
  const form = mount();
  await expect.poll(() => find('#other')).not.toBeNull();
  await settled();
  find('#email').focus();
  await goAway(() => find('#other').focus());
  expect(form.field('email')?.isTouched).toBe(false);
  comeBack();
  await expect.poll(() => form.field('email')?.status).toBe('invalid');
  // One leave is one leave: the next return checks nothing.
  await pointer.click(find('#count'));
  await goAway();
  comeBack();
  expect(form.field('count')?.isTouched).toBe(false);
});

it('closes the list once the person is back, when a script moved focus meanwhile', async () => {
  mount();
  await expect.poll(() => find('#other')).not.toBeNull();
  await settled();
  const list = find('#cities');
  find('#city').focus();
  await type('ro');
  await expect.poll(() => list.matches(':popover-open')).toBe(true);
  await goAway(() => find('#other').focus());
  expect(list.matches(':popover-open')).toBe(true);
  comeBack();
  await expect.poll(() => list.matches(':popover-open')).toBe(false);
});

it('shows no segment as focused while the window is away, and goes on typing in it', async () => {
  const form = mount();
  await expect.poll(() => find('#other')).not.toBeNull();
  await settled();
  month().focus();
  await type('1');
  expect(month().hasAttribute('data-focused')).toBe(true);
  await goAway();
  expect(month().hasAttribute('data-focused')).toBe(false);
  comeBack();
  await expect.poll(() => month().hasAttribute('data-focused')).toBe(true);
  await type('2');
  await expect.poll(() => form.value('due')).toBe('2026-12-05');
});
