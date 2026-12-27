/**
 * Combobox, from the approved spec (`./spec.md`), built on the composition
 * spec's Autocomplete (`../composition.md`): Popover and Autocomplete in
 * popup mode composed. Autocomplete is the input with its label, the
 * filtering, the keys, the highlight, the button and the list; Popover holds
 * the list over the page, non-modal, and leaves focus in the input on open
 * (Resolved questions 1 and 10). Combobox adds the value: the text a value
 * shows, how the typed text settles into a value (Selection), Escape
 * reverting it, the hidden input and the form reset.
 *
 * Its state is the open flag, the text and the value: bindables and cells,
 * with no statechart (Resolved questions 15).
 */

import type { ListCollection } from '../../collections';
import {
  changeOf,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomPartProps, PositionArea } from '../../dom';
import { createLeave, holdsFocus, passingFocus } from '../../dom/focusable';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { autocomplete } from '../autocomplete/autocomplete';
import { collectionItems, toKeys } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import { labellingProps, validityProps } from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import type {
  AutocompleteFilter,
  AutocompleteFilterContext,
  AutocompleteFilterMode,
  AutocompletePopupTrigger,
} from '../autocomplete/autocomplete';
import { keyList, keysOf } from '../listbox/keys';
import { renderedKeysChange, virtualProps } from '../listbox/virtual-list';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';
import { optionTooltipLink } from '../tooltip/link';

/** What opens the list besides the button and the arrows (Props). */
export type ComboboxPopoverTrigger = AutocompletePopupTrigger;

/**
 * Whether an option's text matches the typed text, trimmed. `item` is the
 * item as `items` holds it (composition spec, Autocomplete).
 */
export type ComboboxFilter = AutocompleteFilter;

/** The collator and language a custom filter matches by (Props). */
export type ComboboxFilterContext = AutocompleteFilterContext;

/**
 * The built-in filters, `contains`, `startsWith` or `fuzzy`, which ranks
 * the matches best first (Props).
 */
export type ComboboxFilterMode = AutocompleteFilterMode;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const isSameKeys = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index]);

const defaultOptionCount = (count: number): string =>
  count === 1 ? '1 option available' : `${count} options available`;

