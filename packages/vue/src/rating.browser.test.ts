/**
 * Rating in Vue before and as the page becomes interactive (spec, Server HTML):
 * the stars are lit and each radio lies over its star.
 */

import { expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, mergeProps } from 'vue';
import { renderToString } from 'vue/server-renderer';

import { useRating } from './rating';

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
  const app = createSSRApp(Stars);
  app.mount(host);
  isLaid();
  expect(inputs[4]!.checked).toBe(true);
  expect(warn).not.toHaveBeenCalled();
  app.unmount();
  container.remove();
  vi.restoreAllMocks();
});
