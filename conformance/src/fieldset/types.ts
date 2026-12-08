/**
 * Fieldset's props and public state, as the approved Field spec
 * (`packages/core/src/components/field/spec.md`) defines them. Fieldset
 * has no events and no actions.
 */

export interface FieldsetProps {
  isDisabled: boolean;
}

export interface FieldsetState {
  isDisabled: boolean;
}
