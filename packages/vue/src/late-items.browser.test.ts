/**
 * Focus and what a list or a field hears late, in Vue: rows that hydrate after
 * their list (#676), and a combo box or a field that `<KeepAlive>` takes out of
 * the page with focus in it (#679).
 */

import type { AnyDefinition } from '@uniaria/core';
import { combobox } from '@uniaria/core/combobox';
import { listbox } from '@uniaria/core/listbox';
import { tagGroup } from '@uniaria/core/tag-group';
import { textField } from '@uniaria/core/text-field';
import { tree } from '@uniaria/core/tree';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import type { App, Component } from 'vue';
import {
  createSSRApp,
  createApp,
  defineAsyncComponent,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  ref,
} from 'vue';
import { renderToString } from 'vue/server-renderer';

import { useBehavior } from './use-behavior';

const KEYS = ['a', 'b', 'c'];
const items = KEYS.map((key) => ({ key, textValue: key }));
let app: App | undefined;
const page = document.createElement('main');

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  page.remove();
  page.replaceChildren();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

type Parts = Record<string, object>;
interface Handle {
  readonly parts: Parts;
  getItemProps(part: string, key: string): object;
}
const use = (definition: AnyDefinition, props: object) =>
  useBehavior(definition, props) as unknown as Handle;

describe.each([
  ['listbox', listbox, 'option', 'list'],
  ['tag-group', tagGroup, 'tag', 'list'],
  ['tree', tree, 'item', 'root'],
] as const)('%s', (_name, definition, part, holder) => {
  it('knows the row that had focus before it hydrated', async () => {
    const rowsOf = (list: Handle): Component =>
      defineComponent({
        setup: () => () =>
          KEYS.map((key) =>
            h('div', { ...list.getItemProps(part, key), 'data-t': key }, key),
          ),
      });
    let go: (() => void) | undefined;
    const create = (isLate: boolean) =>
      createSSRApp({
        setup() {
          const list = use(definition, { items });
          const Rows = defineAsyncComponent(async () => {
            if (isLate) await new Promise<void>((resolve) => (go = resolve));
            return rowsOf(list);
          });
          return () => {
            const inner = h(
              'div',
              { ...list.parts[holder], 'aria-label': 'Letters' },
              [h(Rows)],
            );
            return holder === 'root' ? inner : h('div', list.parts.root, inner);
          };
        },
      });
    page.innerHTML = await renderToString(create(false));
    document.body.append(page);
    const row = (key: string) =>
      page.querySelector<HTMLElement>(`[data-t="${key}"]`)!;
    const focused = row('b');
    focused.focus();
    app = create(true);
    app.mount(page);
    await settle();
    expect(focused.hasAttribute('data-focused')).toBe(false);
    go!();
    await settle();
    expect(row('b')).toBe(focused);
    expect(document.activeElement).toBe(focused);
    expect(focused.hasAttribute('data-focused')).toBe(true);
    expect(KEYS.map((key) => row(key).tabIndex)).toEqual([-1, 0, -1]);
  });
});

describe('hidden by <KeepAlive> with focus in it, reports that focus left', () => {
  const told: string[] = [];
  const ComboboxView = defineComponent({
    setup() {
      const ui = use(combobox, {
        items,
        allowsCustomValue: true,
        onFocusChange: (isIn: boolean) => told.push(`focus ${isIn}`),
        onValueChange: (value: unknown) =>
          told.push(`value ${JSON.stringify(value)}`),
      });
      return () =>
        h('div', ui.parts.root, [
          h('div', ui.parts.wrapper, [
            h('input', { ...ui.parts.input, 'aria-label': 'Letter' }),
          ]),
          h('div', ui.parts.popover, [
            h(
              'div',
              ui.parts.list,
              KEYS.map((key) => h('div', ui.getItemProps('option', key), key)),
            ),
          ]),
        ]);
    },
  });
  const TextView = defineComponent({
    setup() {
      const ui = use(textField, {
        onFocusChange: (isIn: boolean) => told.push(`focus ${isIn}`),
        onValueChange: () => {
          isShown.value = false;
        },
      });
      return () =>
        h('div', ui.parts.root, [
          h('input', { ...ui.parts.input, 'aria-label': 'Text' }),
        ]);
    },
  });
  const isShown = ref(true);
  const mount = async (view: Component, isInRow: boolean) => {
    told.length = 0;
    isShown.value = true;
    const kept = () =>
      h(KeepAlive, () => (isShown.value ? h(view) : undefined));
    app = createApp(
      defineComponent({
        setup() {
          if (!isInRow) return kept;
          const list = use(tree, { items: items.slice(0, 1) });
          return () =>
            h('div', { ...list.parts.root, 'aria-label': 'T' }, [
              h('div', list.getItemProps('item', 'a'), [kept()]),
            ]);
        },
      }),
    );
    document.body.append(page);
    app.mount(page);
    await settle();
    page.querySelector('input')!.focus();
    await settle();
  };

  it.each([false, true])('a Combobox (in a Tree row: %s)', async (isInRow) => {
    await mount(ComboboxView, isInRow);
    isShown.value = false;
    await settle();
    expect(told).toEqual(['focus true', 'focus false']);
    isShown.value = true;
    await settle();
    page.querySelector('input')!.focus();
    await settle();
    page.querySelector('input')!.blur();
    await settle();
    expect(told).toEqual([
      'focus true',
      'focus false',
      'focus true',
      'focus false',
    ]);
  });

  it('a TextField hidden by its own handler', async () => {
    await mount(TextView, false);
    await keyboard.press('x');
    await nextTick();
    await settle();
    expect(page.querySelector('input')).toBeNull();
    expect(told).toEqual(['focus true', 'focus false']);
  });
});
