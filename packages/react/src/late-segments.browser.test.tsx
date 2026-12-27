/**
 * What is typed in a segment while the app still owes an answer to an earlier
 * change (#717): an answer takes nothing away that was typed since, also one
 * with another date, as an app gives that keeps a limit. A value of the app's
 * own replaces it. The answers are given by hand, one by one.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDateField } from './date-field';
import { useDateInput } from './date-input';
import { useDatePicker } from './date-picker';
import { useTimeField } from './time-field';

type Value = string | null;
type Pair = readonly [Value, Value];

let root: Root;
let container: HTMLElement;
const asked: unknown[] = [];
let setIt: (value: never) => void;

beforeEach(() => {
  asked.length = 0;
  // All of it is within the second, however long the page takes: the clock
  // stands still, and a timer of that second never ends.
  vi.useFakeTimers({ toFake: ['Date'] });
  const start = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
    run: () => void,
    ms?: number,
  ) => (ms === 1000 ? 0 : start(run, ms))) as typeof setTimeout);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await releaseInput();
  root.unmount();
  container.remove();
});

const show = (node: ReactNode) => flushSync(() => root.render(node));
/** The app sets a value, as an answer or as its own. */
const answer = (value: Value | Pair) => flushSync(() => setIt(value as never));

function useLate<T>(first: T) {
  const [value, setValue] = useState(first);
  setIt = setValue as never;
  return { value, onValueChange: (next: unknown) => void asked.push(next) };
}

const segments = () => [
  ...container.querySelectorAll<HTMLInputElement>('[data-element="Segment"]'),
];
const texts = () =>
  segments()
    .filter((each) => !each.hidden)
    .map((each) => each.value)
    .join('/');
const type = async (index: number, text: string) => {
  segments()[index]!.focus();
  for (const char of text) await keyboard.press(char);
  // An answer comes in a later task than what asked for it. The field sets a
  // timer to know that, which runs before this one.
  await new Promise<void>((resolve) => setTimeout(resolve));
};
/** `places` of a control, as each kind renders them. */
const inside = (
  getItemProps: (part: 'segment', key: string) => object,
  places: number,
) =>
  Array.from({ length: places }, (_, index) => (
    <input key={index} {...getItemProps('segment', String(index))} />
  ));

function Input({ first }: { first: Value }) {
  const ui = useDateInput({ locale: 'en-US', ...useLate(first) });
  return <div {...ui.parts.root}>{inside(ui.getItemProps, 3)}</div>;
}
function Field({ first }: { first: Value }) {
  const ui = useDateField({ locale: 'en-US', ...useLate(first) });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
    </div>
  );
}
function Time({ first }: { first: Value }) {
  const ui = useTimeField({ locale: 'en-US', ...useLate(first) });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
    </div>
  );
}
/** A preset is a pick, and needs no calendar. */
const PRESETS = [{ key: 'gala', value: '2026-12-17' }];
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const clear = () =>
  flushSync(() =>
    container.querySelector<HTMLElement>('[data-testid=clear]')!.click(),
  );
/** Each answer of an exact app, and what shows after it. */
const answerAll = () =>
  asked.map((value) => {
    answer(value as Value);
    return texts();
  });
const pick = () => flushSync(() => container.querySelector('button')!.click());
function Picker({ first }: { first: Value }) {
  const ui = useDatePicker({
    locale: 'en-US',
    presets: PRESETS,
    ...useLate(first),
  });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
      <button {...ui.getItemProps('preset', 'gala')}>Gala</button>
      <button {...ui.parts.clear} data-testid="clear" />
    </div>
  );
}
function Range({ first }: { first: Pair }) {
  const ui = useDatePicker({
    locale: 'en-US',
    selectionMode: 'range',
    ...useLate(first),
  });
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 6)}</div>
    </div>
  );
}

