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
  KeepAlive,
  ref,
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

it('shows the value of another item, kept alive, and reports nothing', async () => {
  const ratings = ref<Record<string, number | null>>({ a: null, b: 2 });
  const id = ref('a');
  const isShown = ref(true);
  const reports: unknown[] = [];
  const Item = defineComponent({
    props: { id: { type: String, required: true } },
    setup(props) {
      const rating = useRating(() => ({
        value: ratings.value[props.id]!,
        onValueChange: (value: number | null) => {
          reports.push([props.id, value]);
          ratings.value[props.id] = value;
        },
      }));
      return () =>
        h(
          'div',
          rating.parts.root,
          [1, 2, 3, 4].map((star) =>
            h('span', rating.getItemProps('star', String(star)), [
              h('input', rating.getItemProps('input', String(star))),
            ]),
          ),
        );
    },
  });
  const app = createApp(
    defineComponent(
      () => () =>
        h(KeepAlive, () => (isShown.value ? h(Item, { id: id.value }) : null)),
    ),
  );
  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);
  await nextTick();
  container.querySelectorAll('input')[3]!.click();
  await nextTick();
  isShown.value = false;
  await nextTick();
  id.value = 'b';
  isShown.value = true;
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(reports).toEqual([['a', 4]]);
  expect(ratings.value).toEqual({ a: 4, b: 2 });
  expect(
    [...container.querySelectorAll('input')].map((input) => input.checked),
  ).toEqual([false, true, false, false]);
  app.unmount();
  container.remove();
});

it('a star picked before hydration is asked for once, kept alive too', async () => {
  const ratings = ref<{ a: number | null; b: number | null }>({
    a: 1,
    b: null,
  });
  const isShown = ref(true);
  const reports: unknown[] = [];
  const One = defineComponent({
    props: { name: { type: String as () => 'a' | 'b', required: true } },
    setup(props) {
      const rating = useRating(() => ({
        step: 0.5 as const,
        value: ratings.value[props.name],
        onValueChange: (value: number | null) => {
          reports.push([props.name, value]);
          ratings.value = { ...ratings.value, [props.name]: value };
        },
      }));
      return () =>
        h(
          'div',
          rating.parts.root,
          [1, 2, 3].map((star) =>
            h(
              'span',
              rating.getItemProps('star', String(star)),
              [star - 0.5, star].map((value) =>
                h('input', rating.getItemProps('input', String(value))),
              ),
            ),
          ),
        );
    },
  });
  const Both = defineComponent(
    () => () => h('div', [h(One, { name: 'a' }), h(One, { name: 'b' })]),
  );
  const Root = defineComponent(
    () => () => h(KeepAlive, () => (isShown.value ? h(Both) : null)),
  );
  const container = document.createElement('div');
  container.innerHTML = await renderToString(createSSRApp(Root));
  document.body.append(container);
  const inputs = [...container.querySelectorAll('input')];
  inputs[4]!.checked = true;
  inputs[8]!.checked = true;
  const app = createSSRApp(Root);
  app.mount(container);
  const wait = () => new Promise((resolve) => setTimeout(resolve, 50));
  await wait();
  for (const shown of [false, true]) {
    isShown.value = shown;
    await wait();
  }
  expect(reports).toEqual([
    ['a', 2.5],
    ['b', 1.5],
  ]);
  expect(ratings.value).toEqual({ a: 2.5, b: 1.5 });
  expect(
    inputs.filter((input) => input.checked).map((input) => input.value),
  ).toEqual(['2.5', '1.5']);
  app.unmount();
  container.remove();
});
