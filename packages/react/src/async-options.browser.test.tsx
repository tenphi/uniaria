/**
 * `useAsyncOptions` (#126): a Combobox filtered on the server, the latest
 * `load` called, an immediate load that starts once mounted and survives
 * StrictMode's second mount, and the load cancelled on unmount.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useAsyncOptions } from './async-options';
import type { AsyncOptionsContext } from './async-options';
import { useCombobox } from './combobox';

interface Fruit {
  readonly key: string;
  readonly textValue: string;
}

const FRUIT: readonly Fruit[] = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'apricot', textValue: 'Apricot' },
  { key: 'banana', textValue: 'Banana' },
];

/**
 * Answers after `ms` (`setDelay()` changes it), with the fruit whose name
 * starts with the text.
 */
function server(ms = 20) {
  let delay = ms;
  const calls: { query: string; context: AsyncOptionsContext }[] = [];
  const load = (query: string, context: AsyncOptionsContext) => {
    calls.push({ query, context });
    return new Promise<readonly Fruit[]>((resolve) => {
      setTimeout(
        () =>
          resolve(
            FRUIT.filter((fruit) =>
              fruit.textValue.toLowerCase().startsWith(query.toLowerCase()),
            ),
          ),
        delay,
      );
    });
  };
  /** Answers the loads that start from now on after `next`. */
  const setDelay = (next: number) => {
    delay = next;
  };
  return { calls, load, setDelay };
}

function Search({
  load,
  isImmediate = false,
  debounce,
}: {
  load: (
    query: string,
    context: AsyncOptionsContext,
  ) => Promise<readonly Fruit[]>;
  isImmediate?: boolean;
  debounce?: number;
}) {
  const options = useAsyncOptions(load, { isImmediate, debounce });
  const fruit = useCombobox({
    items: options.items,
    filter: false,
    isLoading: options.status === 'loading',
    loadingDelay: 0,
    onInputChange: options.setQuery,
  });
  return (
    <div {...fruit.parts.root}>
      <label {...fruit.parts.label}>Fruit</label>
      <div {...fruit.parts.wrapper}>
        <input {...fruit.parts.input} />
      </div>
      <div {...fruit.parts.popover}>
        <div {...fruit.parts.list}>
          {options.items.map((item) => (
            <div key={item.key} {...fruit.getItemProps('option', item.key)}>
              {item.textValue}
            </div>
          ))}
        </div>
        <p {...fruit.parts.empty}>
          {options.status === 'loading' ? 'Loading…' : 'No fruit'}
        </p>
      </div>
      <output data-testid="status">{options.status}</output>
    </div>
  );
}

let root: Root | undefined;

function render(node: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

/** A pause no gap between two test keystrokes reaches, even on a busy CI runner, so typing loads once. */
const TYPING_PAUSE = 1000;
const POLL_TIMEOUT = TYPING_PAUSE + 3000;

async function typeText(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

const optionTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-element="Option"]')].map(
    (option) => option.textContent,
  );

describe('useAsyncOptions', () => {
  it('loads for what is typed once typing pauses, busy while it loads', async () => {
    const { calls, load } = server();
    const container = render(<Search load={load} debounce={TYPING_PAUSE} />);
    const input = container.querySelector('input')!;
    const list = container.querySelector<HTMLElement>('[data-element="List"]')!;
    input.focus();
    await typeText('ap');
    expect(list.getAttribute('aria-busy')).toBe('true');
    await expect
      .poll(() => optionTexts(container), { timeout: POLL_TIMEOUT })
      .toEqual(['Apple', 'Apricot']);
    expect(calls.map((call) => call.query)).toEqual(['ap']);
    expect(list.hasAttribute('aria-busy')).toBe(false);
    await typeText('r');
    await expect
      .poll(() => optionTexts(container), { timeout: POLL_TIMEOUT })
      .toEqual(['Apricot']);
  });

  it('says no count while what typing opened loads, only the answer’s', async () => {
    const { load } = server(50);
    const container = render(<Search load={load} isImmediate />);
    await expect.poll(() => optionTexts(container)).toHaveLength(3);
    // Every polite message, as it goes into the live region.
    const heard: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const region = record.target as Element;
        if (region.getAttribute?.('aria-live') !== 'polite') continue;
        for (const node of record.addedNodes) heard.push(node.textContent!);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    try {
      container.querySelector('input')!.focus();
      // The list opens on typing, before the render that passes `isLoading`.
      await typeText('a');
      await expect.poll(() => optionTexts(container)).toHaveLength(2);
      await expect.poll(() => heard).toEqual(['2 options available']);
    } finally {
      observer.disconnect();
    }
  });

  it('starts an immediate load once mounted, once under StrictMode, and cancels on unmount', async () => {
    const { calls, load, setDelay } = server(50);
    const container = render(<Search load={load} isImmediate />);
    expect(container.querySelector('[data-testid="status"]')!.textContent).toBe(
      'loading',
    );
    await expect.poll(() => calls.length).toBe(1);
    await expect.poll(() => optionTexts(container)).toHaveLength(3);
    // The next load stays in flight until the unmount, however late the
    // poll below sees it start.
    setDelay(10_000);

    const input = container.querySelector('input')!;
    input.focus();
    await typeText('b');
    await expect.poll(() => calls.length).toBe(2);
    root!.unmount();
    root = undefined;
    await expect.poll(() => calls[1]!.context.signal.aborted).toBe(true);
  });
});
