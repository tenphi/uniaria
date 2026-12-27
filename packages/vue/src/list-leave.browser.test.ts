/**
 * An app removes the focused row of a list just as a person leaves it (#726):
 * focus goes where they sent it, and moves on to the next row only where the
 * row goes with focus still in it. React's test of the same name has more.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { createApp, defineComponent, h, shallowRef } from 'vue';
import type { App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useTabs } from './tabs';
import { useTagGroup } from './tag-group';

let app: App | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

describe.each([
  ['listbox', 'c'],
  ['tag-group', 'c'],
  ['tabs', 'a'],
])('%s', (name, following) => {
  const show = async () => {
    const keys = shallowRef(['a', 'b', 'c']);
    const drop = () => {
      keys.value = ['a', 'c'];
    };
    app = createApp(
      defineComponent(() => {
        const props = () => ({
          items: keys.value.map((key) => ({ key, textValue: key })),
        });
        const box = name === 'listbox' ? useListbox(props) : null;
        const tags = name === 'tag-group' ? useTagGroup(props) : null;
        const tabs = name === 'tabs' ? useTabs(props) : null;
        const { parts } = (box ?? tags ?? tabs)!;
        const row = (key: string) =>
          box?.getItemProps('option', key) ??
          tags?.getItemProps('tag', key) ??
          tabs!.getItemProps('tab', key);
        return () => [
          h('button', { 'data-t': 'before' }, 'Before'),
          h('div', parts.root, [
            h(
              'div',
              { ...parts.list, 'aria-label': 'L' },
              keys.value.map((key) =>
                h('div', { key, ...row(key), 'data-t': key }, key),
              ),
            ),
          ]),
          h('button', { 'data-t': 'after' }, 'After'),
        ];
      }),
    );
    app.mount(document.body.appendChild(document.createElement('main')));
    await settle();
    const find = (id: string) =>
      document.querySelector<HTMLElement>(`[data-t="${id}"]`)!;
    find('b').focus();
    await settle();
    expect(document.activeElement).toBe(find('b'));
    const focused = () =>
      (document.activeElement as HTMLElement | null)?.dataset.t;
    return { find, focused, drop };
  };

  it.each(
    ['blur', 'focusout'].flatMap((event) =>
      (
        [
          ['Tab', 'after'],
          ['Shift+Tab', 'before'],
          ['a click', 'after'],
        ] as const
      ).map(([how, to]) => [event, how, to] as const),
    ),
  )('removed on %s: %s goes on', async (event, how, to) => {
    const { find, focused, drop } = await show();
    find('b').addEventListener(event, drop, { once: true });
    if (how === 'a click') await pointer.click(find(to));
    else {
      if (how === 'Shift+Tab') await keyboard.down('Shift');
      await keyboard.press('Tab');
      if (how === 'Shift+Tab') await keyboard.up('Shift');
    }
    await settle();
    expect(find('b')).toBeNull();
    expect(focused()).toBe(to);
  });

  it('removed with focus in it: focus moves on', async () => {
    const { focused, drop } = await show();
    drop();
    await settle();
    expect(focused()).toBe(following);
  });
});
