import { describe, expect, it } from 'vitest';

import {
  isShortcutScopeActive,
  listShortcuts,
  registerShortcut,
  setShortcutScope,
} from './shortcut-registry';

describe('the shortcut registry on the server', () => {
  it('registers nothing and lists nothing without a page', () => {
    const unregister = registerShortcut('mod+k', () => {
      throw new Error('never runs');
    });
    expect(listShortcuts()).toEqual([]);
    expect(() => unregister()).not.toThrow();
  });

  it('keeps no scope without a page', () => {
    setShortcutScope('editor', true);
    expect(isShortcutScopeActive('editor')).toBe(false);
  });
});
