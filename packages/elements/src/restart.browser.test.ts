/**
 * What a list writes when it starts again: after a move in the page, Vue's
 * `<KeepAlive>` or React's `<Activity>`. A list may have thousands of items,
 * so it writes the ones that changed meanwhile, and no other.
 */
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import type { UniElement } from './define-element';
import './autocomplete';
import type { UniDateFieldElement } from './date-field';
import './date-field';
import './listbox';
import './menu-list';
import './tabs';
import type { UniTagGroupElement } from './tag-group';
import './tag-group';
import './tree';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const items = (part: string) =>
  ['a', 'b', 'c', 'd']
    .map((key) => `<div data-element="${part}" data-key="${key}">${key}</div>`)
    .join('');

const LISTS = [
  [
    'listbox',
    `<div data-element="List" aria-label="Letters">${items('Option')}</div>`,
  ],
  ['menu-list', items('Item')],
  ['tree', items('Item')],
  [
    'tag-group',
    `<div data-element="List" aria-label="Letters">${items('Tag')}</div>`,
  ],
  [
    'tabs',
    `<div data-element="List" aria-label="Letters">${items('Tab')}</div>${items('Panel')}`,
  ],
  [
    'autocomplete',
    `<input data-element="Input" aria-label="Letter" /><div data-element="List" aria-label="Letters">${items('Option')}</div>`,
  ],
] as const;

async function render(name: string, content: string) {
  const page = document.body.appendChild(document.createElement('div'));
  page.innerHTML = `
    <fieldset>
      <uni-${name}><div data-uni="${name}" aria-label="Letters">${content}</div></uni-${name}>
    </fieldset>
    <div data-t="mouse" style="position: fixed; right: 0; bottom: 0; width: 80px; height: 20px"></div>
    <div data-t="far" style="position: fixed; right: 0; top: 0; width: 80px"></div>`;
  const host = page.querySelector<UniElement<never>>(`uni-${name}`)!;
  await settle();
  const written: (readonly string[] | null)[] = [];
  const { instance } = host as unknown as {
    instance: {
      subscribeItems(listener: (keys: readonly string[] | null) => void): void;
    };
  };
  instance.subscribeItems((keys) => written.push(keys));
  return {
    page,
    written,
    fieldset: page.querySelector('fieldset')!,
    item: page.querySelector<HTMLElement>('[data-key="b"]')!,
    mouse: page.querySelector('[data-t="mouse"]')!,
    /** Moves the list, and returns what it wrote. */
    move: async () => {
      written.length = 0;
      page.querySelector('[data-t="far"]')!.append(host);
      await settle();
      return written;
    },
  };
}

describe.each(LISTS)('a %s that is moved', (name, content) => {
  it('writes no item when none changed', async () => {
    const { mouse, move } = await render(name, content);
    await pointer.move(mouse);
    expect(await move()).toEqual([]);
  });

  it('writes only the item that was hovered and focused', async () => {
    const { item, move } = await render(name, content);
    await pointer.move(item);
    await pointer.click(item);
    item.focus();
    await expect.poll(() => item.hasAttribute('data-hovered')).toBe(true);
    const written = await move();
    // `null` stands for every item.
    expect(written).not.toContain(null);
    // The first item is the tab stop until one was focused.
    expect(new Set(written.flat())).toEqual(new Set(['b']));
    expect(item.hasAttribute('data-hovered')).toBe(false);
    expect(item.hasAttribute('data-focused')).toBe(false);
  });

  it('shows that it left a disabled fieldset', async () => {
    const { page, fieldset, item, move } = await render(name, content);
    const isDisabled = () =>
      item.getAttribute('aria-disabled') === 'true' ||
      item.hasAttribute('data-disabled');
    fieldset.disabled = true;
    await expect.poll(isDisabled).toBe(true);
    await move();
    expect(page.contains(item)).toBe(true);
    expect(isDisabled()).toBe(false);
  });
});

// A hidden description that all items name, or one per item.
describe.each([
  [
    'removable tag-group',
    'tag-group',
    `<div data-element="List" aria-label="Letters">${items('Tag')}</div>`,
    (host: Element) => {
      (host as UniTagGroupElement).allowsRemoving = true;
    },
  ],
  [
    'menu-list with shortcuts',
    'menu-list',
    items('Item').replaceAll('data-element', 'data-shortcut="F2" data-element'),
    null,
  ],
] as const)('a %s that is moved', (_, name, content, prepare) => {
  it('keeps the description of its items, and writes none', async () => {
    const { page, item, move } = await render(name, content);
    prepare?.(page.querySelector(`uni-${name}`)!);
    item.focus();
    // Told after a key press only.
    await keyboard.press('ArrowDown');
    const description = () => {
      const id = item.getAttribute('aria-describedby');
      return id && document.getElementById(id)?.textContent;
    };
    await expect.poll(description).toBeTruthy();
    const text = description();
    (document.activeElement as HTMLElement).blur();
    await settle();
    expect(await move()).toEqual([]);
    expect(description()).toBe(text);
  });
});

it('shows the date that was set while its field was out of the page', async () => {
  const page = document.body.appendChild(document.createElement('div'));
  page.innerHTML = `
    <uni-date-field locale="de">
      <div data-uni="date-field">
        <span data-element="Label">Due</span>
        <div data-element="Wrapper">
          <input data-element="Segment" data-key="0" />
          <input data-element="Segment" data-key="1" />
          <input data-element="Segment" data-key="2" />
        </div>
      </div>
    </uni-date-field>`;
  const host = page.querySelector<UniDateFieldElement>('uni-date-field')!;
  const shown = () =>
    [...host.querySelectorAll('input')].map(({ value }) => value).join('.');
  await settle();
  host.value = '2026-04-05';
  await expect.poll(shown).toBe('05.04.2026');
  const changes: unknown[] = [];
  host.addEventListener('valuechange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  host.remove();
  host.value = '2027-08-19';
  page.append(host);
  await settle();
  expect(shown()).toBe('19.08.2027');
  expect(host.value).toBe('2027-08-19');
  expect(changes).toEqual([]);
});
