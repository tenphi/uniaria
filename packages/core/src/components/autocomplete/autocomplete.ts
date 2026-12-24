/**
 * Autocomplete, from the composition spec (`../composition.md`): Field,
 * TextInput and Listbox composed. Typing filters the options; the keys move
 * a highlight through them while focus stays in the input
 * (`aria-activedescendant`); Enter or a press chooses one, reported as
 * `action`, and changes nothing else. It is the part of Combobox that isn't
 * about a value or showing the popup, moved here so both share it.
 *
 * Inline, the default, the list is always shown and the filter is on from
 * the start. In popup mode (`hasPopup`), for definitions such as Combobox, it
 * asks to open and close the list and owns the button; its composer shows
 * the list in a popup and decides what settling the text does. Without a
 * list (`hasList: false`), for TagField without suggestions, the input is a
 * plain text field: no combo box attributes, no keys, nothing filters, opens
 * or is announced (TagField spec, Changes outside this spec).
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
  announce,
  changeOf,
  clearAnnouncer,
  createFocusWithin,
  isComposing,
  isDevelopmentMode,
  localeOf,
  watchLanguage,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomItemPartProps, DomPartProps } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type {
  ChangeDetails,
  ChangeOptions,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { collectionItems, listValue, toKeys } from '../agent';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { keyList, keysOf } from '../listbox/keys';
import { listbox, optionTooltipSource } from '../listbox/listbox';
import { renderedKeysChange, virtualProps } from '../listbox/virtual-list';
import { passProps } from '../pass-props';
import { textInput } from '../text-input/text-input';
import { linkOptionTooltip, optionTooltipLink } from '../tooltip/link';

/** What opens the list in popup mode besides the button and the arrows. */
export type AutocompletePopupTrigger = 'input' | 'focus' | 'manual';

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

/** How the list opened, which decides what is highlighted (Focus). */
type Opening =
  'typing' | 'focus' | 'alt' | 'first' | 'last' | 'button' | 'virtual';

/**
 * Whether the filter applies (Filtering): `auto` until the user types or
 * something stops it, which is on inline and off in popup mode.
 */
type Filtering = 'auto' | 'on' | 'off';

/** The wait before `aria-activedescendant` follows typing (React Aria's). */
const ACTIVE_DESCENDANT_DELAY = 500;

/** Elements in the list or the popup that keep their own press. */
const CONTROLS =
  'input, textarea, select, button, a[href], [tabindex], [contenteditable]';

/**
 * Milliseconds a load runs before `data-loading` shows, so a fast answer
 * shows no flicker: UI Kit's `loadingDelay` (#126).
 */
const DEFAULT_LOADING_DELAY = 1000;

/** Elements in the wrapper that keep their own press, as in TextField. */
const WRAPPER_CONTROLS = `${CONTROLS}, label`;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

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

const defaultOptionCount = (count: number): string =>
  count === 1 ? '1 option available' : `${count} options available`;

/** Typing that adds text, which `shouldHighlightFirstMatch` follows. */
const isInsertion = (inputType: string) =>
  inputType === 'insertText' ||
  inputType === 'insertCompositionText' ||
  inputType === 'insertFromComposition';

