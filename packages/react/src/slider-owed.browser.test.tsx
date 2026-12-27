/**
 * What one thumb leaves of a change of the other while its app hasn't
 * answered, or has and then thinks again (#699). The scenarios have the plain
 * cases; here the app's answers are given by hand, one by one.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { SliderValue } from '@uniaria/core/slider';

import { useSlider } from './slider';

const asked: SliderValue[] = [];
let setIt: (value: SliderValue) => void;

function Range() {
  const [value, setValue] = useState<SliderValue>([20, 80]);
  setIt = setValue;
  const { parts } = useSlider({
    value,
    onValueChange: (next) => void asked.push(next),
  });
  const style = {
    position: 'absolute',
    left: 'calc(var(--slider-position) - 5px)',
    width: 10,
    height: 20,
  } as const;
  return (
    <div {...parts.root}>
      <div
        {...parts.track}
        style={{ position: 'relative', width: 200, height: 20 }}
      >
        <div {...parts.thumb} style={style}>
          <input {...parts.input} />
        </div>
        <div {...parts.endThumb} style={style}>
          <input {...parts.endInput} />
        </div>
        <i
          style={{
            position: 'absolute',
            pointerEvents: 'none',
            left: 120,
            width: 2,
            height: 20,
          }}
        />
      </div>
    </div>
  );
}

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  asked.length = 0;
  // All of it is within the second, however long the page takes.
  vi.spyOn(Date, 'now').mockReturnValue(Date.now());
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root.render(<Range />));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await releaseInput();
  root.unmount();
  container.remove();
});

const answer = (value: SliderValue) => flushSync(() => setIt(value));
/** Moves a thumb as a screen reader does. */
const move = (thumb: 'Input' | 'EndInput', to: number) => {
  const input = container.querySelector<HTMLInputElement>(
    `[data-element="${thumb}"]`,
  )!;
  input.value = String(to);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return asked.at(-1);
};

it('a value that the app has taken back stays back', () => {
  move('Input', 30);
  answer([30, 80]);
  // Its server refused.
  answer([20, 80]);
  expect(move('EndInput', 60)).toEqual([20, 60]);
});

it('an answer to one step of a thumb leaves the later ones waiting', () => {
  for (const to of [40, 35, 30]) move('Input', to);
  answer([40, 80]);
  expect(move('EndInput', 60)).toEqual([30, 60]);
  answer([35, 80]);
  answer([30, 80]);
  answer([20, 80]);
  expect(move('EndInput', 70)).toEqual([20, 70]);
});

it('Escape on a thumb leaves the other where it was asked to go', async () => {
  move('Input', 30);
  await pointer.down(container.querySelector('[data-element="EndThumb"]')!);
  await pointer.move(container.querySelector('i')!);
  await keyboard.press('Escape');
  await pointer.up();
  expect(asked.at(-1)).toEqual([30, 80]);
  expect(move('EndInput', 70)).toEqual([30, 70]);
});
