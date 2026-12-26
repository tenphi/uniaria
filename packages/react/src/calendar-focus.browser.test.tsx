/**
 * Where a calendar's focus stays as its layout changes, also for a day that had
 * it before the calendar started (#635).
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useCalendar, useCalendarState } from './calendar';

let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});
const settle = () => new Promise((r) => setTimeout(r, 60));

function Focus({ place }: { readonly place: string }) {
  useLayoutEffect(() => {
    document.querySelector<HTMLElement>(`[data-place="${place}"]`)?.focus();
  }, [place]);
  return null;
}
interface CalProps extends NonNullable<Parameters<typeof useCalendar>[0]> {
  readonly isEarly: boolean;
  readonly visibleMonths?: number;
}
function Cal({ isEarly, visibleMonths = 1, ...props }: CalProps) {
  const calendar = useCalendar({
    today: '2026-12-23',
    visibleMonths,
    ...props,
  });
  const dates = useCalendarState(calendar, (s) => s.dates);
  return (
    <div {...calendar.parts.root} aria-label="Departure">
      <h2 {...calendar.parts.heading} />
      <button {...calendar.parts.previous}>‹</button>
      <button {...calendar.parts.next}>›</button>
      {Array.from({ length: visibleMonths }, (_, g) => (
        <table key={g} {...calendar.getItemProps('grid', String(g))}>
          <tbody>
            {[0, 1, 2, 3, 4, 5].map((w) => (
              <tr key={w} {...calendar.getItemProps('week', String(g * 6 + w))}>
                {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                  const place = g * 42 + w * 7 + d;
                  return (
                    <td
                      key={d}
                      {...calendar.getItemProps('day', String(place))}
                      data-place={place}
                      data-date={dates[place] ?? ''}
                    >
                      <span
                        {...calendar.getItemProps('dayNumber', String(place))}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {isEarly && <Focus place="10" />}
    </div>
  );
}
const at = () =>
  (document.activeElement as HTMLElement).dataset.date ??
  document.activeElement!.tagName;

async function show(props: CalProps, lang = 'en-US') {
  const page = document.body.appendChild(document.createElement('main'));
  page.lang = lang;
  await keyboard.press('F2');
  root = createRoot(page);
  flushSync(() => root!.render(<Cal {...props} />));
  await settle();
  if (!props.isEarly) {
    page.querySelector<HTMLElement>('[data-place="10"]')!.focus();
    await settle();
  }
  return page;
}

describe.each([true, false])('a day with focus, early: %s', (isEarly) => {
  it.each<[string, Partial<CalProps>, Partial<CalProps>]>([
    ['weekStartsOn', { weekStartsOn: 0 }, { weekStartsOn: 1 }],
    ['visibleMonths', { visibleMonths: 1 }, { visibleMonths: 2 }],
    ['hasFixedWeeks', { hasFixedWeeks: false }, { hasFixedWeeks: true }],
    ['hasAdjacentDays', { hasAdjacentDays: false }, { hasAdjacentDays: true }],
  ])('keeps it on its date as %s changes', async (_name, before, after) => {
    await show({ isEarly, ...before });
    expect(at()).toBe('2026-12-09');
    flushSync(() =>
      root!.render(<Cal isEarly={isEarly} {...before} {...after} />),
    );
    await settle();
    expect(at()).toBe('2026-12-09');
  });

  it('is where Tab lands after Next and Previous', async () => {
    const page = await show({ isEarly });
    const [previous, next] = page.querySelectorAll('button');
    await pointer.click(next!);
    await settle();
    await pointer.click(previous!);
    await settle();
    const stop = page.querySelector<HTMLElement>('[data-place][tabindex="0"]');
    expect(stop?.dataset.date).toBe('2026-12-09');
  });
});

it('a day focused early keeps focus as the week starts on Monday, in the page’s language', async () => {
  const page = await show({ isEarly: true }, 'de');
  const day = page.querySelector<HTMLElement>('[data-place="10"]');
  expect(document.activeElement).toBe(day);
  expect(at()).toBe('2026-12-10');
});
