/**
 * ColorArea, from the approved spec (`../color-picker/spec.md`): a color's
 * saturation and brightness at once, on `createArea`. The color
 * (`../color-picker/holder.ts`) is the picker's, or its own. The area hears of
 * every request, since a press can change the color and leave both numbers.
 */

import type { ColorStart } from '../../collections/colors/kept';
import { hsb } from '../../collections/colors/spaces';
import { createArea, createFocusWithin, partElement } from '../../dom';
import type { AreaAxisName, AreaValue, DomPartProps } from '../../dom';
import { createFieldsetDisabled } from '../../dom/fieldset';
import { defineBehavior, prop } from '../../runtime';
import {
  colorNow,
  cssColor,
  findChannel,
  fullHue,
} from '../color-picker/channels';
import { colorEvents, colorProps } from '../color-picker/holder';
import type { ColorHolder } from '../color-picker/holder';
import { colorPickerLink } from '../color-picker/link';
import { createColorPiece } from '../color-picker/piece';
import { areaText, axisText, channelLabel, TEXTS } from '../color-picker/texts';
import { createValueFormat } from '../value-format';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const HUE = findChannel('hue', hsb)!;
const AXES = {
  x: findChannel('saturation', hsb)!,
  y: findChannel('brightness', hsb)!,
};
const RANGE = { min: 0, max: 100, step: 1 };

export const colorArea = defineBehavior({
  name: 'color-area',
  parts: ['root', 'thumb', 'xInput', 'yInput'],
  links: [colorPickerLink],
  props: {
    ...colorProps,
    areaLabel: prop<string>(TEXTS.areaLabel),
    areaRoleDescription: prop<string>(TEXTS.areaRoleDescription),
  },
  events: colorEvents,
  setup(ctx) {
    const { props } = ctx;
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const piece = createColorPiece(ctx, 'color-area', isInDisabledFieldset);
    const { holder, isDisabled, isReadOnly } = piece;

    /** On whole steps, as a native range holds it. */
    const value = (): AreaValue => {
      const [, x = 0, y = 0] = holder().view().channels(hsb);
      return { x: Math.round(x), y: Math.round(y) };
    };
    const formatter = createValueFormat(ctx, {
      locale: () => holder().locale(),
      formatOptions: () => AXES.x.formatOptions!,
    });
    const textOf = (at: AreaValue, axis: AreaAxisName) =>
      axisText(
        channelLabel(AXES[axis], holder().channelLabels()),
        formatter().format(at[axis]),
      );

    /** What the press, the drag or the held key began with. */
    let started: {
      readonly holder: ColorHolder;
      readonly at: ColorStart;
    } | null = null;
    const area = createArea(ctx, {
      area: 'root',
      xInput: 'xInput',
      yInput: 'yInput',
      value,
      onChange({ x, y }, change) {
        const shown = value();
        const to: Record<string, number> = { saturation: x, brightness: y };
        if (change.reason === 'step' || change.reason === 'input') {
          // Both move one axis: the other stays where it was asked to go. Where
          // neither moves, a swipe's input tells which. Home and End are x's.
          // Only inputs moved before the start can move both at once.
          const isY =
            y !== shown.y ||
            (x === shown.x &&
              change.reason === 'input' &&
              (change.event as Event | undefined)?.target ===
                partElement(ctx, 'yInput'));
          if (!isY) delete to.brightness;
          else if (x === shown.x) delete to.saturation;
        }
        if (change.reason === 'step') {
          holder().step(
            hsb,
            to,
            { saturation: shown.x, brightness: shown.y },
            change,
          );
          return;
        }
        // A swipe is done at once: nothing holds it.
        const at = started ? undefined : holder().begin();
        holder().move(hsb, to, change);
        if (at) holder().end(at, change);
      },
      onStart() {
        started = { holder: holder(), at: holder().begin() };
      },
      onEnd(change, isTakenBack) {
        const from = started;
        started = null;
        from?.holder.end(from.at, change, isTakenBack);
      },
      x: () => RANGE,
      y: () => RANGE,
      valueText: textOf,
      roleDescription: props.areaRoleDescription,
      isDisabled,
      isReadOnly,
    });

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      // In a picker, focus may go on to another piece.
      if (!isFocusWithin && !piece.hasPicker()) holder().leave();
    });

    return {
      ...piece,
      area,
      focusWithin,
      /** The color without its alpha: what the thumb shows and a text names. */
      color: () => ({ ...colorNow(holder().view()), alpha: 1 }),
      locale: () => formatter().resolvedOptions().locale,
    };
  },
  expose({ api }) {
    return {
      value: api.holder().value(),
      isDragging: api.area.isDragging(),
      isDisabled: api.isDisabled(),
      isReadOnly: api.isReadOnly(),
      hasPicker: api.hasPicker(),
    };
  },
  connect({ api, props }) {
    const holder = api.holder();
    const view = holder.view();
    const state = {
      'data-empty': flag(view.color === null),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
    };
    const root = api.area.areaProps();
    const thumb = api.area.thumbProps();
    const label = props.areaLabel();
    const name = view.color ? holder.nameOf(api.color(), api.locale) : '';
    const inputProps = (axis: AreaAxisName): DomPartProps => {
      const input = api.area.inputProps(axis);
      return {
        ...input,
        attrs: {
          ...input.attrs,
          'aria-label': label,
          'aria-valuetext': view.color
            ? areaText(input.attrs['aria-valuetext']!, name)
            : holder.emptyLabel(),
          // The picker submits, and no form resets or restores it.
          form: '',
          ...state,
        },
      };
    };
    const hue = fullHue(HUE, view.channels(hsb)[0]!, 'srgb');
    return {
      root: {
        ...root,
        // Without a name: with one, both readers say it twice.
        attrs: { ...root.attrs, ...state },
        style: { ...root.style, '--color-hue': cssColor(hue, 'srgb') },
      } satisfies DomPartProps,
      thumb: {
        ...thumb,
        attrs: { ...thumb.attrs, ...state },
        style: {
          ...thumb.style,
          '--thumb-color': cssColor(api.color(), holder.gamut()),
        },
      } satisfies DomPartProps,
      xInput: inputProps('x'),
      yInput: inputProps('y'),
    };
  },
  // The agent bridge's (agent bridge spec, Components): alone, it is the color.
  agent: {
    kind: 'color-area',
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
