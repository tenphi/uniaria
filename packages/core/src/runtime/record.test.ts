import { describe, expect, it, vi } from 'vitest';

import {
  handlersOf,
  isBatched,
  recordOf,
  sharedRecordOf,
  viewOf,
} from './record';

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

describe('viewOf', () => {
  it('reads by name, each record from its own reader', () => {
    const view = viewOf(['root', 'label']);
    const one = view((name) => `1 ${name}`);
    const two = view((name) => `2 ${name}`);
    expect([one.root, two.label]).toEqual(['1 root', '2 label']);
  });
});

describe('handlersOf', () => {
  it('reads a handler as its event comes, and runs it in a batch', () => {
    const calls: string[] = [];
    const read = vi.fn(() => ({
      click: (event: string, key: string) => calls.push(`${event} on ${key}`),
    }));
    const handlers = handlersOf(['click', 'keydown'])(read, (run) => {
      calls.push('batch');
      run();
      calls.push('end');
    });
    expect(Object.keys(handlers)).toEqual(['click', 'keydown']);
    expect(read).not.toHaveBeenCalled();

    handlers.click!('pressed' as never, 'row');
    expect(calls).toEqual(['batch', 'pressed on row', 'end']);
    // One of the types may have no handler for now.
    handlers.keydown!('typed' as never, '');
    expect(calls).toHaveLength(5);
  });

  it('marks what it made, which the runtime then leaves alone', () => {
    const handlers = handlersOf(['click'])(
      () => ({}),
      (run) => run(),
    );
    expect(isBatched(handlers)).toBe(true);
    expect(isBatched({ click: () => undefined })).toBe(false);
  });
});
