/**
 * A number's text in the page's language, as Slider, Progress and Meter show
 * it: the `locale` prop's, else the language of the component's root, followed
 * as it changes. The server, which has no page, formats for `en-US`.
 */

import { NumberFormatter } from '@internationalized/number';

import { canonicalLocale } from '../collections';
import { localeOf, partEffect, watchLanguage } from '../dom';
import type { InteractionContext } from '../dom';
import type { SetupContext } from '../runtime';

/** Formatter options as a key that is equal for equal options. */
const optionsKey = (options: Intl.NumberFormatOptions | undefined): string =>
  JSON.stringify(
    Object.entries(options ?? {})
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** The `setup()` context it takes: any definition with a `root` part's. */
export type ValueFormatContext = InteractionContext &
  Pick<SetupContext<string, never, never>, 'memo'>;

export interface ValueFormatOptions {
  readonly locale: () => string | undefined;
  readonly formatOptions: () => Intl.NumberFormatOptions;
  /**
   * Rewrites the options for `step`, such as to show a step's decimals. Pure:
   * it runs again only when the options or the step change.
   */
  readonly forStep?: {
    readonly step: () => number;
    readonly adjust: (
      options: Intl.NumberFormatOptions,
      step: number,
    ) => Intl.NumberFormatOptions;
  };
}

/** The formatter for the value now, the same one until its options change. */
export function createValueFormat(
  ctx: ValueFormatContext,
  { locale, formatOptions, forStep }: ValueFormatOptions,
): () => NumberFormatter {
  const inherited = ctx.state('en-US');
  partEffect(ctx, 'root', (root) => {
    const read = () => inherited.set(localeOf(root) ?? 'en-US');
    read();
    return watchLanguage(root.ownerDocument, () => ctx.batch(read));
  });
  const options = ctx.memo(
    () => [optionsKey(formatOptions()), forStep?.step() ?? 1] as const,
    (key, step): Intl.NumberFormatOptions => {
      const given = Object.fromEntries(
        JSON.parse(key) as [string, unknown][],
      ) as Intl.NumberFormatOptions;
      return forStep ? forStep.adjust(given, step) : given;
    },
  );
  return ctx.memo(
    () => [canonicalLocale(locale()) ?? inherited.get(), options()] as const,
    (tag, current) => new NumberFormatter(tag, current),
  );
}
