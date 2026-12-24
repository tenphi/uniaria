/**
 * RadioGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="radiogroup"` root, the value its radios read and change through
 * `ctx.owner()` (decision 11). Their shared `name`, the arrow keys and the form's
 * reset are in `./radios.ts`, which Rating uses too. The radios stay Radio instances (`../radio/radio.ts`).
 */

import { changeOf, createFocusWithin } from '../../dom';
import type { DomPartProps } from '../../dom';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { memberItems } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { createRadios } from './radios';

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
      onReset: (resetEvent) => {
        if (initial === undefined) return;
        // Before the report, so its listeners read the adopted radio.
        if (!props.value.isControlled()) isPristine = true;
        props.value.reset({
          change: changeOf('reset', resetEvent),
          fallback: initial,
          readDefault: (raw) =>
            raw === null && !props.value.isControlled() ? adopted.get() : raw,
        });
      },
    });

    // Until the first change, an uncontrolled group with no default takes
    // the value of the radio that was checked when it linked: the element's
    // markup `checked`, or a click before upgrade.
    const adopted = ctx.state<string | null>(null);
    let isPristine = true;
    const value = (): string | null => {
      const current = props.value.get();
      return isPristine && !props.value.isControlled() && current === null
        ? adopted.get()
        : current;
    };
    // The adopted radio is forgotten only once a change takes: a cancelled
    // or refused one keeps it. Batched, so the flush reads the outcome.
    const setValue = (next: string | null, change?: ChangeOptions) =>
      ctx.batch(() => {
        const wasPristine = isPristine;
        isPristine = false;
        const isTaken = props.value.set(next, change);
        if (!isTaken) isPristine = wasPristine;
        return isTaken;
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

    // The values of the radios linked now, so the group stays reachable by
    // Tab when its value matches none of them.
    const items = ctx.state<readonly string[]>([]);
    const register = (item: string) => {
      items.set([...items.get(), item]);
      return () => {
        const next = [...items.get()];
        next.splice(next.indexOf(item), 1);
        items.set(next);
      };
    };
    /** Tab enters at the selected radio, or at any when none is. */
    const isTabStop = (item: string) => {
      const current = value();
      return (
        current === item || current === null || !items.get().includes(current)
      );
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
      markupDefault: () => adopted.get() ?? undefined,
    });

    const adopt = (item: string) => {
      if (!isPristine || adopted.get() !== null) return;
      // In a form, the form decides whether it makes the default: its own
      // defaults come first (Field's `markupDefault`).
      if (
        !labelling.api.isBound() &&
        (props.value.isControlled() || props.value.get() !== null)
      ) {
        return;
      }
      adopted.set(item);
      initial = item;
    };

    // Form reset goes back to the default, as TextField's does: an
    // uncontrolled group follows defaultValue again, even one set after
    // mount, and without one the radio it adopted; a controlled one asks for
    // it, or without one for the value it mounted with.
    let initial: string | null | undefined;
    ctx.effect(() => {
      initial ??= value();
    });
    return {
      field: labelling,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      value,
      isControlled: props.value.isControlled,
      name: radios.name,
      submitAttrs: radios.submitAttrs,
      isSelected: (item: string) => value() === item,
      select,
      setValue,
      adopt,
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
