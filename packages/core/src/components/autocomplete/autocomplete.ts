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
 *
 * A composer can add one row after the options that is no option of its
 * items (`api.addRow()`): the create option (`./create.ts`), which only a
 * definition that offers it bundles.
 */

import {
  changeOf,
  createFocusWithin,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  modalityTrackerFor,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomItemPartProps, DomPartProps } from '../../dom';
import { createLeave, holdsFocus } from '../../dom/focusable';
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
import { checkRankedOrder, createItemFilter } from './filter';
import type { AutocompleteRow } from './create';
import type { AutocompleteFilter, AutocompleteFilterMode } from './filter';
import {
  DEFAULT_LOADING_DELAY,
  LOADING_COUNT,
  NO_COUNT,
  TYPING_DELAY,
  createCountAnnouncement,
  createDescendantHold,
  createFocusKeeper,
  createLoadingDelay,
  createTextReset,
  defaultOptionCount,
} from './search';

export type {
  AutocompleteFilter,
  AutocompleteFilterContext,
  AutocompleteFilterMode,
} from './filter';

/** What opens the list in popup mode besides the button and the arrows. */
export type AutocompletePopupTrigger = 'input' | 'focus' | 'manual';

/** How the list opened, which decides what is highlighted (Focus). */
type Opening =
  'typing' | 'focus' | 'alt' | 'first' | 'last' | 'button' | 'virtual';

/**
 * Whether the filter applies (Filtering): `auto` until the user types or
 * something stops it, which is on inline and off in popup mode.
 */
