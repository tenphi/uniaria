import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createCountdowns } from './countdowns';
import type { ToastRecord } from './queue';
import { createToastQueue, laneOf } from './queue';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const START = 1000;

function start() {
  const queue = createToastQueue();
  const id = queue.add({ title: 'Saved', duration: START });
  const ended: ToastRecord[] = [];
  const countdowns = createCountdowns((record) => ended.push(record));
  const record = () => laneOf(queue)!.records.get(id)!;
  return { queue, id, record, countdowns, ended };
}

it('ends a toast once its time is up, once', () => {
  const { record, countdowns, ended } = start();
  countdowns.run([record()]);
  vi.advanceTimersByTime(999);
  // Told again of what already runs, it doesn't start over.
  countdowns.run([record()]);
  expect(ended).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(ended).toEqual([record()]);
  vi.advanceTimersByTime(START);
  expect(ended).toHaveLength(1);
});

it('keeps the time left over a pause, also for another region', () => {
  const { record, countdowns, ended } = start();
  countdowns.run([record()]);
  vi.advanceTimersByTime(700);
  countdowns.run([]);
  expect(record().timeLeft).toBe(300);
  vi.advanceTimersByTime(60_000);
  expect(ended).toEqual([]);
  const other = createCountdowns((each) => ended.push(each));
  other.run([record()]);
  vi.advanceTimersByTime(299);
  expect(ended).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(ended).toEqual([record()]);
});

it('starts again after an update', () => {
  const { queue, id, record, countdowns, ended } = start();
  countdowns.run([record()]);
  vi.advanceTimersByTime(900);
  queue.update(id, { title: 'Saved again' });
  countdowns.run([record()]);
  vi.advanceTimersByTime(999);
  expect(ended).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(ended).toEqual([record()]);
});

it('starts no timer for a toast that stays', () => {
  const { queue, id, record, countdowns } = start();
  queue.update(id, { duration: null });
  countdowns.run([record()]);
  expect(vi.getTimerCount()).toBe(0);
});
