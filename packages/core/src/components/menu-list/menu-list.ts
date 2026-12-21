/**
 * MenuList, from the approved Menu spec (`../menu/spec.md`): a
 * `role="menu"` list of items, groups and their selection, keys, typeahead
 * and actions, with no popup (Resolved questions 2). Menu composes it with
 * Popover and a trigger; on its own it is the list a later command palette
 * puts under a search field.
 *
 * - Focus roves between the items (`createRovingFocus`): vertical,
 *   wrapping with `shouldFocusWrap`, typeahead and the page keys. Disabled
 *   items take focus too, so their name and description are read
 *   (Resolved questions 4). Keys with Ctrl, Alt or ⌘ are left to the page.
 * - An item runs on Enter, Space or a press (`createItemPress`), and a
 *   disabled one does nothing. A checkable item changes `value` first,
 *   `action` comes next, and the composing menu hears of every run last,
 *   to close by its rules once the action's wait resolves (Pending
 *   actions), as React Aria and UI SDK do. An action that moves focus
 *   keeps it: Menu gives focus back only where it was lost (Focus).
 * - `action` is an action event: a Promise its callback returns, or passes
 *   to `waitUntil()`, keeps the item pending (`createPending`), with
 *   `aria-disabled`, `aria-busy` and `data-pending`; a pending item takes
 *   focus and hover but runs nothing until it settles (Pending actions).
 * - Each group's mode is its own or the list's (Resolved questions 5):
 *   `single` items are radios of their group, `multiple` items checkboxes,
 *   and one flat `value` holds the checked keys of every group.
 * - A link is an `<a href role="menuitem">`, never checkable (Links).
 *   Enter stays native, and the click it causes runs the item; a press
 *   clicks it natively and runs it as any press does. Space, and Menu's
 *   press, drag and release, open it through its own click with the
 *   modifiers held (`openLink`), then run it.
 * - A shortcut shows in `itemShortcut`, hidden from screen readers: the
 *   item takes `aria-keyshortcuts` and the spoken label in a shared hidden
 *   description (Resolved questions 11). MenuList never runs one.
 * - Hover marks an item under a mouse or pen, and a move over it moves
 *   focus to it while focus is in the list and not visible, as React
 *   Aria's menus do. While a press that started on one item lasts, the
 *   others take no hover.
 * - Menu's submenus hook in through the api (Menu spec, Submenus): an item
 *   with a submenu opens it instead of running (`setSubmenus`), a guard
 *   sees each hover first (`setHoverGuard`, the safe area), a listener
 *   hears each one taken (`setHoverListener`), and a submenu's hover may
 *   move focus in from the menu it opened from (`setHoverFocus`). Events
 *   from a nested component inside an item (a submenu in its trigger item)
 *   are that component's, so the item ignores them.
 *
 * Item props are cached per key, so every change an item shows is reported
 * with `ctx.invalidateItems()`.
 *
 * A disabled `<fieldset>` around the list disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362): every item,
 * which still takes focus, and nothing runs or checks.
 */