describe.each([
  ['DateInput', Input],
  ['DateField', Field],
  ['DatePicker', Picker],
])('%s, whose app lets no day pass 20', (_name, Late) => {
  it('takes the app’s day, and keeps the year that is being typed', async () => {
    show(<Late first="2026-04-05" />);
    await type(0, '927');
    await type(2, '20');
    expect(asked).toEqual(['2026-09-05', '2026-09-27']);
    answer('2026-09-05');
    expect(texts()).toBe('09/27/20');
    answer('2026-09-20');
    expect(texts()).toBe('09/20/20');
    await type(2, '');
    for (const digit of '25') await keyboard.press(digit);
    expect(asked.at(-1)).toBe('2025-09-20');
  });

  it('keeps what was asked for since the change that is answered', async () => {
    show(<Late first="2026-04-05" />);
    await type(0, '927');
    // The month was refused, and the day has no answer yet.
    answer('2026-08-05');
    expect(texts()).toBe('08/27/2026');
    answer('2026-08-20');
    expect(texts()).toBe('08/20/2026');
  });

  it('shows the last answer whole, after one with another date', async () => {
    show(<Late first="2026-04-05" />);
    await type(0, '927');
    await type(0, '8');
    expect(asked).toEqual(['2026-09-05', '2026-09-27', '2026-08-27']);
    answer('2026-09-05');
    answer('2020-01-01');
    expect(texts()).toBe('08/01/2020');
    answer('2026-08-27');
    expect(texts()).toBe('08/27/2026');
  });

  it('gives way to a value of the app’s own', async () => {
    show(<Late first="2026-04-05" />);
    await type(0, '9');
    answer('2026-09-05');
    await type(2, '20');
    answer('2027-01-02');
    expect(texts()).toBe('01/02/2027');
    await type(0, '9');
    await type(2, '20');
    vi.setSystemTime(Date.now() + 1000);
    answer('2028-03-04');
    expect(texts()).toBe('03/04/2028');
  });

  it('keeps a segment emptied since', async () => {
    show(<Late first="2026-04-05" />);
    await type(0, '9');
    segments()[2]!.focus();
    await keyboard.press('Delete');
    answer('2026-08-05');
    expect(texts()).toBe('08/05/');
  });

  it('keeps half a date, when one answer was for all changes', async () => {
    // This one is about what happens once that second is over.
    vi.restoreAllMocks();
    show(<Late first="2026-04-05" />);
    await type(0, '');
    await keyboard.press('Delete');
    await type(0, '7');
    await type(1, '');
    await keyboard.press('Delete');
    expect(asked).toEqual([null, '2026-07-05', null]);
    answer(null);
    expect(texts()).toBe('07//2026');
    // As long as an answer is waited for, and some more.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(texts()).toBe('07//2026');
  });
});

it('TimeField keeps the minutes that are being typed', async () => {
  show(<Time first="09:30" />);
  // An app that is open until 5 PM.
  await type(0, '7p');
  await type(1, '4');
  expect(asked.at(-1)).toBe('19:30');
  for (const value of asked.slice(0, -1)) answer(value as string);
  answer('17:00');
  expect(texts()).toBe('05/4/PM');
  await keyboard.press('5');
  expect(asked.at(-1)).toBe('17:45');
});

describe('a DatePicker whose pick has no answer yet', () => {
  it('types on in the date that was picked', async () => {
    show(<Picker first="2026-04-05" />);
    pick();
    await type(1, '2');
    answer('2026-12-17');
    expect(texts()).toBe('12/2/2026');
    await keyboard.press('4');
    expect(asked).toEqual(['2026-12-17', '2026-12-24']);
  });

  it('and in the one the app makes of it', async () => {
    show(<Picker first="2026-04-05" />);
    pick();
    await type(1, '2');
    answer('2027-01-17');
    expect(texts()).toBe('01/2/2027');
  });
});

it('a DatePicker cleared after half a date starts empty', async () => {
  show(<Picker first="2026-04-05" />);
  await type(1, '');
  await keyboard.press('Delete');
  expect([asked, texts()]).toEqual([[null], '04//2026']);
  clear();
  await type(0, '7');
  expect(texts()).toBe('07//');
  answer(null);
  expect(texts()).toBe('07//');
});

