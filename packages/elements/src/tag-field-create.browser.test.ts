/**
 * TagField's create option and clear button on `<uni-tag-field>`, in the
 * cases found in review of #568: the row's focus ring, a virtualized list
 * around it, the keys that leave it, and the highlight after a clear.
 */

import { virtualizer } from '@uniaria/core/virtual';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './tag-field';
import type { UniTagFieldElement } from './tag-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

interface Item {
  readonly key: string;
  readonly textValue: string;
}

const people = (...names: string[]): Item[] =>
  names.map((name) => ({ key: name.toLowerCase(), textValue: name }));

interface Options {
  readonly items: readonly Item[];
  /** The scroller's style; the list is virtualized with it. */
  readonly scroller?: string;
  /** A row's height; measured rather than given when set. */
  readonly measured?: number;
  readonly hasEmpty?: boolean;
  readonly props?: Partial<UniTagFieldElement>;
}

function render({ items, scroller, measured, hasEmpty, props }: Options) {
  document.body.innerHTML = `
    <style>
      [data-element='Popover'] { margin: 0; padding: 0; border: 0; inline-size: 200px; }
      [data-element='Option'], [data-element='Create'] {
        box-sizing: border-box; block-size: 24px; inset-inline-end: 0;
        font: 12px/24px sans-serif;
      }
      /* As the default styles have it. */
      [data-element='List'] { overflow: auto; }
      [hidden] { display: none; }
    </style>
    <uni-tag-field has-suggestions allows-custom-value>
      <div data-uni="tag-field">
        <label data-element="Label">People</label>
        <div data-element="Wrapper">
          <input data-element="Input" />
          <button data-element="Clear">×</button>
        </div>
        <div data-element="TagList"></div>
        <div data-element="Popover">
          <div data-element="Scroller" style="overflow: auto; ${scroller ?? ''}">
            <div data-element="List"><div data-element="Create">New</div></div>
          </div>
          ${hasEmpty ? '<p data-element="Empty">No one</p>' : ''}
        </div>
      </div>
    </uni-tag-field>`;
  const field = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
  const part = (name: string) =>
    field.querySelector<HTMLElement>(`[data-element="${name}"]`)!;
  const option = (key: string) =>
    field.querySelector<HTMLElement>(
      `[data-element="Option"][data-key="${key}"]`,
    );
  const texts = new Map(items.map((item) => [item.key, item.textValue]));
  // The rows that stay are kept, as a keyed renderer does.
  const renderOptions = (keys: readonly string[]) => {
    const create = part('Create');
    for (const row of field.querySelectorAll<HTMLElement>(
      '[data-element="Option"]',
    )) {
      if (!keys.includes(row.dataset.key!)) row.remove();
    }
    for (const key of keys) {
      if (option(key)) continue;
      const row = document.createElement('div');
      row.dataset.element = 'Option';
      row.dataset.key = key;
      if (measured) row.style.blockSize = `${measured}px`;
      row.textContent = texts.get(key)!;
      create.before(row);
    }
  };
  if (scroller !== undefined) {
    field.addEventListener('renderedkeyschange', (event) =>
      renderOptions(
        (event as CustomEvent<{ keys: readonly string[] }>).detail.keys,
      ),
    );
    if (!measured) field.itemSize = 24;
    field.virtualizer = virtualizer;
  } else {
    renderOptions(items.map((item) => item.key));
  }
  field.items = items;
  Object.assign(field, props);
  if (scroller !== undefined) {
    renderOptions(field.instance.getState().renderedKeys);
  }
  const input = part('Input') as HTMLInputElement;
  /** The row `aria-activedescendant` names: a key, `'create'` or `null`. */
  const highlighted = () => {
    const id = input.getAttribute('aria-activedescendant');
    const element = id ? document.getElementById(id) : null;
    if (!element) return null;
    return element === part('Create') ? 'create' : element.dataset.key;
  };
  /** Every row that shows a focus ring. */
  const rings = () =>
    [
      ...field.querySelectorAll<HTMLElement>(
        ':is([data-element="Option"], [data-element="Create"])[data-focus-visible]',
      ),
    ].map((row) => row.dataset.key ?? 'create');
  const isInView = (element: HTMLElement) => {
    const view = part('Scroller').getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return (
      box.height > 0 && box.top >= view.top - 1 && box.bottom <= view.bottom + 1
    );
  };
  return { field, part, option, input, highlighted, rings, isInView };
}

