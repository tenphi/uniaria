/** FileField's rules on their own: which files it takes, and what it says. */

import { describe, expect, it, vi } from 'vitest';

import { acceptTokens, isAccepted } from '../../dom/accept';
import {
  checkFiles,
  formatFileSize,
  getFileKey,
  hasSameFiles,
  messageFor,
} from './files';
import type { FileRules } from './files';

const file = (name: string, type = '', size = 1, lastModified = 1) =>
  new File(['a'.repeat(size)], name, { type, lastModified });

const rules = (some: Partial<FileRules> = {}): FileRules => ({
  allowsMultiple: true,
  accept: undefined,
  maxFiles: Infinity,
  maxSize: Infinity,
  validateFile: undefined,
  ...some,
});

/** `accepted`, then each refused one as `name reason`. */

function check(
  files: readonly File[],
  held: readonly File[] = [],
  some: Partial<FileRules> = {},
  folders?: readonly File[],
): string[] {
  const { accepted, rejected } = checkFiles(files, held, rules(some), folders);
  return [
    ...accepted.map(({ name }) => name),
    ...rejected.map(({ file: each, reason }) => `${each.name} ${reason}`),
  ];
}

it('a key stays with its object, and two alike have two', () => {
  const a = file('a.txt');
  expect(getFileKey(a)).toBe(getFileKey(a));
  expect(getFileKey(file('a.txt'))).not.toBe(getFileKey(a));
});

it('the same file has the same name, type, size and time, in any order', () => {
  const a = file('a.txt', 'text/plain', 3, 5);
  const b = file('b.txt');
  expect(hasSameFiles([a, b], [b, a])).toBe(true);
  expect(hasSameFiles([a, b], [a])).toBe(false);
  expect(hasSameFiles([a], [file('a.txt', 'text/plain', 3, 5)])).toBe(true);
  expect(hasSameFiles([a], [file('b.txt', 'text/plain', 3, 5)])).toBe(false);
  expect(hasSameFiles([a], [file('a.txt', 'text/html', 3, 5)])).toBe(false);
  expect(hasSameFiles([a], [file('a.txt', 'text/plain', 4, 5)])).toBe(false);
  expect(hasSameFiles([a], [file('a.txt', 'text/plain', 3, 6)])).toBe(false);
});

describe('accept', () => {
  it.each([
    ['.pdf', 'a.pdf', '', true],
    ['.PDF', 'a.Pdf', '', true],
    ['.pdf', 'pdf', '', false],
    ['.tar.gz', 'a.tar.gz', '', true],
    ['image/*', 'a.png', 'image/png', true],
    ['image/*', 'a.png', '', false],
    ['image/*', 'a.txt', 'imagery/png', false],
    ['image/png', 'a', 'IMAGE/PNG', true],
    ['text/csv', 'a.csv', 'text/csv; charset=utf-8', true],
    ['image/*, .heic', 'a.heic', '', true],
    ['*', 'a', '', true],
    ['*/*', 'a', '', true],
    ['', 'a', '', true],
    [' , ', 'a', '', true],
    [undefined, 'a', '', true],
  ])('%s with %s (%s): %s', (accept, name, type, isTaken) => {
    expect(isAccepted(file(name, type), acceptTokens(accept).known)).toBe(
      isTaken,
    );
  });

  it('ignores what is no extension and no type, and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(acceptTokens('pdf, .png')).toEqual({
      known: ['.png'],
      unknown: ['pdf'],
    });
    expect(acceptTokens('image').known).toEqual([]);
    checkFiles([file('a')], [], rules({ accept: 'pdf, .png' }));
    expect(warn.mock.calls.join()).toContain('"pdf"');
    warn.mockRestore();
  });
});

