/**
 * Disclosure's props and public state, as the approved spec
 * (`packages/core/src/components/disclosure/spec.md`) defines them.
 */

export interface DisclosureProps {
  isExpanded: boolean;
  defaultExpanded: boolean;
  value: string | undefined;
  isDisabled: boolean;
  isFindable: boolean;
  panelRole: 'group' | 'region';
  triggerId: string | undefined;
  panelId: string | undefined;
  /** Button's, passed through to the trigger. */
  shouldPreventFocusOnPress: boolean;
}

export interface DisclosureState {
  isExpanded: boolean;
  isEntering: boolean;
  isExiting: boolean;
  isDisabled: boolean;
  value: string | undefined;
}
