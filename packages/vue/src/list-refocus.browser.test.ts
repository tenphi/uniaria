/**
 * The focused item of a list whose row a render moves, hides or shows
 * again (#692). React's test of the same name has every list; Vue
 * reports the focus a render takes away, which React doesn't. So a row with a new
 * element, whose keys stay the same, looks like one that the app blurs, and its
 * focus stays lost.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { createApp, defineComponent, h, nextTick, shallowRef } from 'vue';
import type { App } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useTagGroup } from './tag-group';

let app: App | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

interface Shown {
  readonly keys: readonly string[];
  readonly anew?: string;
  readonly isHidden?: boolean;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

describe.each(['listbox', 'tag-group'])('%s', (name) => {
  describe.each(['the page', 'a shadow root'])('in %s', (where) => {
    const show = async () => {
      const shown = shallowRef<Shown>({ keys: ['a', 'b', 'c'] });
      app = createApp(
        defineComponent(() => {
          const items = () =>
            shown.value.keys.map((key) => ({ key, textValue: key }));
          const box =
            name === 'listbox' ? useListbox(() => ({ items: items() })) : null;
          const tags =
            name === 'listbox' ? null : useTagGroup(() => ({ items: items() }));
          const rows = () =>
            shown.value.isHidden
              ? []
              : shown.value.keys.map((key) =>
                  h(
                    'div',
                    {
                      key: shown.value.anew === key ? `${key}-anew` : key,
                      'data-t': key,
                      ...(box
                        ? box.getItemProps('option', key)
                        : tags!.getItemProps('tag', key)),
                    },
                    [key, name === 'tag-group' ? h('button', 'x') : null],
                  ),
                );
          return () => [
            h(
              'div',
              { ...(box ?? tags!).parts.root, 'aria-label': 'L' },
              rows(),
            ),
            h('button', { 'data-t': 'other' }, 'Other'),
          ];
        }),
      );
      const host = document.body.appendChild(document.createElement('div'));
      const at =
        where === 'the page' ? host : host.attachShadow({ mode: 'open' });
      app.mount(at as unknown as Element);
      await settle();
      const row = (key: string) =>
        at.querySelector<HTMLElement>(`[data-t="${key}"]`)!;
      const tree = (where === 'the page' ? document : at) as ShadowRoot;
      const state = () => ({
        focus: (tree.activeElement as HTMLElement | null)?.dataset.t ?? null,
        marked: [...at.querySelectorAll<HTMLElement>('[data-focused]')].map(
          (each) => each.dataset.t,
        ),
      });
      const set = async (next: Shown) => {
        shown.value = next;
        await nextTick();
        await settle();
      };
      await keyboard.press('F2');
      row('b').focus();
      await settle();
      expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      return { row, state, set };
    };

    it('a focused row that moves keeps focus', async () => {
      const { state, set } = await show();
      for (const keys of [
        ['b', 'c', 'a'],
        ['c', 'a', 'b'],
        ['a', 'b', 'c'],
        ['c', 'b', 'a'],
      ]) {
        await set({ keys });
        expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      }
    });

    it.runIf(name === 'tag-group')(
      'a row whose control has focus takes it as it moves',
      async () => {
        const { row, state, set } = await show();
        row('b').querySelector('button')!.focus();
        await settle();
        await set({ keys: ['c', 'b', 'a'] });
        expect(state()).toEqual({ focus: 'b', marked: ['b'] });
      },
    );

    it('focus that the app takes from a row that moves stays there', async () => {
      const { row, state, set } = await show();
      const isDone = set({ keys: ['b', 'c', 'a'] });
      row('other').focus();
      await isDone;
      expect(state()).toEqual({ focus: 'other', marked: [] });
    });

    it.each([
      ['moves', { keys: ['c', 'b', 'a'] }],
      ['replaces', { keys: ['a', 'b', 'c'], anew: 'b' }],
    ])(
      'a row that the app blurs as it %s it stays without focus',
      async (_how, shown) => {
        for (const isBlurFirst of [true, false]) {
          const { row, state, set } = await show();
          if (isBlurFirst) row('b').blur();
          const isDone = set(shown);
          if (!isBlurFirst) row('b').blur();
          await isDone;
          expect({ isBlurFirst, ...state() }).toEqual({
            isBlurFirst,
            focus: null,
            marked: [],
          });
          app!.unmount();
          document.body.replaceChildren();
        }
      },
    );

    it.each(['elsewhere', 'nowhere'])(
      'a row that was gone comes back without focus, which is %s',
      async (at) => {
        const { row, state, set } = await show();
        await set({ keys: ['a', 'b', 'c'], isHidden: true });
        if (at === 'elsewhere') row('other').focus();
        await set({ keys: ['a', 'b', 'c'] });
        expect(state()).toEqual({
          focus: at === 'elsewhere' ? 'other' : null,
          marked: [],
        });
      },
    );
  });
});
