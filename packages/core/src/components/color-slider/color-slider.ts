/**
 * ColorSlider, from the approved spec (`../color-picker/spec.md`): one channel
 * of a color, such as its hue. It is a Slider with one thumb: the slider moves
 * a number, and the color behind it (`../color-picker/holder.ts`) is the
 * picker's, or its own. It hears of the slider's every request
 * (`SliderFollower`), since a press can change the color and leave the number.
 */

import { isDevelopmentMode, warn } from '../../dom';
import type { DomPartProps } from '../../dom';
import type { ColorStart } from '../../collections/colors/kept';
import { hsb } from '../../collections/colors/spaces';
import type { ColorSpace } from '../../collections/colors/types';
import type { ChangeDetails, Composed, PartProps } from '../../runtime';
import { defineBehavior, prop } from '../../runtime';
import {
  colorNow,
  cssColor,
  findChannel,
  fullHue,
  stopsOf,
} from '../color-picker/channels';
import type { ColorSpaceName } from '../color-picker/channels';
import { colorEvents, colorProps } from '../color-picker/holder';
import type { ColorHolder } from '../color-picker/holder';
import { colorPickerLink } from '../color-picker/link';
import { createColorPiece } from '../color-picker/piece';
import { channelLabel, sliderText } from '../color-picker/texts';
import { labellingProps } from '../field/labelling';
import { passProps } from '../pass-props';
import { slider } from '../slider/slider';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const HUE = findChannel('hue', hsb)!;

