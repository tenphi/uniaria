/** A press on the track, taken back by a slider without a value (#640). */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './slider';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

it('Escape puts a slider without a value back', async () => {
  document.body.innerHTML = `<uni-slider><div data-uni="slider">
    <div data-element="Track" style="position: relative; width: 200px; height: 20px">
      <div data-element="Thumb"><input data-element="Input" type="range" aria-label="Volume"></div>
      <i style="position: absolute; left: 149px; width: 2px; height: 20px"></i>
    </div></div></uni-slider>`;
  const asked: unknown[] = [];
  document.addEventListener('valuechange', (event) =>
    asked.push((event as CustomEvent).detail),
  );
  const input = document.querySelector('input')!;
  await expect.poll(() => input.value).toBe('0');
  await pointer.down(document.querySelector('i')!);
  expect(input.value).toBe('75');
  await keyboard.press('Escape');
  await pointer.up();
  expect(input.value).toBe('0');
  expect(asked).toEqual([75, 0]);
});
