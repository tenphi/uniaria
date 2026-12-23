/**
 * `<uni-date-field>`: what only an element has: its attributes, properties
 * and events, digits typed before it upgrades, and its name from the markup.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

import './date-field';
import type { UniChangeEvent } from './define-element';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('lang');
  vi.restoreAllMocks();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

const markup = (attributes: string, count = 3) => `
  <uni-date-field ${attributes}>
    <div data-uni="date-field">
      <span data-element="Label">Due date</span>
      <div data-element="Wrapper">
        ${Array.from(
          { length: count },
          (_, key) =>
            `<input data-element="Segment" data-key="${key}" /><span data-element="Separator" data-key="${key}"></span>`,
        ).join('')}
      </div>
      <input type="hidden" data-element="HiddenInput" name="due" />
    </div>
  </uni-date-field>`;

function render(attributes = 'locale="en-US"', count?: number) {
  const form = document.createElement('form');
  form.innerHTML = markup(attributes, count);
  document.body.append(form);
  const host = form.querySelector('uni-date-field')!;
  const segments = Array.from(
    host.querySelectorAll<HTMLInputElement>('[data-element="Segment"]'),
  );
  return {
    form,
    host,
    segments,
    texts: () => segments.map((segment) => segment.value),
  };
}

it('takes dates as plain text, matchers as JSON, and texts per segment as properties', async () => {
  const { host, segments, texts } = render(
    `locale="en-US" default-value="2026-12-25" min-value="2026-01-01" unavailable-dates='["2026-12-25"]' empty-label="Leer"`,
  );
  await settle();
  expect(texts()).toEqual(['12', '25', '2026']);
  expect(host.value).toBe('2026-12-25');
  expect(host.instance.getState()).toMatchObject({
    problem: 'unavailable',
    isInvalid: true,
  });
  host.segmentLabels = { day: 'Tag' };
  host.segmentPlaceholders = { day: 'tt' };
  expect(segments[1]!.getAttribute('aria-label')).toBe('Tag');
  expect(segments[1]!.placeholder).toBe('tt');
  host.value = null;
  expect(texts()).toEqual(['', '', '']);
  expect(segments[0]!.getAttribute('aria-valuetext')).toBe('Leer');
});

it('takes its name from the hidden input, and submits the date under it', async () => {
  const { form, host } = render('locale="en-US" default-value="2026-12-25"');
  await settle();
  expect([...new FormData(form)]).toEqual([['due', '2026-12-25']]);
  host.value = '2027-01-02';
  expect([...new FormData(form)]).toEqual([['due', '2027-01-02']]);
});

it('reports a change that can be cancelled, with the form data already new', async () => {
  const { form, segments, texts } = render(
    'locale="en-US" default-value="2026-12-25"',
  );
  await settle();
  const heard: unknown[] = [];
  let isRefused = false;
  form.addEventListener('valuechange', (event) => {
    const { detail, reason, source } = event as UniChangeEvent;
    heard.push([detail, reason, source, new FormData(form).get('due')]);
    if (isRefused) event.preventDefault();
  });
  segments[0]!.focus();
  await keyboard.press('ArrowDown');
  expect(heard).toEqual([['2026-11-25', 'step', 'keyboard', '2026-11-25']]);
  isRefused = true;
  await keyboard.press('ArrowDown');
  expect(texts()).toEqual(['11', '25', '2026']);
  expect(new FormData(form).get('due')).toBe('2026-11-25');
});

it("says each typed digit on Apple's devices, half a month without a name, and only the last one", async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  const { segments } = render('locale="en-US" default-value="2026-12-25"');
  await settle();
  const said = () =>
    [
      ...document.querySelectorAll(
        '[data-uni-live-announcer] [aria-live="assertive"] > *',
      ),
    ].map((message) => message.textContent);
  segments[0]!.focus();
  await keyboard.press('1');
  await expect.poll(said).toEqual(['1']);
  segments[2]!.focus();
  for (const [key, text] of [
    ['2', '2'],
    ['0', '20'],
    ['Backspace', '2'],
    ['Backspace', 'Empty'],
    ['ArrowUp', String(new Date().getFullYear())],
  ] as const) {
    await keyboard.press(key);
    await expect.poll(said).toEqual([text]);
  }
});

it('takes digits a phone keyboard composes one by one, and moves on', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Android');
  const { host, segments, texts } = render();
  await settle();
  const [month, day] = segments;
  month!.focus();
  for (const text of ['1', '11']) {
    month!.value = text;
    month!.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        isComposing: true,
        inputType: 'insertCompositionText',
        data: text,
      }),
    );
  }
  expect(texts()).toEqual(['11', '', '']);
  expect(document.activeElement).toBe(day);
  // The end of it has nothing new.
  month!.dispatchEvent(
    new CompositionEvent('compositionend', { bubbles: true, data: '11' }),
  );
  expect(texts()).toEqual(['11', '', '']);
  expect(host.instance.getState().isPartial).toBe(true);
});

it('takes digits typed before it upgrades', async () => {
  const container = document.createElement('div');
  // Parsed outside the document, so nothing upgrades yet.
  const template = document.createElement('template');
  // Day first, as the page's language has it.
  document.documentElement.lang = 'de';
  template.innerHTML = markup('');
  const segments = Array.from(
    template.content.querySelectorAll<HTMLInputElement>(
      '[data-element="Segment"]',
    ),
  );
  for (const [index, text] of ['17', '6', '2026'].entries()) {
    segments[index]!.value = text;
  }
  container.append(template.content);
  document.body.append(container);
  await settle();
  const host = container.querySelector('uni-date-field')!;
  expect(host.value).toBe('2026-06-17');
  expect(segments.map((segment) => segment.value)).toEqual([
    '17',
    '06',
    '2026',
  ]);
  // Nobody asked for focus.
  expect(document.activeElement).toBe(document.body);
});

it('says in development when a segment is missing', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  render('locale="en-US"', 2);
  await settle();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]![0])).toContain('3 segments, and 2');
});