type Filtering = 'auto' | 'on' | 'off';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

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

    const filtering = ctx.state<Filtering>('auto');
    const isFiltering = () => {
      if (!hasList()) return false;
      const now = filtering.get();
      return now === 'auto' ? !isPopup() : now === 'on';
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
    editing.api.ownedBy(props.inputValue.isControlled);
    /** The text on screen. */
    // A controlled `null` is the empty text, as in TextField.
    const text = (): string => editing.api.text() ?? '';

    // What the text matches (Filtering), shared with CommandList.
    const filter = createItemFilter(
      ctx,
      'autocomplete',
      props,
      text,
      isFiltering,
    );
    // Each option shows whether it is filtered out.
    ctx.watchItems(filter.visible);

    // Autocomplete is the input, the button, the popup and the list, which
    // the root holds when it is rendered; it is optional.
    const focusWithin = createFocusWithin(ctx, {
      part: ['root', 'input', 'button', 'popup', 'list'],
      isDisabled,
      onChange: (isIn, hasStopped) => onFocusChange(isIn, hasStopped),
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
            return filter.shownItems();
          },
          getChildren: filter.shownChildren,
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
    const descendant = createDescendantHold(ctx, false);
    ctx.effect(() => descendant.release);

    /**
     * Whether typing holds the highlight, and the option it highlighted:
     * none while nothing matches yet.
     */
    let isTypingHeld = false;
    let typedKey: string | null = null;

    // The row after the options a composer added (`./create.ts`).
    let row: AutocompleteRow | undefined;

    /** Highlights an option, or none, by keyboard or not. */
    const highlight = (key: string | null, isKeyboard: boolean) => {
      row?.release();
      isTypingHeld = false;
      typedKey = null;
      descendant.release();
      list.api.highlight(key, isKeyboard && key !== null);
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
      descendant.hold(TYPING_DELAY);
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
        descendant.release();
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
      if (how !== 'typing' && isFiltering() && filter.visible()?.size === 0) {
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
          case 'last': {
            // The row a composer added comes last, and is the first one too
            // where no option can be highlighted.
            const isRowOffered = row?.isOffered() === true;
            const target =
              selected ??
              (how !== 'last'
                ? options.first()
                : isRowOffered
                  ? null
                  : options.last());
            if (target === null && isRowOffered) row!.highlight(true);
            else highlight(target, true);
            return;
          }
          case 'button':
            if (selected === null) return;
            highlight(selected, false);
            // Scrolled into view without highlighting it by keyboard.
            list.api.reveal(selected);
            return;
        }
      },
    );

    const isLoadingShown = createLoadingDelay(ctx, props);

    // The option count, politely (Live announcements), and only to a person in
    // the field: options that arrive as the page loads, or a list the app
    // opens, tell nobody anything (#576). In popup mode when the list opens
    // and when it changes while open; inline whenever it changes, never on
    // focus or mount.
    createCountAnnouncement(
      ctx,
      () => {
        if (!hasList()) return NO_COUNT;
        if (props.isLoading()) return LOADING_COUNT;
        const count =
          list.api.collection().options.length + (row?.isOffered() ? 1 : 0);
        if (isPopup()) return props.isOpen.get() ? count : NO_COUNT;
        return focusWithin.isFocusWithin() ? count : NO_COUNT;
      },
      props.optionCountAnnouncement,
      (previous) =>
        focusWithin.isFocusWithin() && (isPopup() || previous !== NO_COUNT),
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
        const matches = filter.matchesFor(typed);
        const isEmpty = matches !== null && matches.size === 0;
        // With no empty part, nothing matching closes the list (Filtering),
        // unless the matches are still loading (#126).
        const canShow =
          !isEmpty ||
          list.api.hasEmpty() ||
          props.isLoading() ||
          row?.isOffered() === true;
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

    /** Drops typed text that a controlled value refused, and reads the rest. */
    const typedText = () => editing.api.settled() ?? '';

    const onInputKeyDown = (keyEvent: KeyboardEvent) => {
      if (!hasList()) return;
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const isNowShown = isShown();
      if (isNowShown && row?.onKeyDown(keyEvent)) return;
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
          if (
            isDevelopmentMode &&
            props.filter() === 'fuzzy' &&
            filter.visible()
          ) {
            checkRankedOrder('autocomplete', options.keys, (key) =>
              ctx.itemElement('option', key),
            );
          }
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
          typedText();
          editing.api.changeText('', changeOf('clear', keyEvent));
          highlight(null, false);
          return;
      }
    };

    const keeper = createFocusKeeper(ctx, isDisabled, isPopup);
    const { focusInput } = keeper;

    const onInputFocus = (focusEvent: FocusEvent) => {
      if (!isPopup() || keeper.isFocusingFromPress()) return;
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

    // Focus leaving: reported first, so a composer that settles on it acts
    // before the list closes; then in popup mode the list closes, before
    // the press that moved it acts, and inline the highlight clears. The
    // window losing focus leaves the input focused, and changes nothing
    // (Focus).
    const leave = createLeave(ctx);
    let hadFocus = false;
    /** Whether the last report came after a stop: a composer settles nothing. */
    let hasStopped = false;
    const onFocusChange = (isFocusWithin: boolean, isAfterStop: boolean) => {
      hasStopped = isAfterStop;
      if (!isAfterStop) hadFocus = isFocusWithin;
      ctx.emit('focusChange', isFocusWithin);
      if (isFocusWithin || isAfterStop) return;
      const input = inputElement();
      leave(
        input,
        () => holdsFocus(input),
        () => {
          if (isPopup()) close(changeOf('blur', undefined, input));
          else highlight(null, false);
        },
      );
    };

    // One that starts again may have lost focus without hearing of it: Vue's
    // `<KeepAlive>` takes the whole list out of the page. A popup that opened
    // without focus stays open.
    ctx.effect(() => {
      const input = inputElement();
      if (holdsFocus(input)) return;
      if (!isPopup()) {
        if (list.api.focusedKey() !== null) highlight(null, false);
      } else if (hadFocus) {
        close(changeOf('blur', undefined, input));
      }
      hadFocus = false;
    });

    // Form reset: the text goes back to its default, or controlled without
    // one to the text it mounted with, as TextInput's, and the filter to
    // where it starts, while the selection stays, as Listbox's (Who resets
    // a form value). Composed with its text given, the composer resets it.
    createTextReset(ctx, inputValue, editing.api.noteAsked, () =>
      filtering.set('auto'),
    );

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
      ...filter,
      field: labelling,
      editing,
      list,
      trigger,
      highlight,
      focusInput,
      /** Adds a row after the options that is no item: the create option. */
      addRow(added: AutocompleteRow) {
        row = added;
      },
      row: () => row,
      text,
      onLeft: editing.api.onLeft,
      ownedBy: editing.api.ownedBy,
      typedText,
      isFiltering,
      isShown,
      isFiltered: () => filter.visible() !== null,
      isDescendantHeld: descendant.isHeld,
      isLoadingShown,
      section: (key: string) => filter.collection().section(key),
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      isFocusVisible: focusWithin.isFocusVisible,
      /** Whether the last `focusChange` came after a stop. */
      hasStopped: () => hasStopped,
      inputHandlers: {
        input: onInput,
        keydown: onInputKeyDown,
        focus: onInputFocus,
      } satisfies DomHandlers,
      pressHandlers: {
        ...keeper.pressHandlers,
        pointermove: onPointerMove,
      } satisfies DomHandlers,
      onButtonPointerDown,
      onWrapperMouseDown: keeper.onWrapperMouseDown,
      // As a press on the button opens it (Actions).
      open: () => open('button'),
      close: () => close(),
      showAll: () => filtering.set('off'),
      hasList,
      type,
      afterTyping,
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
    const row = isShown ? api.row() : undefined;
    // Only once the option's element exists: an id that resolves to nothing
    // is non-conforming, and Chromium drops the relation (virtualization
    // spec, ARIA).
    const activeId = row?.isHighlighted()
      ? row.id()
      : highlighted !== null && api.list.api.isRendered('option', highlighted)
        ? itemId(api.list.api.base(), 'option', highlighted)
        : undefined;
    // Without a list, a plain text field: the hints are the consumer's.
    const comboboxAttrs = hasList
      ? {
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': String(isShown),
          'aria-controls': listId,
          // It waits after typing highlights a match (The highlight while
          // typing).
          'aria-activedescendant': api.isDescendantHeld()
            ? undefined
            : activeId,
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
        style: api.row()?.listStyle(listRoot.style) ?? listRoot.style,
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
    // Virtualized, the row a composer added counts too.
    const size = item.attrs['aria-setsize'];
    const result: DomItemPartProps = {
      ...item,
      attrs: {
        ...item.attrs,
        'aria-setsize':
          size && api.row()?.isOffered() ? String(Number(size) + 1) : size,
        hidden: flag(isHidden),
      },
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
