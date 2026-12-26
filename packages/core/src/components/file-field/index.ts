/**
 * `@uniaria/core/file-field` — the FileField definition, the key of a file for
 * your list, and a file's size as text. Render it with
 * `useBehavior(fileField, props)` from `@uniaria/react` or the
 * `<uni-file-field>` element from `@uniaria/elements/file-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { fileField } from './file-field';

export { fileField } from './file-field';
export type { FileDialogOptions } from './file-field';
export { formatFileSize, getFileKey } from './files';
export type {
  FileItem,
  FileRejection,
  FileRejectionDetails,
  FileRejectionReason,
} from './files';

export type FileFieldProps = PropsOf<typeof fileField>;
export type FileFieldState = StateOf<typeof fileField>;
