/**
 * CheckboxGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="group"` root, and the `string[]` value its checkboxes read and
 * change through `ctx.owner()` (decision 11). The checkboxes stay Checkbox
 * instances; the group gives them their selected state, disabled and
 * read-only modes, and its required and invalid states and error.
 */

import {
  changeOf,
  createFocusWithin,
  partEffect,
  partElement,
} from '../../dom';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { memberItems, toKeys } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { keysOf } from '../listbox/keys';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

// A controlled `null` reads as none selected (`keysOf`).
const isSame = (
  a: readonly string[] | null,
  b: readonly string[] | null,
): boolean => {
  const [first, second] = [keysOf(a), keysOf(b)];
  return (
    first.length === second.length &&
    first.every((item, index) => item === second[index])
  );
};

export const checkboxGroup = defineBehavior({
  name: 'checkbox-group',
  parts: ['root', 'label', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    value: bindable<readonly string[]>([], { attribute: false }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    // `name` is written to every checkbox while set; unlike RadioGroup,
    // none is generated, since checkboxes don't need a shared name.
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
    const checkboxes = () =>
      Array.from(
        partElement(ctx, 'root')?.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ) ?? [],
      );
    // In a form, the form holds the value (Form spec, Field binds).
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) =>
        Array.isArray(value) ? (value as readonly string[]) : [],
      kind: 'checkbox',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      focusTarget: () =>
        checkboxes().find((checkbox) => !checkbox.disabled) ?? null,
      submitControls: checkboxes,
      isControlSubmitted: false,
      // The checkboxes checked in markup give the form its default.
      markupDefault: () =>
        adopted.get().length > 0 ? adopted.get() : undefined,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    // Until the first change, an uncontrolled group with no default takes
    // the values of the checkboxes that were checked when they linked: the
    // element's markup `checked`, or a click before upgrade.
    const adopted = ctx.state<readonly string[]>([]);
    let isPristine = true;
    const value = (): readonly string[] => {
      const current = keysOf(props.value.get());
      return isPristine && !props.value.isControlled() && current.length === 0
        ? adopted.get()
        : current;
    };
    // The adopted values are forgotten only once a change takes: a cancelled
    // or refused one keeps them. Batched, so the flush reads the outcome.
    const setValue = (next: readonly string[], change?: ChangeOptions) =>
      ctx.batch(() => {
        const wasPristine = isPristine;
        isPristine = false;
        const isTaken = props.value.set(next, change);
        if (!isTaken) isPristine = wasPristine;
        return isTaken;
      });

    // A newly selected value goes last, as in React Aria.
    const setSelected = (
      item: string,
      isSelected: boolean,
      change?: ChangeOptions,
    ) => {
      const current = value();
      if (current.includes(item) === isSelected) return;
      setValue(
        isSelected
          ? [...current, item]
          : current.filter((selected) => selected !== item),
        change,
      );
    };

    // Form reset goes back to the default, as TextField's does: an
    // uncontrolled group follows defaultValue again, even one set after
    // mount, and without one the checkboxes it adopted; a controlled one
    // asks for it, or without one for the value it mounted with.
    let initial: readonly string[] | undefined;
    ctx.effect(() => {
      initial ??= value();
    });
    const adopt = (item: string) => {
      if (!isPristine || adopted.get().includes(item)) return;
      // In a form, the form decides whether they make the default: its
      // own defaults come first (Field's `markupDefault`).
      if (
        !labelling.api.isBound() &&
        (props.value.isControlled() || props.value.get().length > 0)
      ) {
        return;
      }
      adopted.set([...adopted.get(), item]);
      initial = adopted.get();
    };
    // The form is the checkboxes' own, which their `form` attribute may name
    // outside the group, and without checkboxes the one around it. It is
    // read at the reset, on the root node the event bubbles to, since
    // checkboxes attach and move after the root does.
    partEffect(ctx, 'root', (element) => {
      const isOwnForm = (form: EventTarget | null) => {
        const controls = checkboxes();
        return controls.length > 0
          ? controls.some((checkbox) => checkbox.form === form)
          : element.closest('form') === form;
      };
      const root = element.getRootNode();
      const onReset = (resetEvent: Event) => {
        if (resetEvent.defaultPrevented || !initial) return;
        if (!isOwnForm(resetEvent.target)) return;
        // The checkboxes write their state again after the native reset.
        ctx.batch(() => {
          // Before the report, so its listeners read the adopted values.
          if (!props.value.isControlled()) isPristine = true;
          props.value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: isSame,
            readDefault: (raw) =>
              raw.length === 0 && !props.value.isControlled()
                ? adopted.get()
                : raw,
          });
        });
      };
      // Heard on its way down, then handled at the form itself, as every
      // field handles it: a consumer's `stopPropagation()` there can't keep
      // the reset from the group, and their listeners on the form run
      // first, so a `preventDefault()` from them is seen.
      let resetForm: EventTarget | null = null;
      const onResetDown = (resetEvent: Event) => {
        if (!resetEvent.target || !isOwnForm(resetEvent.target)) return;
        resetForm = resetEvent.target;
        resetForm.addEventListener('reset', onReset, { once: true });
      };
      root.addEventListener('reset', onResetDown, true);
      return () => {
        root.removeEventListener('reset', onResetDown, true);
        resetForm?.removeEventListener('reset', onReset);
      };
    });

    return {
      field: labelling,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      /** `name` and `form` for each checkbox. */
      submitAttrs: labelling.api.submitAttrs,
      value,
      isSelected: (item: string) => value().includes(item),
      setSelected,
      setValue,
      adopt,
      /** A checkbox is required while the group is and nothing is selected. */
      isItemRequired: () => props.isRequired() && value().length === 0,
      /** The group's error, while shown, for each checkbox's description. */
      errorId: (): string | undefined =>
        labelling.api.isErrorShown() && labelling.api.isRendered('error')
          ? ctx.ids.error
          : undefined,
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
  connect({ api }) {
    const { root, control, ...parts } = api.field.connect();
    const isDisabled = api.field.api.isDisabled();
    // Every part, so the box around the group and its label can be styled.
    const state = {
      'data-readonly': flag(api.field.api.isReadOnly()),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    return {
      root: {
        attrs: {
          ...root.attrs,
          ...control.attrs,
          ...state,
          role: 'group',
          'aria-disabled': isDisabled ? 'true' : undefined,
          // Not read on a group: each checkbox carries them instead.
          'aria-invalid': undefined,
          'aria-required': undefined,
        },
      },
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's checkbox group (agent bridge spec, Resolved
  // questions 3): a list value, with its checkboxes as items.
  agent: {
    kind: 'checkbox',
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['items'],
        run: (api, [keys]) => api.setValue(toKeys(keys), changeOf('action')),
      },
    },
    items: (_api, members) => memberItems(members),
    isClosed: true,
  },
});
