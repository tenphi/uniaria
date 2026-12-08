import { describe, expect, it } from 'vitest';

import type { ValueStorage } from '../../preferences';
import { createSavedLayouts } from './saved-layouts';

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
