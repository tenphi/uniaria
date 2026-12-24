/**
 * `<uni-date-picker>`: what only an element has: its attributes, properties,
 * events and methods, and its name from the markup.
 */

import { createAgent } from '@uniaria/core/agent';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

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

function render(attributes: string, { end = '', presets = '' } = {}) {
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
          ${end}
          <button data-element="Trigger">▾</button>
        </div>
        <input type="hidden" data-element="HiddenInput" name="due">
        <div data-element="Popover">
          ${presets}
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

it('takes a range and its times as JSON, and presets as a property', async () => {
  const { form, host, part } = render(
    `selection-mode="range" granularity="minute" min-days="2" default-time='["09:00","18:00"]' default-value='["2026-12-15T08:30","2026-12-18T17:00"]'`,
    {
      end: `<span data-element="EndInput">
        <input data-element="Segment" data-key="7">
      </span>`,
      // The end's hidden input comes after the start's, as a form reads them.
      presets: `<input type="hidden" data-element="EndHiddenInput" name="due">
        <button data-element="Preset" data-key="week">Week</button>`,
    },
  );
  await settle();
  expect(new FormData(form).getAll('due')).toEqual([
    '2026-12-15T08:30',
    '2026-12-18T17:00',
  ]);
  expect(part('EndInput').ariaLabel).toBe('End date');
  // Until it is told what it is, it can't be pressed.
  const week = part('Preset') as HTMLButtonElement;
  expect(week.disabled).toBe(true);
  host.presets = [{ key: 'week', value: (today) => ['2026-12-17', today] }];
  await settle();
  expect(week.disabled).toBe(false);
  host.open();
  await expect.poll(() => part('Popover').matches(':popover-open')).toBe(true);
  week.click();
  await expect.poll(() => part('Popover').matches(':popover-open')).toBe(false);
  expect(host.value).toEqual(['2026-12-17T09:00', '2026-12-23T18:00']);
  host.clear();
  expect(host.value).toBe(null);
});

it('builds nothing on a change that was prevented', async () => {
  const { host } = render('selection-mode="range"', {
    end: `<span data-element="EndInput">${[3, 4, 5]
      .map((key) => `<input data-element="Segment" data-key="${key}">`)
      .join('')}</span>`,
  });
  await settle();
  const seen: unknown[] = [];
  host.addEventListener('valuechange', (event) => {
    seen.push((event as UniChangeEvent<unknown>).detail);
    if (seen.length === 1) event.preventDefault();
  });
  const segments = host.querySelectorAll<HTMLElement>(
    '[data-element="Segment"]',
  );
  segments[0]!.focus();
  for (const digit of '12102026') await keyboard.press(digit);
  segments[3]!.focus();
  for (const digit of '12142026') await keyboard.press(digit);
  expect(seen).toEqual([
    ['2026-12-10', null],
    [null, '2026-12-14'],
  ]);
  expect(host.value).toEqual([null, '2026-12-14']);
});

it('has a preset for no date, and disables one with nothing to pick', async () => {
  const { host } = render(
    `selection-mode="range" default-open default-value='["2026-12-08","2026-12-11"]'`,
    {
      presets: ['any', 'pair', 'later', 'half']
        .map(
          (key) => `<button data-element="Preset" data-key="${key}">x</button>`,
        )
        .join(''),
    },
  );
  host.presets = [
    { key: 'any', value: null },
    { key: 'pair', value: [null, null] },
    { key: 'later', value: () => undefined },
    { key: 'half', value: ['2026-12-08', null] },
  ];
  await settle();
  const states = () =>
    Array.from(
      host.querySelectorAll<HTMLButtonElement>('[data-element="Preset"]'),
      (each) => [each.disabled, each.ariaPressed],
    );
  expect(states()).toEqual([
    [false, 'false'],
    [false, 'false'],
    [true, 'false'],
    [true, 'false'],
  ]);
  const reasons: unknown[] = [];
  host.addEventListener('valuechange', (event) => {
    const { detail, reason } = event as UniChangeEvent<unknown>;
    reasons.push([detail, reason]);
  });
  host.querySelector<HTMLElement>('[data-element="Preset"]')!.click();
  await settle();
  expect(reasons).toEqual([[null, 'option']]);
  expect(host.value).toBe(null);
  expect(host.isOpen).toBe(false);
  expect(states()).toEqual([
    [false, 'true'],
    [false, 'true'],
    [true, 'false'],
    [true, 'false'],
  ]);
  host.value = ['2026-12-08', null];
  await settle();
  // Half a range that is the value isn't a preset's either.
  expect(states()[3]).toEqual([true, 'false']);
});

describe('an agent', () => {
  const set = (value: readonly string[]) =>
    createAgent().act({
      steps: [{ ref: 'Due date', action: 'setValue', args: [value] }],
    });
  const HELD = ['2026-12-08T09:00', '2026-12-11T18:00'];

  it.each([
    ['as it is', HELD],
    ['with seconds', ['2026-12-08T09:00:00', '2026-12-11T18:00:00']],
    ['end first', ['2026-12-11T18:00', '2026-12-08T09:00']],
    ['end first, with seconds', ['2026-12-11T18:00:00', '2026-12-08T09:00:00']],
  ])('may send the range that is there %s', async (_how, sent) => {
    const { host } = render(
      `selection-mode="range" granularity="minute" default-value='${JSON.stringify(HELD)}'`,
    );
    await settle();
    const changes: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      changes.push((event as UniChangeEvent<unknown>).detail),
    );
    const answer = await set(sent);
    expect(answer.error).toBeUndefined();
    expect(answer.steps[0]!.result).toMatch(
      /^Due date \(c\d+\) is already \[.+\], so nothing changed\.$/,
    );
    expect(changes).toEqual([]);
    expect(host.value).toEqual(HELD);
  });
});