export const autocomplete = defineBehavior({
  name: 'autocomplete',
  parts: [
    'root',
    'label',
    'wrapper',
    'input',
    'button',
    'popup',
    'scroller',
    'list',
    'empty',
    'description',
    'error',
    'errorText',
  ],
  itemParts: [
    'option',
    'optionLabel',
    'optionText',
    'optionDescription',
    'optionExtras',
    'group',
    'groupLabel',
  ],
  // One tooltip for every option (items spec); the input scrolls its text,
  // so it takes no tooltip of its own.
  links: [optionTooltipLink],
  props: {
    // Listbox's. The element reads them from its option and group parts
    // while the consumer sets none.
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: { items: { item: 'option', section: 'group' } },
    }),
    getKey: prop<((item: never) => string) | undefined>(undefined, {
      attribute: false,
    }),
    getTextValue: prop<((item: never) => string) | undefined>(undefined, {
      attribute: false,
    }),
    isItemDisabled: prop<((item: never) => boolean) | undefined>(undefined, {
      attribute: false,
    }),
    getChildren: prop<
      ((item: never) => readonly unknown[] | undefined) | undefined
    >(undefined, { attribute: false }),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    value: bindable<readonly string[]>([], { attribute: false }),
    selectionMode: prop<'single' | 'multiple'>('single'),
    // The element reads the input's text, as TextField's does.
    inputValue: bindable('', {
      attribute: false,
      event: 'inputChange',
      adopt: { part: 'input', property: 'value' },
    }),
    shouldHighlightFirstMatch: prop(false, {
      attribute: 'highlight-first-match',
    }),
    // Loading (#126): the list is busy at once, `data-loading` waits.
    isLoading: prop(false),
    loadingDelay: prop(DEFAULT_LOADING_DELAY),
    // Popup mode, for definitions that show the list in a popup.
    hasPopup: prop(false, { attribute: false }),
    // `false` makes the input a plain text field, for a composer that shows
    // no list (TagField without suggestions).
    hasList: prop(true, { attribute: false }),
    isOpen: bindable(false, { attribute: false }),
    popupTrigger: prop<AutocompletePopupTrigger>('input', {
      attribute: false,
    }),
    // A built-in filter's name, unset for `contains`, or a function;
    // `false` filters nothing (a `null` prop reads as unset). The element's
    // attribute takes a name.
    filter: prop<
      AutocompleteFilter | AutocompleteFilterMode | false | undefined
    >(undefined, { type: 'string' }),
    // More words a built-in filter matches, as UI SDK's item `keywords`.
    getKeywords: prop<((item: never) => readonly string[]) | undefined>(
      undefined,
      { attribute: false },
    ),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    shouldFocusWrap: prop(false),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    buttonLabel: prop('Show suggestions', { attribute: false }),
    optionCountAnnouncement: prop<(count: number) => string>(
      defaultOptionCount,
      { attribute: false },
    ),
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    // Listbox's: the list's id where it has none of its own.
    listId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'list',
    }),
    ...labellingProps('label'),
    // Listbox's virtualization, forwarded to the list.
    ...virtualProps,
  },
  // The only members of setup()'s result consumers may call (Actions).
  actions: ['open', 'close', 'showAll'],
  events: {
    action: event<string>(),
    focusChange: event<boolean>(),
    renderedKeysChange,
  },
  setup(ctx) {
    const { props } = ctx;
    const value = keyList(props.value);
    const inputValue = props.inputValue;
    const isPopup = () => props.hasPopup();
    const hasList = () => props.hasList();
    /** The list shows: always inline, while open in popup mode; never without one. */
    const isShown = () => hasList() && (!isPopup() || props.isOpen.get());
    const inputElement = () =>
      partElement(ctx, 'input') as HTMLInputElement | null;

    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
    });
    // Its own, or the form's of the field that binds it (Combobox). The
    // controls below take them as getters, since these read Field's.
    const isDisabled = labelling.api.isDisabled;
    const isReadOnly = labelling.api.isReadOnly;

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

    const filtering = ctx.state<Filtering>('auto');
    const isFiltering = () => {
      if (!hasList()) return false;
      const now = filtering.get();
      return now === 'auto' ? !isPopup() : now === 'on';
    };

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
          `autocomplete: unknown filter "${String(filter)}". Use ` +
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

    // The text, IME and the draft on the input. Typing reports through the
    // value; what typing does besides is `onInput` below.
    const editing = ctx.use(
      textInput,
      passProps(props, [], {
        get value() {
          return inputValue.get();
        },
        onValueChange: (typed: string, details: ChangeDetails) => {
          // Text typed before the page hydrated has no `input` event to
          // filter on (`onInput`).
          if (details.reason === 'input') filtering.set('on');
          return inputValue.set(typed, details);
        },
        get isDisabled() {
          return isDisabled();
        },
        get isReadOnly() {
          return isReadOnly();
        },
      }),
      { parts: { root: 'input' } },
    );
    /** The text on screen. */
    // A controlled `null` is the empty text, as in TextField.
    const text = (): string => editing.api.text() ?? '';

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
      ): ReadonlyMap<string, number> | null =>
        isOn ? matchesFor(typed) : null,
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
    // Each option shows whether it is filtered out.
    ctx.watch(visible, () => ctx.invalidateItems());

    // Autocomplete is the input, the button, the popup and the list, which
    // the root holds when it is rendered; it is optional.
    const focusWithin = createFocusWithin(ctx, {
      part: ['root', 'input', 'button', 'popup', 'list'],
      isDisabled,
    });

    const list = ctx.use(
      listbox,
      passProps(
        props,
        [
          'getKey',
          'getTextValue',
          'isItemDisabled',
          'disabledKeys',
          'selectionMode',
          'shouldFocusWrap',
          'listId',
          'virtualizer',
          'itemSize',
          'shouldMeasureItems',
          'overscan',
          'initialItemCount',
        ],
        {
          get items() {
            return shownItems();
          },
          getChildren: shownChildren,
          get value() {
            return value.get();
          },
          onValueChange: (next: readonly string[], details: ChangeDetails) =>
            value.set(next, details),
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
          // Inline, hover highlights on the pointer's moves instead (below).
          get shouldFocusOnHover() {
            return isPopup();
          },
          shouldUseVirtualFocus: true,
          onRenderedKeysChange: (detail: {
            keys: readonly string[];
            sections: readonly string[];
          }) => ctx.emit('renderedKeysChange', detail),
          onAction: (key: string) => ctx.emit('action', key),
        },
      ),
      // Autocomplete's Field labels the input and the list.
      { parts: { root: null, label: null, description: null, error: null } },
    );
    // Development: ranked options rendered out of their list order, as
    // from `items` instead of `renderedKeys`, move the highlight out of
    // document order (Fuzzy filtering). Checked as the keys move it, long
    // after the consumer rendered the rows.
    const checkRankedOrder = () => {
      if (!isDevelopmentMode || hasWarnedOrder || !isRanked()) return;
      let previous: Element | null = null;
      for (const key of list.api.collection().keys) {
        const element = ctx.itemElement('option', key) as Element | null;
        if (!element) continue;
        if (
          previous &&
          previous.compareDocumentPosition(element) &
            Node.DOCUMENT_POSITION_PRECEDING
        ) {
          hasWarnedOrder = true;
          warn(
            'autocomplete: filter "fuzzy" shows the matches best first. ' +
              'Render the options in `renderedKeys` order (and the groups ' +
              'in `renderedSections` order), or the highlight moves out of ' +
              'document order.',
          );
          return;
        }
        previous = element;
      }
    };

    // Driven by the visible highlight; typing in the input closes it.
    linkOptionTooltip(
      ctx,
      optionTooltipSource(ctx, list.api, {
        isVirtual: () => true,
        keyParts: ['input', 'list'],
      }),
    );

    // `aria-activedescendant` waits after typing highlights a match, so a
    // screen reader still reads the typed character.
    const isDescendantHeld = ctx.state(false);
    let descendantTimer: ReturnType<typeof setTimeout> | undefined;
    const releaseDescendant = () => {
      clearTimeout(descendantTimer);
      descendantTimer = undefined;
      isDescendantHeld.set(false);
    };
    ctx.effect(() => releaseDescendant);

    /**
     * Whether typing holds the highlight, and the option it highlighted:
     * none while nothing matches yet.
     */
    let isTypingHeld = false;
    let typedKey: string | null = null;

    /** Highlights an option, or none, by keyboard or not. */
    const highlight = (key: string | null, isKeyboard: boolean) => {
      isTypingHeld = false;
      typedKey = null;
      releaseDescendant();
      list.api.highlight(key, isKeyboard);
    };

    /**
     * The first shown option, in list order, that is selected and enabled,
     * else the first enabled one (The highlight while typing).
     */
    const firstMatch = (): string | null => {
      const options = list.api.collection();
      const selected = new Set(value.get());
      for (const option of options.options) {
        if (selected.has(option.key) && options.isEnabled(option.key)) {
          return option.key;
        }
      }
      return options.first();
    };
    /** Highlights the first match, holding the active descendant on typing. */
    const highlightFirstMatch = (isTyping: boolean) => {
      isTypingHeld = true;
      const key = firstMatch();
      if (key === null) return;
      if (key !== list.api.focusedKey()) {
        list.api.highlight(key, false);
        list.api.reveal(key);
      }
      typedKey = key;
      if (!isTyping) return;
      isDescendantHeld.set(true);
      clearTimeout(descendantTimer);
      descendantTimer = setTimeout(() => {
        descendantTimer = undefined;
        isDescendantHeld.set(false);
      }, ACTIVE_DESCENDANT_DELAY);
    };
    // Hover moving the highlight (Listbox's own in popup mode) ends
    // typing's hold on it and the active descendant's wait; Listbox
    // clearing an option that left doesn't.
    ctx.watch(
      () => list.api.focusedKey(),
      (key) => {
        if (key === null || key === typedKey) return;
        isTypingHeld = false;
        typedKey = null;
        releaseDescendant();
      },
    );
    // Options arriving after a keystroke (a server-side filter) get the
    // first match too, while typing holds the highlight, though the
    // keystroke matched nothing.
    ctx.watch(
      () => list.api.collection(),
      () => {
        if (!isTypingHeld || !props.shouldHighlightFirstMatch()) return;
        if (isShown()) highlightFirstMatch(false);
      },
    );

    let opening: Opening = 'typing';
    const open = (how: Opening, change?: ChangeOptions) => {
      if (!isPopup() || !hasList() || isDisabled() || props.isOpen.get()) {
        return;
      }
      // Opened again after typing that matches nothing, the list shows
      // every option (Filtering).
      if (how !== 'typing' && isFiltering() && visible()?.size === 0) {
        filtering.set('off');
      }
      opening = how;
      props.isOpen.set(true, change);
    };
    const close = (change?: ChangeOptions) => {
      if (isPopup() && props.isOpen.get()) props.isOpen.set(false, change);
    };

    // Watchers run in the order they're composed: a composer that composes
    // its popup first has it shown before an option scrolls into view.
    ctx.watch(
      () => props.isOpen.get(),
      (isNowOpen) => {
        if (!isPopup()) return;
        const how = opening;
        opening = 'typing';
        if (!isNowOpen) {
          highlight(null, false);
          return;
        }
        const options = list.api.collection();
        const key = value.get()[0];
        const selected =
          key !== undefined && options.isEnabled(key) ? key : null;
        switch (how) {
          case 'first':
          case 'virtual':
            highlight(selected ?? options.first(), true);
            return;
          case 'last':
            highlight(selected ?? options.last(), true);
            return;
          case 'button':
            if (selected === null) return;
            highlight(selected, false);
            // Scrolled into view without highlighting it by keyboard.
            list.api.reveal(selected);
            return;
        }
      },
    );

    // Loading (#126): `data-loading` waits for `loadingDelay` and ends with
    // the load, so a fast answer shows no flicker.
    const isLoadingShown = ctx.state(false);
    let loadingTimer: ReturnType<typeof setTimeout> | undefined;
    const followLoading = (isLoading: boolean) => {
      clearTimeout(loadingTimer);
      loadingTimer = undefined;
      if (!isLoading) {
        isLoadingShown.set(false);
        return;
      }
      loadingTimer = setTimeout(
        () => {
          loadingTimer = undefined;
          isLoadingShown.set(true);
        },
        Math.max(0, props.loadingDelay()),
      );
    };
    ctx.effect(() => {
      followLoading(props.isLoading());
      return () => clearTimeout(loadingTimer);
    });
    ctx.watch(() => props.isLoading(), followLoading);

    // The option count, politely (Live announcements): in popup mode when
    // the list opens and when it changes while open; inline whenever it
    // changes while focus is in Autocomplete, never on focus or mount.
    // While loading it waits (`LOADING`), and once the load ends it is
    // said even unchanged, since it answers what was typed (#126). It is
    // said a task later, and a newer value, loading included, replaces it:
    // React and Vue pass the `isLoading` that typing starts in a render
    // after the input event, which has already opened the list, so the
    // count would be the old items'.
    const LOADING = -2;
    let countTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => {
      clearTimeout(countTimer);
      countTimer = undefined;
    });
    ctx.watch(
      () => {
        if (!hasList()) return -1;
        if (props.isLoading()) return LOADING;
        const count = list.api.collection().options.length;
        if (isPopup()) return props.isOpen.get() ? count : -1;
        return focusWithin.isFocusWithin() ? count : -1;
      },
      (count, previous) => {
        clearTimeout(countTimer);
        countTimer = undefined;
        const document = inputElement()?.ownerDocument;
        if (count < 0 || !document) return;
        if (!isPopup() && previous === -1) return;
        countTimer = setTimeout(() => {
          countTimer = undefined;
          clearAnnouncer('polite', document);
          announce(props.optionCountAnnouncement()(count), {
            politeness: 'polite',
            document,
          });
        });
      },
    );

    // Typing, after TextInput took the text (Filtering, Keyboard): every
    // `input` filters and clears the highlight, even when the text is the
    // value already; in popup mode it opens the list on non-blank text.
    const afterTyping = (change: ChangeOptions, isInserting: boolean) => {
      if (!hasList()) return;
      const typed = text();
      filtering.set('on');
      highlight(null, false);
      if (isPopup()) {
        const matches = matchesFor(typed);
        const isEmpty = matches !== null && matches.size === 0;
        // With no empty part, nothing matching closes the list (Filtering),
        // unless the matches are still loading (#126).
        const canShow = !isEmpty || list.api.hasEmpty() || props.isLoading();
        if (props.isOpen.get()) {
          if (!canShow) close(change);
        } else if (
          props.popupTrigger() !== 'manual' &&
          typed.trim() !== '' &&
          canShow
        ) {
          open('typing', change);
        }
      }
      if (props.shouldHighlightFirstMatch() && isShown() && isInserting) {
        highlightFirstMatch(true);
      }
    };
    const onInput = (inputEvent: Event) => {
      afterTyping(
        changeOf('typing', inputEvent),
        isInsertion((inputEvent as InputEvent).inputType ?? ''),
      );
    };
    /**
     * Types `typed` as a person does, filtering and opening the list: the
     * agent bridge's path (agent bridge spec, Runtime changes 3).
     */
    const type = (typed: string, change: ChangeOptions): boolean => {
      if (isDisabled() || isReadOnly()) return false;
      const isTaken = editing.api.setText(typed, change);
      afterTyping(changeOf('typing'), true);
      return isTaken;
    };

    /** Drops typed text a controlled value hasn't caught up with. */
    const revertText = () => editing.api.revert();

    const onInputKeyDown = (keyEvent: KeyboardEvent) => {
      if (!hasList()) return;
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const isNowShown = isShown();
      const options = list.api.collection();
      const current = isNowShown ? list.api.focusedKey() : null;
      switch (keyEvent.key) {
        case 'ArrowDown':
        case 'ArrowUp': {
          const isDown = keyEvent.key === 'ArrowDown';
          if (keyEvent.altKey) {
            // The APG's: Alt+ArrowDown opens, Alt+ArrowUp closes. Inline,
            // nothing opens or closes, and the caret moves.
            if (!isPopup() || isDown === isNowShown) return;
            keyEvent.preventDefault();
            if (isDown) open('alt', changeOf('trigger', keyEvent));
            else close(changeOf('trigger', keyEvent));
            return;
          }
          if (keyEvent.shiftKey) return;
          keyEvent.preventDefault();
          if (!isNowShown) {
            open(isDown ? 'first' : 'last', changeOf('trigger', keyEvent));
            return;
          }
          const wrap = props.shouldFocusWrap();
          const target =
            current === null
              ? isDown
                ? options.first()
                : options.last()
              : isDown
                ? options.next(current, wrap)
                : options.previous(current, wrap);
          if (target !== null) highlight(target, true);
          checkRankedOrder();
          return;
        }
        case 'PageDown':
        case 'PageUp':
          if (current === null || keyEvent.altKey || keyEvent.shiftKey) return;
          keyEvent.preventDefault();
          highlight(
            list.api.pageFrom(current, keyEvent.key === 'PageDown' ? 1 : -1),
            true,
          );
          return;
        case 'Home':
        case 'End':
        case 'ArrowLeft':
        case 'ArrowRight':
          // The caret moves, and the highlight goes (APG, React Aria).
          if (current !== null) highlight(null, false);
          return;
        case 'Enter':
          if (keyEvent.altKey) return;
          if (current !== null) {
            keyEvent.preventDefault();
            if (!keyEvent.repeat) {
              list.api.activate(current, changeOf('option', keyEvent));
            }
          }
          // With nothing highlighted, the composer's, or a form submits.
          return;
        case 'Escape':
          if (keyEvent.shiftKey || keyEvent.altKey) return;
          if (isPopup()) {
            // Closed, the composer's (Combobox reverts the text).
            if (!isNowShown) return;
            keyEvent.preventDefault();
            close(changeOf('escape', keyEvent));
            return;
          }
          // Inline: the text clears, then Escape is the page's, so a dialog
          // around it closes.
          if (text() === '' || isReadOnly()) return;
          keyEvent.preventDefault();
          revertText();
          inputValue.set('', changeOf('clear', keyEvent));
          highlight(null, false);
          return;
      }
    };

    /** Focuses the input without scrolling, unless it has focus. */
    let isFocusingFromPress = false;
    const focusInput = () => {
      const input = inputElement();
      if (!input || input.ownerDocument.activeElement === input) return;
      isFocusingFromPress = true;
      try {
        input.focus({ preventScroll: true });
      } finally {
        isFocusingFromPress = false;
      }
    };

    // The wrapper draws the box around the input, as TextField's: a press
    // on it outside any control focuses the input (#192).
    const onWrapperMouseDown = (mouseEvent: MouseEvent) => {
      const wrapper = partElement(ctx, 'wrapper');
      if (!wrapper || mouseEvent.button !== 0 || isDisabled()) return;
      const control = (mouseEvent.target as Element | null)?.closest(
        WRAPPER_CONTROLS,
      );
      if (control && wrapper.contains(control)) return;
      mouseEvent.preventDefault();
      focusInput();
    };

    const onInputFocus = (focusEvent: FocusEvent) => {
      if (!isPopup() || isFocusingFromPress) return;
      if (props.popupTrigger() === 'focus') {
        open('focus', changeOf('focus', focusEvent));
      }
    };

    // The button never takes focus. A mouse or pen toggles on press start,
    // below; touch and screen readers on release (Pointer and touch).
    const toggle = (how: Opening, event: unknown) => {
      focusInput();
      const change = changeOf('trigger', event);
      if (props.isOpen.get()) close(change);
      else open(how, change);
    };
    const trigger = ctx.use(
      button,
      () => ({
        get isDisabled() {
          return isDisabled();
        },
        shouldPreventFocusOnPress: true,
        shouldExcludeFromTabOrder: true,
        onPress: (pressEvent: { pointerType: string }) => {
          if (pressEvent.pointerType === 'touch') toggle('button', pressEvent);
          else if (pressEvent.pointerType === 'virtual') {
            toggle('virtual', pressEvent);
          }
        },
      }),
      { parts: { root: 'button', ...NO_ITEM_PARTS } },
    );
    const onButtonPointerDown = (pointerEvent: PointerEvent) => {
      if (pointerEvent.button !== 0 || pointerEvent.pointerType === 'touch') {
        return;
      }
      if (isDisabled()) return;
      toggle('button', pointerEvent);
    };

    /**
     * Inline, hover highlights an option only while focus is in, and only
     * as the pointer moves: Chromium sends an option the boundary events of
     * a pointer resting over it whenever the page changes, so a resting
     * pointer would leave an option for Enter to choose after tabbing in
     * (Focus). WebKit sends a resting pointer a move too, after a scroll,
     * which the modality tracker tells apart. A highlight the keys moved
     * stays, as in Listbox.
     */
    const onPointerMove = (pointerEvent: PointerEvent) => {
      if (isPopup() || pointerEvent.pointerType === 'touch') return;
      if (!focusWithin.isFocusWithin() || list.api.isHighlightVisible()) return;
      const target = pointerEvent.target as Element;
      if (modalityTrackerFor(target)?.isRestingMove(pointerEvent)) return;
      const key = list.api.hoveredKey();
      if (key !== null && key !== list.api.focusedKey()) highlight(key, false);
    };

    /**
     * A press in the popup, or inline in the list, the scroller or the
     * empty part, outside a control of its own, keeps focus where it is:
     * those parts count as no control, though the list and the scroller
     * carry a `tabindex`. Inline, a mouse or pen press then moves focus to
     * the input; a touch doesn't, so no virtual keyboard opens (Focus).
     */
    let pressType = 'mouse';
    const onPointerDown = (pointerEvent: PointerEvent) => {
      pressType = pointerEvent.pointerType;
    };
    // A press reaches each of these parts on its path; the innermost acts.
    const handled = new WeakSet<Event>();
    const onMouseDown = (mouseEvent: MouseEvent) => {
      if (handled.has(mouseEvent) || mouseEvent.button !== 0) return;
      handled.add(mouseEvent);
      const target = mouseEvent.target as Element | null;
      if (!target) return;
      // The parts themselves: React and custom elements listen from the
      // root, so `currentTarget` isn't one, and a focusable element around
      // them (a dialog) is no control of theirs.
      const parts = ['list', 'scroller', isPopup() ? 'popup' : 'empty'].map(
        (name) => partElement(ctx, name),
      );
      const control = target.closest<HTMLElement>(CONTROLS);
      if (
        control &&
        !parts.includes(control) &&
        parts.some((part) => part?.contains(control))
      ) {
        return;
      }
      mouseEvent.preventDefault();
      if (!isPopup() && pressType !== 'touch' && !isDisabled()) {
        focusInput();
      }
    };

    // Focus leaving: reported first, so a composer that settles on it acts
    // before the list closes; then in popup mode the list closes, before
    // the press that moved it acts, and inline the highlight clears. The
    // window losing focus leaves the input focused, and changes nothing
    // (Focus).
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
      if (isFocusWithin) return;
      const input = inputElement();
      if (input && input.ownerDocument.activeElement === input) return;
      if (isPopup()) close(changeOf('blur', undefined, inputElement()));
      else highlight(null, false);
    });

    // Form reset: the text goes back to its default, or controlled without
    // one to the text it mounted with, as TextInput's, and the filter to
    // where it starts, while the selection stays, as Listbox's (Who resets
    // a form value). Composed with its text given, the composer resets it.
    let initial: string | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= inputValue.get();
      const form = (element as HTMLInputElement).form;
      if (!form) return;
      const onReset = (resetEvent: Event) => {
        ctx.batch(() => {
          filtering.set('auto');
          inputValue.reset({
            fallback: initial,
            change: changeOf('reset', resetEvent),
          });
        });
      };
      return onFormReset(form, onReset);
    });

    if (isDevelopmentMode) {
      // Inline, the input and the list need a name (Live announcements); a
      // composer of popup mode names its own, and needs a popup part.
      ctx.effect(() => {
        const check = () => {
          // Without a list, the composer names its input.
          if (!hasList()) return;
          if (isPopup()) {
            if (!partElement(ctx, 'popup')) {
              warn(
                'autocomplete: popup mode has no popup part. Map the ' +
                  'element that holds the list to it.',
              );
            }
            return;
          }
          const input = inputElement();
          const listElement = partElement(ctx, 'list');
          const isNamed = (element: Element) =>
            element.hasAttribute('aria-label') ||
            !!element.getAttribute('aria-labelledby');
          if (input && !isNamed(input)) {
            warn(
              'autocomplete: the input has no name. Render a label part, or ' +
                'give it labelledBy or an aria-label.',
            );
          } else if (listElement && !isNamed(listElement)) {
            warn(
              'autocomplete: the list has no name. Render a label part, or ' +
                'give Autocomplete labelledBy.',
            );
          }
        };
        const doc = (ctx.env.document ?? globalThis.document) as
          Document | undefined;
        if (doc?.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', check, { once: true });
          return () => doc.removeEventListener('DOMContentLoaded', check);
        }
        const timer = setTimeout(check);
        return () => clearTimeout(timer);
      });
    }

    return {
      field: labelling,
      editing,
      list,
      trigger,
      text,
      takeLeft: editing.api.takeLeft,
      revertText,
      collection,
      collator,
      isFiltering,
      matchesFor,
      isMatch,
      isShown,
      isFiltered: () => visible() !== null,
      query,
      isTextMatch,
      isDescendantHeld: () => isDescendantHeld.get(),
      isLoadingShown: () => isLoadingShown.get(),
      section: (key: string) => collection().section(key),
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      inputHandlers: {
        input: onInput,
        keydown: onInputKeyDown,
        focus: onInputFocus,
      } satisfies DomHandlers,
      pressHandlers: {
        pointerdown: onPointerDown,
        pointermove: onPointerMove,
        mousedown: onMouseDown,
      } satisfies DomHandlers,
      onButtonPointerDown,
      onWrapperMouseDown,
      // As a press on the button opens it (Actions).
      open: () => open('button'),
      close: () => close(),
      showAll: () => filtering.set('off'),
      hasList,
      type,
      isMultiple: () => props.selectionMode() === 'multiple',
      /**
       * Sets the value at once: the agent bridge's path (agent bridge
       * spec, Runtime changes 3). Refused while disabled or read-only.
       */
      choose: (next: readonly string[], change: ChangeOptions): boolean =>
        isDisabled() || isReadOnly() ? false : value.set(next, change),
    };
  },
  expose({ props, api }) {
    const list = api.list.state();
    const isShown = api.isShown();
    return {
      value: keysOf(props.value.get()),
      inputValue: api.text(),
      isOpen: isShown,
      focusedKey: isShown ? list.focusedKey : null,
      isEmpty: list.isEmpty,
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
      isFiltered: api.isFiltered(),
      query: api.query(),
      isVirtualized: list.isVirtualized,
      renderedKeys: list.renderedKeys,
      renderedSections: list.renderedSections,
    };
  },
  connect({ props, ids, api }) {
    const fieldParts = api.field.connect();
    const listParts = api.list.connect();
    const editing = api.editing.connect().root as DomPartProps;
    const buttonRoot = api.trigger.connect().root as DomPartProps;
    const isPopup = props.hasPopup();
    const hasList = props.hasList();
    const isShown = api.isShown();
    const isDisabled = api.field.api.isDisabled();
    const state = {
      'data-open': flag(isShown),
      'data-disabled': flag(isDisabled),
      'data-readonly': flag(api.field.api.isReadOnly()),
      'data-required': flag(props.isRequired()),
      'data-invalid': flag(api.field.api.isInvalid()),
      'data-validating': flag(api.field.api.status() === 'validating'),
      'data-empty': flag(hasList && api.list.state().isEmpty),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
      'data-loading': flag(api.isLoadingShown()),
    };
    const withState = (part: PartProps): DomPartProps => {
      const own = part as DomPartProps;
      return { ...own, attrs: { ...own.attrs, ...state } };
    };
    /** Inline, the list, the scroller and the empty part take presses. */
    const pressable = (part: DomPartProps): DomPartProps =>
      isPopup
        ? part
        : { ...part, on: mergeHandlers(part.on ?? {}, api.pressHandlers) };
    const control = fieldParts.control;
    const listRoot = listParts.list as DomPartProps;
    const listId = listRoot.attrs.id;
    const highlighted = isShown ? api.list.api.focusedKey() : null;
    // Without a list, a plain text field: the hints are the consumer's.
    const comboboxAttrs = hasList
      ? {
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': String(isShown),
          'aria-controls': listId,
          // Only once the option's element exists: an id that resolves to
          // nothing is non-conforming, and Chromium drops the relation
          // (virtualization spec, ARIA). It waits after typing highlights a
          // match (The highlight while typing).
          'aria-activedescendant':
            highlighted === null ||
            api.isDescendantHeld() ||
            !api.list.api.isRendered('option', highlighted)
              ? undefined
              : itemId(api.list.api.base(), 'option', highlighted),
          autocomplete: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
        }
      : {};
    const input: DomPartProps = {
      ...editing,
      attrs: {
        ...editing.attrs,
        // Autocomplete's state attributes, not TextInput's.
        'data-hovered': undefined,
        'data-focused': undefined,
        ...control.attrs,
        ...comboboxAttrs,
        ...state,
      },
      on: mergeHandlers(editing.on ?? {}, api.inputHandlers),
    };
    // Button's pointer and hover handling; it never has focus for keys.
    const {
      keydown: _keydown,
      keyup: _keyup,
      ...buttonHandlers
    } = buttonRoot.on ?? ({} as DomHandlers);
    const buttonPart: DomPartProps = {
      attrs: {
        ...buttonRoot.attrs,
        id: ids.button,
        'aria-label': props.buttonLabel(),
        // "Show suggestions Fruit", as NumberField's buttons.
        'aria-labelledby': [ids.button, control.attrs['aria-labelledby']]
          .filter(Boolean)
          .join(' '),
        'aria-haspopup': 'listbox',
        'aria-expanded': String(isShown),
        'aria-controls': listId,
        ...state,
      },
      on: mergeHandlers(buttonHandlers, {
        pointerdown: api.onButtonPointerDown,
      }),
    };
    // Inline, the list and the scroller are no tab stop: a scrolling
    // element with no focusable child is one in Firefox and Chromium.
    const tabStop = isPopup ? {} : { tabindex: '-1' };
    const scrollerRoot = listParts.scroller as DomPartProps;
    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    const isNativelyDisabled = api.field.api.isNativelyDisabled();
    return {
      root: withState(fieldParts.root),
      label: withState(fieldParts.label),
      // The box around the input, with the state attributes, as TextField's.
      wrapper: {
        attrs: { ...fieldParts.root.attrs, ...state },
        on: { mousedown: api.onWrapperMouseDown },
      } satisfies DomPartProps,
      input: nativelyDisabled(input, isNativelyDisabled),
      button: nativelyDisabled(buttonPart, isNativelyDisabled),
      popup: {
        attrs: state,
        ...(isPopup ? { on: api.pressHandlers } : {}),
      } satisfies DomPartProps,
      scroller: pressable({
        ...scrollerRoot,
        attrs: { ...scrollerRoot.attrs, ...tabStop },
      }),
      list: pressable({
        ...listRoot,
        attrs: {
          ...listRoot.attrs,
          'aria-labelledby': control.attrs['aria-labelledby'],
          'aria-busy': props.isLoading() ? 'true' : undefined,
          ...tabStop,
          ...state,
        },
      }),
      empty: pressable(withState(listParts.empty)),
      description: withState(fieldParts.description),
      error: withState(fieldParts.error),
      errorText: withState(fieldParts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    // Autocomplete's own: the text a consumer marks the matches in.
    if (part === 'optionText') {
      return { attrs: { 'data-matched': flag(api.isTextMatch(key)) } };
    }
    const item = api.list.connectItem(part, key) as DomItemPartProps;
    const isHidden =
      part === 'group'
        ? api.isFiltered() &&
          !(api.section(key)?.keys.some((each) => api.isMatch(each)) ?? true)
        : part === 'option' && !api.isMatch(key);
    const result: DomItemPartProps = {
      ...item,
      attrs: { ...item.attrs, hidden: flag(isHidden) },
    };
    return result as ItemPartProps;
  },
  // The agent bridge's autocomplete (agent bridge spec, Components): every
  // option is an item, matching what is typed or not.
  agent: {
    kind: 'autocomplete',
    state: {
      open: (state) => state.isOpen,
      value: (state, api) => listValue(state.value, api.isMultiple()),
    },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
      setValue: {
        args: ['item'],
        run: (api, [keys]) => api.choose(toKeys(keys), changeOf('action')),
      },
      clear: { run: (api) => api.choose([], changeOf('clear')) },
    },
    items: (api) => collectionItems(api.collection()),
    isClosed: true,
  },
});