it.each([
  ['Clear', clear],
  [
    'a segment that is emptied',
    async () => {
      await type(1, '');
      await keyboard.press('Delete');
    },
  ],
])('an app that cancels an empty date: %s', async (_name, empty) => {
  function Required() {
    const [value, setValue] = useState<Value>('2026-04-05');
    const ui = useDatePicker({
      locale: 'en-US',
      value,
      onValueChange(next, details) {
        asked.push(next);
        if (next === null) details.cancel();
        else setValue(next as Value);
      },
    });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
        <button {...ui.parts.clear} data-testid="clear" />
      </div>
    );
  }
  show(<Required />);
  await empty();
  expect([asked, texts()]).toEqual([[null], '04/05/2026']);
  await type(0, '7');
  expect([asked.at(-1), texts()]).toEqual(['2026-07-05', '07/05/2026']);
});

describe('a range', () => {
  it('keeps the start that is typed as the end is answered', async () => {
    show(<Range first={['2026-04-05', '2026-04-10']} />);
    await type(4, '27');
    await type(1, '1');
    expect(asked).toEqual([['2026-04-05', '2026-04-27']]);
    // The app keeps ranges short, and moves the start.
    answer(['2026-05-20', '2026-05-27']);
    expect(texts()).toBe('05/1/2026/05/27/2026');
  });

  it('keeps the end that is typed as the start is answered', async () => {
    show(<Range first={['2026-04-05', '2026-04-10']} />);
    await type(0, '3');
    await type(5, '20');
    answer(['2026-03-20', '2026-03-22']);
    expect(texts()).toBe('03/20/2026/03/22/20');
    answer(['2027-01-01', '2027-01-02']);
    expect(texts()).toBe('01/01/2027/01/02/2027');
  });
});

describe('an app that answers at once, and keeps a limit', () => {
  const between = (first: string, last: string) => (value: Value) =>
    value === null
      ? value
      : value < first
        ? first
        : value > last
          ? last
          : value;
  const upTo20 = (value: Value) =>
    value && Number(value.slice(-2)) > 20 ? `${value.slice(0, -2)}20` : value;
  interface Limit {
    first: Value;
    limit: (value: Value) => Value;
  }
  function AtOnce({ first, limit }: Limit) {
    const [value, setValue] = useState(first);
    const ui = useDateField({
      locale: 'en-US',
      value,
      onValueChange(next) {
        asked.push(next);
        setValue(limit(next));
      },
    });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
      </div>
    );
  }
  function OpeningHours({ first, limit }: Limit) {
    const [value, setValue] = useState(first);
    const ui = useTimeField({
      locale: 'en-US',
      value,
      onValueChange(next) {
        asked.push(next);
        setValue(limit(next));
      },
    });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
      </div>
    );
  }

  it('shows its date at once, after a limit that it met in silence', async () => {
    const limit = between('2026-12-27', '2027-01-26');
    show(<AtOnce first="2027-01-26" limit={limit} />);
    await type(1, '27');
    await type(2, '2025');
    expect([asked, texts()]).toEqual([
      ['2027-01-27', '2025-01-27'],
      '12/27/2026',
    ]);
    // The next step goes on from there.
    await keyboard.press('ArrowDown');
    expect(asked.at(-1)).toBe('2025-12-27');
  });

  it('shows its time at once', async () => {
    show(<OpeningHours first="08:10" limit={between('08:10', '17:00')} />);
    await type(0, '6');
    await type(1, '59');
    await type(2, 'p');
    expect([asked, texts()]).toEqual([['06:10', '06:59', '18:59'], '05/00/PM']);
  });

  it('is asked again for what it refused', async () => {
    show(<AtOnce first="2026-04-20" limit={upTo20} />);
    await type(1, '27');
    await type(0, '9');
    await type(1, '27');
    expect(asked).toEqual(['2026-04-27', '2026-09-27', '2026-09-27']);
  });
});

