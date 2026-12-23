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
import { afterEach, expect, it, vi } from 'vitest';

import { useDatePicker } from './date-picker';

type Props<M extends DatePickerSelectionMode> = NonNullable<
  Parameters<typeof useDatePicker<M>>[0]
>;

const range = (length: number) =>
  Array.from({ length }, (_, index) => String(index));

let root: Root | undefined;

/** With `end`, a range's end from that place on. */
function Due<M extends DatePickerSelectionMode = 'single'>({
  end,
  ...props
}: Props<M> & { end?: number }) {
  const { parts, getItemProps } = useDatePicker({
    today: '2026-12-23',
    ...props,
  });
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
        <button {...parts.trigger}>▾</button>
      </div>
      <div {...parts.popover}>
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
  const app = (
    <StrictMode>
      <Due locale="de" defaultValue="2026-04-05" />
    </StrictMode>
  );
  const container = server(app);
  expect(texts()).toEqual(['05', '04', '2026']);
  expect(dayNumbers()).toEqual([]);
  root = hydrateRoot(container, app);
  await expect.poll(() => part('Separator').textContent).toBe('.');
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
  const app = (
    <StrictMode>
      <App />
    </StrictMode>
  );
  const container = server(app);
  expect(texts()).toEqual(['12', '15', '2026', '12', '18', '2026']);
  root = hydrateRoot(container, app);
  await expect.poll(() => part('Separator').textContent).toBe('/');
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
