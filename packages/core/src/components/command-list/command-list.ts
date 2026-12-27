/**
 * CommandList, from the approved CommandPalette spec
 * (`../command-palette/spec.md`): a search field over a list of commands.
 * Typing filters them, a highlight is always on the best match, and Enter
 * runs it while focus stays in the field (`aria-activedescendant`).
 *
 * - It is Field and TextInput composed, with what Autocomplete uses besides
 *   Listbox: the filter (`../autocomplete/filter.ts`), the count, the
 *   loading delay and the presses that keep focus in the field
 *   (`../autocomplete/search.ts`), and the virtual list. Listbox itself is
 *   left out: it owns options, a selection and a highlight that skips what
 *   is disabled, where a command is a `menuitem` with none of them.
 * - A command is named and described as a menu's item is
 *   (`../menu-list/items.ts`), and runs as one: `action` is an action event,
 *   so what it waits for keeps the command pending, and a link opens through
 *   its own click.
 * - The highlight is computed, never set (The highlight): the command the
 *   person moved to while it is in the list and the text is the same, else
 *   the first enabled one. With `filter: false`, commands that answer an
 *   older text are never highlighted by themselves.
 * - A screen reader hears it later than it shows (The highlight): the
 *   active descendant waits a second after focus came in or a page opened or
 *   closed, and half a second after typing or after results arrived. An
 *   arrow key ends the wait. The state, `data-focused` and Enter never wait.
 *
 * - A command with `pageItems` opens a page in place of the list (Pages,
 *   `./pages.ts`). `page` is asked for, and the text follows only once the
 *   open page really changes, so an owner may refuse or answer late: going
 *   down a page keeps the text for the way back and empties the field, and
 *   going up brings it back, with the command that opened the page.
 *
 * Item props are cached per key, so every change a command shows is
 * reported with `ctx.invalidateItems()`.
 */

