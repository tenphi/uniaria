/**
 * DatePicker in React: hydrated over what the server wrote, the first
 * opening, whose days are written before it shows, and a value its owner
 * holds, there as the button gets focus or late.
 */

import type {
  DatePickerSelectionMode,
  DatePickerValueOf,
} from '@uniaria/core/date-picker';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useDatePicker, useDatePickerState } from './date-picker';
import { countStarts, hydrated } from './hydration.fixture';

type Props<M extends DatePickerSelectionMode> = NonNullable<
  Parameters<typeof useDatePicker<M>>[0]
>;

const range = (length: number) =>
  Array.from({ length }, (_, index) => String(index));

let root: Root | undefined;

/** With `end`, a range's end from that place on; and presets by key. */
function Due<M extends DatePickerSelectionMode = 'single'>({
  end,
  keys = [],
  isLate = false,
  ...props
}: Props<M> & { end?: number; keys?: readonly string[]; isLate?: boolean }) {
  const picker = useDatePicker({
    today: '2026-12-23',
    ...props,
  });
  const { parts, getItemProps } = picker;
  const isOpen = useDatePickerState(picker, (state) => state.isOpen);
  // `isLate`: the calendar is rendered only while the popover is open.
  const hasCalendar = !isLate || isOpen;
  return (
    <div {...parts.root}>
      <span {...parts.label}>Due date</span>
      <div {...parts.wrapper}>
        <span {...parts.startInput}>
          {range(3).map((key) => (
            <span key={key}>
              <input {...getItemProps('segment', key)} />
              <span {...getItemProps('separator', key)} />
            </span>
          ))}
        </span>
        {end !== undefined && (
          <span {...parts.endInput}>
            {range(3).map((key) => (
              <input
                key={key}
                {...getItemProps('segment', String(end + Number(key)))}
              />
            ))}
          </span>
        )}
        <button {...parts.clear}>×</button>
        <button {...parts.trigger}>▾</button>
      </div>
      <div {...parts.popover}>
        {keys.map((key) => (
          <button key={key} {...getItemProps('preset', key)}>
            {key}
          </button>
        ))}
        {hasCalendar && (
          <div {...parts.calendar}>
            <h2 {...parts.heading} />
            <table {...getItemProps('grid', '0')}>
              <tbody>
                {range(6).map((week) => (
                  <tr key={week} {...getItemProps('week', week)}>
                    {range(7).map((at) => {
                      const place = String(Number(week) * 7 + Number(at));
                      return (
                        <td key={at} {...getItemProps('day', place)}>
                          <span {...getItemProps('dayNumber', place)} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const part = (name: string) =>
  document.querySelector<HTMLElement>(`[data-element="${name}"]`)!;
const texts = () =>
  Array.from(
    document.querySelectorAll<HTMLInputElement>('[data-element="Segment"]'),
    (input) => input.value,
  );
const dayNumbers = () =>
  Array.from(
    document.querySelectorAll('[data-element="DayNumber"]'),
    (each) => each.textContent,
  ).filter(Boolean);
const dayNamed = (name: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>('[data-element="Day"]'),
  ).find((day) => day.ariaLabel?.startsWith(name));

function server(app: React.ReactElement) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  return container;
}

function render(app: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(app));
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('hydrates over a closed picker without a warning, and opens on its date', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = countStarts(
    <StrictMode>
      <Due locale="de" defaultValue="2026-04-05" />
    </StrictMode>,
  );
  const container = server(app);
  expect(texts()).toEqual(['05', '04', '2026']);
  expect(dayNumbers()).toEqual([]);
  root = hydrateRoot(container, app);
  await hydrated(app);
  expect(part('Separator').textContent).toBe('.');
  expect(error).not.toHaveBeenCalled();
  part('Trigger').focus();
  await keyboard.press('Enter');
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Sonntag, 5\. April 2026/);
});

it('hydrates one that starts open, and opens it then', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = (
    <StrictMode>
      <Due locale="en-US" defaultValue="2026-04-05" defaultOpen />
    </StrictMode>
  );
  const container = server(app);
  // Their numbers come once the page runs, as a calendar's do.
  expect(dayNamed('Sunday, April 5, 2026')).toBeTruthy();
  root = hydrateRoot(container, app);
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Sunday, April 5, 2026/);
  expect(part('Popover').matches(':popover-open')).toBe(true);
  expect(error).not.toHaveBeenCalled();
});

it('has its days by the time it shows, the first time too', async () => {
  render(<Due locale="en-US" defaultValue="2026-04-05" />);
  const popover = part('Popover');
  const seen: number[] = [];
  const showPopover = popover.showPopover.bind(popover);
  popover.showPopover = (options) => {
    seen.push(dayNumbers().length);
    showPopover(options);
  };
  await pointer.click(part('Trigger'));
  await expect.poll(() => popover.matches(':popover-open')).toBe(true);
  expect(seen).toEqual([30]);
});

it('gives focus back once a value React holds is on the button', async () => {
  function App() {
    const [date, setDate] = useState<string | null>('2026-12-15');
    return <Due locale="en-US" value={date} onValueChange={setDate} />;
  }
  render(<App />);
  const trigger = part('Trigger');
  trigger.focus();
  await keyboard.press('Enter');
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Tuesday, December 15/);
  const names: (string | null)[] = [];
  trigger.addEventListener('focus', () => names.push(trigger.ariaLabel));
  await keyboard.press('ArrowRight');
  await keyboard.press('Enter');
  await expect.poll(() => document.activeElement).toBe(trigger);
  expect(names).toEqual(['Choose date, Wednesday, December 16, 2026']);
});

it('takes a value its owner stores 300 ms later, and types on meanwhile', async () => {
  // Noted by the owner right before it stores the value: a slow runner may
  // take longer than its 300 ms to answer a key press.
  const before: unknown[] = [];
  function App() {
    const [date, setDate] = useState<string | null>('2026-12-15');
    return (
      <Due
        locale="en-US"
        value={date}
        shouldOpenOnPress
        onValueChange={(next) =>
          void setTimeout(() => {
            before.push([
              part('Heading').textContent,
              texts(),
              document.activeElement,
            ]);
            setDate(next);
          }, 300)
        }
      />
    );
  }
  render(<App />);
  const segments = document.querySelectorAll<HTMLInputElement>(
    '[data-element="Segment"]',
  );
  await pointer.click(segments[0]!);
  await expect.poll(() => dayNamed('Tuesday, December 15')).toBeTruthy();
  await keyboard.press('1');
  await keyboard.press('1');
  await expect.poll(() => part('Heading').textContent).toBe('November 2026');
  expect(texts()).toEqual(['11', '15', '2026']);
  expect(document.activeElement).toBe(segments[1]);
  // The calendar showed the value, which was still December's.
  expect(before.at(-1)).toEqual([
    'December 2026',
    ['11', '15', '2026'],
    segments[1],
  ]);
});

it('hydrates a range, and takes one its owner stores late', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  // Noted right before the owner stores it, however slow the runner is.
  const before: string[][] = [];
  function App() {
    const [trip, setTrip] = useState<DatePickerValueOf<'range'>>([
      '2026-12-15',
      '2026-12-18',
    ]);
    return (
      <Due
        locale="en-US"
        selectionMode="range"
        end={3}
        value={trip}
        onValueChange={(next) =>
          void setTimeout(() => {
            before.push(texts());
            setTrip(next);
          }, 300)
        }
      />
    );
  }
  const app = countStarts(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  const container = server(app);
  expect(texts()).toEqual(['12', '15', '2026', '12', '18', '2026']);
  root = hydrateRoot(container, app);
  await hydrated(app);
  expect(part('Separator').textContent).toBe('/');
  part('Trigger').focus();
  await keyboard.press('Enter');
  await expect
    .poll(() => document.activeElement?.ariaLabel)
    .toMatch(/^Tuesday, December 15/);
  await keyboard.press('Enter');
  await keyboard.press('ArrowRight');
  await keyboard.press('Enter');
  await expect.poll(() => part('Popover').matches(':popover-open')).toBe(false);
  await expect.poll(texts).toEqual(['12', '15', '2026', '12', '16', '2026']);
  // The owner's range showed until it took the other.
  expect(before).toEqual([['12', '15', '2026', '12', '18', '2026']]);
  expect(error).not.toHaveBeenCalled();
});

describe('a range whose owner answers late', () => {
  const segmentAt = (index: number) =>
    document.querySelectorAll<HTMLInputElement>('[data-element="Segment"]')[
      index
    ]!;
  const type = async (text: string) => {
    for (const char of text) await keyboard.press(char);
  };
  const presets = [
    { key: 'week', value: ['2026-12-17', '2026-12-23'] as const },
  ];

  /** What is reported, and what the owner holds at last. */
  function mount(
    initial: DatePickerValueOf<'range'>,
    delay: number | null = 700,
  ) {
    const reported: unknown[] = [];
    const held: { value: unknown } = { value: initial };
    function App() {
      const [trip, setTrip] = useState(initial);
      held.value = trip;
      return (
        <Due
          locale="en-US"
          selectionMode="range"
          end={3}
          keys={['week']}
          presets={presets}
          value={trip}
          onValueChange={(next) => {
            reported.push(next);
            if (delay !== null) setTimeout(() => setTrip(next), delay);
          }}
        />
      );
    }
    render(<App />);
    return { reported, held };
  }

  it('keeps both dates typed one after the other', async () => {
    const { reported, held } = mount(null);
    segmentAt(0).focus();
    await type('1210202612142026');
    expect(reported).toEqual([
      ['2026-12-10', null],
      ['2026-12-10', '2026-12-14'],
    ]);
    await expect.poll(() => held.value).toEqual(['2026-12-10', '2026-12-14']);
    expect(texts()).toEqual(['12', '10', '2026', '12', '14', '2026']);
  });

  it('keeps a step of each date', async () => {
    const { reported, held } = mount(['2026-12-10', '2026-12-14']);
    segmentAt(1).focus();
    await keyboard.press('ArrowUp');
    segmentAt(4).focus();
    await keyboard.press('ArrowUp');
    expect(reported.at(-1)).toEqual(['2026-12-11', '2026-12-15']);
    await expect.poll(() => held.value).toEqual(['2026-12-11', '2026-12-15']);
  });

  it('clears a date it was only asked for', async () => {
    const { reported, held } = mount(null);
    segmentAt(0).focus();
    await type('12102026');
    // At once: a mouse may take longer to get there than the owner.
    part('Clear').click();
    // Once the owner stores the date: before, no value is no change.
    await expect.poll(() => reported).toEqual([['2026-12-10', null], null]);
    await expect.poll(() => held.value).toBe(null);
    expect(texts()).toEqual(['', '', '', '', '', '']);
  });

  it('keeps the other date of a preset', async () => {
    const { reported } = mount(['2026-12-10', '2026-12-14']);
    await pointer.click(part('Trigger'));
    await expect.poll(() => part('Preset').checkVisibility()).toBe(true);
    await pointer.click(part('Preset'));
    segmentAt(1).focus();
    await keyboard.press('ArrowUp');
    expect(reported).toHaveLength(2);
    expect((reported[1] as string[])[1]).toBe('2026-12-23');
  });

  it('goes back to the value of an owner that never answers', async () => {
    const { reported } = mount(null, null);
    segmentAt(0).focus();
    await type('12102026');
    // About a second: then the start shows there is none.
    await expect.poll(() => texts()[0], { timeout: 3000 }).toBe('');
    segmentAt(3).focus();
    await type('12142026');
    expect(reported.at(-1)).toEqual([null, '2026-12-14']);
  });
});

it.each([false, true])(
  'the day takes focus as it opens (calendar rendered only then: %s)',
  async (isLate) => {
    render(<Due isLate={isLate} />);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 80));
    for (let round = 0; round < 2; round++) {
      await pointer.click(part('Trigger'));
      await settle();
      expect(document.activeElement?.ariaLabel).toMatch(/December 23/);
      await keyboard.press('Escape');
      await settle();
      expect(document.activeElement).toBe(part('Trigger'));
    }
  },
);
