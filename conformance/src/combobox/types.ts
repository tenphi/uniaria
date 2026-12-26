/**
 * Combobox's props and public state, as the approved spec
 * (`packages/core/src/components/combobox/spec.md`) defines them.
 */

import type {
  ListboxItem,
  VirtualizationProps,
  VirtualizationState,
} from '../listbox/types';

export type ComboboxItem = ListboxItem;

export interface ComboboxProps extends VirtualizationProps {
  items: readonly ComboboxItem[];
  disabledKeys: readonly string[];
  value: readonly string[];
  defaultValue: readonly string[];
  inputValue: string;
  defaultInputValue: string;
  isOpen: boolean;
  defaultOpen: boolean;
  popoverTrigger: 'input' | 'focus' | 'manual';
  /**
   * A custom filter, a built-in one by name (`'fuzzy'`: owner, 2026-12-08,
   * #362), or `false`.
   */
  filter:
    | ((textValue: string, inputValue: string) => boolean)
    | 'contains'
    | 'startsWith'
    | 'fuzzy'
    | false;
  allowsCustomValue: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  shouldFocusWrap: boolean;
  positionArea: string;
  positionTryFallbacks: string;
  locale: string | undefined;
  buttonLabel: string;
  optionCountAnnouncement: (count: number) => string;
  /** The items are loading (2026-12-06, #126). */
  isLoading: boolean;
  /** Milliseconds a load runs before `data-loading` shows. */
  loadingDelay: number;
  inputId: string | undefined;
  listId: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
}

export interface ComboboxState extends VirtualizationState {
  value: readonly string[];
  inputValue: string;
  isOpen: boolean;
  isExiting: boolean;
  focusedKey: string | null;
  isEmpty: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
  /** Whether the filter narrows the options now. */
  isFiltered: boolean;
  /** The trimmed text the filter matches now, or `''` while it shows every option. */
  query: string;
}
