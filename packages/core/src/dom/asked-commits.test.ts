/** When `createAsked` commits a gesture, and what a next one changes (#671). */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { noteDropped } from '../runtime/change';
import { createAsked } from './asked';

afterEach(() => void vi.useRealTimers());

/** An owner that holds `value`; `set()` is its answer, a new object each time. */
function owner(first = 0) {
  let value = { at: first };
  let watcher!: (value: unknown, previous: unknown) => void;
  let stop!: () => void;
  const commits: number[] = [];
  const asked = createAsked(
    {
      watch: (_read, callback) => void (watcher = callback as typeof watcher),
      effect: (run) => void (stop = run()),
    },
    () => value,
    (a, b) => a.at === b.at,
  );
  const report = () => commits.push(value.at);
  return {
    asked,
    commits,
    stop: () => stop(),
    value: () => value.at,
    ask: (at: number) => asked.ask({ at }, () => true),
    end: () => asked.end(report),
    once: (at: number) =>
      asked.once(() => asked.ask({ at }, () => true), report),
    /** What a gesture that is taken back asks for. */
    taken() {
      const back: number[] = [];
      asked.back((to) => {
        asked.ask(to, () => true);
        back.push(to.at);
      }, report);
      return back;
    },
    set(at: number) {
      const previous = value;
      value = { at };
      watcher(value, previous);
    },
  };
}

it('commits what a gesture reached, then its last value', () => {
  const { commits, ask, end, set } = owner();
  for (const at of [10, 20, 30]) ask(at);
  set(10);
  end();
  expect(commits).toEqual([10]);
  set(20);
  expect(commits).toEqual([10]);
  set(30);
  expect(commits).toEqual([10, 30]);
  set(0);
  set(30);
  expect(commits).toEqual([10, 30]);
});

it('commits the last value once where the owner skips the ones between', () => {
  const { commits, ask, end, set } = owner();
  for (const at of [10, 20, 30]) ask(at);
  end();
  set(30);
  expect(commits).toEqual([30]);
});

it('commits a last value that it had reached before once', () => {
  const { commits, ask, end, set } = owner();
  ask(10);
  set(10);
  ask(20);
  ask(10);
  end();
  expect(commits).toEqual([10]);
  set(20);
  set(10);
  expect(commits).toEqual([10]);
});

it('waits on while the owner renders what it has', () => {
  const { commits, once, set } = owner();
  once(10);
  set(0);
  expect(commits).toEqual([]);
  set(10);
  expect(commits).toEqual([10]);
});

it('commits nothing once the owner sets a value of its own', () => {
  const { commits, ask, end, set } = owner();
  ask(10);
  end();
  set(5);
  set(10);
  expect(commits).toEqual([]);
});

it('commits a value taken back to that shows already, though older ones wait', () => {
  vi.useFakeTimers();
  const { commits, ask, end, set, taken } = owner();
  ask(10);
  ask(20);
  end();
  // On its way to 20, and another gesture starts from here, a while later.
  set(10);
  vi.advanceTimersByTime(1000);
  ask(30);
  expect(taken()).toEqual([10]);
  // An owner that answers 20, 30 and 10 at once changes nothing.
  expect(commits).toEqual([10]);
});

it('a next request drops the commit that waits, a gesture without one does not', () => {
  const { commits, ask, end, set, taken } = owner();
  ask(10);
  end();
  expect(taken()).toEqual([]);
  end();
  set(10);
  expect(commits).toEqual([10]);
  ask(20);
  end();
  ask(30);
  set(20);
  expect(commits).toEqual([10]);
  // Where the gesture began: with what was asked for last.
  expect(taken()).toEqual([20]);
});

it('a change that ends at once leaves the gesture around it its start', () => {
  const { commits, ask, once, set, taken } = owner();
  ask(10);
  set(10);
  once(20);
  set(20);
  expect(commits).toEqual([20]);
  expect(taken()).toEqual([0]);
});

it('a gesture that is back where it began has nothing to take back', () => {
  const { ask, set, taken } = owner();
  ask(10);
  set(10);
  ask(0);
  set(0);
  expect(taken()).toEqual([]);
  // The next one starts anew.
  set(5);
  ask(10);
  expect(taken()).toEqual([5]);
});

