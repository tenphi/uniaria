/**
 * The channel that a slider or a number field moves (ColorPicker spec,
 * Channels): which one its `channel` and `space` name, its number now, and what
 * is wrong with them.
 */

import { hsb } from '../../collections/colors/spaces';
import type { ColorSpace } from '../../collections/colors/types';
import { isDevelopmentMode, warn } from '../../dom';
import type { PropSpec, SetupContext } from '../../runtime';
import { prop } from '../../runtime';
import { findChannel } from './channels';
import type { ColorSpaceName, KnownChannel } from './channels';
import type { ColorHolder, ColorHolderOptions } from './holder';
import { createColorPiece } from './piece';
import type { ColorPiece } from './piece';

export const channelProps = {
  channel: prop('hue'),
  space: prop<ColorSpaceName | ColorSpace | undefined>(undefined, {
    type: 'string',
  }),
};

const HUE = findChannel('hue', hsb)!;

type ChannelContext = Parameters<typeof createColorPiece>[0] &
  SetupContext<
    never,
    {
      readonly channel: PropSpec<string>;
      readonly space: PropSpec<ColorSpaceName | ColorSpace | undefined>;
    },
    Record<never, never>
  >;

export interface Channel {
  /** Hue where it isn't known, so a page still renders. */
  channel(): KnownChannel;
  isAlpha(): boolean;
  /** Its number now, as it was set. Without a color, red's. */
  valueOf(holder: ColorHolder): number;
  /** The piece, disabled for a channel that can't be moved. */
  readonly piece: ColorPiece;
}

export function createChannel(
  ctx: ChannelContext,
  name: string,
  options?: ColorHolderOptions,
): Channel {
  const { props } = ctx;
  const known = ctx.memo(
    () => [props.channel(), props.space()] as const,
    findChannel,
  );
  const channel = () => known() ?? HUE;
  const isAlpha = () => channel().index < 0;
  const problem = () => {
    if (!known()) return 'space';
    return isAlpha() && !piece.holder().hasAlpha() ? 'alpha' : null;
  };
  const piece: ColorPiece = createColorPiece(
    ctx,
    name,
    () => problem() !== null,
    options,
  );
  if (isDevelopmentMode) {
    const check = () => {
      const kind = problem();
      if (kind === null) return;
      warn(
        kind === 'alpha'
          ? `${name}: the channel "alpha" needs \`hasAlpha\`, on the ` +
              'ColorPicker when it is in one. It is disabled.'
          : `${name}: there is no channel "${props.channel()}" in the color ` +
              'space. It is disabled.',
      );
    };
    ctx.effect(check);
    ctx.watch(problem, check);
  }
  return {
    channel,
    isAlpha,
    valueOf(holder) {
      const { space, index } = channel();
      const view = holder.view();
      return index < 0
        ? (view.color?.alpha ?? 1) * 100
        : view.channels(space)[index]!;
    },
    piece,
  };
}
