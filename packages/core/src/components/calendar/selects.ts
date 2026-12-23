/**
 * A calendar's month and year selects (Calendar spec, Anatomy): native
 * selects the consumer leaves empty. UniAria writes their options, as it
 * does those of Select's hidden one, and keeps the chosen one the month
 * shown. A calendar that renders neither builds no list of names.
 */

import type { ISODate, ISOMonth } from '../../collections/dates';
import { monthOf } from '../../collections/dates';
import { partEffect, partElement } from '../../dom';
import type { InteractionContext } from '../../dom';
import type { CalendarNames } from './names';

export type SelectPart = 'monthSelect' | 'yearSelect';

/** How many years a select offers on a side without a limit. */
const YEARS = 10;

export interface MonthSelectsOptions {
  /** The first month shown. */
  month(): ISOMonth;
  names(): CalendarNames;
  min(): ISODate | undefined;
  max(): ISODate | undefined;
  /** Asks for a month, first of those shown. */
  onChoose(month: ISOMonth, event: Event): void;
}

const pad = (value: number, length: number) =>
  String(value).padStart(length, '0');

function writeOptions(
  select: HTMLSelectElement,
  wanted: readonly { value: string; text: string; isDisabled: boolean }[],
  chosen: string,
): void {
  const { options } = select;
  if (options.length !== wanted.length) {
    const { ownerDocument } = select;
    select.replaceChildren(
      ...wanted.map(() => ownerDocument.createElement('option')),
    );
  }
  wanted.forEach(({ value, text, isDisabled }, index) => {
    const option = options[index]!;
    if (option.value !== value) option.value = value;
    if (option.text !== text) option.textContent = text;
    if (option.disabled !== isDisabled) option.disabled = isDisabled;
    // The attribute too, which the reset of a form around goes back to.
    const isChosen = value === chosen;
    if (option.defaultSelected !== isChosen) option.defaultSelected = isChosen;
  });
  if (select.value !== chosen) select.value = chosen;
}

/** Returns the `change` handler of both selects. */
export function createMonthSelects(
  ctx: InteractionContext,
  options: MonthSelectsOptions,
): (event: Event) => void {
  const { month, names, min, max } = options;
  const limits = () => {
    const low = min();
    const high = max();
    return [
      low === undefined ? undefined : monthOf(low),
      high === undefined ? undefined : monthOf(high),
    ] as const;
  };

  const write = (part: SelectPart, element: HTMLElement) => {
    const select = element as HTMLSelectElement;
    const [year, index] = month().split('-') as [string, string];
    const [low, high] = limits();
    if (part === 'monthSelect') {
      const wanted = Array.from({ length: 12 }, (_, at) => {
        const value = pad(at + 1, 2);
        const each = `${year}-${value}`;
        return {
          value,
          text: names().monthName(at + 1),
          isDisabled:
            (low !== undefined && each < low) ||
            (high !== undefined && each > high),
        };
      });
      writeOptions(select, wanted, index);
      return;
    }
    const shown = Number(year);
    // The year shown is there also when it is outside the limits.
    const from = Math.min(shown, low ? Number(low.slice(0, 4)) : shown - YEARS);
    const to = Math.max(shown, high ? Number(high.slice(0, 4)) : shown + YEARS);
    const first = Math.max(1, from);
    const last = Math.min(9999, to);
    const wanted = Array.from({ length: last - first + 1 }, (_, at) => ({
      value: pad(first + at, 4),
      text: names().year(first + at),
      isDisabled: false,
    }));
    writeOptions(select, wanted, year);
  };

  for (const part of ['monthSelect', 'yearSelect'] as const) {
    partEffect(ctx, part, (element) => write(part, element));
    const update = () => {
      const element = partElement(ctx, part);
      if (element) write(part, element);
    };
    ctx.watch(() => [month(), ...limits()].join(), update);
    ctx.watch(names, update);
  }

  return (event) => {
    const select = event.target as HTMLSelectElement;
    const part =
      select === partElement(ctx, 'monthSelect') ? 'monthSelect' : 'yearSelect';
    const [year, index] = month().split('-') as [string, string];
    const [low, high] = limits();
    let next =
      part === 'monthSelect'
        ? `${year}-${select.value}`
        : `${select.value}-${index}`;
    if (low !== undefined && next < low) next = low;
    if (high !== undefined && next > high) next = high;
    options.onChoose(next, event);
    // The month shown now: a consumer that controls it may show another
    // one later, or never.
    write(part, select);
  };
}
