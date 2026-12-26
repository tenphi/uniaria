/**
 * The color a picker or a lone piece holds (ColorPicker spec, The color): the
 * bindable `value`, the channels its text can't hold (`kept.ts`), and what
 * reports a change and its commit. A picker gives its own to the pieces inside
 * through `colorPickerLink`.
 *
 * A render reads what a value shows without taking it in, since React may throw
 * the render away. The value is taken in after the flush.
 */

import { toOklch } from '../../collections/colors/convert';
import { createKeptColor } from '../../collections/colors/kept';
import type { ColorStart, ColorView } from '../../collections/colors/kept';
import { colorName } from '../../collections/colors/name';
import {
  formatColor,
  gamutOf,
  parseColor,
} from '../../collections/colors/text';
import type {
  Color,
  ColorFormat,
  ColorGamut,
  ColorSpace,
} from '../../collections/colors/types';
import { isDevelopmentMode, warn } from '../../dom';
import type { ChangeOptions, EventSpec, SetupContext } from '../../runtime';
import { bindable, event, prop } from '../../runtime';
import { snapToStep } from '../number-input/number';
import { TEXTS } from './texts';

/** What `getColorName` gets beside the color. */
export interface ColorNameDetails {
  /** In OKLCH: the hue in degrees, the others 0 to 1. */
  readonly hue: number;
  readonly lightness: number;
  readonly chroma: number;
  /** 0 to 1. Always 1 for an area and a slider, which name it opaque. */
  readonly alpha: number;
  readonly locale: string;
  /** For a hue slider, which says only "purple". */
  readonly isHueOnly: boolean;
}

/** Names a color, in your language. */
export type ColorNameText = (color: Color, details: ColorNameDetails) => string;

/** What a picker and a lone piece both take. */
export const colorProps = {
  value: bindable<string | null>(null, { type: 'string' }),
  format: prop<ColorFormat>('hex', { type: 'string' }),
  hasAlpha: prop(false),
  isDisabled: prop(false),
  isReadOnly: prop(false, { attribute: 'readonly' }),
  locale: prop<string | undefined>(undefined, { type: 'string' }),
  channelLabels: prop<Partial<Record<string, string>> | undefined>(undefined, {
    attribute: false,
  }),
  emptyLabel: prop<string>(TEXTS.emptyLabel),
  getColorName: prop<ColorNameText | undefined>(undefined, {
    attribute: false,
  }),
};

export const colorEvents = {
  valueCommit: event<string | null>({ hasDetails: true }),
};

export type ColorContext = SetupContext<
  string,
  typeof colorProps,
  { valueCommit: EventSpec<string | null, true> }
>;

export interface ColorHolderOptions {
  isDisabled(): boolean;
  isReadOnly(): boolean;
  /** Right before a value is reported. */
  onAsk?(text: string | null): void;
}

/** What a press, a drag or a held key began with. */
export interface ColorGesture extends ColorStart {
  readonly value: string | null;
}

export interface ColorHolder {
  isDisabled(): boolean;
  isReadOnly(): boolean;
  /** Another object once anything below reads otherwise. */
  snapshot(): unknown;
  /** The value as its owner wrote it. */
  value(): string | null;
  /** The color now, and its channels. */
  view(): ColorView;
  gamut(): ColorGamut;
  hasAlpha(): boolean;
  /** Where a channel ends now. */
  maxOf(space: ColorSpace, index: number): number;
  locale(): string | undefined;
  channelLabels(): Partial<Record<string, string>> | undefined;
  emptyLabel(): string;
  /** `locale` is read only for a name of the consumer's: asking Intl is slow. */
  nameOf(color: Color, locale: () => string, isHueOnly?: boolean): string;
  /** A press, a drag or a held key begins. Give it back to `end()`. */
  begin(): ColorGesture;
  /** Sets channels, by their keys, `alpha` (0 to 100) among them. */
  move(
    space: ColorSpace,
    changes: Readonly<Record<string, number>>,
    change: ChangeOptions,
  ): void;
  /**
   * The same for a key, which went from `shown` to `changes`: it goes as far
   * from the color asked for last, which an owner may still owe.
   */
  step(
    space: ColorSpace,
    changes: Readonly<Record<string, number>>,
    shown: Readonly<Record<string, number>>,
    change: ChangeOptions,
  ): void;
  /** Commits what `begin()` started, or puts the color back. */
  end(from: ColorGesture, change: ChangeOptions, isTakenBack?: boolean): void;
  /**
   * Sets a whole color from its text, or none, and commits it. `false` for a
   * text that is no color, and where a person can't change it either.
   */
  setValue(text: unknown, change: ChangeOptions): boolean;
  /** Focus left the picker, or the lone piece. */
  leave(): void;
}

