/**
 * Rating in React before and as the page becomes interactive (spec, Server HTML):
 * the stars are lit and each radio lies over its star.
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { act, Activity, startTransition, StrictMode, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mergeProps } from './merge-props';
import { useRating } from './rating';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(releaseInput);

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
  // An earlier test's mouse may rest on a star, and would preview it (#505).
  await pointer.moveOutside(host);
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
    expect([zIndex, position, width]).toEqual([
      '3',
      'absolute',
      'var(--rating-input-width)',
    ]);
  }
  await act(async () => root.unmount());
  container.remove();
});

/** Renders `node`, and returns its container. */
async function show(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(node));
  return {
    container,
    end: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

function Voted({ save }: { save: (take: () => void) => void }) {
  const [value, setValue] = useState<number | null>(3);
  const [isDone, setIsDone] = useState(false);
  const rating = useRating({
    value,
    isReadOnly: isDone,
    onValueChange: (next) => {
      save(() => setValue(next));
      if (next === 1) setIsDone(true);
    },
  });
  return (
    <div {...rating.parts.root} aria-label="Food">
      {[1, 2, 3].map((star) => (
        <span key={star} {...rating.getItemProps('star', String(star))}>
          <input {...rating.getItemProps('input', String(star))} />
        </span>
      ))}
      <button {...rating.parts.clear}>×</button>
    </div>
  );
}

it.each([
  ['in a transition', (take: () => void) => startTransition(take)],
  ['once it is saved', (take: () => void) => void setTimeout(take, 120)],
])('says that the rating is gone, taken %s', async (_name, save) => {
  const { container, end } = await show(<Voted save={save} />);
  const input = container.querySelectorAll('input')[2]!;
  await act(async () => {
    input.focus();
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  await expect
    .poll(() => document.body.textContent, { timeout: 2000 })
    .toContain('No rating');
  await end();
});

it('has no focused star once it is read-only', async () => {
  const { container, end } = await show(<Voted save={(take) => take()} />);
  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    input.click();
  });
  expect(input.disabled).toBe(true);
  expect(container.querySelectorAll('[data-focused]')).toHaveLength(0);
  expect(container.querySelector('[role="img"]')).not.toBeNull();
  await end();
});

it.each(['before', 'after'])(
  'has the name of the page again, written %s the parts',
  async (place) => {
    function Named({ isDone, name }: { isDone: boolean; name: string }) {
      const rating = useRating({ defaultValue: 2, isReadOnly: isDone });
      const own = { 'aria-label': name };
      return (
        <div
          {...(place === 'before' ? own : {})}
          {...rating.parts.root}
          {...(place === 'after' && !isDone ? own : {})}
        >
          {[1, 2, 3].map((star) => (
            <span key={star} {...rating.getItemProps('star', String(star))}>
              <input {...rating.getItemProps('input', String(star))} />
            </span>
          ))}
        </div>
      );
    }
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const label = async (isDone: boolean, name: string) => {
      await act(async () => root.render(<Named isDone={isDone} name={name} />));
      return container.firstElementChild!.getAttribute('aria-label');
    };
    expect(await label(true, 'Food')).toBe(
      '2 out of 3 stars'.replace('3', '5'),
    );
    expect(await label(false, 'Food')).toBe('Food');
    expect(await label(true, 'Food')).toBe('2 out of 5 stars');
    expect(await label(false, 'Food')).toBe('Food');
    if (place === 'after') {
      expect(await label(false, 'Drinks')).toBe('Drinks');
    }
    await act(async () => root.unmount());
    container.remove();
  },
);

describe('the name of the page after a stop and a start', () => {
  function Reviewed({ isDone }: { isDone: boolean }) {
    const rating = useRating({ defaultValue: 2, isReadOnly: isDone });
    return (
      <div {...rating.parts.root} aria-label={isDone ? undefined : 'Food'}>
        <span {...rating.getItemProps('star', '1')}>
          <input {...rating.getItemProps('input', '1')} />
        </span>
      </div>
    );
  }
  function Food({ isDone }: { isDone: boolean }) {
    const rating = useRating({ defaultValue: 2, isReadOnly: isDone });
    return (
      <div {...rating.parts.root} aria-label="Food">
        <span {...rating.getItemProps('star', '1')}>
          <input {...rating.getItemProps('input', '1')} />
        </span>
      </div>
    );
  }
  const show = async (steps: readonly React.ReactNode[]) => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    for (const step of steps) await act(async () => root.render(step));
    const name = container.querySelector('div')!.getAttribute('aria-label');
    await act(async () => root.unmount());
    container.remove();
    return name;
  };
  const strict = (isDone: boolean) => (
    <StrictMode>
      <Food isDone={isDone} />
    </StrictMode>
  );
  const activity = (isDone: boolean, mode: 'hidden' | 'visible') => (
    <Activity mode={mode}>
      <Food isDone={isDone} />
    </Activity>
  );

  it('is there in StrictMode, read-only from the start', async () => {
    expect(await show([strict(true), strict(false)])).toBe('Food');
  });

  it('is there in an Activity that was hidden before or after the change', async () => {
    expect(
      await show([
        activity(true, 'visible'),
        activity(false, 'visible'),
        activity(false, 'hidden'),
        activity(false, 'visible'),
      ]),
    ).toBe('Food');
    expect(
      await show([
        activity(true, 'visible'),
        activity(true, 'hidden'),
        activity(true, 'visible'),
        activity(false, 'visible'),
      ]),
    ).toBe('Food');
  });

  it('is there if it is written only while the rating can be changed', async () => {
    const page = (isDone: boolean) => (
      <StrictMode>
        <Reviewed isDone={isDone} />
      </StrictMode>
    );
    expect(await show([page(true), page(false)])).toBe('Food');
  });
});
