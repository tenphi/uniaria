/**
 * A number typed in a ColorChannelField whose app holds the color, as
 * `color-typing.browser.test.tsx` has it for a color's text.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useColorChannelField } from './color-channel-field';
import { useColorPicker } from './color-picker';
import { OwnerProvider } from './owner';

type Value = string | null;

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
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

function Red() {
  const { parts } = useColorChannelField({ channel: 'red' });
  return (
    <div {...parts.root}>
      <input {...parts.input} />
    </div>
  );
}

it('Enter in a picker submits it, for an app that holds the color', async () => {
  const sent: unknown[] = [];
  function Page() {
    const [value, setValue] = useState<Value>('#000000');
    const picker = useColorPicker({
      name: 'accent',
      value,
      onValueChange: setValue,
    });
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sent.push([value, new FormData(event.currentTarget).get('accent')]);
        }}
      >
        <OwnerProvider owner={picker}>
          <div {...picker.parts.root}>
            <Red />
            <input {...picker.parts.hiddenInput} />
          </div>
        </OwnerProvider>
        <button type="submit">Save</button>
      </form>
    );
  }
  flushSync(() => root.render(<Page />));
  type('255');
  await keyboard.press('Enter');
  await expect.poll(() => sent).toEqual([['#ff0000', '#ff0000']]);
});
