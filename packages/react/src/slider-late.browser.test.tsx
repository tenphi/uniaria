/**
 * What a Slider asks its owner for (#640, #646): a change taken back while the
 * owner hasn't answered yet, and the value a drag started from.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SliderValue } from '@uniaria/core/slider';

import { useSlider } from './slider';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const asked: SliderValue[] = [];
const commits: SliderValue[] = [];
const LATE = 80;

interface OwnedProps {
  readonly first: SliderValue;
  readonly step?: number;
  /** When it answers; never without. */
  readonly delay?: number | undefined;
  readonly answer?: (value: SliderValue) => SliderValue;
}

function Owned({ first, step = 1, delay, answer = (v) => v }: OwnedProps) {
  const [value, setValue] = useState(first);
  const { parts } = useSlider({
    value,
    step,
    onValueChange(next) {
      asked.push(next);
      if (delay === 0) setValue(answer(next));
      else if (delay) setTimeout(() => setValue(answer(next)), delay);
    },
    onValueCommit: (next) => commits.push(next),
  });
  return (
    <div {...parts.root}>
      <div
        {...parts.track}
        style={{ position: 'relative', width: 200, height: 20 }}
      >
        <div
          {...parts.thumb}
          style={{
            position: 'absolute',
            left: 'calc(var(--slider-position) - 5px)',
            width: 10,
            height: 20,
          }}
        >
          <input {...parts.input} aria-label="Volume" />
        </div>
        <i
          style={{ position: 'absolute', left: 149, width: 2, height: 20 }}
          data-at="75"
        />
      </div>
    </div>
  );
}

const input = () => container.querySelector('input')!;
const at75 = () => container.querySelector('[data-at]')!;
const show = async (props: OwnedProps) => {
  asked.length = 0;
  commits.length = 0;
  flushSync(() =>
    root.render(
      <StrictMode>
        <Owned {...props} />
      </StrictMode>,
    ),
  );
  await wait(10);
};

describe.each([
  ['at once', 0],
  ['late', LATE],
])('an owner that answers %s', (_name, delay) => {
  it('Escape takes a press on the track back', async () => {
    await show({ first: 20, delay });
    await pointer.down(at75());
    await keyboard.press('Escape');
    await keyboard.press('Escape');
    await pointer.up();
    await wait(LATE * 2);
    expect(asked).toEqual([75, 20]);
    expect(input().value).toBe('20');
    expect(commits).toEqual([]);
  });

  it('End and Home end where they began', async () => {
    await show({ first: 0, delay });
    input().focus();
    await keyboard.press('End');
    await keyboard.press('Home');
    await wait(LATE * 2);
    expect(asked).toEqual([100, 0]);
    expect(input().value).toBe('0');
  });

  it('Home at the start reports nothing', async () => {
    await show({ first: 0, delay });
    input().focus();
    await keyboard.press('Home');
    await wait(LATE * 2);
    expect(asked).toEqual([]);
  });

  it.each([
    [37.5, 1],
    [33, 10],
  ])('Escape gives %d back, with a step of %d', async (first, step) => {
    await show({ first, step, delay });
    await pointer.down(at75());
    await wait(LATE * 2);
    await keyboard.press('Escape');
    await wait(LATE * 2);
    expect(asked.at(-1)).toBe(first);
    expect(asked).toHaveLength(2);
    expect(commits).toEqual([]);
  });
});

it('an owner that refuses hears of a change back once', async () => {
  await show({ first: 20 });
  await pointer.down(at75());
  for (let time = 0; time < 3; time++) await keyboard.press('Escape');
  await pointer.up();
  expect(asked).toEqual([75, 20]);
  await pointer.down(at75());
  await keyboard.press('Escape');
  await pointer.up();
  expect(asked).toEqual([75, 20, 75, 20]);
});

it('an owner that answers with another value has answered', async () => {
  await show({ first: 20, delay: 0, answer: () => 0 });
  input().focus();
  await keyboard.press('ArrowRight');
  await keyboard.press('Home');
  await keyboard.press('Home');
  expect(asked).toEqual([21]);
});

describe.each([
  ['none', undefined],
  // From an attribute: no number.
  ['a text', '20' as unknown as SliderValue],
])('a slider with this default: %s', (_name, defaultValue) => {
  const takeBack: [string, () => Promise<void>][] = [
    ['Escape', () => keyboard.press('Escape')],
    [
      'the window losing focus',
      async () => {
        window.dispatchEvent(new Event('blur'));
        await wait(10);
      },
    ],
  ];
  it.each(takeBack)('%s takes a press on the track back', async (_by, act) => {
    asked.length = 0;
    function Own() {
      const { parts } = useSlider({
        defaultValue,
        onValueChange: (next) => asked.push(next),
      });
      return (
        <div {...parts.root}>
          <div
            {...parts.track}
            style={{ position: 'relative', width: 200, height: 20 }}
          >
            <div {...parts.thumb}>
              <input {...parts.input} aria-label="Volume" />
            </div>
            <i
              style={{ position: 'absolute', left: 149, width: 2, height: 20 }}
              data-at="75"
            />
          </div>
        </div>
      );
    }
    flushSync(() => root.render(<Own />));
    const before = input().value;
    await pointer.down(at75());
    expect(input().value).toBe('75');
    await act();
    await pointer.up();
    expect(input().value).toBe(before);
    expect(asked).toEqual([75, Number(before)]);
  });
});

it('getValueText is asked for the thumbs there are', () => {
  const stops = [{ name: 'Start' }, { name: 'End' }];
  function Stops({ value }: { readonly value: SliderValue }) {
    const { parts } = useSlider({
      value,
      getValueText: (_value, { index }) =>
        stops.slice(0, [value].flat().length)[index]!.name,
    });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Stop" />
      </div>
    );
  }
  const text = () => input().getAttribute('aria-valuetext');
  flushSync(() => root.render(<Stops value={[20, 80]} />));
  expect(text()).toBe('Start');
  flushSync(() => root.render(<Stops value={20} />));
  expect(text()).toBe('Start');
});

it('getValueText writes the value text and the output', async () => {
  function Hue({ value }: { readonly value: SliderValue }) {
    const { parts } = useSlider({
      value,
      maxValue: 359,
      getValueText: (hue, { formatted, index }) =>
        `${formatted}°, ${hue < 180 ? 'warm' : 'cold'} ${index}`,
    });
    const inputs = [parts.input, parts.endInput];
    return (
      <div {...parts.root}>
        <output {...parts.output} />
        {inputs.slice(0, [value].flat().length).map((props, index) => (
          <input key={index} {...props} aria-label="Hue" />
        ))}
      </div>
    );
  }
  const texts = () =>
    [...container.querySelectorAll('input')].map((each) =>
      each.getAttribute('aria-valuetext'),
    );
  flushSync(() => root.render(<Hue value={20} />));
  expect(texts()).toEqual(['20°, warm 0']);
  expect(container.querySelector('output')!.textContent).toBe('20°, warm 0');
  flushSync(() => root.render(<Hue value={[20, 200]} />));
  expect(texts()).toEqual(['20°, warm 0', '200°, cold 1']);
  expect(container.querySelector('output')!.textContent).toBe(
    '20°, warm 0 – 200°, cold 1',
  );
});
