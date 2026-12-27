/**
 * TagField, from the approved spec (`./spec.md`): free-form tags,
 * suggestions, a clear button and a create option. A field whose value is a list of short texts, typed
 * one at a time into a text input and shown as TagGroup's tags. It composes
 * Popover and Autocomplete in popup mode, as Combobox does, and TagGroup on
 * the `tagList` part, so the tags are one tab stop that removes its own
 * (Resolved questions 2 and 6). Without `hasSuggestions` Autocomplete has no
 * list (`hasList: false`), so the input is a plain text field with Field's
 * labelling; with it the input is Combobox's combo box, its list
 * Autocomplete's multiple mode in a non-modal popover.
 *
 * - Adding (Adding tags): Enter, a delimiter typed, an `input` event that
 *   inserts a delimiter, a paste of several parts, Tab to the tags and
 *   focus leaving, each through the same checks (split at the delimiters,
 *   trim, an option named, `normalizeTag`, locked, duplicate, `maxTags`,
 *   `validateTag`), so no value holds a delimiter. Accepted values go in
 *   one change, reason `commit`, and their text leaves the input once the
 *   change took (`./answers.ts`), in whatever order and spelling a
 *   controlled value holds them.
 * - Suggestions (Suggestions): a press or Enter toggles an option through
 *   the limit, the list staying open and the highlight on it; Enter on a
 *   picked option with text typed refuses it as a duplicate. Typed text
 *   names an option by its text, then ignoring case and accents, then its
 *   key, then as the filter's only enabled match; unlisted text is refused,
 *   or dropped as focus leaves. While full, the options that aren't values
 *   are disabled. A value keeps its option's text after the option leaves
 *   `items`.
 * - Clearing and creating (Clearing and creating): the `clear` part, a
 *   Button with TextField's presses (`../clear-press.ts`), takes out the
 *   text and every value that isn't locked. The `create` part is a row
 *   after the options (`../autocomplete/create.ts`) that adds the typed
 *   text while it names no option and is no value.
 * - Refusals (Refusals): the first refused text's message is Field's own
 *   error (`showOwnError()`), ahead of the form's, announced on each
 *   attempt, and it fails a Form's submit. Disabling the field or making
 *   it read-only clears it.
 * - Focus (Focus): its own focus within counts the input, the tags, the
 *   button and the popup, with or without a root around them. Leaving adds
 *   the text before Field reports the blur to its form; the window losing
 *   focus, which leaves focus inside, adds nothing. Focus moving to a tag
 *   closes the list.
 * - Removing (Removing tags): TagGroup's keys and remove part ask, and
 *   TagField takes the keys out of its value; focus falls back to the
 *   input once no enabled tag is left (TagGroup's `getFocusFallback`).
 * - The input and the tags (Tag placement, Keyboard): Backspace in the
 *   empty input reaches the last removable tag; inside the wrapper, the
 *   arrows go between the input and the tags, mirrored right to left.
 *   Escape and a printable key on a tag go back to the input.
 * - The input is described by the values and a Backspace hint
 *   (`createDescription`), and a value `validateTag` refuses describes its
 *   tag (`createTextDescriptions`).
 *
 * Its state is the value, the text, the open flag and the refusal shown:
 * bindables and cells, as Combobox's.
 */

import { defaultAccessors } from '../../collections';
import type { ListCollection, ListOption } from '../../collections';
import {
  announce,
  changeOf,
  createDescription,
  createFocusWithin,
  createTextDescriptions,
  isComposing,
  isDevelopmentMode,
  isRtl,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type {
  DomHandlers,
  DomItemPartProps,
  DomPartProps,
  PositionArea,
} from '../../dom';
import { createLeave, passingFocus } from '../../dom/focusable';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import { followRestored } from '../../dom/restored';
import { reportList } from '../../dom/told';
import type {
  ChangeDetails,
  ChangeOptions,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { UNANSWERED } from '../../runtime/change';
import { collectionItems, toKeys } from '../agent';
import { autocomplete } from '../autocomplete/autocomplete';
import type {
  AutocompleteFilter,
  AutocompleteFilterContext,
  AutocompleteFilterMode,
  AutocompletePopupTrigger,
} from '../autocomplete/autocomplete';
import { createCreateOption } from '../autocomplete/create';
import { NO_ITEM_PARTS, button } from '../button/button';
import { clearPress } from '../clear-press';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { keyList } from '../listbox/keys';
import { renderedKeysChange, virtualProps } from '../listbox/virtual-list';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';
import { tagGroup } from '../tag-group/tag-group';
import { answersTo, applyChange } from './answers';
import type { Answer, AskedChange } from './answers';

/** What opens the list besides the button and the arrows (Props). */
export type TagFieldPopoverTrigger = AutocompletePopupTrigger;

/**
 * Whether an option's text matches the typed text, trimmed: Autocomplete's
 * (composition spec).
 */
export type TagFieldFilter = AutocompleteFilter;

/** The collator and language a custom filter matches by (Props). */
export type TagFieldFilterContext = AutocompleteFilterContext;

/** The built-in filters, `contains`, `startsWith` or `fuzzy` (Props). */
export type TagFieldFilterMode = AutocompleteFilterMode;

/** Why typed or pasted text wasn't added (Props). */
export type TagFieldRejectionReason =
  'duplicate' | 'unlisted' | 'disabled' | 'limit' | 'invalid';

/** A refusal: its reason, the refused text as typed, and the limit. */
export interface TagFieldRejection {
  readonly reason: TagFieldRejectionReason;
  readonly text: string;
  readonly maxTags: number;
}

/** The refusal the public state shows, with its message. */
export interface TagFieldShownRejection extends TagFieldRejection {
  readonly message: string;
}

/** One tag, per value, in the public state and `tagsChange` (Public state). */
export interface TagFieldTag {
  readonly key: string;
  readonly textValue: string;
  readonly isDisabled: boolean;
  /** `validateTag`'s message for a value already there, or `null`. */
  readonly error: string | null;
}

/** A tag to add, and the text it was typed as. */
interface AcceptedTag {
  readonly key: string;
  readonly text: string;
}

/** What one attempt to add found (Adding tags, The checks). */
interface Outcome {
  readonly accepted: readonly AcceptedTag[];
  /** Refused texts that stay in the input, in order. */
  readonly refused: readonly TagFieldShownRejection[];
  /** Duplicates, which leave the input. */
  readonly duplicates: readonly TagFieldShownRejection[];
}

/** Where the text an attempt checks comes from (The checks, 2 and 3). */
interface CheckOptions {
  /**
   * Enter, a delimiter typed, Tab to the tags, focus leaving and the
   * agent's `add`: the only enabled option the filter shows names the text
   * too.
   */
  readonly canMatchFiltered?: boolean;
  /** Focus leaving the field: unlisted text is dropped, not refused. */
  readonly isLeaving?: boolean;
  /**
   * The agent's `setValue`: a text that is an option's key is that option,
   * whole, before it is split or read as typed text (Agent bridge).
   */
  readonly isKeyFirst?: boolean;
}

interface CommitOptions extends CheckOptions {
  /** Text refused whole stays exactly as it was typed (Refusals). */
  readonly shouldKeepRefused?: boolean;
  readonly isPasted?: boolean;
}

/** A value's option as its tag remembers it (Suggestions). */
interface PickedOption {
  readonly textValue: string;
  /** The consumer disabled it (`disabledKeys`, `isItemDisabled`). */
  readonly isDisabled: boolean;
}

const defaultOptionCount = (count: number): string =>
  count === 1 ? '1 option available' : `${count} options available`;

const defaultValueDescription = (labels: readonly string[]): string =>
  `Selected: ${labels.join(', ')}.`;
const defaultAddAnnouncement = (labels: readonly string[]): string =>
  `Added ${labels.join(', ')}`;
const defaultRemoveAnnouncement = (labels: readonly string[]): string =>
  `Removed ${labels.join(', ')}`;
const defaultCreateLabel = (text: string): string => `Add "${text}"`;
const defaultRejectionMessage = ({
  reason,
  text,
  maxTags,
}: TagFieldRejection): string => {
  switch (reason) {
    case 'duplicate':
      return `"${text}" is already added`;
    case 'unlisted':
      return `"${text}" is not in the list`;
    case 'disabled':
      return `"${text}" is not available`;
    case 'limit':
      return `You can add up to ${maxTags}`;
    case 'invalid':
      return `"${text}" is not a valid value`;
  }
};

const NO_TAGS: readonly TagFieldTag[] = Object.freeze([]);

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

const isSameKeys = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index]);

const isSameTags = (
  a: readonly TagFieldTag[],
  b: readonly TagFieldTag[],
): boolean =>
  a.length === b.length &&
  a.every((tag, index) => {
    const other = b[index]!;
    return (
      tag.key === other.key &&
      tag.textValue === other.textValue &&
      tag.isDisabled === other.isDisabled &&
      tag.error === other.error
    );
  });

const isSeparator = (char: string, delimiters: readonly string[]) =>
  char === '\n' || char === '\r' || delimiters.includes(char);

