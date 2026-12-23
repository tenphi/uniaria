/**
 * `<uni-time-field>`, and a time in `<uni-date-field>`: their attributes, and
 * what development says about missing segments.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

import './date-field';
import './time-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('lang');
  vi.restoreAllMocks();
});

function render(name: 'date' | 'time', attributes: string, count: number) {
  document.body.innerHTML = `
    <uni-${name}-field ${attributes}>
      <div data-uni="${name}-field">
        <div data-element="Wrapper">
          ${Array.from(
            { length: count },
            (_, key) =>
              `<input data-element="Segment" data-key="${key}" /><span data-element="Separator" data-key="${key}"></span>`,
          ).join('')}
        </div>
      </div>
    </uni-${name}-field>`;
  const segments = Array.from(
    document.querySelectorAll<HTMLInputElement>('[data-element="Segment"]'),
  );
  return {
    host: document.body.firstElementChild as HTMLElement,
    segments,
    texts: () =>
      segments.filter((each) => !each.hidden).map((each) => each.value),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

it('takes the granularity and the hours as attributes', async () => {
  const { host, texts } = render(
    'time',
    'locale="en-US" default-value="14:30:05" granularity="second"',
    4,
  );
  await settle();
  expect(texts()).toEqual(['02', '30', '05', 'PM']);
  host.setAttribute('hour-cycle', '24');
  await settle();
  expect(texts()).toEqual(['14', '30', '05']);
  host.removeAttribute('granularity');
  await settle();
  expect(texts()).toEqual(['14', '30']);
});

it('has a time in a date field', async () => {
  const { segments, texts } = render(
    'date',
    'locale="en-US" default-value="2026-12-23T11:30" granularity="minute"',
    6,
  );
  await settle();
  expect(texts()).toEqual(['12', '23', '2026', '11', '30', 'AM']);
  segments[3]!.focus();
  await keyboard.press('ArrowUp');
  expect(document.querySelector('uni-date-field')!.value).toBe(
    '2026-12-23T12:30',
  );
});

it('keeps a time typed before the page says its language', async () => {
  document.documentElement.lang = 'de';
  const template = document.createElement('div');
  template.innerHTML = [0, 1, 2]
    .map((key) => `<input data-element="Segment" data-key="${key}" />`)
    .join('');
  const [hour, minute] = template.querySelectorAll('input');
  hour!.value = '14';
  minute!.value = '30';
  const host = document.createElement('uni-time-field');
  const root = document.createElement('div');
  root.dataset.uni = 'time-field';
  root.append(...template.children);
  host.append(root);
  document.body.append(host);
  await settle();
  expect(host.value).toBe('14:30');
  expect(minute!.value).toBe('30');
});

it("takes the language's own words for AM and PM, by key, from any segment", async () => {
  // Malay: PG and PTG. Each letter alone could be either's.
  const { host, segments } = render('time', 'locale="ms"', 3);
  await settle();
  const type = async (text: string) => {
    for (const char of text) await keyboard.press(char);
  };
  const value = () => (host as HTMLElementTagNameMap['uni-time-field']).value;
  segments[0]!.focus();
  await type('930ptg');
  expect(value()).toBe('21:30');
  await type('pg');
  expect(value()).toBe('09:30');
  // Its dots belong to the word.
  segments[1]!.focus();
  await type('p.t.g.');
  expect(value()).toBe('21:30');
  expect(document.activeElement).toBe(segments[1]);
  await type('pg');
  expect(value()).toBe('09:30');
  // Another key in between ends the word: "g" alone is AM's.
  await type('pt');
  expect(value()).toBe('21:30');
  await keyboard.press('ArrowUp');
  await type('g');
  expect(value()).toBe('09:31');
});

it('makes one change of a word that comes at once', async () => {
  // Greek: "πμ" starts with AM's letter and ends with PM's.
  const { host, segments } = render(
    'time',
    'locale="el" default-value="21:30"',
    3,
  );
  await settle();
  const changes: unknown[] = [];
  host.addEventListener('valuechange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  const period = segments[2]!;
  const write = (text: string) => {
    period.focus();
    period.value = text;
    period.dispatchEvent(
      new InputEvent('input', { bubbles: true, data: text }),
    );
  };
  write('πμ');
  expect(changes).toEqual(['09:30']);
  write('Μ.Μ.');
  expect(changes).toEqual(['09:30', '21:30']);
});

it('says in development when segments are missing, for a language with AM and PM', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const said = () =>
    warn.mock.calls
      .map(([text]) => String(text))
      .filter((text) => /segments/.test(text));
  render('time', 'locale="de"', 2);
  await settle();
  await settle();
  expect(said()).toHaveLength(1);
  expect(said()[0]).toContain('needs 3 segments, and 2 are rendered');
  render('time', 'locale="en-US" hour-cycle="24"', 2);
  render('date', 'granularity="second"', 7);
  await settle();
  await settle();
  expect(said()).toHaveLength(1);
});
