import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { startsWith } from '../../collections';
import { autocomplete } from './autocomplete';
import type { AutocompleteFilterContext } from './autocomplete';

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry' },
  { key: 'date', textValue: 'Date' },
];

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  document.body.style.height = '';
  window.scrollTo(0, 0);
});

/**
 * A started inline autocomplete in `markup`, its parts found by their
 * markers and its listeners delegated, as the custom element does.
 */
function start(markup: string, props: Record<string, unknown> = {}) {
  const host = document.createElement('div');
  host.innerHTML = markup;
  document.body.append(host);
  const instance = createInstance(autocomplete, {
    props: { items: FRUIT, ...props } as never,
    env: { document },
  });
  const binder = createBinder(instance, { host });
  for (const element of host.querySelectorAll<HTMLElement>('[data-element]')) {
    const part = element.dataset.element!;
    const name = part[0]!.toLowerCase() + part.slice(1);
    if (element.dataset.key)
      binder.attachItem(name, element.dataset.key, element);
    else binder.attach(name, element);
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const input = host.querySelector<HTMLInputElement>('[data-element="Input"]')!;
  const option = (key: string) =>
    host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  const highlighted = () => {
    const id = input.getAttribute('aria-activedescendant');
    return id ? (document.getElementById(id)?.dataset.key ?? null) : null;
  };
  return { instance, input, option, highlighted };
}

const PARTS = `
  <label data-element="Label">Fruit</label>
  <input data-element="Input" />
  <ul data-element="List">
    <li data-element="Option" data-key="apple">Apple</li>
    <li data-element="Option" data-key="banana">Banana</li>
    <li data-element="Option" data-key="cherry">Cherry</li>
    <li data-element="Option" data-key="date">Date</li>
  </ul>`;

it('a pointer resting on an option doesn’t highlight it when the page scrolls', async () => {
  // Room to scroll.
  document.body.style.height = '3000px';
  const { input, option, highlighted } = start(PARTS);
  // The pointer comes to rest where Date is while every option shows.
  await userEvent.hover(option('date'));
  input.focus();
  await userEvent.keyboard('ba');
  expect(option('date').hidden).toBe(true);
  await userEvent.keyboard('{ArrowDown}');
  expect(highlighted()).toBe('banana');
  await userEvent.keyboard('{Escape}');
  expect(option('date').hidden).toBe(false);
  expect(highlighted()).toBe(null);

  // WebKit sends a resting pointer a pointermove after a scroll (probed in
  // WebKit 26), as after a key scrolls an option into view.
  window.scrollBy(0, 1);
  window.scrollBy(0, -1);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(highlighted()).toBe(null);

  // The pointer's next real move highlights where it is.
  await userEvent.hover(option('cherry'));
  expect(highlighted()).toBe('cherry');
});

it('gives a custom filter the collator and language it filters with', async () => {
  const contexts: AutocompleteFilterContext[] = [];
  const { input, option } = start(PARTS, {
    locale: 'de-DE',
    filter: (
      text: string,
      query: string,
      _item: unknown,
      context: AutocompleteFilterContext,
    ) => {
      contexts.push(context);
      return startsWith(text, query, context.collator);
    },
  });
  input.focus();
  await userEvent.keyboard('A');
  expect(option('apple').hidden).toBe(false);
  // Banana contains an a, but doesn't start with one.
  expect(option('banana').hidden).toBe(true);
  expect(contexts.at(-1)!.locale).toBe('de-DE');
  expect(contexts.at(-1)!.collator.resolvedOptions().sensitivity).toBe('base');
});

const TEXT_PARTS = `
  <label data-element="Label">Fruit</label>
  <input data-element="Input" />
  <ul data-element="List">
    <li data-element="Option" data-key="apple">
      <span data-element="OptionText" data-key="apple">Apple</span>
    </li>
    <li data-element="Option" data-key="banana">
      <span data-element="OptionText" data-key="banana">Banana</span>
    </li>
    <li data-element="Option" data-key="cherry">
      <span data-element="OptionText" data-key="cherry">Cherry</span>
    </li>
    <li data-element="Option" data-key="date">
      <span data-element="OptionText" data-key="date">Date</span>
    </li>
  </ul>`;

it('filters by the start of the text with filter "startsWith"', async () => {
  const { input, option } = start(PARTS, { filter: 'startsWith' });
  input.focus();
  await userEvent.keyboard('a');
  expect(option('apple').hidden).toBe(false);
  expect(option('banana').hidden).toBe(true);
  expect(option('date').hidden).toBe(true);
});

it('matches keywords, and marks only the options whose text matched', async () => {
  const keywords: Record<string, readonly string[]> = {
    cherry: ['Stone fruit', 'Red'],
    date: ['Stone fruit', 'Palm'],
  };
  const { input, option } = start(TEXT_PARTS, {
    getKeywords: (item: { key: string }) => keywords[item.key] ?? [],
  });
  const text = (key: string) =>
    option(key).querySelector<HTMLElement>('[data-element="OptionText"]')!;
  input.focus();
  await userEvent.keyboard('re');
  // Cherry's keyword "Red" matches; nothing else holds "re".
  expect(option('cherry').hidden).toBe(false);
  expect(option('apple').hidden).toBe(true);
  expect(text('cherry').hasAttribute('data-matched')).toBe(false);
  await userEvent.clear(input);
  await userEvent.keyboard('an');
  expect(option('banana').hidden).toBe(false);
  expect(text('banana').hasAttribute('data-matched')).toBe(true);
  expect(text('apple').hasAttribute('data-matched')).toBe(false);
});

it('marks keyword matches with filter "startsWith" too', async () => {
  const { input, option } = start(PARTS, {
    filter: 'startsWith',
    getKeywords: (item: { key: string }) =>
      item.key === 'banana' ? ['Yellow'] : [],
  });
  input.focus();
  await userEvent.keyboard('yel');
  expect(option('banana').hidden).toBe(false);
  expect(option('apple').hidden).toBe(true);
  // "ell" is inside the keyword, not at its start.
  await userEvent.clear(input);
  await userEvent.keyboard('ell');
  expect(option('banana').hidden).toBe(true);
});

it('marks no text while every option shows', async () => {
  const { instance, input, option } = start(TEXT_PARTS);
  const text = (key: string) =>
    option(key).querySelector<HTMLElement>('[data-element="OptionText"]')!;
  expect(text('cherry').hasAttribute('data-matched')).toBe(false);
  input.focus();
  await userEvent.keyboard('  ch ');
  expect(text('cherry').hasAttribute('data-matched')).toBe(true);
  (instance.actions as { showAll(): void }).showAll();
  expect(option('apple').hidden).toBe(false);
  expect(text('cherry').hasAttribute('data-matched')).toBe(false);
  // Typing turns the filter on again: "  ch".
  await userEvent.keyboard('{Backspace}');
  expect(text('cherry').hasAttribute('data-matched')).toBe(true);
  instance.setProps({ items: FRUIT, filter: false } as never);
  instance.sync();
  expect(text('cherry').hasAttribute('data-matched')).toBe(false);
});

it('leaves data-matched off with a custom filter, which can’t say what matched', async () => {
  const { input, option } = start(TEXT_PARTS, {
    filter: (text: string, query: string) =>
      text.toLowerCase().includes(query.toLowerCase()),
  });
  input.focus();
  await userEvent.keyboard('an');
  expect(option('banana').hidden).toBe(false);
  expect(
    option('banana')
      .querySelector('[data-element="OptionText"]')!
      .hasAttribute('data-matched'),
  ).toBe(false);
});

it('warns once about an unknown filter name and filters with "contains"', async () => {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (message: string) => warnings.push(message);
  try {
    const { input, option } = start(PARTS, { filter: 'fuzzy' });
    input.focus();
    await userEvent.keyboard('an');
    expect(option('banana').hidden).toBe(false);
    expect(option('apple').hidden).toBe(true);
  } finally {
    console.warn = original;
  }
  expect(
    warnings.filter((each) => each.includes('unknown filter')),
  ).toHaveLength(1);
});
