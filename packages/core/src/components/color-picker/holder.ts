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
import type {
  ChangeOptions,
  EventSpec,
  PropSpec,
  SetupContext,
} from '../../runtime';
import { bindable, event, prop } from '../../runtime';
import { createAsked } from '../../dom/asked';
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

/** A ColorField's own `format` may be unset: it shows the picker's then. */
type HolderProps = Omit<typeof colorProps, 'format'> & {
  readonly format: PropSpec<ColorFormat | undefined>;
};

export type ColorContext = SetupContext<
  string,
  HolderProps,
  { valueCommit: EventSpec<string | null, true> }
>;

export interface ColorHolderOptions {
  isDisabled(): boolean;
  isReadOnly(): boolean;
  /** Right before a value is reported. */
  onAsk?(text: string | null): void;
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
  /** The colors asked for that the owner hasn't answered, the oldest first. */
  pending(): readonly (string | null)[];
  /** Whether the color that came last answered one that was asked for. */
  wasAnswer(): boolean;
  /** What the value is written in. */
  format(): ColorFormat;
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
  begin(): ColorStart;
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
  end(from: ColorStart, change: ChangeOptions, isTakenBack?: boolean): void;
  /**
   * Sets a whole color from its text, or none, and commits it. `false` for a
   * text that is no color, and where a person can't change it either.
   */
  setValue(text: unknown, change: ChangeOptions): boolean;
  /** The same for a color that was read already. */
  setColor(color: Color | null, change: ChangeOptions): void;
  /** Focus left the picker, or the lone piece. */
  leave(): void;
  /** A form's reset asked for `text`: what is typed since stays (#716). */
  noteAsked(text: string | null): void;
}

export function createColorHolder(
  ctx: ColorContext,
  { isDisabled, isReadOnly, onAsk }: ColorHolderOptions,
): ColorHolder {
  const { props } = ctx;
  const { value, hasAlpha } = props;
  const format = () => props.format() ?? 'hex';
  /** Texts that write the same color commit alike. */
  const keyOf = (text: string | null) =>
    text === null ? null : formatColor(text, format()) || text;
  /** The change under way, for what the kept color asks for. */
  let current: ChangeOptions = { reason: 'action' };
  const kept = createKeptColor({
    format,
    hasAlpha,
    ask(text, hasPending) {
      return asked.ask(text, () => {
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
      });
    },
  });

  // An owner may write the answer another way, with less room: it is still the
  // answer to what was asked for.
  const asked = createAsked(
    ctx,
    () => kept.at(value.get()).asked,
    (a, b) => a === b || keyOf(a) === keyOf(b),
  );
  // What is kept isn't state, so this tells that it changed.
  const version = ctx.state(0);
  const changed = () => version.set(version.get() + 1);
  /** The value the kept color has taken in. */
  let taken: string | null | undefined;
  const take = () => {
    if (value.get() === taken) return;
    taken = value.get();
    kept.arrive(taken);
    changed();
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
  const reporter = (change: ChangeOptions) => () =>
    ctx.emit('valueCommit', value.get(), change);
  const end: ColorHolder['end'] = (from, change, isTakenBack = false) => {
    act(change, () => (isTakenBack ? kept.cancel(from) : kept.end(from)));
    // `kept` asked for the color to go back to: the last one asked for.
    if (isTakenBack) asked.back(() => undefined, reporter(change));
    else asked.end(reporter(change));
  };
  const setColor = (color: Color | null, change: ChangeOptions) => {
    asked.once(
      () =>
        act(change, () => {
          const from = kept.start();
          const isAsked = kept.set(color);
          kept.end(from);
          return isAsked;
        }),
      reporter(change),
    );
  };
  return {
    isDisabled,
    isReadOnly,
    snapshot,
    value: value.get,
    view,
    noteAsked(text) {
      take();
      kept.owe(text);
      // A reset commits nothing.
      asked.once(
        () => asked.ask(text, () => true),
        () => undefined,
      );
    },
    pending: () => kept.pending(),
    wasAnswer: asked.wasAnswer,
    format,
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
    begin: kept.start,
    // A thumb that a pointer holds where it is keeps what is between two steps:
    // else a hand that shakes makes 264 of a hue of 263.7.
    move: (space, changes, change) =>
      moveTo(space, changes, change, (key, at, { snap }) =>
        snap(at) === changes[key] ? at : changes[key],
      ),
    step: (space, changes, shown, change) =>
      moveTo(space, changes, change, (key, at, { snap }) => {
        const to = changes[key]!;
        // Home and End go there, wherever it came from. An arrow that shows an
        // end may only pass by it, while an owner is late.
        const { key: pressed } = (change.event ?? {}) as Partial<KeyboardEvent>;
        if (pressed === 'Home' || pressed === 'End') return to;
        const by = to - shown[key]!;
        return by === 0 ? undefined : snap(snap(at) + by);
      }),
    end,
    setValue(text, change) {
      if (isDisabled() || isReadOnly()) return false;
      const color =
        typeof text === 'string' ? parseColor(text, format()) : null;
      if (text !== null && !color) return false;
      setColor(color, change);
      return true;
    },
    setColor,
    leave: () => kept.leave(),
  };
}
