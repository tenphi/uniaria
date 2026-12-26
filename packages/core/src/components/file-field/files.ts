/**
 * What FileField knows of files, with no DOM (FileField spec, Checks): a key
 * for each, which two are the same file, what `accept` takes, the checks in
 * their order, and their messages in English.
 */

import { warn, isDevelopmentMode } from '#dev';

/** Why a file was refused. */
export type FileRejectionReason =
  'folder' | 'type' | 'size' | 'invalid' | 'limit';

/** A refused file, as `rejectionMessage` gets it. */
export interface FileRejectionDetails {
  /** `getFileKey(file)`, for `removeFile()` and the `remove` part. */
  readonly key: string;
  readonly file: File;
  readonly reason: FileRejectionReason;
  /** The field's `maxSize`, in bytes. */
  readonly maxSize: number;
  /** The field's `maxFiles`; 1 on a single field. */
  readonly maxFiles: number;
  /** The text `validateFile` returned, when it did. */
  readonly message?: string;
}

/** A refused file with its message, as the public state holds it. */
export interface FileRejection extends FileRejectionDetails {
  readonly message: string;
}

/** A file with its key, as `filesChange` reports it. */
export interface FileItem {
  readonly key: string;
  readonly file: File;
}

/** A check of the consumer's: `false` or a text refuses the file. */
export type ValidateFile = (
  file: File,
  context: { readonly files: readonly File[] },
) => boolean | string | null | undefined;

const keys = new WeakMap<File, string>();
let count = 0;

/**
 * A key that stays with a `File` object, for the list of files. It isn't
 * made from the name: two files can share one.
 */
export function getFileKey(file: File): string {
  let key = keys.get(file);
  if (key === undefined) keys.set(file, (key = `file-${++count}`));
  return key;
}

/** What tells a file from another, as text that no name can imitate. */
const identityOf = ({ name, size, type, lastModified }: File): string =>
  JSON.stringify([name, size, type, lastModified]);

/**
 * Whether two lists have the same files, in any order and as any objects: a
 * browser makes a new one each time a person chooses a file.
 */
export const hasSameFiles = (
  a: readonly File[],
  b: readonly File[],
): boolean => {
  if (a.length !== b.length) return false;
  const known = new Set(a.map(identityOf));
  return b.every((file) => known.has(identityOf(file)));
};

/** Whether two lists hold the same objects. */
export const isSameList = (a: readonly File[], b: readonly File[]): boolean =>
  a.length === b.length && a.every((file, index) => file === b[index]);

/** A type without its parameters: `text/csv; charset=utf-8` is `text/csv`. */
const essence = (type: string) => type.split(';')[0]!.trim().toLowerCase();

const EXTENSION = /^\.[^\s/]+$/;
const TYPE = /^[^\s/]+\/[^\s/]+$/;

