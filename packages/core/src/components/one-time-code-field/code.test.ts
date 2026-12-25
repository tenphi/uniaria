import { describe, expect, it } from 'vitest';

import { codeOf, editCode } from './code';

/**
 * `|` is the caret after the edit, and around what was selected before it. The
 * result has it where the caret is then, or around what is selected.
 */
const edit = (
  before: string,
  typed: string,
  characters: Parameters<typeof codeOf>[1] = 'digits',
  length = 6,
) => {
  const bars = before.split('|');
  const [head = '', selected = ''] = bars;
  const replaced =
    bars.length === 1
      ? undefined
      : { start: head.length, end: head.length + selected.length };
  const { text, selection, isWhole, isRefused } = editCode(
    bars.join(''),
    typed.replace('|', ''),
    typed.indexOf('|'),
    characters,
    length,
    replaced,
  );
  const { start, end } = selection;
  const marked =
    start === end
      ? `${text.slice(0, start)}|${text.slice(start)}`
      : `${text.slice(0, start)}|${text.slice(start, end)}|${text.slice(end)}`;
  return `${marked}${isWhole ? ' whole' : ''}${isRefused ? ' refused' : ''}`;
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
    expect(edit('48', '4a|8')).toBe('4|8 refused');
    expect(edit('', 'Code 2 of 3: 482915|')).toBe('| refused');
    expect(edit('48', '48x7|')).toBe('48| refused');
  });

  it('puts the selection back that a refused edit would have replaced', () => {
    expect(edit('4|82|915', '4a|915')).toBe('4|82|915 refused');
    // A space or a dash alone would delete it.
    expect(edit('|482915|', ' |')).toBe('|482915| refused');
    expect(edit('48|2|915', '48-|915')).toBe('48|2|915 refused');
    expect(edit('482||', '482 |')).toBe('482| refused');
  });

  it('knows a code typed over one that starts alike', () => {
    expect(edit('|482915|', '417203|')).toBe('417203| whole');
    expect(edit('|4|', '41720399|')).toBe('417203| whole');
    expect(edit('|482915|', '4|')).toBe('4|');
    expect(edit('4|82|915', '48|915')).toBe('48|915');
  });

  it('takes the one code of a message', () => {
    expect(edit('', 'G-482915|')).toBe('482915| whole');
    expect(edit('48', '48Your code is 482915.|')).toBe('482915| whole');
    expect(edit('', 'Your code is ٤٨٢٩١٥|')).toBe('482915| whole');
    // In equal groups, as messages write it.
    expect(edit('', 'Your code: 111-222. Tell nobody.|')).toBe('111222| whole');
    expect(edit('', 'Use 48 29 15|')).toBe('482915| whole');
    // Not one it can't be sure of.
    expect(edit('', 'Order 12 3456|')).toBe('| refused');
    expect(edit('', 'Step 2 482915|')).toBe('| refused');
    expect(edit('', 'Use 482 915 or 111 222|')).toBe('| refused');
    expect(edit('', 'Code 2: 482915|')).toBe('| refused');
    expect(edit('', 'Your code is 48291|')).toBe('| refused');
    expect(edit('', 'Your code is 4829157|')).toBe('| refused');
    expect(edit('', 'code: 482915|', 'alphanumeric')).toBe('| refused');
  });

  it('takes a code that a message says twice, as WebOTP writes it', () => {
    expect(edit('', 'Your code is 482-915.\n\n@example.com #482915|')).toBe(
      '482915| whole',
    );
    expect(edit('', 'Use 482915 or 111222|')).toBe('| refused');
    expect(edit('', 'Order 12 3456 #123456|')).toBe('| refused');
  });

  it('refuses several words that are longer than a code', () => {
    expect(edit('', 'Your code is AB12CD|', 'alphanumeric')).toBe('| refused');
    expect(edit('', 'Your code is ab12cd|', /[a-z\d]/i)).toBe('| refused');
    expect(edit('|11|', '1 800 555 0199|')).toBe('|11| refused');
    // One word is cut, and a code in groups is none too long.
    expect(edit('', ' 41720399 |')).toBe('417203| whole');
    expect(edit('', 'AB12 CD34|', 'alphanumeric', 8)).toBe('AB12CD34| whole');
  });

  it('drops the marks nobody sees', () => {
    expect(edit('', '\u202a482915\u202c|')).toBe('482915| whole');
    expect(edit('', '4\u200b8|')).toBe('48|');
  });

  it('knows a repeated digit from the one before it', () => {
    expect(edit('44', '444|')).toBe('444|');
    expect(edit('444444', '4444|444')).toBe('4444|44');
  });
});