describe('the checks', () => {
  it('give the first reason, in their order', () => {
    const big = file('big.exe', '', 9);
    const all = {
      accept: '.txt',
      maxSize: 5,
      maxFiles: 0,
      validateFile: () => false,
    };
    expect(check([big], [], all)).toEqual(['big.exe type']);
    expect(check([big], [], { ...all, accept: undefined })).toEqual([
      'big.exe size',
    ]);
    const small = file('a.txt');
    expect(check([small], [], all)).toEqual(['a.txt invalid']);
    expect(check([small], [], { maxFiles: 0 })).toEqual(['a.txt limit']);
  });

  it('take a file as large as the limit', () => {
    expect(check([file('a', '', 5)], [], { maxSize: 5 })).toEqual(['a']);
    expect(check([file('a', '', 6)], [], { maxSize: 5 })).toEqual(['a size']);
  });

  it('take the first that fit, and skip those it has before all checks', () => {
    const [a, b, c] = [file('a'), file('b'), file('c')];
    expect(check([file('a'), b, c], [a], { maxFiles: 2 })).toEqual([
      'b',
      'c limit',
    ]);
    expect(check([a, file('a')])).toEqual(['a']);
    expect(check([a], [file('a')], { accept: '.pdf' })).toEqual([]);
  });

  it('refuse several on a single field, and replace its one', () => {
    const single = { allowsMultiple: false, maxFiles: 5 };
    expect(check([file('a'), file('b')], [], single)).toEqual([
      'a limit',
      'b limit',
    ]);
    expect(check([file('b')], [file('a')], single)).toEqual(['b']);
  });

  it('refuse folders', () => {
    expect(check([file('a')], [], {}, [file('photos')])).toEqual([
      'a',
      'photos folder',
    ]);
  });

  it('show a check of your own the files that stay', () => {
    const seen: string[][] = [];
    const validateFile: FileRules['validateFile'] = (_file, { files }) => {
      seen.push(files.map(({ name }) => name));
      return undefined;
    };
    check([file('b'), file('c')], [file('a')], { validateFile });
    check([file('b')], [file('a')], { validateFile, allowsMultiple: false });
    expect(seen).toEqual([['a'], ['a', 'b'], []]);
  });
});

describe('the messages', () => {
  const messages = (files: readonly File[], some: Partial<FileRules> = {}) =>
    messageFor(checkFiles(files, [], rules(some)).rejected, 'en-US');

  it('name the file and the reason', () => {
    const a = file('a.png', '', 9);
    expect(messages([a], { accept: '.pdf' })).toBe(
      '"a.png" is not an accepted type',
    );
    expect(messages([a], { maxSize: 5 })).toBe(
      '"a.png" is larger than 5 bytes',
    );
    expect(messages([a], { validateFile: () => false })).toBe(
      '"a.png" can\'t be added',
    );
    expect(messages([a], { validateFile: () => 'Too blue' })).toBe('Too blue');
    expect(messages([a], { maxFiles: 0 })).toBe('No more files can be added');
    expect(messages([])).toBe('');
  });

  it('count several, with the first reason', () => {
    const files = ['a', 'b', 'c'].map((name) => file(name));
    expect(messages(files, { maxFiles: 1 })).toBe(
      "2 files weren't added: You can add only one file",
    );
    expect(messages([...files, file('d')], { maxFiles: 2 })).toBe(
      "2 files weren't added: You can add up to 2 files",
    );
  });
});

it.each([
  [0, 'en', '0 bytes'],
  [1, 'en', '1 byte'],
  [999, 'en', '999 bytes'],
  [1500, 'en', '1.5 kB'],
  [999_999, 'en', '1 MB'],
  [5_000_000, 'en', '5 MB'],
  [12_340_000, 'en', '12 MB'],
  [1_500_000, 'de', '1,5 MB'],
  [3e15, 'en', '3,000 TB'],
])('%i bytes in %s are %s', (bytes, locale, text) => {
  expect(formatFileSize(bytes, locale)).toBe(text);
});

it('two files are told apart whatever their names hold', () => {
  // Joined with a plain separator, each would read as the other.
  const pairs: readonly (readonly [File, File])[] = [
    [file('a/1', '', 2), file('a', '1/2', 2)],
    [file('a,1', '', 1), file('a', ',1', 1)],
    [file('a"', 'b', 1), file('a', '"b', 1)],
  ];
  for (const [one, other] of pairs) {
    expect(checkFiles([one, other], [], rules()).accepted).toHaveLength(2);
    expect(checkFiles([other], [one], rules()).accepted).toHaveLength(1);
  }
  expect(checkFiles([file('a'), file('a')], [], rules()).accepted).toHaveLength(
    1,
  );
});

/** Files that count how often they are looked at. */
function counted(length: number) {
  const read = { count: 0 };
  const files = Array.from({ length }, (_, index) => {
    const each = file(`${index}.txt`);
    Object.defineProperty(each, 'name', {
      get: () => (read.count++, `${index}.txt`),
    });
    return each;
  });
  return { files, read };
}

it('the work grows with the number of files, not with its square', () => {
  const { files, read } = counted(5000);
  expect(checkFiles(files, [], rules()).accepted).toHaveLength(5000);
  expect(read.count).toBeLessThan(5000 * 10);
  // As an owner may give them back, in another order.
  read.count = 0;
  expect(hasSameFiles(files, files.toReversed())).toBe(true);
  expect(read.count).toBeLessThan(5000 * 10);
});
