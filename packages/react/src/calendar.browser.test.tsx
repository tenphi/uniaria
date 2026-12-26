/**
 * Calendar in React: hydrated over what the server wrote, and with the
 * consumer's own content in the days, read from its state.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { useCalendar, useCalendarState } from './calendar';

const WEEKS = [0, 1, 2, 3, 4, 5];
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const PRICES: Readonly<Record<string, string>> = { '2027-01-01': '$90' };

let root: Root | undefined;
let renders = 0;

/** Focuses a day as the page mounts, before the calendar around it starts. */
function FocusDay({ place }: { readonly place: string }) {
  useLayoutEffect(() => {
    document.querySelector<HTMLElement>(`[data-place="${place}"]`)?.focus();
  }, [place]);
  return null;
}

function Departure({
  hasPrices = false,
  today = '2026-12-23',
  focused,
}: {
  readonly hasPrices?: boolean;
  /** The place of a day that has focus before the calendar starts. */
  readonly focused?: string;
  /** `null` leaves it to the clock. */
  readonly today?: string | null;
}) {
  const calendar = useCalendar({
    locale: 'en-US',
    ...(today === null ? {} : { today }),
  });
  const dates = useCalendarState(calendar, (state) =>
    hasPrices ? state.dates : null,
  );
  renders++;
  return (
    <div {...calendar.parts.root} aria-label="Departure">
      <h2 {...calendar.parts.heading} />
      <button {...calendar.parts.next}>›</button>
      <table {...calendar.getItemProps('grid', '0')}>
        <tbody>
          {WEEKS.map((week) => (
            <tr key={week} {...calendar.getItemProps('week', String(week))}>
              {DAYS.map((day) => {
                const place = week * 7 + day;
                return (
                  <td
                    key={day}
                    {...calendar.getItemProps('day', String(place))}
                    data-place={place}
                  >
                    <span
                      {...calendar.getItemProps('dayNumber', String(place))}
                    />
                    {dates && <small>{PRICES[dates[place] ?? '']}</small>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {focused !== undefined && <FocusDay place={focused} />}
    </div>
  );
}

function TwoMonths() {
  const { parts, getItemProps } = useCalendar({
    locale: 'en-US',
    visibleMonths: 2,
    maxValue: '2026-12-31',
  });
  return (
    <div {...parts.root} aria-label="Stay">
      <select {...parts.monthSelect} />
      <select {...parts.yearSelect} />
      {[0, 1].map((month) => (
        <div key={month}>
          <h3 {...getItemProps('gridHeading', String(month))} />
          <table {...getItemProps('grid', String(month))}>
            <tbody>
              {WEEKS.map((week) => (
                <tr
                  key={week}
                  {...getItemProps('week', String(month * 6 + week))}
                >
                  {DAYS.map((day) => {
                    const place = String(month * 42 + week * 7 + day);
                    return (
                      <td key={day} {...getItemProps('day', place)}>
                        <span {...getItemProps('dayNumber', place)} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  renders = 0;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("hydrates over the server's empty cells without a warning, and fills them", async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = (
    <StrictMode>
      <Departure />
    </StrictMode>
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  const cell = container.querySelector(
    '[aria-label="Wednesday, December 23, 2026"]',
  )!;
  expect(cell.textContent).toBe('');
  root = hydrateRoot(container, app);
  await expect.poll(() => cell.textContent).toBe('23');
  expect(container.querySelector('h2')!.textContent).toBe('December 2026');
  expect(error).not.toHaveBeenCalled();
});

it('ends up right over a page built in another month, without today', async () => {
  // React and UniAria both say in development that the page differs.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.useFakeTimers({ now: new Date(2026, 10, 10, 12), toFake: ['Date'] });
  const container = document.createElement('div');
  container.innerHTML = renderToString(<Departure today={null} />);
  document.body.append(container);
  expect(
    container.querySelector('[aria-current]')!.getAttribute('aria-label'),
  ).toBe('Tuesday, November 10, 2026');

  vi.setSystemTime(new Date(2026, 11, 23, 12));
  root = hydrateRoot(container, <Departure today={null} />);
  await expect
    .poll(() => container.querySelector('h2')!.textContent)
    .toBe('December 2026');
  const labels = (selector: string) =>
    [...container.querySelectorAll(selector)].map((each) =>
      each.getAttribute('aria-label'),
    );
  const today = ['Wednesday, December 23, 2026'];
  await expect.poll(() => labels('[aria-current]')).toEqual(today);
  expect(labels('td[tabindex="0"]')).toEqual(today);
  const days = labels('td[aria-label]');
  expect(days).toHaveLength(31);
  expect(days[0]).toBe('Tuesday, December 1, 2026');
  expect(container.querySelectorAll('td')[24]!.textContent).toBe('23');
});

it('two months end up right over a page built in another month, limits and all', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.useFakeTimers({ now: new Date(2026, 9, 10, 12), toFake: ['Date'] });
  const app = <TwoMonths />;
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  vi.setSystemTime(new Date(2026, 11, 23, 12));
  root = hydrateRoot(container, app);
  const texts = (selector: string) =>
    [...container.querySelectorAll(selector)].map((each) => each.textContent);
  await expect
    .poll(() => texts('h3'))
    .toEqual(['November 2026', 'December 2026']);
  await expect.poll(() => texts('td[aria-current]')).toEqual(['23']);
  expect(texts('td[tabindex="0"]')).toEqual(['23']);
  expect(texts('td[aria-label]')).toHaveLength(61);
  const [month, year] = container.querySelectorAll('select');
  expect(month!.value).toBe('11');
  expect(year!.value).toBe('2026');
});

it('on Windows, names the only selected day of each month, and renders nothing for it', async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
  let renders = 0;
  const Stay = () => {
    renders++;
    const { parts, getItemProps } = useCalendar({
      locale: 'en-US',
      today: '2026-12-23',
      visibleMonths: 2,
      selectionMode: 'range',
      defaultValue: ['2026-12-31', '2027-01-01'],
    });
    return (
      <div {...parts.root} aria-label="Stay">
        {[0, 1].map((month) => (
          <table key={month} {...getItemProps('grid', String(month))}>
            <tbody>
              {WEEKS.map((week) => (
                <tr
                  key={week}
                  {...getItemProps('week', String(month * 6 + week))}
                >
                  {DAYS.map((day) => {
                    const place = String(month * 42 + week * 7 + day);
                    return (
                      <td key={day} {...getItemProps('day', place)}>
                        <span {...getItemProps('dayNumber', place)} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    );
  };
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<Stay />));
  const names = () =>
    [...container.querySelectorAll('[aria-selected]')].map((each) =>
      each.getAttribute('aria-label'),
    );
  const day = (name: string) =>
    container.querySelector<HTMLElement>(`[aria-label^="${name}"]`)!;
  await expect
    .poll(names)
    .toEqual([
      'Thursday, December 31, 2026, selected',
      'Friday, January 1, 2027, selected',
    ]);
  // Two in January now: NVDA says it of both.
  await pointer.click(day('Thursday, December 31, 2026'));
  await pointer.click(day('Saturday, January 2, 2027'));
  expect(names()).toEqual([
    'Thursday, December 31, 2026, selected',
    'Friday, January 1, 2027',
    'Saturday, January 2, 2027',
  ]);
  expect(renders).toBe(1);
});

it('renders once a month for content that reads the dates', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<Departure hasPrices />));
  const before = renders;
  // January 1 is in the sixth place.
  const cell = container.querySelectorAll('td')[5]!;
  await pointer.click(container.querySelector('button')!);
  await expect.poll(() => cell.querySelector('small')!.textContent).toBe('$90');
  expect(renders).toBe(before + 1);
  // The number is UniAria's, beside the consumer's own.
  expect(cell.textContent).toBe('1$90');
});

it.each([false, true])(
  'a day that has focus before the calendar starts is the focused one (StrictMode: %s)',
  async (isStrict) => {
    // An earlier test used the mouse, which shows no focus.
    await keyboard.press('F2');
    const app = <Departure focused="10" />;
    const container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    flushSync(() =>
      root!.render(isStrict ? <StrictMode>{app}</StrictMode> : app),
    );
    const day = container.querySelector<HTMLElement>('[data-place="10"]')!;
    expect(document.activeElement).toBe(day);
    await expect.poll(() => day.hasAttribute('data-focused')).toBe(true);
    expect(day.hasAttribute('data-focus-visible')).toBe(true);
    // Not today's, which it is otherwise.
    const stops = [...container.querySelectorAll<HTMLElement>('td')].filter(
      (each) => each.tabIndex === 0,
    );
    expect(stops).toEqual([day]);
  },
);
