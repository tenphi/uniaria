/**
 * ColorField in React where its conformance scenarios can't go: alone in a
 * Form, a cancelled change, and an owner that answers late.
 */

import { keyboard } from '@uniaria/testing/browser';
import { act, StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useColorField } from './color-field';
import { useForm } from './form';
import { OwnerProvider } from './owner';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
const render = (node: ReactNode) =>
  act(async () => root.render(<StrictMode>{node}</StrictMode>));

type Props = NonNullable<Parameters<typeof useColorField>[0]>;

function Field(props: Props) {
  const field = useColorField(props);
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Accent color</label>
      <input {...field.parts.input} />
      <input {...field.parts.hiddenInput} />
      <p {...field.parts.error}>
        <span {...field.parts.errorText} />
      </p>
    </div>
  );
}

const input = () => container.querySelector<HTMLInputElement>('input')!;
const type = (text: string) => {
  input().focus();
  input().select();
  document.execCommand('insertText', false, text);
};

it('a Form holds its color, asks for one, and sends what is typed', async () => {
  const sent: unknown[] = [];
  function Page() {
    const form = useForm({
      handleSubmit: (values: unknown) => void sent.push(values),
    });
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Field name="accent" isRequired />
          <button type="submit">Save</button>
        </form>
      </OwnerProvider>
    );
  }
  await render(<Page />);
  const error = () => container.querySelector('p')!;
  await act(async () => container.querySelector('button')!.click());
  await expect.poll(() => error().hidden).toBe(false);
  await expect.poll(() => document.activeElement).toBe(input());
  expect(sent).toEqual([]);
  type('f00');
  await keyboard.press('Enter');
  await expect.poll(() => sent).toEqual([{ accent: '#ff0000' }]);
  expect(error().hidden).toBe(true);
});

it('a cancelled change puts the color’s text back', async () => {
  const asked: unknown[] = [];
  await render(
    <Field
      defaultValue="#7a4dbf"
      onValueChange={(value, details) => {
        asked.push(value);
        details.cancel();
      }}
      onValueCommit={(value) => asked.push(['commit', value])}
    />,
  );
  type('f00');
  await keyboard.press('Enter');
  expect(asked).toEqual(['#ff0000']);
  expect(input().value).toBe('#7a4dbf');
});

it('an owner that answers late gets the color once, also as focus leaves', async () => {
  const commits: unknown[] = [];
  const asked: unknown[] = [];
  function Page() {
    const [value, setValue] = useState<string | null>('#7a4dbf');
    return (
      <Field
        value={value}
        onValueChange={(next) => {
          asked.push(next);
          setTimeout(() => setValue(next), 60);
        }}
        onValueCommit={(next) => commits.push(next)}
      />
    );
  }
  await render(<Page />);
  type('f00');
  await keyboard.press('Enter');
  input().blur();
  await expect.poll(() => commits).toEqual(['#ff0000']);
  expect(asked).toEqual(['#ff0000']);
  expect(input().value).toBe('#ff0000');
});
