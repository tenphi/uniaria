/**
 * What a color's text can't hold, kept while a person moves the color
 * (ColorPicker spec, What a string can't hold). A gray has no hue and black no
 * saturation either, so with the text alone a slider's thumb would jump.
 *
 * - **Channels stay as they were set,** per space. The other spaces follow the
 *   color before it is rounded to a text, and HSB and HSL share one hue.
 * - **Colors asked for wait in order** for the owner's answer. A value that
 *   arrives takes the channels of the one it answers.
 * - **Any other value starts anew,** except for the channels it doesn't have.
 * - **A step counts from the last color asked for,** so a saturation set right
 *   after a hue doesn't take the hue back while the owner is late. Once focus
 *   leaves (`leave()`), it counts from the value again: a color that was
 *   refused isn't asked for twice. So does one that a form's reset asked for,
 *   after a second without an answer. The list stays, so a late answer still
 *   finds its channels.
 * - **Known limit:** an owner that answers several changes at once, and black
 *   for two of them with different hues, can bring back the first one's hue:
 *   the text can't say which it answers.
 *
 * It asks for texts through a callback and hears of values with `arrive()`. It
 * knows no component, so a slider on its own bundles no picker.
 */

import { UNANSWERED } from '../../runtime/change';
import { clamp } from './convert';
import { hsb, hsl } from './spaces';
import { formatColor, gamutOf, isSame, parseColor } from './text';
import type { Color, ColorFormat, ColorSpace } from './types';

/** Where the pieces stand without a color: a hue slider starts at red. */
const START: Color = { rgb: [1, 0, 0], alpha: 1 };

/** For an owner that refuses everything. */
const MOST = 100;

type Channels = ReadonlyMap<ColorSpace, readonly number[]>;

interface Entry {
  /** As it was asked for, or given; `null` is no color. */
  readonly text: string | null;
  /** What was asked for, where the owner writes the answer another way. */
  readonly asked?: string | null;
  /** `null` without one. */
  readonly color: Color | null;
  readonly channels: Channels;
}

export interface KeptColorOptions {
  format(): ColorFormat;
  hasAlpha(): boolean;
  /**
   * Asks the owner for a value; returns whether the change stands. A
   * controlled value that arrives later stands, a cancelled one doesn't.
   */
  ask(text: string | null, hasPending: boolean): boolean;
}

/** What a drag or a held key started from. */
export interface ColorStart {
  readonly entry: Entry;
}

/** A color as it shows, with its channels. */
export interface ColorView {
  /** `null` without one. */
  readonly color: Color | null;
  /** A space's channels as they were set, chroma's past its end included. */
  channels(space: ColorSpace): readonly number[];
  /** The text it was asked for with; the value's own, where it wasn't. */
  readonly asked: string | null;
}

export interface KeptColor {
  /** The owner's value, as it starts and whenever it is another text. */
  arrive(text: string | null): void;
  /** `text` was asked for elsewhere, by a form's reset: it waits like the rest. */
  owe(text: string | null): void;
  /**
   * What a value shows before it arrives: a render reads it, and may be thrown
   * away. Changes nothing.
   */
  at(text: string | null): ColorView;
  /** The texts asked for that wait for an answer, the oldest first. */
  pending(): readonly (string | null)[];
  /** What a step counts from: the color asked for last, or the value. */
  last(): ColorView & { readonly text: string | null };
  /** Where a channel ends, which can depend on the others. */
  maxOf(space: ColorSpace, values: readonly number[], index: number): number;
  /** The color now, or `null`. */
  color(): Color | null;
  /** A space's channels as they were set, chroma's past its end included. */
  channels(space: ColorSpace): readonly number[];
  /**
   * Moves channels of a space, by their keys, `alpha` (0 to 100) among them.
   * Returns whether the owner was asked.
   */
  move(space: ColorSpace, changes: Readonly<Record<string, number>>): boolean;
  /** Sets a whole color: typed, a swatch's, or none. */
  set(color: Color | null): boolean;
  start(): ColorStart;
  /** Escape: the value as it was, its text and its channels. */
  cancel(from: ColorStart): boolean;
  /**
   * The drag was let go. Gives back the text it began with, as that was
   * written, if the color has the same one in `format`. Returns whether there
   * is something to commit.
   */
  end(from: ColorStart): boolean;
  /** Focus left: the next step counts from the value. */
  leave(): void;
}

