/**
 * ColorSlider's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

/** A lone piece's props, which a picker has too. */
export interface ColorProps {
  value: string | null;
  defaultValue: string | null;
  format: 'hex' | 'rgb' | 'hsl';
  hasAlpha: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  locale: string | undefined;
  channelLabels: Partial<Record<string, string>> | undefined;
  emptyLabel: string;
  getColorName: ((color: unknown, details: unknown) => string) | undefined;
}

export interface ColorSliderProps extends ColorProps {
  channel: string;
  space: 'hsb' | 'hsl' | 'rgb' | undefined;
  orientation: 'horizontal' | 'vertical';
}

export interface ColorSliderState {
  value: string | null;
  channelValue: number;
  isDragging: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  hasPicker: boolean;
}
