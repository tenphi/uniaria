/**
 * `<uni-one-time-code-field>` whose script comes after the page's first paint,
 * the usual case. A file of its own: the element must not be defined before.
 */

import { expect, it } from 'vitest';

it('covers the slots on a page that was painted before', async () => {
  document.body.innerHTML = `
    <uni-one-time-code-field default-value="482">
      <div data-uni="one-time-code-field">
        <label data-element="Label">Code</label>
        <div data-element="Wrapper" style="position: relative; width: 180px; height: 40px">
          <span data-element="Slot" data-key="0"></span>
          <input data-element="Input" />
        </div>
      </div>
    </uni-one-time-code-field>`;
  const input = document.querySelector('input')!;
  const background = () => getComputedStyle(input).backgroundColor;
  expect(background()).toBe('rgb(255, 255, 255)');
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await import('./one-time-code-field');
  expect(input.style.position).toBe('absolute');
  await expect.poll(background, { timeout: 500 }).toBe('rgba(0, 0, 0, 0)');
  // Held, once it is there: what holds the browser's autofill color back.
  await expect
    .poll(() => getComputedStyle(input).transitionDuration)
    .toBe('100000s');
  expect(background()).toBe('rgba(0, 0, 0, 0)');
  document.body.replaceChildren();
});
