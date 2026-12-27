import { afterEach, expect, it, vi } from 'vitest';

import { noteDropped } from '../runtime/change';
import { createAsked } from './asked';

afterEach(() => void vi.useRealTimers());

/** An owner that holds `value`, and answers when told to. */
function mount(value: string, soon?: number) {
  let held = value;
  let onValue: ((value: string, previous: string) => void) | undefined;
  const asked = createAsked(
    {
      watch(_read, callback) {
        onValue = callback as never;
      },
      effect: () => undefined,
    },
    () => held,
    Object.is,
    soon,
  );
  return {
    asked,
    ask: (key: string) => asked.ask(key, () => true),
    answer(next: string) {
      const previous = held;
      held = next;
      if (next !== previous) onValue?.(next, previous);
    },
  };
}

it('the value held is another one until the last asked for is there', () => {
  const { asked, ask, answer } = mount('0');
  expect(asked.isOther('0')).toBe(false);
  ask('100');
  expect(asked.isOther('0')).toBe(true);
  expect(asked.isOther('100')).toBe(false);
  answer('100');
  expect(asked.isOther('0')).toBe(false);
});

it('hands on whether an older one waits, and what became of it', () => {
  const { asked, ask } = mount('0');
  const run = vi.fn(() => true);
  expect(asked.ask('100', run)).toBe(true);
  expect(run).toHaveBeenLastCalledWith(false);
  expect(asked.ask('0', run)).toBe(true);
  expect(run).toHaveBeenLastCalledWith(true);
  ask('0');
  // Asked for last already.
  expect(asked.isOther('0')).toBe(false);
});

it('a change that is canceled waits for nothing', () => {
  const { asked } = mount('0');
  expect(asked.ask('100', () => false)).toBe(false);
  expect(asked.isOther('0')).toBe(false);
});

it('nor does one that a bindable drops', () => {
  const { asked } = mount('0');
  asked.ask('0.2', () => {
    noteDropped();
    return true;
  });
  expect(asked.isOther('0')).toBe(false);
});

it('an owner’s own value answers all of them', () => {
  const { asked, ask, answer } = mount('0');
  ask('10');
  ask('20');
  answer('5');
  expect(asked.isOther('5')).toBe(false);
});

it('says whether what came was an answer', () => {
  const { asked, ask, answer } = mount('0');
  answer('1');
  expect(asked.wasAnswer()).toBe(false);
  ask('10');
  expect(asked.isPending()).toBe(true);
  answer('10');
  expect([asked.wasAnswer(), asked.isPending()]).toEqual([true, false]);
  ask('20');
  answer('5');
  expect([asked.wasAnswer(), asked.isPending()]).toEqual([false, false]);
});

it('soon after, another value answers the oldest alone', () => {
  vi.useFakeTimers();
  const { asked, ask, answer } = mount('0', 1000);
  ask('90');
  ask('30');
  answer('60');
  expect([asked.wasAnswer(), asked.isPending()]).toEqual([true, true]);
  answer('30');
  expect([asked.wasAnswer(), asked.isPending()]).toEqual([true, false]);
  answer('60');
  expect(asked.wasAnswer()).toBe(false);
  ask('90');
  ask('30');
  vi.advanceTimersByTime(1500);
  answer('5');
  expect([asked.wasAnswer(), asked.isPending()]).toEqual([false, false]);
});
