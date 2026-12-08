/**
 * TagField, from the approved spec (`./spec.md`), step 1: free-form tags. A
 * field whose value is a list of short texts, typed one at a time into a
 * text input and shown as TagGroup's tags. It composes Autocomplete without
 * a list (`hasList: false`), so the input is a plain text field with
 * Field's labelling, and TagGroup on the `tagList` part, so the tags are
 * one tab stop that removes its own (Resolved questions 2 and 6).
 *
 * - Adding (Adding tags): Enter, a delimiter typed, an `input` event that
 *   inserts a delimiter, a paste of several parts, Tab to the tags and
 *   focus leaving, each through the same checks (split at the delimiters,
 *   trim, `normalizeTag`, locked, duplicate, `maxTags`, `validateTag`), so
 *   no value holds a delimiter. Accepted values go in one change, reason
 *   `commit`, and their text leaves the input once the change took
 *   (`createPendingCommit`), in whatever order a controlled value holds
 *   them.
 * - Refusals (Refusals): the first refused text's message is Field's own
 *   error (`showOwnError()`), ahead of the form's, announced on each
 *   attempt, and it fails a Form's submit. Disabling the field or making
 *   it read-only clears it.
 * - Focus (Focus): its own focus within counts the input and the tags,
 *   with or without a root around them. Leaving adds the text before
 *   Field reports the blur to its form; the window losing focus, which
 *   leaves focus inside, adds nothing.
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
 * Its state is the value, the text and the refusal shown: bindables and
 * cells, as Combobox's.
 */

import {
  announce,
  changeOf,
  createDescription,
  createFocusWithin,
  createTextDescriptions,
  isComposing,
  isDevelopment,
  isRtl,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomPartProps } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import { onFormReset } from '../../dom/form-reset';
import { createPendingCommit } from '../../dom/pending-commit';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { toKeys } from '../agent';
import { autocomplete } from '../autocomplete/autocomplete';
import { formFieldProps, readFormProps } from '../field/binding';
import { labellingProps, validityProps } from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { keyList } from '../listbox/keys';
import { tagGroup } from '../tag-group/tag-group';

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

/** What one attempt to add found (Adding tags, The checks). */
interface Outcome {
  readonly accepted: readonly string[];
  /** Refused texts that stay in the input, in order. */
  readonly refused: readonly TagFieldShownRejection[];
  /** Duplicates, which leave the input. */
  readonly duplicates: readonly TagFieldShownRejection[];
}

const defaultValueDescription = (labels: readonly string[]): string =>
  `Selected: ${labels.join(', ')}.`;
const defaultAddAnnouncement = (labels: readonly string[]): string =>
  `Added ${labels.join(', ')}`;
const defaultRemoveAnnouncement = (labels: readonly string[]): string =>
  `Removed ${labels.join(', ')}`;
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

/**
 * The same values in any order: a controlled consumer may sort what it
 * gets, and the change still took.
 */
const hasSameKeys = (a: readonly string[], b: readonly string[]): boolean => {
  if (a.length !== b.length) return false;
  const keys = new Set(a);
  return b.every((key) => keys.has(key));
};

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
  readonly caret?: number;
}

/** A printable character: one code point, not a space (Keyboard, on a tag). */
const isPrintable = (key: string) => key !== ' ' && [...key].length === 1;