it.each([
  ['canceled', () => false],
  [
    'dropped, as its owner holds that value already,',
    () => {
      noteDropped();
      return true;
    },
  ],
])('a change that is %s waits for nothing, and drops no commit', (_, run) => {
  const { asked, commits, ask, end, set } = owner();
  asked.ask({ at: 10 }, run);
  end();
  set(10);
  expect(commits).toEqual([]);
  ask(20);
  end();
  asked.ask({ at: 30 }, run);
  end();
  set(20);
  expect(commits).toEqual([20]);
});

it('a gesture goes back to what was asked for before it, for a second (#699)', () => {
  vi.useFakeTimers();
  for (const [after, back] of [
    [999, 21],
    [1000, 20],
  ] as const) {
    const { commits, ask, end, set, taken } = owner(20);
    ask(21);
    end();
    vi.advanceTimersByTime(after);
    ask(75);
    expect(taken()).toEqual([back]);
    for (const at of [21, 75, back]) set(at);
    expect(commits).toEqual(back === 21 ? [21] : []);
  }
});

it('answered, a change before the gesture is what it goes back to', () => {
  const { ask, end, set, taken } = owner(20);
  ask(21);
  end();
  // The owner has a limit of its own.
  set(15);
  ask(75);
  expect(taken()).toEqual([15]);
});

it('a gesture that begins on a passing value commits where it ends', () => {
  vi.useFakeTimers();
  const { commits, ask, end, set, taken } = owner();
  for (const at of [20, 10]) ask(at);
  end();
  set(20);
  // Goes on from 20, which is on its way to 10, and is taken back.
  vi.advanceTimersByTime(1000);
  ask(30);
  expect(taken()).toEqual([20]);
  for (const at of [10, 30, 20]) set(at);
  expect(commits).toEqual([20]);
});

/** Whole numbers below `end`, the same in each run. */
function numbers(seed: number) {
  let at = seed * 7919;
  return (end: number) => (at = (at * 48271) % 2147483647) % end;
}

it.each([
  ['late', 4],
  ['late, with a limit that it answers at once', 2],
])('random gestures end on what was committed last: %s', (_, limit) => {
  for (let seed = 1; seed <= 3000; seed++) {
    const next = numbers(seed);
    const { asked, value, commits, ask, end, set, taken } = owner();
    const answers: number[] = [];
    const log: string[] = [];
    const answer = () => {
      const at = answers.shift();
      if (at === undefined) return;
      log.push(`is ${at}`);
      set(Math.min(at, limit));
    };
    const request = (at: number) => {
      if (at === value() && !asked.isOther({ at })) return;
      log.push(`ask ${at}`);
      ask(at);
      answers.push(at);
      if (limit < 4) answer();
    };
    for (let gesture = 0; gesture < 3; gesture++) {
      for (let step = next(4); step > 0; step--) {
        request(next(4));
        while (next(3) === 0) answer();
      }
      if (next(3) === 0) {
        log.push('Escape');
        for (const at of taken()) {
          answers.push(at);
          if (limit < 4) answer();
        }
      } else {
        log.push('end');
        end();
      }
      while (next(3) === 0) answer();
    }
    while (answers.length > 0) answer();
    expect(commits.at(-1) ?? 0, log.join(', ')).toBe(value());
  }
});

it('a refused change during a gesture leaves the gesture its commit', () => {
  const { commits, ask, end, once, set } = owner();
  ask(10);
  set(10);
  once(20);
  end();
  expect(commits).toEqual([10]);
});

it('a change that commits during a gesture is not committed again at its end', () => {
  const { asked, commits, ask, end, set } = owner();
  ask(10);
  set(10);
  asked.once(
    () =>
      asked.ask({ at: 20 }, () => {
        set(20);
        return true;
      }),
    () => commits.push(20),
  );
  end();
  expect(commits).toEqual([20]);
});

it('a change that ends at once commits what its owner sets right after', () => {
  vi.useFakeTimers();
  const { commits, once, set } = owner();
  once(80);
  set(50);
  expect(commits).toEqual([50]);
  // Not twice, and the owner's own later on is no answer.
  once(80);
  set(60);
  set(50);
  once(80);
  vi.advanceTimersByTime(200);
  set(70);
  expect(commits).toEqual([50, 60]);
});

it('right after one, a value asked for before is still a passing one', () => {
  const { commits, ask, end, once, set } = owner();
  ask(10);
  end();
  once(20);
  set(10);
  expect(commits).toEqual([]);
  set(20);
  expect(commits).toEqual([20]);
});

