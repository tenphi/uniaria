/**
 * What binds a field to its form (Form spec, Field binds): the props every
 * field takes for its form, and what a composing field hands Field so Field
 * binds the composer's value. Field holds no store and never imports the
 * form definition: it reaches the form through `formLink`.
 */

import { partElement } from '../../dom';
import type { InteractionContext } from '../../dom';
import type { Bindable, Linked, PropReaders } from '../../runtime';
import { prop } from '../../runtime';
import type { ControlKind } from '../form/constraints';
import type { FormLinkApi, Trigger, Validate } from '../form/link';
import type { Issue, Messages } from '../form/messages';
import type { Name } from '../form/values';

/** The props a field takes for its form (Form spec, Field props for the form). */
export const formFieldProps = {
  name: prop<Name | undefined>(undefined, { type: 'string' }),
  validate: prop<Validate | undefined>(undefined, { attribute: false }),
  validationTrigger: prop<Trigger | undefined>(undefined, { type: 'string' }),
  validationDelay: prop<number | undefined>(undefined, { type: 'number' }),
  validationMessages: prop<Messages | undefined>(undefined, {
    attribute: false,
  }),
  dependsOn: prop<readonly Name[]>([], { type: 'json' }),
  isEqual: prop<((a: unknown, b: unknown) => boolean) | undefined>(undefined, {
    attribute: false,
  }),
  shouldPreserve: prop(true),
};

/** The values of `formFieldProps` now. */
export interface FormFieldProps {
  readonly name: Name | undefined;
  readonly validate: Validate | undefined;
  readonly validationTrigger: Trigger | undefined;
  readonly validationDelay: number | undefined;
  readonly validationMessages: Messages | undefined;
  readonly dependsOn: readonly Name[];
  readonly isEqual: ((a: unknown, b: unknown) => boolean) | undefined;
  readonly shouldPreserve: boolean;
}

/**
 * Reads a field's form props, for the binding it hands Field. Getters: a
 * composed field's every prop read runs its composer's props, and Field
 * reads `name` alone on every access to the binding.
 */
export function readFormProps(
  props: PropReaders<typeof formFieldProps>,
): FormFieldProps {
  return {
    get name() {
      return props.name();
    },
    get validate() {
      return props.validate();
    },
    get validationTrigger() {
      return props.validationTrigger();
    },
    get validationDelay() {
      return props.validationDelay();
    },
    get validationMessages() {
      return props.validationMessages();
    },
    get dependsOn() {
      return props.dependsOn() ?? [];
    },
    get isEqual() {
      return props.isEqual();
    },
    get shouldPreserve() {
      return props.shouldPreserve();
    },
  };
}

/** What a composing field hands Field to bind (`api.bindValue()`). */
export interface FieldBinding<T> {
  /** The composer's value, read and written through the form while bound. */
  readonly value: Bindable<T>;
  /** The composer's form link: `(select) => ctx.link(formLink, select)`. */
  readonly link: (
    select?: (api: FormLinkApi) => unknown,
  ) => Linked<FormLinkApi> | undefined;
  /** Its form props, read on every access. */
  readonly props: () => FormFieldProps;
  /** The form's value for the field's; identity by default. */
  readonly toForm?: (value: T) => unknown;
  /** The field's value for the form's; identity by default. */
  readonly toField?: (value: unknown) => T;
  /** The control whose empty, required message the field uses. */
  readonly kind: ControlKind;
  /** When it checks without a trigger of its own or its form's. */
  readonly defaultTrigger: Trigger;
  /** Whether focus is in the field, for checks on blur. */
  readonly isFocusWithin: () => boolean;
  /**
   * Whether the field holds the focused element, which it still does when
   * only the window lost focus; whether its control does by default.
   */
  readonly holdsFocus?: () => boolean;
  /**
   * Takes what is still being typed as the value, as leaving the field does:
   * a submit by code sends what is on screen.
   */
  readonly settle?: () => void;
  /** Whether it may bind now: never inside a group, which binds instead. */
  readonly isBindable?: () => boolean;
  /** What a failed submit focuses; the control by default. */
  readonly focusTarget?: () => HTMLElement | null;
  /** The native controls it submits through; the control by default. */
  readonly submitControls?: () => readonly Element[];
  /** Its native constraints; the control's by default, when it is a text control. */
  readonly check?: (value: unknown) => Issue | null;
  /**
   * The value its control holds when it differs from the control's own
   * default (typed before upgrade, restored by the browser), with that
   * default: the form takes the value as the user's when the field first
   * binds (Form spec, Defaults). An element adopts what the control holds
   * as the field's default, so where the two match, the control's own
   * default is the field's default in the form instead.
   */
  readonly readControl?: () =>
    { readonly value: T; readonly ownDefault: T } | undefined;
  /**
   * The default a group read from its controls' markup (the radios or
   * checkboxes checked when they linked), or `undefined`. They often link
   * after the field binds, so Field follows it and gives it to the form
   * as the field's default, unless the field has an explicit one.
   */
  readonly markupDefault?: () => T | undefined;
  /**
   * Whether Field writes `name` and `form` on its control part. `false` for
   * a field that submits through other controls, which writes them itself
   * from `api.submitAttrs()`.
   */
  readonly isControlSubmitted?: boolean;
}

/** What a control holds apart from its own default, and that default. */
export interface Held<T> {
  readonly value: T;
  readonly ownDefault: T;
}

/**
 * A composer's `readControl`. `read` gives what the control on `part`
 * holds and its own default. What it held as it attached, before the
 * binder wrote to it, is the user's (typed before the element upgraded,
 * restored by the browser); after that, only a value apart from the
 * field's default (`fieldDefault`), changed while the field wasn't bound.
 * The default the binder wrote there is no one's change.
 */
export function heldReader<T>(
  ctx: InteractionContext,
  part: string,
  read: (element: HTMLElement) => Held<T>,
  fieldDefault: () => T,
): () => Held<T> | undefined {
  let seen: HTMLElement | null = null;
  let attached: Held<T> | undefined;
  // Read as it attaches, before the binder writes the field's state to it.
  const snapshot = () => {
    const element = partElement(ctx, part);
    if (!element || element === seen) return;
    seen = element;
    const held = read(element);
    attached = Object.is(held.value, held.ownDefault) ? undefined : held;
  };
  ctx.effect(snapshot);
  ctx.watch(() => partElement(ctx, part), snapshot);
  return () => {
    // Field may bind at start before the effect above has run.
    snapshot();
    const element = partElement(ctx, part);
    if (!element) return undefined;
    const held = read(element);
    if (Object.is(held.value, held.ownDefault)) return undefined;
    if (attached) return { value: held.value, ownDefault: attached.ownDefault };
    return Object.is(held.value, fieldDefault()) ? undefined : held;
  };
}
