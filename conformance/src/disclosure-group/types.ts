/**
 * DisclosureGroup's props and public state, as the approved Disclosure spec
 * (`packages/core/src/components/disclosure/spec.md`) defines them, with
 * `isCollapsible` since 2026-12-08 (owner, #362).
 */

export interface DisclosureGroupProps {
  value: readonly string[];
  defaultValue: readonly string[];
  allowsMultipleExpanded: boolean;
  isDisabled: boolean;
  isCollapsible: boolean;
}

export interface DisclosureGroupState {
  value: readonly string[];
  allowsMultipleExpanded: boolean;
  isDisabled: boolean;
}