/** The tokens of an `accept` that say something; the others are ignored. */
export function acceptTokens(accept: string | undefined): readonly string[] {
  const all = (accept ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  const known = all.filter(
    (token) => token === '*' || EXTENSION.test(token) || TYPE.test(token),
  );
  if (isDevelopmentMode && known.length < all.length) {
    const unknown = all.filter((token) => !known.includes(token));
    warn(
      `file-field: "${unknown.join(', ')}" in \`accept\` is neither an ` +
        'extension (".pdf") nor a type ("image/*"), so it is ignored.',
    );
  }
  return known;
}

function takes(token: string, name: string, type: string): boolean {
  if (token === '*' || token === '*/*') return true;
  if (token.startsWith('.')) return name.endsWith(token);
  if (type === '') return false;
  return token.endsWith('/*')
    ? type.startsWith(token.slice(0, -1))
    : type === token;
}

/** Whether `accept`, as its tokens, takes a file; no tokens take any. */
export function isAccepted(file: File, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = essence(file.type);
  return tokens.some((token) => takes(token, name, type));
}

export interface FileRules {
  readonly allowsMultiple: boolean;
  readonly accept: string | undefined;
  readonly maxFiles: number;
  readonly maxSize: number;
  readonly validateFile: ValidateFile | undefined;
}

export interface CheckedFiles {
  /** The files that passed, in order. */
  readonly accepted: readonly File[];
  readonly rejected: readonly FileRejectionDetails[];
}

/**
 * Checks the files of one choice against the ones the field holds. Files it
 * holds already are skipped before every check.
 */
export function checkFiles(
  files: readonly File[],
  held: readonly File[],
  rules: FileRules,
  folders: readonly File[] = [],
): CheckedFiles {
  const { allowsMultiple, maxSize, validateFile } = rules;
  const maxFiles = allowsMultiple ? rules.maxFiles : 1;
  const refuse = (
    file: File,
    reason: FileRejectionReason,
    message?: string,
  ): FileRejectionDetails => ({
    key: getFileKey(file),
    file,
    reason,
    maxSize,
    maxFiles,
    ...(message === undefined ? {} : { message }),
  });
  // Nobody knows which one is meant.
  if (!allowsMultiple && files.length + folders.length > 1) {
    return {
      accepted: [],
      rejected: [...files, ...folders].map((file) => refuse(file, 'limit')),
    };
  }
  const tokens = acceptTokens(rules.accept);
  const staying = allowsMultiple ? held : [];
  const accepted: File[] = [];
  const rejected = folders.map((file) => refuse(file, 'folder'));
  const known = new Set(held.map(identityOf));
  for (const file of files) {
    if (known.has(identityOf(file))) continue;
    if (!isAccepted(file, tokens)) rejected.push(refuse(file, 'type'));
    else if (file.size > maxSize) rejected.push(refuse(file, 'size'));
    else {
      const result = validateFile?.(file, { files: [...staying, ...accepted] });
      if (result === false) rejected.push(refuse(file, 'invalid'));
      else if (typeof result === 'string' && result !== '') {
        rejected.push(refuse(file, 'invalid', result));
      } else if (staying.length + accepted.length >= maxFiles)
        rejected.push(refuse(file, 'limit'));
      else {
        accepted.push(file);
        known.add(identityOf(file));
      }
    }
  }
  return { accepted, rejected };
}

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/**
 * A file size for people, in decimal units: 5,000,000 bytes read "5 MB", and
 * below 10 with one decimal, "1.5 kB".
 */
export function formatFileSize(bytes: number, locale?: string): string {
  let size = bytes;
  let unit = 0;
  while (Math.round(size) >= 1000 && unit < UNITS.length - 1) {
    size /= 1000;
    unit++;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: UNITS[unit],
    // The short form of a byte is the word in the singular: "70 byte".
    unitDisplay: unit === 0 ? 'long' : 'short',
    maximumFractionDigits: unit > 0 && size < 10 ? 1 : 0,
  }).format(size);
}

/** The message for refused files: one's own, or how many and the first's. */
export function messageFor(
  rejections: readonly FileRejectionDetails[],
  locale: string,
): string {
  const [first] = rejections;
  if (!first) return '';
  const text = (): string => {
    const { file, reason, maxSize, maxFiles, message } = first;
    if (message !== undefined) return message;
    const name = `"${file.name}"`;
    switch (reason) {
      case 'folder':
        return `${name} is a folder`;
      case 'type':
        return `${name} is not an accepted type`;
      case 'size':
        return `${name} is larger than ${formatFileSize(maxSize, locale)}`;
      case 'invalid':
        return `${name} can't be added`;
      case 'limit':
        if (maxFiles <= 0) return 'No more files can be added';
        return maxFiles === 1
          ? 'You can add only one file'
          : `You can add up to ${maxFiles} files`;
    }
  };
  return rejections.length === 1
    ? text()
    : `${rejections.length} files weren't added: ${text()}`;
}
