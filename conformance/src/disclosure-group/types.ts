/**
 * DisclosureGroup's props and public state, as the approved Disclosure spec
 * (`packages/core/src/components/disclosure/spec.md`) defines them.
 */

export interface DisclosureGroupProps {
  value: readonly string[];
  defaultValue: readonly string[];
  allowsMultipleExpanded: boolean;
  isDisabled: boolean;
}

export interface DisclosureGroupState {
  value: readonly string[];
  allowsMultipleExpanded: boolean;
  isDisabled: boolean;
}
