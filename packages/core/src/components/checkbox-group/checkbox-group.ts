/**
 * CheckboxGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="group"` root, and the `string[]` value its checkboxes read and
 * change through `ctx.owner()` (decision 11). The checkboxes stay Checkbox
 * instances; the group gives them their selected state, disabled and
 * read-only modes, and its required and invalid states and error.
 *
 * A parent ("select all") checkbox (spec, A parent checkbox; owner,
 * 2026-12-08, #362) reads its state from `parentState()` and changes the
 * others through `setAll()`. Its children are `allValues`, else the
 * checkboxes that registered while started, in document order; those
 * disabled or read-only by their own prop are locked, keeping their state.
 */

import {
  changeOf,
  createFocusWithin,
  partEffect,
  partElement,
} from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { memberItems, toKeys } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { followRestored } from '../../dom/restored';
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

/** A checkbox in the group as it registers: one of its values, or its parent. */
export interface CheckboxMember {
  /** Whether it is the group's parent checkbox, which has no key. */
  isParent(): boolean;
  /** Its key in the group's value. */
  value(): string | undefined;
  /** Whether a parent's press leaves it alone: disabled or read-only by itself. */
  isLocked(): boolean;
  /** Its input's id, for a parent's `aria-controls`. */
  inputId(): string;
  input(): HTMLInputElement | null;
}

/** A parent checkbox's state: all, none or some of its children selected. */
export type ParentState = 'checked' | 'unchecked' | 'mixed';

// `Node.DOCUMENT_POSITION_FOLLOWING`, without reading `Node` on the server.
const FOLLOWING = 4;

/**
 * The children in document order, those with no input yet after them in
 * the order they registered.
 */
const inDocumentOrder = (
  members: readonly CheckboxMember[],
): CheckboxMember[] => {
  const placed = members.filter((member) => member.input()?.isConnected);
  const unplaced = members.filter((member) => !member.input()?.isConnected);
  placed.sort((a, b) =>
    a.input()!.compareDocumentPosition(b.input()!) & FOLLOWING ? -1 : 1,
  );
  return [...placed, ...unplaced];
};

