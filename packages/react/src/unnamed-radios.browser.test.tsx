/**
 * A RadioGroup without a `name` sends nothing with its form (#642). The
 * elements' `unnamed-radios.browser.test.ts` has every case, Rating's too.
 */

import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';

let root: Root | undefined;
const page = document.createElement('main');

afterEach(() => {
  root?.unmount();
  root = undefined;
  page.remove();
});

function Choice({ value }: { readonly value: string }) {
  const { parts } = useRadio({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} type="radio" />
    </label>
  );
}

function Plans({ name }: { readonly name?: string }) {
  const group = useRadioGroup({ defaultValue: 'a', ...(name && { name }) });
  return (
    <OwnerProvider owner={group}>
      <form>
        <div {...group.parts.root} aria-label="Plan">
          <Choice value="a" />
          <Choice value="b" />
        </div>
      </form>
    </OwnerProvider>
  );
}

it('a group sends its value once it has a name, and not before', () => {
  document.body.append(page);
  root = createRoot(page);
  const render = (name?: string) =>
    flushSync(() =>
      root!.render(
        <StrictMode>
          <Plans {...(name && { name })} />
        </StrictMode>,
      ),
    );
  const sent = () => [...new FormData(page.querySelector('form')!)];
  render();
  page.querySelectorAll('input')[1]!.click();
  expect(
    [...page.querySelectorAll('input')].map((each) => each.checked),
  ).toEqual([false, true]);
  expect(sent()).toEqual([]);
  render('plan');
  expect(sent()).toEqual([['plan', 'b']]);
  render();
  expect(sent()).toEqual([]);
});