it('one that asks for nothing leaves a commit that waits as it was', () => {
  const { asked, commits, ask, end, set } = owner();
  ask(10);
  end();
  asked.once(
    () => false,
    () => commits.push(-1),
  );
  set(5);
  expect(commits).toEqual([]);
});

it('each change that ends at once has its own time for the answer', () => {
  vi.useFakeTimers();
  const { commits, once, set } = owner();
  once(80);
  vi.advanceTimersByTime(90);
  once(70);
  vi.advanceTimersByTime(20);
  set(50);
  expect(commits).toEqual([50]);
});

it('an answer that goes back to what was committed last commits nothing', () => {
  const { commits, ask, end, once, set } = owner();
  ask(10);
  set(10);
  once(80);
  set(0);
  end();
  expect(commits).toEqual([]);
});

it('stopped right after such a change, it leaves no timer and hears no answer', () => {
  vi.useFakeTimers();
  const { commits, once, set, stop } = owner();
  once(80);
  stop();
  expect(vi.getTimerCount()).toBe(0);
  // Started again elsewhere: a value of the owner's own.
  set(50);
  expect(commits).toEqual([]);
});

/** 100 was committed last, and a form's reset asked for 20 (#716). */
const afterReset = (isAnswered: boolean) => {
  const all = owner(20);
  all.ask(100);
  all.end();
  all.set(100);
  all.asked.reset({ at: 20 });
  if (isAnswered) all.set(20);
  expect(all.commits.splice(0)).toEqual([100]);
  return all;
};

describe.each([
  ['answered', true],
  ['unanswered', false],
])('after a reset that is %s', (_, isAnswered) => {
  it.each([
    ['a change back to the value committed last commits it', [100], [100]],
    ['another change commits that one', [99], [99]],
    ['a drag away and back to its value commits nothing', [50, 20], []],
    ['nothing commits nothing', [], []],
  ])('%s', (_name, steps, expected) => {
    const { ask, end, set, commits } = afterReset(isAnswered);
    for (const at of steps) ask(at);
    end();
    if (!isAnswered) set(20);
    for (const at of steps) set(at);
    expect(commits).toEqual(expected);
  });

  it('a change that ends at once commits that one', () => {
    const { once, set, commits } = afterReset(isAnswered);
    once(99);
    if (!isAnswered) set(20);
    set(99);
    expect(commits).toEqual([99]);
  });

  it('a drag that is taken back goes back to its value', () => {
    const { ask, taken, set, commits } = afterReset(isAnswered);
    ask(50);
    expect(taken()).toEqual([20]);
    if (!isAnswered) set(20);
    for (const at of [50, 20]) set(at);
    expect(commits).toEqual([]);
  });
});

it('a reset answered in the middle of a drag isn’t committed as it ends', () => {
  const { ask, end, set, commits } = afterReset(false);
  ask(99);
  set(20);
  end();
  expect(commits).toEqual([]);
  set(99);
  expect(commits).toEqual([99]);
});

it('back to the reset’s value after a commit is committed', () => {
  const { ask, end, set, commits } = afterReset(false);
  for (const at of [100, 20]) {
    ask(at);
    end();
  }
  for (const at of [20, 100, 20]) set(at);
  expect(commits).toEqual([100, 20]);
});

it('a reset counts no longer once the owner set a value of its own', () => {
  const { ask, end, set, commits } = afterReset(true);
  set(70);
  ask(20);
  end();
  set(20);
  expect(commits).toEqual([20]);
});

it('a commit after a reset is what the next one compares with', () => {
  const { ask, end, set, commits } = afterReset(false);
  for (const at of [99, 20]) {
    ask(at);
    end();
  }
  for (const at of [20, 99, 20]) set(at);
  expect(commits.at(-1) ?? 20).toBe(20);
  ask(99);
  end();
  set(99);
  ask(20);
  end();
  set(20);
  expect(commits.slice(-2)).toEqual([99, 20]);
});

it('a reset drops a commit that waits', () => {
  const { ask, end, set, asked, commits } = owner(20);
  ask(100);
  end();
  asked.reset({ at: 20 });
  set(100);
  set(20);
  expect(commits).toEqual([]);
});

it('a reset in the middle of a gesture leaves the gesture its start', () => {
  const { ask, asked, set, taken } = owner(20);
  ask(50);
  set(50);
  asked.reset({ at: 10 });
  expect(taken()).toEqual([20]);
});
