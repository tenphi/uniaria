/**
 * FileField's props and public state, from the approved spec
 * (`packages/core/src/components/file-field/spec.md`).
 */

export type FileRejectionReason =
  'folder' | 'type' | 'size' | 'invalid' | 'limit';

export interface FileRejection {
  readonly key: string;
  readonly file: File;
  readonly reason: FileRejectionReason;
  readonly maxSize: number;
  readonly maxFiles: number;
  readonly message: string;
}

export interface FileFieldChangeDetails {
  readonly reason: string;
  readonly source: string;
  cancel(): void;
}

export interface FileFieldItem {
  readonly key: string;
  readonly file: File;
}

export interface FileFieldProps {
  value: readonly File[];
  defaultValue: readonly File[];
  allowsMultiple: boolean;
  accept: string;
  maxFiles: number;
  maxSize: number;
  fileScope: 'field' | 'page';
  validateFile: (
    file: File,
    context: { readonly files: readonly File[] },
  ) => boolean | string | null | undefined;
  getValueText: (files: readonly File[]) => string;
  removeLabel: string;
  clearLabel: string;
  rejectionMessage: (
    rejections: readonly (Omit<FileRejection, 'message'> & {
      readonly message?: string;
    })[],
  ) => string;
  addAnnouncement: (names: readonly string[]) => string;
  removeAnnouncement: (names: readonly string[]) => string;
  requiredDescription: string;
  locale: string;
  name: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  onValueChange: (
    value: readonly File[],
    details: FileFieldChangeDetails,
  ) => void;
}

export interface FileFieldState {
  value: readonly File[];
  rejections: readonly FileRejection[];
  isFull: boolean;
  isDropTarget: boolean;
  isDropRejecting: boolean;
  isFileDragActive: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
}
