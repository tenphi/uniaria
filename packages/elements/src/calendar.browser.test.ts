/**
 * `<uni-calendar>`: what only an element has (its attributes, properties and
 * events), and what needs a real page: the clock, a change of the page's
 * language, and focus on a day whose month goes away.
 */

import { createAgent } from '@uniaria/core/agent';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import './calendar';
import type { UniChangeEvent } from './define-element';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('lang');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const cells = (length: number, cell: (key: number) => string) =>
  Array.from({ length }, (_, key) => cell(key)).join('');

function render(attributes = 'today="2026-12-23" locale="en-US"') {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-calendar ${attributes}>
      <div data-uni="calendar" aria-label="Departure">
        <button data-element="Previous">‹</button>
        <h2 data-element="Heading"></h2>
        <button data-element="Next">›</button>
        <table data-element="Grid" data-key="0">
          <thead><tr>${cells(7, (key) => `<th data-element="Weekday" data-key="${key}"></th>`)}</tr></thead>
          <tbody>${cells(
            6,
            (week) =>
              `<tr data-element="Week" data-key="${week}">${cells(
                7,
                (at) =>
                  `<td data-element="Day" data-key="${week * 7 + at}"><span data-element="DayNumber" data-key="${week * 7 + at}"></span></td>`,
              )}</tr>`,
          )}</tbody>
        </table>
      </div>
    </uni-calendar>`;
  document.body.append(container);
  const host = container.querySelector('uni-calendar')!;
  const day = (name: string) =>
    host.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;
  const heading = () =>
    host.querySelector('[data-element="Heading"]')!.textContent;
  const next = host.querySelector<HTMLElement>('[data-element="Next"]')!;
  const selected = () =>
    [...host.querySelectorAll('[aria-selected="true"]')].map((each) =>
      each.getAttribute('aria-label'),
    );
  return { host, day, heading, next, selected };
}

function record(host: Element) {
  const changes: [name: string, value: unknown, reason: string][] = [];
  for (const name of ['valuechange', 'monthchange']) {
    host.addEventListener(name, (event) => {
      const change = event as UniChangeEvent;
      changes.push([name, change.detail, change.reason]);
    });
  }
  return changes;
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('attributes', () => {
  it('take a date as plain text, and lists and matchers as JSON', async () => {
    const one = render('locale="en-US" default-value="2026-12-10"');
    expect(one.selected()).toEqual(['Thursday, December 10, 2026']);
    expect(one.host.value).toBe('2026-12-10');
    expect(one.host.month).toBe('2026-12');
    const several = render(
      `locale="en-US" selection-mode="multiple" default-value='["2026-12-10", "2026-12-03"]'
       unavailable-dates='["2026-12-25", {"weekdays": [0]}]' week-starts-on="1" min-value="2026-12-02"`,
    );
    expect(several.host.value).toEqual(['2026-12-03', '2026-12-10']);
    expect(several.day('Friday, December 25, 2026').dataset.unavailable).toBe(
      '',
    );
    expect(several.day('Sunday, December 6, 2026').dataset.unavailable).toBe(
      '',
    );
    expect(several.day('Tuesday, December 1, 2026').dataset.key).toBe('1');
    expect(several.day('Tuesday, December 1, 2026').dataset.disabled).toBe('');
  });

  it('take a range as JSON, and its rules', async () => {
    const { host, day, selected } = render(
      `today="2026-12-23" locale="en-US" selection-mode="range" min-days="2"
       default-value='["2026-12-10", "2026-12-11"]' allows-unavailable-in-range
       unavailable-dates='["2026-12-15"]'`,
    );
    expect(host.value).toEqual(['2026-12-10', '2026-12-11']);
    expect(selected()).toHaveLength(2);
    const changes = record(host);
    await pointer.click(day('Monday, December 14, 2026'));
    await pointer.click(day('Monday, December 14, 2026'));
    await pointer.click(day('Wednesday, December 16, 2026'));
    expect(changes).toEqual([
      ['valuechange', ['2026-12-14', '2026-12-16'], 'option'],
    ]);
  });

  it('take limits, options and another month while they change', async () => {
    const { host, heading } = render();
    host.setAttribute('default-month', '2027-02');
    await settle();
    expect(heading()).toBe('February 2027');
    host.setAttribute('has-fixed-weeks', '');
    await settle();
    expect(
      host.querySelector<HTMLElement>('[data-element="Week"][data-key="5"]')!
        .hidden,
    ).toBe(false);
  });
});

describe('properties and events', () => {
  it('setting value controls it, and each change says why it came', async () => {
    const { host, day, next, selected } = render();
    const changes = record(host);
    await pointer.click(day('Thursday, December 10, 2026'));
    await pointer.click(next);
    day('Sunday, January 31, 2027').focus();
    await keyboard.press('ArrowRight');
    host.previous();
    expect(changes).toEqual([
      ['valuechange', '2026-12-10', 'option'],
      ['monthchange', '2027-01', 'step'],
      ['monthchange', '2027-02', 'navigation'],
      ['monthchange', '2027-01', 'action'],
    ]);
    host.value = '2027-01-05';
    await settle();
    await pointer.click(day('Wednesday, January 6, 2027'));
    expect(changes.at(-1)).toEqual(['valuechange', '2027-01-06', 'option']);
    expect(selected()).toEqual(['Tuesday, January 5, 2027']);
  });

  it('a cancelled change goes back, and a cancelled month keeps focus', async () => {
    const { host, day, heading, selected } = render(
      'today="2027-01-15" default-month="2026-12" locale="en-US"',
    );
    for (const name of ['valuechange', 'monthchange']) {
      host.addEventListener(name, (event) => event.preventDefault());
    }
    const last = day('Thursday, December 31, 2026');
    await pointer.click(last);
    expect(selected()).toEqual([]);
    await keyboard.press('ArrowRight');
    expect(heading()).toBe('December 2026');
    expect(document.activeElement).toBe(last);
    // The date it was going to is forgotten: Tab's day takes focus.
    host.month = '2027-01';
    await settle();
    expect(document.activeElement).toBe(day('Friday, January 15, 2027'));
  });
});

describe('a range half picked', () => {
  const RANGE = 'today="2026-12-23" locale="en-US" selection-mode="range"';
  const isSelecting = (host: Element) =>
    host.querySelector('[data-selecting]') !== null;

  it('stays while the window has no focus', async () => {
    const { host, day } = render(RANGE);
    const cell = day('Thursday, December 10, 2026');
    await pointer.click(cell);
    // As a browser does when another window takes focus.
    cell.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    window.dispatchEvent(new Event('blur'));
    await settle();
    expect(isSelecting(host)).toBe(true);
  });

  it('stays for a press outside that leaves focus here, as on a toolbar', async () => {
    const { host, day } = render(RANGE);
    const button = document.createElement('button');
    button.textContent = 'This week';
    button.addEventListener('mousedown', (event) => event.preventDefault());
    document.body.append(button);
    await pointer.click(day('Thursday, December 10, 2026'));
    await pointer.click(button);
    await settle();
    expect(isSelecting(host)).toBe(true);
  });

  it('keeps the preview on the day a key went to while the mouse rests', async () => {
    const { host, day } = render(RANGE);
    const preview = () => host.instance.getState().preview;
    let last: PointerEvent | undefined;
    const onMove = (event: PointerEvent) => (last = event);
    document.addEventListener('pointermove', onMove);
    const cell = day('Wednesday, December 30, 2026');
    await pointer.click(cell);
    document.removeEventListener('pointermove', onMove);
    await keyboard.press('ArrowDown');
    const expected = ['2026-12-30', '2027-01-06'];
    expect(preview()).toEqual(expected);
    // What WebKit sends as another day turns up under the pointer.
    const { pointerId, clientX, clientY, screenX, screenY } = last!;
    for (const type of ['pointerenter', 'pointermove']) {
      cell.dispatchEvent(
        new PointerEvent(type, {
          bubbles: type === 'pointermove',
          pointerType: 'mouse',
          pointerId,
          clientX,
          clientY,
          screenX,
          screenY,
        }),
      );
    }
    expect(preview()).toEqual(expected);
  });

  it('is dropped as the element leaves the page during a drag', async () => {
    const { host, day } = render(RANGE);
    const changes = record(host);
    await pointer.down(day('Thursday, December 10, 2026'));
    await pointer.move(day('Friday, December 11, 2026'));
    expect(isSelecting(host)).toBe(true);
    host.remove();
    await pointer.up();
    expect(changes).toEqual([]);
  });
});

describe('the selects', () => {
  it('stay on the month shown when a form around them resets', async () => {
    const { host } = render();
    const select = document.createElement('select');
    select.dataset.element = 'MonthSelect';
    host.querySelector('[data-uni]')!.prepend(select);
    const form = document.createElement('form');
    host.before(form);
    form.append(host);
    await expect.poll(() => select.value).toBe('12');
    host.next();
    await settle();
    expect(select.value).toBe('01');
    form.reset();
    await settle();
    expect(select.value).toBe('01');
  });
});

describe("a selected day's name", () => {
  const names = (host: Element) =>
    [...host.querySelectorAll('[aria-selected="true"]')].map((each) =>
      each.getAttribute('aria-label'),
    );

  it("ends in selectedLabel on Apple's platforms, for every selected day and no other", async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { host, day } = render(
      `today="2026-12-23" locale="en-US" selection-mode="range"
       allows-unavailable-in-range unavailable-dates='["2026-12-09"]'
       default-value='["2026-12-08", "2026-12-10"]'`,
    );
    await settle();
    expect(names(host)).toEqual([
      'Tuesday, December 8, 2026, selected',
      'Thursday, December 10, 2026, selected',
    ]);
    // Unavailable, inside the range: not selected.
    expect(day('Wednesday, December 9, 2026').dataset.inRange).toBe('');
    // A first end is, and the preview isn't.
    await pointer.click(day('Monday, December 14, 2026'));
    await keyboard.press('ArrowRight');
    expect(names(host)).toEqual(['Monday, December 14, 2026, selected']);
    expect(day('Tuesday, December 15, 2026').dataset.inRange).toBe('');
    await keyboard.press('Escape');
    host.setAttribute('selected-label', 'ausgewählt');
    await settle();
    expect(names(host)[0]).toBe('Tuesday, December 8, 2026, ausgewählt');
    host.setAttribute('selected-label', '');
    await settle();
    expect(names(host)[0]).toBe('Tuesday, December 8, 2026');
  });

  describe('on Windows, where NVDA skips the only selected cell', () => {
    const TENTH = 'Thursday, December 10, 2026';
    const onWindows = (attributes = '') => {
      vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
      return render(`today="2026-12-10" locale="en-US" ${attributes}`);
    };
    /** Every name a day had, from now on. */
    const watchName = (cell: HTMLElement) => {
      const seen: (string | null)[] = [];
      const observer = new MutationObserver(() =>
        seen.push(cell.getAttribute('aria-label')),
      );
      observer.observe(cell, { attributeFilter: ['aria-label'] });
      return seen;
    };

    it('says it once focus has left the day, not on the pick', async () => {
      const { host, day } = onWindows();
      const cell = day(TENTH);
      const seen = watchName(cell);
      cell.focus();
      await keyboard.press('Enter');
      await settle();
      expect(names(host)).toEqual([TENTH]);
      expect(seen).toEqual([]);
      await keyboard.press('ArrowRight');
      expect(names(host)).toEqual([`${TENTH}, selected`]);
      // It stays while focus is back on it.
      await keyboard.press('ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(cell);
      expect(seen).toEqual([`${TENTH}, selected`]);
    });

    it('says it as focus leaves the calendar, and as a page key comes back to the same cell', async () => {
      const { host, day } = onWindows('default-month="2026-02"');
      const february = 'Saturday, February 14, 2026';
      day(february).focus();
      await keyboard.press('Enter');
      expect(names(host)).toEqual([february]);
      // March 14 is in the same cell.
      const cell = document.activeElement;
      await keyboard.press('PageDown');
      await keyboard.press('PageUp');
      expect(document.activeElement).toBe(cell);
      expect(names(host)).toEqual([`${february}, selected`]);
      await keyboard.press('ArrowRight');
      await keyboard.press('Enter');
      expect(names(host)).toEqual(['Sunday, February 15, 2026']);
      (document.activeElement as HTMLElement).blur();
      expect(names(host)).toEqual(['Sunday, February 15, 2026, selected']);
    });

    it('leaves a second selected day, and the first with it, to the attribute', async () => {
      const { host, day } = onWindows(
        `selection-mode="multiple" default-value='["2026-12-10"]'`,
      );
      await settle();
      expect(names(host)).toEqual([`${TENTH}, selected`]);
      await pointer.click(day('Tuesday, December 15, 2026'));
      expect(names(host)).toEqual([TENTH, 'Tuesday, December 15, 2026']);
      await keyboard.press('Enter');
      expect(names(host)).toEqual([`${TENTH}, selected`]);
    });

    it('stays plain for a controlled value that arrives while the day has focus', async () => {
      const { host, day } = onWindows();
      host.value = null;
      await settle();
      const cell = day(TENTH);
      const seen = watchName(cell);
      await pointer.click(cell);
      expect(names(host)).toEqual([]);
      host.value = '2026-12-10';
      await settle();
      expect(names(host)).toEqual([TENTH]);
      expect(seen).toEqual([]);
      host.value = '2026-12-11';
      await settle();
      // Focus never was on that one.
      expect(names(host)).toEqual(['Friday, December 11, 2026, selected']);
    });
  });

  it('is plain elsewhere, where only the attribute says it', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64');
    const { host } = render('locale="en-US" default-value="2026-12-10"');
    await settle();
    expect(names(host)).toEqual(['Thursday, December 10, 2026']);
  });
});

describe('the page', () => {
  it('changes the language of every name with lang', async () => {
    document.documentElement.lang = 'en-US';
    const { heading } = render('today="2026-12-23"');
    expect(heading()).toBe('December 2026');
    document.documentElement.lang = 'es';
    await expect.poll(heading).toBe('diciembre de 2026');
  });

  it('reads the clock again as focus comes in, after midnight', async () => {
    vi.useFakeTimers({
      now: new Date(2026, 11, 23, 23, 59),
      toFake: ['Date'],
    });
    const { host, day } = render('locale="en-US"');
    const today = () =>
      host.querySelector('[aria-current="date"]')?.getAttribute('aria-label');
    expect(today()).toBe('Wednesday, December 23, 2026');
    vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
    day('Wednesday, December 23, 2026').focus();
    expect(today()).toBe('Thursday, December 24, 2026');
  });

  it('a new month at midnight does not turn the page under the user', async () => {
    vi.useFakeTimers({
      now: new Date(2026, 11, 31, 23, 59),
      toFake: ['Date'],
    });
    const { day, heading } = render('locale="en-US"');
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    const last = day('Thursday, December 31, 2026');
    last.focus();
    expect(heading()).toBe('December 2026');
    expect(document.activeElement).toBe(last);
  });

  it('focus on a day whose place is empty in the month set goes to the tab stop', async () => {
    const { host, day } = render();
    // Place 32: February has no day there.
    day('Thursday, December 31, 2026').focus();
    host.month = '2026-02';
    await settle();
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Sunday, February 1, 2026',
    );
  });

  describe('a controlled month shown late, as after a fetch', () => {
    const focusedDay = () => document.activeElement?.getAttribute('aria-label');
    /**
     * A calendar whose owner takes a while to show the month asked for. It
     * notes the day with focus right before (`before`): by the time a key's
     * command answers here, a loaded runner may show the month already.
     */
    const slow = () => {
      const calendar = render(
        'today="2026-12-23" locale="en-US" has-adjacent-days',
      );
      const before: (string | null | undefined)[] = [];
      calendar.host.month = '2026-12';
      calendar.host.addEventListener('monthchange', (event) => {
        const { detail } = event as UniChangeEvent;
        setTimeout(() => {
          before.push(focusedDay());
          calendar.host.month = detail as string;
        }, 300);
      });
      const input = document.createElement('input');
      document.body.append(input);
      const shown = () => expect.poll(calendar.heading).toBe('January 2027');
      return { ...calendar, input, shown, before };
    };

    it('takes focus along when it stayed on the day', async () => {
      const { day, shown, before } = slow();
      day('Thursday, December 31, 2026').focus();
      await keyboard.press('ArrowRight');
      await shown();
      expect(before).toEqual(['Thursday, December 31, 2026']);
      expect(focusedDay()).toBe('Friday, January 1, 2027');
    });

    it('leaves focus that went elsewhere after a key', async () => {
      const { day, input, shown } = slow();
      day('Thursday, December 31, 2026').focus();
      await keyboard.press('ArrowRight');
      input.focus();
      await shown();
      expect(document.activeElement).toBe(input);
    });

    it('follows a press on a day of the next month, unless focus moved on', async () => {
      const first = slow();
      await pointer.click(first.day('Saturday, January 2, 2027'));
      await first.shown();
      expect(focusedDay()).toBe('Saturday, January 2, 2027');
      document.body.replaceChildren();
      const second = slow();
      await pointer.click(second.day('Saturday, January 2, 2027'));
      second.input.focus();
      await second.shown();
      expect(document.activeElement).toBe(second.input);
    });
  });

  it('showDate() moves focus along while it is on a day', async () => {
    const { host, day } = render();
    day('Wednesday, December 23, 2026').focus();
    host.showDate('2027-02-14');
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Sunday, February 14, 2027',
    );
  });
});

describe('an agent', () => {
  const set = (dates: readonly string[]) =>
    createAgent().act({
      steps: [{ ref: 'Departure', action: 'setValue', args: [dates] }],
    });
  const HELD =
    /^Departure \(c\d+\) is already \["2026-12-08","2026-12-11"\], so nothing changed\.$/;

  it.each(['range', 'multiple'])(
    'may send the dates of a %s that are there already in another order (#509)',
    async (mode) => {
      const { host } = render(
        `today="2026-12-23" locale="en-US" selection-mode="${mode}" default-value='["2026-12-08","2026-12-11"]'`,
      );
      const changes = record(host);
      const same = await set(['2026-12-08', '2026-12-11']);
      expect(same.steps[0]!.result).toMatch(HELD);
      const reversed = await set(['2026-12-11', '2026-12-08']);
      expect(reversed.error).toBeUndefined();
      expect(reversed.steps[0]!.result).toMatch(HELD);
      expect(changes).toEqual([]);
    },
  );

  it('hears that dates the app refuses did not take, in either order', async () => {
    const { host } = render('locale="en-US" selection-mode="range"');
    // Controlled, and the app never takes a change.
    (host as unknown as { value: unknown }).value = [
      '2026-12-08',
      '2026-12-11',
    ];
    await settle();
    for (const dates of [
      ['2026-12-08', '2026-12-12'],
      ['2026-12-12', '2026-12-08'],
    ]) {
      expect((await set(dates)).error?.message).toMatch(/didn't take/);
    }
  });
});
