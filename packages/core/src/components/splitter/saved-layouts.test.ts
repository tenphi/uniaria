import { describe, expect, it, vi } from 'vitest';

import type { ValueStorage } from '../../preferences';
import { MAX_ENTRIES, createSavedLayouts, entryKeyOf } from './saved-layouts';

/** A storage in memory, with its texts by key. */
function memory(isServerReadable = false) {
  const texts = new Map<string, string>();
  const storage: ValueStorage = {
    isServerReadable,
    get: (key) => texts.get(key) ?? null,
    set(key, value) {
      texts.set(key, value);
      return true;
    },
    remove: (key) => texts.delete(key),
  };
  return { storage, texts };
}

const KEYS = ['files', 'editor'];

describe('createSavedLayouts', () => {
  it('saves sizes by key, rounded to three decimals, under the set of panels', () => {
    const { storage, texts } = memory();
    const saved = createSavedLayouts(() => storage);
    saved.save('ide', KEYS, [100 / 3, 200 / 3]);
    expect(JSON.parse(texts.get('ide')!)).toEqual({
      'files,editor': { files: 33.333, editor: 66.667 },
    });
    expect(saved.read('ide', KEYS, true)).toEqual({
      files: 33.333,
      editor: 66.667,
    });
  });

  it('keeps the entries of other sets of panels', () => {
    const { storage, texts } = memory();
    const saved = createSavedLayouts(() => storage);
    saved.save('ide', KEYS, [30, 70]);
    saved.save('ide', ['files', 'editor', 'preview'], [20, 40, 40]);
    expect(Object.keys(JSON.parse(texts.get('ide')!))).toEqual([
      'files,editor',
      'files,editor,preview',
    ]);
    expect(saved.read('ide', KEYS, true)).toEqual({ files: 30, editor: 70 });
    expect(saved.read('ide', ['editor', 'files'], true)).toBeNull();
  });

  it('gives sets whose keys hold a comma or a backslash entries of their own', () => {
    const { storage, texts } = memory();
    const saved = createSavedLayouts(() => storage);
    const sets = [
      ['a,b', 'c'],
      ['a', 'b,c'],
      ['a', 'b', 'c'],
      ['a\\', 'b'],
      ['a\\,b'],
    ];
    sets.forEach((keys, index) =>
      saved.save(
        'ide',
        keys,
        keys.map(() => index),
      ),
    );
    expect(Object.keys(JSON.parse(texts.get('ide')!))).toEqual([
      'a\\,b,c',
      'a,b\\,c',
      'a,b,c',
      'a\\\\,b',
      'a\\\\\\,b',
    ]);
    sets.forEach((keys, index) => {
      expect(saved.read('ide', keys, true), keys.join(' | ')).toEqual(
        Object.fromEntries(keys.map((key) => [key, index])),
      );
    });
    // Keys without either read as they are.
    expect(entryKeyOf(['files', 'editor'])).toBe('files,editor');
  });

  it(`keeps the ${MAX_ENTRIES} sets of panels saved last, the oldest going first`, () => {
    const { storage, texts } = memory();
    const saved = createSavedLayouts(() => storage);
    const setOf = (index: number) => ['files', `doc-${index}`];
    for (let index = 0; index < MAX_ENTRIES; index++) {
      saved.save('ide', setOf(index), [30, 70]);
    }
    // Saved again, the first set is the most recent; the second goes.
    saved.save('ide', setOf(0), [40, 60]);
    saved.save('ide', setOf(MAX_ENTRIES), [20, 80]);
    const names = Object.keys(JSON.parse(texts.get('ide')!));
    expect(names).toHaveLength(MAX_ENTRIES);
    expect(names.slice(-2)).toEqual([
      entryKeyOf(setOf(0)),
      entryKeyOf(setOf(MAX_ENTRIES)),
    ]);
    expect(saved.read('ide', setOf(1), true)).toBeNull();
    expect(saved.read('ide', setOf(0), true)).toEqual({
      files: 40,
      'doc-0': 60,
    });
    expect(saved.read('ide', setOf(2), true)).toEqual({
      files: 30,
      'doc-2': 70,
    });
  });

  it('writes again without the oldest entries what the storage refuses, down to the set saved', () => {
    const { storage, texts } = memory();
    // A cookie's limit, in miniature.
    const limited: ValueStorage = {
      ...storage,
      set: (key, value) => value.length <= 200 && storage.set(key, value),
    };
    const saved = createSavedLayouts(() => limited);
    for (let index = 0; index < 6; index++) {
      saved.save('ide', ['files', `document-${index}`], [30, 70]);
      // Each save lands, with as many of the others as fit.
      expect(texts.get('ide')!.length).toBeLessThanOrEqual(200);
      expect(saved.read('ide', ['files', `document-${index}`], true)).toEqual({
        files: 30,
        [`document-${index}`]: 70,
      });
    }
    const names = Object.keys(JSON.parse(texts.get('ide')!));
    expect(names.length).toBeGreaterThan(1);
    expect(names.length).toBeLessThan(6);
    expect(names.at(-1)).toBe('files,document-5');

    // A set too large for the storage on its own: nothing throws, and what
    // was saved stays.
    const before = texts.get('ide');
    const writes = vi.spyOn(limited, 'set');
    expect(() =>
      saved.save('ide', ['files', 'x'.repeat(300)], [30, 70]),
    ).not.toThrow();
    expect(writes.mock.calls.length).toBeLessThanOrEqual(MAX_ENTRIES + 1);
    expect(texts.get('ide')).toBe(before);
  });

  it('keeps every set for this visit when the storage refuses every write', () => {
    // Cookies off, a `secure` cookie over HTTP, a sandboxed frame.
    const blocked: ValueStorage = {
      get: () => null,
      set: () => false,
      remove: () => false,
    };
    const saved = createSavedLayouts(() => blocked);
    saved.save('ide', KEYS, [30, 70]);
    saved.save('ide', ['files', 'editor', 'preview'], [20, 50, 30]);
    expect(saved.read('ide', KEYS, true)).toEqual({ files: 30, editor: 70 });
    expect(saved.read('ide', ['files', 'editor', 'preview'], true)).toEqual({
      files: 20,
      editor: 50,
      preview: 30,
    });
  });

  it('drops first what the storage doesn’t hold, so a set too large on its own pushes no saved set out', () => {
    const { storage, texts } = memory();
    const limited: ValueStorage = {
      ...storage,
      set: (key, value) => value.length <= 200 && storage.set(key, value),
    };
    const saved = createSavedLayouts(() => limited);
    saved.save('ide', ['files', 'a'], [30, 70]);
    saved.save('ide', ['files', 'b'], [40, 60]);
    const large = ['files', 'x'.repeat(300)];
    saved.save('ide', large, [25, 75]);
    // Refused: this visit keeps it beside the others.
    expect(saved.read('ide', ['files', 'b'], true)).toEqual({
      files: 40,
      b: 60,
    });
    expect(saved.read('ide', large, true)).toEqual({
      files: 25,
      [large[1]!]: 75,
    });
    // The next save leaves out the set the storage never took, not the
    // oldest it holds.
    saved.save('ide', ['files', 'a'], [35, 65]);
    expect(Object.keys(JSON.parse(texts.get('ide')!))).toEqual([
      'files,b',
      'files,a',
    ]);
    expect(saved.read('ide', ['files', 'a'], true)).toEqual({
      files: 35,
      a: 65,
    });
  });

  it('takes a storage’s set() that returns nothing as a write that went through', () => {
    const texts = new Map<string, string>();
    // A storage of the consumer's, written without a return value.
    const quiet = {
      get: (key: string) => texts.get(key) ?? null,
      set(key: string, value: string) {
        texts.set(key, value);
      },
      remove(key: string) {
        texts.delete(key);
      },
    } as unknown as ValueStorage;
    const saved = createSavedLayouts(() => quiet);
    saved.save('ide', ['files', 'a'], [30, 70]);
    saved.save('ide', ['files', 'b'], [40, 60]);
    saved.save('ide', ['files', 'c'], [50, 50]);
    expect(Object.keys(JSON.parse(texts.get('ide')!))).toEqual([
      'files,a',
      'files,b',
      'files,c',
    ]);
  });

  it('reads nothing from an entry that misses a panel or holds anything but a finite number', () => {
    const { storage, texts } = memory();
    const saved = createSavedLayouts(() => storage);
    for (const text of [
      'not json',
      '[1, 2]',
      '{"files,editor": [30, 70]}',
      '{"files,editor": {"files": 30}}',
      '{"files,editor": {"files": 30, "editor": "70"}}',
      '{"files,editor": {"files": 30, "editor": null}}',
    ]) {
      texts.set('ide', text);
      expect(saved.read('ide', KEYS, true)).toBeNull();
    }
  });

  it('reads before the start only from a storage the server reads too', () => {
    const local = memory();
    const cookie = memory(true);
    const value = JSON.stringify({ 'files,editor': { files: 30, editor: 70 } });
    local.texts.set('ide', value);
    cookie.texts.set('ide', value);
    expect(
      createSavedLayouts(() => local.storage).read('ide', KEYS, false),
    ).toBeNull();
    expect(
      createSavedLayouts(() => cookie.storage).read('ide', KEYS, false),
    ).toEqual({ files: 30, editor: 70 });
  });

  it('reads a storage that throws as nothing saved, and never throws on a save', () => {
    const storage: ValueStorage = {
      get: () => {
        throw new Error('blocked');
      },
      set: () => {
        throw new Error('full');
      },
      remove: () => {
        throw new Error('blocked');
      },
    };
    const saved = createSavedLayouts(() => storage);
    expect(saved.read('ide', KEYS, true)).toBeNull();
    expect(() => saved.save('ide', KEYS, [30, 70])).not.toThrow();
  });

  it('follows the storage and the key it is given now', () => {
    const first = memory();
    const second = memory();
    let storage = first.storage;
    const saved = createSavedLayouts(() => storage);
    saved.save('ide', KEYS, [30, 70]);
    storage = second.storage;
    expect(saved.read('ide', KEYS, true)).toBeNull();
    saved.save('notes', KEYS, [40, 60]);
    expect(second.texts.has('notes')).toBe(true);
    expect(first.texts.has('notes')).toBe(false);
  });
});
