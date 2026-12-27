/**
 * A control a person has changed, told from one whose default the browser
 * cleaned.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { isEdited } from './edited';

afterEach(() => document.body.replaceChildren());

function parse(html: string): HTMLInputElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLInputElement;
}

const LONG = 'one\ntwo';

it.each([
  ['no default', '<input>'],
  ['a default', '<input value="Ann">'],
  ['an email with spaces', '<input type="email" value=" a@b.c ">'],
  ['several emails', '<input type="email" multiple value="a@b.c , d@e.f">'],
  ['a text with a line break', `<input value="${LONG}">`],
  ['a number that is none', '<input type="number" value="ten">'],
  ['a textarea', `<textarea>${LONG}</textarea>`],
  ['a range without a default', '<input type="range">'],
  ['a range', '<input type="range" value="30">'],
  ['a range over 100', '<input type="range" max="2000" value="1234">'],
  ['its value first', '<input type="range" value="1234" max="2000">'],
  ['a range from 200', '<input type="range" value="300" min="200" max="400">'],
  ['a range out of bounds', '<input type="range" max="50" value="80">'],
  ['a fine step', '<input type="range" value="0.0005" max="1" step="0.0001">'],
])('nobody has changed %s', (_name, html) => {
  expect(isEdited(parse(html))).toBe(false);
});

it('nor a range whose default a script set before its bounds', () => {
  const range = document.createElement('input');
  range.defaultValue = '1234.5';
  range.type = 'range';
  range.max = '2000';
  range.step = '0.5';
  expect(isEdited(range)).toBe(false);
});

it.each([
  ['typed text', '<input>', 'Ann'],
  ['text over a default', '<input value="Ann">', 'Anna'],
  ['a cleared field', '<input value="Ann">', ''],
  ['a textarea', '<textarea>Ann</textarea>', 'Anna'],
  ['an email', '<input type="email" value=" a@b.c ">', 'a@b.com'],
  ['a range', '<input type="range" value="30">', '31'],
  ['a range over 100', '<input type="range" max="2000" value="1234">', '1235'],
])('a person has changed %s', (_name, html, value) => {
  const control = parse(html);
  control.value = value;
  expect(isEdited(control)).toBe(true);
});

describe('a range, whatever its attributes and the order they came in', () => {
  const RANGES = [
    [null, null, null],
    ['0', '1', '0.01'],
    ['-1', '1', '0.01'],
    ['0', '360', '1'],
    ['-50', '50', '5'],
    ['10', '20', '0.5'],
    ['0', '1', 'any'],
    [null, null, '0.01'],
  ] as const;
  const DEFAULTS = [null, '0', '0.3', '0.7', '1', '-0.4', '50.4', '264', '-20'];
  const ORDERS = [
    ['type', 'min', 'max', 'step', 'value'],
    ['type', 'value', 'min', 'max', 'step'],
    ['value', 'min', 'max', 'step', 'type'],
    ['type', 'max', 'value', 'min', 'step'],
  ] as const;
  const all = RANGES.flatMap(([min, max, step]) =>
    DEFAULTS.flatMap((value) =>
      ORDERS.map((order) => () => {
        const range = document.createElement('input');
        const set = { type: 'range', min, max, step, value };
        for (const name of order) {
          if (set[name] !== null) range.setAttribute(name, set[name]);
        }
        return range;
      }),
    ),
  );

  it('is edited once somebody moved it to an end, and stays as it was', () => {
    const missed: string[] = [];
    for (const make of all) {
      for (const to of ['-1e9', '1e9']) {
        const range = make();
        const { outerHTML } = range;
        const before = range.value;
        range.value = to;
        const { value } = range;
        // At its default, or where a new one shows it, nobody can tell.
        const fresh = parse(outerHTML).value;
        if (value === before || value === fresh || value === range.defaultValue)
          continue;
        const is = isEdited(range);
        if (!is) missed.push(`${outerHTML} from ${before} to ${value}`);
        expect([range.value, range.outerHTML]).toEqual([value, outerHTML]);
      }
    }
    expect(missed).toEqual([]);
  });

  it('is not while nobody has', () => {
    const wrong = all
      .map((make) => make())
      .filter((range) => isEdited(range))
      .map((range) => range.outerHTML);
    expect(wrong).toEqual([]);
  });
});