export function createKeptColor({
  format,
  hasAlpha,
  ask,
}: KeptColorOptions): KeptColor {
  let shown: Entry = { text: null, color: null, channels: new Map() };
  let waiting: readonly Entry[] = [];
  /** Whether a step counts from the value, whatever was asked for. */
  let hasLeft = false;
  /** What a reset asked for: without an answer in time, it was refused. */
  let owed: { readonly entry: Entry; readonly at: number } | undefined;
  /** What a step counts from: the last color asked for, or the value. */
  const last = () => {
    const newest = waiting[waiting.length - 1];
    if (!newest || hasLeft) return shown;
    const isRefused =
      newest === owed?.entry && Date.now() - owed.at >= UNANSWERED;
    return isRefused ? shown : newest;
  };

  /** A color in `format`, which says whether two values are the same one. */
  const keyOf = (color: Color | null): string | null =>
    color && formatColor(hasAlpha() ? color : { ...color, alpha: 1 }, format());

  const maxOf = (
    space: ColorSpace,
    values: readonly number[],
    index: number,
  ) => {
    const { max } = space.channels[index]!;
    return typeof max === 'number' ? max : max(values, gamutOf(format()));
  };
  /** The color of channels, each within its range. */
  const rgbOf = (space: ColorSpace, values: readonly number[]) =>
    space.toRgb(
      values.map((value, index) =>
        clamp(value, space.channels[index]!.min, maxOf(space, values, index)),
      ),
    );

  /** Whether a channel can move by half its range and leave the color. */
  const isMissing = (
    space: ColorSpace,
    values: readonly number[],
    index: number,
  ): boolean => {
    const { min } = space.channels[index]!;
    const max = maxOf(space, values, index);
    const half = (max - min) / 2;
    const value = clamp(values[index]!, min, max);
    const from = { rgb: rgbOf(space, values), alpha: 1 };
    return [value - half, value + half]
      .filter((to) => to >= min && to <= max)
      .every((to) => {
        const moved = values.map((each, at) => (at === index ? to : each));
        return isSame(from, { rgb: rgbOf(space, moved), alpha: 1 });
      });
  };

  /** A space's channels for `color`: those it doesn't have, from `before`. */
  const read = (
    space: ColorSpace,
    color: Color,
    before: readonly number[] | undefined,
  ): readonly number[] => {
    const values = space.fromRgb(color.rgb);
    return before
      ? values.map((value, index) =>
          isMissing(space, values, index) ? before[index]! : value,
        )
      : values;
  };

  /** Each space in use for another color, from what was there. */
  const follow = (color: Color | null, before: Entry): Channels =>
    color
      ? new Map(
          [...before.channels].map(([space, values]) => [
            space,
            read(space, color, values),
          ]),
        )
      : new Map();

  const channelsOf = (entry: Entry, space: ColorSpace): readonly number[] => {
    const known = entry.channels.get(space);
    if (known) return known;
    const values = [...read(space, entry.color ?? START, undefined)];
    const twin = entry.channels.get(space === hsb ? hsl : hsb);
    if (twin && (space === hsb || space === hsl)) values[0] = twin[0]!;
    // Kept from now on, so a gray that comes next leaves its hue here.
    (entry.channels as Map<ColorSpace, readonly number[]>).set(space, values);
    return values;
  };

  /**
   * Shows `entry` where the value has its text already, else asks for it.
   * `isExact` compares the texts as they are written.
   */
  const request = (entry: Entry, isExact = false): boolean => {
    const key = keyOf(entry.color);
    // The text too: a rounded one, read again, may round to another.
    const isSameText = (other: Entry) =>
      other.text === entry.text || (!isExact && keyOf(other.color) === key);
    const pending = waiting[waiting.length - 1];
    const isPending = pending !== undefined && !isSameText(pending);
    // The same one again: its newer channels count.
    const before = pending && !isPending ? waiting.slice(0, -1) : waiting;
    if (isSameText(shown) && !isPending) {
      // Without alpha, the text may have one all the same: it stays.
      const alpha = hasAlpha() ? entry.color?.alpha : shown.color?.alpha;
      const color = entry.color && { ...entry.color, alpha: alpha ?? 1 };
      shown = { ...entry, color, text: shown.text };
      if (pending) waiting = [...before, { ...entry, text: pending.text }];
      return false;
    }
    const previous = waiting;
    waiting = [...before, entry].slice(-MOST);
    if (ask(entry.text, isPending)) {
      hasLeft = false;
      return true;
    }
    waiting = previous;
    return false;
  };

  const entryOf = (color: Color | null, channels: Channels): Entry => ({
    text: keyOf(color),
    color,
    channels,
  });

  /** What shows once `text` arrives, and what still waits then. */
  const answer = (text: string | null): readonly [Entry, readonly Entry[]] => {
    let index = waiting.findIndex((entry) => entry.text === text);
    if (text === shown.text) {
      // An owner may answer several at once and end where it was.
      return index === -1
        ? [shown, waiting]
        : [waiting[index]!, waiting.slice(index + 1)];
    }
    const color = text === null ? null : parseColor(text, format());
    const isLike = (entry: Entry) =>
      color && entry.color
        ? isSame(color, entry.color, hasAlpha())
        : color === entry.color;
    if (index === -1) index = waiting.findIndex(isLike);
    if (index !== -1) {
      const { text: asked, channels } = waiting[index]!;
      return [{ text, asked, color, channels }, waiting.slice(index + 1)];
    }
    return keyOf(color) === keyOf(shown.color)
      ? [{ ...shown, text }, waiting]
      : [{ text, color, channels: follow(color, shown) }, []];
  };
  const viewOf = (entry: Entry): ColorView => ({
    color: entry.color,
    asked: entry.asked === undefined ? entry.text : entry.asked,
    channels: (space) => channelsOf(entry, space),
  });

  return {
    leave() {
      hasLeft = true;
    },
    arrive(text) {
      [shown, waiting] = answer(text);
    },
    owe(text) {
      if (text === shown.text && waiting.length === 0) return;
      const color = text === null ? null : parseColor(text, format());
      const entry = { text, color, channels: follow(color, last()) };
      waiting = [...waiting, entry].slice(-MOST);
      owed = { entry, at: Date.now() };
      // Also after a click on the Reset button, which took focus away.
      hasLeft = false;
    },
    // The value that is here already stays, whatever waits for an answer.
    at: (text) => viewOf(text === shown.text ? shown : answer(text)[0]),
    pending: () => waiting.map(({ text }) => text),
    last: () => ({ ...viewOf(last()), text: last().text }),
    maxOf,
    color: () => shown.color,
    channels: (space) => channelsOf(shown, space),
    move(space, changes) {
      const base = last();
      const from = channelsOf(base, space);
      const values = space.channels.map(
        ({ key }, index) => changes[key] ?? from[index]!,
      );
      const { alpha } = base.color ?? START;
      const color: Color = {
        rgb: rgbOf(space, values),
        alpha: changes['alpha'] === undefined ? alpha : changes['alpha'] / 100,
      };
      const channels = new Map(follow(color, base));
      channels.set(space, values);
      const twin = space === hsb ? hsl : space === hsl ? hsb : undefined;
      const other = twin && channels.get(twin);
      if (other) channels.set(twin, [values[0]!, ...other.slice(1)]);
      return request(entryOf(color, channels));
    },
    set: (color) => request(entryOf(color, follow(color, last()))),
    start: () => ({ entry: last() }),
    cancel: ({ entry }) => request(entry, true),
    end({ entry }) {
      const now = last();
      if (keyOf(now.color) !== keyOf(entry.color)) return true;
      if (now.text !== entry.text) request({ ...now, text: entry.text }, true);
      return false;
    },
  };
}
