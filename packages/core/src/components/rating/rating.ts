/**
 * Rating, from the approved spec (`./spec.md`): stars a person rates with, in
 * whole or half steps, or one image of an average. Field labels it and binds
 * it to its form; the radios share RadioGroup's name, keys and refused
 * changes (`../radio-group/radios.ts`), but they are item parts here, not
 * instances, since a star is nothing without its rating. The value is a
 * number, and `null` is not rated: a radio group is left for that by the
 * `clear` button, Backspace and Delete.
 *
 * Item props are cached, so a watch of what they hold invalidates them.
 */

import {
  announce,
  changeOf,
  createFocusWithin,
  createItemHover,
  mergeHandlers,
  partElement,
} from '../../dom';
import type {
  DomItemHandlers,
  DomItemPartProps,
  DomPartProps,
} from '../../dom';
import { focusFromPress } from '../../dom/focusable';
import { createInlineStyles } from '../../dom/inline-styles';
import { followRestored } from '../../dom/restored';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { requiredMessage } from '../form/constraints';
import { formLink } from '../form/link';
import { createRadios } from '../radio-group/radios';
import { createValueFormat } from '../value-format';
import type { RatingStep } from './stars';
import {
  fillOf,
  nearestOf,
  ratedOf,
  ratingValues,
  starsOf,
  stepOf,
} from './stars';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** What `getValueText` gets beside the value. */
export interface RatingTextDetails {
  /** The value in the page's language, such as "4.2"; empty for `null`. */
  readonly formatted: string;
  /** How many stars there are. */
  readonly maxValue: number;
  /** Whether it is the text of a rating that only shows a value. */
  readonly isReadOnly: boolean;
}

/** Writes the text for a rating, a star or an average. */
export type RatingText = (
  value: number | null,
  details: RatingTextDetails,
) => string;

const englishText: RatingText = (
  value,
  { formatted, maxValue, isReadOnly },
) => {
  if (value === null) return 'No rating';
  if (isReadOnly) return `${formatted} out of ${maxValue} stars`;
  return value === 1 ? '1 star' : `${formatted} stars`;
};

/**
 * The styles that lay a radio over its star, or over its half, in the server's
 * HTML too. As the element's style writes them, so the binder finds them there.
 */
const layoutOf = (key: string, step: RatingStep): Record<string, string> => ({
  position: 'absolute',
  // Over a star drawn with `clip-path`, a transform or an opacity, which
  // would take the press.
  'z-index': '1',
  top: '0px',
  // Not left: the first half is the right one in a right-to-left page.
  'inset-inline-start':
    step === 0.5 && Number.isInteger(Number(key)) ? '50%' : '0px',
  // Whatever a page says of every input.
  'box-sizing': 'border-box',
  width: step === 0.5 ? '50%' : '100%',
  'min-width': '0px',
  'max-width': 'none',
  height: '100%',
  'min-height': '0px',
  'max-height': 'none',
  margin: '0px',
  opacity: '0',
});

/** Without it, a radio would cover the page, and take every press. */
const STAR_LAYOUT = { position: 'relative' };

