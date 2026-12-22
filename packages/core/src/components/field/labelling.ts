/**
 * The labelling every field takes and hands its Field (composition spec,
 * One Field per control): the props to spread into a field's schema, and
 * `labelControl()`, which composes Field with them. A field declares the
 * labelling once here instead of copying it, and names only what differs:
 * its control part, its `controlId`, a state of its own, and the ids it adds
 * after the consumer's.
 */

import type { DomPartProps } from '../../dom';
import type { Composed, PartProps, SetupContext } from '../../runtime';
import { prop } from '../../runtime';
import { passProps } from '../pass-props';
import { field } from './field';

/**
 * The label's tag, and the ids the control is labelled and described by.
 * The tag is `'label'` for a control a `<label>` names, and `'span'` for a
 * group or a widget it can't.
 */
export function labellingProps(labelElementType: string) {
  return {
    // The element reads the label's tag instead of taking an attribute.
    labelElementType: prop(labelElementType, {
      attribute: false,
      adopt: { part: 'label', tag: true },
    }),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
  };
}

/** Required and invalid, for a field with a form value. */
export const validityProps = {
  isRequired: prop(false),
  // Unset, a field in a form shows the form's state.
  isInvalid: prop<boolean | undefined>(undefined, { type: 'boolean' }),
};

/** The props `labelControl()` reads; a field may lack the states. */
interface LabellingReaders {
  labelElementType(): string;
  labelledBy(): string | undefined;
  describedBy(): string | undefined;
  isInvalid?(): boolean | undefined;
  isRequired?(): boolean;
  isDisabled?(): boolean;
  isReadOnly?(): boolean;
}

type FieldPart = 'root' | 'label' | 'description' | 'error' | 'errorText';

export interface LabelControlOptions<Part extends string> {
  /** The part Field labels. */
  readonly control: Part;
  /** Field's other parts this field renders elsewhere, or leaves out. */
  readonly parts?: Readonly<Partial<Record<FieldPart, Part | null>>>;
  /** Field's `controlId`: the control's id where its element has none. */
  readonly controlId?: () => string | undefined;
  /** These replace the field's props of the same name, such as a group's. */
  readonly isInvalid?: () => boolean | undefined;
  readonly isRequired?: () => boolean;
  readonly isDisabled?: () => boolean;
  readonly isReadOnly?: () => boolean;
  /** Ids after the consumer's `labelledBy`, such as a tooltip's. */
  readonly labelledBy?: () => readonly (string | undefined)[];
  /** Ids after the consumer's `describedBy`, such as a group's error. */
  readonly describedBy?: () => readonly (string | undefined)[];
  /**
   * The control carries `aria-invalid` and `aria-required`. `false` for a
   * role that takes neither, such as TagGroup's `grid` (TagGroup spec,
   * Resolved questions 11): the error still describes the control, and
   * the state attributes stay. True by default.
   */
  readonly hasValidityAttributes?: boolean;
}

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (ids: readonly (string | undefined)[]) =>
  ids.filter(Boolean).join(' ') || undefined;

/** Composes Field around `control`, with the field's labelling props. */
export function labelControl<Part extends string>(
  ctx: Pick<SetupContext<Part, never, never>, 'use'> & {
    readonly props: LabellingReaders;
  },
  options: LabelControlOptions<Part>,
): Composed<typeof field> {
  const { props } = ctx;
  const labelling = ctx.use(
    field,
    passProps(props, ['labelElementType'], {
      get isInvalid() {
        return (options.isInvalid ?? props.isInvalid)?.();
      },
      get isRequired() {
        return (options.isRequired ?? props.isRequired)?.();
      },
      get isDisabled() {
        return (options.isDisabled ?? props.isDisabled)?.();
      },
      get isReadOnly() {
        return (options.isReadOnly ?? props.isReadOnly)?.();
      },
      get controlId() {
        return options.controlId?.();
      },
      get labelledBy() {
        return references([
          props.labelledBy(),
          ...(options.labelledBy?.() ?? []),
        ]);
      },
      get describedBy() {
        return references([
          props.describedBy(),
          ...(options.describedBy?.() ?? []),
        ]);
      },
    }),
    { parts: { control: options.control, ...options.parts } },
  );
  if (options.hasValidityAttributes ?? true) return labelling;
  return {
    api: labelling.api,
    actions: labelling.actions,
    state: () => labelling.state(),
    connectItem: (part, key) => labelling.connectItem(part, key),
    connect() {
      const parts = labelling.connect();
      const {
        'aria-invalid': _invalid,
        'aria-required': _required,
        ...attrs
      } = parts.control.attrs;
      return { ...parts, control: { ...parts.control, attrs } };
    },
  };
}

/**
 * A native control's part with the `disabled` its definition wrote, unless
 * only a disabled fieldset disables the field (`isNativelyDisabled` from
 * Field's api is false): the browser disables a native control in a set
 * itself, and at once when the set is enabled again (Field spec, A
 * disabled fieldset). A part without `disabled` keeps what it has, such as
 * the `aria-disabled` of a control that stays focusable.
 */
export function nativelyDisabled<P extends PartProps | DomPartProps>(
  part: P,
  isNativelyDisabled: boolean,
): P {
  if (isNativelyDisabled || part.attrs.disabled === undefined) return part;
  return { ...part, attrs: { ...part.attrs, disabled: undefined } };
}
