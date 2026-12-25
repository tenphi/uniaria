/**
 * Rating in Vue before and as the page becomes interactive (spec, Server HTML):
 * the stars are lit and each radio lies over its star.
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';
import {
  createApp,
  createSSRApp,
  defineComponent,
  h,
  mergeProps,
  nextTick,
} from 'vue';
import { renderToString } from 'vue/server-renderer';

import { useRating, useRatingState } from './rating';

afterEach(releaseInput);

const Stars = defineComponent(() => {
  const rating = useRating({ defaultValue: 2.5, step: 0.5 });
  return () =>
    h('div', rating.parts.root, [
      h('span', rating.parts.label, 'Quality'),
      ...[1, 2, 3].map((star) =>
        h(
          'span',
          mergeProps(
            { key: star, class: 'star' },
            rating.getItemProps('star', String(star)),
          ),
          [star - 0.5, star].map((value) =>
            h('input', {
              key: value,
              ...rating.getItemProps('input', String(value)),
            }),
          ),
        ),
      ),
    ]);
});

it('has the stars lit and the radios over them in the server HTML', async () => {
  const warn = vi.spyOn(console, 'warn');
  const container = document.createElement('div');
  container.innerHTML =
    '<style>.star { position: relative; display: inline-block; width: 40px; height: 40px }</style><div></div>';
  const host = container.querySelector('div')!;
  host.innerHTML = await renderToString(createSSRApp(Stars));
  document.body.append(container);
  const stars = Array.from(host.querySelectorAll<HTMLElement>('.star'));
  const inputs = Array.from(host.querySelectorAll('input'));
  const isLaid = () => {
    expect(
      stars.map((star) => star.style.getPropertyValue('--rating-fill')),
    ).toEqual(['1', '1', '0.5']);
    const [star, second] = [stars[1]!, inputs[3]!].map((element) =>
      element.getBoundingClientRect(),
    );
    expect(second!.left).toBe(star!.left + 20);
    expect(second!.width).toBe(20);
    expect(second!.height).toBe(40);
    expect(inputs[3]!.style.opacity).toBe('0');
  };
  isLaid();
  // An earlier test's mouse may rest on a star, and would preview it (#505).
  await pointer.moveOutside(host);
  const app = createSSRApp(Stars);
  app.mount(host);
  isLaid();
  expect(inputs[4]!.checked).toBe(true);
  expect(warn).not.toHaveBeenCalled();
  app.unmount();
  container.remove();
  vi.restoreAllMocks();
});

it('goes from one star to the next with one render of what reads it', async () => {
  const seen: (number | null)[] = [];
  const app = createApp(
    defineComponent(() => {
      const rating = useRating();
      const preview = useRatingState(rating, (state) => state.previewValue);
      const Word = defineComponent(() => () => {
        seen.push(preview.value);
        return h('p', String(preview.value));
      });
      return () =>
        h('div', rating.parts.root, [
          ...[1, 2, 3, 4].map((star) =>
            h('span', rating.getItemProps('star', String(star)), [
              h('input', rating.getItemProps('input', String(star))),
            ]),
          ),
          h(Word),
        ]);
    }),
  );
  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);
  const [, , third, fourth] = container.querySelectorAll('input');
  const go = async (
    target: Element,
    type: string,
    relatedTarget: Element | null,
  ) => {
    target.dispatchEvent(
      new PointerEvent(type, { pointerType: 'mouse', relatedTarget }),
    );
    await nextTick();
  };
  await go(third!, 'pointerenter', null);
  seen.length = 0;
  await go(third!, 'pointerleave', fourth!);
  await go(fourth!, 'pointerenter', third!);
  expect(seen).toEqual([4]);
  await go(fourth!, 'pointerleave', container);
  expect(seen).toEqual([4, null]);
  app.unmount();
  container.remove();
});
