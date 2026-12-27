/**
 * Checkbox, from the approved spec (`./spec.md`): Field composed on a native
 * `<input type="checkbox">`, plus the selected state (uncontrolled, or
 * controlled with a refused toggle put back after the event), presentational
 * indeterminate, read-only mode that cancels every toggle, form reset, and
 * hover and focus state on every part, from the core it shares with Switch
 * (`./toggle.ts`). In a CheckboxGroup (`../checkbox-group/spec.md`), found
 * through `ctx.owner()`, the group holds the selected state and adds its
 * modes, required and invalid states and error.
 *
 * With `isParent`, it is its group's parent ("select all") checkbox
 * (CheckboxGroup spec, A parent checkbox; owner, 2026-12-08, #362): the
 * group's `parentState()` is its selected and indeterminate state, a toggle
 * goes to the group's `setAll()`, and it takes no key, `name` or `form`.
 * Every checkbox registers with its group while started, so a parent
 * counts the others and lists their inputs in `aria-controls`.
 */

import { changeOf, isDevelopmentMode, partElement, warn } from '../../dom';
import { isTickedByServer } from '../../dom/edited';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import type { ChangeOptions } from '../../runtime';
import { checkboxGroup } from '../checkbox-group/checkbox-group';
import type { CheckboxMember } from '../checkbox-group/checkbox-group';
import { formFieldProps } from '../field/binding';
import { labellingProps, validityProps } from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { tooltipLink } from '../tooltip/link';
import { connectToggle, createToggle, toggleState } from './toggle';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const checkbox = defineBehavior({
  name: 'checkbox',
  parts: [
    'root',
    'wrapper',
    'input',
    'indicator',
    'label',
    'description',
    'error',
    'errorText',
  ],
  links: [tooltipLink, formLink],
  owner: { definition: checkboxGroup, attribute: 'group' },
  props: {
    // The key in a group's value, written to the input's `value`.
    value: prop<string | undefined>(undefined, { type: 'string' }),
    // Its group's parent checkbox: `parent`.
    isParent: prop(false),
    // The element adopts the input's checked state: the markup's `checked`,
    // or a click before upgrade.
    isSelected: bindable(false, {
      adopt: { part: 'input', property: 'checked' },
    }),
    isIndeterminate: prop(false),
    isDisabled: prop(false),
    // As Radio's: `aria-disabled` instead of `disabled`, so a tooltip can
    // explain it (Tooltip spec, Resolved questions 12).
    isFocusableWhenDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    ...labellingProps('label'),
    ...formFieldProps,
    // The element reads the name from the input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'input', attribute: 'name' },
    }),
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    // The group, when this checkbox is in one with a value to put in it,
    // or is its parent.
    const group = () => {
      const owner = ctx.owner(checkboxGroup);
      return owner && (props.isParent() || props.value() !== undefined)
        ? owner
        : undefined;
    };
    /** Whether it is its group's parent now. */
    const isParent = () => props.isParent() && group() !== undefined;
    // The group's value holds the selected state, keyed by this value; a
    // parent's is all of the others.
    const selection = ctx.memo(
      () => [group(), props.value(), props.isParent()] as const,
      (owner, value, isParentProp) => {
        if (owner && isParentProp) {
          return {
            isSelected: () => owner.api.parentState() === 'checked',
            // A press toggles what the group holds: the input may still show
            // the state before a checkbox joined or left in the same task.
            setSelected: (isSelected: boolean, change: ChangeOptions) =>
              owner.api.setAll(
                change.reason === 'press'
                  ? owner.api.parentState() !== 'checked'
                  : isSelected,
                change,
              ),
            tickedEarly: (isSelected: boolean, input: HTMLInputElement) =>
              owner.api.tickedEarly(null, isSelected, input),
          };
        }
        return owner && value !== undefined
          ? {
              isSelected: () => owner.api.isSelected(value),
              setSelected: (isSelected: boolean, change: ChangeOptions) =>
                owner.api.setSelected(value, isSelected, change),
              tickedEarly: (isSelected: boolean, input: HTMLInputElement) =>
                owner.api.tickedEarly(value, isSelected, input),
              hasOwnValue: owner.api.hasOwnValue,
            }
          : undefined;
      },
    );
    const isIndeterminate = () =>
      isParent()
        ? group()!.api.parentState() === 'mixed'
        : props.isIndeterminate();
    const toggle = createToggle(ctx, {
      external: selection,
      // The group's own or its form's: a disabled fieldset reaches the
      // checkbox through its own Field, and leaves its input to the browser
      // (Field spec, A disabled fieldset).
      isDisabled: () =>
        props.isDisabled() ||
        (group()?.api.field.api.isNativelyDisabled() ?? false),
      isReadOnly: () =>
        props.isReadOnly() || (group()?.state().isReadOnly ?? false),
      // Unset without a group, so a form decides it.
      isInvalid: () => {
        const owner = group();
        return owner
          ? props.isInvalid() || owner.state().isInvalid
          : props.isInvalid();
      },
      isRequired: () =>
        props.isRequired() || (group()?.api.isItemRequired() ?? false),
      // The group's error explains an invalid checkbox wherever focus is.
      describedBy: () => [group()?.api.errorId()],
      // A checkbox in a group, or in its markup before the group is found,
      // is the group's to bind (Form spec, Finding the form).
      isBindable: () =>
        !ctx.owner(checkboxGroup) &&
        !partElement(ctx, 'input')?.closest(
          'uni-checkbox-group, [data-uni="checkbox-group"]',
        ),
    });

    if (isDevelopmentMode) {
      ctx.watch(
        () => ctx.owner(checkboxGroup)?.instance,
        (owner) => {
          if (!owner) return;
          if (props.isParent()) {
            if (props.isIndeterminate()) {
              warn(
                "checkbox: isIndeterminate is unused on a group's parent " +
                  'checkbox, whose state comes from the group.',
              );
            }
            if (props.isSelected.isControlled()) {
              warn(
                "checkbox: isSelected is unused on a group's parent " +
                  'checkbox, whose state comes from the group.',
              );
            }
          } else if (props.value() === undefined) {
            warn(
              'checkbox: a checkbox in a group needs a value, the key it adds ' +
                "to the group's value.",
            );
          } else if (props.isSelected.isControlled()) {
            warn(
              'checkbox: isSelected is unused in a group, whose value holds ' +
                'the selected checkboxes. Set the value on the group.',
            );
          }
        },
      );
    }

    // A checkbox checked when it joins a group (the element's markup, or a
    // click before upgrade) adds its value to the group's default. Of an input
    // that comes later only the attribute still tells, as in Radio (#638).
    const joinChecked = (isLate = false) => {
      const input = partElement(ctx, 'input') as HTMLInputElement | null;
      const owner = group();
      if (props.isParent()) return;
      if (!input?.checked && !(isLate && input?.defaultChecked)) return;
      if (isTickedByServer(input)) return;
      if (owner && !owner.api.isSelected(props.value()!)) {
        owner.api.adopt(props.value()!);
      }
    };
    // Read as it attaches, before the binder writes the group's state to it.
    // As it starts again, its input shows what the group it was in held, or
    // what the browser has put back, which the group asks for: only a tick of
    // its own joins then.
    let hasRun = false;
    ctx.effect(() => {
      if (!hasRun || props.isSelected.get() === true) joinChecked();
      hasRun = true;
    });
    ctx.watch(
      () => partElement(ctx, 'input'),
      () => joinChecked(true),
    );
    ctx.watch(
      () => group()?.instance,
      () => {
        // Elements can start before their group does.
        const isOn = toggle.changedEarly();
        const input = partElement(ctx, 'input') as HTMLInputElement | null;
        const owner = group();
        const value = props.value();
        if (isOn !== undefined && input && owner?.api.hasOwnValue()) {
          if (value !== undefined && owner.api.isSelected(value) !== isOn) {
            owner.api.tickedEarly(value, isOn, input);
          }
        } else joinChecked();
      },
    );

    // Registered while started and linked, so a parent counts it, or the
    // group knows its parent; a change to what a parent reads is reported.
    const member: CheckboxMember = {
      isParent: props.isParent,
      value: props.value,
      isLocked: () => props.isDisabled() || props.isReadOnly(),
      inputId: () => ctx.ids.input,
      input: () => partElement(ctx, 'input') as HTMLInputElement | null,
    };
    let unregister: (() => void) | undefined;
    const register = () => {
      unregister?.();
      unregister = group()?.api.register(member);
    };
    ctx.watch(group, register);
    ctx.effect(() => {
      register();
      return () => {
        unregister?.();
        unregister = undefined;
      };
    });
    ctx.watch(
      () =>
        [
          props.isParent(),
          props.value(),
          member.isLocked(),
          ctx.ids.input,
        ].join('\n'),
      () => group()?.api.refresh(),
    );
    ctx.watch(member.input, () => group()?.api.refresh());

    return {
      ...toggle,
      isParent,
      isIndeterminate,
      // A parent submits nothing: no `name` or `form` from its group.
      groupAttrs: () => (isParent() ? {} : (group()?.api.submitAttrs() ?? {})),
      // A parent points at its group's checkboxes.
      controls: () => group()?.api.childIds() || undefined,
    };
  },
  expose({ api }) {
    return { ...toggleState(api), isIndeterminate: api.isIndeterminate() };
  },
  connect({ props, api }) {
    const isIndeterminate = api.isIndeterminate();
    const value = props.value();
    return connectToggle(api, {
      state: { 'data-indeterminate': flag(isIndeterminate) },
      // Only when set: otherwise the consumer may write them. The group's
      // `name` and `form` go on each of its checkboxes.
      input: {
        ...(value === undefined ? {} : { value }),
        ...api.groupAttrs(),
        // Only on a parent: otherwise the consumer may write it.
        ...(api.isParent() ? { 'aria-controls': api.controls() } : {}),
      },
      properties: { indeterminate: isIndeterminate },
    });
  },
  // The agent bridge's checkbox (agent bridge spec, Components): set through
  // `select()`, as a person's toggle is.
  agent: {
    kind: 'checkbox',
    state: { checked: (state) => state.isSelected },
    actions: {
      setChecked: {
        args: ['boolean'],
        run: (api, [isOn]) => api.select(isOn as boolean, changeOf('action')),
      },
    },
  },
});
