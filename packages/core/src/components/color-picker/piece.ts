/**
 * What every piece shares (ColorPicker spec, What a piece takes from its
 * picker): it edits the color of the picker around it, and one of its own when
 * there is none.
 */

import { isDevelopmentMode, warn } from '../../dom';
import type { SetupContext } from '../../runtime';
import { createColorHolder } from './holder';
import type { ColorContext, ColorHolder, ColorHolderOptions } from './holder';
import { colorPickerLink } from './link';
import type { ColorPickerApi } from './link';

type PieceContext = ColorContext & {
  link: SetupContext<never, Record<never, never>, Record<never, never>>['link'];
};

export interface ColorPiece {
  /** The picker's, or its own. Read it where it is used. */
  holder(): ColorHolder;
  /** The picker around it, if any. */
  picker(): ColorPickerApi | undefined;
  hasPicker(): boolean;
  isDisabled(): boolean;
  isReadOnly(): boolean;
}

export function createColorPiece(
  ctx: PieceContext,
  name: string,
  /** Whether it can't do its work, such as for a channel that isn't there. */
  isOff: () => boolean = () => false,
  /** For a field, whose form counts too. */
  options?: ColorHolderOptions,
): ColorPiece {
  const { props } = ctx;
  const linked = () =>
    ctx.link(colorPickerLink, (picker) => picker.snapshot())?.api;
  const isDisabled = () =>
    props.isDisabled() || isOff() || (linked()?.isDisabled() ?? false);
  const isReadOnly = () =>
    props.isReadOnly() || (linked()?.isReadOnly() ?? false);
  const own = createColorHolder(ctx, options ?? { isDisabled, isReadOnly });
  const hasPicker = () => linked() !== undefined;

  if (isDevelopmentMode) {
    let hasWarned = false;
    const check = () => {
      const { value } = props;
      if (hasWarned || !hasPicker()) return;
      if (!value.isControlled() && value.getDefault() === undefined) return;
      hasWarned = true;
      warn(
        `${name}: inside a ColorPicker it shows and sets the picker's color, ` +
          'so its own `value` and `defaultValue` do nothing. Give them to the ' +
          'ColorPicker.',
      );
    };
    ctx.effect(check);
    ctx.watch(hasPicker, check);
  }

  return {
    holder: () => linked() ?? own,
    picker: linked,
    hasPicker,
    isDisabled,
    isReadOnly,
  };
}
