import { describe, expect, it, vi } from 'vitest';

import { recordOf, sharedRecordOf } from './record';

describe('recordOf', () => {
  const parts = recordOf(['root', 'label', 'icon']);

  it('reads a value only when someone reads the name', () => {
    const read = vi.fn((name: string) => `#${name}`);
    const record = parts(read);
    expect(read).not.toHaveBeenCalled();
    expect(record.root).toBe('#root');
    expect(read.mock.calls).toEqual([['root']]);
  });

  it('is a plain record to a consumer: listed, spread and taken apart', () => {
    const record = parts((name) => name);
    expect(Object.keys(record)).toEqual(['root', 'label', 'icon']);
    expect({ ...record }).toEqual({
      root: 'root',
      label: 'label',
      icon: 'icon',
    });
    const { root, ...rest } = record;
    expect(root).toBe('root');
    expect(rest).toEqual({ label: 'label', icon: 'icon' });
  });

  it('keeps each record to its own reader', () => {
    const one = parts(() => 1);
    const two = parts(() => 2);
    expect([one.root, two.root, one.root]).toEqual([1, 2, 1]);
  });
});

describe('sharedRecordOf', () => {
  it('makes equal lists of names once', () => {
    expect(sharedRecordOf(['click', 'keydown'])).toBe(
      sharedRecordOf(['click', 'keydown']),
    );
    expect(sharedRecordOf(['click'])).not.toBe(sharedRecordOf(['keydown']));
  });
});
