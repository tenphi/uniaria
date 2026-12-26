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
/** Types over what is there, with real keys. */
const type = async (text: string) => {
  input().focus();
  input().select();
  await keyboard.type(text);
  expect(input().value).toBe(text);
};
/** The app gives its next answer. */
const answer = () => {
  const next = answers.shift();
  if (!next) throw new Error('No answer waits.');
  flushSync(next);
};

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

  /** A form with the field, and what happens in it, in order. */
  const show = (Color: typeof InPicker) => {
    const order: string[] = [];
    const sent: unknown[] = [];
    function Page() {
      const [value, setValue] = useState<Value>('#ff0000');
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            order.push('submit');
            sent.push([value, new FormData(event.currentTarget).get('accent')]);
          }}
        >
          <Color
            value={value}
            onValueChange={(next) => {
              order.push(`asked for ${next}`);
              setValue(next);
              queueMicrotask(() => order.push('microtask'));
            }}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    flushSync(() => root.render(<Page />));
    return { order, sent };
  };

  it('in a picker, for an app that holds it', async () => {
    const { order, sent } = show(InPicker);
    await type('#00ff00');
    await keyboard.press('Enter');
    await expect.poll(() => order).toContain('submit');
    expect(sent).toEqual([['#00ff00', '#00ff00']]);
  });

  it('alone, as the browser submits by itself', async () => {
    const { order, sent } = show(Alone);
    await type('#00ff00');
    await keyboard.press('Enter');
    await expect.poll(() => order).toHaveLength(3);
    // The field has asked by then, in every browser.
    expect(order[0]).toBe('asked for #00ff00');
    // An app renders in a microtask, which runs before a browser submits.
    // Playwright's Firefox presses its keys from a script, and a script has to
    // end first: there the app still holds the old color.
    const color = order[1] === 'microtask' ? '#00ff00' : '#ff0000';
    expect(sent).toEqual([[color, color]]);
    await expect.poll(() => input().value).toBe('#00ff00');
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
    await type('#ff0000');
    await keyboard.press('Enter');
    await type('#00f');
    answer();
    expect(input().value).toBe('#00f');
    await keyboard.press('Enter');
    answer();
    expect(input().value).toBe('#0000ff');
  });

  it('still replaces the typing with a color of its own', async () => {
    await type('#ff0000');
    await keyboard.press('Enter');
    await type('#00f');
    flushSync(() => set('#123456'));
    expect(input().value).toBe('#123456');
  });

  it('hears of the old color, typed again before the answer', async () => {
    input().focus();
    input().select();
    await keyboard.press('Backspace');
    await keyboard.press('Enter');
    await type('#000000');
    await keyboard.press('Enter');
    expect(answers).toHaveLength(2);
    answer();
    answer();
    expect(input().value).toBe('#000000');
  });
});