async function type(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

/**
 * Longer than the rows' layout takes to settle, which counts frames, and
 * those come late on a busy machine.
 */
const settle = async () => {
  for (let frame = 0; frame < 20; frame += 1) {
    await new Promise(requestAnimationFrame);
  }
};

const MANY = people(...Array.from({ length: 200 }, (_, at) => `Person ${at}`));

describe('the create option shows a focus ring only while the keys highlight it', () => {
  it('in a field focused with the keyboard', async () => {
    const { input, highlighted, rings } = render({ items: people('Eve') });
    const before = document.createElement('input');
    document.body.prepend(before);
    before.focus();
    await keyboard.tab();
    expect(document.activeElement).toBe(input);
    await type('e');
    expect(highlighted()).toBe(null);
    expect(rings()).toEqual([]);
    await keyboard.press('ArrowDown');
    expect(rings()).toEqual(['eve']);
    await keyboard.press('ArrowDown');
    expect(rings()).toEqual(['create']);
  });

  it('in a field focused with a click', async () => {
    const { input, highlighted, rings } = render({ items: people('Eve') });
    await pointer.click(input);
    await type('e');
    await keyboard.press('ArrowUp');
    expect(highlighted()).toBe('create');
    expect(rings()).toEqual(['create']);
  });
});

describe('a virtualized list', () => {
  it.each([
    ['without an empty part', false],
    ['with an empty part', true],
  ])(
    'is as high as the create option when nothing else matches, %s',
    async (_, hasEmpty) => {
      const { input, part, isInView } = render({
        items: MANY,
        scroller: 'max-block-size: 120px',
        hasEmpty,
      });
      input.focus();
      await type('zed');
      await expect.poll(() => part('Create').hidden).toBe(false);
      await expect
        .poll(() => part('Scroller').getBoundingClientRect().height)
        .toBe(24);
      expect(isInView(part('Create'))).toBe(true);
    },
  );

  it('shows the create option under a single match without scrolling', async () => {
    const { input, part, option, isInView } = render({
      items: [...MANY, ...people('Zelda')],
      scroller: 'max-block-size: 120px',
    });
    input.focus();
    await type('zel');
    await expect.poll(() => part('Create').hidden).toBe(false);
    await expect
      .poll(() => part('Scroller').getBoundingClientRect().height)
      .toBe(48);
    expect(isInView(option('zelda')!)).toBe(true);
    expect(isInView(part('Create'))).toBe(true);
  });

  it('goes back to its first option from the create option, in view', async () => {
    const { input, part, option, highlighted, isInView } = render({
      items: MANY,
      scroller: 'max-block-size: 120px',
    });
    input.focus();
    await type('person');
    await keyboard.press('ArrowUp');
    expect(highlighted()).toBe('create');
    await expect.poll(() => isInView(part('Create'))).toBe(true);
    // Only the scroller scrolls.
    expect(part('List').scrollTop).toBe(0);
    expect(part('Popover').scrollTop).toBe(0);
    await keyboard.press('Home');
    await keyboard.press('ArrowDown');
    await expect.poll(highlighted).toBe('person 0');
    await expect.poll(() => isInView(option('person 0')!)).toBe(true);
  });

  it('keeps the create option in view as rows are measured, until the user scrolls away', async () => {
    const { input, part, highlighted, isInView } = render({
      items: MANY,
      scroller: 'max-block-size: 120px',
      measured: 60,
    });
    input.focus();
    await type('person');
    await keyboard.press('ArrowUp');
    expect(highlighted()).toBe('create');
    await settle();
    expect(isInView(part('Create'))).toBe(true);
    // Rows measured on the way up don't pull the view back.
    const scroller = part('Scroller');
    scroller.scrollTop = 1000;
    await settle();
    expect(isInView(part('Create'))).toBe(false);
  });

  it('stays where the wheel took it while rows are still measured', async () => {
    const { input, part, highlighted } = render({
      items: MANY,
      scroller: 'max-block-size: 120px',
      // Far more than the estimate, so one row grows the list by more than
      // a turn of the wheel.
      measured: 200,
    });
    input.focus();
    await type('person');
    await keyboard.press('ArrowUp');
    expect(highlighted()).toBe('create');
    await settle();
    const scroller = part('Scroller');
    await pointer.move(scroller);
    // How far the create option is below the view: it only grows.
    const below = () =>
      part('Create').getBoundingClientRect().bottom -
      scroller.getBoundingClientRect().bottom;
    let last = below();
    for (let turn = 0; turn < 12; turn++) {
      await pointer.wheel({ deltaY: -70 });
      await new Promise((resolve) => setTimeout(resolve, 80));
      expect(below(), `turn ${turn}`).toBeGreaterThan(last + 1);
      last = below();
    }
  });
});

describe('keys and the create option', () => {
  it('Shift or Alt with a key that moves the caret takes the highlight off it, as off an option', async () => {
    const { input, highlighted } = render({ items: people('Eve') });
    input.focus();
    await type('e');
    for (const key of [
      'Shift+Home',
      'Shift+End',
      'Shift+ArrowLeft',
      'Alt+ArrowRight',
    ]) {
      const [modifier, name] = key.split('+') as [string, string];
      await keyboard.press('ArrowUp');
      expect(highlighted(), key).toBe('create');
      await keyboard.down(modifier);
      await keyboard.press(name);
      await keyboard.up(modifier);
      expect(highlighted(), key).toBe(null);
    }
  });

  it('ArrowDown opens the list on it when no option can be highlighted', async () => {
    const { field, input, highlighted } = render({
      items: people('Eve', 'Dan'),
      props: { popoverTrigger: 'manual', disabledKeys: ['eve', 'dan'] },
    });
    input.focus();
    await type('zed');
    await keyboard.press('ArrowDown');
    await expect.poll(highlighted).toBe('create');
    await keyboard.press('Escape');
    await expect.poll(highlighted).toBe(null);
    // A full field disables every option that isn't a value.
    Object.assign(field, {
      disabledKeys: [],
      maxTags: 1,
      defaultValue: ['Mia'],
    });
    await keyboard.press('ArrowDown');
    await expect.poll(highlighted).toBe('create');
  });
});

it('clearing the text takes the highlight away, so Enter adds nothing', async () => {
  const { field, input, part } = render({
    items: people('Bo', 'Ana', 'Dan'),
    props: { shouldHighlightFirstMatch: true },
  });
  input.focus();
  await type('an');
  await expect.poll(() => field.instance.getState().focusedKey).toBe('ana');
  await pointer.click(part('Clear'));
  await expect.poll(() => input.value).toBe('');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(field.instance.getState().focusedKey).toBe(null);
  await keyboard.press('Enter');
  expect(field.value).toEqual([]);
});