export const tagField = defineBehavior({
  name: 'tag-field',
  parts: [
    'root',
    'label',
    'wrapper',
    'tagList',
    'input',
    'description',
    'error',
    'errorText',
    'hiddenSelect',
  ],
  // TagGroup's, one set per value.
  itemParts: ['tag', 'tagCell', 'tagLabel', 'tagDescription', 'tagRemove'],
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
  actions: ['clear'],
  events: {
    focusChange: event<boolean>(),
    tagsChange: event<readonly TagFieldTag[]>(),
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
        if (isDevelopment()) {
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
    /** A tag's text: `getTagTextValue`'s, else the key. */
    const labelOf = (key: string) => props.getTagTextValue()?.(key) || key;

    /** `validateTag`'s message for a value, or `null` when it passes. */
    const errorOf = (key: string): string | null => {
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
          props.getTagTextValue(),
          props.validateTag(),
          props.rejectionMessage(),
          props.maxTags(),
        ] as const,
      (keys, locked, ..._shown): readonly TagFieldTag[] => {
        const next = keys.map((key) => ({
          key,
          textValue: labelOf(key),
          isDisabled: locked.has(key),
          error: errorOf(key),
        }));
        if (isSameTags(next, lastTags)) return lastTags;
        lastTags = next;
        return next;
      },
    );
    const tagOf = (key: string) => tags().find((tag) => tag.key === key);
    const isFull = () => values().length >= props.maxTags();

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

    // Focus within counts the input and the tags as one, whether or not a
    // root holds them (Focus). Watched before Autocomplete composes Field,
    // so leaving adds the text before Field reports the blur to its form,
    // which then checks the value with it.
    const focusWithin = createFocusWithin(ctx, {
      part: FOCUS_PARTS,
      isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isIn) => onFocusChange(isIn));

    const search = ctx.use(
      autocomplete,
      () => ({
        hasList: false,
        inputValue: props.inputValue.get(),
        onInputChange: (next: string, details: ChangeDetails) =>
          props.inputValue.set(next, details),
        isDisabled: props.isDisabled(),
        isReadOnly: props.isReadOnly(),
        isRequired: props.isRequired(),
        isInvalid: props.isInvalid(),
        inputId: props.inputId(),
        labelElementType: props.labelElementType(),
        labelledBy: props.labelledBy(),
        // After Field's description and error (ARIA).
        describedBy: references(
          props.describedBy(),
          valueDescription.id(),
          backspaceHint.id(),
        ),
      }),
      {
        parts: {
          button: null,
          popup: null,
          scroller: null,
          list: null,
          empty: null,
        },
      },
    );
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
      () => ({
        items: tags(),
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
        removeLabel: props.removeLabel(),
        removeDescription: props.removeDescription(),
        removeAnnouncement: props.removeAnnouncement(),
        listId: props.tagListId(),
        // Typing on a tag belongs to the input (Keyboard).
        allowsTypeahead: false,
        getFocusFallback: inputElement,
        onRemove: (keys: readonly string[], details: ChangeDetails) => {
          removeKeys(keys, details);
        },
      }),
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
    const setText = (next: string, change?: ChangeOptions) => {
      search.api.revertText();
      if (next !== text()) props.inputValue.set(next, change);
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

    // A change asked for commits once it took: at once uncontrolled, once
    // the value arrives controlled (Adding tags).
    const pending = createPendingCommit(ctx, {
      read: values,
      isSame: hasSameKeys,
    });
    const announcePolitely = (message: string) => {
      const doc = inputElement()?.ownerDocument;
      if (message && doc)
        announce(message, { politeness: 'polite', document: doc });
    };

    /**
     * The checks, in order, for each part (Adding tags, The checks). Each
     * text is split at the delimiters first, whatever brought it, so no
     * value holds one.
     */
    const check = (
      texts: readonly string[],
      current: readonly string[] = values(),
    ): Outcome => {
      const delimiters = props.delimiters();
      const parts = texts.flatMap((each) => splitParts(each, delimiters));
      const has = new Set(current);
      const locked = lockedKeys();
      const maxTags = props.maxTags();
      const normalize = props.normalizeTag();
      const validate = props.validateTag();
      const message = props.rejectionMessage();
      const accepted: string[] = [];
      const refused: TagFieldShownRejection[] = [];
      const duplicates: TagFieldShownRejection[] = [];
      const refuse = (
        reason: TagFieldRejectionReason,
        text: string,
        own?: string,
      ): TagFieldShownRejection => ({
        reason,
        text,
        maxTags,
        message: own ?? message({ reason, text, maxTags }),
      });
      for (const part of parts) {
        const typed = part.trim();
        if (typed === '') continue;
        const tag = normalize ? normalize(typed) : typed;
        if (tag === '') continue;
        if (locked.has(tag) && !has.has(tag)) {
          refused.push(refuse('disabled', typed));
        } else if (has.has(tag) || accepted.includes(tag)) {
          duplicates.push(refuse('duplicate', typed));
        } else if (current.length + accepted.length >= maxTags) {
          refused.push(refuse('limit', typed));
        } else {
          const result = validate?.(tag);
          if (result === false) refused.push(refuse('invalid', typed));
          else if (typeof result === 'string' && result !== '') {
            refused.push(refuse('invalid', typed, result));
          } else accepted.push(tag);
        }
      }
      return { accepted, refused, duplicates };
    };

    /** Refused texts as they go back in the input (Refusals). */
    const keptText = (refused: readonly TagFieldShownRejection[]) => {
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
      refused: readonly TagFieldShownRejection[],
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

    /**
     * Adds what `parts` accept in one change, then puts `textFor()`'s text
     * in the input once it took (`null` leaves the text as it is), and
     * shows the first refusal, else the first duplicate.
     */
    const commit = (
      parts: readonly string[],
      change: ChangeOptions,
      textFor: (outcome: Outcome) => TextAfter | null,
    ): boolean => {
      if (!canEdit()) return false;
      pending.clear();
      const outcome = check(parts);
      const next = textFor(outcome);
      const writeText = () => {
        if (next === null) return;
        setText(next.text, change);
        const { caret } = next;
        if (caret === undefined) return;
        ctx.afterFlush(() => {
          const input = inputElement();
          if (input && input.ownerDocument.activeElement === input) {
            input.setSelectionRange(caret, caret);
          }
        });
      };
      refusal.set(outcome.refused[0] ?? outcome.duplicates[0] ?? null);
      if (outcome.accepted.length === 0) {
        writeText();
        return false;
      }
      const requested = [...values(), ...outcome.accepted];
      const labels = outcome.accepted.map(labelOf);
      const isTaken = setValue(requested, change);
      pending.after(requested, isTaken, value.isControlled(), () => {
        writeText();
        announcePolitely(props.addAnnouncement()(labels));
      });
      return isTaken;
    };

    /**
     * Enter, Tab to a tag and focus leaving: the whole text, every part of
     * it. Refused parts stay; text refused whole stays as typed.
     */
    const commitText = (change: ChangeOptions): boolean => {
      const typed = inputElement()?.value ?? text();
      if (typed.trim() === '') return false;
      return commit([typed], change, (outcome) =>
        isRefusedWhole(outcome) ? null : rejoin(outcome.refused),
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
      const after = typed.slice(end);
      commit([before], change, (outcome) =>
        isRefusedWhole(outcome) ? null : rejoin(outcome.refused, after),
      );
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
      const parts = splitParts(typed, delimiters);
      const rest = parts.pop() ?? '';
      if (parts.length === 0) return;
      const caret = input.selectionStart ?? typed.length;
      const restStart = typed.length - rest.length;
      commit(parts, change, (outcome) =>
        rejoin(outcome.refused, rest, caret - restStart),
      );
    };

    /** Removes values, as a tag's Delete asks (Removing tags). */
    const removeKeys = (keys: readonly string[], change: ChangeOptions) => {
      const removed = new Set(keys);
      const current = values();
      const next = current.filter((key) => !removed.has(key));
      if (next.length === current.length) return false;
      pending.clear();
      return setValue(next, change);
    };

    /**
     * Every value but the locked ones, and the text, in one change
     * (`clear()`, the agent's `clear`). The agent's removals are announced;
     * the consumer's say nothing.
     */
    const clearValues = (change: ChangeOptions, isAnnounced: boolean) => {
      if (!canEdit()) return false;
      pending.clear();
      refusal.set(null);
      const locked = lockedKeys();
      const current = values();
      const next = current.filter((key) => locked.has(key));
      const labels = current.filter((key) => !locked.has(key)).map(labelOf);
      const hadText = text() !== '';
      if (hadText) setText('', change);
      if (next.length === current.length) return hadText;
      const isTaken = setValue(next, change);
      if (isAnnounced) {
        pending.after(next, isTaken, value.isControlled(), () =>
          announcePolitely(props.removeAnnouncement()(labels)),
        );
      }
      return true;
    };

    /**
     * The agent's `setValue` (Agent bridge): adds the keys that aren't
     * values through the checks, removes the values left out that aren't
     * locked, in one change. A key refused refuses it all.
     */
    const setValues = (keys: readonly string[], change: ChangeOptions) => {
      if (!canEdit()) return false;
      const wanted = new Set(keys);
      const locked = lockedKeys();
      const current = values();
      const kept = current.filter((key) => wanted.has(key) || locked.has(key));
      const outcome = check(
        keys.filter((key) => !current.includes(key)),
        kept,
      );
      if (outcome.refused.length > 0) return false;
      const next = [...kept, ...outcome.accepted];
      if (isSameKeys(next, current)) return false;
      pending.clear();
      const removed = current.filter((key) => !kept.includes(key)).map(labelOf);
      const added = outcome.accepted.map(labelOf);
      const isTaken = setValue(next, change);
      pending.after(next, isTaken, value.isControlled(), () => {
        if (removed.length > 0) {
          announcePolitely(props.removeAnnouncement()(removed));
        }
        if (added.length > 0) announcePolitely(props.addAnnouncement()(added));
      });
      return isTaken || value.isControlled();
    };

    /** The agent's `add`: the text, through Enter's checks and split. */
    const addText = (typed: string, change: ChangeOptions) => {
      if (!canEdit()) return false;
      const outcome = check([typed]);
      if (outcome.accepted.length === 0) return false;
      pending.clear();
      const requested = [...values(), ...outcome.accepted];
      const labels = outcome.accepted.map(labelOf);
      const isTaken = setValue(requested, change);
      pending.after(requested, isTaken, value.isControlled(), () =>
        announcePolitely(props.addAnnouncement()(labels)),
      );
      return isTaken || value.isControlled();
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
            pending.clear();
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
    let compositionTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(compositionTimer));
    // Edited text clears a refusal; text arriving with a delimiter adds
    // the parts before the last one (Adding tags).
    const onInput = (inputEvent: Event) => {
      if ((inputEvent as InputEvent).isComposing) return;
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
      commit([whole], changeOf('commit', pasteEvent, input), (outcome) =>
        rejoin(outcome.refused),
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

    /**
     * Whether focus is still inside, on the input or a tag: the window lost
     * focus, which leaves the focused element where it was.
     */
    const holdsFocus = () =>
      FOCUS_PARTS.some((part) => {
        const element = partElement(ctx, part);
        return !!element && element.contains(focusedElementIn(element));
      });
    // Focus leaving adds the text first, so a form that checks on blur and
    // a button pressed to leave both see it (Focus). The window losing
    // focus adds nothing.
    const onFocusChange = (isFocusWithin: boolean) => {
      if (!isFocusWithin && !holdsFocus()) {
        if (text().trim() === '') refusal.set(null);
        else if (props.shouldCommitOnBlur()) {
          commitText(changeOf('commit', undefined, inputElement()));
        }
      }
      ctx.emit('focusChange', isFocusWithin);
    };

    // Form reset: the values go back to their default, the text to
    // `defaultInputValue`, and a refusal clears (Forms). Composed with its
    // text given, Autocomplete leaves the text to TagField.
    let initial: readonly string[] | undefined;
    let initialText: string | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= values();
      initialText ??= props.inputValue.get();
      const form = (element as HTMLInputElement).form;
      if (!form) return;
      const onReset = (resetEvent: Event) => {
        ctx.batch(() => {
          pending.clear();
          refusal.set(null);
          search.api.revertText();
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
          props.inputValue.reset({
            change: changeOf('reset', resetEvent),
            fallback: initialText,
          });
        });
      };
      return onFormReset(form, onReset);
    });

    // Each change a tag shows names its keys: its text, its lock, its error.
    ctx.watch(tags, (next) => {
      ctx.invalidateItems();
      ctx.emit('tagsChange', next);
    });
    ctx.watch(
      () =>
        tags()
          .map((tag) =>
            tag.error ? (errorDescriptions.id(tag.error) ?? '') : '',
          )
          .join(' '),
      () => ctx.invalidateItems(),
    );

    if (isDevelopment()) {
      // The input needs a name, and a caret the arrows read (Props).
      ctx.effect(() => {
        const check = () => {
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
      beforeInputHandlers: { input: onBeforeInputEvent } satisfies DomHandlers,
      tagListHandlers: { mousedown: onTagListMouseDown } satisfies DomHandlers,
      onTagKeyDown,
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
    };
  },
  connect({ props, ids, api }) {
    const parts = api.search.connect();
    const groupParts = api.group.connect();
    const state = api.search.state();
    const isEmpty = api.values().length === 0;
    const attrs = {
      'data-disabled': flag(state.isDisabled),
      'data-readonly': flag(state.isReadOnly),
      'data-required': flag(props.isRequired()),
      'data-invalid': flag(state.isInvalid),
      'data-validating': flag(
        api.search.api.field.api.status() === 'validating',
      ),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
      'data-full': flag(api.isFull()),
    };
    const withState = (part: PartProps): DomPartProps => {
      const own = part as DomPartProps;
      return { ...own, attrs: { ...own.attrs, ...attrs } };
    };
    const input = parts.input as DomPartProps;
    const list = groupParts.list as DomPartProps;
    return {
      root: withState(parts.root),
      label: withState(parts.label),
      wrapper: withState(parts.wrapper),
      tagList: {
        ...list,
        attrs: {
          ...list.attrs,
          // TagGroup's own states aren't passed on (Anatomy).
          'data-empty': undefined,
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
    const item = api.group.connectItem(part, key) as DomPartProps;
    if (part !== 'tag') return item as PartProps;
    const error = api.tagOf(key)?.error ?? null;
    const base = api.group.api.base();
    const result: DomPartProps = {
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
    return result as PartProps;
  },
  // The agent bridge's tag field (Agent bridge): its values are its items,
  // with their tags' texts, and the list isn't closed.
  agent: {
    kind: 'tag-field',
    state: {
      value: (state) => state.value,
      query: (state) => state.inputValue,
    },
    actions: {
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
    items: (api) =>
      api.tags().map((tag) => ({
        value: tag.key,
        label: tag.textValue,
        isDisabled: tag.isDisabled,
      })),
    isClosed: false,
  },
});

/** The parts focus within counts: the input and the tags (Focus). */
const FOCUS_PARTS = ['root', 'wrapper', 'input', 'tagList'] as const;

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