describe('a change that is taken back, with an exact app', () => {
  it('typed again', async () => {
    show(<Field first="2026-04-05" />);
    await type(0, '9');
    await type(0, '8');
    await type(0, '9');
    expect(asked).toEqual(['2026-09-05', '2026-08-05', '2026-09-05']);
    expect(answerAll()).toEqual(Array(3).fill('09/05/2026'));
  });

  it('emptied, and typed again', async () => {
    show(<Field first="2026-04-05" />);
    await type(1, '7');
    await type(1, '');
    await keyboard.press('Delete');
    await type(1, '7');
    expect(asked).toEqual(['2026-04-07', null, '2026-04-07']);
    expect(answerAll()).toEqual(Array(3).fill('04/07/2026'));
  });

  it('up, up, down, and down once more', async () => {
    show(<Picker first="2026-04-10" />);
    await type(1, '');
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown']) {
      await keyboard.press(key);
    }
    answer('2026-04-11');
    answer('2026-04-12');
    expect(texts()).toBe('04/11/2026');
    await keyboard.press('ArrowDown');
    answer('2026-04-11');
    expect([asked.at(-1), texts()]).toEqual(['2026-04-10', '04/10/2026']);
  });
});

describe('a range whose app moves the other date', () => {
  it.each([
    ['start', 2, 4, '20', [null, '2026-04-10'], ['2026-04-13', '2026-04-20']],
    ['end', 5, 1, '8', ['2026-04-05', null], ['2026-04-08', '2026-04-15']],
  ] as const)(
    'shows the %s that it fills in for half a one',
    async (_end, year, day, digits, half, filled) => {
      show(<Range first={['2026-04-05', '2026-04-10']} />);
      await type(year, '');
      await keyboard.press('Delete');
      expect(asked).toEqual([half]);
      answer(half);
      await type(day, digits);
      answer(filled);
      expect(asked).toHaveLength(2);
      expect(texts()).toBe(
        filled
          .map((date) => {
            const [y, m, d] = date.split('-');
            return `${m}/${d}/${y}`;
          })
          .join('/'),
      );
    },
  );

  it('keeps the end that was asked for since', async () => {
    show(<Range first={['2026-04-05', '2026-04-10']} />);
    await type(1, '8');
    await type(4, '20');
    expect(asked).toEqual([
      ['2026-04-08', '2026-04-10'],
      ['2026-04-08', '2026-04-20'],
    ]);
    // It keeps ranges five days long.
    answer(['2026-04-08', '2026-04-13']);
    expect(texts()).toBe('04/08/2026/04/20/2026');
    await type(5, '20');
    answer(['2026-04-08', '2026-04-20']);
    expect(texts()).toBe('04/08/2026/04/20/20');
  });

  it('builds on the end that was asked for since', async () => {
    show(<Range first={['2026-04-05', '2026-04-10']} />);
    await type(1, '8');
    await type(4, '20');
    answer(['2026-04-08', '2026-04-13']);
    await type(3, '5');
    expect(asked.at(-1)).toEqual(['2026-04-08', '2026-05-20']);
  });

  it('takes the answer to the end for its own, when the start was met in silence', async () => {
    show(<Range first={['2026-04-05', '2026-04-10']} />);
    await type(1, '4');
    await type(4, '28');
    // The start stays as it was, so this isn't its answer.
    answer(['2026-04-05', '2026-04-20']);
    expect(texts()).toMatch(/04\/20\/2026$/);
  });
});

it.each([
  ['09:30', '12/17/2026/10/15/AM'],
  ['11:30', '12/17/2026/12/15/PM'],
])(
  'an arrow on the hour after a pick steps from %s, as it shows',
  async (time, text) => {
    function WithTime() {
      const ui = useDatePicker({
        locale: 'en-US',
        granularity: 'minute',
        presets: [{ key: 'gala', value: '2026-12-17T19:15' }],
        ...useLate<Value>(`2026-04-05T${time}`),
      });
      return (
        <div {...ui.parts.root}>
          <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 6)}</div>
          <button {...ui.getItemProps('preset', 'gala')}>Gala</button>
        </div>
      );
    }
    show(<WithTime />);
    pick();
    await type(3, '');
    await keyboard.press('ArrowUp');
    expect(texts()).toBe(text);
  },
);

