/**
 * TagGroup's props and public state, as the approved spec
 * (`packages/core/src/components/tag-group/spec.md`) defines them.
 */

/** The item shape the accessors read by default. */
export interface TagGroupItem {
  key: string;
  textValue?: string;
  isDisabled?: boolean;
}

export type TagGroupSelectionMode = 'none' | 'single' | 'multiple';

export interface TagGroupProps {
  items: readonly TagGroupItem[];
  disabledKeys: readonly string[];
  value: readonly string[];
  defaultValue: readonly string[];
  selectionMode: TagGroupSelectionMode;
  allowsEmptySelection: boolean;
  allowsRemoving: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  shouldFocusWrap: boolean;
  removeLabel: string;
  removeDescription: string;
  removeAnnouncement: (labels: readonly string[]) => string;
  listId: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
}

export interface TagGroupState {
  value: readonly string[];
  selectionMode: TagGroupSelectionMode;
  focusedKey: string | null;
  isEmpty: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
}
