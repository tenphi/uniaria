/**
 * Calendar in React: hydrated over what the server wrote, and with the
 * consumer's own content in the days, read from its state.
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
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

function Departure({ hasPrices = false }: { readonly hasPrices?: boolean }) {
  const calendar = useCalendar({ today: '2026-12-23', locale: 'en-US' });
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
