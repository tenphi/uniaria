/**
 * The create option: a row after the options that offers the typed text as
 * a new value (TagField spec, Clearing and creating). It is no item, so it
 * has no key and isn't in the collection; Autocomplete treats it as the last
 * option through `api.addRow()`: the arrows and the page keys reach it, the
 * highlight and `aria-activedescendant` go to it, the option count includes
 * it, and it keeps the list open when nothing matches.
 *
 * Only a definition that offers it imports this file, so Autocomplete and
 * Combobox don't bundle it. Such a definition declares a `create` part and
 * calls `createCreateOption()` after it composes Autocomplete.
 */

import {
  createHover,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps, ItemInteractionContext } from '../../dom';
import { createPlainPress } from '../../dom/press';
import { preparePressable } from '../../dom/press-engine';
import type { ListCollection } from '../../collections';
import type { PartProps } from '../../runtime';

const PART = 'create';

/**
 * How many frames without a change of size the rows' layout takes to have
 * settled: a new row is rendered, then measured, each a frame or two.
 */
const SETTLED_FRAMES = 5;

/** Keys that move the caret, with any modifier: the highlight goes. */
const CARET_KEYS = ['Home', 'End', 'ArrowLeft', 'ArrowRight'];

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** A row after the options that is no item, as Autocomplete sees it. */
export interface AutocompleteRow {
  /** It is offered now, whether or not the list is open. */
  isOffered(): boolean;
  /** The highlight is on it. */
  isHighlighted(): boolean;
  /** Moves the highlight to it. */
  highlight(isKeyboard: boolean): void;
  /** Takes the highlight off it. */
  release(): void;
  /** Its element's id. */
  id(): string;
  /** The list's own style, with room for the row while it is virtualized. */
  listStyle(style: PartProps['style']): PartProps['style'];
  /** A key while the list shows; returns whether the row took it. */
  onKeyDown(keyEvent: KeyboardEvent): boolean;
}

/** What the row needs from Autocomplete's `api`. */
interface CreateSearch {
  addRow(row: AutocompleteRow): void;
  highlight(key: string | null, isKeyboard: boolean): void;
  readonly list: {
    readonly api: {
      collection(): ListCollection<unknown>;
      focusedKey(): string | null;
      highlight(key: string | null, isKeyboard: boolean): void;
      isHighlightVisible(): boolean;
      pageFrom(key: string, step: 1 | -1): string | null;
      readonly virtual: {
        isOn(): boolean;
        setSize(): number | undefined;
        listStyle(): PartProps['style'];
      };
    };
  };
}

interface CreateOptions {
  /** Whether the typed text can be a new value: once a part shows it. */
  isOffered(): boolean;
  shouldFocusWrap(): boolean;
  /** Adds the typed text: a press on the row, or Enter on it. */
  onCreate(event: unknown): void;
}