/** Text split at every delimiter and line break, the parts in order. */
function splitParts(text: string, delimiters: readonly string[]): string[] {
  const parts: string[] = [];
  let current = '';
  for (const char of text) {
    if (isSeparator(char, delimiters)) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

/** How many delimiters and line breaks `text` holds. */
const countSeparators = (text: string, delimiters: readonly string[]) =>
  [...text].filter((char) => isSeparator(char, delimiters)).length;

/**
 * The text an `input` event put in the input (its `data`, or what was
 * dropped or pasted), `''` for an edit that inserted nothing (a deletion,
 * an undo), and `undefined` where the event doesn't say (one a script
 * made).
 */
function insertedBy(inputEvent: Event): string | undefined {
  const { inputType, data, dataTransfer } = inputEvent as Partial<InputEvent>;
  if (!inputType) return undefined;
  if (!inputType.startsWith('insert')) return '';
  return data ?? dataTransfer?.getData('text/plain') ?? undefined;
}

/** What the input holds after an attempt, and where its caret goes. */
interface TextAfter {
  readonly text: string;
  readonly caret: number;
}

/** A text that goes back in the input. */
type KeptText = Pick<TagFieldShownRejection, 'text'>;

/** A change asked for, while the owner hasn't answered yet (#712, #731). */
interface Ask extends AskedChange {
  added: readonly string[];
  readonly change: ChangeOptions;
  readonly texts: readonly AcceptedTag[];
  /**
   * The start of the text that leaves once they took. What was typed after it
   * is the next tag. `null` once the person typed over it, and for a removal.
   */
  taken: string | null;
  isTypedSince: boolean;
  /** All but the locked ones, whatever the owner calls them by then. */
  readonly isClear: boolean;
  /** Pasted, so its text was never in the input. */
  isPasted: boolean;
  /** The owner's answer, while its text waits for the end of a composed word. */
  answer: Answer | null;
  /** What goes back in the input in its place, after `owner`'s. */
  readonly refused: readonly KeptText[];
  /** What the owner's answer left out. */
  dropped: readonly AcceptedTag[];
  /** The one before, whose text `taken` starts with. */
  readonly owner: Ask | undefined;
  /** Says what took: the added keys that the owner did take. */
  readonly say: (added: readonly string[], unseen?: readonly string[]) => void;
}

/** What a change asks for (`request()`). */
interface AskOptions {
  readonly base: readonly string[];
  readonly added?: readonly AcceptedTag[];
  readonly removed?: readonly string[];
  readonly taken?: string | null;
  readonly refused?: readonly KeptText[];
  readonly owner?: Ask | undefined;
  readonly isPasted?: boolean;
  readonly isClear?: boolean;
  readonly say?: Ask['say'];
}

/** A printable character: one code point, not a space (Keyboard, on a tag). */
const isPrintable = (key: string) => key !== ' ' && [...key].length === 1;

/** Autocomplete's item parts, which TagField renders with suggestions. */
const OPTION_PARTS = [
  'option',
  'optionLabel',
  'optionText',
  'optionDescription',
  'optionExtras',
  'group',
  'groupLabel',
] as const;
type OptionPart = (typeof OPTION_PARTS)[number];
const isOptionPart = (part: string): part is OptionPart =>
  (OPTION_PARTS as readonly string[]).includes(part);

export const tagField = defineBehavior({
  name: 'tag-field',
  parts: [
    'root',
    'label',
    'wrapper',
    'tagList',
    'input',
    'button',
    'clear',
    'popover',
    'arrow',
    'scroller',
    'list',
    'empty',
    'create',
    'description',
    'error',
    'errorText',
    'hiddenSelect',
  ],
  itemParts: [
    // TagGroup's, one set per value.
    'tag',
    'tagCell',
    'tagLabel',
    'tagDescription',
    'tagRemove',
    // Autocomplete's, with suggestions.
    ...OPTION_PARTS,
  ],
  links: [formLink],
  props: {
    // The element adopts an unset `defaultValue` from the `data-key`s of
    // the tags in its markup.
    value: bindable<readonly string[]>([], {
      attribute: false,
      adopt: { items: { item: 'tag', hasText: false } },
    }),
    // Autocomplete's text. The element reads the input's text, as
    // TextField's does.
    inputValue: bindable('', {
      attribute: false,
      event: 'inputChange',
      adopt: { part: 'input', property: 'value' },
    }),
    // With suggestions (Suggestions): Listbox's. The element reads them
    // from its option and group parts while the consumer sets none.
    hasSuggestions: prop(false),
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
    isOpen: bindable(false),
    allowsCustomValue: prop(false),
    popoverTrigger: prop<TagFieldPopoverTrigger>('input'),
    // Autocomplete's: a built-in filter's name, unset for `contains`, or a
    // function; `false` filters nothing (a `null` prop reads as unset).
    filter: prop<TagFieldFilter | TagFieldFilterMode | false | undefined>(
      undefined,
      { type: 'string' },
    ),
    getKeywords: prop<((item: never) => readonly string[]) | undefined>(
      undefined,
      { attribute: false },
    ),
    shouldHighlightFirstMatch: prop(false, {
      attribute: 'highlight-first-match',
    }),
    // Autocomplete's loading (#126).
    isLoading: prop(false),
    loadingDelay: prop(1000),
    shouldFocusWrap: prop(false),
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    buttonLabel: prop('Show suggestions'),
    optionCountAnnouncement: prop<(count: number) => string>(
      defaultOptionCount,
      { attribute: false },
    ),
    // Listbox's: the list's id where it has none of its own.
    listId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'list',
    }),
    // Listbox's virtualization, forwarded to the list.
    ...virtualProps,
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    delimiters: prop<readonly string[]>([','], { type: 'json' }),
    normalizeTag: prop<((text: string) => string) | undefined>(undefined, {
      attribute: false,
    }),
    validateTag: prop<
      ((value: string) => boolean | string | null | undefined) | undefined
    >(undefined, { attribute: false }),
    maxTags: prop(Number.POSITIVE_INFINITY, { type: 'number' }),
    shouldCommitOnBlur: prop(true, { attribute: 'commit-on-blur' }),
    getTagTextValue: prop<((key: string) => string | undefined) | undefined>(
      undefined,
      { attribute: false },
    ),
    tagListLabel: prop('Selected values'),
    valueDescription: prop<(labels: readonly string[]) => string>(
      defaultValueDescription,
      { attribute: false },
    ),
    backspaceDescription: prop('Press Backspace to go to the selected values.'),
    addAnnouncement: prop<(labels: readonly string[]) => string>(
      defaultAddAnnouncement,
      { attribute: false },
    ),
    rejectionMessage: prop<(rejection: TagFieldRejection) => string>(
      defaultRejectionMessage,
      { attribute: false },
    ),
    clearLabel: prop('Clear all'),
    createLabel: prop<(text: string) => string>(defaultCreateLabel, {
      attribute: false,
    }),
    // TagGroup's.
    removeLabel: prop('Remove'),
    removeDescription: prop('Press Delete to remove tag.'),
    removeAnnouncement: prop<(labels: readonly string[]) => string>(
      defaultRemoveAnnouncement,
      { attribute: false },
    ),
    // TagGroup's `listId`: the tag list's id where it has none of its own.
    tagListId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'tagList',
    }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    ...labellingProps('label'),
    ...formFieldProps,
    // The element reads the name from the hidden select's, as Select's.
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenSelect', attribute: 'name' },
    }),
  },
  // The only members of setup()'s result consumers may call (Actions).
  actions: ['open', 'close', 'clear'],
  events: {
    focusChange: event<boolean>(),
    tagsChange: event<readonly TagFieldTag[]>(),
    renderedKeysChange,
  },
  setup(ctx) {
    const { props } = ctx;
    const value = keyList(props.value);
    // The field's own, or its form's, once Autocomplete is composed below.
    const formed: {
      field?: { isDisabled(): boolean; isReadOnly(): boolean };
    } = {};
    const isDisabled = () => formed.field?.isDisabled() ?? props.isDisabled();
    const isReadOnly = () => formed.field?.isReadOnly() ?? props.isReadOnly();
    const canEdit = () => !isDisabled() && !isReadOnly();
    const inputElement = () =>
      partElement(ctx, 'input') as HTMLInputElement | null;
    const tagElement = (key: string) =>
      ctx.itemElement('tag', key) as HTMLElement | null;
    const hiddenSelect = () =>
      partElement(ctx, 'hiddenSelect') as HTMLSelectElement | null;

    // The values, each once: the first of a key given twice counts (Props).
    let warnedTwice = '';
    const values = ctx.memo(
      () => [value.get()] as const,
      (keys): readonly string[] => {
        const unique = [...new Set(keys)];
        if (unique.length === keys.length) return keys;
        if (isDevelopmentMode) {
          const twice = keys.filter((key, index) => keys.indexOf(key) < index);
          const message = twice.map((key) => `"${key}"`).join(', ');
          if (message !== warnedTwice) {
            warnedTwice = message;
            warn(
              `tag-field: value holds ${message} more than once; only the ` +
                'first of each is a value.',
            );
          }
        }
        return unique;
      },
    );
    const lockedKeys = ctx.memo(
      () => [props.disabledKeys()] as const,
      (keys) => new Set(keys),
    );
    const hasSuggestions = () => props.hasSuggestions();
    // Every option, matching or not, once Autocomplete is composed below.
    // What reads it while Autocomplete sets up gets no option.
    const composed: { options?: () => ListCollection<unknown> } = {};
    /** Every option, with suggestions. */
    const options = () => (hasSuggestions() ? composed.options?.() : undefined);
    const optionOf = (key: string) => options()?.get(key);
    /**
     * Whether the consumer disabled an option (`disabledKeys`,
     * `isItemDisabled`), not the limit (The checks, 4).
     */
    const isOptionDisabled = (option: ListOption<unknown>) =>
      lockedKeys().has(option.key) ||
      (
        (props.isItemDisabled() ?? defaultAccessors.isDisabled) as (
          item: unknown,
        ) => boolean
      )(option.item);

    // The options of the values, their texts and whether the consumer
    // disabled them, kept when an option leaves `items` (a server-side
    // filter) until its value goes (Suggestions, UI Kit), so its tag keeps
    // its text and stays locked.
    let remembered: ReadonlyMap<string, PickedOption> = new Map();
    const pickedOptions = ctx.memo(
      () =>
        [values(), options(), lockedKeys(), props.isItemDisabled()] as const,
      (
        keys,
        all,
        _locked,
        _isItemDisabled,
      ): ReadonlyMap<string, PickedOption> => {
        const next = new Map<string, PickedOption>();
        for (const key of keys) {
          const option = all?.get(key);
          const picked = option
            ? {
                textValue:
                  option.textValue || remembered.get(key)?.textValue || '',
                isDisabled: isOptionDisabled(option),
              }
            : remembered.get(key);
          if (picked) next.set(key, picked);
        }
        remembered = next;
        return next;
      },
    );
    /**
     * A tag's text: `getTagTextValue`'s, else its option's, now or
     * remembered, else the key.
     */
    const labelOf = (key: string) =>
      props.getTagTextValue()?.(key) ||
      pickedOptions().get(key)?.textValue ||
      optionOf(key)?.textValue ||
      key;
    /**
     * A value the user can't remove: in `disabledKeys`, or a picked option
     * `isItemDisabled` disables, now or as remembered (Props).
     */
    const isLocked = (key: string) =>
      lockedKeys().has(key) || pickedOptions().get(key)?.isDisabled === true;
    /** An option's key, now or remembered: never marked invalid. */
    const isOptionKey = (key: string) =>
      pickedOptions().has(key) || optionOf(key) !== undefined;

    /** `validateTag`'s message for a value, or `null` when it passes. */
    const errorOf = (key: string): string | null => {
      if (isOptionKey(key)) return null;
      const result = props.validateTag()?.(key);
      if (result === false) {
        return props.rejectionMessage()({
          reason: 'invalid',
          text: key,
          maxTags: props.maxTags(),
        });
      }
      return typeof result === 'string' && result !== '' ? result : null;
    };

    // One per value, kept while nothing a tag shows changes, so a component
    // that renders the tags renders only when they do (Public state).
    let lastTags = NO_TAGS;
    const tags = ctx.memo(
      () =>
        [
          values(),
          lockedKeys(),
          pickedOptions(),
          options(),
          props.getTagTextValue(),
          props.validateTag(),
          props.rejectionMessage(),
          props.maxTags(),
        ] as const,
      // The others are read again inside.
      (keys, ..._shown): readonly TagFieldTag[] => {
        const next = keys.map((key) => ({
          key,
          textValue: labelOf(key),
          isDisabled: isLocked(key),
          error: errorOf(key),
        }));
        if (isSameTags(next, lastTags)) return lastTags;
        lastTags = next;
        return next;
      },
    );
    const tagOf = (key: string) => tags().find((tag) => tag.key === key);
    const isFull = () => values().length >= props.maxTags();

    // Every option's key, read only while full.
    const optionKeys = ctx.memo(
      () => [props.items(), props.getKey(), props.getChildren()] as const,
      (items, getKey, getChildren): readonly string[] => {
        const keyOf = (getKey ?? defaultAccessors.getKey) as (
          item: unknown,
        ) => string;
        const childrenOf = (getChildren ?? defaultAccessors.getChildren) as (
          item: unknown,
        ) => readonly unknown[] | undefined;
        const keys: string[] = [];
        const walk = (list: readonly unknown[]) => {
          for (const item of list) {
            const children = childrenOf(item);
            if (children) walk(children);
            else keys.push(keyOf(item));
          }
        };
        walk(items);
        return keys;
      },
    );
    // The list's disabled keys: while full, every option that isn't a value
    // is disabled too, and the picked ones can still be unpicked
    // (Suggestions, UI SDK's `maxSelected`). The same list while not full,
    // so the options aren't built again on every change.
    const listDisabledKeys = ctx.memo(
      () =>
        [
          props.disabledKeys(),
          hasSuggestions() && isFull() ? optionKeys() : null,
          values(),
        ] as const,
      (own, all, keys): readonly string[] => {
        if (all === null) return own;
        const taken = new Set(keys);
        return [...own, ...all.filter((key) => !taken.has(key))];
      },
    );

    // The refusal shown now (Refusals): a new object for each attempt, so
    // Field announces a repeat.
    const refusal = ctx.state<TagFieldShownRejection | null>(null);

    // The input's descriptions (Descriptions and announcements): the values,
    // and the Backspace hint while a tag can be removed, after a key.
    const valueDescription = createDescription(ctx, {
      part: 'input',
      text: () => {
        const labels = tags().map((tag) => tag.textValue);
        return labels.length > 0 ? props.valueDescription()(labels) : '';
      },
    });
    const backspaceHint = createDescription(ctx, {
      part: 'input',
      text: () =>
        canEdit() && tags().some((tag) => !tag.isDisabled)
          ? props.backspaceDescription()
          : '',
      isKeyboardOnly: () => true,
    });
    // A value `validateTag` refuses describes its tag (Refusals).
    const errorDescriptions = createTextDescriptions(ctx, {
      part: 'tagList',
      texts: () => tags().flatMap((tag) => (tag.error ? [tag.error] : [])),
    });

    /** Whether the tags sit inside the input's box (Tag placement). */
    const isInside = () => {
      const wrapper = partElement(ctx, 'wrapper');
      const list = partElement(ctx, 'tagList');
      return !!wrapper && !!list && wrapper !== list && wrapper.contains(list);
    };

    // Focus within counts the input, the tags, the button and the popup as
    // one, whether or not a root holds them (Focus). Watched before
    // Autocomplete composes Field, so leaving adds the text before Field
    // reports the blur to its form, which then checks the value with it.
    const focusWithin = createFocusWithin(ctx, {
      part: FOCUS_PARTS,
      isDisabled,
      onChange: (isIn, hasStopped) => onFocusChange(isIn, hasStopped),
    });

    // With suggestions, the list in a popover, as Combobox's: before
    // Autocomplete, so the popover is shown before an option scrolls into
    // view, since watchers run in the order they're composed.
    const isOpen = props.isOpen;
    const layer = ctx.use(
      popover,
      passProps(props, ['positionArea', 'positionTryFallbacks'], {
        get isOpen() {
          return hasSuggestions() && isOpen.get();
        },
        onOpenChange: (next: boolean, details: ChangeDetails) =>
          isOpen.set(next, details),
        isNonModal: true,
        shouldFocusOnOpen: false,
        shouldRestoreFocus: false,
        get isDisabled() {
          return isDisabled();
        },
        // The input is Popover's trigger; a press on the button toggles the
        // list through the button, the wrapper around them acts as the
        // input, as in Combobox (#192), and the clear button closes nothing.
        shouldCloseOnInteractOutside: (target: Element) =>
          !['wrapper', 'button', 'clear'].some((part) =>
            partElement(ctx, part)?.contains(target),
          ),
      }),
      {
        parts: {
          trigger: 'input',
          root: 'popover',
          // The box around the input and the button places the popup.
          anchor: 'wrapper',
          title: null,
          description: null,
          close: null,
          triggerLabel: null,
          triggerDescription: null,
          triggerFrame: null,
          triggerExtras: null,
        },
      },
    );

    // Popup mode always: without suggestions there is no list, so nothing
    // opens (Resolved questions 2).
    const search = ctx.use(
      autocomplete,
      passProps(
        props,
        [
          'items',
          'getKey',
          'getTextValue',
          'isItemDisabled',
          'getChildren',
          'filter',
          'getKeywords',
          'shouldHighlightFirstMatch',
          'isLoading',
          'loadingDelay',
          'isDisabled',
          'isReadOnly',
          'isRequired',
          'isInvalid',
          'shouldFocusWrap',
          'locale',
          'buttonLabel',
          'optionCountAnnouncement',
          'inputId',
          'listId',
          'labelElementType',
          'labelledBy',
          'virtualizer',
          'itemSize',
          'shouldMeasureItems',
          'overscan',
          'initialItemCount',
        ],
        {
          get hasList() {
            return hasSuggestions();
          },
          hasPopup: true,
          get disabledKeys() {
            return listDisabledKeys();
          },
          // Autocomplete's multiple mode: Listbox asks to toggle an option,
          // and TagField decides (Suggestions).
          selectionMode: 'multiple' as const,
          get value() {
            return values();
          },
          onValueChange: (next: readonly string[], details: ChangeDetails) =>
            pick(next, details),
          get inputValue() {
            return props.inputValue.get();
          },
          onInputChange: (next: string, details: ChangeDetails) =>
            props.inputValue.set(next, details),
          // Without suggestions the list never opens, so nothing reports
          // closing it, whatever `isOpen` says (Props).
          get isOpen() {
            return hasSuggestions() && isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) => {
            if (hasSuggestions()) isOpen.set(next, details);
          },
          get popupTrigger() {
            return props.popoverTrigger();
          },
          // After Field's description and error (ARIA).
          get describedBy() {
            return references(
              props.describedBy(),
              valueDescription.id(),
              backspaceHint.id(),
            );
          },
          onRenderedKeysChange: (detail: {
            keys: readonly string[];
            sections: readonly string[];
          }) => ctx.emit('renderedKeysChange', detail),
        },
      ),
      { parts: { popup: 'popover' } },
    );
    composed.options = search.api.collection;
    const field = search.api.field.api;
    formed.field = field;
    // Only while the field takes input: one disabled or read-only shows
    // none, and a form doesn't fail on it (Refusals).
    const shownRefusal = () => (canEdit() ? refusal.get() : null);
    field.showOwnError(shownRefusal);
    ctx.watch(canEdit, (isEditable) => {
      if (!isEditable) refusal.set(null);
    });

    const group = ctx.use(
      tagGroup,
      passProps(
        props,
        ['removeLabel', 'removeDescription', 'removeAnnouncement'],
        {
          get items() {
            return tags();
          },
          selectionMode: 'none' as const,
          allowsRemoving: true,
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
          // Inside the box the arrows stop at the ends, where the input is.
          get shouldFocusWrap() {
            return !isInside();
          },
          get listId() {
            return props.tagListId();
          },
          // Typing on a tag belongs to the input (Keyboard).
          allowsTypeahead: false,
          getFocusFallback: inputElement,
          onRemove: (keys: readonly string[], details: ChangeDetails) => {
            removeKeys(keys, details);
          },
        },
      ),
      {
        parts: {
          list: 'tagList',
          root: null,
          label: null,
          description: null,
          error: null,
          empty: null,
        },
      },
    );

    // In a form, the form holds the values as a list (Forms). The keys are
    // kept while the form's value is the same, so reading them changes
    // nothing.
    let fromForm: unknown;
    let asKeys: readonly string[] = [];
    search.api.ownedBy(
      () => props.inputValue.isControlled() || field.hasOwner(),
    );
    field.bindValue({
      value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (next) => {
        if (Object.is(next, fromForm)) return asKeys;
        fromForm = next;
        asKeys = Array.isArray(next) ? (next as readonly string[]) : [];
        return asKeys;
      },
      // Its required message is a text field's: the input is what is empty.
      kind: 'text',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget: inputElement,
      submitControls: () => {
        const element = hiddenSelect();
        return element ? [element] : [];
      },
      // The input holds the text being typed, not the value.
      check: () => null,
      isControlSubmitted: false,
    });

    /** The text on screen. */
    const text = () => search.api.text();
    const setText = (next: string, change: ChangeOptions) => {
      search.api.revertText();
      // Ends an input method's composition, which would bring the text back.
      if (next !== text()) search.api.editing.api.changeText(next, change);
    };

    // The hidden select (Forms): one selected option per value, with the
    // tag's text.
    const syncHidden = (
      element: HTMLSelectElement,
      keys: readonly string[] = values(),
    ) => {
      if (!element.multiple) element.multiple = true;
      const texts = keys.map(labelOf);
      const current = Array.from(element.options);
      const isSame =
        current.length === keys.length &&
        current.every(
          (option, index) =>
            option.value === keys[index] && option.textContent === texts[index],
        );
      if (!isSame) {
        const doc = element.ownerDocument;
        element.replaceChildren(
          ...keys.map((key, index) => {
            const option = doc.createElement('option');
            option.value = key;
            option.textContent = texts[index]!;
            return option;
          }),
        );
      }
      // The attribute too, which a form reset goes back to.
      for (const option of element.options) {
        if (!option.defaultSelected) option.defaultSelected = true;
        if (!option.selected) option.selected = true;
      }
    };
    /**
     * Sets the value with the hidden select already holding it, as a native
     * select does before its `change`; a value that didn't take goes back.
     */
    const setValue = (next: readonly string[], change: ChangeOptions) => {
      const element = hiddenSelect();
      if (element) syncHidden(element, next);
      const isTaken = value.set(next, change);
      if (element && (!isTaken || value.isControlled())) syncHidden(element);
      return isTaken;
    };
    // Values the browser took out again after the start (#583): it
    // knows only the options written at the start.
    const writeHidden = () => {
      const element = hiddenSelect();
      if (element) syncHidden(element);
    };
    const heldKeys = () =>
      Array.from(
        hiddenSelect()?.selectedOptions ?? [],
        (option) => option.value,
      );
    followRestored(ctx, hiddenSelect, {
      held: heldKeys,
      value: values,
      hasOwner: () => field.hasOwner(),
      take: (keys) => {
        const left = values().filter((key) => keys.includes(key));
        if (!canEdit() || left.length === values().length) {
          return writeHidden();
        }
        setValue(
          left,
          changeOf('input', undefined, hiddenSelect() ?? undefined),
        );
      },
      write: writeHidden,
    });

    ctx.watch(tags, () => {
      const element = hiddenSelect();
      if (element) syncHidden(element);
    });
    partEffect(ctx, 'hiddenSelect', (part) => {
      const element = part as HTMLSelectElement;
      syncHidden(element);
      const style = element.style;
      for (const [name, setting] of Object.entries(VISUALLY_HIDDEN)) {
        style.setProperty(name, setting);
      }
      return () => {
        for (const name of Object.keys(VISUALLY_HIDDEN)) {
          style.removeProperty(name);
        }
      };
    });

    const announcePolitely = (message: string) => {
      const doc = inputElement()?.ownerDocument;
      if (message && doc)
        announce(message, { politeness: 'polite', document: doc });
    };
    // With suggestions, what a commit or a pick added or removed is said
    // after the option count that showing every option again announces: a
    // task after the flush, so after the count, which clears the polite
    // region a task after the flush's watcher (Descriptions and
    // announcements). Said first, it would be gone before it was heard.
    const afterCount = new Set<ReturnType<typeof setTimeout>>();
    ctx.effect(() => () => {
      for (const timer of afterCount) clearTimeout(timer);
      afterCount.clear();
    });
    const announceChange = (message: string) => {
      if (!message) return;
      if (!hasSuggestions()) return announcePolitely(message);
      ctx.afterFlush(() => {
        const timer = setTimeout(() => {
          afterCount.delete(timer);
          announcePolitely(message);
        });
        afterCount.add(timer);
      });
    };

    /** A refusal with its message: `own`, else `rejectionMessage`'s. */
    const refusalOf = (
      reason: TagFieldRejectionReason,
      text: string,
      own?: string,
    ): TagFieldShownRejection => {
      const maxTags = props.maxTags();
      return {
        reason,
        text,
        maxTags,
        message: own ?? props.rejectionMessage()({ reason, text, maxTags }),
      };
    };

    /**
     * The option typed text names, with suggestions (The checks, 2): its
     * exact text, then its text ignoring case and accents, then its key,
     * all of `items` counting; then, where `canMatchFiltered`, the only
     * enabled option the filter shows. Where options share the text, an
     * enabled one that isn't `taken` yet comes first, as in Combobox.
     */
    const nameOption = (
      typed: string,
      canMatchFiltered: boolean,
      isTaken: (key: string) => boolean,
    ): ListOption<unknown> | undefined => {
      const all = options();
      if (!all) return undefined;
      const compare = search.api.collator();
      const exact = all.options.filter((option) => option.textValue === typed);
      const loose = all.options.filter(
        (option) => compare.compare(option.textValue, typed) === 0,
      );
      const byKey = all.get(typed);
      const named = [...exact, ...loose, ...(byKey ? [byKey] : [])];
      const isFree = (option: ListOption<unknown>) =>
        !isOptionDisabled(option) && !isTaken(option.key);
      const found =
        named.find(isFree) ??
        named.find((option) => !isOptionDisabled(option)) ??
        named[0];
      if (found || !canMatchFiltered) return found;
      const matches = search.api.matchesFor(typed);
      if (!matches) return undefined;
      const shown = all.options.filter(
        (option) => matches.has(option.key) && !isOptionDisabled(option),
      );
      return shown.length === 1 ? shown[0] : undefined;
    };

    /**
     * The checks, in order, for each part (Adding tags, The checks). Each
     * text is split at the delimiters first, whatever brought it, so no
     * value holds one; with `isKeyFirst`, a text that is an option's key
     * is that option, whole.
     */
    const check = (
      texts: readonly string[],
      current: readonly string[] = values(),
      {
        canMatchFiltered = false,
        isLeaving = false,
        isKeyFirst = false,
      }: CheckOptions = {},
    ): Outcome => {
      const delimiters = props.delimiters();
      const all = options();
      const entries = texts.flatMap(
        (each): { typed: string; option?: ListOption<unknown> }[] => {
          const option = isKeyFirst ? all?.get(each) : undefined;
          if (option) return [{ typed: each, option }];
          return splitParts(each, delimiters).map((part) => ({
            typed: part.trim(),
          }));
        },
      );
      const has = new Set(current);
      const locked = lockedKeys();
      const maxTags = props.maxTags();
      const normalize = props.normalizeTag();
      const validate = props.validateTag();
      const isListed = hasSuggestions() && !props.allowsCustomValue();
      const accepted: AcceptedTag[] = [];
      const refused: TagFieldShownRejection[] = [];
      const duplicates: TagFieldShownRejection[] = [];
      const isTaken = (key: string) =>
        has.has(key) || accepted.some((each) => each.key === key);
      for (const entry of entries) {
        const { typed } = entry;
        if (typed === '') continue;
        const option =
          entry.option ??
          (hasSuggestions()
            ? nameOption(typed, canMatchFiltered, isTaken)
            : undefined);
        let tag: string;
        if (option) {
          // Its key is the value, never normalized or validated.
          tag = option.key;
          if (isOptionDisabled(option) && !has.has(tag)) {
            refused.push(refusalOf('disabled', typed));
            continue;
          }
        } else if (isListed) {
          // Unlisted: refused, or dropped as focus leaves, as Combobox
          // reverts unlisted text.
          if (!isLeaving) refused.push(refusalOf('unlisted', typed));
          continue;
        } else {
          tag = normalize ? normalize(typed) : typed;
          if (tag === '') continue;
          if (locked.has(tag) && !has.has(tag)) {
            refused.push(refusalOf('disabled', typed));
            continue;
          }
        }
        if (isTaken(tag)) {
          duplicates.push(refusalOf('duplicate', typed));
        } else if (current.length + accepted.length >= maxTags) {
          refused.push(refusalOf('limit', typed));
        } else if (option) {
          accepted.push({ key: tag, text: typed });
        } else {
          const result = validate?.(tag);
          if (result === false) refused.push(refusalOf('invalid', typed));
          else if (typeof result === 'string' && result !== '') {
            refused.push(refusalOf('invalid', typed, result));
          } else accepted.push({ key: tag, text: typed });
        }
      }
      return { accepted, refused, duplicates };
    };

    /** Refused texts as they go back in the input (Refusals). */
    const keptText = (refused: readonly KeptText[]) => {
      const [delimiter] = props.delimiters();
      const texts = refused.map((each) => each.text);
      return delimiter === undefined
        ? (texts[0] ?? '')
        : texts.join(`${delimiter} `);
    };

    /**
     * The refused texts back in the input, then `rest` without its leading
     * space, the caret `caretInRest` into the rest.
     */
    const rejoin = (
      refused: readonly KeptText[],
      rest = '',
      caretInRest = 0,
    ): TextAfter => {
      const kept = keptText(refused);
      const trimmed = rest.trimStart();
      const [delimiter = ''] = props.delimiters();
      const separator = kept && trimmed ? `${delimiter} ` : '';
      const restAt = kept.length + separator.length;
      const skipped = rest.length - trimmed.length;
      return {
        text: kept + separator + trimmed,
        caret: restAt + Math.max(0, caretInRest - skipped),
      };
    };

    /**
     * Whether an attempt changed nothing: every part refused, none a
     * duplicate. Its text then stays as it was (Refusals).
     */
    const isRefusedWhole = (outcome: Outcome) =>
      outcome.refused.length > 0 &&
      outcome.accepted.length === 0 &&
      outcome.duplicates.length === 0;

    const read = () => inputElement()?.value ?? text();
    /** The oldest first, so those that are answered come before the others. */
    let asks: readonly Ask[] = [];
    const unanswered = () => asks.filter((each) => each.answer === null);
    /**
     * The values that a new change goes on from: with what was asked for and
     * has no answer yet, for a second after the last. An owner that refuses in
     * silence looks like one that is late, so later only the value counts.
     */
    const askedValues = () => {
      const last = unanswered().at(-1);
      if (last && Date.now() - last.at >= UNANSWERED) {
        // The text of an answered one is still in the input.
        asks = asks.filter((each) => each.answer !== null);
      }
      return unanswered().reduce(
        (keys, ask) =>
          applyChange(ask.isClear ? keys.filter(isLocked) : keys, ask),
        values(),
      );
    };
    /** The one whose text `typed` still starts with. Refused, it is new text. */
    const textOwner = (typed: string) =>
      asks.findLast(
        ({ taken, answer }) =>
          taken !== null &&
          answer?.isTaken !== false &&
          typed.startsWith(taken),
      );
    /** Refused, while a later request that went on from it still waits. */
    const isAskedAgain = ({ answer }: Ask) =>
      answer !== null &&
      unanswered().some(({ requested }) =>
        answer.missing.some((key) => requested.includes(key)),
      );
    /** The text was emptied: what is typed next is no asked tag's. */
    const forgetText = () => {
      for (const ask of asks) ask.taken = null;
    };
    const leftOf = ({ owner, refused, dropped }: Ask): readonly KeptText[] => [
      ...(owner ? leftOf(owner) : []),
      ...refused,
      ...dropped,
    ];

    /** Takes `length` characters from the start of the text, but for `head`. */
    const takeOut = (
      length: number,
      refused: readonly KeptText[],
      change: ChangeOptions,
      head = '',
    ) => {
      const now = read();
      const field = inputElement();
      const caretNow = field?.selectionStart ?? now.length;
      // What is selected of the rest stays so.
      const selected = Math.max(
        0,
        (field?.selectionEnd ?? caretNow) - Math.max(caretNow, length),
      );
      const after = rejoin(refused, now.slice(length), caretNow - length);
      setText(head + after.text, change);
      const caret = head.length + after.caret;
      ctx.afterFlush(() => {
        const input = inputElement();
        if (input && input.ownerDocument.activeElement === input) {
          input.setSelectionRange(caret, caret + selected);
        }
      });
      return head + after.text;
    };

    /**
     * The text of the answered asks that took leaves, but for what the owner
     * left out, and what was typed since stays.
     */
    const settle = () => {
      const done = asks.filter((each) => each.answer !== null);
      asks = asks.filter((each) => each.answer === null || isAskedAgain(each));
      const now = read();
      const last = done.findLast(
        ({ taken, answer, isPasted }) =>
          // A list that was pasted and refused goes in the input now.
          (answer!.isTaken || isPasted) &&
          taken !== null &&
          now.startsWith(taken),
      );
      if (last) {
        const { taken, change, isTypedSince } = last;
        const isUnmatched = search.api.matchesFor(now)?.size === 0;
        const next = takeOut(taken!.length, leftOf(last), change);
        // Those that still wait took theirs from the text as it was.
        for (const each of asks) {
          if (each.taken === null) continue;
          const left = now.length - each.taken.length;
          each.taken =
            each.taken.length < taken!.length
              ? null
              : next.slice(0, Math.max(0, next.length - left));
        }
        // An open list stays open, showing every option (The checks), unless
        // the next tag filters it. One that closed as nothing matched both
        // tags as one text opens again.
        if (!isTypedSince) search.actions.showAll();
        else if (
          isUnmatched &&
          !search.api.isShown() &&
          focusWithin.holdsFocus()
        ) {
          search.api.afterTyping(changeOf('typing'), true);
        }
      }
      // Added and taken out again before the answer: never there to a person.
      const unseen = done.flatMap((each) => each.answer!.unseen ?? []);
      for (const each of done) {
        const { added, answer, say } = each;
        const { isTaken, missing } = answer!;
        const isSeen = (key: string) =>
          !missing.includes(key) && !unseen.includes(key);
        if (isTaken) say(added.filter(isSeen), unseen);
        // Asked for again, only the rest is left to answer.
        each.added = missing;
        each.answer = { isTaken: false, missing };
        each.isPasted = false;
      }
    };

    // Written mid-composition, the text would come back with the whole word. So
    // the text of an answer that comes while the next tag is composed waits for
    // its end.
    let isComposed = false;
    let wordTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => {
      clearTimeout(wordTimer);
      isComposed = false;
    });
    /** The word is done: a task later, after its last `input` in any engine. */
    const endWord = () => {
      clearTimeout(wordTimer);
      wordTimer = setTimeout(() => {
        isComposed = false;
        if (asks.some((each) => each.answer !== null)) ctx.batch(settle);
      });
    };
    /** The oldest unanswered asks got these answers. */
    const take = (answers: readonly Answer[]) => {
      const waiting = unanswered();
      const held = values();
      for (const ask of asks) {
        let answer = answers[waiting.indexOf(ask)];
        if (ask.answer) {
          // Refused before: a tag now, as a later request asked for it again.
          const missing = ask.answer.missing.filter(
            (key) => !held.includes(key),
          );
          if (missing.length === ask.answer.missing.length) continue;
          answer = { isTaken: true, missing };
        }
        if (!answer) continue;
        const { missing } = answer;
        ask.answer = answer;
        ask.dropped = ask.texts.filter(
          ({ key, text: typed }) => typed !== '' && missing.includes(key),
        );
      }
      const isHeld = asks.some((each) => each.answer && each.isTypedSince);
      if (!isComposed || !isHeld) settle();
    };
    ctx.watch(values, (now, before) => {
      const waiting = unanswered();
      if (waiting.length > 0) {
        take(answersTo(waiting, before, now, Date.now()));
      }
    });

    /** Asks for a change, and settles once it took. */
    const request = (
      change: ChangeOptions,
      {
        base,
        added: texts = [],
        removed = [],
        taken = null,
        refused = [],
        owner,
        isPasted = false,
        isClear = false,
        say = () => undefined,
      }: AskOptions,
    ) => {
      const added = texts.map((each) => each.key);
      const requested = applyChange(base, { added, removed });
      let isCanceled = false;
      const isTaken = setValue(requested, {
        ...change,
        cancel() {
          isCanceled = true;
          change.cancel?.();
        },
      });
      if (isCanceled && isPasted && taken !== null) {
        const left = owner ? leftOf(owner) : [];
        takeOut(taken.length, [...left, ...refused, ...texts], change);
      }
      if (isCanceled || !(isTaken || value.isControlled())) return isTaken;
      const ask: Ask = {
        requested,
        added,
        removed,
        at: Date.now(),
        change,
        texts,
        taken,
        isTypedSince: false,
        isPasted,
        isClear,
        answer: null,
        refused,
        dropped: [],
        owner,
        say,
      };
      asks = [...asks, ask];
      if (isTaken) take(unanswered().map(() => ({ isTaken, missing: [] })));
      return isTaken;
    };

    /** Says the tags that took, by their labels as they were asked for. */
    const sayAdded = (
      tags: readonly AcceptedTag[],
      announceTo: (message: string) => void,
    ) => {
      const labels = new Map(tags.map(({ key }) => [key, labelOf(key)]));
      return (added: readonly string[]) => {
        if (added.length > 0) {
          announceTo(
            props.addAnnouncement()(added.map((key) => labels.get(key)!)),
          );
        }
      };
    };
    const sayRemoved = (
      removed: readonly string[],
      announceTo: (message: string) => void,
    ) => {
      const tags = removed.map((key) => ({ key, label: labelOf(key) }));
      return (_added?: readonly string[], unseen: readonly string[] = []) => {
        const labels = tags
          .filter(({ key }) => !unseen.includes(key))
          .map(({ label }) => label);
        if (labels.length > 0) announceTo(props.removeAnnouncement()(labels));
      };
    };

    /**
     * Adds what `partsFrom()` accepts in one change, and shows the first
     * refusal, else the first duplicate. The text up to `end` leaves once it
     * took, but for refused parts. `partsFrom()` gets where the text begins
     * that wasn't asked for yet.
     */
    const commit = (
      typed: string,
      end: number,
      partsFrom: (start: number) => readonly string[],
      change: ChangeOptions,
      {
        shouldKeepRefused = false,
        isPasted = false,
        ...options
      }: CommitOptions = {},
    ): boolean => {
      if (!canEdit()) return false;
      const base = askedValues();
      const owner = textOwner(typed.slice(0, end));
      const start = owner?.taken?.length ?? 0;
      const outcome = check(partsFrom(start), base, options);
      const { accepted, refused, duplicates } = outcome;
      refusal.set(refused[0] ?? duplicates[0] ?? null);
      if (accepted.length === 0) {
        if (!shouldKeepRefused || !isRefusedWhole(outcome)) {
          takeOut(end, refused, change, typed.slice(0, start));
        }
        return false;
      }
      return request(change, {
        base,
        added: accepted,
        taken: typed.slice(0, end),
        refused,
        owner,
        isPasted,
        say: sayAdded(accepted, announceChange),
      });
    };

    /**
     * Enter, Tab to a tag and focus leaving: the whole text, every part of
     * it. Refused parts stay; text refused whole stays as typed. Leaving,
     * unlisted text goes.
     */
    const commitText = (
      change: ChangeOptions,
      { isLeaving = false, canMatchFiltered = true }: CheckOptions = {},
    ): boolean => {
      const typed = read();
      if (typed.trim() === '') return false;
      return commit(
        typed,
        typed.length,
        (start) => [typed.slice(start)],
        change,
        { canMatchFiltered, isLeaving, shouldKeepRefused: true },
      );
    };

    /** A delimiter typed: the text before the caret; the text after stays. */
    const commitBeforeCaret = (
      input: HTMLInputElement,
      change: ChangeOptions,
    ) => {
      const typed = input.value;
      const start = input.selectionStart ?? typed.length;
      const end = input.selectionEnd ?? start;
      const before = typed.slice(0, start);
      if (before.trim() === '') return;
      commit(typed, end, (from) => [typed.slice(from, start)], change, {
        canMatchFiltered: true,
        shouldKeepRefused: true,
      });
    };

    /**
     * Text with a delimiter in one `input` event (autocorrect, an IME
     * commit, a drop): every part before the last delimiter. The rest
     * stays, with the caret where it was in it.
     */
    const commitDelimited = (
      input: HTMLInputElement,
      change: ChangeOptions,
    ) => {
      const delimiters = props.delimiters();
      const typed = input.value;
      const rest = splitParts(typed, delimiters).pop() ?? '';
      if (rest === typed) return;
      commit(
        typed,
        typed.length - rest.length,
        (start) => splitParts(typed.slice(start), delimiters).slice(0, -1),
        change,
      );
    };

    /** Removes values, as a tag's Delete asks (Removing tags). */
    const removeKeys = (keys: readonly string[], change: ChangeOptions) => {
      const base = askedValues();
      const removed = base.filter((key) => keys.includes(key));
      if (removed.length === 0) return false;
      return request(change, { base, removed });
    };

    /**
     * Every value but the locked ones, and the text, in one change
     * (the clear button, `clear()`, the agent's `clear`). The user's and the
     * agent's removals are announced; the consumer's say nothing.
     */
    const clearValues = (change: ChangeOptions, isAnnounced: boolean) => {
      if (!canEdit()) return false;
      forgetText();
      refusal.set(null);
      const base = askedValues();
      const removed = base.filter((key) => !isLocked(key));
      const hadText = text() !== '';
      if (hadText) {
        setText('', change);
        // Emptying the text takes the highlight away (composition spec, The
        // highlight while typing), or Enter would add what nobody chose.
        search.api.highlight(null, false);
      }
      if (removed.length === 0) return hadText;
      request(change, {
        base,
        removed,
        isClear: true,
        say: isAnnounced ? sayRemoved(removed, announceChange) : undefined,
      });
      return true;
    };

    // The clear button (Clearing and creating): there while it has something
    // to clear.
    const canClear = () =>
      canEdit() && (text() !== '' || values().some((key) => !isLocked(key)));
    const clearProps = {
      get isDisabled() {
        return isDisabled();
      },
      shouldPreventFocusOnPress: true,
      shouldExcludeFromTabOrder: true,
      ...clearPress({
        clear: (change) => void clearValues(change, true),
        focusInput: search.api.focusInput,
        shouldFocusOnTouch: false,
      }),
    };
    const clearButton = ctx.use(button, () => clearProps, {
      parts: { root: 'clear', ...NO_ITEM_PARTS },
    });

    // The create option (Clearing and creating): the typed text names no
    // option and isn't a value already.
    const isNewText = ctx.memo(
      () =>
        [
          text().trim(),
          options(),
          values(),
          props.normalizeTag(),
          search.api.collator(),
        ] as const,
      (typed, _options, keys, normalize, _collator) => {
        const tag = normalize && typed ? normalize(typed) : typed;
        return (
          tag !== '' &&
          !keys.includes(tag) &&
          nameOption(typed, false, () => false) === undefined
        );
      },
    );
    const create = createCreateOption(ctx, search.api, {
      isOffered: () =>
        hasSuggestions() &&
        props.allowsCustomValue() &&
        canEdit() &&
        isNewText(),
      shouldFocusWrap: props.shouldFocusWrap,
      onCreate: (createEvent) => {
        commitText(changeOf('commit', createEvent, inputElement()), {
          canMatchFiltered: false,
        });
      },
    });

    /**
     * The agent's `setValue` (Agent bridge): adds the keys that aren't
     * values through the checks, removes the values left out that aren't
     * locked, in one change. A key refused refuses it all.
     */
    const setValues = (keys: readonly string[], change: ChangeOptions) => {
      if (!canEdit()) return false;
      const wanted = new Set(keys);
      const current = askedValues();
      const kept = current.filter((key) => wanted.has(key) || isLocked(key));
      // Each a key: an option's whole, else text split as typed.
      const outcome = check(
        keys.filter((key) => !current.includes(key)),
        kept,
        { isKeyFirst: true },
      );
      if (outcome.refused.length > 0) return false;
      const added = outcome.accepted;
      const removed = current.filter((key) => !kept.includes(key));
      if (added.length === 0 && removed.length === 0) return false;
      const saysRemoved = sayRemoved(removed, announcePolitely);
      const saysAdded = sayAdded(added, announcePolitely);
      const isTaken = request(change, {
        base: current,
        added,
        removed,
        say: (taken) => {
          saysRemoved();
          saysAdded(taken);
        },
      });
      return isTaken || value.isControlled();
    };

    /** The agent's `add`: the text, through Enter's checks and split. */
    const addText = (typed: string, change: ChangeOptions) => {
      if (!canEdit()) return false;
      const base = askedValues();
      const { accepted } = check([typed], base, { canMatchFiltered: true });
      if (accepted.length === 0) return false;
      const isTaken = request(change, {
        base,
        added: accepted,
        say: sayAdded(accepted, announcePolitely),
      });
      return isTaken || value.isControlled();
    };

    /**
     * An option toggled by a press or Enter, as Listbox asks (Suggestions):
     * a picked one is removed unless locked, an unpicked one added within
     * the limit. Once it took, the text leaves the input and the filter
     * shows every option; the list stays open, the highlight on it.
     */
    const pick = (next: readonly string[], change: ChangeOptions) => {
      if (!canEdit()) return;
      const shown = values();
      const current = askedValues();
      const removed = shown.filter(
        (key) => !next.includes(key) && !isLocked(key),
      );
      const kept = current.filter((key) => !removed.includes(key));
      const offered = next.filter(
        (key) => !shown.includes(key) && !kept.includes(key),
      );
      const added = offered.slice(
        0,
        Math.max(0, props.maxTags() - kept.length),
      );
      const over = offered[added.length];
      refusal.set(
        over === undefined ? null : refusalOf('limit', labelOf(over)),
      );
      if (added.length === 0 && removed.length === 0) return;
      const typed = read();
      const owner = textOwner(typed);
      const texts = added.map((key) => ({
        key,
        text: typed.slice(owner?.taken?.length ?? 0).trim(),
      }));
      const saysRemoved = sayRemoved(removed, announceChange);
      const saysAdded = sayAdded(texts, announceChange);
      request(change, {
        base: current,
        added: texts,
        removed,
        taken: typed,
        owner,
        say: (taken) => {
          saysRemoved();
          saysAdded(taken);
        },
      });
    };

    /**
     * Typed text means add (Resolved questions 16): Enter on a picked option
     * while text is typed refuses it as a duplicate, named by the option,
     * and takes the text out, rather than unpicking it.
     */
    const refuseOption = (key: string, change: ChangeOptions) => {
      forgetText();
      refusal.set(refusalOf('duplicate', labelOf(key)));
      setText('', change);
      search.actions.showAll();
    };

    const focusTag = (key: string) => {
      tagElement(key)?.focus();
    };
    /** The last tag that can be removed, rendered (Keyboard, Backspace). */
    const lastRemovable = (): string | null =>
      values().findLast(
        (key) => group.api.canRemove(key) && tagElement(key) !== null,
      ) ?? null;
    /** The last tag that takes focus, rendered (Tag placement). */
    const lastTag = (): string | null => {
      if (isDisabled()) return null;
      const keys = group.api.collection().keys;
      return keys.findLast((key) => tagElement(key) !== null) ?? null;
    };

    // Tab from the input to a tag adds the text; a press on a tag keeps it
    // (Resolved questions 17). The Tab's focus move follows its keydown in
    // the same task.
    let isTabbing = false;
    let tabTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(tabTimer));
    const onInputFocusOut = (focusEvent: FocusEvent) => {
      const next = focusEvent.relatedTarget as Node | null;
      const list = partElement(ctx, 'tagList');
      if (!props.shouldCommitOnBlur()) return;
      if (!isTabbing || !next || !list || next === list) return;
      if (!list.contains(next)) return;
      commitText(changeOf('commit', focusEvent, inputElement()));
    };

    // With suggestions, the keys TagField takes ahead of Autocomplete's
    // (Keyboard): Escape on the open list also clears a refusal, and Enter
    // on a picked option with text typed refuses it instead of unpicking it.
    const onInputKeyDownFirst = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || keyEvent.ctrlKey || keyEvent.metaKey) return;
      if (keyEvent.altKey || !search.api.isShown()) return;
      if (keyEvent.key === 'Escape') {
        if (!keyEvent.shiftKey) refusal.set(null);
        return;
      }
      if (keyEvent.key !== 'Enter' || !canEdit()) return;
      const key = search.api.list.api.focusedKey();
      if (key === null || !values().includes(key)) return;
      if (text().trim() === '') return;
      keyEvent.preventDefault();
      if (keyEvent.repeat) return;
      refuseOption(key, changeOf('commit', keyEvent, inputElement()));
    };

    // The input's keys (Keyboard), after Autocomplete's, which handles none
    // without a list.
    const onInputKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const input = inputElement();
      if (!input) return;
      const { key } = keyEvent;
      if (key === 'Tab') {
        isTabbing = true;
        clearTimeout(tabTimer);
        tabTimer = setTimeout(() => {
          isTabbing = false;
        });
        return;
      }
      if (keyEvent.altKey) return;
      if (key === 'Enter') {
        // Never submits a surrounding form (Open questions 3).
        keyEvent.preventDefault();
        if (!keyEvent.repeat) {
          commitText(changeOf('commit', keyEvent, input));
        }
        return;
      }
      if (props.delimiters().includes(key)) {
        if (isReadOnly()) return;
        keyEvent.preventDefault();
        commitBeforeCaret(input, changeOf('commit', keyEvent, input));
        return;
      }
      switch (key) {
        case 'Backspace': {
          if (input.value !== '' || keyEvent.repeat) return;
          const target = lastRemovable();
          if (target === null) return;
          keyEvent.preventDefault();
          focusTag(target);
          return;
        }
        case 'ArrowLeft':
        case 'ArrowRight': {
          if (keyEvent.shiftKey || !isInside()) return;
          const toTags = isRtl(input) ? 'ArrowRight' : 'ArrowLeft';
          if (key !== toTags) return;
          const isAtStart =
            input.selectionStart === null
              ? input.value === ''
              : input.selectionStart === 0 && input.selectionEnd === 0;
          if (!isAtStart) return;
          const target = lastTag();
          if (target === null) return;
          keyEvent.preventDefault();
          focusTag(target);
          return;
        }
        case 'Escape': {
          if (keyEvent.shiftKey) return;
          if (text() !== '' && !isReadOnly()) {
            keyEvent.preventDefault();
            forgetText();
            setText('', changeOf('clear', keyEvent, input));
            refusal.set(null);
            return;
          }
          if (refusal.get() === null) return;
          keyEvent.preventDefault();
          refusal.set(null);
        }
      }
    };

    // The text before an `input` event, read ahead of Autocomplete's
    // handler, which takes the new text in.
    let textBefore = '';
    const onBeforeInputEvent = () => {
      textBefore = text();
    };
    /**
     * Whether an edit put a delimiter in the text: what it inserted holds
     * one, or, where the event doesn't say, the text holds more than before.
     * Editing text that already holds one (refused parts kept) adds nothing.
     */
    const insertsDelimiter = (inputEvent: Event, typed: string) => {
      const delimiters = props.delimiters();
      const inserted = insertedBy(inputEvent);
      return inserted === undefined
        ? countSeparators(typed, delimiters) >
            countSeparators(textBefore, delimiters)
        : countSeparators(inserted, delimiters) > 0;
    };
    /**
     * Where the text begins that an edit put in: put over an added tag in one
     * go, it is new, also where it starts with the same letters. A phone
     * composes on from the word that is there, which isn't over it.
     */
    const editedFrom = (inputEvent: Event, now: string): number => {
      const { inputType = '' } = inputEvent as Partial<InputEvent>;
      if (inputType.includes('Composition')) return now.length;
      const inserted = insertedBy(inputEvent);
      if (inserted === undefined) {
        return now.startsWith(textBefore) ? textBefore.length : 0;
      }
      return (inputElement()?.selectionStart ?? now.length) - inserted.length;
    };
    let compositionTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(compositionTimer));
    // Edited text clears a refusal; text arriving with a delimiter adds
    // the parts before the last one (Adding tags).
    const onInput = (inputEvent: Event) => {
      const now = read();
      const from = editedFrom(inputEvent, now);
      // WebKit takes a composed word out before it puts the final one in, which
      // decides then. Taken out for good, it leaves no text to take.
      const { inputType } = inputEvent as InputEvent;
      const isPassing = inputType === 'deleteCompositionText';
      for (const each of asks) {
        each.isTypedSince = true;
        const { taken } = each;
        if (taken === null || isPassing) continue;
        if (from < taken.length || !now.startsWith(taken)) each.taken = null;
      }
      if ((inputEvent as InputEvent).isComposing) {
        clearTimeout(wordTimer);
        isComposed = true;
        return;
      }
      const input = inputElement();
      if (!input || !canEdit()) return;
      // The composition's own `input`, where it follows its end.
      clearTimeout(compositionTimer);
      if (insertsDelimiter(inputEvent, input.value)) {
        commitDelimited(input, changeOf('commit', inputEvent, input));
        return;
      }
      refusal.set(null);
    };
    // Some engines send the composition's last `input` before its end, as
    // composing, so its end adds, a task later; others send it after.
    const onCompositionEnd = (compositionEvent: CompositionEvent) => {
      endWord();
      clearTimeout(compositionTimer);
      const delimiters = props.delimiters();
      if (countSeparators(compositionEvent.data ?? '', delimiters) === 0) {
        return;
      }
      compositionTimer = setTimeout(() =>
        ctx.batch(() => {
          const input = inputElement();
          if (!input || !canEdit()) return;
          commitDelimited(input, changeOf('commit', compositionEvent, input));
        }),
      );
    };

    // A paste of several parts adds them all, with the text around the
    // caret; one part is left to the browser (Adding tags).
    const onPaste = (pasteEvent: ClipboardEvent) => {
      if (pasteEvent.defaultPrevented || !canEdit()) return;
      const input = inputElement();
      if (!input) return;
      const delimiters = props.delimiters();
      const pasted = pasteEvent.clipboardData?.getData('text/plain') ?? '';
      const count = splitParts(pasted, delimiters).filter(
        (part) => part.trim() !== '',
      ).length;
      if (count < 2) return;
      pasteEvent.preventDefault();
      const typed = input.value;
      const start = input.selectionStart ?? typed.length;
      const end = input.selectionEnd ?? start;
      const whole = typed.slice(0, start) + pasted + typed.slice(end);
      commit(
        typed,
        typed.length,
        // Pasted over what was asked for already, all of it is new.
        (from) => [whole.slice(from <= start ? from : 0)],
        changeOf('commit', pasteEvent, input),
        { isPasted: true },
      );
    };

    // A press on the tag list around its tags focuses the input, as one on
    // the wrapper does.
    const onTagListMouseDown = (mouseEvent: MouseEvent) => {
      const list = partElement(ctx, 'tagList');
      const input = inputElement();
      if (mouseEvent.button !== 0 || mouseEvent.target !== list) return;
      if (!input || isDisabled()) return;
      mouseEvent.preventDefault();
      input.focus({ preventScroll: true });
    };

    // Focus moving to a tag closes the list and keeps the text (Suggestions):
    // the tags aren't Autocomplete's parts, but a root holds both.
    const onTagListFocusIn = (focusEvent: FocusEvent) => {
      if (hasSuggestions() && isOpen.get()) {
        isOpen.set(false, changeOf('blur', focusEvent));
      }
    };

    // A tag's keys besides TagGroup's (Keyboard, on a tag).
    const onTagKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      const tag = tagElement(key);
      const origin = keyEvent.composedPath?.()[0] ?? keyEvent.target;
      if (!tag || origin !== tag) return;
      if (keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.altKey) return;
      const input = inputElement();
      if (!input || input.disabled) return;
      if (keyEvent.key === 'Escape') {
        keyEvent.preventDefault();
        input.focus();
        return;
      }
      if (keyEvent.key === 'ArrowLeft' || keyEvent.key === 'ArrowRight') {
        if (keyEvent.shiftKey || !isInside()) return;
        const toInput = isRtl(tag) ? 'ArrowLeft' : 'ArrowRight';
        if (keyEvent.key !== toInput || lastTag() !== key) return;
        keyEvent.preventDefault();
        input.focus();
        input.setSelectionRange(0, 0);
        return;
      }
      // Typed where the input's caret is at the end of its text (UI Kit):
      // the browser types the key into the element focused by then.
      if (isPrintable(keyEvent.key)) {
        const end = input.value.length;
        input.focus();
        input.setSelectionRange(end, end);
      }
    };

    // Focus leaving adds the text first, so a form that checks on blur and
    // a button pressed to leave both see it (Focus). The window losing
    // focus adds nothing: it is still inside, on the input or a tag. Nor does
    // focus that only passes as a dialog opens.
    const passing = passingFocus(() => inputElement()?.ownerDocument);
    const leave = createLeave(ctx);
    const onLeave = () => {
      if (text().trim() !== '' && props.shouldCommitOnBlur()) {
        commitText(changeOf('commit', undefined, inputElement()), {
          isLeaving: true,
        });
      }
      // Nothing left in the input, once the text was added: a refused
      // duplicate, which leaves it, doesn't leave an empty field invalid
      // (Refusals).
      if (text().trim() === '' || refusal.get()?.reason === 'duplicate') {
        refusal.set(null);
      }
    };
    const onFocusChange = (isFocusWithin: boolean, hasStopped: boolean) => {
      // Gone from the page with focus: its text stays in the input, since a
      // field that has stopped reports no tag for it.
      if (hasStopped) return ctx.emit('focusChange', isFocusWithin);
      if (isFocusWithin) passing.arrive();
      else if (!passing.isPassing()) {
        leave(inputElement(), focusWithin.holdsFocus, onLeave);
      }
      ctx.emit('focusChange', isFocusWithin);
    };
    // Typed and left before the page hydrated: no blur adds it.
    search.api.onLeft(() => {
      if (props.shouldCommitOnBlur()) {
        commitText(changeOf('commit'), { isLeaving: true });
      }
    });

    // Form reset: the values go back to their default, the text to
    // `defaultInputValue`, and a refusal clears (Forms). Composed with its
    // text given, Autocomplete leaves the text to TagField.
    let initial: readonly string[] | undefined;
    let initialText: string | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= values();
      initialText ??= props.inputValue.get();
      const onReset = (resetEvent: Event) => {
        ctx.batch(() => {
          asks = [];
          refusal.set(null);
          const select = hiddenSelect();
          value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: isSameKeys,
            beforeReport: (next) => {
              if (select) syncHidden(select, next);
            },
          });
          if (select) syncHidden(select);
          // TextInput has dropped its draft, and awaits what was asked before.
          resetAsked(
            props.inputValue,
            { change: changeOf('reset', resetEvent), fallback: initialText },
            search.api.editing.api.noteAsked,
          );
        });
      };
      return followForm(element, { reset: onReset });
    });

    // Each change a tag shows names its keys: its text, its lock, its error.
    ctx.watchItems(tags);
    // A form can lock the field too.
    ctx.watchItems(isReadOnly);
    reportList(ctx, tags, isSameTags, (next) => ctx.emit('tagsChange', next));
    ctx.watchItems(() =>
      tags()
        .map((tag) =>
          tag.error ? (errorDescriptions.id(tag.error) ?? '') : '',
        )
        .join(' '),
    );

    if (isDevelopmentMode) {
      // Once the markup is in, a task later: a custom element's parts and
      // props arrive after it starts.
      const checkOnceLoaded = (check: () => void): (() => void) => {
        const doc = (ctx.env.document ?? globalThis.document) as
          Document | undefined;
        if (doc?.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', check, { once: true });
          return () => doc.removeEventListener('DOMContentLoaded', check);
        }
        const timer = setTimeout(check);
        return () => clearTimeout(timer);
      };
      // The input needs a name, and a caret the arrows read (Props).
      ctx.effect(() =>
        checkOnceLoaded(() => {
          const input = inputElement();
          if (!input) return;
          if (
            !input.hasAttribute('aria-label') &&
            !input.getAttribute('aria-labelledby')
          ) {
            warn(
              'tag-field: the input has no name. Render a label part, or ' +
                'give it labelledBy or an aria-label.',
            );
          }
          if (input.type === 'email' || input.type === 'number') {
            warn(
              `tag-field: an input of type "${input.type}" has no caret ` +
                'position, which Backspace and the arrows read. Use ' +
                'inputmode instead.',
            );
          }
        }),
      );
      // A list shows only with suggestions (Props): checked on start and
      // again as items or a list arrive, a task later, so `hasSuggestions`
      // set just after them counts. Once per instance.
      const isListShowingNothing = () =>
        !props.hasSuggestions() &&
        (props.items().length > 0 || partElement(ctx, 'list') !== null);
      let hasWarnedList = false;
      let cancelListCheck: (() => void) | undefined;
      const checkList = () => {
        cancelListCheck?.();
        cancelListCheck = undefined;
        if (hasWarnedList || !isListShowingNothing()) return;
        cancelListCheck = checkOnceLoaded(() => {
          cancelListCheck = undefined;
          if (hasWarnedList || !isListShowingNothing()) return;
          hasWarnedList = true;
          warn(
            'tag-field: items and a list part show nothing without ' +
              'hasSuggestions. Set hasSuggestions to suggest options.',
          );
        });
      };
      ctx.effect(() => {
        checkList();
        return () => {
          cancelListCheck?.();
          cancelListCheck = undefined;
        };
      });
      ctx.watch(isListShowingNothing, checkList);
    }

    return {
      search,
      group,
      values,
      tags,
      tagOf,
      isFull,
      rejection: () => refusal.get(),
      errorDescriptionId: (error: string) => errorDescriptions.id(error),
      focusWithin,
      inputHandlers: {
        keydown: onInputKeyDown,
        input: onInput,
        compositionend: onCompositionEnd,
        paste: onPaste,
        focusout: onInputFocusOut,
      } satisfies DomHandlers,
      beforeInputHandlers: {
        input: onBeforeInputEvent,
        keydown: onInputKeyDownFirst,
      } satisfies DomHandlers,
      tagListHandlers: {
        mousedown: onTagListMouseDown,
        focusin: onTagListFocusIn,
      } satisfies DomHandlers,
      onTagKeyDown,
      layer,
      clearButton,
      canClear,
      create,
      createLabel: () => props.createLabel()(text().trim()),
      hasSuggestions,
      // As a press on the button opens it; nothing without suggestions
      // (Actions).
      open: () => {
        if (hasSuggestions()) search.actions.open();
      },
      close: () => {
        if (hasSuggestions()) search.actions.close();
      },
      /** Clears the text and every value that isn't locked (Actions). */
      clear: () => {
        clearValues(changeOf('action'), false);
      },
      addText,
      setValues,
      clearValues,
      /** Removes values as a tag's Delete does: the agent's `remove`. */
      remove: (keys: readonly string[], change: ChangeOptions) =>
        group.api.remove(keys, change),
      /** Types the text as a person does: the agent's `setQuery`. */
      setQuery: (typed: string, change: ChangeOptions) => {
        if (!canEdit()) return false;
        refusal.set(null);
        return search.api.type(typed, change);
      },
    };
  },
  expose({ props, api }) {
    const state = api.search.state();
    return {
      value: api.values(),
      inputValue: state.inputValue,
      tags: api.tags(),
      isOpen: state.isOpen,
      isExiting: api.layer.api.isExiting(),
      focusedKey: state.focusedKey,
      isEmpty: state.isEmpty,
      isFiltered: state.isFiltered,
      query: state.query,
      rejection: api.rejection(),
      isFull: api.isFull(),
      isDisabled: state.isDisabled,
      isReadOnly: state.isReadOnly,
      isRequired: props.isRequired(),
      isInvalid: state.isInvalid,
      isErrorShown: state.isErrorShown,
      isFocusWithin: api.focusWithin.isFocusWithin(),
      isFocusVisible: api.focusWithin.isFocusVisible(),
      isVirtualized: state.isVirtualized,
      renderedKeys: state.renderedKeys,
      renderedSections: state.renderedSections,
    };
  },
  connect({ props, ids, api }) {
    const parts = api.search.connect();
    const layerParts = api.layer.connect();
    const groupParts = api.group.connect();
    const state = api.search.state();
    const hasSuggestions = props.hasSuggestions();
    const isEmpty = api.values().length === 0;
    const attrs = {
      'data-open': flag(state.isOpen),
      'data-entering': flag(hasSuggestions && api.layer.api.isEntering()),
      'data-exiting': flag(hasSuggestions && api.layer.api.isExiting()),
      'data-disabled': flag(state.isDisabled),
      'data-readonly': flag(state.isReadOnly),
      'data-required': flag(props.isRequired()),
      'data-invalid': flag(state.isInvalid),
      'data-validating': flag(
        api.search.api.field.api.status() === 'validating',
      ),
      // No option matches: Combobox's meaning, not "no values" (Anatomy).
      'data-empty': flag(hasSuggestions && state.isEmpty),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
      'data-full': flag(api.isFull()),
      'data-loading': flag(hasSuggestions && api.search.api.isLoadingShown()),
    };
    const withState = (part: PartProps): DomPartProps => {
      const own = part as DomPartProps;
      return { ...own, attrs: { ...own.attrs, ...attrs } };
    };
    const input = parts.input as DomPartProps;
    const list = groupParts.list as DomPartProps;
    const wrapper = parts.wrapper as DomPartProps;
    const anchor = layerParts.anchor as DomPartProps;
    const popoverRoot = layerParts.root as DomPartProps;
    const popup = parts.popup as DomPartProps;
    const clear = api.clearButton.connect().root as DomPartProps;
    const create = api.create.connect(api.createLabel);
    return {
      root: withState(parts.root),
      label: withState(parts.label),
      // Autocomplete's wrapper, whose press focuses the input, and
      // Popover's anchor.
      wrapper: withState({
        ...anchor,
        attrs: { ...wrapper.attrs, ...anchor.attrs },
        on: mergeHandlers(anchor.on ?? {}, wrapper.on ?? {}),
      }),
      tagList: {
        ...list,
        attrs: {
          ...list.attrs,
          // TagGroup's own states aren't passed on: `data-empty` is
          // TagField's, below (Anatomy).
          'data-multiple': undefined,
          'aria-label': props.tagListLabel() || undefined,
          // "Selected values Recipients".
          'aria-labelledby': references(
            ids.tagList,
            input.attrs['aria-labelledby'],
          ),
          // A tag is the tab stop; none while there are none.
          tabindex: '-1',
          hidden: flag(isEmpty),
          ...attrs,
        },
        on: mergeHandlers(list.on ?? {}, api.tagListHandlers),
      },
      input: {
        ...input,
        attrs: {
          ...input.attrs,
          // Only while there are no values, so a native form blocks an empty
          // field at the input (Forms).
          required: flag(props.isRequired() && isEmpty),
          ...attrs,
        },
        on: mergeHandlers(
          api.beforeInputHandlers,
          input.on ?? {},
          api.inputHandlers,
        ),
      },
      button: withState(parts.button),
      // Out of the tab order: Escape and Backspace do its work from the
      // keyboard.
      clear: nativelyDisabled(
        withState({
          ...clear,
          attrs: {
            ...clear.attrs,
            id: ids.clear,
            'aria-label': props.clearLabel(),
            // "Clear all Recipients".
            'aria-labelledby': references(
              ids.clear,
              input.attrs['aria-labelledby'],
            ),
            hidden: flag(!api.canClear()),
          },
        }),
        api.search.api.field.api.isNativelyDisabled(),
      ),
      popover: {
        ...popoverRoot,
        attrs: {
          ...popoverRoot.attrs,
          // The list inside is the popup; without a role, Chromium makes the
          // box an unnamed group, as in Combobox.
          role: 'presentation',
          tabindex: undefined,
          'aria-labelledby': undefined,
          'aria-describedby': undefined,
          ...attrs,
        },
        on: popup.on,
      },
      arrow: withState(layerParts.arrow),
      scroller: parts.scroller,
      list: withState(parts.list),
      empty: withState(parts.empty),
      // Its own states win: the field's `data-focus-visible` is no ring here.
      create: { ...create, attrs: { ...attrs, ...create.attrs } },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
      hiddenSelect: {
        attrs: {
          'aria-hidden': 'true',
          tabindex: '-1',
          // `multiple` is set with the options, as Select's. A disabled
          // fieldset disables it itself (Field spec, A disabled fieldset).
          disabled: flag(api.search.api.field.api.isNativelyDisabled()),
          ...api.search.api.field.api.submitAttrs(),
        },
      },
    };
  },
  connectItem({ api }, part, key) {
    if (isOptionPart(part)) return api.search.connectItem(part, key);
    const item = api.group.connectItem(part, key) as DomItemPartProps;
    if (part !== 'tag') return item as ItemPartProps;
    const error = api.tagOf(key)?.error ?? null;
    const base = api.group.api.base();
    const result: DomItemPartProps = {
      ...item,
      attrs: {
        ...item.attrs,
        // Its description, its error, then the removal hint (ARIA).
        'aria-describedby': references(
          api.group.api.isRendered('tagDescription', key)
            ? itemId(base, 'tagDescription', key)
            : undefined,
          error ? api.errorDescriptionId(error) : undefined,
          api.group.api.canRemove(key) ? api.group.api.hintId() : undefined,
        ),
        'data-invalid': flag(error !== null),
      },
      on: mergeHandlers(
        { keydown: (keyEvent) => api.onTagKeyDown(key, keyEvent) },
        item.on ?? {},
      ),
    };
    return result as ItemPartProps;
  },
  // The agent bridge's tag field (Agent bridge): its items are the options,
  // then the values that aren't options, with their tags' texts, and the
  // list isn't closed.
  agent: {
    kind: 'tag-field',
    state: {
      open: (state, api) => (api.hasSuggestions() ? state.isOpen : undefined),
      value: (state) => state.value,
      query: (state) => state.inputValue,
    },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
        isShown: (api) => api.hasSuggestions(),
      },
      add: {
        args: ['text'],
        run: (api, [typed]) => api.addText(String(typed), changeOf('action')),
      },
      remove: {
        args: ['items'],
        run: (api, [keys]) => api.remove(toKeys(keys), changeOf('action')),
      },
      setValue: {
        args: ['items'],
        run: (api, [keys]) => api.setValues(toKeys(keys), changeOf('action')),
      },
      clear: { run: (api) => api.clearValues(changeOf('clear'), true) },
      setQuery: {
        args: ['text'],
        run: (api, [typed]) => api.setQuery(String(typed), changeOf('action')),
      },
    },
    items: (api) => {
      const options = api.hasSuggestions()
        ? collectionItems(api.search.api.collection())
        : [];
      const listed = new Set(options.map((option) => option.value));
      return [
        ...options,
        ...api
          .tags()
          .filter((tag) => !listed.has(tag.key))
          .map((tag) => ({
            value: tag.key,
            label: tag.textValue,
            isDisabled: tag.isDisabled,
          })),
      ];
    },
    isClosed: false,
  },
});

/**
 * The parts focus within counts: the input, the tags, the buttons and the
 * popup (Focus).
 */
const FOCUS_PARTS = [
  'root',
  'wrapper',
  'input',
  'tagList',
  'button',
  'clear',
  'popover',
  'list',
] as const;

/**
 * Hides the `<select>` from sight but not from the browser, as Select's:
 * Safari won't autofill one that is `display: none`.
 */
const VISUALLY_HIDDEN: Readonly<Record<string, string>> = {
  appearance: 'none',
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: '0',
  border: '0',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  'clip-path': 'inset(50%)',
  'white-space': 'nowrap',
};
