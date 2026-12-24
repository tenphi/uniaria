/**
 * What Progress and Meter share, from the approved Progress and Meter spec
 * (`./spec.md`): a value between two bounds, its share of the range, its text
 * in the page's language, and the parts that show it. Each adds its role, its
 * CSS variable and its own state.
 *
 * `setValue()` writes the value as a public action: the binder writes it to
 * the DOM, so a bar an upload moves hundreds of times renders nothing.
 */

import { changeOf } from '../../dom';
import type { DomPartProps } from '../../dom';
import type { Bindable, SetupContext } from '../../runtime';
import { prop } from '../../runtime';
import { percentOf } from '../slider/values';
import type { ValueFormatContext } from '../value-format';
import { createValueFormat } from '../value-format';

/**
 * What `getValueText` gets beside the value. `Value` is `number` for a Meter,
 * which always has one.
 */
export interface GaugeTextDetails<Value extends number | null = number | null> {
  /** The value as `formatOptions` and the language write it: `37%`; empty for an unknown amount. */
  readonly formatted: string;
  /** Its share of the range, 0 to 100; `null` for an unknown amount. */
  readonly percent: Value;
  readonly minValue: number;
  readonly maxValue: number;
}

/** The value's text, `3 of 12 files`, in place of the formatted value. */
export type GaugeText<Value extends number | null> = (
  value: Value,
  details: GaugeTextDetails<Value>,
) => string;

export const GAUGE_PARTS = [
  'root',
  'label',
  'valueText',
  'track',
  'fill',
] as const;

type GaugePart = (typeof GAUGE_PARTS)[number];

/** The props both take; each adds its `value` and `getValueText`. */
export const gaugeProps = {
  minValue: prop(0),
  maxValue: prop(100),
  // A percent is the share of the range; another style formats the value.
  formatOptions: prop<Intl.NumberFormatOptions>(
    { style: 'percent' },
    { attribute: false },
  ),
  locale: prop<string | undefined>(undefined, { type: 'string' }),
  labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
};

interface GaugeReaders {
  minValue(): number;
  maxValue(): number;
  formatOptions(): Intl.NumberFormatOptions;
  locale(): string | undefined;
  labelledBy(): string | undefined;
}

type GaugeContext = ValueFormatContext &
  Pick<SetupContext<GaugePart, never, never>, 'ids'> & {
    readonly props: GaugeReaders;
  };

export interface GaugeOptions<Value> {
  readonly value: Bindable<Value>;
  readonly getValueText: () =>
    ((value: never, details: never) => string) | undefined;
  /** Meter has a value at all times: its minimum without one. */
  readonly hasUnknown: boolean;
}

/** A bound, or its default for one that isn't a number. */
const boundOr = (bound: number, fallback: number): number =>
  Number.isFinite(bound) ? bound : fallback;

export function createGauge<Value>(
  ctx: GaugeContext,
  { value: own, getValueText, hasUnknown }: GaugeOptions<Value>,
) {
  const { props } = ctx;
  const min = () => boundOr(props.minValue(), 0);
  // A maximum under the minimum is the minimum, as Slider's.
  const max = () => Math.max(min(), boundOr(props.maxValue(), 100));
  /** The value shown: between the bounds, or `null` for an unknown amount. */
  const value = (): number | null => {
    const raw: unknown = own.get();
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return hasUnknown ? null : min();
    }
    return Math.min(max(), Math.max(min(), raw));
  };
  const percent = (): number | null => {
    const current = value();
    return current === null
      ? null
      : percentOf(current, { min: min(), max: max(), step: 1, gap: 0 });
  };

  const formatter = createValueFormat(ctx, {
    locale: props.locale,
    formatOptions: props.formatOptions,
  });
  const isComplete = () => max() > min() && value() === max();
  /**
   * The share of the range as a percentage. Progress says "100%" only once it
   * is complete, so one that rounds up to it is rounded down (99.6 is 99%).
   */
  const formatShare = (share: number): string => {
    const format = formatter();
    const text = format.format(share / 100);
    if (!hasUnknown || isComplete() || text !== format.format(1)) return text;
    const parts = 10 ** (format.resolvedOptions().maximumFractionDigits ?? 0);
    return format.format(Math.floor(share * parts) / parts / 100);
  };
  const valueText = (): string => {
    const current = value();
    const share = percent();
    const formatted =
      current === null || share === null
        ? ''
        : props.formatOptions().style === 'percent'
          ? formatShare(share)
          : formatter().format(current);
    const write = getValueText() as GaugeText<number | null> | undefined;
    return write
      ? write(current, {
          formatted,
          percent: share,
          minValue: min(),
          maxValue: max(),
        })
      : formatted;
  };

  // Referenced only while it is there, as Field's label.
  const hasLabel = () => ctx.element('label') !== null;
  const isLabelled = ctx.state(false);
  ctx.effect(() => isLabelled.set(hasLabel()));
  ctx.watch(hasLabel, (isNow) => isLabelled.set(isNow));

  return {
    min,
    max,
    value,
    percent,
    valueText,
    isComplete,
    setValue: (next: Value) => {
      own.set(next, changeOf('action'));
    },
    labelledBy: () =>
      [isLabelled.get() ? ctx.ids.label : undefined, props.labelledBy()]
        .filter(Boolean)
        .join(' ') || undefined,
  };
}

export type Gauge = Pick<
  ReturnType<typeof createGauge<number | null>>,
  'min' | 'max' | 'value' | 'percent' | 'valueText' | 'labelledBy'
>;

export interface GaugeView {
  readonly role: 'progressbar' | 'meter';
  /** The custom property on the root that the fill follows. */
  readonly variable: `--${string}`;
  readonly labelId: string;
  /** State attributes for every part. */
  readonly state?: Readonly<Record<string, string | undefined>>;
}

export function connectGauge(
  gauge: Gauge,
  { role, variable, labelId, state }: GaugeView,
): Record<GaugePart, DomPartProps> {
  const value = gauge.value();
  const percent = gauge.percent();
  const text = gauge.valueText();
  return {
    root: {
      attrs: {
        role,
        'aria-valuemin': String(gauge.min()),
        'aria-valuemax': String(gauge.max()),
        // Without it, the amount is unknown.
        'aria-valuenow': value === null ? undefined : String(value),
        'aria-valuetext': text || undefined,
        'aria-labelledby': gauge.labelledBy(),
        ...state,
      },
      style: { [variable]: percent === null ? undefined : `${percent}%` },
    },
    // Hidden, it still names the root. NVDA leaves a visible label's name out,
    // to read the label by itself, and never does inside this role.
    label: { attrs: { id: labelId, 'aria-hidden': 'true', ...state } },
    // The root says it already, through `aria-valuetext`.
    valueText: {
      attrs: { 'aria-hidden': 'true', ...state },
      properties: { textContent: text },
    },
    track: { attrs: { ...state } },
    fill: { attrs: { ...state } },
  };
}