export const rating = defineBehavior({
  name: 'rating',
  parts: ['root', 'label', 'clear', 'description', 'error', 'errorText'],
  itemParts: ['star', 'input'],
  links: [formLink],
  props: {
    value: bindable<number | null>(null, { type: 'number' }),
    maxValue: prop(5),
    step: prop<RatingStep>(1, { type: 'number' }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    getValueText: prop<RatingText | undefined>(undefined, {
      attribute: false,
    }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    clearLabel: prop('Clear'),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    ...formFieldProps,
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, { control: 'root' });
    const field = labelling.api;
    const { isReadOnly, isDisabled } = field;
    /** Whether a person can't change it: its radios are disabled too. */
    const isFixed = () => isDisabled() || isReadOnly();
    const focusWithin = createFocusWithin(ctx, { part: 'root', isDisabled });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    const stars = () => starsOf(props.maxValue());
    const step = () => stepOf(props.step());
    /**
     * The rating as shown: an average between two radios only when it is
     * read-only, else the value of the radio that is nearest.
     */
    const value = (): number | null => {
      const rated = ratedOf(props.value.get(), stars());
      return rated === null || isReadOnly() ? rated : nearestOf(rated, step());
    };

    const formatter = createValueFormat(ctx, {
      locale: props.locale,
      formatOptions: () => ({}),
    });
    const textOf = (of: number | null, isShownOnly: boolean): string =>
      (props.getValueText() ?? englishText)(of, {
        formatted: of === null ? '' : formatter().format(of),
        maxValue: stars(),
        isReadOnly: isShownOnly,
      });
    const valueText = () => textOf(value(), isReadOnly());

    const radios = createRadios(ctx, {
      submitAttrs: () => field.submitAttrs(),
      // Stars stand in a row.
      isHorizontal: () => true,
      onReset: (resetEvent) => {
        if (initial === undefined) return;
        props.value.reset({
          change: changeOf('reset', resetEvent),
          fallback: initial,
        });
      },
    });
    // Form reset goes back to the default; a controlled rating without one
    // asks for the value it mounted with.
    let initial: number | null | undefined;
    ctx.effect(() => {
      initial ??= props.value.get();
    });

    field.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (next) => (typeof next === 'number' ? next : null),
      kind: 'radio',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget: radios.focusTarget,
      submitControls: radios.groupRadios,
      isControlSubmitted: false,
      // 0 is no rating either, and the form counts it as a value.
      check: (next) => {
        const doc = partElement(ctx, 'root')?.ownerDocument;
        if (!doc || !props.isRequired()) return null;
        return next === null || ratedOf(next, stars()) !== null
          ? null
          : { key: 'valueMissing', message: requiredMessage(doc, 'radio') };
      },
    });

    // The preview: the star under the mouse, until a key takes over.
    const hover = createItemHover(ctx, { part: 'input', isDisabled: isFixed });
    const previewValue = (): number | null => {
      const key = hover.hoveredKey();
      return key === null ? null : Number(key);
    };

    /** The radio in focus, by its key. */
    const focusedKey = ctx.state<string | null>(null);

    // Says that the rating is gone, once it is: a consumer that controls the
    // value takes it before the timer, or not at all.
    let isClearing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(timer));
    ctx.watch(
      () => value() === null,
      (isEmpty) => {
        const doc = partElement(ctx, 'root')?.ownerDocument;
        if (!isEmpty || !isClearing || !doc) return;
        isClearing = false;
        // After the star that focus moves to.
        announce(textOf(null, false), {
          politeness: 'polite',
          document: doc,
        });
      },
    );
    const clearRating = (change: ChangeOptions): boolean => {
      if (isFixed()) return false;
      if (value() === null) return true;
      isClearing = true;
      clearTimeout(timer);
      timer = setTimeout(() => (isClearing = false));
      return props.value.set(null, change);
    };
    const clear = ctx.use(
      button,
      () => ({
        isDisabled: isDisabled(),
        onPress: (pressEvent: unknown) => {
          clearRating(changeOf('clear', pressEvent));
          ctx.afterFlush(() => radios.focusTarget()?.focus());
        },
      }),
      { parts: { root: 'clear', ...NO_ITEM_PARTS } },
    );

    const isRadio = (target: EventTarget | null): target is HTMLInputElement =>
      radios.groupRadios().includes(target as HTMLInputElement);
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (!isRadio(keyEvent.target)) return;
      hover.setHovered(null);
      if (keyEvent.key !== 'Backspace' && keyEvent.key !== 'Delete') return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      // Only where a person can see that a rating can be taken back.
      if (!partElement(ctx, 'clear')) return;
      keyEvent.preventDefault();
      clearRating(changeOf('clear', keyEvent));
    };

    /** A radio's `input`: the browser checked it. */
    const select = (input: HTMLInputElement, key: string, event?: Event) => {
      const next = Number(key);
      const isTaken =
        value() === next ||
        props.value.set(next, radios.changeOf(input, event));
      if (!isTaken || props.value.isControlled()) {
        radios.settleAfterChange(input);
      }
    };
    // Picked by the browser after the start, as somebody came back (#583).
    followRestored(ctx, () => radios.groupRadios()[0] ?? null, {
      held: () =>
        radios.groupRadios().find((radio) => radio.checked)?.value ?? null,
      value,
      isControlled: props.value.isControlled,
      take: (key) => {
        const input = radios
          .groupRadios()
          .find((radio) => radio.checked && radio.value === key);
        if (!input || isFixed()) {
          radios.writeAgain();
          return false;
        }
        select(input, input.value);
        return true;
      },
      write: radios.writeAgain,
      owns: isRadio,
    });
    const itemHandlers: DomItemHandlers = {
      ...hover.handlers,
      input: (inputEvent, key) => {
        const input = inputEvent.target as HTMLInputElement;
        if (input.checked) select(input, key, inputEvent);
      },
      // Safari gives a pressed radio no focus. Not in its `click`: a focus
      // that changes state there writes the old star back before the browser
      // reports the new one.
      mouseup: (upEvent) => {
        const input = upEvent.target as HTMLInputElement;
        if (upEvent.button !== 0) return;
        if (input.ownerDocument.activeElement !== input) focusFromPress(input);
      },
      focus: (_event, key) => focusedKey.set(key),
      blur: (_event, key) => {
        if (focusedKey.get() === key) focusedKey.set(null);
      },
    };

    // The layout yields to the consumer's inline styles.
    const styles = createInlineStyles(ctx, (target) =>
      ctx.invalidateItems([target.slice(target.indexOf(':') + 1)]),
    );
    ctx.itemEffect('star', (key, element) => {
      const target = `star:${key}`;
      styles.attach(target, element as HTMLElement);
      return () => styles.detach(target, element as HTMLElement);
    });
    ctx.itemEffect('input', (key, element) => {
      const input = element as HTMLInputElement;
      // Picked before the instance started, in a page the server rendered,
      // or restored by the browser: asked for once, as a press (#518).
      if (input.checked && !input.defaultChecked && !isFixed()) {
        select(input, key);
      }
      // A radio that joins its group while checked unchecks the others.
      ctx.afterFlush(radios.writeAgain);
      styles.attach(`input:${key}`, input);
      return () => styles.detach(`input:${key}`, input);
    });

    /** State attributes on every part, and Field's parts. */
    const shared = () => {
      const { control, ...parts } = labelling.connect();
      const state = {
        ...parts.root.attrs,
        'data-readonly': flag(isReadOnly()),
        'data-empty': flag(value() === null),
        'data-previewing': flag(previewValue() !== null),
        'data-focus-within': flag(focusWithin.isFocusWithin()),
        'data-focus-visible': flag(focusWithin.isFocusVisible()),
      };
      return { control, parts, state };
    };

    const isShownStar = (star: number) =>
      Number.isInteger(star) && star >= 1 && star <= stars();
    const starProps = (key: string): DomItemPartProps => {
      const star = Number(key);
      const { state } = shared();
      const fill = fillOf(star, previewValue() ?? value());
      const focused = focusedKey.get();
      const isFocused = focused !== null && Math.ceil(Number(focused)) === star;
      return {
        attrs: {
          ...state,
          'data-filled': flag(fill === 1),
          'data-focused': flag(isFocused),
          'data-focus-visible': flag(isFocused && focusWithin.isFocusVisible()),
        },
        style: {
          ...styles.values(`star:${key}`, STAR_LAYOUT),
          '--rating-fill': String(fill),
        },
        yieldedStyle: styles.yielded(`star:${key}`),
      };
    };
    const inputProps = (key: string): DomItemPartProps => {
      const own = Number(key);
      const { state } = shared();
      const current = value();
      const isSelected = !isReadOnly() && current === own;
      const isFocused = focusedKey.get() === key;
      return {
        attrs: {
          ...state,
          type: 'radio',
          value: key,
          ...radios.submitAttrs(),
          'aria-label': textOf(own, false),
          // The error explains an invalid rating wherever focus is.
          'aria-describedby':
            field.isErrorShown() && field.isRendered('error')
              ? ctx.ids.error
              : undefined,
          tabindex: current === null || isSelected ? '0' : '-1',
          // Not for a disabled fieldset, which disables it itself.
          disabled: flag(field.isNativelyDisabled() || isReadOnly()),
          hidden: flag(isReadOnly()),
          'data-selected': flag(isSelected),
          'data-focused': flag(isFocused),
          'data-focus-visible': flag(isFocused && focusWithin.isFocusVisible()),
        },
        style: styles.values(`input:${key}`, layoutOf(key, step())),
        yieldedStyle: styles.yielded(`input:${key}`),
        properties: { checked: isSelected },
        on: itemHandlers,
      };
    };
    /** An item part's props; a key that is no star's is left alone. */
    const itemProps = (part: string, key: string): DomItemPartProps => {
      const star = Number(key);
      if (!isShownStar(Math.ceil(star))) return { attrs: {} };
      if (part === 'star') return starProps(key);
      return ratingValues(Math.ceil(star), step()).includes(star)
        ? inputProps(key)
        : { attrs: { type: 'radio', disabled: '', hidden: '' } };
    };

    const attrsKey = (attrs: Readonly<Record<string, string | undefined>>) =>
      JSON.stringify(attrs);
    const itemState = ctx.memo(
      () =>
        [
          value(),
          previewValue(),
          focusedKey.get(),
          stars(),
          step(),
          formatter(),
          props.getValueText(),
          radios.resync(),
          field.isNativelyDisabled(),
          field.isErrorShown() && field.isRendered('error'),
          attrsKey({ ...shared().state, ...radios.submitAttrs() }),
        ] as const,
      (...state) => state,
    );
    ctx.watch(itemState, () => ctx.invalidateItems());

    return {
      field: labelling,
      isDisabled,
      isReadOnly,
      isFixed,
      focusWithin,
      value,
      stars,
      valueText,
      previewValue,
      shared,
      itemProps,
      clearButton: clear,
      clear: clearRating,
      hasClear: () => partElement(ctx, 'clear') !== null,
      /** An agent's value: one a person could pick. */
      setValue: (next: unknown): boolean => {
        if (isFixed()) return false;
        if (next === null) return clearRating(changeOf('clear'));
        const rated = ratedOf(next, stars());
        if (rated !== next || nearestOf(rated as number, step()) !== rated) {
          return false;
        }
        return value() === rated || props.value.set(rated, changeOf('action'));
      },
      handlers: mergeHandlers({ keydown: onKeyDown }, radios.handlers),
    };
  },
  expose({ props, api }) {
    return {
      value: api.value(),
      previewValue: api.previewValue(),
      valueText: api.valueText(),
      isDisabled: api.isDisabled(),
      isReadOnly: api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
      isFocusWithin: api.focusWithin.isFocusWithin(),
      isFocusVisible: api.focusWithin.isFocusVisible(),
    };
  },
  connect({ props, api, ids }) {
    const { control, parts, state } = api.shared();
    const isReadOnly = api.isReadOnly();
    const clear = api.clearButton.connect().root as DomPartProps;
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const labelledBy = control.attrs['aria-labelledby'];
    const root: DomPartProps = {
      attrs: {
        ...control.attrs,
        ...state,
        ...(isReadOnly
          ? {
              // One picture with a name: "Average 4.2 out of 5 stars".
              role: 'img',
              'aria-label': api.valueText(),
              'aria-labelledby':
                labelledBy === undefined
                  ? undefined
                  : `${labelledBy} ${control.attrs.id ?? ids.root}`,
              'aria-required': undefined,
              'aria-invalid': undefined,
            }
          : {
              role: 'radiogroup',
              'aria-disabled': api.isDisabled() ? 'true' : undefined,
            }),
      },
      on: api.handlers,
    };
    return {
      root,
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      clear: {
        ...clear,
        attrs: {
          ...clear.attrs,
          ...state,
          'aria-label': props.clearLabel(),
          // The keyboard has Backspace, as in DatePicker.
          tabindex: '-1',
          hidden: flag(api.value() === null || api.isFixed()),
        },
      } satisfies DomPartProps,
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    return api.itemProps(part, key);
  },
  // Read-only, an agent reads it and can't change it.
  agent: {
    kind: 'rating',
    state: {
      value: (state) => state.value,
      max: (_state, api) => api.stars(),
    },
    actions: {
      setValue: {
        run: (api, [value]) => api.setValue(value),
        isShown: (api) => !api.isReadOnly(),
      },
      clear: {
        run: (api) => api.clear(changeOf('clear')),
        isShown: (api) => !api.isReadOnly() && api.hasClear(),
      },
    },
  },
});