export const combobox = defineBehavior({
  name: 'combobox',
  parts: [
    'root',
    'label',
    'wrapper',
    'input',
    'button',
    'popover',
    'arrow',
    'scroller',
    'list',
    'empty',
    'description',
    'error',
    'errorText',
    'hiddenInput',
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
  // One tooltip for every option (items spec), which Autocomplete drives.
  links: [optionTooltipLink, formLink],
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
    // Unset, the text is the value's (`defaultInputValue` seeds it).
    inputValue: bindable(undefined as string | undefined, {
      attribute: false,
      event: 'inputChange',
    }),
    isOpen: bindable(false),
    popoverTrigger: prop<ComboboxPopoverTrigger>('input'),
    // Autocomplete's: a built-in filter's name, unset for `contains`, or a
    // function; `false` filters nothing (a `null` prop reads as unset).
    filter: prop<ComboboxFilter | ComboboxFilterMode | false | undefined>(
      undefined,
      { type: 'string' },
    ),
    getKeywords: prop<((item: never) => readonly string[]) | undefined>(
      undefined,
      { attribute: false },
    ),
    allowsCustomValue: prop(false),
    // Autocomplete's loading (#126).
    isLoading: prop(false),
    loadingDelay: prop(1000),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    shouldFocusWrap: prop(false),
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    buttonLabel: prop('Show suggestions'),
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
    ...formFieldProps,
    // The element reads the name from the hidden input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenInput', attribute: 'name' },
    }),
  },
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['open', 'close'],
  events: {
    focusChange: event<boolean>(),
    renderedKeysChange,
  },
  setup(ctx) {
    const { props } = ctx;
    const value = keyList(props.value);
    const isOpen = props.isOpen;
    // The field's own, or its form's, once Autocomplete is composed below.
    const formed: {
      field?: { isDisabled(): boolean; isReadOnly(): boolean };
    } = {};
    const isDisabled = () => formed.field?.isDisabled() ?? props.isDisabled();
    const isReadOnly = () => formed.field?.isReadOnly() ?? props.isReadOnly();
    const inputElement = () =>
      partElement(ctx, 'input') as HTMLInputElement | null;

    // Before Autocomplete, so the popover is shown before an option scrolls
    // into view: watchers run in the order they're composed.
    const layer = ctx.use(
      popover,
      passProps(props, ['positionArea', 'positionTryFallbacks'], {
        get isOpen() {
          return isOpen.get();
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
        // list through the button, and the wrapper around them both acts as
        // the input (#192).
        shouldCloseOnInteractOutside: (target: Element) =>
          !['wrapper', 'button'].some((part) =>
            partElement(ctx, part)?.contains(target),
          ),
      }),
      {
        parts: {
          trigger: 'input',
          root: 'popover',
          // The box around the input and the button places the popup, as
          // in UI Kit; it is the wrapper, as in TextField (#192).
          anchor: 'wrapper',
          // Combobox has a description of its own; the rest it lacks.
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

    // Every option, matching or not, once Autocomplete is composed below.
    // What reads it while Autocomplete sets up gets no option's text.
    const composed: { options?: () => ListCollection<unknown> } = {};

    /** The text a value shows: its option's, or a custom value's. */
    const textOf = (keys: readonly string[]): string => {
      const key = keys[0];
      if (key === undefined || !composed.options) return '';
      const option = composed.options().get(key);
      if (option) return option.textValue;
      return props.allowsCustomValue() ? key : '';
    };
    const settledText = () => textOf(value.get());

    // Unset, the text is the value's, fixed once started, so that a value
    // changing later writes its text in as a change.
    const seed = ctx.state<string | undefined>(undefined);
    ctx.effect(() => {
      if (props.inputValue.get() === undefined) seed.set(settledText());
    });
    /** The text without the draft: the consumer's, else the seed, else the value's. */
    const committedText = () =>
      props.inputValue.get() ?? seed.get() ?? settledText();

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
          'disabledKeys',
          'filter',
          'getKeywords',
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
          'describedBy',
          'virtualizer',
          'itemSize',
          'shouldMeasureItems',
          'overscan',
          'initialItemCount',
        ],
        {
          get value() {
            return value.get();
          },
          onValueChange: (next: readonly string[], details: ChangeDetails) =>
            setValue(next, details),
          // A getter: the value's text reads Autocomplete's options, and they
          // read these props.
          get inputValue() {
            return committedText();
          },
          onInputChange: (next: string, details: ChangeDetails) =>
            props.inputValue.set(next, details),
          hasPopup: true,
          get isOpen() {
            return isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) =>
            isOpen.set(next, details),
          get popupTrigger() {
            return props.popoverTrigger();
          },
          onRenderedKeysChange: (detail: {
            keys: readonly string[];
            sections: readonly string[];
          }) => ctx.emit('renderedKeysChange', detail),
          onAction: (key: string) => onChosen(key),
          onFocusChange: (isFocusWithin: boolean) =>
            onFocusChange(isFocusWithin),
        },
      ),
      { parts: { popup: 'popover' }, links: [optionTooltipLink] },
    );
    composed.options = search.api.collection;
    formed.field = search.api.field.api;

    // In a form, the form holds the value: the key, or the custom text
    // (Form spec, Fields in a form). The keys are kept while the form's
    // value is the same, so reading them changes nothing.
    let fromForm: unknown;
    let asKeys: readonly string[] = [];
    search.api.ownedBy(
      () => props.inputValue.isControlled() || search.api.field.api.hasOwner(),
    );
    search.api.field.api.bindValue({
      value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toForm: (keys) => keys[0] ?? null,
      toField: (next) => {
        if (Object.is(next, fromForm)) return asKeys;
        fromForm = next;
        asKeys = typeof next === 'string' ? [next] : [];
        return asKeys;
      },
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: () => search.api.isFocusWithin(),
      holdsFocus: () => search.api.holdsFocus(),
      focusTarget: inputElement,
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
    });

    /** The text on screen, the draft included. */
    const text = () => search.api.text();
    const setText = (next: string, change?: ChangeOptions) => {
      const editing = search.api.editing.api;
      if (next === editing.latest()) return;
      // The user's own change ends an input method's composition, which would
      // keep the typed text on screen (TextInput's `changeText`).
      if (change) return void editing.changeText(next, change);
      // Asked for and noted, also where the owner holds it: `latest()` is the
      // text asked for last, or a value that comes late leaves an older one.
      props.inputValue.set(next, { hasPending: true });
      editing.noteAsked(next);
    };

    // A value from elsewhere (the consumer, items arriving) writes its text
    // in, unless the user is typing.
    ctx.watch(settledText, (next) => {
      if (!search.api.isFiltering()) setText(next);
    });

    const close = (change?: ChangeOptions) => {
      if (isOpen.get()) isOpen.set(false, change);
    };

    /** An option chosen by a press or Enter (Selection). */
    const onChosen = (key: string) => {
      const change = changeOf('option', undefined, inputElement());
      search.api.typedText();
      search.actions.showAll();
      setText(
        search.api.collection().get(key)?.textValue ?? settledText(),
        change,
      );
      close(change);
    };

    /** The typed text back to the value's. */
    const revert = (change: ChangeOptions) => {
      search.api.typedText();
      search.actions.showAll();
      setText(settledText(), change);
    };

    /**
     * Enter with nothing highlighted, and focus leaving: the text selects
     * the option it names, becomes a custom value, clears the value, or
     * reverts (Selection, Resolved questions 3).
     */
    const settle = (change: ChangeOptions) => {
      const typed = search.api.typedText();
      const wasFiltering = search.api.isFiltering();
      if (!wasFiltering && typed === settledText()) return;
      if (isReadOnly() || isDisabled()) return revert(change);
      const query = typed.trim();
      let next: readonly string[] | null = null;
      if (query === '') {
        next = [];
      } else {
        const all = search.api.collection();
        const enabled = all.options.filter((option) => !option.isDisabled);
        const compare = search.api.collator();
        const isExact = (option: { textValue: string }) =>
          compare.compare(option.textValue, query) === 0;
        // The selected option first, when two share the text.
        const current = enabled.find((option) => option.key === value.get()[0]);
        const exact =
          current && isExact(current) ? current : enabled.find(isExact);
        const matches =
          !exact && wasFiltering ? search.api.matchesFor(query) : null;
        const found = matches
          ? enabled.filter((option) => matches.has(option.key))
          : [];
        if (exact) next = [exact.key];
        else if (found.length === 1) next = [found[0]!.key];
        else if (props.allowsCustomValue()) next = [query];
      }
      search.actions.showAll();
      if (next === null) return setText(settledText(), change);
      if (!isSameKeys(next, value.get())) setValue(next, change);
      setText(textOf(next), change);
    };

    // The keys Autocomplete leaves to its composer (composition spec,
    // Keyboard), after its own, skipping what it skips.
    const onInputKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || keyEvent.ctrlKey || keyEvent.metaKey) return;
      if (keyEvent.altKey) return;
      switch (keyEvent.key) {
        case 'Enter':
          // Nothing highlighted. Not prevented, so a form submits with the
          // settled value.
          settle(changeOf('option', keyEvent));
          close(changeOf('option', keyEvent));
          return;
        case 'Escape':
          // Open, Autocomplete closed the list. Closed, typed text goes
          // back; otherwise Escape is left alone, so a dialog around it
          // closes.
          if (keyEvent.shiftKey || isOpen.get()) return;
          if (text() === settledText()) return;
          keyEvent.preventDefault();
          revert(changeOf('clear', keyEvent));
          return;
      }
    };

    // Focus leaving the combo box settles the text, before the list closes
    // and the press that moved it acts. The window losing focus leaves the
    // input focused, and settles nothing (Focus); nor does focus that only
    // passes as a dialog opens.
    const passing = passingFocus(() => inputElement()?.ownerDocument);
    const leave = createLeave(ctx);
    const onFocusChange = (isFocusWithin: boolean) => {
      // Read before a handler can cause another report.
      const hasStopped = search.api.hasStopped();
      ctx.emit('focusChange', isFocusWithin);
      if (isFocusWithin) return passing.arrive();
      // Gone from the page with focus: its text stays in the input.
      if (hasStopped) return;
      const input = inputElement();
      if (passing.isPassing()) return;
      leave(
        input,
        () => holdsFocus(input),
        () => settle(changeOf('blur', undefined, input)),
      );
    };

    // Typed and left before the page hydrated: no blur settles it.
    search.api.onLeft(() => settle(changeOf('blur')));

    // Form reset goes back to the default and its text, as NumberField's
    // does: defaultValue when uncontrolled, even one set after mount, and
    // for a controlled combo box without one, the value it mounted with.
    let initial: readonly string[] | undefined;
    const resync = ctx.state(0);
    /**
     * Writes a value about to be reported to the hidden input, as a native
     * field holds it before its `change`: a `valueChange` listener's
     * FormData has the new value.
     */
    const writeHidden = (next: readonly string[]) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = next[0] ?? '';
    };
    /** A controlled value the consumer didn't take goes back on this flush. */
    const putBack = () => {
      if (partElement(ctx, 'hiddenInput') && value.isControlled()) {
        resync.set(resync.get() + 1);
      }
    };
    /** Sets the value with the hidden input already holding it. */
    const setValue = (next: readonly string[], change?: ChangeOptions) => {
      writeHidden(next);
      // A cancelled change goes back in the hidden input, as a refused
      // controlled one does.
      if (!value.set(next, change)) {
        resync.set(resync.get() + 1);
      } else putBack();
    };
    partEffect(ctx, 'input', (element) => {
      initial ??= value.get();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onReset = (resetEvent: Event) => {
        if (initial === undefined) return;
        ctx.batch(() => {
          search.actions.showAll();
          close(changeOf('reset', resetEvent));
          const restored = value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: isSameKeys,
            beforeReport: writeHidden,
          });
          putBack();
          const change = changeOf('reset', resetEvent);
          const next = textOf(restored);
          if (!props.inputValue.isControlled()) return setText(next, change);
          // The value's text, whatever `defaultInputValue` is.
          resetAsked(
            props.inputValue,
            { change, fallback: next, readDefault: () => next },
            () => search.api.editing.api.noteAsked(next),
          );
        });
        // The native reset runs after this event and puts back the hidden
        // input's value attribute, so its value is written again after it.
        clearTimeout(timer);
        timer = setTimeout(() => resync.set(resync.get() + 1));
      };
      const stopReset = followForm(element, { reset: onReset });
      return () => {
        stopReset();
        clearTimeout(timer);
      };
    });

    if (isDevelopmentMode) {
      // A combo box needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const element = inputElement();
          if (
            !element ||
            element.hasAttribute('aria-label') ||
            element.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'combobox: the input has no name. Render a label part, or give ' +
              'it labelledBy or an aria-label.',
          );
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
      layer,
      resync: () => resync.get(),
      inputHandlers: { keydown: onInputKeyDown } satisfies DomHandlers,
      // As a press on the button opens it (spec, Actions).
      open: () => search.actions.open(),
      close: () => search.actions.close(),
      /**
       * Chooses the value at once and shows its text: the agent bridge's
       * path (agent bridge spec, Runtime changes 3).
       */
      choose: (next: readonly string[], change: ChangeOptions): boolean => {
        if (isDisabled() || isReadOnly()) return false;
        search.api.typedText();
        search.actions.showAll();
        setValue(next, change);
        setText(settledText(), change);
        return true;
      },
    };
  },
  expose({ api }) {
    return { ...api.search.state(), isExiting: api.layer.api.isExiting() };
  },
  connect({ props, api }) {
    const parts = api.search.connect();
    const layerParts = api.layer.connect();
    const searchState = api.search.state();
    const isDisabled = searchState.isDisabled;
    const state = {
      'data-open': flag(props.isOpen.get()),
      'data-entering': flag(api.layer.api.isEntering()),
      'data-exiting': flag(api.layer.api.isExiting()),
      'data-disabled': flag(isDisabled),
      'data-readonly': flag(searchState.isReadOnly),
      'data-required': flag(props.isRequired()),
      'data-invalid': flag(searchState.isInvalid),
      'data-validating': flag(
        api.search.api.field.api.status() === 'validating',
      ),
      'data-empty': flag(searchState.isEmpty),
      'data-focus-within': flag(searchState.isFocusWithin),
      'data-focus-visible': flag(searchState.isFocusVisible),
      'data-loading': flag(api.search.api.isLoadingShown()),
    };
    const withState = (part: PartProps): DomPartProps => {
      const own = part as DomPartProps;
      return { ...own, attrs: { ...own.attrs, ...state } };
    };
    // Read so a form reset writes the hidden input again.
    api.resync();
    const input = parts.input as DomPartProps;
    const popoverRoot = layerParts.root as DomPartProps;
    const popup = parts.popup as DomPartProps;
    const value = keysOf(props.value.get())[0];
    return {
      root: withState(parts.root),
      label: withState(parts.label),
      // Popover's anchor and Autocomplete's wrapper, whose press focuses
      // the input.
      wrapper: withState({
        ...layerParts.anchor,
        on: mergeHandlers(
          (layerParts.anchor as DomPartProps).on ?? {},
          (parts.wrapper as DomPartProps).on ?? {},
        ),
      }),
      input: {
        ...input,
        attrs: {
          ...input.attrs,
          // Autocomplete's text is no form value; Combobox's is.
          required: flag(props.isRequired()),
          ...state,
        },
        on: mergeHandlers(input.on ?? {}, api.inputHandlers),
      },
      button: withState(parts.button),
      popover: {
        ...popoverRoot,
        attrs: {
          ...popoverRoot.attrs,
          // The list inside is the popup; without a role, Chromium makes the
          // box an unnamed group.
          role: 'presentation',
          tabindex: undefined,
          'aria-labelledby': undefined,
          'aria-describedby': undefined,
          ...state,
        },
        on: popup.on,
      },
      arrow: withState(layerParts.arrow),
      scroller: parts.scroller,
      list: withState(parts.list),
      empty: withState(parts.empty),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
      hiddenInput: {
        attrs: {
          type: 'hidden',
          // Not for a disabled fieldset, which disables it itself (Field
          // spec, A disabled fieldset).
          disabled: flag(api.search.api.field.api.isNativelyDisabled()),
          ...api.search.api.field.api.submitAttrs(),
        },
        properties: { value: value ?? '' },
      },
    };
  },
  connectItem({ api }, part, key) {
    return api.search.connectItem(part, key);
  },
  // The agent bridge's combobox (agent bridge spec, Components): its query
  // is typed as a person types it.
  agent: {
    kind: 'combobox',
    state: {
      open: (state) => state.isOpen,
      value: (state) => state.value[0] ?? null,
      query: (state) => state.inputValue,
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
      setQuery: {
        args: ['text'],
        run: (api, [text]) =>
          api.search.api.type(text as string, changeOf('action')),
      },
    },
    items: (api) => collectionItems(api.search.api.collection()),
    isClosed: true,
  },
});