export const checkboxGroup = defineBehavior({
  name: 'checkbox-group',
  parts: ['root', 'label', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    value: bindable<readonly string[]>([], { attribute: false }),
    // Every value a parent checkbox counts, before its checkboxes register.
    allValues: prop<readonly string[] | undefined>(undefined, {
      attribute: false,
    }),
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
    // The checkboxes that registered while started, children and parents.
    // Not state: every checkbox follows the group, so a change as each one
    // joins or leaves would run them all each time (#612). `version` counts
    // what they change, for who reads it now, and the group tells its members
    // once for all that join or leave together.
    const members = new Set<CheckboxMember>();
    let version = 0;
    const told = ctx.state(0);
    let hasStarted = false;
    let isTelling = false;
    const tell = () => {
      isTelling = false;
      told.set(version);
    };
    /** Before the page paints, or as the group starts, after its members. */
    const tellLater = () => {
      version++;
      if (isTelling) return;
      isTelling = true;
      if (hasStarted) queueMicrotask(tell);
    };
    // Not a parent's: it submits nothing, and a failed submit focuses a
    // child.
    const checkboxes = () => {
      const parents = new Set(
        [...members]
          .filter((member) => member.isParent())
          .map((member) => member.input()),
      );
      return Array.from(
        partElement(ctx, 'root')?.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ) ?? [],
      ).filter((checkbox) => !parents.has(checkbox));
    };
    /** Whether the form has no value for it, not even an empty one. */
    let isUnset = false;
    // In a form, the form holds the value (Form spec, Field binds).
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => {
        isUnset = value === undefined;
        return Array.isArray(value) ? (value as readonly string[]) : [];
      },
      kind: 'checkbox',
      defaultTrigger: 'change',
      settle: () => tellForm(),
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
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
    // Each one that joins checked adds its value, and every checkbox follows
    // the group: they are told once, for all of them (#633).
    const adopted = ctx.state<readonly string[]>([], { shouldTellLater: true });
    let isUntold = false;
    // As the group starts too: those that joined before are in the default that
    // Field gives the form then, and no watcher hears of them.
    ctx.effect(() => {
      isUntold = false;
    });
    ctx.watch(adopted.get, () => {
      isUntold = false;
    });
    /**
     * In a form, the form holds the value, and hears of the adopted ones as
     * the others do. What builds on the value in the same task has it told
     * first.
     */
    const tellForm = () => {
      if (isUntold && labelling.api.isBound()) refresh();
    };
    let isPristine = true;
    /** What a person did in the page before its scripts ran, by value. */
    const early = new Map<string, boolean>();
    const value = (): readonly string[] => {
      const current = keysOf(props.value.get());
      // A form that hasn't been told of them has no value yet. An empty one is
      // somebody's choice, and stays.
      return isPristine &&
        current.length === 0 &&
        ((isUntold && isUnset) || !props.value.isControlled())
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
      tellForm();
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
    /**
     * Whether a tick is a change, and not the group's start. In a form, the
     * ticks are the start as long as no other default gave the form a value.
     */
    const hasOwnValue = () =>
      labelling.api.isBound()
        ? adopted.get().length === 0 && value().length > 0
        : props.value.isControlled() || props.value.get().length > 0;
    const adopt = (item: string) => {
      // One ticked early asks for a change instead.
      if (!isPristine || early.has(item) || adopted.get().includes(item)) {
        return;
      }
      if (hasOwnValue()) return;
      isUntold = true;
      adopted.set([...adopted.get(), item]);
      initial = adopted.get();
    };
    // The form is the checkboxes' own, which their `form` attribute may name
    // outside the group, and without checkboxes the one around it. It is
    // read at the reset, heard on its way down at the root node, since
    // checkboxes attach and move after the root does, and a listener that
    // stops the event at the form can't keep it from the group (#288).
    partEffect(ctx, 'root', (element) => {
      const isOwnForm = (form: EventTarget | null) => {
        const controls = checkboxes();
        return controls.length > 0
          ? controls.some((checkbox) => checkbox.form === form)
          : element.closest('form') === form;
      };
      const onReset = (resetEvent: Event) => {
        if (!initial) return;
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
      return onFormReset(element.getRootNode(), onReset, {
        capture: true,
        accepts: (resetEvent) => isOwnForm(resetEvent.target),
      });
    });

    /** A checkbox joins while started; the returned function takes it out. */
    const register = (member: CheckboxMember) => {
      members.add(member);
      tellLater();
      return () => {
        members.delete(member);
        tellLater();
      };
    };
    /** A member's value, lock or input changed. */
    const refresh = () => {
      version++;
      told.set(version);
    };

    // The registered children, in document order.
    const children = ctx.memo(
      () => [version] as const,
      (_version) =>
        inDocumentOrder(
          [...members].filter(
            (member) => !member.isParent() && member.value() !== undefined,
          ),
        ),
    );
    const firstInput = () => children()[0]?.input() ?? null;
    // Put back by the browser after the start (#583): one change for them
    // all, since a controlled group answers each one on a render, so the
    // second would undo the first. Each checkbox writes its own state again.
    const askInTurn = followRestored(ctx, firstInput, {
      held: () =>
        children().map(
          (member) =>
            [member.value()!, member.input()?.checked ?? false] as const,
        ),
      value,
      hasOwner: () => labelling.api.hasOwner(),
      take: (ticks) => {
        const locked = children()
          .filter((member) => member.isLocked())
          .map((member) => member.value());
        return takeTicks(ticks.filter(([item]) => !locked.includes(item)));
      },
      write: () => undefined,
      // A parent counts, and no other field that the group holds.
      owns: (changed) =>
        [...members].some((member) => member.input() === changed),
    });
    /** Asks for one change for all of them, after a parent's for `all`. */
    const takeTicks = (
      ticks: Iterable<readonly [string, boolean]>,
      input = firstInput(),
      all?: boolean,
    ) => {
      tellForm();
      const ticked = new Map(ticks);
      const current = all === undefined ? value() : withAll(all);
      const kept = current.filter((item) => ticked.get(item) !== false);
      const added = [...ticked].flatMap(([item, isTicked]) =>
        isTicked && !kept.includes(item) ? [item] : [],
      );
      const next = [...kept, ...added];
      if (
        !isSame(next, value()) &&
        !labelling.api.isDisabled() &&
        !labelling.api.isReadOnly()
      ) {
        setValue(next, changeOf('press', undefined, input ?? undefined));
      }
    };
    // Ticked before the page's scripts ran (#518): the checkboxes start
    // before their group does, each before its state is written over it.
    let earlyInput: HTMLInputElement | null = null;
    let earlyAll: boolean | undefined;
    const askEarly = () => {
      const input = earlyInput;
      if (!input) return;
      const ticks = [...early];
      const all = earlyAll;
      early.clear();
      earlyInput = null;
      earlyAll = undefined;
      askInTurn(input, () => takeTicks(ticks, input, all));
    };
    /** Takes an early tick; without an `item`, a parent's. */
    const tickedEarly = (
      item: string | null,
      isSelected: boolean,
      input: HTMLInputElement,
    ) => {
      if (item === null) earlyAll = isSelected;
      else early.set(item, isSelected);
      // Elements start one by one in a group that runs already.
      if (hasStarted && !earlyInput) {
        queueMicrotask(() => {
          if (hasStarted) askEarly();
        });
      }
      earlyInput = input;
    };
    ctx.effect(() => {
      hasStarted = true;
      if (isTelling) tell();
      askEarly();
      return () => {
        hasStarted = false;
      };
    });
    /** The values a parent counts: `allValues`, else its checkboxes'. */
    const childValues = (): readonly string[] => {
      const all = props.allValues();
      return all
        ? keysOf(all)
        : [...new Set(children().map((member) => member.value()!))];
    };
    /** The values a parent's press can change: not a locked checkbox's. */
    const changeable = () => {
      const locked = new Set(
        children()
          .filter((member) => member.isLocked())
          .map((member) => member.value()!),
      );
      return childValues().filter((item) => !locked.has(item));
    };
    /**
     * Checked while every child a press can change is selected (every
     * child, when it can change none), unchecked while none is, else mixed.
     */
    const parentState = (): ParentState => {
      const all = childValues();
      const selected = new Set(value());
      if (!all.some((item) => selected.has(item))) return 'unchecked';
      const counted = changeable();
      return (counted.length > 0 ? counted : all).every((item) =>
        selected.has(item),
      )
        ? 'checked'
        : 'mixed';
    };
    /**
     * A parent's press: selects every child it can change, or clears them,
     * leaving the rest of the value where it is.
     */
    const setAll = (isSelected: boolean, change?: ChangeOptions) => {
      tellForm();
      const next = withAll(isSelected);
      if (!isSame(next, value())) setValue(next, change);
    };
    const withAll = (isSelected: boolean): readonly string[] => {
      const items = changeable();
      const current = value();
      return isSelected
        ? [...current, ...items.filter((item) => !current.includes(item))]
        : current.filter((item) => !items.includes(item));
    };
    /** The children's input ids, for a parent's `aria-controls`. */
    const childIds = () =>
      children()
        .filter((member) => member.input() !== null)
        .map((member) => member.inputId())
        .join(' ');

    return {
      field: labelling,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      /** `name` and `form` for each checkbox. */
      submitAttrs: labelling.api.submitAttrs,
      value,
      isSelected: (item: string) => value().includes(item),
      setSelected,
      tickedEarly,
      hasOwnValue,
      setValue,
      adopt,
      register,
      refresh,
      parentState,
      setAll,
      childIds,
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
    // A parent checkbox isn't one of its values.
    items: (_api, members) =>
      memberItems(members.filter((member) => !member.props.isParent)),
    isClosed: true,
  },
});