export const colorSlider = defineBehavior({
  name: 'color-slider',
  parts: ['root', 'label', 'output', 'track', 'fill', 'thumb', 'input'],
  links: [colorPickerLink],
  props: {
    ...colorProps,
    channel: prop('hue'),
    space: prop<ColorSpaceName | ColorSpace | undefined>(undefined, {
      type: 'string',
    }),
    orientation: prop<'horizontal' | 'vertical'>('horizontal'),
    ...labellingProps('span'),
  },
  events: colorEvents,
  setup(ctx) {
    const { props } = ctx;
    const known = ctx.memo(
      () => [props.channel(), props.space()] as const,
      findChannel,
    );
    /** Hue where it isn't known, so a page still renders. */
    const channel = () => known() ?? HUE;
    const isAlpha = () => channel().index < 0;
    const problem = () => {
      if (!known()) return 'space';
      return isAlpha() && !piece.holder().hasAlpha() ? 'alpha' : null;
    };
    const piece: ReturnType<typeof createColorPiece> = createColorPiece(
      ctx,
      'color-slider',
      () => problem() !== null,
    );
    const { holder, isDisabled, isReadOnly } = piece;

    const valueOf = (from: ColorHolder) => {
      const { space, index } = channel();
      const view = from.view();
      return index < 0
        ? (view.color?.alpha ?? 1) * 100
        : view.channels(space)[index]!;
    };
    const channelValue = () => valueOf(holder());
    /** The color a hue slider or any other names and shows, without alpha. */
    const shownColor = () => {
      const { key } = channel();
      return key === 'hue'
        ? fullHue(channel(), channelValue(), holder().gamut())
        : { ...colorNow(holder().view()), alpha: 1 };
    };

    const track: Composed<typeof slider> = ctx.use(
      slider,
      passProps(props, ['orientation', 'labelElementType'], {
        get value() {
          return channelValue();
        },
        onValueChange(next: unknown, change: ChangeDetails) {
          const { key, space } = channel();
          const to = { [key]: next as number };
          if (change.reason === 'step') {
            const shown = { [key]: track.api.values()[0]! };
            holder().step(space, to, shown, change);
            return;
          }
          // A swipe and an action are done at once: nothing holds them.
          const at = started ? undefined : holder().begin();
          holder().move(space, to, change);
          if (at) holder().end(at, change);
        },
        get minValue() {
          return channel().min;
        },
        get maxValue() {
          const { space, index, max } = channel();
          return typeof max === 'number' ? max : holder().maxOf(space, index);
        },
        get step() {
          return channel().step;
        },
        get formatOptions() {
          return channel().formatOptions ?? {};
        },
        getValueText: (_value: number, { formatted }: { formatted: string }) =>
          valueText(formatted),
        get locale() {
          return holder().locale();
        },
        // The channel names the thumb, unless there is a label.
        get thumbLabels() {
          return hasLabel() ? undefined : [name()];
        },
        get labelledBy() {
          return props.labelledBy();
        },
        get describedBy() {
          return props.describedBy();
        },
        get isDisabled() {
          return isDisabled();
        },
        get isReadOnly() {
          return isReadOnly();
        },
      }),
      {
        parts: {
          endThumb: null,
          endInput: null,
          description: null,
          error: null,
          errorText: null,
        },
      },
    );
    const name = () => channelLabel(channel(), holder().channelLabels());
    const hasLabel = () =>
      props.labelledBy() !== undefined ||
      track.api.field.api.isRendered('label');
    const valueText = (formatted: string): string => {
      if (!holder().view().color) return holder().emptyLabel();
      if (isAlpha()) return formatted;
      const locale = () => track.api.formatter().resolvedOptions().locale;
      const isHue = channel().key === 'hue';
      return sliderText(
        formatted,
        holder().nameOf(shownColor(), locale, isHue),
      );
    };

    /** What the press, the drag or the held key began with. */
    let started: {
      readonly holder: ColorHolder;
      readonly at: ColorStart;
    } | null = null;
    track.api.follow({
      onStart(change) {
        started = { holder: holder(), at: holder().begin() };
        // A press on the thumb moves nothing, and still takes a color.
        if (change.reason === 'drag' && !holder().view().color) {
          holder().move(channel().space, {}, change);
        }
      },
      onEnd(change, isTakenBack) {
        const from = started;
        started = null;
        from?.holder.end(from.at, change, isTakenBack);
      },
    });
    ctx.watch(track.api.focusWithin.isFocusWithin, (isFocusWithin) => {
      // In a picker, focus may go on to another piece.
      if (!isFocusWithin && !piece.hasPicker()) holder().leave();
    });

    if (isDevelopmentMode) {
      const check = () => {
        const kind = problem();
        if (kind === null) return;
        warn(
          kind === 'alpha'
            ? 'color-slider: the channel "alpha" needs `hasAlpha`, on the ' +
                'ColorPicker when it is in one. The slider is disabled.'
            : `color-slider: there is no channel "${props.channel()}" in the ` +
                'color space. The slider is disabled.',
        );
      };
      ctx.effect(check);
      ctx.watch(problem, check);
    }

    return {
      ...piece,
      track,
      channel,
      shownColor,
      text: () =>
        holder().view().color
          ? track.api.formatter().format(track.api.values()[0]!)
          : holder().emptyLabel(),
      stops: ctx.memo(
        () => [channel(), holder().view(), holder().gamut()] as const,
        (each, _view, _gamut) => stopsOf(each, holder()),
      ),
    };
  },
  expose({ api }) {
    const { isDragging, focusedThumb, isDisabled, isReadOnly } =
      api.track.state();
    return {
      value: api.holder().value(),
      channelValue: api.track.api.values()[0]!,
      isDragging,
      focusedThumb,
      isDisabled,
      isReadOnly,
      hasPicker: api.hasPicker(),
    };
  },
  connect({ api }) {
    const { root, label, output, track, fill, thumb, input } =
      api.track.connect();
    const holder = api.holder();
    const { color } = holder.view();
    const state = { 'data-empty': flag(color === null) };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const shown = api.shownColor();
    const alpha = api.channel().index < 0 ? (color?.alpha ?? 1) : 1;
    return {
      root: withState(root),
      label: withState(label),
      output: {
        ...withState(output),
        properties: { textContent: api.text() },
      },
      track: {
        ...withState(track),
        style: { '--color-stops': api.stops() },
      } satisfies DomPartProps,
      fill: withState(fill),
      thumb: {
        ...withState(thumb),
        style: {
          ...thumb.style,
          '--thumb-color': cssColor({ ...shown, alpha }, holder.gamut()),
        },
      },
      input: {
        ...input,
        attrs: {
          ...input.attrs,
          ...state,
          // The picker submits, and no form resets or restores it.
          form: '',
          autocomplete: 'off',
        },
      },
    };
  },
  // The agent bridge's (agent bridge spec, Components): alone, it is the color.
  agent: {
    kind: 'color-slider',
    // In a picker, the picker is the one to set.
    isShown: (state) => !state.hasPicker,
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [value]) =>
          api.holder().setValue(value, { reason: 'action' }),
      },
    },
  },
});
