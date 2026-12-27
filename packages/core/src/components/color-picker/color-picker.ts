/**
 * ColorPicker, from the approved spec (`./spec.md`): it holds a color for the
 * area, the sliders and the fields inside, which find it through
 * `colorPickerLink`, and submits it. Field gives it a label, a description, an
 * error and its form.
 *
 * It writes the color to CSS variables on its root and its popover, so a drag
 * renders nothing. With a trigger the pieces are in a popover, Popover's own;
 * without one the picker is inline. It takes a color from the
 * screen too (`./eye-dropper.ts`), and has a button that takes the color away.
 */

import {
  announce,
  changeOf,
  createDescription,
  createFocusWithin,
  partElement,
} from '../../dom';
import type { DomPartProps, PositionArea } from '../../dom';
import { focusableWalker } from '../../dom/focusable';
import { localeOf } from '../../dom/locale';
import { isIOS } from '../../dom/platform';
import { formatColor } from '../../collections/colors/text';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';
import { cssColor } from './channels';
import { createEyeDropper } from './eye-dropper';
import { followColorForm, formOf, submitForm } from './form';
import { colorEvents, colorProps, createColorHolder } from './holder';
import { colorPickerLink } from './link';
import { TEXTS, triggerText } from './texts';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

export const colorPicker = defineBehavior({
  name: 'color-picker',
  parts: [
    'root',
    'label',
    'trigger',
    'value',
    'popover',
    'arrow',
    'close',
    'eyeDropper',
    'clear',
    'hiddenInput',
    'description',
    'error',
    'errorText',
  ],
  links: [formLink],
  provides: [colorPickerLink],
  props: {
    ...colorProps,
    isOpen: bindable(false),
    buttonLabel: prop<string>(TEXTS.buttonLabel),
    requiredDescription: prop<string>(TEXTS.requiredDescription),
    shouldCloseOnSelect: prop(false),
    eyeDropperLabel: prop<string>(TEXTS.eyeDropperLabel),
    clearLabel: prop<string>(TEXTS.clearLabel),
    // Popover's.
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    shouldCloseOnInteractOutside: prop<
      ((target: Element) => boolean) | undefined
    >(undefined, { attribute: false }),
    shouldBlockOutsidePress: prop<boolean | ((target: Element) => boolean)>(
      true,
    ),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    ...formFieldProps,
    // The element reads the name from the hidden input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenInput', attribute: 'name' },
    }),
  },
  events: colorEvents,
  setup(ctx) {
    const { props } = ctx;
    // A button takes no `aria-required`, so its description says it.
    const required = createDescription(ctx, {
      part: 'trigger',
      text: () => (props.isRequired() ? props.requiredDescription() : ''),
    });
    const labelling = labelControl(ctx, {
      control: 'root',
      describedBy: () => [required.id()],
      // A group takes neither `aria-invalid` nor `aria-required`.
      hasValidityAttributes: false,
    });
    const field = labelling.api;
    const { isDisabled, isReadOnly } = field;
    /** Before the event, so a listener's `FormData` has the new color. */
    const writeHidden = (text: string | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = text ?? '';
    };
    const holder = createColorHolder(ctx, {
      isDisabled,
      isReadOnly,
      onAsk: writeHidden,
    });

    /** The label's id, and those of your own. */
    const labelId = () =>
      references(
        field.isRendered('label') ? ctx.ids.label : undefined,
        props.labelledBy(),
      );
    const errorId = () =>
      field.isErrorShown() && field.isRendered('error')
        ? ctx.ids.error
        : undefined;
    // Read-only it opens too, to show the color.
    const layer = ctx.use(
      popover,
      passProps(
        props,
        [
          'positionArea',
          'positionTryFallbacks',
          'shouldCloseOnInteractOutside',
          'shouldBlockOutsidePress',
        ],
        {
          get isOpen() {
            return props.isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) => {
            props.isOpen.set(next, details);
          },
          get isDisabled() {
            return isDisabled();
          },
          get labelledBy() {
            return labelId();
          },
        },
      ),
      {
        parts: {
          root: 'popover',
          anchor: null,
          title: null,
          description: null,
          triggerLabel: null,
          triggerDescription: null,
          triggerFrame: null,
          triggerExtras: null,
        },
      },
    );
    ctx.watch(isDisabled, (isOff) => {
      if (isOff && props.isOpen.get()) props.isOpen.set(false);
    });

    // The popover counts as inside, wherever it is rendered.
    const focusWithin = createFocusWithin(ctx, { part: ['root', 'popover'] });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      if (isFocusWithin) return;
      // A number typed in a channel field counts from the color asked for last,
      // so it goes before the picker forgets that one. A window that lost focus
      // takes nothing: the typing goes on.
      if (!focusWithin.holdsFocus()) settle();
      holder.leave();
    });
    /** The trigger, inline the first control inside. */
    const focusTarget = (without?: Element | null) => {
      const trigger = partElement(ctx, 'trigger');
      if (trigger) return trigger;
      const root = partElement(ctx, 'root');
      return (
        root &&
        (focusableWalker(root, {
          isTabbable: true,
          accept: (element) => element !== without,
        }).nextNode() as HTMLElement | null)
      );
    };

    field.bindValue<string | null>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget,
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
      settle: () => settle(),
    });

    /** What takes the text that somebody is still typing in a field inside. */
    const typings = new Set<{ take(): void; drop(): void }>();
    const settle = () =>
      ctx.batch(() => {
        for (const { take } of typings) take();
      });
    const drop = () => {
      for (const typing of typings) typing.drop();
    };

    followColorForm(ctx, {
      value: props.value,
      writeHidden,
      noteAsked: holder.noteAsked,
      settle,
      drop,
    });

    /** A disabled or read-only picker keeps its color. */
    const isLocked = () => isDisabled() || isReadOnly();
    const isEmpty = () => holder.view().color === null;

    // Says that the color is gone, once it is: an owner may take the change
    // later. The request lasts until the color changes, as Rating's.
    let isClearing = false;
    ctx.watch(isEmpty, (isNowEmpty) => {
      const isAsked = isClearing;
      isClearing = false;
      const document = partElement(ctx, 'root')?.ownerDocument;
      if (!isNowEmpty || !isAsked || !document) return;
      announce(props.emptyLabel(), { politeness: 'polite', document });
    });
    const clearColor = (change: ChangeOptions): boolean => {
      if (isLocked()) return false;
      isClearing = !isEmpty();
      const isSet = holder.setValue(null, change);
      // Cancelled: nothing is asked for any more. An owner may still take it.
      if (!isEmpty() && !props.value.isControlled()) isClearing = false;
      return isSet;
    };
    const clear = ctx.use(
      button,
      () => ({
        isDisabled: isLocked(),
        onPress(pressEvent: unknown) {
          const popup = partElement(ctx, 'popover');
          // The button goes away, so focus moves on: what it was pressed in.
          const own = partElement(ctx, 'clear');
          const isInside = popup?.contains(own) ?? false;
          clearColor(changeOf('clear', pressEvent));
          ctx.afterFlush(() => (isInside ? popup : focusTarget(own))?.focus());
        },
      }),
      { parts: { root: 'clear', ...NO_ITEM_PARTS } },
    );

    const dropper = createEyeDropper(ctx, {
      isDisabled: isLocked,
      onPick: (text, change) => void holder.setValue(text, change),
    });
    const eyeDropper = ctx.use(
      button,
      () => ({
        isDisabled: isLocked(),
        onPress: (pressEvent: unknown) =>
          void dropper.pick(changeOf('option', pressEvent)),
      }),
      { parts: { root: 'eyeDropper', ...NO_ITEM_PARTS } },
    );

    // The pieces hear of the error too.
    const snapshot = ctx.memo(
      () =>
        [
          holder.snapshot(),
          field.isInvalid(),
          props.isRequired(),
          errorId(),
        ] as const,
      (...all) => all,
    );
    return {
      // The link's: what the pieces inside read and call.
      ...holder,
      snapshot,
      isInvalid: field.isInvalid,
      isRequired: () => props.isRequired(),
      errorId,
      hasOwner: field.hasOwner,
      onSettle(take: () => void, drop: () => void) {
        const typing = { take, drop };
        typings.add(typing);
        return () => void typings.delete(typing);
      },
      picked(change: ChangeOptions) {
        if (props.shouldCloseOnSelect() && props.isOpen.get()) {
          props.isOpen.set(false, { ...change, reason: 'option' });
        }
      },
      submitFrom(input: Element) {
        if (partElement(ctx, 'popover')?.contains(input)) return;
        const form = formOf(ctx);
        if (form) submitForm(form);
      },
      field: labelling,
      layer,
      hasTrigger: () => partElement(ctx, 'trigger') !== null,
      /** What the trigger does, and the color there is. */
      triggerLabel() {
        const { color } = holder.view();
        const root = partElement(ctx, 'root');
        const locale = () =>
          props.locale() ?? (root && localeOf(root)) ?? 'en-US';
        const alpha = props.hasAlpha() ? (color?.alpha ?? 1) : 1;
        return triggerText(
          props.buttonLabel(),
          color ? holder.nameOf({ ...color, alpha }, locale) : '',
        );
      },
      /** Names the trigger by the label too, on iOS: it reads no groups. */
      triggerLabelledBy() {
        const view = partElement(ctx, 'trigger')?.ownerDocument.defaultView;
        const label = view && isIOS(view) ? labelId() : undefined;
        return label && references(ctx.ids.trigger, label);
      },
      /** The color in `format`, or that there is none. */
      text() {
        const { color } = holder.view();
        const alpha = props.hasAlpha() ? (color?.alpha ?? 1) : 1;
        return color
          ? formatColor({ ...color, alpha }, props.format())
          : props.emptyLabel();
      },
      open: () => layer.api.open(),
      close: () => layer.api.close(),
      focusWithin,
      labelHandlers: {
        click: () => {
          if (!isDisabled()) focusTarget()?.focus();
        },
      },
      isLocked,
      clearButton: clear,
      clearColor,
      eyeDropperButton: eyeDropper,
      hasEyeDropper: dropper.isSupported,
      clear: () => clearColor({ reason: 'action' }),
      pickFromScreen: () => dropper.pick({ reason: 'option' }),
    };
  },
  actions: ['open', 'close', 'clear', 'pickFromScreen'],
  expose({ props, api }) {
    const field = api.field.api;
    return {
      value: api.value(),
      isOpen: props.isOpen.get(),
      isExiting: api.layer.api.isExiting(),
      isEmpty: api.view().color === null,
      hasEyeDropper: api.hasEyeDropper(),
      isDisabled: field.isDisabled(),
      isReadOnly: field.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: field.isInvalid(),
      isErrorShown: field.isErrorShown(),
    };
  },
  connect({ api, props, ids }) {
    const field = api.field.api;
    const { root, control, ...parts } = api.field.connect();
    const describedBy = control.attrs['aria-describedby'];
    const { color } = api.view();
    const layer = api.layer.connect();
    const open = {
      'data-open': flag(props.isOpen.get()),
      'data-exiting': flag(api.layer.api.isExiting()),
    };
    const isEmpty = { 'data-empty': flag(color === null) };
    const state = {
      ...root.attrs,
      ...open,
      ...isEmpty,
      'data-readonly': flag(field.isReadOnly()),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    /** A button of the picker's own, with its name. */
    const action = (part: PartProps, name: string, isHidden: boolean) =>
      nativelyDisabled(
        {
          ...part,
          attrs: {
            ...part.attrs,
            ...open,
            ...isEmpty,
            'aria-label': name,
            hidden: flag(isHidden),
          },
        },
        field.isNativelyDisabled() || field.isReadOnly(),
      );
    const css = (alpha: number) =>
      color ? cssColor({ ...color, alpha }, api.gamut()) : undefined;
    const style = {
      '--color-value': css(api.hasAlpha() ? (color?.alpha ?? 1) : 1),
      '--color-opaque': css(1),
    };
    return {
      root: {
        attrs: {
          ...control.attrs,
          // The trigger has it: VoiceOver says it with both, NVDA never with a
          // group.
          'aria-describedby': api.hasTrigger() ? undefined : describedBy,
          role: 'group',
          ...state,
        },
        style,
      } satisfies DomPartProps,
      trigger: nativelyDisabled(
        {
          ...layer.trigger,
          attrs: {
            ...layer.trigger.attrs,
            'aria-haspopup': 'dialog',
            'aria-label': api.triggerLabel(),
            'aria-labelledby': api.triggerLabelledBy(),
            'aria-describedby': describedBy,
            'data-readonly': flag(field.isReadOnly()),
            ...open,
            ...isEmpty,
          },
        },
        field.isNativelyDisabled(),
      ),
      value: { attrs: state, properties: { textContent: api.text() } },
      popover: {
        ...layer.root,
        attrs: { ...layer.root.attrs, id: ids.popover, ...open, ...isEmpty },
        style: { ...layer.root.style, ...style },
      },
      arrow: layer.arrow,
      close: layer.close,
      eyeDropper: action(
        api.eyeDropperButton.connect().root,
        props.eyeDropperLabel(),
        !api.hasEyeDropper(),
      ),
      clear: action(
        api.clearButton.connect().root,
        props.clearLabel(),
        color === null || api.isLocked(),
      ),
      label: {
        attrs: { ...parts.label.attrs, ...state, for: undefined },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(field.isNativelyDisabled()),
          ...field.submitAttrs(),
        },
        properties: { value: api.value() ?? '' },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's (agent bridge spec, Components).
  agent: {
    kind: 'color-picker',
    state: { value: (state) => state.value, open: (state) => state.isOpen },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [value]) => api.setValue(value, { reason: 'action' }),
      },
      clear: { run: (api) => api.clearColor({ reason: 'clear' }) },
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
