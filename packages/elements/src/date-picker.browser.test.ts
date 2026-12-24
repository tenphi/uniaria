/**
 * `<uni-date-picker>`: what only an element has: its attributes, properties,
 * events and methods, and its name from the markup.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './date-picker';
import type { UniChangeEvent } from './define-element';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

const cells = (week: number) =>
  Array.from({ length: 7 }, (_, at) => {
    const key = week * 7 + at;
    return `<td data-element="Day" data-key="${key}"><span data-element="DayNumber" data-key="${key}"></span></td>`;
  }).join('');

function render(attributes: string) {
  const form = document.createElement('form');
  form.innerHTML = `
    <uni-date-picker locale="en-US" today="2026-12-23" ${attributes}>
      <div data-uni="date-picker">
        <span data-element="Label">Due date</span>
        <div data-element="Wrapper">
          <span data-element="StartInput">
            ${[0, 1, 2]
              .map((key) => `<input data-element="Segment" data-key="${key}">`)
              .join('')}
          </span>
          <button data-element="Trigger">▾</button>
        </div>
        <input type="hidden" data-element="HiddenInput" name="due">
        <div data-element="Popover">
          <div data-element="Calendar">
            <h2 data-element="Heading"></h2>
            <table data-element="Grid" data-key="0"><tbody>
              ${[0, 1, 2, 3, 4, 5]
                .map(
                  (week) =>
                    `<tr data-element="Week" data-key="${week}">${cells(week)}</tr>`,
                )
                .join('')}
            </tbody></table>
          </div>
        </div>
      </div>
    </uni-date-picker>`;
  document.body.append(form);
  const host = form.querySelector('uni-date-picker')!;
  const part = (name: string) =>
    host.querySelector<HTMLElement>(`[data-element="${name}"]`)!;
  return { form, host, part };
}

it('takes its props as attributes, its name from the hidden input, and opens and closes by its methods', async () => {
  const { form, host, part } = render(
    `default-value="2026-12-15" button-label="Pick" max-value="2026-12-31" unavailable-dates='[{"weekdays":[0,6]}]'`,
  );
  await settle();
  expect(new FormData(form).get('due')).toBe('2026-12-15');
  expect(part('Trigger').ariaLabel).toBe('Pick, Tuesday, December 15, 2026');
  expect(host.isOpen).toBe(false);
  host.open();
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Tuesday, December 15/);
  expect(host.isOpen).toBe(true);
  expect(host.month).toBe('2026-12');
  expect(
    host
      .querySelector('[data-element="Day"][data-key="25"]')!
      .hasAttribute('data-today'),
  ).toBe(false);
  host.close();
  await expect.poll(() => part('Popover').matches(':popover-open')).toBe(false);
});

it('says what changes as events, and a prevented one changes nothing', async () => {
  const { host, part } = render('default-value="2026-12-15"');
  await settle();
  const seen: unknown[] = [];
  host.addEventListener('openchange', (event) =>
    seen.push((event as UniChangeEvent<boolean>).detail),
  );
  host.addEventListener('valuechange', (event) => {
    seen.push((event as UniChangeEvent<string | null>).detail);
    event.preventDefault();
  });
  part('Trigger').focus();
  await keyboard.press('Enter');
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Tuesday, December 15/);
  await keyboard.press('ArrowRight');
  await keyboard.press('Enter');
  await expect.poll(() => seen).toEqual([true, '2026-12-16', false]);
  expect(host.value).toBe('2026-12-15');
  expect((part('HiddenInput') as HTMLInputElement).value).toBe('2026-12-15');
});
