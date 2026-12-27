/**
 * ColorSwatchGroup, from the approved spec (`../color-picker/spec.md`): fixed
 * colors to choose from, each a native radio over its swatch. Field labels the
 * group, and the radios share RadioGroup's name, keys and refused changes
 * (`../radio-group/radios.ts`). They are item parts, as Rating's. The color
 * (`../color-picker/holder.ts`) is the picker's, or its own.
 *
 * - **A swatch's key is its color,** as the consumer writes it. Colors are
 *   compared as colors, so `rgb(122 77 191)` selects `#7a4dbf`.
 * - **A press, Space or Enter picks a swatch,** also the chosen one, which a
 *   picker may close on. An arrow key only selects.
 */

import { createListCollection } from '../../collections';
import type { ListCollection } from '../../collections';
import { formatColor, isSame, parseColor } from '../../collections/colors/text';
import type { Color } from '../../collections/colors/types';
import {
  changeOf,
  createBaseStyle,
  createFocusWithin,
  createItemHover,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  partElement,
  warn,
} from '../../dom';
import type {
  DomItemHandlers,
  DomItemPartProps,
  DomPartProps,
} from '../../dom';
import { isPickedEarly } from '../../dom/edited';
import { focusFromPress } from '../../dom/focusable';
import { localeOf } from '../../dom/locale';
import { followRestored } from '../../dom/restored';
import type { PartProps } from '../../runtime';
import { defineBehavior, prop } from '../../runtime';
import { cssColor } from '../color-picker/channels';
import { colorEvents, colorProps } from '../color-picker/holder';
import { colorPickerLink } from '../color-picker/link';
import { createColorPiece } from '../color-picker/piece';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { createRadios } from '../radio-group/radios';

/** The item shape the accessors read by default. */
interface DefaultItem {
  readonly key?: string;
  readonly textValue?: string;
  readonly isDisabled?: boolean;
}

const defaultGetKey = (item: never): string =>
  String((item as DefaultItem).key);
const defaultGetTextValue = (item: never): string =>
  (item as DefaultItem).textValue ?? '';
const defaultIsItemDisabled = (item: never): boolean =>
  (item as DefaultItem).isDisabled === true;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Lays a radio over its swatch, as Rating's over its star, under the consumer's own styles. */
const RADIO_BASE = createBaseStyle({
  position: 'absolute',
  'z-index': '1',
  top: '0px',
  'inset-inline-start': '0px',
  'box-sizing': 'border-box',
  width: '100%',
  'min-width': '0px',
  'max-width': 'none',
  height: '100%',
  'min-height': '0px',
  'max-height': 'none',
  margin: '0px',
  opacity: '0',
  // Chromium hits a native radio only in its ellipse, not in the corners.
  appearance: 'none',
  'border-radius': '0px',
});
/** What the radio is laid against, with its `z-index` kept inside. */
const SWATCH_BASE = createBaseStyle({
  position: 'relative',
  isolation: 'isolate',
});

