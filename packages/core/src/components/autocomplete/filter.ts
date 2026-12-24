/**
 * What a search field over a list filters by (composition spec, Filtering;
 * Fuzzy filtering): the language it matches in, the built-in filters and a
 * custom one, which items match the text and in what order. Autocomplete and
 * CommandList share it, so typing finds the same things in both.
 *
 * It reads the items and the text it is given and keeps nothing of its own,
 * so it has no idea of a highlight, a selection or a popup.
 */

import {
  canonicalLocale,
  contains,
  createListCollection,
  defaultAccessors,
  fuzzyScore,
  searchCollator,
  startsWith,
} from '../../collections';
import type { ListCollection } from '../../collections';
import {
  isDevelopmentMode,
  localeOf,
  partEffect,
  warn,
  watchLanguage,
} from '../../dom';
import type { InteractionContext } from '../../dom';
import type { SetupContext, PropsSchema, EventsSchema } from '../../runtime';

/**
 * Whether an option matches the typed text, trimmed. `item` is the item as
 * `items` holds it, so a filter can match more than the text, and
 * `context` has the collator and language the default filter uses, so a
 * custom one matches by the same rules (`startsWith(text, query,
 * context.collator)`).
 */
export type AutocompleteFilter = (
  textValue: string,
  inputValue: string,
  item: never,
  context: AutocompleteFilterContext,
) => boolean;

/**
 * The built-in filters: `contains`, the default, keeps the options whose
 * text or keywords contain the typed text, and `startsWith` the ones whose
 * text or a keyword starts with it. `fuzzy` keeps the ones whose text or a
 * keyword holds the typed letters in order, and ranks them best first
 * (`fuzzyScore()`). Case and accents don't count.
 */
export type AutocompleteFilterMode = 'contains' | 'startsWith' | 'fuzzy';

/** What a custom filter gets to match as the default filter does. */
export interface AutocompleteFilterContext {
  /** The default filter's collator: case and accents ignored. */
  readonly collator: Intl.Collator;
  /** The language it filters in: `locale`, else the input's. */
  readonly locale: string;
}

/** Unknown filter names warned about once per page, not per option. */
const warnedFilters = new Set<string>();

/** Options rendered out of the fuzzy filter's order: warned once per page. */
let hasWarnedOrder = false;

/**
 * A keyword's fuzzy score counts a little less than the text's, so the
 * text wins a tie (UI SDK's).
 */
const KEYWORD_WEIGHT = 0.95;

/** Scores sorted best first; `sort` is stable, so ties keep their order. */
const byScore = (
  a: { readonly score: number },
  b: { readonly score: number },
) => b.score - a.score;

type Context = InteractionContext &
  Pick<SetupContext<string, PropsSchema, EventsSchema>, 'memo'>;

/** The props it reads, as Autocomplete and CommandList declare them. */
interface FilterProps {
  items(): readonly unknown[];
  disabledKeys(): readonly string[];
  getKey(): ((item: never) => string) | undefined;
  getTextValue(): ((item: never) => string) | undefined;
  isItemDisabled(): ((item: never) => boolean) | undefined;
  getChildren(): ((item: never) => readonly unknown[] | undefined) | undefined;
  filter(): AutocompleteFilter | AutocompleteFilterMode | false | undefined;
  getKeywords(): ((item: never) => readonly string[]) | undefined;
  locale(): string | undefined;
}

/**
 * The items a text field's text matches: `text` is the text on screen, and
 * it filters while `isFiltering()`. The field is the `input` part, and
 * `name` the component's, for warnings.
 */
