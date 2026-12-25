/**
 * RadioGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="radiogroup"` root, the value its radios read and change through
 * `ctx.owner()` (decision 11). Their shared `name`, the arrow keys and the form's
 * reset are in `./radios.ts`, which Rating uses too. The radios stay Radio instances (`../radio/radio.ts`).
 */

import { changeOf, createFocusWithin } from '../../dom';
import type { DomPartProps } from '../../dom';
import type { AskInTurn } from '../../dom/restored';
import type { PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { memberItems } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { createRadios, createRadioValue } from './radios';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

type Orientation = 'horizontal' | 'vertical';

export const radioGroup = defineBehavior({
  name: 'radio-group',
  parts: ['root', 'label', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    value: bindable<string | null>(null, { attribute: false }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    orientation: prop<Orientation | undefined>(undefined, { type: 'string' }),
    // A group can't be labelled natively.
    ...labellingProps('span'),
    // `name` is written to every radio, so they form one native group.
    ...formFieldProps,
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, { control: 'root' });
    const focusWithin = createFocusWithin(ctx, {
      part: 'root',
      isDisabled: labelling.api.isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    const radios = createRadios(ctx, {
      submitAttrs: () => labelling.api.submitAttrs(),
      isHorizontal: () => props.orientation() === 'horizontal',
      onReset: (resetEvent) => group.reset(resetEvent),
    });
    const group = createRadioValue(ctx, props.value, labelling.api.isBound);
    const { get: value, set: setValue } = group;

    /** The radio a person picked before the page's scripts ran (#518). */
    let early:
      | {
          readonly input: HTMLInputElement;
          readonly item?: string;
          readonly askInTurn?: AskInTurn;
        }
      | undefined;
    let hasStarted = false;
    // Another choice since then is newer.
    ctx.watch(value, () => {
      early = undefined;
    });
    /**
     * Told by each radio as it starts, before its state is written. One that
     * was picked sees it in itself. The radio of the group's value looks for
     * another where it isn't checked any more: once it is written, the
     * browser unchecks the picked one.
     */
    const startedEarly = (
      item: string,
      input: HTMLInputElement,
      options: { readonly canAsk: boolean; readonly askInTurn: AskInTurn },
    ) => {
      const isPicked = (radio: HTMLInputElement) =>
        radio.checked && !radio.defaultChecked;
      if (isPicked(input)) early = { input };
      else if (!early && !input.checked && value() === item) {
        const around =
          input.closest('[data-uni="radio-group"]') ??
          (input.getRootNode() as Document | ShadowRoot);
        const picked = Array.from(
          around.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
        ).find(
          (radio) =>
            isPicked(radio) &&
            input.name !== '' &&
            radio.name === input.name &&
            radio.form === input.form,
        );
        if (picked) early = { input: picked };
      }
      if (early?.input !== input) return;
      early =
        options.canAsk && value() !== item
          ? { input, item, askInTurn: options.askInTurn }
          : undefined;
      if (hasStarted) askEarly();
    };
    const askEarly = () => {
      const { input, item, askInTurn } = early ?? {};
      if (!input || item === undefined) return;
      early = undefined;
      askInTurn!(input, () => select(item, input));
    };
    // After Field's effect: in a form, it is a change to a field the form has.
    ctx.effect(() => {
      hasStarted = true;
      askEarly();
      return () => {
        hasStarted = false;
      };
    });

    /**
     * A radio's `input`: the browser checked it. A controlled change the
     * consumer hasn't accepted, or a cancelled one, goes back after it.
     */
    const select = (item: string, input: HTMLInputElement, event?: Event) => {
      const isTaken =
        value() === item || setValue(item, radios.changeOf(input, event));
      if (!isTaken || props.value.isControlled()) {
        radios.settleAfterChange(input);
      }
    };

    // How many radios each value has now, so the group stays reachable by
    // Tab when its value matches none of them. Not state: every radio follows
    // the group, so a change as each one joins would run them all each time
    // (#612). Only the radio of the group's value changes the others' answer.
    const items = new Map<string, number>();
    const version = ctx.state(0);
    const count = (item: string, change: 1 | -1) => {
      const next = (items.get(item) ?? 0) + change;
      const isListed = items.has(item);
      if (next > 0) items.set(item, next);
      else items.delete(item);
      if (items.has(item) !== isListed && value() === item) {
        version.set(version.get() + 1);
      }
    };
    const register = (item: string) => {
      count(item, 1);
      return () => count(item, -1);
    };
    /** Tab enters at the selected radio, or at any when none is. */
    const isTabStop = (item: string) => {
      const current = value();
      return current === item || current === null || !items.has(current);
    };

    // In a form, the form holds the value (Form spec, Field binds).
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (next) => (typeof next === 'string' ? next : null),
      kind: 'radio',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget: radios.focusTarget,
      submitControls: radios.groupRadios,
      isControlSubmitted: false,
      // The radio checked in markup gives the form its default.
      markupDefault: group.markupDefault,
    });
    ctx.effect(group.remember);
    return {
      field: labelling,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      value,
      isControlled: props.value.isControlled,
      name: radios.name,
      submitAttrs: radios.submitAttrs,
      isSelected: (item: string) => value() === item,
      startedEarly,
      select,
      setValue,
      adopt: group.adopt,
      register,
      /** Writes every radio's state again, as the browser may have changed it. */
      writeAgain: radios.writeAgain,
      isTabStop,
      /** The group's error, while shown, for each radio's description. */
      errorId: (): string | undefined =>
        labelling.api.isErrorShown() && labelling.api.isRendered('error')
          ? ctx.ids.error
          : undefined,
      onRadioKeyDown: radios.onRadioKeyDown,
      handlers: radios.handlers,
    };
  },
  expose({ props, api }) {
    return {
      value: api.value(),
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
    };
  },
  connect({ props, api }) {
    const { root, control, ...parts } = api.field.connect();
    const isReadOnly = api.field.api.isReadOnly();
    const orientation = props.orientation();
    // Every part, so the box around the group and its label can be styled.
    const state = {
      'data-readonly': flag(isReadOnly),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
      'data-orientation': orientation,
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const rootPart: DomPartProps = {
      attrs: {
        ...root.attrs,
        ...control.attrs,
        ...state,
        role: 'radiogroup',
        'aria-disabled': api.field.api.isDisabled() ? 'true' : undefined,
        'aria-readonly': isReadOnly ? 'true' : undefined,
        'aria-orientation': orientation,
      },
      on: api.handlers,
    };
    return {
      root: rootPart,
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's radio group (agent bridge spec, Resolved questions
  // 3): one entry, with its radios as items.
  agent: {
    kind: 'radio',
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [key]) =>
          api.setValue(key === null ? null : String(key), changeOf('action')),
      },
    },
    items: (_api, members) => memberItems(members),
    isClosed: true,
  },
});
