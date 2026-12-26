/**
 * Items whose elements change hands (#601; React's test of the same name has
 * the rest). Rows without a Vue key are patched in place, so an element goes
 * from one item to another, and an item may come back to the one it had.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import {
  Fragment,
  createApp,
  defineComponent,
  h,
  mergeProps,
  nextTick,
  shallowRef,
} from 'vue';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useSplitter } from './splitter';
import type { SplitterHandle } from './splitter';

let app: App | undefined;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  container.remove();
});

const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector)!;
const press = async (key: string, times = 1) => {
  for (let time = 0; time < times; time++) await keyboard.press(key);
};

describe('panels that come back to the element they had', () => {
  const keys = shallowRef<readonly string[]>([]);
  let split: SplitterHandle;

  const mount = async () => {
    keys.value = ['a', 'b', 'c'];
    app = createApp(
      defineComponent(() => {
        split = useSplitter(() => ({
          panels: keys.value.map((key) => ({ key })),
        }));
        return () =>
          h(
            'div',
            mergeProps(split.parts.root as never, {
              style: 'width: 600px; height: 40px',
            }),
            keys.value.map((key, index) =>
              h(Fragment, [
                h('div', split.getItemProps('panel', key), [
                  h('i', { class: `mark-${key}`, style: 'margin-left: 60px' }),
                ]),
                index < keys.value.length - 1
                  ? h('div', {
                      ...split.getItemProps('handle', key),
                      'aria-label': key,
                    })
                  : null,
              ]),
            ),
          );
      }),
    );
    app.mount(container);
    await nextTick();
  };
  const show = async (next: readonly string[]) => {
    keys.value = next;
    await nextTick();
  };
  /** What the page shows is what the layout says. */
  const expectLayout = (name: string) => {
    const { layout } = split.instance.getState();
    for (const key of keys.value) {
      expect(
        Number(getComputedStyle(find(`[id$="-panel-${key}"]`)).flexGrow),
        `${name}: ${key}`,
      ).toBeCloseTo(layout[key]!, 3);
    }
    return layout;
  };
  /** Each handle has its role, and moves its panel by a key and a drag. */
  const expectHandles = async () => {
    for (const key of keys.value.slice(0, -1)) {
      const handle = find(`[aria-label="${key}"]`);
      expect(handle.getAttribute('role')).toBe('slider');
      const before = expectLayout(`before ${key}`)[key]!;
      handle.focus();
      await press('ArrowRight');
      expect(expectLayout(`a key on ${key}`)[key]).toBeCloseTo(before + 1, 3);
    }
    const [first, second] = keys.value as [string, string];
    const before = expectLayout('before the drag')[first]!;
    await pointer.down(find(`[aria-label="${first}"]`));
    await pointer.move(find(`.mark-${second}`));
    await pointer.up();
    expect(expectLayout('dragged')[first]).toBeGreaterThan(before);
  };

  it('one taken out of the middle, and put back', async () => {
    await mount();
    find('[aria-label="a"]').focus();
    await press('ArrowRight', 5);
    await show(['a', 'c']);
    expectLayout('without b');
    await show(['a', 'b', 'c']);
    expectLayout('with b again');
    await expectHandles();
  });

  it('reversed, and back', async () => {
    await mount();
    find('[aria-label="a"]').focus();
    await press('ArrowRight', 5);
    await show(['c', 'b', 'a']);
    expectLayout('reversed');
    await show(['a', 'b', 'c']);
    expectLayout('back');
    await expectHandles();
  });
});

describe('options that come back to the element they had', () => {
  const keys = shallowRef<readonly string[]>([]);
  const changes: (readonly string[])[] = [];

  const mount = async () => {
    keys.value = ['a', 'b', 'c'];
    changes.length = 0;
    app = createApp(
      defineComponent(() => {
        const ui = useListbox(() => ({
          items: keys.value.map((key) => ({ key, textValue: key })),
          selectionMode: 'single' as const,
          onValueChange: (value: readonly string[]) => changes.push(value),
        }));
        return () =>
          h('div', ui.parts.root, [
            h(
              'div',
              { ...ui.parts.list, 'aria-label': 'Letters' },
              keys.value.map((key) =>
                h('div', ui.getItemProps('option', key), key),
              ),
            ),
          ]);
      }),
    );
    app.mount(container);
    await nextTick();
  };
  const option = (text: string) =>
    [...container.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (each) => each.textContent === text,
    )!;

  it.each([
    ['filtered and cleared', ['a', 'c']],
    ['a page on, and back', ['d', 'e', 'f']],
    ['reversed, and back', ['c', 'b', 'a']],
  ])('%s', async (_name, between) => {
    await mount();
    keys.value = between;
    await nextTick();
    keys.value = ['a', 'b', 'c'];
    await nextTick();
    for (const key of ['a', 'b', 'c']) {
      await pointer.click(option(key));
      expect(changes.at(-1), `a click on ${key}`).toEqual([key]);
      expect(option(key).getAttribute('aria-selected')).toBe('true');
    }
    expect(document.activeElement).toBe(option('c'));
    await press('ArrowUp');
    expect(document.activeElement).toBe(option('b'));
    await press('ArrowUp');
    expect(document.activeElement).toBe(option('a'));
  });
});

it('a row is the one under the pointer after two changes in one flush', async () => {
  const keys = shallowRef<readonly string[]>(['a', 'b', 'c']);
  let again: readonly string[] | undefined;
  const changes: (readonly string[])[] = [];
  // Rendered after its parent, whose rows it changes again in that flush.
  const Second = defineComponent({
    props: ['order'],
    setup: () => () => {
      if (again) {
        const next = again;
        again = undefined;
        keys.value = next;
      }
      return h('i');
    },
  });
  app = createApp(
    defineComponent(() => {
      const ui = useListbox(() => ({
        items: keys.value.map((key) => ({ key, textValue: key })),
        onValueChange: (value: readonly string[]) => changes.push(value),
      }));
      return () =>
        h('div', ui.parts.root, [
          h(
            'div',
            { ...ui.parts.list, 'aria-label': 'Letters' },
            keys.value.map((key) =>
              h('div', ui.getItemProps('option', key), key),
            ),
          ),
          h(Second, { order: keys.value.join('') }),
        ]);
    }),
  );
  app.mount(container);
  await nextTick();
  // `s` is only in the first change, on the element `n` gets in the second.
  again = ['c', 'n', 'a'];
  keys.value = ['n', 's', 'c'];
  await nextTick();
  await nextTick();
  const rows = () => [
    ...container.querySelectorAll<HTMLElement>('[role="option"]'),
  ];
  expect(rows().map((row) => row.textContent)).toEqual(['c', 'n', 'a']);
  for (const row of rows()) await pointer.click(row);
  expect(changes).toEqual([['c'], ['n'], ['a']]);
});
