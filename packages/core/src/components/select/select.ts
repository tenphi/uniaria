/**
 * Select, from the approved spec (`./spec.md`): Field, Listbox and Popover
 * composed. Field names and describes the trigger; Listbox is the list, its
 * options, selection, keys and typeahead; Popover holds the list in the top
 * layer, places it, dismisses it and runs the closing phase. Select adds the
 * trigger: a `role="combobox"` button whose text is the value, the keys and
 * presses that open the list or change the value while it is closed, and
 * where focus goes. Popover's dialog role becomes `presentation`, and its
 * tabindex and name are dropped: the list inside is the popup (Resolved
 * questions 7). The popup is modal, so a press outside closes it and
 * reaches nothing else, unless `shouldBlockOutsidePress` says otherwise
 * (Popover spec, Resolved questions 13).
 *
 * Two parts hold content UniAria writes (root AGENTS.md's element-owned
 * parts): the value part's text and the hidden `<select>`'s options.
 *
 * From the items spec: the trigger's `triggerFrame` and `triggerExtras`
 * inside the root, the frame the popup's anchor; option extras; a tooltip
 * for the trigger through `tooltip`, whose text is the value, and one for
 * every option through `optionTooltip`, which Select drives.
 */

import { createTypeahead, findByText, searchCollator } from '../../collections';
import {
  changeOf,
  createFocusWithin,
  firstFocusable,
  focusableWalker,
  isComposing,
  isDevelopmentMode,
  lastFocusable,
  localeOf,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  restoreFocus,
  warn,
} from '../../dom';
import type {
  DomHandlers,
  DomItemPartProps,
  DomPartProps,
  PositionArea,
} from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import { containingScopeOf } from '../../dom/focus-scope';
import { followRestored } from '../../dom/restored';
import type {
  ChangeDetails,
  ChangeOptions,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { collectionItems, listValue, toKeys } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { hasSameKeys, keyList, keysOf } from '../listbox/keys';
import { listbox, optionTooltipSource } from '../listbox/listbox';
import { renderedKeysChange, virtualProps } from '../listbox/virtual-list';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';
import {
  linkOptionTooltip,
  linkTooltip,
  optionTooltipLink,
  relationAttributes,
  tooltipLink,
} from '../tooltip/link';

type SelectionMode = 'single' | 'multiple';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/**
 * How far a press that opened the list must move before its release
 * chooses an option (Resolved questions 6, Radix's rule).
 */
const DRAG_DISTANCE = 10;

/**
 * Hides the `<select>` from sight but not from the browser: Safari won't
 * autofill one that is `display: none` (React Aria, Radix). Without its
 * native appearance, WebKit keeps it to the 1px box.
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

const isSameKeys = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index]);

export const select = defineBehavior({
  name: 'select',
  parts: [
    'root',
    'label',
    'triggerFrame',
    'trigger',
    'triggerExtras',
    'value',
    'anchor',
    'popover',
    'arrow',
    'scroller',
    'list',
    'empty',
    'close',
    'description',
    'error',
    'errorText',
    'hiddenSelect',
  ],
  itemParts: [
    'option',
    'optionLabel',
    'optionDescription',
    'optionExtras',
    'group',
    'groupLabel',
  ],
  links: [tooltipLink, optionTooltipLink, formLink],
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
    selectionMode: prop<SelectionMode>('single'),
    isOpen: bindable(false),
    placeholder: prop<string | undefined>(undefined, { type: 'string' }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    shouldFocusWrap: prop(false),
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    // Popover's, passed on (Popover spec, Resolved questions 13).
    shouldBlockOutsidePress: prop<boolean | ((target: Element) => boolean)>(
      true,
    ),
    // Field's `controlId`: the trigger's id where it has none of its own.
    triggerId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'trigger',
    }),
    // Listbox's: the list's id where it has none of its own.
    listId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'list',
    }),
    ...labellingProps('span'),
    // Listbox's virtualization, forwarded to the list.
    ...virtualProps,
    ...formFieldProps,
    // The element reads the name from the hidden select's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenSelect', attribute: 'name' },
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
    const isMultiple = () => props.selectionMode() === 'multiple';
    const triggerElement = () => partElement(ctx, 'trigger');

    const labelling = labelControl(ctx, {
      control: 'trigger',
      controlId: props.triggerId,
    });
    // The field's own, or its form's. The controls below take them as
    // getters, since these read Field's.
    const isDisabled = labelling.api.isDisabled;
    const isReadOnly = labelling.api.isReadOnly;

    // Field's label, description and error are the trigger's, so the list
    // has none of its own, and isn't required or invalid itself.
    const list = ctx.use(
      listbox,
      passProps(
        props,
        [
          'items',
          'getKey',
          'getTextValue',
          'isItemDisabled',
          'getChildren',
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
          get value() {
            return value.get();
          },
          onValueChange: (next: readonly string[], details: ChangeDetails) =>
            setValue(next, details),
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
          shouldFocusOnHover: true,
          onRenderedKeysChange: (detail: {
            keys: readonly string[];
            sections: readonly string[];
          }) => ctx.emit('renderedKeysChange', detail),
          // Choosing an option closes the list in single mode (Selection).
          onAction: () => {
            if (!isMultiple()) {
              close(changeOf('option', undefined, partElement(ctx, 'list')));
            }
          },
        },
      ),
      { parts: { root: null, label: null, description: null, error: null } },
    );
    const collection = () => list.api.collection();

    /** Where focus goes when the list opens: from the opening key. */
    let openEdge: 'first' | 'last' = 'first';
    /** The selected option, else the first or last enabled one. */
    const openKey = (edge: 'first' | 'last'): string | null => {
      const options = collection();
      const keys = new Set(value.get());
      const selected = options.options.find(
        (option) => !option.isDisabled && keys.has(option.key),
      );
      if (selected) return selected.key;
      return edge === 'last' ? options.last() : options.first();
    };

    const open = (edge: 'first' | 'last', change?: ChangeOptions) => {
      if (isDisabled()) return;
      openEdge = edge;
      isOpen.set(true, change);
      // A consumer that keeps it closed leaves nothing for a later open.
      if (!isOpen.get()) openEdge = 'first';
    };
    const close = (change?: ChangeOptions) => {
      isOpen.set(false, change);
    };

    // Why the list was last asked to close: a scroll took the trigger out
    // of view, and focusing it would scroll the page back (Popover spec,
    // Resolved questions 10).
    let closeReason: ChangeDetails['reason'] | null = null;
    // Before Popover's, so they run first in a flush: the list's tab stop is
    // set before Popover focuses the list on open, and focus is back on the
    // trigger before Popover hides the list on close.
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (isNowOpen) {
          list.api.setTabStop(openKey(openEdge));
          openEdge = 'first';
          return;
        }
        // As the closing phase starts, not after it (Focus; CUB-4839).
        const popup = partElement(ctx, 'popover');
        const trigger = triggerElement();
        const active = popup?.ownerDocument.activeElement;
        if (popup && trigger && active && popup.contains(active)) {
          restoreFocus(
            trigger,
            closeReason === 'scroll' ? { preventScroll: true } : undefined,
          );
        }
      },
    );

    const layer = ctx.use(
      popover,
      passProps(
        props,
        ['positionArea', 'positionTryFallbacks', 'shouldBlockOutsidePress'],
        {
          get isOpen() {
            return isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) => {
            closeReason = next ? null : details.reason;
            return isOpen.set(next, details);
          },
          get isDisabled() {
            return isDisabled();
          },
        },
      ),
      {
        parts: {
          root: 'popover',
          title: null,
          description: null,
          triggerLabel: null,
          triggerDescription: null,
        },
      },
    );

    // On the trigger or in the popup, which the root holds when it is
    // rendered; it is optional.
    const focusWithin = createFocusWithin(ctx, {
      part: ['root', 'trigger', 'popover'],
      isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    /** Focuses the trigger without scrolling, unless it has focus. */
    const focusTrigger = () => {
      const trigger = triggerElement();
      if (trigger && trigger.ownerDocument.activeElement !== trigger) {
        trigger.focus({ preventScroll: true });
      }
    };

    // Touch and screen readers open on release, on the click (Pointer and
    // touch); a mouse or pen opens on press start, below.
    const trigger = ctx.use(
      button,
      () => ({
        get isDisabled() {
          return isDisabled();
        },
        shouldPreventFocusOnPress: true,
        onPress: (pressEvent: { pointerType: string }) => {
          if (
            pressEvent.pointerType !== 'touch' &&
            pressEvent.pointerType !== 'virtual'
          ) {
            return;
          }
          focusTrigger();
          const change = changeOf('trigger', pressEvent);
          if (isOpen.get()) close(change);
          else open('first', change);
        },
      }),
      {
        parts: {
          ...NO_ITEM_PARTS,
          root: 'trigger',
          frame: 'triggerFrame',
          extras: 'triggerExtras',
        },
      },
    );
    // Its text is the value (items spec, Select's trigger tooltip).
    const tooltip = linkTooltip(ctx, {
      hover: 'trigger',
      focus: 'trigger',
      text: ['value'],
    });
    linkOptionTooltip(
      ctx,
      optionTooltipSource(ctx, list.api, {
        isVirtual: () => false,
        keyParts: ['list'],
      }),
    );

    // The value text (Selection): each selected key's text, in the order of
    // `value`; keys with no item add nothing.
    const selectedTexts = ctx.memo(
      () => [collection(), value.get()] as const,
      (options, keys): readonly string[] =>
        keys.flatMap((key) => {
          const option = options.get(key);
          return option ? [option.textValue] : [];
        }),
    );
    const valueText = () => selectedTexts().join(', ');
    const isPlaceholder = () => selectedTexts().length === 0;

    // The closed trigger (Keyboard): typing and ArrowLeft and ArrowRight
    // select without opening, in single mode.
    const typeahead = createTypeahead();
    const choose = (key: string | null, keyEvent: KeyboardEvent) => {
      if (key === null || isReadOnly()) return;
      if (!isSameKeys([key], value.get())) {
        setValue([key], changeOf('navigation', keyEvent));
      }
    };
    const step = (direction: 1 | -1, keyEvent: KeyboardEvent) => {
      const options = collection();
      const current = value.get()[0];
      if (current === undefined || !options.get(current)) {
        choose(options.first(), keyEvent);
        return;
      }
      choose(
        direction > 0 ? options.next(current) : options.previous(current),
        keyEvent,
      );
    };

    const onTriggerKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || isOpen.get()) return;
      if (keyEvent.ctrlKey || keyEvent.metaKey) return;
      const isSingle = !isMultiple();
      // Space while a query is in progress joins it instead (Keyboard).
      const isOpening =
        keyEvent.key === 'Enter' ||
        (keyEvent.key === ' ' &&
          !(isSingle && typeahead.isSearching(keyEvent.timeStamp)));
      if (isOpening) {
        if (keyEvent.altKey) return;
        keyEvent.preventDefault();
        if (!keyEvent.repeat) open('first', changeOf('trigger', keyEvent));
        return;
      }
      switch (keyEvent.key) {
        case 'ArrowDown':
        case 'ArrowUp':
          if (keyEvent.shiftKey) return;
          keyEvent.preventDefault();
          if (!keyEvent.repeat) {
            open(
              keyEvent.key === 'ArrowUp' ? 'last' : 'first',
              changeOf('trigger', keyEvent),
            );
          }
          return;
        case 'ArrowLeft':
        case 'ArrowRight':
          if (!isSingle || isReadOnly()) return;
          if (keyEvent.shiftKey || keyEvent.altKey) return;
          keyEvent.preventDefault();
          step(keyEvent.key === 'ArrowRight' ? 1 : -1, keyEvent);
          return;
      }
      if (!isSingle || isReadOnly()) return;
      const current = value.get()[0] ?? null;
      const result = typeahead.handleKey(keyEvent, (query) => {
        const options = collection();
        // In the trigger's language, as Autocomplete filters.
        const trigger = partElement(ctx, 'trigger');
        return findByText(query, {
          keys: options.keys,
          getTextValue: (key) => options.get(key)?.textValue ?? '',
          isDisabled: (key) => !options.isEnabled(key),
          fromKey: current,
          collator: searchCollator(trigger ? localeOf(trigger) : undefined),
        });
      });
      if (!result.isHandled) return;
      keyEvent.preventDefault();
      choose(result.key, keyEvent);
    };

    // Press, drag and release (Pointer and touch): where the mouse or pen
    // press that opened the list went down, until it is released.
    let drag: { pointerId: number; x: number; y: number } | null = null;
    let endDrag: (() => void) | undefined;

    const onTriggerPointerDown = (pointerEvent: PointerEvent) => {
      if (pointerEvent.button !== 0 || pointerEvent.pointerType === 'touch') {
        return;
      }
      const element = triggerElement();
      if (!element || isDisabled()) return;
      // Before opening, which moves focus into the list; the press itself
      // doesn't focus the trigger, or its mousedown would take focus back.
      focusTrigger();
      if (isOpen.get()) {
        close(changeOf('trigger', pointerEvent));
        return;
      }
      endDrag?.();
      drag = {
        pointerId: pointerEvent.pointerId,
        x: pointerEvent.clientX,
        y: pointerEvent.clientY,
      };
      // After the options' own handlers, which run before the document's.
      const document = element.ownerDocument;
      const onEnd = (endEvent: PointerEvent) => {
        if (endEvent.pointerId === drag?.pointerId) endDrag?.();
      };
      document.addEventListener('pointerup', onEnd);
      document.addEventListener('pointercancel', onEnd);
      endDrag = () => {
        drag = null;
        endDrag = undefined;
        document.removeEventListener('pointerup', onEnd);
        document.removeEventListener('pointercancel', onEnd);
      };
      open('first', changeOf('trigger', pointerEvent));
    };
    ctx.effect(() => () => endDrag?.());

    const onOptionPointerUp = (key: string, pointerEvent: PointerEvent) => {
      const from = drag;
      if (!from || pointerEvent.pointerId !== from.pointerId) return;
      endDrag?.();
      const distance = Math.hypot(
        pointerEvent.clientX - from.x,
        pointerEvent.clientY - from.y,
      );
      if (distance >= DRAG_DISTANCE) {
        list.api.activate(key, changeOf('option', pointerEvent));
      }
    };

    /**
     * Tab closes the list and moves on from the trigger, past the popup
     * (Keyboard, Resolved questions 5).
     */
    const onPopoverKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Tab' || keyEvent.defaultPrevented) return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const element = triggerElement();
      const popup = partElement(ctx, 'popover');
      if (!element || !popup || !isOpen.get()) return;
      keyEvent.preventDefault();
      close(changeOf('blur', keyEvent));
      // Inside an open dialog or a modal popover, Tab wraps within it, as
      // it would from the closed trigger.
      const container = containingScopeOf(element);
      const options = {
        isTabbable: true,
        accept: (candidate: Element) => !popup.contains(candidate),
      };
      const walker = focusableWalker(
        container ?? element.ownerDocument.body,
        options,
      );
      walker.currentNode = element;
      let next = (
        keyEvent.shiftKey ? walker.previousNode() : walker.nextNode()
      ) as HTMLElement | null;
      if (!next && container) {
        next = keyEvent.shiftKey
          ? lastFocusable(container, options)
          : firstFocusable(container, options);
      }
      (next ?? element).focus();
    };

    /** A press on the label focuses the trigger as the keyboard would. */
    const onLabelClick = () => {
      const element = triggerElement();
      if (!element || isDisabled()) return;
      modalityTrackerFor(element)?.set('keyboard');
      element.focus();
    };

    // The hidden <select> (Resolved questions 11): its options, the
    // selection, autofill, form reset and validation.
    let initial: readonly string[] | undefined;
    /** The collection's options the hidden <select> was last written from. */
    let written: readonly unknown[] | undefined;
    /** The selected keys with no item it was last written with. */
    let writtenMissing = '';
    /**
     * The placeholder, one option per item and one per selected key with no
     * item, unless they're there: a key with no item stays in the value
     * (Value), so the form submits it and `required` sees it.
     */
    const writeOptions = (
      element: HTMLSelectElement,
      options: ReturnType<typeof collection>['options'],
      missing: readonly string[],
    ) => {
      // Comparing 10,000 options on each value change costs more than the
      // change itself, so an unchanged collection is checked by count only.
      const missingId = missing.join('\n');
      if (
        options === written &&
        missingId === writtenMissing &&
        element.options.length === options.length + missing.length + 1
      )
        return;
      written = options;
      writtenMissing = missingId;
      const wanted: [string, string][] = [
        ['', ''],
        ...options.map((option): [string, string] => [
          option.key,
          option.textValue,
        ]),
        // Text it doesn't show, as the value part doesn't.
        ...missing.map((key): [string, string] => [key, '']),
      ];
      const current = Array.from(element.options);
      const isSame =
        current.length === wanted.length &&
        current.every(
          (option, index) =>
            option.value === wanted[index]![0] &&
            option.text === wanted[index]![1],
        );
      if (isSame) return;
      const document = element.ownerDocument;
      const toOption = ([key, text]: [string, string]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = text;
        return option;
      };
      // The placeholder stays a child of the <select>, which `required`
      // needs; the items go in one <optgroup>, filled before it is inserted:
      // WebKit lays out a rendered <select> again for each <option> inserted
      // as its child, 8 s for 10,000 (Listbox virtualization spec, Resolved
      // questions 9).
      const group = document.createElement('optgroup');
      group.append(...wanted.slice(1).map(toOption));
      element.replaceChildren(toOption(wanted[0]!), group);
    };
    const syncHiddenSelect = (
      element: HTMLSelectElement,
      selected: readonly string[] = value.get(),
    ) => {
      const all = collection();
      const isMany = isMultiple();
      if (element.multiple !== isMany) element.multiple = isMany;
      writeOptions(
        element,
        all.options,
        selected.filter((key) => key !== '' && all.get(key) === undefined),
      );
      // The attribute too, which a form reset goes back to.
      const keys = new Set(selected);
      for (const option of element.options) {
        const isSelected = option.value !== '' && keys.has(option.value);
        if (option.defaultSelected !== isSelected) {
          option.defaultSelected = isSelected;
        }
        if (option.selected !== isSelected) option.selected = isSelected;
      }
    };
    const hiddenSelect = () =>
      partElement(ctx, 'hiddenSelect') as HTMLSelectElement | null;

    // In a form, the form holds the value: the key in single mode, read in
    // the mode of the moment (Form spec, Fields in a form). The keys are
    // kept while the form's value is the same, so reading them changes
    // nothing.
    let fromForm: unknown;
    let asKeys: readonly string[] = [];
    labelling.api.bindValue({
      value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toForm: (keys) => (isMultiple() ? keys : (keys[0] ?? null)),
      toField: (next) => {
        if (Object.is(next, fromForm)) return asKeys;
        fromForm = next;
        asKeys = Array.isArray(next)
          ? (next as readonly string[])
          : typeof next === 'string'
            ? [next]
            : [];
        return asKeys;
      },
      kind: 'select',
      defaultTrigger: 'change',
      isFocusWithin: () => focusWithin.isFocusWithin(),
      holdsFocus: () => focusWithin.holdsFocus(),
      focusTarget: triggerElement,
      submitControls: () => {
        const element = hiddenSelect();
        return element ? [element] : [];
      },
      isControlSubmitted: false,
    });
    /**
     * Sets the value with the hidden select already holding it, as a native
     * select does before its `change`: a `valueChange` listener's FormData
     * has the new value. A controlled value the consumer didn't take goes
     * back.
     */
    const setValue = (next: readonly string[], change?: ChangeOptions) => {
      const element = hiddenSelect();
      if (element) syncHiddenSelect(element, next);
      // A controlled value the consumer didn't take, or a cancelled one,
      // goes back in the hidden select.
      const isTaken = value.set(next, change);
      if (element && (!isTaken || value.isControlled())) {
        syncHiddenSelect(element);
      }
    };
    const hiddenSnapshot = ctx.memo(
      () => [collection(), value.get(), props.selectionMode()] as const,
      (options, keys, mode) => ({ options, keys, mode }),
    );
    ctx.watch(hiddenSnapshot, () => {
      const element = hiddenSelect();
      if (element) syncHiddenSelect(element);
    });
    partEffect(ctx, 'hiddenSelect', (part) => {
      const element = part as HTMLSelectElement;
      initial ??= value.get();
      syncHiddenSelect(element);
      const style = element.style;
      for (const [name, setting] of Object.entries(VISUALLY_HIDDEN)) {
        style.setProperty(name, setting);
      }
      // Browser autofill.
      const onChange = (changeEvent: Event) =>
        ctx.batch(() => {
          const keys = Array.from(
            element.selectedOptions,
            (option) => option.value,
          ).filter(Boolean);
          const next = isMultiple() ? keys : keys.slice(0, 1);
          if (!isSameKeys(next, value.get())) {
            setValue(next, changeOf('input', changeEvent));
          }
          syncHiddenSelect(element);
        });
      // The browser focuses the first invalid control it reports (a submit,
      // `reportValidity()`), and autofill may focus it: the trigger takes
      // focus. `invalid` itself moves none, since every invalid control in
      // the form gets one and `checkValidity()` sends it too; focus that
      // follows it in the same task shows, as React Aria shows it.
      let isReporting = false;
      let handOff: ReturnType<typeof setTimeout> | undefined;
      const onInvalid = () => {
        isReporting = true;
        setTimeout(() => {
          isReporting = false;
        });
      };
      const onFocus = () => {
        const trigger = triggerElement();
        if (!trigger) return;
        if (!isReporting) {
          trigger.focus();
          return;
        }
        // A task later, once the browser has shown its message on the
        // hidden select: losing focus then closes it. Moved during the
        // browser's own focus(), Firefox's message stayed over the page
        // until a click, taking the presses under it (#189). Focus the page
        // moved on meanwhile stays where it went.
        clearTimeout(handOff);
        handOff = setTimeout(() => {
          const root = element.getRootNode() as Document | ShadowRoot;
          if (root.activeElement !== element) return;
          modalityTrackerFor(trigger)?.set('keyboard');
          trigger.focus();
        });
      };
      // Form reset goes back to the default, as NumberField's does:
      // defaultValue when uncontrolled, even one set after mount, and for a
      // controlled select without one, the value it mounted with, reported
      // as `setValue()` does.
      const form = element.form;
      const onReset = (resetEvent: Event) => {
        if (initial === undefined) return;
        ctx.batch(() => {
          value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: isSameKeys,
            beforeReport: (next) => syncHiddenSelect(element, next),
          });
          if (value.isControlled()) syncHiddenSelect(element);
        });
      };
      element.addEventListener('change', onChange);
      element.addEventListener('input', onChange);
      element.addEventListener('invalid', onInvalid);
      element.addEventListener('focus', onFocus);
      const stopReset = form ? onFormReset(form, onReset) : undefined;
      return () => {
        element.removeEventListener('change', onChange);
        element.removeEventListener('input', onChange);
        element.removeEventListener('invalid', onInvalid);
        element.removeEventListener('focus', onFocus);
        stopReset?.();
        clearTimeout(handOff);
        for (const name of Object.keys(VISUALLY_HIDDEN)) {
          style.removeProperty(name);
        }
      };
    });

    // Put back by the browser after the start (#583).
    const writeHidden = () => {
      const element = hiddenSelect();
      if (element) syncHiddenSelect(element);
    };
    const heldKeys = () =>
      Array.from(
        hiddenSelect()?.selectedOptions ?? [],
        (option) => option.value,
      ).filter(Boolean);
    followRestored(ctx, hiddenSelect, {
      held: heldKeys,
      value: () => value.get(),
      isControlled: value.isControlled,
      take: (keys) => {
        if (labelling.api.isDisabled() || labelling.api.isReadOnly()) {
          writeHidden();
          return false;
        }
        // A value whose option hasn't loaded yet can't be in the `<select>`.
        const current = value.get();
        const options = collection();
        const stay = current.filter(
          (key) => keys.includes(key) || !options.get(key),
        );
        // Nor can a person pick one that the page has disabled since.
        const added = keys.filter(
          (key) => !current.includes(key) && !options.get(key)?.isDisabled,
        );
        const picked = added.length > 0 ? added.slice(0, 1) : current;
        const next = isMultiple()
          ? [...stay, ...added]
          : keys.length === 0
            ? stay
            : picked;
        if (hasSameKeys(next, current)) {
          writeHidden();
          return false;
        }
        setValue(
          next,
          changeOf('input', undefined, hiddenSelect() ?? undefined),
        );
        return true;
      },
      write: writeHidden,
    });

    if (isDevelopmentMode) {
      // A select needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const element = triggerElement();
          if (
            !element ||
            element.hasAttribute('aria-label') ||
            element.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'select: the select has no name. Render a label part, or give it ' +
              'labelledBy or an aria-label on the trigger.',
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
      field: labelling,
      list,
      layer,
      trigger,
      tooltip,
      valueText,
      isPlaceholder,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      onTriggerKeyDown,
      onTriggerPointerDown,
      onOptionPointerUp,
      onPopoverKeyDown,
      onLabelClick,
      // As Enter on the trigger opens it (spec, Actions).
      open: () => open('first'),
      close: () => close(),
      /**
       * Sets the value at once: the agent bridge's path (agent bridge
       * spec, Runtime changes 3). Refused while disabled or read-only.
       */
      choose: (next: readonly string[], change: ChangeOptions): boolean => {
        if (labelling.api.isDisabled() || labelling.api.isReadOnly()) {
          return false;
        }
        setValue(next, change);
        return true;
      },
    };
  },
  expose({ props, api }) {
    const list = api.list.state();
    return {
      value: keysOf(props.value.get()),
      valueText: api.valueText(),
      isPlaceholder: api.isPlaceholder(),
      selectionMode: props.selectionMode(),
      isOpen: props.isOpen.get(),
      focusedKey: list.focusedKey,
      isEmpty: list.isEmpty,
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
      isVirtualized: list.isVirtualized,
      renderedKeys: list.renderedKeys,
      renderedSections: list.renderedSections,
    };
  },
  connect({ props, api }) {
    const fieldParts = api.field.connect();
    const listParts = api.list.connect();
    const layerParts = api.layer.connect();
    const buttonParts = api.trigger.connect();
    const buttonRoot = buttonParts.root as DomPartProps;
    const isOpen = props.isOpen.get();
    const isMultiple = props.selectionMode() === 'multiple';
    const isDisabled = api.field.api.isDisabled();
    const isReadOnly = api.field.api.isReadOnly();
    const state = {
      'data-open': flag(isOpen),
      'data-entering': flag(api.layer.api.isEntering()),
      'data-exiting': flag(api.layer.api.isExiting()),
      'data-disabled': flag(isDisabled),
      'data-readonly': flag(isReadOnly),
      'data-required': flag(props.isRequired()),
      'data-invalid': flag(api.field.api.isInvalid()),
      'data-validating': flag(api.field.api.status() === 'validating'),
      'data-multiple': flag(isMultiple),
      'data-placeholder': flag(api.isPlaceholder()),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const control = fieldParts.control;
    const listRoot = listParts.list as DomPartProps;
    // Button's pointer, hover and focus handling. Its keys are left out:
    // the trigger opens on keydown, and Enter and Space never press it.
    const {
      keydown: _keydown,
      keyup: _keyup,
      ...buttonHandlers
    } = buttonRoot.on ?? ({} as DomHandlers);
    const trigger: DomPartProps = {
      attrs: {
        ...buttonRoot.attrs,
        ...control.attrs,
        // After Field's references (items spec, Select's trigger tooltip).
        ...relationAttributes(api.tooltip, {
          labelledBy: control.attrs['aria-labelledby'],
          describedBy: control.attrs['aria-describedby'],
        }),
        role: 'combobox',
        'aria-haspopup': 'listbox',
        'aria-expanded': String(isOpen),
        'aria-controls': listRoot.attrs.id,
        'aria-readonly': isReadOnly ? 'true' : undefined,
        ...state,
      },
      on: mergeHandlers(
        buttonHandlers,
        {
          pointerdown: api.onTriggerPointerDown,
          keydown: api.onTriggerKeyDown,
        },
        // Escape on the trigger while the list is open, as Popover's.
        { keydown: api.layer.api.onTriggerKeyDown },
      ),
    };
    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    const isNativelyDisabled = api.field.api.isNativelyDisabled();
    const popoverRoot = layerParts.root as DomPartProps;
    const placeholder = props.placeholder() ?? '';
    return {
      root: withState(fieldParts.root),
      label: {
        attrs: { ...fieldParts.label.attrs, for: undefined, ...state },
        on: { click: api.onLabelClick },
      },
      triggerFrame: withState(buttonParts.frame),
      trigger: nativelyDisabled(trigger, isNativelyDisabled),
      triggerExtras: withState(buttonParts.extras),
      value: {
        attrs: state,
        properties: {
          textContent: api.isPlaceholder() ? placeholder : api.valueText(),
        },
      },
      anchor: withState(layerParts.anchor),
      popover: {
        ...popoverRoot,
        attrs: {
          ...popoverRoot.attrs,
          // The list inside is the popup; without a role, Chromium makes the
          // box an unnamed group (Resolved questions 7).
          role: 'presentation',
          tabindex: undefined,
          'aria-labelledby': undefined,
          'aria-describedby': undefined,
          ...state,
        },
        on: { keydown: api.onPopoverKeyDown },
      },
      arrow: withState(layerParts.arrow),
      scroller: listParts.scroller,
      list: {
        ...listRoot,
        attrs: {
          ...listRoot.attrs,
          'aria-labelledby': control.attrs['aria-labelledby'],
          // Popover focuses it on open, and Listbox hands focus on to the
          // option Select made its tab stop (Focus).
          'data-autofocus': '',
          ...state,
        },
      },
      empty: withState(listParts.empty),
      close: withState(layerParts.close),
      description: withState(fieldParts.description),
      error: withState(fieldParts.error),
      errorText: withState(fieldParts.errorText),
      hiddenSelect: {
        attrs: {
          'aria-hidden': 'true',
          tabindex: '-1',
          // `multiple` is set with the options: React resets a <select>'s
          // selection when its `multiple` prop changes.
          required: flag(props.isRequired()),
          disabled: flag(isNativelyDisabled),
          ...api.field.api.submitAttrs(),
        },
      },
    };
  },
  connectItem({ api }, part, key) {
    const item = api.list.connectItem(part, key) as DomItemPartProps;
    if (part !== 'option') return item as ItemPartProps;
    const result: DomItemPartProps = {
      ...item,
      on: mergeHandlers(item.on ?? {}, {
        pointerup: (pointerEvent) =>
          api.onOptionPointerUp(key, pointerEvent as PointerEvent),
      }),
    };
    return result as ItemPartProps;
  },
  // The agent bridge's select (agent bridge spec, Components): its value
  // is set without opening it, since its options are data.
  agent: {
    kind: 'select',
    state: {
      open: (state) => state.isOpen,
      value: (state) =>
        listValue(state.value, state.selectionMode === 'multiple'),
      multiple: (state) => state.selectionMode === 'multiple',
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
    items: (api) => collectionItems(api.list.api.collection()),
    isClosed: true,
  },
});
