import { describe, expect, it } from 'vitest';

import { codeOf, editCode } from './code';

/** `|` is the caret after the edit. */
const edit = (
  before: string,
  typed: string,
  characters: Parameters<typeof codeOf>[1] = 'digits',
  length = 6,
) => {
  const caret = typed.indexOf('|');
  const result = editCode(
    before,
    typed.replace('|', ''),
    caret,
    characters,
    length,
  );
  const { text } = result;
  return `${text.slice(0, result.caret)}|${text.slice(result.caret)}${result.isWhole ? ' whole' : ''}`;
};

describe('codeOf', () => {
  it('drops what a code does not take, and cuts the rest', () => {
    expect(codeOf('482-915', 'digits', 6)).toBe('482915');
    expect(codeOf('482 915 7', 'digits', 6)).toBe('482915');
    expect(codeOf('a4b8', 'digits', 6)).toBe('48');
    expect(codeOf('a4-b8', 'alphanumeric', 6)).toBe('a4b8');
    expect(codeOf('a4g8', /[0-9a-f]/g, 6)).toBe('a48');
  });

  it("writes other scripts' digits as plain ones", () => {
    expect(codeOf('٤٨٢', 'digits', 6)).toBe('482');
    expect(codeOf('۴۸۲', 'digits', 6)).toBe('482');
    expect(codeOf('４８２', 'digits', 6)).toBe('482');
    expect(codeOf('٤٨٢', /\p{Nd}/u, 6)).toBe('٤٨٢');
  });
});

describe('editCode', () => {
  it('inserts while there is room', () => {
    expect(edit('', '4|')).toBe('4|');
    expect(edit('4815', '482|15')).toBe('482|15');
  });

  it('replaces the next one once the code is full', () => {
    expect(edit('482915', '487|2915')).toBe('487|915');
    expect(edit('482915', '7|482915')).toBe('7|82915');
    // At the end there is none.
    expect(edit('482915', '4829157|')).toBe('482915|');
    // As a paste of two in a code with room for one.
    expect(edit('48291', '4877|291')).toBe('4877|91');
  });

  it('deletes as the browser did', () => {
    expect(edit('482915', '48|915')).toBe('48|915');
    expect(edit('482915', '|')).toBe('|');
  });

  it('takes a pasted code with spaces and dashes', () => {
    expect(edit('', '482-915|')).toBe('482915| whole');
    expect(edit('', ' 482 915 |')).toBe('482915| whole');
    expect(edit('48', '48482915|')).toBe('482915| whole');
    expect(edit('4', '4 8-2|')).toBe('482|');
    expect(edit('111111', '11482915|1111')).toBe('482915| whole');
  });

  it('refuses anything else whole', () => {
    expect(edit('48', '4a|8')).toBe('4|8');
    expect(edit('', 'Code 2 of 3: 482915|')).toBe('|');
    expect(edit('48', '48x7|')).toBe('48|');
  });

  it('knows a repeated digit from the one before it', () => {
    expect(edit('44', '444|')).toBe('444|');
    expect(edit('444444', '4444|444')).toBe('4444|44');
  });
});