export function createColorHolder(
  ctx: ColorContext,
  { isDisabled, isReadOnly, onAsk }: ColorHolderOptions,
): ColorHolder {
  const { props } = ctx;
  const { value, format, hasAlpha } = props;
  /** The change under way, for what the kept color asks for. */
  let current: ChangeOptions = { reason: 'action' };
  const kept = createKeptColor({
    format,
    hasAlpha,
    ask(text, hasPending) {
      let isCanceled = false;
      onAsk?.(text);
      value.set(text, {
        ...current,
        hasPending,
        cancel() {
          isCanceled = true;
          current.cancel?.();
        },
      });
      return !isCanceled;
    },
  });

  // What is kept isn't state, so this tells that it changed.
  const version = ctx.state(0);
  const changed = () => version.set(version.get() + 1);
  /** Texts that write the same color commit alike. */
  const keyOf = (text: string | null) =>
    text === null ? null : formatColor(text, format()) || text;
  /** A change that is done, and whose owner hasn't answered. */
  let commit: { readonly text: string | null; report(): void } | null = null;
  /** The value the kept color has taken in. */
  let taken: string | null | undefined;
  const take = () => {
    if (value.get() === taken) return;
    taken = value.get();
    kept.arrive(taken);
    changed();
    if (!commit) return;
    const { text, report } = commit;
    if (keyOf(taken) === keyOf(text)) {
      commit = null;
      report();
    } else if (!kept.isWaiting(text)) {
      // The owner has a color of its own.
      commit = null;
    }
  };
  ctx.effect(take);
  ctx.watch(value.get, take);
  const act = <T>(change: ChangeOptions, run: () => T): T =>
    ctx.batch(() => {
      take();
      current = change;
      const result = run();
      changed();
      // Uncontrolled, it took already.
      take();
      return result;
    });

  const view = ctx.memo(
    () => [value.get(), format(), hasAlpha(), version.get()] as const,
    (text, _format, _hasAlpha, _version) => kept.at(text),
  );
  const snapshot = ctx.memo(
    () =>
      [
        view(),
        isDisabled(),
        isReadOnly(),
        props.locale(),
        props.channelLabels(),
        props.emptyLabel(),
        props.getColorName(),
      ] as const,
    (...all) => all,
  );

  if (isDevelopmentMode) {
    let hasWarned = false;
    const check = () => {
      const text = value.get();
      if (hasWarned || !text || view().color) return;
      hasWarned = true;
      warn(
        `${JSON.stringify(text)} is no color that UniAria reads, so there is ` +
          'none. Write it as hex, rgb(), hsl(), oklch() or color().',
      );
    };
    ctx.effect(check);
    ctx.watch(view, check);
  }

  /** Each channel of `changes` where `to` puts it, from the last color. */
  const moveTo = (
    space: ColorSpace,
    changes: Readonly<Record<string, number>>,
    change: ChangeOptions,
    to: (
      key: string,
      at: number,
      axis: { min: number; max: number; snap(value: number): number },
    ) => number | undefined,
  ) => {
    const last = kept.last();
    const values = last.channels(space);
    const next: Record<string, number> = {};
    for (const key of Object.keys(changes)) {
      const index = space.channels.findIndex((each) => each.key === key);
      const { min = 0, step = 1 } = space.channels[index] ?? {};
      const max = index < 0 ? 100 : kept.maxOf(space, values, index);
      const at = index < 0 ? (last.color?.alpha ?? 1) * 100 : values[index]!;
      const snap = (value: number) => snapToStep(value, min, max, step);
      const value = to(key, at, { min, max, snap });
      if (value !== undefined) next[key] = value;
    }
    act(change, () => kept.move(space, next));
  };
  const begin = (): ColorGesture => {
    commit = null;
    return { ...kept.start(), value: value.get() };
  };
  const end: ColorHolder['end'] = (from, change, isTakenBack = false) => {
    if (isTakenBack) {
      act(change, () => kept.cancel(from));
      return;
    }
    if (!act(change, () => kept.end(from))) return;
    const { text } = kept.last();
    // Back at the value that was there: only what an owner still owed is
    // taken back, and there is nothing to save.
    if (keyOf(text) === keyOf(from.value)) return;
    const report = () => ctx.emit('valueCommit', value.get(), change);
    if (value.get() === text) report();
    else if (value.isControlled()) commit = { text, report };
  };
  return {
    isDisabled,
    isReadOnly,
    snapshot,
    value: value.get,
    view,
    gamut: () => gamutOf(format()),
    hasAlpha,
    maxOf: (space, index) => kept.maxOf(space, view().channels(space), index),
    locale: props.locale,
    channelLabels: props.channelLabels,
    emptyLabel: props.emptyLabel,
    nameOf(color, locale, isHueOnly = false) {
      const name = props.getColorName();
      if (!name) return colorName(color, { isHueOnly });
      const [lightness, chroma, hue] = toOklch(color.rgb);
      const { alpha } = color;
      return name(color, {
        hue,
        lightness,
        chroma,
        alpha,
        locale: locale(),
        isHueOnly,
      });
    },
    begin,
    // A thumb that a pointer holds where it is keeps what is between two steps:
    // else a hand that shakes makes 264 of a hue of 263.7.
    move: (space, changes, change) =>
      moveTo(space, changes, change, (key, at, { snap }) =>
        snap(at) === changes[key] ? at : changes[key],
      ),
    step: (space, changes, shown, change) =>
      moveTo(space, changes, change, (key, at, { min, max, snap }) => {
        const to = changes[key]!;
        // At an end, wherever it came from: Home and End go there.
        if (to === min || to === max) return to;
        const by = to - shown[key]!;
        return by === 0 ? undefined : snap(snap(at) + by);
      }),
    end,
    setValue(text, change) {
      if (isDisabled() || isReadOnly()) return false;
      const color =
        typeof text === 'string' ? parseColor(text, format()) : null;
      if (text !== null && !color) return false;
      const from = begin();
      act(change, () => kept.set(color));
      end(from, change);
      return true;
    },
    leave: () => kept.leave(),
  };
}
