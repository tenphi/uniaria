/**
 * ColorSlider's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

/** What a change says about itself (the change details spec). */
export interface ColorChange {
  readonly reason: string;
  cancel(): void;
}

/** One axis of a space of your own. */
export interface ColorChannel {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A space of your own, for `space` and, with its text, for `format`. */
export interface ColorTextSpace {
  readonly name: string;
  readonly channels: readonly ColorChannel[];
  toRgb(channels: readonly number[]): readonly [number, number, number];
  fromRgb(rgb: readonly [number, number, number]): readonly number[];
  parse(
    text: string,
  ): { readonly channels: readonly number[]; readonly alpha: number } | null;
  format(channels: readonly number[], alpha: number): string;
}

/** A lone piece's props, which a picker has too. */
export interface ColorProps {
  value: string | null;
  defaultValue: string | null;
  format: 'hex' | 'rgb' | 'hsl' | ColorTextSpace;
  hasAlpha: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  locale: string | undefined;
  channelLabels: Partial<Record<string, string>> | undefined;
  emptyLabel: string;
  getColorName: ((color: unknown, details: unknown) => string) | undefined;
  /** Called with each new value, as the adapter's consumers hear it. */
  onValueChange(value: string | null, details: ColorChange): void;
  onValueCommit(value: string | null, details: ColorChange): void;
}

export interface ColorSliderProps extends ColorProps {
  channel: string;
  space: 'hsb' | 'hsl' | 'rgb' | ColorTextSpace | undefined;
  orientation: 'horizontal' | 'vertical';
}

export interface ColorSliderState {
  value: string | null;
  channelValue: number;
  isDragging: boolean;
  focusedThumb: number | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  hasPicker: boolean;
}
