/**
 * TagField's props and public state, as the approved spec
 * (`packages/core/src/components/tag-field/spec.md`) defines them for its
 * first step, free-form tags. The suggestion props come with step 2.
 */

/** Why typed or pasted text wasn't added (spec, Props). */
export type TagFieldRejectionReason =
  'duplicate' | 'unlisted' | 'disabled' | 'limit' | 'invalid';

/** A refusal: its reason, the refused text as typed, and the limit. */
export interface TagFieldRejection {
  reason: TagFieldRejectionReason;
  text: string;
  maxTags: number;
}

/** The refusal the public state shows, with its message. */
export interface TagFieldShownRejection extends TagFieldRejection {
  message: string;
}

/** One tag, per value, in the public state and `tagsChange`. */
export interface TagFieldTag {
  key: string;
  textValue: string;
  isDisabled: boolean;
  error: string | null;
}

export interface TagFieldProps {
  value: readonly string[];
  defaultValue: readonly string[];
  inputValue: string;
  defaultInputValue: string;
  disabledKeys: readonly string[];
  delimiters: readonly string[];
  normalizeTag: (text: string) => string;
  validateTag: (value: string) => boolean | string | null | undefined;
  maxTags: number;
  shouldCommitOnBlur: boolean;
  getTagTextValue: (key: string) => string | undefined;
  tagListLabel: string;
  valueDescription: (labels: readonly string[]) => string;
  backspaceDescription: string;
  addAnnouncement: (labels: readonly string[]) => string;
  rejectionMessage: (rejection: TagFieldRejection) => string;
  removeLabel: string;
  removeDescription: string;
  removeAnnouncement: (labels: readonly string[]) => string;
  tagListId: string | undefined;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  inputId: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  name: string | undefined;
}

export interface TagFieldState {
  value: readonly string[];
  inputValue: string;
  tags: readonly TagFieldTag[];
  isOpen: boolean;
  focusedKey: string | null;
  isEmpty: boolean;
  isFiltered: boolean;
  query: string;
  rejection: TagFieldShownRejection | null;
  isFull: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
}