export function createItemFilter(
  ctx: Context,
  name: string,
  props: FilterProps,
  text: () => string,
  isFiltering: () => boolean,
) {
  // The filter's language: the prop, else the input's, else the
  // browser's, as NumberField's, followed as the page changes it. The
  // server filters in `en-US`, as NumberField formats.
  const inherited = ctx.state('en-US');
  partEffect(ctx, 'input', (input) => {
    const read = () => inherited.set(localeOf(input) ?? 'en-US');
    read();
    return watchLanguage(input.ownerDocument, () => ctx.batch(read));
  });
  const locale = () => canonicalLocale(props.locale()) ?? inherited.get();
  const collator = ctx.memo(
    () => [locale()] as const,
    (language) => searchCollator(language),
  );

  // Listbox's default accessors, for the whole collection.
  const getKey = () =>
    (props.getKey() ?? defaultAccessors.getKey) as (item: unknown) => string;
  const getChildren = () =>
    (props.getChildren() ?? defaultAccessors.getChildren) as (
      item: unknown,
    ) => readonly unknown[] | undefined;

  // Every option, matching or not.
  const collection = ctx.memo(
    () => [props.items(), props.disabledKeys()] as const,
    (items, disabledKeys): ListCollection<unknown> =>
      createListCollection<unknown>(
        items,
        {
          getKey: getKey(),
          getTextValue: (props.getTextValue() ??
            defaultAccessors.getTextValue) as (item: unknown) => string,
          isDisabled: (props.isItemDisabled() ??
            defaultAccessors.isDisabled) as (item: unknown) => boolean,
          getChildren: getChildren(),
        },
        disabledKeys,
      ),
  );

  /** The built-in filter, or `null` for a function or none. */
  const filterMode = (): AutocompleteFilterMode | null => {
    const filter = props.filter();
    if (typeof filter === 'function' || filter === false) return null;
    if (filter === undefined || filter === 'contains') return 'contains';
    if (filter === 'startsWith') return 'startsWith';
    if (filter === 'fuzzy') return 'fuzzy';
    if (isDevelopmentMode && !warnedFilters.has(String(filter))) {
      warnedFilters.add(String(filter));
      warn(
        `${name}: unknown filter "${String(filter)}". Use ` +
          '"contains", "startsWith", "fuzzy", a function or false; it ' +
          'filters with "contains".',
      );
    }
    return 'contains';
  };
  /**
   * How the built-in filter scores a text, from 0 (no match) to 1, or
   * `null` for a custom one: `contains` and `startsWith` score 1 for a
   * match, `fuzzy` ranks (Fuzzy filtering).
   */
  const builtInScore = ():
    | ((text: string, query: string, compare: Intl.Collator) => number)
    | null => {
    const mode = filterMode();
    if (mode === null) return null;
    if (mode === 'fuzzy') return fuzzyScore;
    const test = mode === 'startsWith' ? startsWith : contains;
    return (text, query, compare) => (test(text, query, compare) ? 1 : 0);
  };
  /**
   * The filter for typed text, as a score from 0 (no match) to 1, or
   * `null` when nothing is filtered.
   */
  const matcher = ():
    ((textValue: string, query: string, item: unknown) => number) | null => {
    const custom = props.filter();
    if (custom === false) return null;
    const compare = collator();
    if (typeof custom === 'function') {
      const context: AutocompleteFilterContext = {
        collator: compare,
        locale: locale(),
      };
      const match = custom as (
        textValue: string,
        query: string,
        item: unknown,
        context: AutocompleteFilterContext,
      ) => boolean;
      return (textValue, query, item) =>
        match(textValue, query, item, context) ? 1 : 0;
    }
    const score = builtInScore()!;
    const keywordsOf = props.getKeywords() as
      ((item: unknown) => readonly string[]) | undefined;
    return (textValue, query, item) => {
      let best = score(textValue, query, compare);
      if (best === 1) return best;
      for (const word of keywordsOf?.(item) ?? []) {
        best = Math.max(best, score(word, query, compare) * KEYWORD_WEIGHT);
      }
      return best;
    };
  };
  /**
   * The keys matching `typed`, each with its score, or `null` for every
   * option.
   */
  const matchesFor = (typed: string): ReadonlyMap<string, number> | null => {
    const match = matcher();
    const query = typed.trim();
    if (!match || query === '') return null;
    const scores = new Map<string, number>();
    for (const option of collection().options) {
      const score = match(option.textValue, query, option.item);
      if (score > 0) scores.set(option.key, score);
    }
    return scores;
  };

  const visible = ctx.memo(
    () =>
      [
        isFiltering(),
        text(),
        collection(),
        props.filter(),
        props.getKeywords(),
        collator(),
      ] as const,
    // The others are read again inside.
    (
      isOn,
      typed,
      _options,
      _filter,
      _keywords,
      _collator,
    ): ReadonlyMap<string, number> | null => (isOn ? matchesFor(typed) : null),
  );
  const isMatch = (key: string) => visible()?.has(key) ?? true;
  /** The text the filter matches now, or `''` while it shows every option. */
  const query = () => (visible() === null ? '' : text().trim());
  /**
   * Whether the matches show best first (Fuzzy filtering): only the fuzzy
   * filter ranks, and only while it narrows the options.
   */
  const isRanked = () => visible() !== null && filterMode() === 'fuzzy';
  /**
   * Whether an option's own text matched (`data-matched` on its
   * `optionText`): not when only a keyword or a custom filter did.
   */
  const isTextMatch = (key: string): boolean => {
    const typed = query();
    const score = builtInScore();
    const option = typed === '' || !score ? undefined : collection().get(key);
    return (
      option !== undefined && score!(option.textValue, typed, collator()) > 0
    );
  };

  /**
   * The items that match, in order: best first while ranked, else as
   * given. A group's score is its best option's, and 0 drops an item.
   */
  const matching = (
    items: readonly unknown[],
    scoreOf: (item: unknown) => number,
  ): readonly unknown[] => {
    const kept = items
      .map((item) => ({ item, score: scoreOf(item) }))
      .filter((entry) => entry.score > 0);
    if (isRanked()) kept.sort(byScore);
    return kept.map((entry) => entry.item);
  };
  const optionScore = (item: unknown) => visible()?.get(getKey()(item)) ?? 0;

  // Listbox shows the matching items: a group keeps its matching options,
  // and goes when it has none. Ranked, the best go first, and a group
  // goes where its best option does.
  const shownItems = ctx.memo(
    () => [props.items(), visible(), props.filter()] as const,
    // The filter decides the ranking, read again inside.
    (items, scores, _filter): readonly unknown[] => {
      if (scores === null) return items;
      const childrenOf = getChildren();
      return matching(items, (item) => {
        const children = childrenOf(item);
        if (!children) return optionScore(item);
        return Math.max(0, ...children.map(optionScore));
      });
    },
  );
  const shownChildren = (item: unknown): readonly unknown[] | undefined => {
    const children = getChildren()(item);
    if (!children || visible() === null) return children;
    return matching(children, optionScore);
  };
  // Development: ranked options rendered out of their list order, as
  // from `items` instead of `renderedKeys`, move the highlight out of
  // document order (Fuzzy filtering). Checked as the keys move it, long
  // after the consumer rendered the rows.
  const checkRankedOrder = (
    keys: readonly string[],
    elementOf: (key: string) => unknown,
  ) => {
    if (!isDevelopmentMode || hasWarnedOrder || !isRanked()) return;
    let previous: Element | null = null;
    for (const key of keys) {
      const element = elementOf(key) as Element | null;
      if (!element) continue;
      if (
        previous &&
        previous.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_PRECEDING
      ) {
        hasWarnedOrder = true;
        warn(
          `${name}: filter "fuzzy" shows the matches best first. ` +
            'Render the options in `renderedKeys` order (and the groups ' +
            'in `renderedSections` order), or the highlight moves out of ' +
            'document order.',
        );
        return;
      }
      previous = element;
    }
  };

  return {
    collator,
    collection,
    matchesFor,
    visible,
    isMatch,
    query,
    isTextMatch,
    shownItems,
    shownChildren,
    checkRankedOrder,
  };
}
