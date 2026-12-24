/**
 * A control a person has changed, told from one whose default the browser
 * cleaned.
 */

import { afterEach, expect, it } from 'vitest';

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
