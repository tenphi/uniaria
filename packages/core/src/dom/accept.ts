/**
 * What an `accept` takes, as HTML's `<input type="file">` reads it: file
 * extensions, types and kinds of types, split at commas, in any case. For
 * FileField's checks and for files dragged over a drop area.
 */

const EXTENSION = /^\.[^\s/]+$/;
const TYPE = /^[^\s/]+\/[^\s/]+$/;

/** The tokens that say something, and those that are neither. */
export function acceptTokens(accept: string | undefined): {
  readonly known: readonly string[];
  readonly unknown: readonly string[];
} {
  const known: string[] = [];
  const unknown: string[] = [];
  for (const each of (accept ?? '').split(',')) {
    const token = each.trim().toLowerCase();
    if (!token) continue;
    const isKnown = token === '*' || EXTENSION.test(token) || TYPE.test(token);
    (isKnown ? known : unknown).push(token);
  }
  return { known, unknown };
}

/** A type without its parameters: `text/csv; charset=utf-8` is `text/csv`. */
const essence = (type: string) => type.split(';')[0]!.trim().toLowerCase();

function takes(token: string, name: string, type: string): boolean {
  if (token === '*' || token === '*/*') return true;
  if (token.startsWith('.')) return name.endsWith(token);
  if (type === '') return false;
  return token.endsWith('/*')
    ? type.startsWith(token.slice(0, -1))
    : type === token;
}

/** Whether the tokens of an `accept` take a file; no tokens take any. */
export function isAccepted(file: File, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = essence(file.type);
  return tokens.some((token) => takes(token, name, type));
}

/**
 * Whether the tokens surely refuse a file of which only the type is known, as
 * during a drag: not one without a type, nor where an extension could take it.
 */
export function isRuledOut(type: string, tokens: readonly string[]): boolean {
  const known = essence(type);
  return (
    known !== '' &&
    tokens.length > 0 &&
    !tokens.some((token) => token.startsWith('.') || takes(token, '', known))
  );
}
