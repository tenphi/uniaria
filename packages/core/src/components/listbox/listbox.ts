/**
 * Listbox, from the approved spec (`./spec.md`): Field composed on a
 * `role="listbox"` list whose options are item parts (Item parts), one per
 * item of `items`. Focus roves between the options (Resolved questions 4);
 * selection is a list of keys in both modes (Resolved questions 5), changed
 * by presses, Enter and Space, and in multiple mode by ranges from an anchor
 * (Resolved questions 9). Arrows, Home, End, the page keys and typeahead
 * move focus only.
 *
 * In virtual focus (`shouldUseVirtualFocus`, Combobox's), DOM focus stays
 * in the composing component's input: the highlighted option is state the
 * component moves through the api, and nothing in the list takes focus.
 *
 * Item props are cached per key, so every change an option shows is
 * reported with `ctx.invalidateItems()`: the watches below name the keys
 * whose focus, tab stop, hover, press or selection changed.
 *
 * With a `virtualizer` (`./virtualization.md`) only `renderedKeys` are
 * rendered: the options in and near the view, and the pins (the focused
 * option, the tab stop, the highlighted and pressed options, and the
 * target of a move), which `./virtual-list.ts` lays out. A move to an
 * option outside the view pins it, scrolls to its position, and focuses it
 * once its element attaches.
 *
 * From the items spec: an option's `optionExtras` (badges, counts, icons)
 * describe it after its description, and one tooltip for every option
 * comes through `optionTooltip`, driven by hover and visible focus.
 *
 * A disabled `<fieldset>` around it disables it as `isDisabled` does (Field
 * spec, A disabled fieldset; owner, 2026-12-08, #362): its Field follows
 * the set, and the list and every option read their disabled state from
 * it.
 */

