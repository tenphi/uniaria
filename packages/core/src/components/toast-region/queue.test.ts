import { describe, expect, it, vi } from 'vitest';

import { createToastQueue, durationOf, laneOf } from './queue';

describe('createToastQueue', () => {
  it('lists the newest first, in one array until something changes', () => {
    const queue = createToastQueue();
    const first = queue.add({ title: 'First' });
    const second = queue.add({ title: 'Second' });
    expect(queue.toasts().map(({ id }) => id)).toEqual([second, first]);
    expect(queue.toasts()).toBe(queue.toasts());
    const before = queue.toasts();
    queue.close(first);
    expect(queue.toasts()).not.toBe(before);
  });

  it('generates ids that no toast in the queue has', () => {
    const queue = createToastQueue();
    queue.add({ id: 'toast-1', title: 'Mine' });
    const ids = [queue.add({ title: 'A' }), queue.add({ title: 'B' })];
    expect(new Set(['toast-1', ...ids]).size).toBe(3);
  });

  it('updates a toast in place, and none that is gone', () => {
    const queue = createToastQueue();
    const id = queue.add({ title: 'Uploading…', duration: null });
    queue.add({ title: 'Newer' });
    expect(queue.update(id, { title: 'Uploaded', duration: 100 })).toBe(true);
    expect(queue.toasts()[1]).toEqual({
      id,
      title: 'Uploaded',
      duration: 100,
    });
    queue.close(id);
    expect(queue.update(id, { title: 'Too late' })).toBe(false);
    expect(queue.toasts()).toHaveLength(1);
  });

  it('add() with the id of a toast updates it, or adds it again', () => {
    const queue = createToastQueue();
    queue.add({ id: 'upload', title: 'Uploading…' });
    expect(queue.add({ id: 'upload', title: 'Uploaded' })).toBe('upload');
    expect(queue.toasts()).toHaveLength(1);
    queue.close('upload');
    queue.add({ id: 'upload', title: 'Failed' });
    expect(queue.toasts()).toEqual([{ id: 'upload', title: 'Failed' }]);
  });

  it('closeAll() closes the newest first, each with its reason', () => {
    const queue = createToastQueue();
    const closed: string[] = [];
    for (const title of ['A', 'B']) {
      queue.add({
        title,
        onDismiss: ({ reason, source }) =>
          closed.push(`${title} ${reason} ${source}`),
      });
    }
    queue.closeAll();
    expect(closed).toEqual(['B action programmatic', 'A action programmatic']);
    expect(queue.toasts()).toEqual([]);
  });

  it('tells its listeners once per change, and none that left', () => {
    const queue = createToastQueue();
    const listener = vi.fn();
    const stop = queue.subscribe(listener);
    const id = queue.add({ title: 'A' });
    queue.add({ title: 'B' });
    queue.closeAll();
    expect(listener).toHaveBeenCalledTimes(3);
    queue.close(id);
    queue.closeAll();
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    queue.add({ title: 'C' });
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('takes a toast added while it tells of another', () => {
    const queue = createToastQueue();
    let hasAdded = false;
    queue.subscribe(() => {
      if (hasAdded) return;
      hasAdded = true;
      queue.add({ title: 'From a listener' });
    });
    queue.add({ title: 'First' });
    expect(queue.toasts().map(({ title }) => title)).toEqual([
      'From a listener',
      'First',
    ]);
  });

  it('marks only a toast whose text changed to be read again', () => {
    const queue = createToastQueue();
    const id = queue.add({ title: 'A' });
    const record = () => laneOf(queue)!.records.get(id)!;
    record().isUnread = false;
    queue.update(id, { duration: 100 });
    expect(record().isUnread).toBe(false);
    queue.update(id, { type: 'error' });
    expect(record().isUnread).toBe(true);
  });
});

describe('durationOf', () => {
  it('is 5 seconds, or until dismissed with an action', () => {
    expect(durationOf({ id: 'a' })).toBe(5000);
    expect(durationOf({ id: 'a', action: { label: 'Undo' } })).toBe(null);
    expect(
      durationOf({ id: 'a', action: { label: 'Undo' }, duration: 9 }),
    ).toBe(9);
    expect(durationOf({ id: 'a', duration: null })).toBe(null);
  });

  it('is until dismissed for a time no timer can wait', () => {
    expect(durationOf({ id: 'a', duration: Infinity })).toBe(null);
    expect(durationOf({ id: 'a', duration: 2 ** 31 })).toBe(null);
    expect(durationOf({ id: 'a', duration: 2 ** 31 - 1 })).toBe(2 ** 31 - 1);
  });
});
