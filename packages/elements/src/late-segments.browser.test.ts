/**
 * A page that answers a date while its element is out of the document (#717):
 * back in it, the element shows the page's date, not what was typed.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './date-field';
import type { UniDateFieldElement } from './date-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

it('a date that comes while the field is away shows once it is back', async () => {
  document.body.innerHTML = `<uni-date-field locale="en-US">
    <div data-uni="date-field"><div data-element="Wrapper">
      <input data-element="Segment" data-key="0">
      <input data-element="Segment" data-key="1">
      <input data-element="Segment" data-key="2">
    </div></div></uni-date-field>`;
  const host = document.querySelector<UniDateFieldElement>('uni-date-field')!;
  host.value = '2026-04-05';
  const asked: unknown[] = [];
  host.addEventListener('valuechange', (event) => {
    asked.push((event as CustomEvent).detail);
  });
  const segments = [...host.querySelectorAll('input')];
  await expect.poll(() => segments[0]!.value).toBe('04');
  segments[0]!.focus();
  for (const key of '927') await keyboard.press(key);
  expect(asked).toEqual(['2026-09-05', '2026-09-27']);
  host.remove();
  // It lets no day pass 20.
  host.value = '2026-09-20';
  document.body.append(host);
  await expect
    .poll(() => segments.map((each) => each.value).join('/'))
    .toBe('09/20/2026');
});