import { createListCollection, defaultAccessors } from '../../collections';
import type { DefaultItem, ListCollection } from '../../collections';
import {
  changeOf,
  createFocusWithin,
  createItemHover,
  createPending,
  createTextDescriptions,
  followItems,
  holdsFocusable,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  modalityTrackerFor,
  openLink,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type {
  DomHandlers,
  DomItemHandlers,
  DomItemPartProps,
  DomPartProps,
  PressEvent,
} from '../../dom';
import { isAnchorLink } from '../../dom/link';
import { createPlainItemPress } from '../../dom/press';
import type {
  ChangeDetails,
  ChangeOptions,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { collectionItems, toKeys } from '../agent';
import { checkRankedOrder, createItemFilter } from '../autocomplete/filter';
import type {
  AutocompleteFilter,
  AutocompleteFilterMode,
} from '../autocomplete/filter';
import {
  CONTROLS,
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
} from '../autocomplete/search';
import { button } from '../button/button';
import { field } from '../field/field';
import { nativelyDisabled } from '../field/labelling';
import { pageByElements } from '../listbox/page';
import {
  createVirtualList,
  renderedKeysChange,
  virtualProps,
} from '../listbox/virtual-list';
import { createItemNames } from '../menu-list/items';
import { passProps } from '../pass-props';
import { textInput } from '../text-input/text-input';
import { createPages } from './pages';

/**
 * How long a screen reader needs to say where the person is now: the field
 * focus came into, or the name of the page that opened. Told of a command
 * within half a second, VoiceOver often drops the page's name.
 */
const PLACE_DELAY = 1000;

/** A command may be a link or a button: focus stays in the field. */
const COMMAND_CONTROLS = `:is(${CONTROLS}):not([role=menuitem])`;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** The item shape the accessors read by default: a collection's, and more. */
interface DefaultCommand extends DefaultItem {
  readonly href?: string;
  readonly shortcut?: string;
  readonly pageItems?: readonly unknown[];
}

const defaultGetHref = (item: never): string | undefined =>
  (item as DefaultCommand).href;
const defaultGetShortcut = (item: never): string | undefined =>
  (item as DefaultCommand).shortcut;

const defaultGetPageItems = (item: never): readonly unknown[] | undefined =>
  (item as DefaultCommand).pageItems;

/** The command a person moved to, and the text it was among the matches of. */
interface Move {
  readonly key: string;
  readonly text: string;
  /** Moved by a key, which shows as visible focus. */
  readonly isKeyboard: boolean;
}

/** A command that ran: what CommandPalette closes by. */
export interface CommandRun {
  readonly key: string;
  readonly event?: unknown;
  /** Whether the action's wait resolved, once it settles, if it waits. */
  readonly settled?: Promise<boolean>;
}

/**
 * CommandList's props, which CommandPalette has too: it is a command list
 * in a dialog, and an element adopts only into the definition it registers.
 */
export const commandProps = {
  // The element reads them from its item and group parts while the
  // consumer sets none, as MenuList's. What is typed filters by the
  // command's own text, not by its shortcut or description.
  items: prop<readonly unknown[]>([], {
    attribute: false,
    adopt: {
      items: {
        item: 'item',
        section: 'group',
        textPart: 'itemLabel',
        textExcludes: ['itemDescription', 'itemShortcut', 'itemExtras'],
        fields: {
          'data-href': { field: 'href', type: 'text' },
          'data-shortcut': { field: 'shortcut', type: 'text' },
        },
        page: { part: 'page', field: 'pageItems' },
      },
    },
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
  getHref: prop<(item: never) => string | undefined>(defaultGetHref, {
    attribute: false,
  }),
  getShortcut: prop<(item: never) => string | undefined>(defaultGetShortcut, {
    attribute: false,
  }),
  getPageItems: prop<(item: never) => readonly unknown[] | undefined>(
    defaultGetPageItems,
    { attribute: false },
  ),
  // The key of the command whose page shows; `null` is the first page.
  page: bindable<string | null>(null, { type: 'string' }),
  // Unset, it is the page's name and what `optionCountAnnouncement` says.
  pageAnnouncement: prop<((name: string, count: number) => string) | undefined>(
    undefined,
    { attribute: false },
  ),
  // The element reads the input's text, as TextField's does.
  inputValue: bindable('', {
    attribute: false,
    event: 'inputChange',
    adopt: { part: 'input', property: 'value' },
  }),
  // A built-in filter's name, unset for `contains`, a function, or
  // `false`, as Autocomplete's.
  filter: prop<AutocompleteFilter | AutocompleteFilterMode | false | undefined>(
    undefined,
    { type: 'string' },
  ),
  getKeywords: prop<((item: never) => readonly string[]) | undefined>(
    undefined,
    { attribute: false },
  ),
  locale: prop<string | undefined>(undefined, { type: 'string' }),
  isLoading: prop(false),
  loadingDelay: prop(DEFAULT_LOADING_DELAY),
  optionCountAnnouncement: prop<(count: number) => string>(defaultOptionCount, {
    attribute: false,
  }),
  pendingAnnouncement: prop('Loading'),
  shouldFocusWrap: prop(true),
  isDisabled: prop(false),
  labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
  inputId: prop<string | undefined>(undefined, {
    attribute: false,
    idOf: 'input',
  }),
  listId: prop<string | undefined>(undefined, {
    attribute: false,
    idOf: 'list',
  }),
  ...virtualProps,
};

export const commandList = defineBehavior({
  name: 'command-list',
  parts: [
    'root',
    'label',
    'wrapper',
    'back',
    'input',
    'scroller',
    'list',
    'empty',
  ],
  itemParts: [
    'item',
    'itemLabel',
    'itemText',
    'itemDescription',
    'itemShortcut',
    'itemExtras',
    'group',
    'groupLabel',
    'page',
  ],
  props: commandProps,
  // The only members of setup()'s result consumers may call (Actions).
  actions: ['openPage', 'back'],
  events: {
    action: event<string>({ isAction: true }),
    focusChange: event<boolean>(),
    renderedKeysChange,
  },
  setup(ctx) {
    const { props } = ctx;
    const { inputValue, page } = props;

    // The label names the field and the list. A disabled fieldset disables
    // it as `isDisabled` does.
    const labelling = ctx.use(
      field,
      passProps(props, ['labelledBy', 'isDisabled'], {
        get controlId() {
          return props.inputId();
        },
      }),
      {
        parts: {
          control: 'input',
          description: null,
          error: null,
          errorText: null,
        },
      },
    );
    const { isDisabled } = labelling.api;

    const editing = ctx.use(
      textInput,
      passProps(props, [], {
        get value() {
          return inputValue.get();
        },
        onValueChange: (typed: string, details: ChangeDetails) =>
          inputValue.set(typed, details),
        get isDisabled() {
          return isDisabled();
        },
      }),
      { parts: { root: 'input' } },
    );
    /** The text on screen; a controlled `null` is the empty text. */
    const text = (): string => editing.api.text() ?? '';

    const pages = createPages(ctx, props, page.get);
    // Typing filters the open page.
    const filter = createItemFilter(
      ctx,
      'command-list',
      Object.create(props, { items: { value: pages.items } }) as typeof props,
      text,
      () => true,
    );
    // Each command shows whether it is filtered out.
    ctx.watchItems(filter.visible);

    const collectionOf = (
      items: readonly unknown[],
      disabledKeys: readonly string[],
      getChildren: (item: unknown) => readonly unknown[] | undefined,
    ): ListCollection<unknown> =>
      createListCollection<unknown>(
        items,
        {
          getKey: (props.getKey() ?? defaultAccessors.getKey) as (
            item: unknown,
          ) => string,
          getTextValue: (props.getTextValue() ??
            defaultAccessors.getTextValue) as (item: unknown) => string,
          isDisabled: (props.isItemDisabled() ??
            defaultAccessors.isDisabled) as (item: unknown) => boolean,
          getChildren,
        },
        disabledKeys,
      );
    /** The commands that match, in the order they show. */
    const shown = ctx.memo(
      () => [filter.shownItems(), props.disabledKeys()] as const,
      (items, disabledKeys) =>
        collectionOf(items, disabledKeys, filter.shownChildren),
    );
    const everywhere = ctx.memo(
      () => [pages.allItems(), props.disabledKeys()] as const,
      (items, disabledKeys) =>
        collectionOf(
          items,
          disabledKeys,
          (props.getChildren() ?? defaultAccessors.getChildren) as (
            item: unknown,
          ) => readonly unknown[] | undefined,
        ),
    );
    /** Every command, matching or not, on every page. */
    const collection = () =>
      pages.allItems() === props.items() ? filter.collection() : everywhere();

    // The links and the shortcuts, read once per items.
    const targets = ctx.memo(
      () => [collection(), props.getHref(), props.getShortcut()] as const,
      (list, getHref, getShortcut) => {
        const hrefs = new Map<string, string>();
        const shortcuts = new Map<string, string>();
        for (const { key, item } of list.options) {
          const href = getHref(item as never);
          const shortcut = getShortcut(item as never);
          // One with a page opens that.
          if (href !== undefined && !pages.has(key)) hrefs.set(key, href);
          if (shortcut) shortcuts.set(key, shortcut);
        }
        return { hrefs, shortcuts };
      },
    );
    const names = createItemNames(ctx, 'list', () => targets().shortcuts);

    const isEnabled = (key: string) =>
      !isDisabled() && collection().isEnabled(key);
    const pending = createPending(ctx, {
      part: 'list',
      announcement: props.pendingAnnouncement,
    });
    /** What CommandPalette sets: nothing runs while it is closing. */
    let isPaused = () => false;
    const runListeners: ((ran: CommandRun) => void)[] = [];
    /** Enabled and not pending: a pending command runs nothing. */
    const canRun = (key: string) =>
      isEnabled(key) && !pending.isPending(key) && !isPaused();
    const itemElement = (key: string) =>
      ctx.itemElement('item', key) as HTMLElement | null;

    // The root holds the others when it is rendered; it is optional.
    const focusWithin = createFocusWithin(ctx, {
      part: ['root', 'wrapper', 'input', 'scroller', 'list'],
      isDisabled,
      onChange: (isFocusWithin) => ctx.emit('focusChange', isFocusWithin),
    });

    // The highlight.
    const moved = ctx.state<Move | null>(null);

    /**
     * Whether the text changed since the last load ended: with `filter:
     * false`, what shows while loading answers an older text then. React
     * and Vue pass `isLoading` a render after the text, so the text changing
     * counts, not whether it loads then.
     */
    const hasNewText = ctx.state(false);
    ctx.watch(text, () => hasNewText.set(true));
    ctx.watch(props.isLoading, (isLoading) => {
      if (!isLoading) hasNewText.set(false);
    });
    const isOutdated = () =>
      props.filter() === false && props.isLoading() && hasNewText.get();

    /** The move that still holds: its command is there, for the same text. */
    const move = () => {
      const last = moved.get();
      return last && last.text === text() && shown().get(last.key)
        ? last
        : null;
    };
    const highlighted = (): string | null => {
      if (!focusWithin.isFocusWithin()) return null;
      return move()?.key ?? (isOutdated() ? null : shown().first());
    };
    const isHighlightVisible = () =>
      highlighted() !== null && move()?.isKeyboard === true;

    const listId = () => ctx.ids.list;
    const virtual = createVirtualList(
      ctx,
      {
        collection: shown,
        virtualizer: props.virtualizer,
        itemSize: props.itemSize,
        shouldMeasureItems: props.shouldMeasureItems,
        overscan: props.overscan,
        initialItemCount: props.initialItemCount,
        isVertical: () => true,
        pins: () => [highlighted(), press.pressedKey()],
      },
      'command-list',
      'item',
    );
    ctx.watch(virtual.renderedKeys, (keys) => {
      ctx.emit('renderedKeysChange', {
        keys,
        sections: virtual.renderedSections(),
      });
    });

    /** Scrolls a command into view, once the store has flushed. */
    const reveal = (key: string) =>
      ctx.afterFlush(() => {
        if (virtual.isOn()) virtual.scrollTo(key);
        else itemElement(key)?.scrollIntoView({ block: 'nearest' });
      });

    // What a screen reader hears of the highlight waits.
    const descendant = createDescendantHold(ctx, true);
    ctx.effect(() => () => descendant.hold());
    ctx.watch(isOutdated, (isNow) => {
      if (isNow) descendant.hold();
      // One the person moved to meanwhile was told already.
      else if (editing.api.isFocused() && !move())
        descendant.hold(TYPING_DELAY);
    });
    // Focus on the field, not only in the component: that is when a screen
    // reader says the field.
    ctx.watch(editing.api.isFocused, (isFocused) => {
      if (isFocused) descendant.hold(PLACE_DELAY);
      else descendant.hold();
    });

    /** Moves the highlight, as a person does. */
    const moveTo = (key: string, isKeyboard: boolean) => {
      moved.set({ key, text: text(), isKeyboard });
      if (isKeyboard) reveal(key);
    };
    // A command that left stays gone, though it comes back later.
    ctx.watch(shown, () => {
      if (moved.get() && !move()) moved.set(null);
    });
    // The best match after typing or after new results may be out of view.
    let wasFocusWithin = false;
    ctx.watch(highlighted, (key) => {
      if (key !== null && wasFocusWithin && !move()) reveal(key);
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      wasFocusWithin = isFocusWithin;
      // Back with the focus, the highlight is where no key just moved it.
      const last = moved.get();
      if (!isFocusWithin && last) moved.set({ ...last, isKeyboard: false });
    });

    /** The command next to `key`, a disabled one too; `null` past an end. */
    const neighbor = (key: string, step: 1 | -1): string | null =>
      shown().keys[(shown().get(key)?.index ?? 0) + step] ?? null;
    const edge = (step: 1 | -1): string | null =>
      shown().keys.at(step > 0 ? -1 : 0) ?? null;
    const pageFrom = (key: string, step: 1 | -1): string | null => {
      const next = (at: string) => neighbor(at, step);
      const paged = virtual.pageFrom(key, step, next);
      if (paged !== undefined) return paged;
      return pageByElements(key, step, true, itemElement, next, () =>
        edge(step),
      );
    };

    // Pages. The text of each page on the way back, and the page and text to
    // start over with, for an owner that answers late.
    const texts = new Map<string | null, string>();
    let start: { readonly page: string | null; readonly text: string } | null =
      null;
    const goTo = (key: string | null, change: ChangeOptions) => {
      start = null;
      page.set(key, change);
    };
    /** Goes back a page; `false` on the first one. */
    const goBack = (change: ChangeOptions): boolean => {
      const above = pages.parent(pages.open());
      if (above === undefined) return false;
      goTo(above, change);
      return true;
    };
    /** The page the text and the highlight belong to. */
    let followed: string | null | undefined;
    const follow = (now: string | null, before: string | null) => {
      followed = now;
      const path = pages.path(now);
      if (path.includes(before)) texts.set(before, text());
      // A page below this one, unless its command left with it.
      const from = pages.path(before);
      const opener = from[from.indexOf(now) + 1];
      const next =
        start && start.page === now ? start.text : (texts.get(now) ?? '');
      // Only the pages above are on the way back.
      for (const key of [...texts.keys()]) {
        if (key === now || !path.includes(key)) texts.delete(key);
      }
      const isStart = start !== null;
      start = null;
      if (next !== text()) {
        editing.api.typeText(next, changeOf('navigation'));
      }
      moved.set(null);
      if (!isStart && typeof opener === 'string' && from.includes(now)) {
        moveTo(opener, false);
        reveal(opener);
      }
      descendant.hold(PLACE_DELAY);
    };
    ctx.watch(pages.open, follow);
    ctx.watchItems(pages.open);
    // Another page may have opened while the list was out of the page.
    ctx.effect(() => {
      const now = pages.open();
      if (followed !== undefined && followed !== now) follow(now, followed);
      followed = now;
    });

    /**
     * Runs a command (Running a command) and keeps the highlight on it. A
     * link reports no `action`: a press followed it already, and Enter opens
     * it here with the keys held. A command with a page opens that, and
     * reports no `action` either. Says whether it ran.
     */
    const run = (key: string, runEvent?: unknown): boolean => {
      if (!canRun(key)) return false;
      moveTo(key, move()?.key === key && move()!.isKeyboard);
      if (pages.has(key)) {
        goTo(key, changeOf('option', runEvent, itemElement(key)));
        return true;
      }
      const settled = targets().hrefs.has(key)
        ? undefined
        : pending.track(
            ctx.emit(
              'action',
              key,
              changeOf('option', runEvent, itemElement(key)),
            ),
            key,
          );
      for (const listener of runListeners) {
        listener({ key, event: runEvent, settled });
      }
      return true;
    };

    const onEnter = (keyEvent: KeyboardEvent) => {
      const key = highlighted();
      const isLink = key !== null && targets().hrefs.has(key);
      const hasModifier =
        keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.shiftKey;
      // With a modifier, a link's; else the app's.
      if (keyEvent.altKey || (hasModifier && !isLink)) return;
      // Alone it is always taken, so a form around the list never submits.
      keyEvent.preventDefault();
      if (keyEvent.repeat || key === null || !canRun(key)) return;
      const element = itemElement(key);
      if (isLink && element && isAnchorLink(element)) {
        openLink(element, keyEvent);
      }
      run(key, keyEvent);
    };

    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (keyEvent.key === 'Enter') return onEnter(keyEvent);
      if (
        keyEvent.ctrlKey ||
        keyEvent.metaKey ||
        keyEvent.altKey ||
        keyEvent.shiftKey
      ) {
        return;
      }
      const current = highlighted();
      switch (keyEvent.key) {
        case 'Backspace':
          // Held, it only ever clears the text.
          if (text() !== '' || keyEvent.repeat) return;
          // Prevented, or it would delete from the text that comes back.
          if (goBack(changeOf('navigation', keyEvent))) {
            keyEvent.preventDefault();
          }
          return;
        case 'ArrowDown':
        case 'ArrowUp': {
          keyEvent.preventDefault();
          const step = keyEvent.key === 'ArrowDown' ? 1 : -1;
          const start = edge(step > 0 ? -1 : 1);
          const target =
            current === null
              ? start
              : (neighbor(current, step) ??
                (props.shouldFocusWrap() ? start : current));
          if (target !== null) moveTo(target, true);
          descendant.release();
          if (
            isDevelopmentMode &&
            props.filter() === 'fuzzy' &&
            filter.visible()
          ) {
            checkRankedOrder('command-list', shown().keys, itemElement);
          }
          return;
        }
        case 'PageDown':
        case 'PageUp': {
          if (current === null) return;
          keyEvent.preventDefault();
          const target = pageFrom(
            current,
            keyEvent.key === 'PageDown' ? 1 : -1,
          );
          if (target !== null) moveTo(target, true);
          descendant.release();
          return;
        }
        case 'Escape':
          // One step at a time: a held key does no second one.
          if (keyEvent.repeat) {
            keyEvent.preventDefault();
            return;
          }
          // The text clears, then it goes back a page, and then Escape is
          // the document's, so a dialog around it closes.
          if (text() === '') {
            if (goBack(changeOf('escape', keyEvent))) keyEvent.preventDefault();
            return;
          }
          keyEvent.preventDefault();
          editing.api.settled();
          editing.api.changeText('', changeOf('clear', keyEvent));
          startOver();
      }
    };

    /** The best match is highlighted again, and told after a while. */
    const startOver = () => {
      moved.set(null);
      descendant.hold(TYPING_DELAY);
    };

    const press = createPlainItemPress(ctx, {
      part: 'item',
      isDisabled: (key) => !canRun(key),
      shouldPreventFocusOnPress: () => true,
      onPress: (key, pressEvent) => run(key, pressEvent),
    });
    const hover = createItemHover(ctx, {
      part: 'item',
      isDisabled: (key) => !isEnabled(key),
      presses: [press],
    });
    const itemHandlers = mergeHandlers(hover.handlers, press.handlers, {
      // The mouse moves the highlight only as it moves, and only while
      // focus is in. The browser sends a resting one events too, whenever
      // the list changes under it.
      pointermove(pointerEvent, key) {
        if (!focusWithin.isFocusWithin()) return;
        const element = itemElement(key);
        if (!element || !hover.canHover(key, pointerEvent)) return;
        if (modalityTrackerFor(element)?.isRestingMove(pointerEvent)) return;
        hover.setHovered(key);
        if (key !== highlighted()) moveTo(key, false);
      },
    } satisfies DomItemHandlers);

    // For a mouse or a finger: Backspace and Escape are the keyboard's.
    const backButton = ctx.use(
      button,
      () => ({
        isDisabled: isDisabled(),
        shouldExcludeFromTabOrder: true,
        shouldPreventFocusOnPress: true,
        onPress: (pressEvent: PressEvent) =>
          goBack(changeOf('press', pressEvent)),
      }),
      {
        parts: {
          root: 'back',
          label: null,
          description: null,
          frame: null,
          extras: null,
        },
      },
    );

    const keeper = createFocusKeeper(
      ctx,
      isDisabled,
      () => false,
      COMMAND_CONTROLS,
    );

    // Each change a command shows names its keys (see the module notes).
    followItems(ctx, highlighted);
    followItems(ctx, pending.keys);
    followItems(ctx, () => (isHighlightVisible() ? highlighted() : null));
    ctx.watchItems(isDisabled);

    /** The name of the open page: its command's text. */
    const pageName = () => {
      const key = pages.open();
      return key === null ? null : (collection().get(key)?.textValue ?? '');
    };
    // It names the list too, whether its command is rendered or not.
    const pageNames = createTextDescriptions(ctx, {
      part: 'list',
      texts: () => [pageName() ?? ''],
    });
    let isPageNew = false;
    const count = createCountAnnouncement(
      ctx,
      () => {
        if (props.isLoading()) return LOADING_COUNT;
        return focusWithin.isFocusWithin() ? shown().keys.length : NO_COUNT;
      },
      () => (matching) => {
        const say = props.optionCountAnnouncement();
        const name = isPageNew ? pageName() : null;
        isPageNew = false;
        if (name === null) return say(matching);
        const sayPage = props.pageAnnouncement();
        return sayPage
          ? sayPage(name, matching)
          : [name, say(matching)].filter(Boolean).join(', ');
      },
      (previous) => previous !== NO_COUNT,
    );
    ctx.watch(pages.open, () => {
      isPageNew = focusWithin.isFocusWithin();
      if (isPageNew) count.sayAgain();
    });
    const isLoadingShown = createLoadingDelay(ctx, props);
    createTextReset(ctx, inputValue, editing.api.noteAsked);

    // The empty part describes the list while it is empty, once rendered.
    const hasEmpty = ctx.state(false);
    partEffect(ctx, 'empty', () => {
      hasEmpty.set(true);
      return () => hasEmpty.set(false);
    });

    if (isDevelopmentMode) {
      ctx.watch(collection, warnOfItems);
      ctx.effect(() => warnOfItems(collection()));
      let hasWarnedExtras = false;
      ctx.itemEffect('itemExtras', (key, element) => {
        if (hasWarnedExtras || !holdsFocusable(element as Element)) return;
        hasWarnedExtras = true;
        warn(
          `command-list: the extras of command "${key}" hold a focusable ` +
            'element, which a menu item cannot contain. Keep badges, counts ' +
            'and icons there.',
        );
      });
      ctx.effect(() => {
        const check = () => {
          const input = partElement(ctx, 'input');
          const list = partElement(ctx, 'list');
          const unnamed = [input, list].find(
            (element) =>
              element &&
              !element.hasAttribute('aria-label') &&
              !element.getAttribute('aria-labelledby'),
          );
          if (!unnamed) return;
          warn(
            `command-list: the ${unnamed === input ? 'input' : 'list'} has no ` +
              'name. Render a label part, or give it labelledBy.',
          );
        };
        // A custom element's markup may still be on its way.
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
      isDisabled,
      isEnabled,
      text,
      filter,
      collection,
      shown,
      pages,
      pageName,
      pageNameId: () => pageNames.id(pageName() ?? ''),
      backButton,
      targets,
      names,
      virtual,
      listId,
      highlighted,
      isHighlightVisible,
      /** The command a screen reader is told is highlighted. */
      toldKey: () => (descendant.isHeld() ? null : highlighted()),
      hoveredKey: hover.hoveredKey,
      pressedKey: press.pressedKey,
      isItemPending: (key: string) => pending.isPending(key),
      pendingKeys: pending.keys,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      isLoadingShown,
      hasEmpty: () => hasEmpty.get(),
      onWrapperMouseDown: keeper.onWrapperMouseDown,
      inputHandlers: {
        // After TextInput took the text: every edit starts over.
        input: startOver,
        keydown: onKeyDown,
      } satisfies DomHandlers,
      pressHandlers: keeper.pressHandlers,
      itemHandlers,
      /** Hears every command that runs (CommandPalette's closing). */
      onRun(listener: (ran: CommandRun) => void) {
        runListeners.push(listener);
      },
      /** Runs nothing while `read()` holds (CommandPalette's exit). */
      pauseWhile(read: () => boolean) {
        isPaused = read;
      },
      /**
       * Forgets where the person was (CommandPalette starting over): the
       * first command is highlighted again, and once `page` is the open one,
       * its text is `text`.
       */
      forget(toPage: string | null, toText: string) {
        moved.set(null);
        texts.clear();
        start = { page: toPage, text: toText };
      },
      openPage(key: string) {
        if (pages.has(key)) goTo(key, changeOf('action'));
        else if (isDevelopmentMode) {
          warn(`command-list: openPage("${key}"): no command has that page.`);
        }
      },
      back() {
        goBack(changeOf('action'));
      },
      /**
       * Runs a command as a press does: the agent bridge's path (Agent
       * bridge). A link opens through its element's `click()`. Refused for a
       * disabled or pending command.
       */
      activate(key: string): boolean {
        if (!canRun(key)) return false;
        if (!targets().hrefs.has(key)) return run(key);
        const element = itemElement(key);
        element?.click();
        return element !== null;
      },
    };
  },
  expose({ api }) {
    return {
      inputValue: api.text(),
      query: api.filter.query(),
      isFiltered: api.filter.visible() !== null,
      focusedKey: api.highlighted(),
      isEmpty: api.shown().keys.length === 0,
      isDisabled: api.isDisabled(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
      isVirtualized: api.virtual.isOn(),
      renderedKeys: api.virtual.renderedKeys(),
      renderedSections: api.virtual.renderedSections(),
      pendingKeys: api.pendingKeys(),
      page: api.pages.open(),
      pageName: api.pageName(),
    };
  },
  connect({ props, ids, api }) {
    const { root, label, control } = api.field.connect();
    const editing = api.editing.connect().root as DomPartProps;
    const isEmpty = api.shown().keys.length === 0;
    const isDisabled = api.isDisabled();
    const isVirtualized = api.virtual.isOn();
    const told = api.toldKey();
    const labelledBy = control.attrs['aria-labelledby'];
    const isOnPage = api.pages.open() !== null;
    const back = api.backButton.connect().root as DomPartProps;
    const state = {
      'data-disabled': flag(isDisabled),
      'data-empty': flag(isEmpty),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
      'data-loading': flag(api.isLoadingShown()),
    };
    const withState = (part: PartProps): DomPartProps => {
      const own = part as DomPartProps;
      return { ...own, attrs: { ...own.attrs, ...state } };
    };
    const input: DomPartProps = {
      ...editing,
      attrs: {
        ...editing.attrs,
        // CommandList's state attributes, not TextInput's.
        'data-hovered': undefined,
        'data-focused': undefined,
        ...control.attrs,
        'aria-autocomplete': 'list',
        'aria-controls': api.listId(),
        // Only once the command's element exists, as Autocomplete's.
        'aria-activedescendant':
          told !== null && api.names.isRendered('item', told)
            ? itemId(api.listId(), 'item', told)
            : undefined,
        enterkeyhint: 'go',
        autocomplete: 'off',
        autocorrect: 'off',
        spellcheck: 'false',
        ...state,
      },
      on: mergeHandlers(editing.on ?? {}, api.inputHandlers),
    };
    return {
      root: {
        ...root,
        attrs: { ...root.attrs, ...state, 'data-page': flag(isOnPage) },
      } as DomPartProps,
      label: withState(label),
      wrapper: {
        attrs: state,
        on: { mousedown: api.onWrapperMouseDown },
      } satisfies DomPartProps,
      back: {
        ...back,
        attrs: { ...back.attrs, hidden: flag(!isOnPage) },
      } satisfies DomPartProps,
      input: nativelyDisabled(input, api.field.api.isNativelyDisabled()),
      // No tab stop: a scrolling element with no focusable child is one in
      // Firefox and Chromium.
      scroller: {
        attrs: {
          tabindex: '-1',
          'data-virtualized': flag(isVirtualized),
        },
        on: api.pressHandlers,
        style: api.virtual.scrollerStyle(),
      } satisfies DomPartProps,
      list: {
        attrs: {
          id: api.listId(),
          role: 'menu',
          // Named like the field, and by the open page.
          'aria-labelledby':
            [labelledBy, api.pageNameId()].filter(Boolean).join(' ') ||
            undefined,
          'aria-describedby': isEmpty && api.hasEmpty() ? ids.empty : undefined,
          'aria-busy': props.isLoading() ? 'true' : undefined,
          'aria-disabled': isDisabled ? 'true' : undefined,
          tabindex: '-1',
          'data-virtualized': flag(isVirtualized),
          'data-page': flag(isOnPage),
          ...state,
        },
        on: api.pressHandlers,
        style: api.virtual.listStyle(),
      } satisfies DomPartProps,
      empty: {
        attrs: { id: ids.empty, hidden: flag(!isEmpty), ...state },
        on: api.pressHandlers,
      } satisfies DomPartProps,
    };
  },
  connectItem({ api }, part, key) {
    if (part === 'itemText') {
      return { attrs: { 'data-matched': flag(api.filter.isTextMatch(key)) } };
    }
    const { pages } = api;
    if (part === 'page') {
      // One around an open page stays, in markup that nests them.
      const isOpen = pages.path(pages.open()).includes(key);
      return { attrs: { hidden: flag(!isOpen) } };
    }
    const base = api.listId();
    const attrs = api.names.partAttrs(base, part, key, api.isDisabled());
    if (part === 'group') {
      const isHidden =
        pages.isElsewhere(key) ||
        !(
          api
            .collection()
            .section(key)
            ?.keys.some((each) => api.filter.isMatch(each)) ?? true
        );
      return {
        attrs: { ...attrs, hidden: flag(isHidden) },
        style: api.virtual.groupStyle(key),
      };
    }
    if (attrs) return { attrs };
    const isDisabled = !api.isEnabled(key);
    const isPending = api.isItemPending(key);
    const isFocused = api.highlighted() === key;
    const href = api.targets().hrefs.get(key);
    const result: DomItemPartProps = {
      attrs: {
        role: 'menuitem',
        id: itemId(base, 'item', key),
        // A pending command keeps the highlight and says it is busy.
        'aria-disabled': isDisabled || isPending ? 'true' : undefined,
        'aria-busy': isPending ? 'true' : undefined,
        // Virtualized, where it sits among the commands that match.
        'aria-posinset': api.virtual.position(key)?.toString(),
        'aria-setsize': api.virtual.setSize()?.toString(),
        ...api.names.attrs(base, key),
        // Only a link's: a disabled link has none, so nothing opens it. Focus
        // stays in the field, so it is no tab stop.
        ...(href === undefined
          ? {}
          : { href: isDisabled ? undefined : href, tabindex: '-1' }),
        hidden: flag(pages.isElsewhere(key) || !api.filter.isMatch(key)),
        'data-page': flag(pages.has(key)),
        'data-link': flag(href !== undefined),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isHighlightVisible()),
        'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
        'data-pressed': flag(api.pressedKey() === key),
        'data-pending': flag(isPending),
        'data-disabled': flag(isDisabled),
      },
      on: api.itemHandlers,
      style: api.virtual.optionStyle(key),
    };
    return result as ItemPartProps;
  },
  // The agent bridge's command list (Agent bridge): every command is an
  // item, matching what is typed or not.
  agent: {
    kind: 'command-list',
    state: { page: (state) => state.page },
    actions: {
      activate: {
        args: ['item'],
        run: (api, [keys]) => api.activate(toKeys(keys)[0] ?? ''),
      },
    },
    items: (api) => collectionItems(api.collection()),
    isClosed: true,
  },
});

/** Development: commands that share a key, or that no text finds. */
function warnOfItems(list: ListCollection<unknown>) {
  const named = (keys: readonly string[]) =>
    keys.map((key) => `"${key}"`).join(', ');
  if (list.duplicates.length > 0) {
    warn(
      `command-list: keys ${named(list.duplicates)} appear more than once; ` +
        'only the first of each is a command.',
    );
  }
  const silent = list.options.filter((option) => !option.textValue);
  if (silent.length > 0) {
    warn(
      `command-list: commands ${named(silent.map(({ key }) => key))} have no ` +
        'textValue, so typing never finds them.',
    );
  }
}