export const colorSwatchGroup = defineBehavior({
  name: 'color-swatch-group',
  parts: ['root', 'label', 'description', 'error', 'errorText'],
  itemParts: ['swatch', 'input'],
  links: [colorPickerLink, formLink],
  props: {
    ...colorProps,
    // The element reads them from its swatches while the consumer sets none.
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: { items: { item: 'swatch' } },
    }),
    getKey: prop<(item: never) => string>(defaultGetKey, { attribute: false }),
    getTextValue: prop<(item: never) => string>(defaultGetTextValue, {
      attribute: false,
    }),
    isItemDisabled: prop<(item: never) => boolean>(defaultIsItemDisabled, {
      attribute: false,
    }),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    ...formFieldProps,
  },
  events: colorEvents,
  setup(ctx) {
    const { props } = ctx;
    const piece = createColorPiece(ctx, 'color-swatch-group', undefined, {
      isDisabled: () => field.isDisabled(),
      isReadOnly: () => field.isReadOnly(),
    });
    const { holder, picker, hasPicker } = piece;
    const labelling = labelControl(ctx, {
      control: 'root',
      isDisabled: piece.isDisabled,
      isReadOnly: piece.isReadOnly,
    });
    const field = labelling.api;

    const collection = ctx.memo(
      () => [props.items(), props.disabledKeys()] as const,
      (items, disabledKeys): ListCollection<unknown> =>
        createListCollection<unknown>(
          items,
          {
            getKey: props.getKey() as (item: unknown) => string,
            getTextValue: props.getTextValue() as (item: unknown) => string,
            isDisabled: props.isItemDisabled() as (item: unknown) => boolean,
            // Swatches are flat: no groups.
            getChildren: () => undefined,
          },
          disabledKeys,
        ),
    );
    /** Each swatch's color, by its key: the first of each color. */
    const colors = ctx.memo(
      () => [collection(), holder().format(), holder().hasAlpha()] as const,
      (list, format, hasAlpha) => {
        const known = new Map<string, Color>();
        const problems: string[] = [];
        for (const { key } of list.options) {
          const color = parseColor(key, format);
          if (!color) {
            problems.push(`"${key}" is no color`);
            continue;
          }
          const twin = [...known].find(([, other]) =>
            isSame(color, other, hasAlpha),
          );
          if (twin) problems.push(`"${key}" is the color "${twin[0]}" again`);
          known.set(key, hasAlpha ? color : { ...color, alpha: 1 });
        }
        return { known, problems };
      },
    );
    const colorOf = (key: string) => colors().known.get(key);
    const selectedKey = ctx.memo(
      () => [colors(), holder().view(), holder().hasAlpha()] as const,
      ({ known }, { color }, hasAlpha): string | null => {
        if (!color) return null;
        for (const [key, each] of known) {
          if (isSame(color, each, hasAlpha)) return key;
        }
        return null;
      },
    );
    if (isDevelopmentMode) {
      const check = () => {
        const { problems } = colors();
        if (problems.length === 0) return;
        warn(
          `color-swatch-group: ${problems.join(', and ')}. A swatch's key is ` +
            'its color, and each color is there once.',
        );
      };
      ctx.effect(check);
      ctx.watch(() => colors().problems.join(), check);
    }

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    /** The radio in focus, by its key. */
    const focusedKey = ctx.state<string | null>(null);
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      if (isFocusWithin) return;
      // React runs no blur handler for a radio that it removes.
      focusedKey.set(null);
      // In a picker, focus may go on to another piece.
      if (!hasPicker()) holder().leave();
    });
    const hover = createItemHover(ctx, {
      part: 'input',
      isDisabled: (key) => isKeyDisabled(key),
    });
    const isKeyDisabled = (key: string) =>
      field.isDisabled() ||
      !colorOf(key) ||
      (collection().get(key)?.isDisabled ?? true);

    let initial: { readonly value: string | null } | undefined;
    ctx.effect(() => {
      initial ??= { value: props.value.get() };
    });
    const radios = createRadios(ctx, {
      // In a picker the radios keep a name of their own, which makes them one
      // group, and belong to no form.
      submitAttrs: () => (hasPicker() ? { form: '' } : field.submitAttrs()),
      isHorizontal: () => true,
      onReset: (event) => {
        props.value.reset({
          change: changeOf('reset', event),
          fallback: initial?.value ?? null,
        });
      },
    });
    field.bindValue<string | null>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'radio',
      defaultTrigger: 'change',
      // The picker has the value, and its name.
      isBindable: () => !hasPicker(),
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget: radios.focusTarget,
      submitControls: radios.groupRadios,
      isControlSubmitted: false,
    });

    const select = (input: HTMLInputElement, key: string, event?: Event) => {
      const change = radios.changeOf(input, event);
      const color = colorOf(key);
      if (color) holder().setColor(color, change);
      // Refused, or an owner that hasn't answered: the browser has checked it.
      if (selectedKey() !== key) radios.settleAfterChange(input);
      if (change.reason === 'press') picker()?.picked(change);
    };
    const askInTurn = followRestored(
      ctx,
      () => radios.groupRadios()[0] ?? null,
      {
        hasOwner: () => picker()?.hasOwner() ?? field.hasOwner(),
        // The browser puts nothing back in it: `autocomplete` is off.
        held: () => null,
        value: () => null,
        take: () => undefined,
        write: () => undefined,
      },
    );
    /** The chosen swatch pressed again, for which no `input` comes. */
    let isChosen = false;
    const itemHandlers: DomItemHandlers = {
      ...hover.handlers,
      click: (event, key) => {
        // A click checks a radio, and prevented it goes back.
        if (field.isReadOnly()) return event.preventDefault();
        const input = event.target as HTMLInputElement;
        isChosen = selectedKey() === key && !isKeyDisabled(key);
        if (!isChosen) return;
        // Asked for all the same: an owner may still owe another one.
        select(input, key, event);
      },
      input: (event, key) => {
        const input = event.target as HTMLInputElement;
        if (!input.checked || isChosen) return;
        select(input, key, event);
        // Safari gives a pressed radio no focus. Not before the change: what
        // focus writes would check the old one again.
        if (input.isConnected && input.ownerDocument.activeElement !== input) {
          focusFromPress(input);
        }
      },
      focus: (_event, key) => focusedKey.set(key),
      blur: (_event, key) => {
        if (focusedKey.get() === key) focusedKey.set(null);
      },
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isComposing(event)) return;
      const input = event.target as HTMLInputElement;
      // Chromium submits the form on Enter, and sends nothing for Space on a
      // radio that is checked already.
      const isPick =
        event.key === 'Enter' || (event.key === ' ' && input.checked);
      if (!isPick || !radios.groupRadios().includes(input)) return;
      event.preventDefault();
      if (!event.repeat) input.click();
    };

    // Picked before the instance started, in a page the server rendered: asked
    // for once, as a press (#518), in its turn (#595). The chosen one is checked
    // by us: an element writes its parts first.
    const seen = new WeakSet<Element>();
    ctx.itemEffect('input', (key, element) => {
      const input = element as HTMLInputElement;
      const isPicked = !seen.has(input) && isPickedEarly(input);
      seen.add(input);
      if (
        isPicked &&
        selectedKey() !== key &&
        !isKeyDisabled(key) &&
        !field.isReadOnly()
      ) {
        askInTurn(input, () => select(input, key));
      }
      // A radio that joins its group while checked unchecks the others.
      ctx.afterFlush(radios.writeAgain);
      return () => {
        if (focusedKey.get() === key) focusedKey.set(null);
      };
    });

    /**
     * Whether Tab stops at a radio: the chosen one, else any, and from the one
     * in focus it leaves. WebKit's Tab skips a radio without a `tabindex`.
     */
    const isTabStop = (key: string): boolean => {
      const selected = selectedKey();
      if (selected !== null && !isKeyDisabled(selected))
        return selected === key;
      // One that is disabled while it has focus is no stop.
      const focused = focusedKey.get();
      return focused === null || isKeyDisabled(focused) || focused === key;
    };

    const nameOf = (key: string, color: Color): string => {
      const text = collection().get(key)?.textValue;
      if (text) return text;
      const root = partElement(ctx, 'root');
      return holder().nameOf(
        color,
        () => holder().locale() ?? (root && localeOf(root)) ?? 'en-US',
      );
    };
    /** The radio that a popover focuses as it opens (`data-autofocus`). */
    const autofocusKey = (): string | null => {
      if (!partElement(ctx, 'root')?.hasAttribute('data-autofocus')) {
        return null;
      }
      const selected = selectedKey();
      if (selected !== null && !isKeyDisabled(selected)) return selected;
      const first = collection().options.find(({ key }) => !isKeyDisabled(key));
      return first?.key ?? null;
    };

    /** State attributes on every part, and Field's parts. */
    const shared = () => {
      const { control, ...parts } = labelling.connect();
      const state = {
        ...parts.root.attrs,
        'data-readonly': flag(field.isReadOnly()),
        'data-empty': flag(holder().view().color === null),
        'data-focus-within': flag(focusWithin.isFocusWithin()),
        'data-focus-visible': flag(focusWithin.isFocusVisible()),
      };
      return { control, parts, state };
    };
    const itemProps = (part: string, key: string): DomItemPartProps => {
      const color = colorOf(key);
      if (!color) {
        // No swatch of the list, or no color.
        return part === 'input'
          ? { attrs: { type: 'radio', disabled: '' } }
          : { attrs: {} };
      }
      const { state } = shared();
      const isDisabled = isKeyDisabled(key);
      const isSelected = selectedKey() === key;
      const isFocused = focusedKey.get() === key;
      const attrs = {
        ...state,
        'data-disabled': flag(isDisabled),
        'data-selected': flag(isSelected),
        'data-hovered': flag(hover.hoveredKey() === key),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && focusWithin.isFocusVisible()),
      };
      if (part === 'swatch') {
        return {
          attrs,
          style: {
            '--swatch-color': cssColor(color, holder().gamut()),
          },
          baseStyle: SWATCH_BASE,
        };
      }
      return {
        attrs: {
          ...attrs,
          type: 'radio',
          value: formatColor(color, holder().format()),
          ...radios.submitAttrs(),
          // Else the browser puts back what was checked after Back.
          autocomplete: 'off',
          'aria-label': nameOf(key, color),
          tabindex: isTabStop(key) ? '0' : '-1',
          'data-autofocus': flag(autofocusKey() === key),
          // Not for a disabled fieldset, which disables it itself.
          disabled: flag(
            field.isNativelyDisabled() || (isDisabled && !field.isDisabled()),
          ),
        },
        baseStyle: RADIO_BASE,
        properties: { checked: isSelected },
        on: itemHandlers,
      };
    };

    // Item props are cached: the state they read is watched.
    const itemState = ctx.memo(
      () =>
        [
          colors(),
          selectedKey(),
          focusedKey.get(),
          autofocusKey(),
          holder().snapshot(),
          radios.resync(),
          field.isDisabled(),
          field.isNativelyDisabled(),
          JSON.stringify({ ...shared().state, ...radios.submitAttrs() }),
        ] as const,
      (...state) => state,
    );
    ctx.watchItems(itemState);

    return {
      ...piece,
      field: labelling,
      focusWithin,
      selectedKey,
      shared,
      itemProps,
      labelHandlers: {
        click: () => {
          if (!field.isDisabled()) radios.focusTarget()?.focus();
        },
      },
      handlers: mergeHandlers({ keydown: onKeyDown }, radios.handlers),
    };
  },
  expose({ props, api }) {
    const field = api.field.api;
    return {
      value: api.holder().value(),
      selectedKey: api.selectedKey(),
      hasPicker: api.hasPicker(),
      isDisabled: field.isDisabled(),
      isReadOnly: field.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: field.isInvalid(),
      isErrorShown: field.isErrorShown(),
    };
  },
  connect({ api }) {
    const field = api.field.api;
    const { control, parts, state } = api.shared();
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    return {
      root: {
        attrs: {
          ...control.attrs,
          ...state,
          role: 'radiogroup',
          'aria-disabled': field.isDisabled() ? 'true' : undefined,
          'aria-readonly': field.isReadOnly() ? 'true' : undefined,
        },
        on: api.handlers,
      } satisfies DomPartProps,
      // A group can't be labelled natively: no `for`, whatever its tag.
      label: {
        attrs: { ...parts.label.attrs, ...state, for: undefined },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    return api.itemProps(part, key);
  },
  // The agent bridge's (agent bridge spec, Components): alone, it is the color.
  agent: {
    kind: 'color-swatch-group',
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