import { createListCollection, defaultAccessors } from '../../collections';
import type { DefaultItem, ListCollection } from '../../collections';
import {
  ariaKeyshortcuts,
  changeOf,
  createFieldsetDisabled,
  createFocusWithin,
  createItemPress,
  createPending,
  createRovingFocus,
  createTextDescriptions,
  holdsFocusable,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  modalityTrackerFor,
  openLink,
  partEffect,
  partElement,
  shortcutLabel,
  warn,
} from '../../dom';
import type { DomHandlers, DomPartProps, PressEvent } from '../../dom';
import { isAnchorLink } from '../../dom/link';
import type { PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { collectionItems, toKeys } from '../agent';
import { keysOf } from '../listbox/keys';

export type MenuSelectionMode = 'none' | 'single' | 'multiple';

/** What an item is, from its href and its group's mode. */
export type MenuItemKind = 'action' | 'link' | 'checkbox' | 'radio';

/** An item ran: what Menu closes by (Pointer and touch, Closing). */
export interface MenuRun {
  readonly key: string;
  readonly kind: MenuItemKind;
  /** Enter, Space, or a press: a pointer, a screen reader's click, an agent. */
  readonly via: 'enter' | 'space' | 'press';
  readonly event?: unknown;
  /**
   * Whether the action's wait resolved, once it settles; `undefined` when
   * it waited for nothing (Pending actions).
   */
  readonly settled?: Promise<boolean>;
}

/**
 * The submenus Menu opens from items (Menu spec, Submenus): an item that
 * has one opens it instead of running.
 */
export interface MenuListSubmenus {
  /** Whether the item opens a submenu. */
  has(key: string): boolean;
  /** Opens the item's submenu with focus inside: Enter, Space, a press. */
  open(key: string, event?: unknown): void;
}

/**
 * Sees each hover an item is about to take: `true` ignores it, and
 * `replay` takes it later (Menu's safe area).
 */
export type MenuHoverGuard = (
  key: string,
  event: PointerEvent,
  replay: () => void,
) => boolean;

/**
 * Hears each hover an item takes: `isMove` for a pointer that moved over
 * it, not one the item came to lie under (Menu's submenus).
 */
export type MenuHoverListener = (
  key: string,
  event: PointerEvent,
  isMove: boolean,
) => void;

/** The item shape the accessors read by default: a collection's, and more. */
interface DefaultMenuItem extends DefaultItem {
  readonly href?: string;
  readonly shortcut?: string;
  readonly selectionMode?: MenuSelectionMode;
}

const defaultGetHref = (item: never): string | undefined =>
  (item as DefaultMenuItem).href;
const defaultGetShortcut = (item: never): string | undefined =>
  (item as DefaultMenuItem).shortcut;
const defaultGetSelectionMode = (group: never): MenuSelectionMode | undefined =>
  (group as DefaultMenuItem).selectionMode;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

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

/** What each item is, read once per collection and mode. */
interface ItemKinds {
  readonly kinds: ReadonlyMap<string, MenuItemKind>;
  readonly hrefs: ReadonlyMap<string, string>;
  readonly shortcuts: ReadonlyMap<string, string>;
  /** The keys of each radio set: a group, or the radios outside groups. */
  readonly radioSets: ReadonlyMap<string, readonly string[]>;
  readonly isSelectable: boolean;
}

export const menuList = defineBehavior({
  name: 'menu-list',
  parts: ['root', 'empty'],
  itemParts: [
    'item',
    'itemLabel',
    'itemDescription',
    'itemShortcut',
    'itemExtras',
    'group',
    'groupLabel',
  ],
  props: {
    // The element reads them from its item and group parts while the
    // consumer sets none, as Listbox's: a link's `data-href` and a
    // shortcut's `data-shortcut`, since UniAria writes `href` itself.
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'item',
          section: 'group',
          fields: {
            'data-href': { field: 'href', type: 'text' },
            'data-shortcut': { field: 'shortcut', type: 'text' },
          },
        },
      },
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
    getHref: prop<(item: never) => string | undefined>(defaultGetHref, {
      attribute: false,
    }),
    getShortcut: prop<(item: never) => string | undefined>(defaultGetShortcut, {
      attribute: false,
    }),
    getSelectionMode: prop<(group: never) => MenuSelectionMode | undefined>(
      defaultGetSelectionMode,
      { attribute: false },
    ),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    selectionMode: prop<MenuSelectionMode>('none'),
    value: bindable<readonly string[]>([], { attribute: false }),
    shouldFocusWrap: prop(true),
    isDisabled: prop(false),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    pendingAnnouncement: prop('Loading'),
  },
  events: {
    action: event<string>({ isAction: true }),
  },
  setup(ctx) {
    const { props } = ctx;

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
              `menu-list: keys ${list.duplicates.map((key) => `"${key}"`).join(', ')} ` +
                'appear more than once; only the first of each is an item.',
            );
          }
          const silent = list.options.filter((option) => !option.textValue);
          if (silent.length > 0) {
            warn(
              `menu-list: items ${silent.map(({ key }) => `"${key}"`).join(', ')} ` +
                'have no textValue, so typeahead never finds them.',
            );
          }
        }
        return list;
      },
    );

    // What each item is (Selection, Links).
    const kinds = ctx.memo(
      () =>
        [
          collection(),
          props.selectionMode(),
          props.getSelectionMode(),
          props.getHref(),
          props.getShortcut(),
        ] as const,
      (list, mode, getMode, getHref, getShortcut): ItemKinds => {
        const modeOf = (section: string | null): MenuSelectionMode => {
          const group = section === null ? undefined : list.section(section);
          const own = group
            ? (getMode as (group: unknown) => MenuSelectionMode | undefined)(
                group.item,
              )
            : undefined;
          return own ?? mode;
        };
        const kindsByKey = new Map<string, MenuItemKind>();
        const hrefs = new Map<string, string>();
        const shortcuts = new Map<string, string>();
        const radioSets = new Map<string, string[]>();
        let isSelectable = false;
        for (const option of list.options) {
          const href = (getHref as (item: unknown) => string | undefined)(
            option.item,
          );
          const shortcut = (
            getShortcut as (item: unknown) => string | undefined
          )(option.item);
          if (shortcut) shortcuts.set(option.key, shortcut);
          if (href !== undefined) {
            hrefs.set(option.key, href);
            kindsByKey.set(option.key, 'link');
            continue;
          }
          const itemMode = modeOf(option.section);
          if (itemMode === 'none') {
            kindsByKey.set(option.key, 'action');
            continue;
          }
          isSelectable = true;
          if (itemMode === 'multiple') {
            kindsByKey.set(option.key, 'checkbox');
            continue;
          }
          kindsByKey.set(option.key, 'radio');
          // The radios outside groups are one set, as each group's are.
          const set = option.section ?? '';
          const keys = radioSets.get(set) ?? [];
          keys.push(option.key);
          radioSets.set(set, keys);
        }
        const setOf = new Map<string, readonly string[]>();
        for (const keys of radioSets.values()) {
          for (const key of keys) setOf.set(key, keys);
        }
        return {
          kinds: kindsByKey,
          hrefs,
          shortcuts,
          radioSets: setOf,
          isSelectable,
        };
      },
    );
    const kindOf = (key: string): MenuItemKind =>
      kinds().kinds.get(key) ?? 'action';

    const value = () => keysOf(props.value.get());
    const checked = ctx.memo(
      () => [value()] as const,
      (keys) => new Set(keys),
    );
    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const isEnabled = (key: string) =>
      !isDisabled() && collection().isEnabled(key);
    const pending = createPending(ctx, {
      part: 'root',
      announcement: props.pendingAnnouncement,
    });
    /** Enabled and not pending: a pending item runs nothing (Pending actions). */
    const canRun = (key: string) => isEnabled(key) && !pending.isPending(key);
    const itemElement = (key: string) =>
      ctx.itemElement('item', key) as HTMLElement | null;
    const rootElement = () => partElement(ctx, 'root');

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    const roving = createRovingFocus(ctx, {
      collection,
      element: itemElement,
      root: rootElement,
      axis: () => 'vertical',
      isWrapping: props.shouldFocusWrap,
      isFocusableWhenDisabled: () => true,
      allowsTypeahead: () => true,
      allowsPageKeys: () => true,
      // The arrows, Home and End through every item, disabled ones
      // included; with Ctrl, Alt or ⌘ they are the page's (Keyboard).
      move(key, keyEvent) {
        if (keyEvent.ctrlKey || keyEvent.altKey || keyEvent.metaKey) {
          return null;
        }
        const { keys } = collection();
        const index = keys.indexOf(key);
        switch (keyEvent.key) {
          case 'ArrowDown':
          case 'ArrowUp': {
            const step = keyEvent.key === 'ArrowDown' ? 1 : -1;
            const next = keys[index + step];
            if (index >= 0 && next !== undefined) return next;
            if (!props.shouldFocusWrap()) return key;
            return (step > 0 ? keys[0] : keys[keys.length - 1]) ?? null;
          }
          case 'Home':
            return keys[0] ?? null;
          case 'End':
            return keys[keys.length - 1] ?? null;
        }
        return undefined;
      },
    });

    const hoveredKey = ctx.state<string | null>(null);

    /** Listeners Menu adds, to close after an item runs. */
    const runListeners: ((run: MenuRun) => void)[] = [];
    /** What Menu sets for its submenus (Submenus). */
    let submenus: MenuListSubmenus | null = null;
    let hoverGuard: MenuHoverGuard | null = null;
    let hoverListener: MenuHoverListener | null = null;
    /** Hover may take focus from outside the list: a submenu's, from its parent. */
    let canHoverFocus: (() => boolean) | null = null;

    /**
     * Runs an item (Selection, Events): its check first, then `action`,
     * except for a link, then the listeners. Says whether it ran.
     */
    const run = (
      key: string,
      via: MenuRun['via'],
      runEvent?: unknown,
    ): boolean => {
      if (!canRun(key)) return false;
      // An item with a submenu opens it and runs nothing (Submenus).
      if (submenus?.has(key)) {
        submenus.open(key, runEvent);
        return true;
      }
      const kind = kindOf(key);
      const current = value();
      if (kind === 'checkbox') {
        const next = current.includes(key)
          ? current.filter((each) => each !== key)
          : [...current, key];
        props.value.set(next, changeOf('option', runEvent, itemElement(key)));
      } else if (kind === 'radio' && !current.includes(key)) {
        // The other radios of its set go; keys the menu lacks stay.
        const set = new Set(kinds().radioSets.get(key) ?? [key]);
        props.value.set(
          [...current.filter((each) => !set.has(each)), key],
          changeOf('option', runEvent, itemElement(key)),
        );
      }
      // What the action waits for keeps the item pending (Pending actions).
      const settled =
        kind === 'link'
          ? undefined
          : pending.track(
              ctx.emit(
                'action',
                key,
                changeOf('option', runEvent, itemElement(key)),
              ),
              key,
            );
      const ran: MenuRun = { key, kind, via, event: runEvent, settled };
      for (const listener of runListeners) listener(ran);
      return true;
    };

    /**
     * The link whose Enter the browser is following: the click it causes,
     * in the same task, runs the item. Firefox gives that click a `detail`
     * of 1, so it is no virtual click to the item's press.
     */
    let enterLink: string | null = null;
    const onLinkClick = (key: string, clickEvent: MouseEvent): boolean => {
      if (enterLink !== key) return false;
      enterLink = null;
      run(key, 'enter', clickEvent);
      return true;
    };

    /** Enter and Space on an item (Keyboard, Links). */
    const onItemKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      const isEnter = keyEvent.key === 'Enter';
      if (!isEnter && keyEvent.key !== ' ') return;
      // Space while a query is in progress joins it (typeahead).
      if (!isEnter && roving.isSearching(keyEvent.timeStamp)) return;
      const isLink = kindOf(key) === 'link';
      // The browser follows a link on Enter, its modifiers held, and the
      // click it causes runs the item.
      if (isEnter && isLink && isEnabled(key)) {
        if (keyEvent.repeat) return;
        enterLink = key;
        setTimeout(() => {
          if (enterLink === key) enterLink = null;
        });
        return;
      }
      if (keyEvent.ctrlKey || keyEvent.altKey || keyEvent.metaKey) return;
      keyEvent.preventDefault();
      if (keyEvent.repeat || !canRun(key)) return;
      // Space opens a link through its own click, with the modifiers held
      // (Links); that click is no virtual one, so the item runs here.
      const element = itemElement(key);
      if (isLink && element && isAnchorLink(element)) {
        openLink(element, keyEvent);
      }
      run(key, isEnter ? 'enter' : 'space', keyEvent);
    };

    const press = createItemPress(ctx, {
      element: itemElement,
      isDisabled: (key) => !canRun(key),
      onPress: (key, pressEvent: PressEvent) => run(key, 'press', pressEvent),
    });

    /**
     * A mouse or pen over an item marks it, and a move over it focuses it
     * while focus is in the list and not visible (Focus).
     */
    const onHover = (
      key: string,
      pointerEvent: PointerEvent,
      shouldFocus: boolean,
    ) => {
      if (pointerEvent.pointerType === 'touch') return;
      const element = itemElement(key);
      if (!element || !isEnabled(key)) return;
      // A press that started on another item holds the pointer until it
      // ends: what it crosses takes no hover (a press from the trigger is
      // no item's, so press, drag and release still does).
      const pressing = press.activeKey();
      if (pressing !== null && pressing !== key) return;
      if (
        pointerEvent.pointerType === 'mouse' &&
        modalityTrackerFor(element)?.isEmulatingMouse()
      ) {
        return;
      }
      const replay = () =>
        ctx.batch(() => onHover(key, pointerEvent, shouldFocus));
      if (hoverGuard?.(key, pointerEvent, replay)) return;
      hoveredKey.set(key);
      hoverListener?.(key, pointerEvent, shouldFocus);
      if (
        shouldFocus &&
        (focusWithin.isFocusWithin() || canHoverFocus?.() === true) &&
        !focusWithin.isFocusVisible() &&
        element.ownerDocument.activeElement !== element
      ) {
        roving.focus(key);
      }
    };

    /**
     * Whether an event on an item came from another component inside it,
     * such as the submenu nested in its item (Submenus): that one's own.
     */
    const isFromNested = (key: string, domEvent: Event): boolean => {
      const element = itemElement(key);
      if (!element) return false;
      for (const node of domEvent.composedPath?.() ?? []) {
        if (node === element) return false;
        const candidate = node as Element;
        if (candidate.nodeType === 1 && candidate.hasAttribute('data-uni')) {
          return true;
        }
      }
      return false;
    };

    /** The item's press, but the click Enter causes on a link runs it. */
    const pressHandlers = (key: string): DomHandlers => {
      const handlers = press.handlers(key);
      return {
        ...handlers,
        click(clickEvent) {
          if (!onLinkClick(key, clickEvent)) handlers.click?.(clickEvent);
        },
      };
    };

    const itemHandlers = (key: string): DomHandlers => {
      const handlers = mergeHandlers(
        // Before the roving focus, which would take Space for typeahead.
        { keydown: (keyEvent) => onItemKeyDown(key, keyEvent) },
        roving.itemProps(key).on ?? {},
        pressHandlers(key),
        {
          pointerenter: (pointerEvent) => onHover(key, pointerEvent, false),
          // Focus follows a pointer that moves, never one resting where a
          // list appears: the browser marks what lands under it too.
          pointermove: (pointerEvent) => onHover(key, pointerEvent, true),
          pointerleave() {
            if (hoveredKey.get() === key) hoveredKey.set(null);
          },
        },
      ) as Record<string, (domEvent: Event) => void>;
      // A submenu's events bubble through the item it sits in. Entering
      // and leaving are the item's own: React backs them with `pointerover`
      // and `pointerout`, whose targets are other elements.
      const own: Record<string, (domEvent: Event) => void> = {};
      for (const [type, handler] of Object.entries(handlers)) {
        own[type] =
          type === 'pointerenter' || type === 'pointerleave'
            ? handler
            : (domEvent) => {
                if (!isFromNested(key, domEvent)) handler(domEvent);
              };
      }
      return own as DomHandlers;
    };

    ctx.itemEffect('item', (key) => () => {
      // A row that unmounts under a resting pointer gets no pointerleave.
      if (hoveredKey.get() === key) hoveredKey.set(null);
    });
    // Every item follows it, from a prop or a fieldset.
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) hoveredKey.set(null);
      ctx.invalidateItems();
    });

    // The shortcuts' spoken labels, one hidden description each (Resolved
    // questions 11).
    const spokenShortcuts = ctx.memo(
      () => [kinds()] as const,
      ({ shortcuts }) => {
        const view = rootElement()?.ownerDocument.defaultView ?? undefined;
        const isApple = view ? undefined : false;
        return new Map(
          [...shortcuts].map(([key, shortcut]) => [
            key,
            {
              keys: ariaKeyshortcuts(
                shortcut,
                isApple === undefined ? {} : { isApple },
              ),
              label: shortcutLabel(
                shortcut,
                isApple === undefined ? {} : { isApple },
              ),
            },
          ]),
        );
      },
    );
    const shortcutDescriptions = createTextDescriptions(ctx, {
      part: 'root',
      texts: () => [...spokenShortcuts().values()].map(({ label }) => label),
    });

    // Each change an item shows names its keys (see the module notes).
    const invalidate = (...keys: (string | null)[]) => {
      ctx.invalidateItems(keys.filter((key): key is string => key !== null));
    };
    const follow = (read: () => string | null) =>
      ctx.watch(read, (key, previous) => invalidate(key, previous));
    follow(roving.focusedKey);
    follow(hoveredKey.get);
    follow(press.pressedKey);
    ctx.watch(focusWithin.isFocusVisible, () =>
      invalidate(roving.focusedKey()),
    );
    ctx.watch(value, (next, previous) => {
      ctx.invalidateItems(difference(next, previous));
    });
    ctx.watch(pending.keys, (next, previous) => {
      ctx.invalidateItems(difference(next, previous));
    });
    ctx.watch(
      () =>
        [...spokenShortcuts().values()]
          .map(({ label }) => shortcutDescriptions.id(label) ?? '')
          .join(' '),
      () => ctx.invalidateItems(),
    );

    // The empty part describes the list while it is empty, once rendered.
    const hasEmpty = ctx.state(false);
    partEffect(ctx, 'empty', () => {
      hasEmpty.set(true);
      return () => hasEmpty.set(false);
    });

    if (isDevelopmentMode) {
      // Extras act on nothing: an item can't hold controls (Not part of
      // Menu). Once per list.
      let hasWarned = false;
      ctx.itemEffect('itemExtras', (key, element) => {
        if (hasWarned || !holdsFocusable(element as Element)) return;
        hasWarned = true;
        warn(
          `menu-list: the extras of item "${key}" hold a focusable element, ` +
            'which a menu item cannot contain. Keep badges, counts and icons ' +
            'there.',
        );
      });
      // A menu needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const list = rootElement();
          if (
            !list ||
            list.hasAttribute('aria-label') ||
            list.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'menu-list: the list has no name. Give it labelledBy or an ' +
              'aria-label.',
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
      isDisabled,
      collection,
      checked,
      kindOf,
      hrefOf: (key: string) => kinds().hrefs.get(key),
      shortcutOf: (key: string) => spokenShortcuts().get(key),
      shortcutDescriptionId: (label: string) => shortcutDescriptions.id(label),
      /** Whether any item is checkable: the agent reports `value` only then. */
      isSelectable: () => kinds().isSelectable,
      isEnabled,
      /** Whether the item's action is pending (Pending actions). */
      isItemPending: (key: string) => pending.isPending(key),
      /** The pending items, in the order they ran. */
      pendingKeys: pending.keys,
      roving,
      hoveredKey: () => hoveredKey.get(),
      pressedKey: press.pressedKey,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      isFromNested,
      /** An item's id, made from the list's (Menu names a submenu by it). */
      itemId: (key: string) => itemId(ctx.ids.root, 'item', key),
      hasEmpty: () => hasEmpty.get(),
      base: () => ctx.ids.root,
      itemHandlers,
      isRendered: (part: string, key: string) =>
        ctx.itemElement(part, key) !== null,
      /**
       * Item extras describe their item while rendered, unless the consumer
       * hid them: a reference reads hidden content (accname, step 2A).
       */
      isDescribedByExtras(key: string) {
        const extras = ctx.itemElement('itemExtras', key) as Element | null;
        return extras !== null && extras.getAttribute('aria-hidden') !== 'true';
      },
      /** Where focus goes when the list next takes it (Menu's open). */
      setTabStop: (key: string | null) => roving.setTabStop(key),
      /** Hears every item that runs (Menu's closing). */
      onRun(listener: (ran: MenuRun) => void) {
        runListeners.push(listener);
      },
      /** The items that open submenus (Menu's Submenus). */
      setSubmenus(next: MenuListSubmenus | null) {
        submenus = next;
      },
      /** Sees each hover first (Menu's safe area). */
      setHoverGuard(guard: MenuHoverGuard | null) {
        hoverGuard = guard;
      },
      /** Hears each hover taken (Menu's submenus). */
      setHoverListener(listener: MenuHoverListener | null) {
        hoverListener = listener;
      },
      /**
       * Lets hover take focus while focus is outside the list, as a
       * submenu's does while its parent has it (Focus).
       */
      setHoverFocus(read: (() => boolean) | null) {
        canHoverFocus = read;
      },
      /**
       * Runs an item as a press does: the agent bridge's path (Agent
       * bridge). A link opens through its element's `click()`. Refused for a
       * disabled or pending item.
       */
      activate(key: string): boolean {
        if (!canRun(key)) return false;
        if (kindOf(key) !== 'link') return run(key, 'press');
        const element = itemElement(key);
        if (!element) return false;
        element.click();
        return true;
      },
      /**
       * Runs an item as a press does (Menu's press, drag and release). The
       * release's click goes to what holds both the trigger and the item,
       * never to a link, so a link opens here through its own click, with
       * the release's modifiers held (Links).
       */
      run(key: string, runEvent?: PointerEvent): boolean {
        if (!canRun(key)) return false;
        const element = itemElement(key);
        if (kindOf(key) === 'link' && element && isAnchorLink(element)) {
          openLink(element, runEvent);
        }
        return run(key, 'press', runEvent);
      },
    };
  },
  expose({ props, api }) {
    return {
      value: keysOf(props.value.get()),
      focusedKey: api.roving.focusedKey(),
      isDisabled: api.isDisabled(),
      pendingKeys: api.pendingKeys(),
    };
  },
  connect({ props, ids, api }) {
    const isEmpty = api.collection().options.length === 0;
    const isDisabled = api.isDisabled();
    const rootProps = api.roving.rootProps();
    const root: DomPartProps = {
      attrs: {
        id: ids.root,
        role: 'menu',
        'aria-orientation': 'vertical',
        'aria-labelledby': props.labelledBy(),
        'aria-describedby': isEmpty && api.hasEmpty() ? ids.empty : undefined,
        'aria-disabled': isDisabled ? 'true' : undefined,
        // Focus sits on an item; with none, the list takes it (Focus), and
        // never as a Tab stop of its own.
        tabindex: '-1',
        'data-empty': flag(isEmpty),
        'data-disabled': flag(isDisabled),
      },
      on: rootProps.on ?? {},
    };
    return {
      root: root as PartProps,
      empty: {
        attrs: {
          id: ids.empty,
          hidden: flag(!isEmpty),
          'data-disabled': flag(isDisabled),
        },
      },
    };
  },
  connectItem({ api }, part, key) {
    const base = api.base();
    const isListDisabled = api.isDisabled();
    const common = { 'data-disabled': flag(isListDisabled) };
    switch (part) {
      case 'itemLabel':
      case 'itemDescription':
      case 'itemExtras':
      case 'groupLabel':
        return {
          attrs: {
            id: itemId(base, part, key),
            role: part === 'groupLabel' ? 'presentation' : undefined,
            ...common,
          },
        };
      case 'itemShortcut':
        return {
          attrs: {
            id: itemId(base, part, key),
            'aria-hidden': 'true',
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
        };
    }
    const kind = api.kindOf(key);
    const isDisabled = !api.isEnabled(key);
    const isPending = api.isItemPending(key);
    const isCheckable = kind === 'checkbox' || kind === 'radio';
    const isChecked = isCheckable && api.checked().has(key);
    const isFocused = api.roving.focusedKey() === key;
    const shortcut = api.shortcutOf(key);
    const href = api.hrefOf(key);
    const result: DomPartProps = {
      attrs: {
        role:
          kind === 'checkbox'
            ? 'menuitemcheckbox'
            : kind === 'radio'
              ? 'menuitemradio'
              : 'menuitem',
        id: itemId(base, 'item', key),
        ...api.roving.itemProps(key).attrs,
        'aria-checked': isCheckable ? String(isChecked) : undefined,
        // A pending item keeps focus and says it is busy (Pending actions).
        'aria-disabled': isDisabled || isPending ? 'true' : undefined,
        'aria-busy': isPending ? 'true' : undefined,
        'aria-labelledby': api.isRendered('itemLabel', key)
          ? itemId(base, 'itemLabel', key)
          : undefined,
        'aria-describedby': references(
          api.isRendered('itemDescription', key)
            ? itemId(base, 'itemDescription', key)
            : undefined,
          api.isDescribedByExtras(key)
            ? itemId(base, 'itemExtras', key)
            : undefined,
          shortcut ? api.shortcutDescriptionId(shortcut.label) : undefined,
        ),
        'aria-keyshortcuts': shortcut?.keys || undefined,
        // Only a link's: a disabled link has none, so nothing opens it.
        ...(kind === 'link' ? { href: isDisabled ? undefined : href } : {}),
        'data-selected': flag(isChecked),
        'data-checkable': isCheckable ? kind : undefined,
        'data-link': flag(kind === 'link'),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isFocusVisible()),
        'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
        'data-pressed': flag(api.pressedKey() === key),
        'data-pending': flag(isPending),
        ...common,
        'data-disabled': flag(isDisabled),
      },
      on: api.itemHandlers(key),
    };
    return result as PartProps;
  },
  // The agent bridge's menu (Agent bridge): its items from its data, its
  // value only while an item can be checked.
  agent: {
    kind: 'menu',
    state: {
      value: (state, api) => (api.isSelectable() ? state.value : undefined),
    },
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
