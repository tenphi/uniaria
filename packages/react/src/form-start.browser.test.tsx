/**
 * What a form does as its fields start doesn't grow with the square of their
 * number (#700): counted by how often a field's value is compared with its
 * default, since a time would depend on the machine.
 */

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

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
  root.render(<Page start={count} />);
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
