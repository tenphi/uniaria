/**
 * What a form does as its fields start doesn't grow with the square of their
 * number (#700): counted by how often a field's value is compared with its
 * default, since a time would depend on the machine.
 */

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

import type { FormHandle } from './form';
import { useForm } from './form';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

let compared = 0;
const isEqual = (a: unknown, b: unknown) => {
  compared += 1;
  return Object.is(a, b);
};

function Name({ name }: { readonly name: string }) {
  const { parts } = useTextField({ name, isEqual });
  return (
    <div {...parts.root}>
      <label {...parts.label}>{name}</label>
      <input {...parts.input} />
    </div>
  );
}

let form!: FormHandle;
let setCount!: (count: number) => void;
function Page({ start }: { readonly start: number }) {
  const [count, set] = useState(start);
  setCount = set;
  form = useForm();
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>
        {Array.from({ length: count }, (_, index) => (
          <Name key={index} name={`f${index}`} />
        ))}
      </form>
    </OwnerProvider>
  );
}

/** How often each of `count` fields is compared as they start. */
async function comparedEach(count: number) {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  compared = 0;
  flushSync(() => root!.render(<Page start={count} />));
  await settle();
  const each = compared / count;
  root.unmount();
  return each;
}

it('a field costs the same among 20 and among 160', async () => {
  const few = await comparedEach(20);
  expect(few).toBeGreaterThan(0);
  expect(await comparedEach(160)).toBeLessThan(few * 1.5);
});

it('a key typed into one of many fields compares each of them once', async () => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<Page start={40} />));
  await settle();
  const input = document.querySelector('input')!;
  input.focus();
  document.execCommand('insertText', false, 'a');
  await settle();
  compared = 0;
  document.execCommand('insertText', false, 'b');
  await settle();
  expect(form.instance.getState().fields.f0!.value).toBe('ab');
  expect(compared).toBeLessThanOrEqual(45);
});

it('the state has a field that joins or leaves at once', async () => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<Page start={1} />));
  await settle();
  const active = () =>
    Object.entries(form.instance.getState().fields)
      .filter(([, field]) => field.isActive)
      .map(([name]) => name);
  expect(active()).toEqual(['f0']);
  flushSync(() => setCount(3));
  expect(active()).toEqual(['f0', 'f1', 'f2']);
  flushSync(() => setCount(1));
  expect(active()).toEqual(['f0']);
});

/** A required field that shows its error, one for each name. */
function Required({ name }: { readonly name: string }) {
  const { parts, instance } = useTextField({ name, isRequired: true });
  fields.set(name, () => instance.getState());
  return (
    <div {...parts.root}>
      <label {...parts.label}>{name}</label>
      <input {...parts.input} />
      <p {...parts.error}>
        <span {...parts.errorText} />
      </p>
    </div>
  );
}
const fields = new Map<string, () => { isInvalid: boolean; value: unknown }>();
const sent = vi.fn();
let setNames!: (names: readonly string[], version?: number) => void;
function Lines() {
  const [{ names, version }, set] = useState<{
    names: readonly string[];
    version: number;
  }>({ names: ['a'], version: 0 });
  setNames = (next, nextVersion = 0) =>
    flushSync(() => set({ names: next, version: nextVersion }));
  form = useForm({ handleSubmit: (values) => void sent(values) });
  return (
    <OwnerProvider owner={form}>
      <form {...form.parts.root}>
        {names.map((name) => (
          <Required key={name + version} name={name} />
        ))}
      </form>
    </OwnerProvider>
  );
}
async function lines() {
  sent.mockClear();
  fields.clear();
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<Lines />));
  await settle();
  form.actions.setValue('a', 'Ann');
}

it('a submit in the task a field joins in checks that field, which shows its error', async () => {
  await lines();
  setNames(['a', 'b']);
  // Asked at once: it's in the form already, and not checked yet.
  expect(form.instance.getState().fields.b).toMatchObject({
    isActive: true,
  });
  expect(fields.get('b')!().isInvalid).toBe(false);
  form.actions.submit();
  await settle();
  expect(sent).not.toHaveBeenCalled();
  expect(fields.get('b')!().isInvalid).toBe(true);
  const [, error] = document.querySelectorAll<HTMLElement>(
    '[data-element="Error"]',
  );
  expect(error!.hidden).toBe(false);
  // In the next frame, which a busy page may get late.
  await expect
    .poll(() => document.activeElement)
    .toBe(document.querySelectorAll('input')[1]);
});

it('a submit in the task a field leaves in is not held up by it', async () => {
  await lines();
  setNames(['a', 'b']);
  await settle();
  setNames(['a']);
  form.actions.submit();
  await settle();
  expect(sent.mock.calls.map(([values]) => values)).toEqual([{ a: 'Ann' }]);
});

it('a field that leaves and joins again in one render keeps its value and error', async () => {
  await lines();
  setNames(['a', 'b']);
  form.actions.submit();
  await settle();
  // A new key: another component of the same name.
  setNames(['a', 'b'], 1);
  expect(fields.get('a')!()).toMatchObject({ value: 'Ann' });
  expect(fields.get('b')!().isInvalid).toBe(true);
  await settle();
  expect(document.querySelector('input')!.value).toBe('Ann');
  const [, error] = document.querySelectorAll<HTMLElement>(
    '[data-element="Error"]',
  );
  expect(error!.hidden).toBe(false);
});