import {
  arrowDirection,
  createListCollection,
  createSelection,
  createTypeahead,
  defaultAccessors,
  findByText,
  searchCollator,
} from '../../collections';
import type { ListCollection } from '../../collections';
import {
  changeOf,
  createFocusWithin,
  createItemPress,
  holdsFocusable,
  isComposing,
  isDevelopmentMode,
  isMac,
  isRtl,
  localeOf,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import { markRecoverable } from '../../dom/focus-recovery';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { collectionItems, listValue, toKeys } from '../agent';
import { labelControl, labellingProps } from '../field/labelling';
import { keysOf } from './keys';
import type { OptionTooltipSource } from '../tooltip/link';
import { linkOptionTooltip, optionTooltipLink } from '../tooltip/link';
import {
  createVirtualList,
  renderedKeysChange,
  virtualProps,
} from './virtual-list';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** What the option tooltip reads from a list (items spec, Option tooltips). */
interface OptionTooltipList {
  /** The option with focus, or the highlighted one with virtual focus. */
  focusedKey(): string | null;
  hoveredKey(): string | null;
  isFocusVisible(): boolean;
  isHighlightVisible(): boolean;
}

/**
 * The option tooltip's source for Listbox, Select and Combobox: hover,
 * visible focus or the visible highlight, and each option's `optionLabel`
 * and `optionDescription` while rendered, else the option.
 */
export function optionTooltipSource(
  ctx: { itemElement(part: string, key: string): unknown },
  list: OptionTooltipList,
  options: {
    readonly isVirtual: () => boolean;
    readonly keyParts: readonly string[];
  },
): OptionTooltipSource {
  const element = (part: string, key: string) =>
    (ctx.itemElement(part, key) as HTMLElement | null) ?? null;
  return {
    hoveredKey: list.hoveredKey,
    focusedKey: () => {
      const isVisible = options.isVirtual()
        ? list.isHighlightVisible()
        : list.isFocusVisible();
      return isVisible ? list.focusedKey() : null;
    },
    option: (key) => element('option', key),
    text: (key) => {
      const parts = ['optionLabel', 'optionDescription']
        .map((part) => element(part, key))
        .filter((part): part is HTMLElement => part !== null);
      if (parts.length > 0) return parts;
      const option = element('option', key);
      return option ? [option] : [];
    },
    keyParts: options.keyParts,
    pressPart: 'list',
  };
}

type Orientation = 'vertical' | 'horizontal';
type SelectionMode = 'single' | 'multiple';

/** Keys present in one list and not the other. */
function difference(
  a: readonly string[],
  b: readonly string[],
): readonly string[] {
  const inA = new Set(a);
  const inB = new Set(b);
  return [
    ...a.filter((key) => !inB.has(key)),
    ...b.filter((key) => !inA.has(key)),
  ];
}

/** The nearest box that scrolls `element` along the list's axis. */
function scrollerOf(
  element: HTMLElement,
  isVertical: boolean,
): HTMLElement | null {
  const view = element.ownerDocument.defaultView;
  for (
    let node = element.parentElement;
    node && view;
    node = node.parentElement
  ) {
    const style = view.getComputedStyle(node);
    const overflow = isVertical ? style.overflowY : style.overflowX;
    const scrolls = isVertical
      ? node.scrollHeight > node.clientHeight
      : node.scrollWidth > node.clientWidth;
    if (scrolls && /auto|scroll|overlay/.test(overflow)) return node;
  }
  const page = element.ownerDocument.scrollingElement as HTMLElement | null;
  if (!page) return null;
  const scrolls = isVertical
    ? page.scrollHeight > page.clientHeight
    : page.scrollWidth > page.clientWidth;
  return scrolls ? page : null;
}

export const listbox = defineBehavior({
  name: 'listbox',
  parts: ['root', 'label', 'scroller', 'list', 'description', 'error', 'empty'],
  itemParts: [
    'option',
    'optionLabel',
    'optionDescription',
    'optionExtras',
    'group',
    'groupLabel',
  ],
  links: [optionTooltipLink],
  props: {
    // The element reads them from its option and group parts while the
    // consumer sets none (Resolved questions 3).
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: { items: { item: 'option', section: 'group' } },
    }),
    getKey: prop<(item: never) => string>(defaultAccessors.getKey, {
      attribute: false,
    }),
    getTextValue: prop<(item: never) => string>(defaultAccessors.getTextValue, {
      attribute: false,
    }),
    isItemDisabled: prop<(item: never) => boolean>(
      defaultAccessors.isDisabled,
      { attribute: false },
    ),
    getChildren: prop<(item: never) => readonly unknown[] | undefined>(
      defaultAccessors.getChildren,
      { attribute: false },
    ),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    value: bindable<readonly string[]>([], { attribute: false }),
    selectionMode: prop<SelectionMode>('single'),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    isRequired: prop(false),
    isInvalid: prop(false),
    orientation: prop<Orientation>('vertical'),
    shouldFocusWrap: prop(false),
    shouldFocusOnHover: prop(false),
    // Set by a component that keeps focus in its own input (Combobox).
    shouldUseVirtualFocus: prop(false, { attribute: false }),
    // Field's `controlId`: the list's id where it has none of its own.
    listId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'list',
    }),
    // A listbox can't be labelled natively.
    ...labellingProps('span'),
    // Virtualization (`./virtualization.md`, Props).
    ...virtualProps,
  },
  events: {
    action: event<string>(),
    focusChange: event<boolean>(),
    renderedKeysChange,
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, {
      control: 'list',
      // A list has no form value, so no error of a form's (Form spec).
      parts: { errorText: null },
      controlId: props.listId,
    });
    // Its own `isDisabled`, or a disabled fieldset around it, which its
    // Field follows (Field spec, A disabled fieldset).
    const isDisabled = () => labelling.api.isDisabled();
    const focusWithin = createFocusWithin(ctx, {
      part: 'list',
      isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    // Built once per items; the accessors are read with them.
    const collection = ctx.memo(
      () => [props.items(), props.disabledKeys()] as const,
      (items, disabledKeys): ListCollection<unknown> => {
        const list = createListCollection<unknown>(
          items,
          {
            getKey: props.getKey() as (item: unknown) => string,
            getTextValue: props.getTextValue() as (item: unknown) => string,
            isDisabled: props.isItemDisabled() as (item: unknown) => boolean,
            getChildren: props.getChildren() as (
              item: unknown,
            ) => readonly unknown[] | undefined,
          },
          disabledKeys,
        );
        if (isDevelopmentMode) {
          if (list.duplicates.length > 0) {
            warn(
              `listbox: keys ${list.duplicates.map((key) => `"${key}"`).join(', ')} ` +
                'appear more than once; only the first of each is an option.',
            );
          }
          const silent = list.options.filter((option) => !option.textValue);
          if (silent.length > 0) {
            warn(
              `listbox: options ${silent.map(({ key }) => `"${key}"`).join(', ')} ` +
                'have no textValue, so typeahead never finds them.',
            );
          }
        }
        return list;
      },
    );
    const value = () => keysOf(props.value.get());
    const selected = ctx.memo(
      () => [value()] as const,
      (keys) => new Set(keys),
    );
    const isMultiple = () => props.selectionMode() === 'multiple';
    const isVertical = () => props.orientation() !== 'horizontal';
    const isVirtual = () => props.shouldUseVirtualFocus();
    const isEnabled = (key: string) =>
      !isDisabled() && collection().isEnabled(key);

    /** The option with DOM focus. */
    const focusedKey = ctx.state<string | null>(null);
    /** The option focused last, where Tab comes back to. */
    const lastFocused = ctx.state<string | null>(null);
    const hoveredKey = ctx.state<string | null>(null);
    // Virtual focus: the highlighted option, and whether the keyboard moved
    // it there (its focus-visible).
    const highlightedKey = ctx.state<string | null>(null);
    const isHighlightVisible = ctx.state(false);
    /** The option focused before a pointer press moved focus. */
    let focusBeforePress: string | null = null;
    /**
     * Virtualized: the option a move went to before it was rendered, pinned
     * until its element attaches and takes focus (Focus).
     */
    const target = ctx.state<string | null>(null);

    // Tab enters at the option focused last, else the first selected, else
    // the first enabled one (the APG); none when nothing can take focus.
    const tabStop = ctx.memo(
      () =>
        [collection(), lastFocused.get(), selected(), isDisabled()] as const,
      (list, last, keys, isDisabled): string | null => {
        if (isDisabled) return null;
        if (last !== null && list.isEnabled(last)) return last;
        if (keys.size > 0) {
          const first = list.options.find(
            (option) => !option.isDisabled && keys.has(option.key),
          );
          if (first) return first.key;
        }
        return list.first();
      },
    );

    // Item ids are made from the list's id, whoever gave it.
    const base = () => ctx.ids.list;
    const optionElement = (key: string) =>
      ctx.itemElement('option', key) as HTMLElement | null;

    const virtual = createVirtualList(ctx, {
      collection,
      virtualizer: props.virtualizer,
      itemSize: props.itemSize,
      shouldMeasureItems: props.shouldMeasureItems,
      overscan: props.overscan,
      initialItemCount: props.initialItemCount,
      isVertical,
      pins: () => [
        focusedKey.get(),
        tabStop(),
        highlightedKey.get(),
        press.pressedKey(),
        target.get(),
      ],
    });
    ctx.watch(virtual.renderedKeys, (keys) => {
      ctx.emit('renderedKeysChange', {
        keys,
        sections: virtual.renderedSections(),
      });
    });

    /**
     * Scrolls an option into view: by its position while virtualized. Once
     * the store has flushed, as an element effect runs, so a list that opens
     * with it is shown by then.
     */
    const reveal = (key: string) =>
      ctx.afterFlush(() => {
        if (virtual.isOn()) virtual.scrollTo(key);
        else {
          optionElement(key)?.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
        }
      });

    // Each change an option shows names its keys (see the module notes).
    const invalidate = (...keys: (string | null)[]) => {
      ctx.invalidateItems(keys.filter((key): key is string => key !== null));
    };
    const follow = (read: () => string | null) =>
      ctx.watch(read, (key, previous) => invalidate(key, previous));
    follow(tabStop);
    follow(focusedKey.get);
    follow(hoveredKey.get);
    follow(highlightedKey.get);
    ctx.watch(isHighlightVisible.get, () => invalidate(highlightedKey.get()));
    ctx.watch(focusWithin.isFocusVisible, () => invalidate(focusedKey.get()));
    ctx.watch(value, (next, previous) => {
      ctx.invalidateItems(difference(next, previous));
    });
    // Every option follows it, from a prop or a fieldset.
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) hoveredKey.set(null);
      ctx.invalidateItems();
    });

    // Selection (Selection): presses, ranges from an anchor, select-all.
    const selection = createSelection<ChangeOptions>({
      collection,
      isMultiple,
      value,
      setValue: (next, change) => props.value.set(next, change),
      isReadOnly: props.isReadOnly,
      isDisabled,
    });

    /** A press, Enter or Space on an option (Selection). */
    const activate = (key: string, change: ChangeOptions) => {
      if (selection.toggle(key, change)) ctx.emit('action', key);
    };

    const extendTo = (
      target: string,
      from: string | null,
      change: ChangeOptions,
    ) => selection.extendTo(target, from, change);
    const selectAll = (change: ChangeOptions) => selection.selectAll(change);

    /**
     * Moves focus after a key, scrolling the option into view (Focus).
     * Virtualized, an option not rendered yet is pinned and takes focus
     * when its element attaches.
     */
    const moveTo = (key: string | null) => {
      if (key === null) return;
      const element = optionElement(key);
      if (virtual.isOn()) target.set(element ? null : key);
      if (!element && !virtual.isOn()) return;
      element?.focus({ preventScroll: true });
      reveal(key);
    };

    ctx.itemEffect('option', (key, element) => {
      if (key === target.get()) {
        target.set(null);
        if (focusWithin.isFocusWithin()) {
          (element as HTMLElement).focus({ preventScroll: true });
        }
      }
      // A row that unmounts under a resting pointer gets no pointerleave.
      return () => {
        if (hoveredKey.get() === key) hoveredKey.set(null);
      };
    });

    if (isDevelopmentMode) {
      // Extras act on nothing: an option can't hold controls (items spec,
      // Option extras). Once per list, for a list of a thousand rows.
      let hasWarned = false;
      ctx.itemEffect('optionExtras', (key, element) => {
        if (hasWarned || !holdsFocusable(element as Element)) return;
        hasWarned = true;
        warn(
          `listbox: the extras of option "${key}" hold a focusable element, ` +
            'which an option cannot contain. Keep badges, counts and icons ' +
            'there, and put actions outside the list.',
        );
      });
    }

    /**
     * Virtual focus: highlights `key`, or nothing. Moved by the keyboard, the
     * option is scrolled into view, as browsers don't do it for
     * `aria-activedescendant`.
     */
    const highlight = (key: string | null, isKeyboard: boolean) => {
      const target = key !== null && isEnabled(key) ? key : null;
      highlightedKey.set(target);
      isHighlightVisible.set(target !== null && isKeyboard);
      if (target === null || !isKeyboard) return;
      reveal(target);
    };

    /**
     * Page Up and Page Down: the farthest option within one visible height of
     * the list's scroll container from the focused one, as React Aria
     * measures; without one, the first or last option. Virtualized, from
     * the rows' positions, so it works off screen.
     */
    const pageFrom = (key: string, step: 1 | -1): string | null => {
      const paged = virtual.pageFrom(key, step);
      if (paged !== undefined) return paged;
      const list = collection();
      const element = optionElement(key);
      const isAlong = isVertical();
      const scroller = element ? scrollerOf(element, isAlong) : null;
      if (!element || !scroller) return step > 0 ? list.last() : list.first();
      const page = isAlong ? scroller.clientHeight : scroller.clientWidth;
      const from = element.getBoundingClientRect();
      let target: string | null = null;
      for (
        let at = step > 0 ? list.next(key) : list.previous(key);
        at !== null;
        at = step > 0 ? list.next(at) : list.previous(at)
      ) {
        const rect = optionElement(at)?.getBoundingClientRect();
        if (!rect) continue;
        const distance =
          step > 0
            ? isAlong
              ? rect.bottom - from.bottom
              : rect.right - from.right
            : isAlong
              ? from.top - rect.top
              : from.left - rect.left;
        if (target !== null && distance > page) break;
        target = at;
      }
      return target ?? key;
    };

    const typeahead = createTypeahead();
    const search = (query: string, fromKey: string) => {
      const list = collection();
      // In the list's language, as Autocomplete filters.
      const element = partElement(ctx, 'list') ?? partElement(ctx, 'root');
      return findByText(query, {
        keys: list.keys,
        getTextValue: (key) => list.get(key)?.textValue ?? '',
        isDisabled: (key) => !list.isEnabled(key),
        fromKey,
        collator: searchCollator(element ? localeOf(element) : undefined),
      });
    };

    /** Keys on a focused option (Keyboard). */
    const onOptionKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled()) return;
      const list = collection();
      const view = keyEvent.view ?? globalThis.window;
      const isAppleKey = view ? isMac(view) : false;
      const isMod = isAppleKey ? keyEvent.metaKey : keyEvent.ctrlKey;
      const isRange = keyEvent.shiftKey && isMultiple();
      const isPlain =
        !keyEvent.altKey && !keyEvent.ctrlKey && !keyEvent.metaKey;
      const wrap = props.shouldFocusWrap();

      // Right to left, the horizontal arrows swap, as in RadioGroup.
      const element = partElement(ctx, 'list');
      const direction = arrowDirection(keyEvent.key, {
        axis: isVertical() ? 'vertical' : 'horizontal',
        isRtl: !isVertical() && isRtl(element),
      });

      const go = (target: string | null) => {
        keyEvent.preventDefault();
        if (target === null) return;
        if (isRange) extendTo(target, key, changeOf('navigation', keyEvent));
        moveTo(target);
      };

      if (direction !== null) {
        if (isPlain) {
          go(direction > 0 ? list.next(key, wrap) : list.previous(key, wrap));
        }
        return;
      }
      switch (keyEvent.key) {
        case 'Home':
        case 'End': {
          if (keyEvent.altKey) return;
          const target = keyEvent.key === 'Home' ? list.first() : list.last();
          keyEvent.preventDefault();
          if (target === null) return;
          // Only Ctrl+Shift (Cmd+Shift) extends; Shift alone moves.
          if (isRange && isMod) {
            extendTo(target, key, changeOf('navigation', keyEvent));
          }
          moveTo(target);
          return;
        }
        case 'PageDown':
        case 'PageUp':
          if (isPlain) go(pageFrom(key, keyEvent.key === 'PageDown' ? 1 : -1));
          return;
        case 'Enter':
          if (!isPlain) return;
          keyEvent.preventDefault();
          if (!keyEvent.repeat) activate(key, changeOf('option', keyEvent));
          return;
        case ' ':
          if (typeahead.isSearching(keyEvent.timeStamp)) break;
          if (!isPlain) return;
          keyEvent.preventDefault();
          if (keyEvent.repeat) return;
          if (isRange) {
            extendTo(key, key, changeOf('option', keyEvent));
            if (!props.isReadOnly()) ctx.emit('action', key);
          } else activate(key, changeOf('option', keyEvent));
          return;
        case 'a':
        case 'A':
          if (isMod && !keyEvent.altKey && !keyEvent.shiftKey && isMultiple()) {
            keyEvent.preventDefault();
            selectAll(changeOf('navigation', keyEvent));
            return;
          }
          break;
      }
      const result = typeahead.handleKey(keyEvent, (query) =>
        search(query, key),
      );
      if (!result.isHandled) return;
      keyEvent.preventDefault();
      if (result.key !== null && result.key !== key) moveTo(result.key);
    };

    /** Keys while the list itself has focus: no option could take it. */
    const onListKeyDown = (keyEvent: KeyboardEvent) => {
      const list = partElement(ctx, 'list');
      if (keyEvent.target !== list || keyEvent.defaultPrevented) return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const options = collection();
      const isEnd = ['End', 'ArrowUp', 'ArrowLeft'].includes(keyEvent.key);
      const isStart = ['Home', 'ArrowDown', 'ArrowRight'].includes(
        keyEvent.key,
      );
      if (!isEnd && !isStart) return;
      keyEvent.preventDefault();
      moveTo(isEnd ? options.last() : options.first());
    };

    /**
     * Focus on the list itself, from a click or a script while an option is
     * the tab stop, goes on to that option.
     */
    const onListFocusIn = (focusEvent: FocusEvent) => {
      if (focusEvent.target !== partElement(ctx, 'list')) return;
      if (isDisabled()) return;
      moveTo(tabStop());
    };

    const press = createItemPress(ctx, {
      element: optionElement,
      isDisabled: (key) => !isEnabled(key),
      shouldPreventFocusOnPress: isVirtual,
      onPress(key, pressEvent) {
        if (pressEvent.shiftKey && isMultiple()) {
          extendTo(key, focusBeforePress, changeOf('option', pressEvent));
          if (!props.isReadOnly()) ctx.emit('action', key);
          return;
        }
        activate(key, changeOf('option', pressEvent));
      },
    });
    follow(press.pressedKey);

    /**
     * The option's element, when a pointer event on it may hover it: a
     * mouse or pen, not touch or the mouse iOS emulates after one, and an
     * enabled option.
     */
    const hoverTarget = (
      key: string,
      pointerEvent: PointerEvent,
    ): HTMLElement | null => {
      if (pointerEvent.pointerType === 'touch' || !isEnabled(key)) return null;
      const element = optionElement(key);
      if (!element) return null;
      if (
        pointerEvent.pointerType === 'mouse' &&
        modalityTrackerFor(element)?.isEmulatingMouse()
      ) {
        return null;
      }
      return element;
    };

    const optionHandlers = (key: string) =>
      mergeHandlers(
        {
          pointerdown() {
            focusBeforePress = lastFocused.get();
          },
          mousedown(mouseEvent) {
            // A disabled option keeps focus where it was rather than
            // dropping it to the body, and Shift+click selects no text.
            if (!isEnabled(key) || (mouseEvent.shiftKey && isMultiple())) {
              mouseEvent.preventDefault();
            }
          },
          focusin(focusEvent) {
            const element = optionElement(key);
            if (!element || focusEvent.target !== element) return;
            focusedKey.set(key);
            lastFocused.set(key);
            // Recovery moves focus on from it once it leaves (below).
            markRecoverable(element);
          },
          focusout(focusEvent) {
            const element = optionElement(key);
            if (!element || focusEvent.target !== element) return;
            // Chromium reports a focused option's removal as focus leaving
            // for nowhere while the option is still connected. The
            // collection watch below, run once the removal is read, must
            // still find it focused to move focus on, so focus leaving for
            // nowhere is taken a task later, if the option is still there.
            if (focusEvent.relatedTarget === null) {
              element.ownerDocument.defaultView?.setTimeout(() => {
                if (
                  focusedKey.get() === key &&
                  element.isConnected &&
                  element.ownerDocument.activeElement !== element
                ) {
                  ctx.batch(() => focusedKey.set(null));
                }
              });
              return;
            }
            if (focusedKey.get() === key) focusedKey.set(null);
          },
          keydown: (keyEvent) => onOptionKeyDown(key, keyEvent),
          pointerenter(pointerEvent) {
            if (hoverTarget(key, pointerEvent)) hoveredKey.set(key);
          },
          // Hover focus follows a pointer that moves, never one resting
          // where an option appears or scrolls to: the browser marks what
          // lands under it too, and Enter would then pick an option the
          // user never pointed at (MenuList does the same).
          pointermove(pointerEvent) {
            if (!props.shouldFocusOnHover()) return;
            const element = hoverTarget(key, pointerEvent);
            if (!element) return;
            if (modalityTrackerFor(element)?.isRestingMove(pointerEvent)) {
              return;
            }
            hoveredKey.set(key);
            // A highlight the keys moved stays until a press, as keyboard
            // focus does below (React Aria).
            if (isVirtual()) {
              if (!isHighlightVisible.get() && focusedKey.get() !== key) {
                highlight(key, false);
              }
              return;
            }
            // Hover focus stays inside the list, and leaves keyboard focus
            // where it is.
            if (
              focusWithin.isFocusWithin() &&
              !focusWithin.isFocusVisible() &&
              element.ownerDocument.activeElement !== element
            ) {
              element.focus({ preventScroll: true });
            }
          },
          pointerleave() {
            if (hoveredKey.get() === key) hoveredKey.set(null);
          },
        },
        press.handlers(key),
      );

    // The focused option went away (its item removed or disabled): focus
    // moves to the next option of the old order still enabled, else the
    // previous, else the list. After the flush, so the list has its tab stop.
    ctx.watch(collection, (next, previous) => {
      const highlighted = highlightedKey.get();
      if (highlighted !== null && !next.isEnabled(highlighted)) {
        highlight(null, false);
      }
      const key = focusedKey.get();
      if (key === null || next.isEnabled(key)) return;
      const option = previous.get(key);
      if (!option) return;
      const isLeft = (each: { key: string }) =>
        each.key !== key && next.isEnabled(each.key);
      const target =
        previous.options.slice(option.index + 1).find(isLeft) ??
        previous.options.slice(0, option.index).reverse().find(isLeft);
      focusedKey.set(null);
      queueMicrotask(() => {
        if (target && virtual.isOn()) {
          moveTo(target.key);
          return;
        }
        const element =
          (target ? optionElement(target.key) : null) ??
          partElement(ctx, 'list');
        element?.focus({ preventScroll: true });
      });
    });

    // The empty part describes the list while it is empty, once rendered.
    const hasEmpty = ctx.state(false);
    partEffect(ctx, 'empty', () => {
      hasEmpty.set(true);
      return () => hasEmpty.set(false);
    });

    if (isDevelopmentMode) {
      // A listbox needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const list = partElement(ctx, 'list');
          if (
            !list ||
            list.hasAttribute('aria-label') ||
            list.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'listbox: the list has no name. Render a label part, or give it ' +
              'labelledBy or an aria-label.',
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

    const api = {
      focusedKey: () => (isVirtual() ? highlightedKey.get() : focusedKey.get()),
      isHighlightVisible: () => isHighlightVisible.get(),
      hoveredKey: () => hoveredKey.get(),
      isFocusVisible: focusWithin.isFocusVisible,
    };
    // The composed list in Select and Combobox sees no link: they drive it.
    linkOptionTooltip(
      ctx,
      optionTooltipSource(ctx, api, { isVirtual, keyParts: ['list'] }),
    );

    return {
      ...api,
      /**
       * Sets the selection at once: the agent bridge's path (agent bridge
       * spec, Runtime changes 3). Refused while disabled or read-only.
       */
      setValue: (next: readonly string[], change: ChangeOptions): boolean =>
        isDisabled() || props.isReadOnly()
          ? false
          : props.value.set(next, change),
      field: labelling,
      isDisabled,
      virtual,
      collection,
      selected,
      tabStop,
      base,
      pressedKey: press.pressedKey,
      isFocusWithin: focusWithin.isFocusWithin,
      hasEmpty: () => hasEmpty.get(),
      /** Where focus goes when the list next takes it (Select's open). */
      setTabStop: (key: string | null) => lastFocused.set(key),
      /** Chooses an option as a press would (Select's press and release). */
      activate,
      /** Virtual focus: the option the composing component highlights. */
      highlight,
      /** The option a page key moves to from `key` (Combobox's). */
      pageFrom,
      /** Scrolls an option into view without moving focus (Combobox's open). */
      reveal,
      optionHandlers,
      listHandlers: { keydown: onListKeyDown, focusin: onListFocusIn },
      isRendered: (part: string, key: string) =>
        ctx.itemElement(part, key) !== null,
      /**
       * Option extras describe their option while rendered, unless the
       * consumer hid them: a reference reads hidden content (accname,
       * step 2A).
       */
      isDescribedByExtras(key: string) {
        const extras = ctx.itemElement('optionExtras', key) as Element | null;
        return extras !== null && extras.getAttribute('aria-hidden') !== 'true';
      },
    };
  },
  expose({ props, api }) {
    return {
      value: keysOf(props.value.get()),
      selectionMode: props.selectionMode(),
      focusedKey: props.shouldUseVirtualFocus()
        ? api.focusedKey()
        : api.tabStop(),
      isEmpty: api.collection().options.length === 0,
      isDisabled: api.isDisabled(),
      isReadOnly: props.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: props.isInvalid(),
      isErrorShown: api.field.state().isErrorShown,
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
      isVirtualized: api.virtual.isOn(),
      renderedKeys: api.virtual.renderedKeys(),
      renderedSections: api.virtual.renderedSections(),
    };
  },
  connect({ props, ids, api }) {
    const { root, label, control, description, error } = api.field.connect();
    const isEmpty = api.collection().options.length === 0;
    const isDisabled = api.isDisabled();
    const isMultiple = props.selectionMode() === 'multiple';
    const state = {
      'data-readonly': flag(props.isReadOnly()),
      'data-multiple': flag(isMultiple),
      'data-orientation': props.orientation(),
      'data-empty': flag(isEmpty),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const isEmptyShown = isEmpty && api.hasEmpty();
    const describedBy =
      [control.attrs['aria-describedby'], isEmptyShown ? ids.empty : undefined]
        .filter(Boolean)
        .join(' ') || undefined;
    const isVirtualized = api.virtual.isOn();
    const list: DomPartProps = {
      attrs: {
        ...control.attrs,
        ...state,
        'data-virtualized': flag(isVirtualized),
        role: 'listbox',
        'aria-describedby': describedBy,
        'aria-orientation': props.orientation(),
        'aria-multiselectable': isMultiple ? 'true' : undefined,
        'aria-disabled': isDisabled ? 'true' : undefined,
        'aria-readonly': props.isReadOnly() ? 'true' : undefined,
        // The tab stop while no option can take focus (Focus). Otherwise
        // -1, or Firefox makes a list that scrolls a second tab stop. None
        // in virtual focus: focus stays in the input.
        tabindex: props.shouldUseVirtualFocus()
          ? undefined
          : !isDisabled && api.tabStop() === null
            ? '0'
            : '-1',
      },
      on: api.listHandlers,
      style: api.virtual.listStyle(),
    };
    const rootProps = withState(root);
    return {
      root: {
        ...rootProps,
        attrs: { ...rootProps.attrs, 'data-virtualized': flag(isVirtualized) },
      },
      // A listbox can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...label.attrs, for: undefined } }),
      // The box that scrolls, around the list (Anatomy): no tab stop of its
      // own, and no scroll anchoring on top of the engine's.
      scroller: {
        attrs: {
          tabindex: isVirtualized ? '-1' : undefined,
          'data-virtualized': flag(isVirtualized),
        },
        style: api.virtual.scrollerStyle(),
      },
      list,
      description: withState(description),
      error: withState(error),
      // Not one of Field's parts: it takes their state from the root.
      empty: {
        attrs: {
          id: ids.empty,
          hidden: flag(!isEmpty),
          ...state,
          'data-disabled': root.attrs['data-disabled'],
          'data-required': root.attrs['data-required'],
          'data-invalid': root.attrs['data-invalid'],
        },
      },
    };
  },
  connectItem({ props, api }, part, key) {
    const base = api.base();
    const isListDisabled = api.isDisabled();
    const common = {
      'data-disabled': flag(isListDisabled),
      'data-readonly': flag(props.isReadOnly()),
    };
    switch (part) {
      case 'optionLabel':
      case 'optionDescription':
      case 'optionExtras':
      case 'groupLabel':
        return {
          attrs: {
            id: itemId(base, part, key),
            role: part === 'groupLabel' ? 'presentation' : undefined,
            ...common,
          },
        };
      case 'group':
        return {
          attrs: {
            role: 'group',
            'aria-labelledby': api.isRendered('groupLabel', key)
              ? itemId(base, 'groupLabel', key)
              : undefined,
            ...common,
          },
          style: api.virtual.groupStyle(key),
        };
    }
    const option = api.collection().get(key);
    const isDisabled = isListDisabled || !option || option.isDisabled;
    const isSelected = api.selected().has(key);
    const isVirtual = props.shouldUseVirtualFocus();
    const isFocused = api.focusedKey() === key;
    const isFocusVisible = isVirtual
      ? api.isHighlightVisible()
      : api.isFocusVisible();
    const attrs = {
      role: 'option',
      id: itemId(base, 'option', key),
      tabindex:
        isDisabled || isVirtual
          ? undefined
          : api.tabStop() === key
            ? '0'
            : '-1',
      'aria-selected': String(isSelected),
      'aria-disabled': isDisabled ? 'true' : undefined,
      // Virtualized, where it sits in the whole list (ARIA).
      'aria-posinset': api.virtual.position(key)?.toString(),
      'aria-setsize': api.virtual.setSize()?.toString(),
      'aria-labelledby': api.isRendered('optionLabel', key)
        ? itemId(base, 'optionLabel', key)
        : undefined,
      'aria-describedby': references(
        api.isRendered('optionDescription', key)
          ? itemId(base, 'optionDescription', key)
          : undefined,
        api.isDescribedByExtras(key)
          ? itemId(base, 'optionExtras', key)
          : undefined,
      ),
      'data-selected': flag(isSelected),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocused && isFocusVisible),
      'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
      'data-pressed': flag(api.pressedKey() === key),
      ...common,
      'data-disabled': flag(isDisabled),
    };
    const result: DomPartProps = {
      attrs,
      on: api.optionHandlers(key),
      style: api.virtual.optionStyle(key),
    };
    return result as PartProps;
  },
  // The agent bridge's listbox (agent bridge spec, Components): its
  // options are its items, from its data.
  agent: {
    kind: 'listbox',
    state: {
      value: (state) =>
        listValue(state.value, state.selectionMode === 'multiple'),
      multiple: (state) => state.selectionMode === 'multiple',
    },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [keys]) => api.setValue(toKeys(keys), changeOf('action')),
      },
      clear: { run: (api) => api.setValue([], changeOf('clear')) },
    },
    items: (api) => collectionItems(api.collection()),
    isClosed: true,
  },
});
