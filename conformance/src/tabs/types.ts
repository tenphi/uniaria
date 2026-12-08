/**
 * Tabs' props and public state, as the approved spec
 * (`packages/core/src/components/tabs/spec.md`) defines them. The accessors
 * (`getKey`, `isItemDisabled`, `getHref`) keep their defaults: scenarios
 * pass items of the default shape.
 */

/** The item shape the accessors read by default. */
export interface TabsItem {
  key: string;
  isDisabled?: boolean;
  /** Added on 2026-12-08 (owner, #362): a link tab's address (Links). */
  href?: string;
}

export interface TabsProps {
  items: readonly TabsItem[];
  disabledKeys: readonly string[];
  value: string | null;
  defaultValue: string | null;
  keyboardActivation: 'automatic' | 'manual';
  orientation: 'horizontal' | 'vertical';
  isDisabled: boolean;
  listId: string | undefined;
  labelledBy: string | undefined;
  /**
   * Added on 2026-12-08 (owner, #362): hidden panels are
   * `hidden="until-found"` where the browser has it (Find in page).
   */
  isFindable: boolean;
  /**
   * Added on 2026-12-08 (owner, #362): the indicator's variables measure
   * the hovered tab (Selection indicator).
   */
  shouldIndicatorFollowHover: boolean;
  /**
   * The consumer's change callback, for scenarios that read a change's
   * reason or cancel it. It is passed as a consumer passes it: the prop in
   * React and Vue, and on the element a `valuechange` listener, whose
   * `preventDefault()` is `cancel()`.
   */
  onValueChange: (value: string, details: ValueChangeDetails) => void;
}

/** What a scenario reads from a change's details. */
export interface ValueChangeDetails {
  readonly reason: string;
  cancel(): void;
}

export interface TabsState {
  value: string | null;
  selectedKey: string | null;
  focusedKey: string | null;
  isDisabled: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
}