export function createCreateOption(
  ctx: ItemInteractionContext & {
    readonly ids: Readonly<Record<string, string>>;
  },
  search: CreateSearch,
  options: CreateOptions,
) {
  const list = search.list.api;
  // Offered only where the consumer renders the part, so a list without one
  // counts and moves as before. The element is read, not remembered, so a
  // list open from the start counts the row at once: counted a flush later,
  // it would be announced as a change. Its arrival is a change to the store,
  // which shows it.
  const arrivals = ctx.state(0);
  partEffect(ctx, PART, (element) => {
    arrivals.set(arrivals.get() + 1);
    return preparePressable(element);
  });
  const isOffered = () =>
    partElement(ctx, PART) !== null && options.isOffered();

  // Virtualized, each option says how many rows there are.
  ctx.watch(isOffered, () => {
    if (list.virtual.isOn()) ctx.invalidateItems();
  });

  const isOn = ctx.state(false);
  const isHighlighted = () =>
    isOn.get() && list.focusedKey() === null && isOffered();
  // It is no longer offered, or the pointer moved the highlight to an option.
  ctx.watch(
    () => isOn.get() && !isHighlighted(),
    (isLost) => {
      if (!isLost) return;
      isOn.set(false);
      if (list.focusedKey() === null) list.highlight(null, false);
    },
  );

  /** The height of the virtualized rows, in px; 0 without a virtualizer. */
  const rowsSize = () =>
    parseFloat(list.virtual.listStyle()?.['block-size'] ?? '0');

  let frame = 0;
  let view: Window | null = null;
  const stopFollowing = () => view?.cancelAnimationFrame(frame);
  ctx.effect(() => stopFollowing);
  /**
   * Scrolls the row into view after a key highlighted it. Virtualized, the
   * last rows are measured only then, which grows the list and pushes the
   * row down, so it is shown again until the layout settles. Never later:
   * rows measured as the user scrolls away would pull the view back.
   */
  const reveal = () => {
    const element = partElement(ctx, PART);
    if (!element) return;
    stopFollowing();
    view = element.ownerDocument.defaultView;
    let size = -1;
    let settledFrames = 0;
    const follow = () => {
      if (!isHighlighted()) return;
      if (rowsSize() === size) settledFrames++;
      else {
        size = rowsSize();
        settledFrames = 0;
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      if (list.virtual.isOn() && settledFrames < SETTLED_FRAMES) {
        frame = view?.requestAnimationFrame(follow) ?? 0;
      }
    };
    follow();
  };

  const highlight = (isKeyboard: boolean) => {
    search.highlight(null, false);
    // Listbox holds whether the keys moved the highlight, so a pointer
    // over an option doesn't take it from here either.
    list.highlight(null, isKeyboard);
    isOn.set(true);
    if (isKeyboard) ctx.afterFlush(reveal);
  };

  const onKeyDown = (keyEvent: KeyboardEvent): boolean => {
    const { key } = keyEvent;
    if (!isOffered()) return false;
    const isCurrent = isHighlighted();
    if (isCurrent && CARET_KEYS.includes(key)) {
      search.highlight(null, false);
      return false;
    }
    if (keyEvent.altKey) return false;
    const collection = list.collection();
    const current = list.focusedKey();
    const wrap = options.shouldFocusWrap();
    // Every option key leaves the row for `target`, or comes to it.
    const go = (target: string | null) => {
      if (target === null) highlight(true);
      else search.highlight(target, true);
    };
    if (key === 'Enter') {
      if (!isCurrent) return false;
      if (!keyEvent.repeat) options.onCreate(keyEvent);
    } else if (keyEvent.shiftKey) {
      return false;
    } else if (isCurrent) {
      const last = collection.last();
      if (key === 'ArrowDown') go(wrap ? collection.first() : null);
      else if (key === 'ArrowUp') go(last);
      else if (key === 'PageDown') go(null);
      else if (key === 'PageUp') {
        go(last === null ? null : (list.pageFrom(last, -1) ?? last));
      } else return false;
    } else if (
      // From the last option, or with none to go to first.
      (key === 'ArrowDown' && current === collection.last()) ||
      (key === 'PageDown' &&
        current !== null &&
        current === collection.last()) ||
      // From nothing, the end of the list; from its start, around it.
      (key === 'ArrowUp' &&
        (current === null || (wrap && current === collection.first())))
    ) {
      go(null);
    } else {
      return false;
    }
    keyEvent.preventDefault();
    return true;
  };

  search.addRow({
    isOffered,
    isHighlighted,
    highlight,
    release: () => isOn.set(false),
    id: () => ctx.ids[PART]!,
    // Virtualized rows leave the flow. While the row is offered their height
    // is padding, so the row follows them in the flow and the list is as
    // high as both.
    listStyle: (style) =>
      list.virtual.isOn() && isOffered()
        ? {
            ...style,
            'block-size': 'auto',
            'padding-block-start': style?.['block-size'],
          }
        : style,
    onKeyDown,
  });

  const isDisabled = () => !isOffered();
  const press = createPlainPress(ctx, {
    part: PART,
    isDisabled,
    // Focus stays in the input, as for an option.
    shouldPreventFocusOnPress: () => true,
    onPress: options.onCreate,
  });
  const hover = createHover(ctx, { part: PART, isDisabled });
  // Hover highlights it as it does an option: as the pointer moves, never
  // over a highlight the keys moved (Listbox).
  const onPointerMove = (pointerEvent: PointerEvent) => {
    if (pointerEvent.pointerType === 'touch' || isDisabled()) return;
    if (isHighlighted() || list.isHighlightVisible()) return;
    const element = partElement(ctx, PART);
    if (!element) return;
    if (modalityTrackerFor(element)?.isRestingMove(pointerEvent)) return;
    highlight(false);
  };
  const handlers = mergeHandlers(
    { pointermove: onPointerMove },
    hover.handlers,
    press.handlers,
  );

  return {
    isOffered,
    /** The part's props, named `label` while it is offered. */
    connect(label: () => string): DomPartProps {
      const isShown = isOffered();
      const isFocused = isHighlighted();
      const size = list.virtual.setSize();
      const position = size === undefined ? undefined : String(size + 1);
      return {
        attrs: {
          role: 'option',
          id: ctx.ids[PART],
          'aria-selected': 'false',
          'aria-label': isShown ? label() : undefined,
          'aria-posinset': position,
          'aria-setsize': position,
          hidden: flag(!isShown),
          'data-focused': flag(isFocused),
          'data-focus-visible': flag(isFocused && list.isHighlightVisible()),
          'data-hovered': flag(isShown && hover.isHovered()),
          'data-pressed': flag(press.isPressed()),
        },
        on: handlers,
      };
    },
  };
}
