/**
 * `useAsyncOptions` (#126): a Combobox filtered on the server, an
 * immediate load that starts once mounted, and the load cancelled when
 * the component unmounts.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h } from 'vue';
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

function search(
  load: (
    query: string,
    context: AsyncOptionsContext,
  ) => Promise<readonly Fruit[]>,
  isImmediate = false,
  debounce?: number,
) {
  return defineComponent({
    setup() {
      const options = useAsyncOptions(load, { isImmediate, debounce });
      const fruit = useCombobox(() => ({
        items: options.state.value.items,
        filter: false,
        isLoading: options.state.value.status === 'loading',
        loadingDelay: 0,
        onInputChange: options.setQuery,
      }));
      return () =>
        h('div', fruit.parts.root, [
          h('label', fruit.parts.label, 'Fruit'),
          h('div', fruit.parts.wrapper, [h('input', fruit.parts.input)]),
          h('div', fruit.parts.popover, [
            h(
              'div',
              fruit.parts.list,
              options.state.value.items.map((item) =>
                h(
                  'div',
                  { key: item.key, ...fruit.getItemProps('option', item.key) },
                  item.textValue,
                ),
              ),
            ),
          ]),
          h('output', { 'data-testid': 'status' }, options.state.value.status),
        ]);
    },
  });
}

let app: App | undefined;

function mount(component: ReturnType<typeof defineComponent>): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(component);
  app.mount(container);
  return container;
}

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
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
    const container = mount(search(load, false, TYPING_PAUSE));
    const input = container.querySelector('input')!;
    const list = container.querySelector<HTMLElement>('[data-element="List"]')!;
    input.focus();
    await typeText('ap');
    await expect.poll(() => list.getAttribute('aria-busy')).toBe('true');
    await expect
      .poll(() => optionTexts(container), { timeout: POLL_TIMEOUT })
      .toEqual(['Apple', 'Apricot']);
    expect(calls.map((call) => call.query)).toEqual(['ap']);
    await expect.poll(() => list.hasAttribute('aria-busy')).toBe(false);
  });

  it('says no count while what typing opened loads, only the answer’s', async () => {
    const { load } = server(50);
    const container = mount(search(load, true));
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
      // The list opens on typing, before the patch that passes `isLoading`.
      await typeText('a');
      await expect.poll(() => optionTexts(container)).toHaveLength(2);
      await expect.poll(() => heard).toEqual(['2 options available']);
    } finally {
      observer.disconnect();
    }
  });

  it('starts an immediate load once mounted, and cancels on unmount', async () => {
    const { calls, load, setDelay } = server(50);
    const container = mount(search(load, true));
    expect(container.querySelector('[data-testid="status"]')!.textContent).toBe(
      'loading',
    );
    await expect.poll(() => calls.length).toBe(1);
    await expect.poll(() => optionTexts(container)).toHaveLength(3);
    // The next load stays in flight until the unmount, however late the
    // poll below sees it start.
    setDelay(10_000);

    container.querySelector('input')!.focus();
    await typeText('b');
    await expect.poll(() => calls.length).toBe(2);
    app!.unmount();
    app = undefined;
    expect(calls[1]!.context.signal.aborted).toBe(true);
  });
});
