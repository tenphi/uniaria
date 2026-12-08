/**
 * NumberInput's scrub area in a design system's own layout, in Vue: a scrub
 * renders nothing but what reads `isScrubbing`. NumberField's suite covers
 * the scrub area's behavior; this covers NumberInput on its own.
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import type { App, VNodeChild } from 'vue';
import { createApp, defineComponent, h } from 'vue';
import { afterEach, expect, it } from 'vitest';

import type { NumberInputHandle } from './number-input';
import { useNumberInput, useNumberInputState } from './number-input';

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

let app: App | undefined;

function render(root: () => VNodeChild): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp({ render: root });
  app.mount(container);
  return container;
}

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  Reflect.deleteProperty(window, FALLBACKS);
  document.body.replaceChildren();
});

const q = (container: HTMLElement, selector: string) =>
  container.querySelector<HTMLElement>(selector)!;

it('scrubs from a scrub area in the layout, rendering only what reads isScrubbing', async () => {
  // The pointer stays unlocked, so the page's pointer moves are the drag's.
  Reflect.set(window, FALLBACKS, { pointerLock: false });
  const changes: (number | null)[] = [];
  let renders = 0;
  let badgeRenders = 0;
  const Badge = defineComponent(
    (props: { ui: NumberInputHandle }) => {
      const isScrubbing = useNumberInputState(
        props.ui,
        (state) => state.isScrubbing,
      );
      return () => {
        badgeRenders++;
        return h('output', isScrubbing.value ? 'scrubbing' : 'idle');
      };
    },
    { props: ['ui'] },
  );
  const Size = defineComponent(() => {
    const ui = useNumberInput({
      defaultValue: 50,
      locale: 'en-US',
      labelledBy: 'size-label',
      onValueChange: (value: number | null) => changes.push(value),
    });
    return () => {
      renders++;
      return h('div', [
        h(
          'span',
          {
            ...ui.parts.scrubArea,
            id: 'size-label',
            class: 'area',
            style:
              'position: fixed; left: 100px; top: 200px; width: 40px; height: 20px',
          },
          'Size',
        ),
        h('div', ui.parts.root, [h('input', ui.parts.input)]),
        h(Badge, { ui }),
        h('span', {
          class: 'mark',
          style:
            'position: fixed; left: 129px; top: 209px; width: 2px; height: 2px; pointer-events: none',
        }),
      ]);
    };
  });
  const container = render(() => h(Size));
  const input = q(container, 'input') as HTMLInputElement;
  const area = q(container, '.area');
  expect(area.getAttribute('data-orientation')).toBe('horizontal');
  renders = 0;
  badgeRenders = 0;
  await pointer.down(area);
  await pointer.move(q(container, '.mark'));
  await expect.poll(() => input.value).toBe('55');
  expect(area.hasAttribute('data-scrubbing')).toBe(true);
  await expect.poll(() => q(container, 'output').textContent).toBe('scrubbing');
  await pointer.up();
  await expect.poll(() => q(container, 'output').textContent).toBe('idle');
  // The page's move may come in steps, each one change.
  expect(changes.at(-1)).toBe(55);
  expect(renders).toBe(0);
  expect(badgeRenders).toBe(2);
});
