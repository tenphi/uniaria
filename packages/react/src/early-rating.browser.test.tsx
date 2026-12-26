/**
 * A star picked in the server's HTML before React hydrated it, or put back by
 * the browser after Back (#518, #583, #595): kept, and reported once.
 */

import { Activity, StrictMode, useState } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { comeBack } from '../../core/src/dom/restored.fixture';
import type { FormHandle } from './form';
import { useForm } from './form';
import { countStarts, hydrated } from './hydration.fixture';
import { OwnerProvider } from './owner';
import { useRating } from './rating';
import { useTextField } from './text-field';

let root: Root | undefined;
const container = document.createElement('main');

afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.restoreAllMocks();
  container.replaceChildren();
  container.remove();
});

const wait = () => new Promise((resolve) => setTimeout(resolve, 60));

type Props = Parameters<typeof useRating>[0] & object;
function Stars(props: Props) {
  const rating = useRating(props);
  return (
    <div {...rating.parts.root}>
      <span {...rating.parts.label}>Quality</span>
      {[1, 2, 3].map((star) => (
        <span key={star} {...rating.getItemProps('star', String(star))}>
          {(props.step === 0.5 ? [star - 0.5, star] : [star]).map((value) => (
            <input
              key={value}
              {...rating.getItemProps('input', String(value))}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

const radio = (value: number) =>
  container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
const checked = () =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    .filter((input) => input.checked)
    .map((input) => Number(input.value));

/** How a star comes to be picked with nobody listening. */
const ways = {
  async early(app: ReactElement, pick: () => void) {
    const page = countStarts(app);
    container.innerHTML = renderToString(page);
    document.body.append(container);
    pick();
    root = hydrateRoot(container, page);
    await hydrated(page);
    await wait();
  },
  async 'after Back, hydrated'(app: ReactElement, pick: () => void) {
    const restore = comeBack();
    const page = countStarts(app);
    container.innerHTML = renderToString(page);
    document.body.append(container);
    root = hydrateRoot(container, page);
    await hydrated(page);
    await wait();
    await restore(pick);
    await wait();
  },
  async 'after Back, rendered'(app: ReactElement, pick: () => void) {
    const restore = comeBack();
    document.body.append(container);
    const page = countStarts(app);
    root = createRoot(container);
    root.render(page);
    await hydrated(page);
    await wait();
    await restore(pick);
    await wait();
  },
};

describe.each(Object.entries(ways))('a star picked %s', (_way, show) => {
  describe.each([false, true])('in StrictMode: %s', (isStrict) => {
    const wrap = (app: ReactElement) =>
      isStrict ? <StrictMode>{app}</StrictMode> : app;

    it.each<[string, Props, number]>([
      ['no rating yet', {}, 2],
      ['a default before it', { defaultValue: 1 }, 3],
      ['a default after it', { defaultValue: 3 }, 1],
      ['half stars', { defaultValue: 3, step: 0.5 }, 1.5],
    ])('replaces %s', async (_name, props, value) => {
      const onValueChange = vi.fn();
      await show(
        wrap(<Stars {...props} onValueChange={onValueChange} />),
        () => (radio(value).checked = true),
      );
      expect(checked()).toEqual([value]);
      expect(onValueChange.mock.calls.map(([next]) => next)).toEqual([value]);
    });

    it('goes back where its owner refuses it', async () => {
      const onValueChange = vi.fn();
      await show(
        wrap(<Stars value={1} onValueChange={onValueChange} />),
        () => (radio(3).checked = true),
      );
      expect(checked()).toEqual([1]);
      expect(onValueChange).toHaveBeenCalledOnce();
    });

    it('goes back in a disabled rating', async () => {
      const onValueChange = vi.fn();
      await show(
        wrap(<Stars defaultValue={1} isDisabled {...{ onValueChange }} />),
        () => (radio(3).checked = true),
      );
      expect(checked()).toEqual([1]);
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('is kept with the text of the same state object', async () => {
      let held: unknown;
      const calls: string[] = [];
      function Name(props: {
        value: string;
        onValueChange(value: string): void;
      }) {
        const { parts } = useTextField(props);
        return (
          <div {...parts.root}>
            <label {...parts.label}>Name</label>
            <input {...parts.input} type="text" />
          </div>
        );
      }
      function Review() {
        const [form, setForm] = useState<{
          stars: number | null;
          name: string;
          more: number | null;
        }>({ stars: null, name: '', more: 1 });
        held = form;
        const set = (name: string) => (value: unknown) => {
          calls.push(name);
          setForm({ ...form, [name]: value });
        };
        return (
          <>
            <Stars value={form.stars} onValueChange={set('stars')} />
            <Name value={form.name} onValueChange={set('name')} />
            <Stars value={form.more} onValueChange={set('more')} />
          </>
        );
      }
      await show(wrap(<Review />), () => {
        radio(2).checked = true;
        container.querySelector<HTMLInputElement>('[type="text"]')!.value =
          'Ann';
        [
          ...container.querySelectorAll<HTMLInputElement>('input[value="3"]'),
        ][1]!.checked = true;
      });
      expect(held).toEqual({ stars: 2, name: 'Ann', more: 3 });
      expect(calls).toEqual(['stars', 'name', 'more']);
      expect(checked()).toEqual([2, 3]);
    });

    it.each<[string, Props]>([
      ['no default', {}],
      ['a default of its own', { defaultValue: 3 }],
    ])('is the value of a Form, with %s', async (_name, props) => {
      let form!: FormHandle;
      function App() {
        form = useForm({});
        return (
          <OwnerProvider owner={form}>
            <form {...form.parts.root}>
              <Stars name="stars" {...props} />
            </form>
          </OwnerProvider>
        );
      }
      await show(wrap(<App />), () => (radio(2).checked = true));
      expect(form.instance.getState().values).toEqual({ stars: 2 });
      expect(checked()).toEqual([2]);
      expect(
        new FormData(container.querySelector('form')!).getAll('stars'),
      ).toEqual(['2']);
    });
  });
});

// A mouse that rests there, focus or a render makes the rating write its old
// value over the star before it is read (seen on CI's WebKit).
it.each<[string, Props, number[]]>([
  ['no rating yet', {}, [2]],
  ['a default', { defaultValue: 3 }, [2]],
  ['an owner that refuses', { value: 1 }, [1]],
])('a star after Back outlasts a hover: %s', async (_name, props, stars) => {
  const onValueChange = vi.fn();
  const restore = comeBack();
  document.body.append(container);
  root = createRoot(container);
  flushSync(() =>
    root!.render(<Stars {...props} onValueChange={onValueChange} />),
  );
  await wait();
  await restore(
    () => (radio(2).checked = true),
    () => {
      radio(1).dispatchEvent(
        new PointerEvent('pointerover', {
          bubbles: true,
          pointerType: 'mouse',
        }),
      );
      // The rating has written its own value again.
      expect(checked()).not.toEqual([2]);
    },
  );
  await wait();
  expect(onValueChange.mock.calls.map(([next]) => next)).toEqual([2]);
  expect(checked()).toEqual(stars);
});

it('a star picked early is asked for once, however often the page is hidden', async () => {
  const onValueChange = vi.fn();
  let show!: (isShown: boolean) => void;
  function App() {
    const [isShown, setShown] = useState(true);
    show = setShown;
    return (
      <Activity mode={isShown ? 'visible' : 'hidden'}>
        <Stars defaultValue={1} onValueChange={onValueChange} />
      </Activity>
    );
  }
  await ways.early(<App />, () => (radio(3).checked = true));
  for (const isShown of [false, true, false, true]) {
    show(isShown);
    await wait();
  }
  expect(checked()).toEqual([3]);
  expect(onValueChange).toHaveBeenCalledOnce();
});
