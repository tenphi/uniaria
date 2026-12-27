/**
 * What a Slider commits when its owner answers later than the gesture ends
 * (#671): the last value it asked for, in the end. The scenarios have each
 * order of answers; here an app answers after a time.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  vi.restoreAllMocks();
  await releaseInput();
  root.unmount();
  container.remove();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const asked: SliderValue[] = [];
const commits: SliderValue[] = [];
const answers: (() => void)[] = [];

/** Sets the value as the app itself. */
let setIt: (value: SliderValue) => void;
/** The next answer disables the slider too, as while it saves. */
let isDisabledOnce = false;

type Answer = (value: SliderValue) => SliderValue | undefined;
interface OwnedProps {
  readonly first: number;
  /** Milliseconds, none for an answer at once, or when `answers` are run. */
  readonly delay: number | null | 'by hand';
  readonly answer?: Answer;
  readonly isCanceling?: boolean;
}

function Owned({
  first,
  delay,
  answer = (v) => v,
  isCanceling = false,
}: OwnedProps) {
  const [value, setValue] = useState<SliderValue>(first);
  setIt = setValue;
  const [isDisabled, setDisabled] = useState(false);
  const { parts } = useSlider({
    value,
    isDisabled,
    onValueChange(next, change) {
      asked.push(next);
      if (isCanceling) return change.cancel();
      const given = answer(next);
      if (given === undefined) return;
      if (isDisabledOnce) setDisabled(true);
      if (delay === null) setValue(given);
      else if (delay === 'by hand') answers.push(() => setValue(given));
      else setTimeout(() => setValue(given), delay);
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
        {[30, 50, 55, 60, 75].map((at) => (
          <i
            key={at}
            data-at={at}
            style={{
              position: 'absolute',
              pointerEvents: 'none',
              left: at * 2 - 1,
              width: 2,
              height: 20,
            }}
          />
        ))}
      </div>
    </div>
  );
}

const input = () => container.querySelector('input')!;
const at = (value: number) => container.querySelector(`[data-at="${value}"]`)!;
const show = async (props: OwnedProps) => {
  asked.length = 0;
  commits.length = 0;
  answers.length = 0;
  isDisabledOnce = false;
  flushSync(() => root.render(<Owned {...props} />));
  await wait(10);
};
const settled = () => wait(200);
/** React renders a move's answer in a task after it. */
const isShown = (value: number) =>
  expect.poll(() => input().value).toBe(String(value));

describe.each([
  ['at once', null],
  ['in the next task', 0],
  ['after 30 ms', 30],
  ['after 80 ms', 80],
])('an owner that answers %s', (_name, delay) => {
  it('a press', async () => {
    await show({ first: 20, delay });
    await pointer.down(at(75));
    await pointer.up();
    await settled();
    expect([input().value, commits]).toEqual(['75', [75]]);
  });

  it('a drag of several steps', async () => {
    await show({ first: 30, delay });
    await pointer.down(at(30));
    for (const step of [50, 55, 60]) await pointer.move(at(step));
    if (delay === null) await isShown(60);
    await pointer.up();
    await settled();
    // Before it, what the drag had reached at its end.
    expect([input().value, commits.at(-1)]).toEqual(['60', 60]);
    expect(commits.length).toBeLessThanOrEqual(delay === null ? 1 : 2);
  });

  it('a key', async () => {
    await show({ first: 60, delay });
    input().focus();
    await keyboard.press('ArrowRight');
    await settled();
    expect([input().value, commits]).toEqual(['61', [61]]);
  });

  // No owner that is late as well: nothing tells that no more will come.
  it.runIf(delay === null)('a drag past a limit of the owner', async () => {
    await show({ first: 30, delay, answer: (v) => Math.min(Number(v), 55) });
    await pointer.down(at(30));
    for (const step of [50, 55, 60]) await pointer.move(at(step));
    await isShown(55);
    await pointer.up();
    await settled();
    expect([input().value, commits]).toEqual(['55', [55]]);
  });
});

it('a change that is canceled commits nothing, also once the app makes it', async () => {
  await show({ first: 20, delay: null, isCanceling: true });
  await pointer.down(at(75));
  await pointer.up();
  flushSync(() => setIt(75));
  expect([asked, input().value, commits]).toEqual([[75], '75', []]);
});

it('Escape goes back past a passing value, to the one asked for last', async () => {
  // It counts for a second, which a stalled page may take.
  vi.spyOn(Date, 'now').mockReturnValue(Date.now());
  await show({ first: 20, delay: 'by hand' });
  for (const each of [75, 30]) {
    await pointer.down(at(each));
    await pointer.up();
  }
  flushSync(answers.shift()!);
  expect([input().value, commits]).toEqual(['75', []]);
  await pointer.down(at(55));
  await keyboard.press('Escape');
  await pointer.up();
  expect(asked).toEqual([75, 30, 55, 30]);
  for (const answer of answers) flushSync(answer);
  expect([input().value, commits]).toEqual(['30', [30]]);
});

describe("a screen reader's changes", () => {
  /** Made up, so that nothing lies between two of them but a render. */
  const adjust = async (to: number) => {
    input().value = String(to);
    input().dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  };

  it('past a limit of the owner commit the limit, once', async () => {
    await show({ first: 20, delay: null, answer: (v) => Math.min(+v, 55) });
    for (const to of [82, 90, 70]) await adjust(to);
    await wait(20);
    expect([asked, input().value, commits]).toEqual([[82, 90, 70], '55', [55]]);
  });

  it('each commit once and in order, ten in a row', async () => {
    await show({ first: 20, delay: null });
    const steps = Array.from({ length: 10 }, (_, index) => 21 + index);
    for (const to of steps) await adjust(to);
    await wait(20);
    expect([asked, commits]).toEqual([steps, steps]);
  });

  it('commit an answer that disables the slider as well', async () => {
    await show({ first: 20, delay: null, answer: (v) => Math.min(+v, 55) });
    isDisabledOnce = true;
    await adjust(82);
    expect([input().disabled, commits]).toEqual([true, [55]]);
  });

  it('commit nothing once the slider is gone', async () => {
    await show({ first: 20, delay: 30, answer: (v) => Math.min(+v, 55) });
    await adjust(82);
    flushSync(() => root.render(null));
    await wait(150);
    expect([asked, commits]).toEqual([[82], []]);
  });
});
