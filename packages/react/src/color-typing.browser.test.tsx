/**
 * A color typed in a ColorField whose app holds the value: what a form gets as
 * Enter submits it, and what stays on screen as the app answers late.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useColorField } from './color-field';
import { useColorPicker } from './color-picker';
import { OwnerProvider } from './owner';

type Value = string | null;

let root: Root;
let container: HTMLElement;
/** What the app still has to say, the oldest first. */
let answers: (() => void)[];
/** Sets the app's color from outside. */
let set: (value: Value) => void;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  answers = [];
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

const input = () => container.querySelector('input')!;
const type = (text: string) => {
  input().focus();
  input().select();
  document.execCommand('insertText', false, text);
};
/** The app gives its next answer. */
const answer = () => flushSync(answers.shift()!);

describe('Enter submits the color that was typed', () => {
  function Field() {
    const { parts } = useColorField({});
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Color" />
      </div>
    );
  }
  function InPicker(props: {
    value: Value;
    onValueChange: (next: Value) => void;
  }) {
    const picker = useColorPicker({ ...props, name: 'accent' });
    return (
      <OwnerProvider owner={picker}>
        <div {...picker.parts.root}>
          <Field />
          <input {...picker.parts.hiddenInput} />
        </div>
      </OwnerProvider>
    );
  }
  function Alone(props: {
    value: Value;
    onValueChange: (next: Value) => void;
  }) {
    const { parts } = useColorField({ ...props, name: 'accent' });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Color" />
        <input {...parts.hiddenInput} />
      </div>
    );
  }

  it.each([
    ['in a picker', InPicker],
    ['alone', Alone],
  ])('%s, for an app that holds it', async (_name, Color) => {
    const sent: unknown[] = [];
    function Page() {
      const [value, setValue] = useState<Value>('#ff0000');
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            sent.push([value, new FormData(event.currentTarget).get('accent')]);
          }}
        >
          <Color value={value} onValueChange={setValue} />
          <button type="submit">Save</button>
        </form>
      );
    }
    flushSync(() => root.render(<Page />));
    type('#00ff00');
    await keyboard.press('Enter');
    await expect.poll(() => sent).toEqual([['#00ff00', '#00ff00']]);
  });
});

describe('an app that answers late', () => {
  function Late() {
    const [value, setValue] = useState<Value>('#000000');
    set = setValue;
    const { parts } = useColorField({
      value,
      onValueChange: (next) => void answers.push(() => setValue(next)),
    });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Color" />
      </div>
    );
  }
  beforeEach(() => flushSync(() => root.render(<Late />)));

  it('takes no letter away that was typed since', async () => {
    type('#ff0000');
    await keyboard.press('Enter');
    type('#00f');
    answer();
    expect(input().value).toBe('#00f');
    await keyboard.press('Enter');
    answer();
    expect(input().value).toBe('#0000ff');
  });

  it('still replaces the typing with a color of its own', async () => {
    type('#ff0000');
    await keyboard.press('Enter');
    type('#00f');
    flushSync(() => set('#123456'));
    expect(input().value).toBe('#123456');
  });

  it('hears of the old color, typed again before the answer', async () => {
    input().focus();
    input().select();
    await keyboard.press('Backspace');
    await keyboard.press('Enter');
    type('#');
    document.execCommand('insertText', false, '000000');
    await keyboard.press('Enter');
    expect(answers).toHaveLength(2);
    answer();
    answer();
    expect(input().value).toBe('#000000');
  });
});