it('an hour cycle that changes between two answers', async () => {
  let setCycle: (cycle: 12 | 24) => void;
  function Cycle() {
    const [hourCycle, set] = useState<12 | 24>(12);
    setCycle = set;
    const ui = useTimeField({
      locale: 'en-US',
      hourCycle,
      ...useLate<Value>('09:30'),
    });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 3)}</div>
      </div>
    );
  }
  show(<Cycle />);
  await type(0, '7p');
  await type(1, '45');
  expect(asked).toEqual(['07:30', '19:30', '19:45']);
  answer('07:30');
  flushSync(() => setCycle(24));
  answer('17:00');
  expect(texts()).toMatch(/^17\/45/);
  answer('19:45');
  expect(texts()).toMatch(/^19\/45/);
});

it('a clear that had to wait has its second from when the app is asked', async () => {
  show(<Picker first={null} />);
  pick();
  later(50);
  clear();
  expect(asked).toEqual(['2026-12-17']);
  later(550);
  answer('2026-12-17');
  expect(asked).toEqual(['2026-12-17', null]);
  later(300);
  await type(1, '2');
  later(299);
  // It lets no field be empty.
  answer('2026-12-24');
  expect(texts()).toBe('12/2/2026');
});

describe('a range picked while an earlier change has no answer yet (#737)', () => {
  const places = (count: number) =>
    Array.from({ length: count }, (_, index) => String(index));
  let openIt: () => void;
  function Trip() {
    const [isOpen, setOpen] = useState(false);
    openIt = () => flushSync(() => setOpen(true));
    const ui = useDatePicker({
      locale: 'en-US',
      selectionMode: 'range',
      isOpen,
      presets: [{ key: 'gala', value: ['2026-04-02', '2026-04-03'] }],
      ...useLate<Pair | null>(['2026-04-05', '2026-04-10']),
    });
    return (
      <div {...ui.parts.root}>
        <div {...ui.parts.wrapper}>{inside(ui.getItemProps, 6)}</div>
        <button {...ui.parts.clear} data-testid="clear" />
        <div {...ui.parts.popover}>
          <button {...ui.getItemProps('preset', 'gala')} data-testid="gala" />
          <div {...ui.parts.calendar}>
            <table {...ui.getItemProps('grid', '0')}>
              <tbody>
                {places(6).map((week) => (
                  <tr key={week} {...ui.getItemProps('week', week)}>
                    {places(7).map((_, at) => {
                      const key = String(Number(week) * 7 + at);
                      return (
                        <td key={key} {...ui.getItemProps('day', key)}>
                          <span {...ui.getItemProps('dayNumber', key)} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }
  const press = (selector: string) =>
    flushSync(() => container.querySelector<HTMLElement>(selector)!.click());
  const pressDay = (day: number) =>
    press(`[data-element="Day"][aria-label$=" April ${day}, 2026"]`);

  const CHANGES: [string, () => unknown, Pair | null][] = [
    ['typing', () => type(1, '7'), ['2026-04-07', '2026-04-10']],
    ['Clear', clear, null],
    [
      'a preset',
      () => press('[data-testid=gala]'),
      ['2026-04-02', '2026-04-03'],
    ],
  ];

  it.each(CHANGES)(
    'keeps its first day as %s is answered',
    async (_name, change, given) => {
      show(<Trip />);
      await change();
      expect(asked).toEqual([given]);
      openIt();
      pressDay(12);
      answer(given as Pair);
      pressDay(14);
      expect(asked.at(-1)).toEqual(['2026-04-12', '2026-04-14']);
    },
  );

  it('also by an answer with other dates', async () => {
    show(<Trip />);
    await type(1, '7');
    openIt();
    pressDay(12);
    answer(['2026-04-08', '2026-04-11']);
    pressDay(14);
    expect(asked.at(-1)).toEqual(['2026-04-12', '2026-04-14']);
  });

  it('gives way to a value of the app’s own', () => {
    show(<Trip />);
    openIt();
    pressDay(12);
    answer(['2026-04-20', '2026-04-21']);
    pressDay(14);
    expect(asked).toEqual([]);
    pressDay(16);
    expect(asked).toEqual([['2026-04-14', '2026-04-16']]);
  });

  it('gives way to one that comes after that second', async () => {
    show(<Trip />);
    await type(1, '7');
    openIt();
    pressDay(12);
    later(1000);
    answer(['2026-04-20', '2026-04-21']);
    pressDay(14);
    expect(asked).toHaveLength(1);
  });
});
