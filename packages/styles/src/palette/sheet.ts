/**
 * The tokens an output writes (spec: Outputs, Configuration at run time):
 * the sizes, the palette, and the consumer's tokens over both. `buildCss()`
 * writes them as CSS, the Tasty plugin as global styles.
 */

import { SCHEME_STEPS, tokenProperty } from '../tokens';
import type { Palette } from './create';
import { BASE_TOKENS } from './css';
import { SCHEMES } from './themes';
import type { Scheme } from './themes';

/** A token's value: one for every scheme, or one per scheme. */
export type TokenValue = string | Readonly<Partial<Record<Scheme, string>>>;

/** Tokens by name: `$uni-radius`, `#uni-accent-outline`. */
export type TokenValues = Readonly<Record<string, TokenValue>>;

/**
 * The status themes a page can do without: only toasts of those types use
 * them, and look neutral without one. The rest is the consumer's own use
 * (spec: Resolved questions 14).
 */
export const EXTRA_THEMES = ['success', 'warning', 'note'] as const;

export type ExtraTheme = (typeof EXTRA_THEMES)[number];

export interface TokenSheetOptions {
  /** The colors, or `false` for none. */
  readonly palette: Palette | false;
  /** Tokens over the sizes and the palette. */
  readonly tokens?: TokenValues;
  /** The status themes to keep. Default: all. */
  readonly extraThemes?: readonly ExtraTheme[];
}

export interface TokenSheet {
  /** On `:root`, the same in every scheme. */
  readonly base: Readonly<Record<string, string>>;
  /** One map per scheme; none without a palette or a per-scheme token. */
  readonly palette?: Palette;
}

/**
 * Lays tokens out by scheme. A size, given one value, stays on `:root`; a
 * color, given one value, goes into every scheme's block, or else a forced
 * scheme would keep the palette's; a value per scheme goes into those
 * schemes' blocks. The quiet button's steps go with the palette, and on
 * `:root` without one.
 */
export function tokenSheet(options: TokenSheetOptions): TokenSheet {
  const { palette, tokens = {}, extraThemes = EXTRA_THEMES } = options;
  const dropped = EXTRA_THEMES.filter((theme) => !extraThemes.includes(theme));
  const isKept = (token: string) =>
    !dropped.some((theme) => token.startsWith(`#uni-${theme}-`));
  const base: Record<string, string> = palette
    ? { ...BASE_TOKENS }
    : { ...BASE_TOKENS, ...SCHEME_STEPS.light };
  let schemes: Record<Scheme, Record<string, string>> | undefined = palette
    ? mapSchemes((scheme) => ({
        ...Object.fromEntries(
          Object.entries(palette[scheme]).filter(([token]) => isKept(token)),
        ),
        ...SCHEME_STEPS[scheme],
      }))
    : undefined;
  // Known before any token goes in, so where one goes doesn't hang on the
  // order of the tokens: a block written later would override `:root`.
  const hasSchemes =
    schemes !== undefined ||
    Object.values(tokens).some((value) => typeof value !== 'string');
  for (const [token, value] of Object.entries(tokens)) {
    // Throws on a name that is no token.
    tokenProperty(token);
    // The quiet steps are per scheme, so one value goes into every block.
    const isBase =
      (token.startsWith('$') && !(token in SCHEME_STEPS.light)) || !hasSchemes;
    if (typeof value === 'string' && isBase) {
      base[token] = value;
      continue;
    }
    schemes ??= mapSchemes(() => ({}));
    for (const scheme of SCHEMES) {
      const at = typeof value === 'string' ? value : value[scheme];
      if (at !== undefined) schemes[scheme][token] = at;
    }
  }
  return schemes ? { base, palette: schemes } : { base };
}

function mapSchemes<T>(map: (scheme: Scheme) => T): Record<Scheme, T> {
  return Object.fromEntries(
    SCHEMES.map((scheme) => [scheme, map(scheme)]),
  ) as Record<Scheme, T>;
}
