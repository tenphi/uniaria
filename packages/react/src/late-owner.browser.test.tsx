/**
 * A React owner whose store writes later (#604): what the person typed and what
 * the app holds are the same in the end, also where they left the field first.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useOneTimeCodeField } from './one-time-code-field';
import { useTextField } from './text-field';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(releaseInput);

const LATE = 150;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function useLate(first: string) {
  const [value, setValue] = useState(first);
  return {
    value,
    onValueChange: (next: string) =>
      void setTimeout(() => setValue(next), LATE),
  };
}

function Name() {
  const owner = useLate('482915');
  const field = useTextField(owner);
  return (
    <div {...field.parts.root}>
      <input {...field.parts.input} />
      <output>{owner.value}</output>
    </div>
  );
}

const completed: string[] = [];

function Code() {
  const owner = useLate('482915');
  const code = useOneTimeCodeField({
    ...owner,
    onValueComplete: (value) => completed.push(value),
  });
  return (
    <div {...code.parts.root}>
      <div {...code.parts.wrapper}>
        {['0', '1', '2', '3', '4', '5'].map((key) => (
          <span key={key} {...code.getItemProps('slot', key)} />
        ))}
        <input {...code.parts.input} />
      </div>
      <output>{owner.value}</output>
    </div>
  );
}

it.each([
  ['TextField', Name, false],
  ['TextField, left at once', Name, true],
  ['OneTimeCodeField', Code, false],
  ['OneTimeCodeField, left at once', Code, true],
])('%s keeps a character that is typed again', async (_name, Field, isLeft) => {
  completed.length = 0;
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<Field />));
  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    input.setSelectionRange(6, 6);
    await wait(30);
    await keyboard.press('Backspace');
    await keyboard.press('5');
    if (isLeft) input.blur();
    await wait(LATE * 3);
  });
  input.blur();
  expect(input.value).toBe('482915');
  expect(container.querySelector('output')!.textContent).toBe('482915');
  expect(completed).toEqual(Field === Code ? ['482915'] : []);
  await act(async () => root.unmount());
  container.remove();
});
