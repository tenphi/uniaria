/**
 * Rating in React before and as the page becomes interactive (spec, Server HTML):
 * the stars are lit and each radio lies over its star.
 */

import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

import { mergeProps } from './merge-props';
import { useRating } from './rating';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function Stars({ zIndex }: { zIndex?: number }) {
  const rating = useRating({ defaultValue: 2.5, step: 0.5 });
  return (
    <div {...rating.parts.root}>
      <span {...rating.parts.label}>Quality</span>
      {[1, 2, 3].map((star) => (
        <span
          key={star}
          {...rating.getItemProps('star', String(star))}
          className="star"
        >
          {[star - 0.5, star].map((value) => (
            <input
              key={value}
              {...(mergeProps(
                rating.getItemProps('input', String(value)),
                zIndex === undefined ? {} : { style: { zIndex } },
              ) as object)}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

it('has the stars lit and the radios over them in the server HTML', async () => {
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');
  const container = document.createElement('div');
  container.innerHTML =
    '<style>.star { position: relative; display: inline-block; width: 40px; height: 40px }</style><div></div>';
  const host = container.querySelector('div')!;
  host.innerHTML = renderToString(<Stars />);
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
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(host, <Stars />);
  });
  isLaid();
  expect(inputs[4]!.checked).toBe(true);
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

it('keeps a style of the page on a radio through later renders', async () => {
  const container = document.createElement('div');
  container.innerHTML = renderToString(<Stars zIndex={3} />);
  document.body.append(container);
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, <Stars zIndex={3} />);
  });
  for (let render = 0; render < 3; render++) {
    await act(async () => root.render(<Stars zIndex={3} />));
    const { zIndex, position, width } = container.querySelector('input')!.style;
    expect([zIndex, position, width]).toEqual(['3', 'absolute', '50%']);
  }
  await act(async () => root.unmount());
  container.remove();
});
