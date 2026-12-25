/**
 * Rating's default styles where a screenshot shows nothing: a star above
 * `maxValue` is hidden, though a star has a `display` of its own.
 */

import '@uniaria/elements/rating';

import { expect, it } from 'vitest';

import { mountHtml, page, settle, setUpPage, unmount } from './testing/harness';

setUpPage();

it('shows no star above maxValue', async () => {
  await mountHtml(`<uni-rating max-value="3"><div data-uni="rating">
    ${[1, 2, 3, 4, 5]
      .map(
        (star) => `<span data-element="Star" data-key="${star}"><input
          data-element="Input" data-key="${star}" type="radio"></span>`,
      )
      .join('')}
  </div></uni-rating>`);
  await settle();
  const shown = [
    ...page.container.querySelectorAll('[data-element="Star"]'),
  ].map((star) => getComputedStyle(star).display !== 'none');
  expect(shown).toEqual([true, true, true, false, false]);
  await unmount();
});
