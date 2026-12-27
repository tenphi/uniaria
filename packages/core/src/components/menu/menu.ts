/**
 * Menu, from the approved spec (`./spec.md`): a trigger, MenuList and
 * Popover composed, as Select is a trigger, Listbox and Popover. MenuList is
 * the list, its items, selection, keys and typeahead; Popover holds it in
 * the top layer, places it, dismisses it and runs the closing phase. Menu
 * adds the trigger, a Button with `aria-haspopup="menu"`, the keys and
 * presses that open the menu, where focus goes, and when an item that ran
 * closes it. Popover's dialog role becomes `presentation`, and its tabindex
 * and name are dropped: the list inside is the menu (Resolved questions 13).
 *
 * - Opening (Keyboard, Pointer and touch): Enter, Space and ArrowDown on
 *   the trigger open it on the first enabled item, ArrowUp on the last; a
 *   mouse or pen on press start, touch and screen readers on release. In
 *   `longPress` mode a press runs the trigger's `press`, and a long press or
 *   Alt with an arrow opens the menu, which the trigger's description says
 *   (Button's long press, which Menu gives it).
 * - Press, drag and release from the trigger runs the item released over,
 *   once the pointer moved 10 px, as Select's. The release's click goes to
 *   what holds both, so a link opens through its own click (#321). A
 *   submenu that hover opened during the drag hands its release to the
 *   root, whose trigger the press went down on, so its item runs too.
 * - Closing after an item runs follows React Aria's rules, unless
 *   `shouldCloseOnSelect` says otherwise (Pointer and touch, Closing).
 * - Focus (Focus): opening focuses the first or last enabled item, else the
 *   first item, else the list; closing returns focus to the trigger a task
 *   later, unless something else took it first (an action's field, a press
 *   let through). Tab closes and moves on from the trigger, as Select's.
 * - The popup is modal: a press outside closes it and reaches nothing else,
 *   unless `shouldBlockOutsidePress` lets it through (Resolved questions 7).
 *   A right press it lets through closes it too, so the next context menu,
 *   or the browser's, opens at once (Pointer and touch, Outside).
 * - Context menus (Context menus): the `target` part's context menu, from
 *   `createContextMenu`, opens the menu at the point asked, or at the
 *   center of what has focus in the target from a key. Script mode places
 *   it against the point; CSS mode moves the `anchor` part there while it
 *   is shown, else places it against the target (Positioning). Focus goes
 *   back to where it was when it opened, and Tab moves on from there. One
 *   asked on the target while the menu is open moves it. The target gets
 *   no attributes.
 *
 * - Submenus (Submenus): a menu with no trigger or target inside an item
 *   of another opens as its submenu, found through the inherited `menu`
 *   link (`./link.ts`) and named by `triggerKey`, else by the item it sits
 *   in. It registers with that menu, which writes the item's ARIA, opens it
 *   from Enter, Space, the arrow toward it and a press with focus inside,
 *   and from a 200 ms hover with focus staying on the item, and closes it
 *   when hover or focus moves to another item, past the safe area
 *   (`createSafeArea`). Its popup is nested: non-modal, placed beside the
 *   item. Escape and the arrow back close one level; an item that runs
 *   closes every level, and Tab closes them all from the root.
 * - A disabled fieldset (Field spec, A disabled fieldset; owner,
 *   2026-12-08, #362) around what opens the menu, its trigger, else its
 *   target, else its popup (a submenu's, inside its parent's item),
 *   disables it as `isDisabled` does: nothing opens it and every item is
 *   disabled. The popup sits wherever the consumer renders it, often out of
 *   the set, so what opens it decides. The trigger's native `disabled`
 *   stays the `isDisabled` prop's: the set disables it natively.
 */

import {
  changeOf,
  createContextMenu,
  createDescription,
  createFieldsetDisabled,
  createSafeArea,
  getSettings,
  isComposing,
  isDevelopmentMode,
  isRtl,
  mergeHandlers,
  partEffect,
  partElement,
  restoreFocus,
  warn,
} from '../../dom';
import type {
  AnchorPoint,
  ContextMenuEvent,
  DomHandlers,
  DomItemPartProps,
  DomPartProps,
  PositionArea,
  PressEvent,
} from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import { addLongPress } from '../../dom/press';
import { createTabAway } from '../../dom/tab-away';
import { pinToPoint } from '../../dom/position';
import { awaitReturn, noteReturn } from '../../dom/return-focus';
import {
  containsDeep,
  deepActiveElement,
  hiddenRootOf,
} from '../../dom/shadow';
import type {
  ActionDetails,
  ChangeDetails,
  ChangeOptions,
  ChangeReason,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { collectionItems, toKeys } from '../agent';
import { TRIGGER_PARTS, button } from '../button/button';
import { keyList, keysOf } from '../listbox/keys';
import { menuList } from '../menu-list/menu-list';
import type { MenuRun, MenuSelectionMode } from '../menu-list/menu-list';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';
import type { PopoverDismissEvent } from '../popover/popover';
import { menuLink } from './link';
import type { MenuLinkApi, MenuSubmenu } from './link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/**
 * How far a press that opened the menu must move before its release runs
 * an item (Pointer and touch, as Select's Resolved questions 6).
 */
const DRAG_DISTANCE = 10;

/** How long a mouse or pen rests on an item before its submenu opens. */
const SUBMENU_HOVER_DELAY = 200;

/** The trigger's description in long press mode (React Aria's text). */
const LONG_PRESS_DESCRIPTION =
  'Long press or press Alt + ArrowDown to open menu';

export type MenuTriggerMode = 'press' | 'longPress';

/**
 * How a context menu opened (Context menus): the point it is placed at, and
 * where focus was, which it goes back to.
 */
interface ContextOpening {
  readonly point: AnchorPoint;
  readonly returnTo: HTMLElement | null;
  /** Its target wasn't in the page, so it had no place to measure (#701). */
  readonly isAway?: boolean;
}

/** A context menu in CSS mode warns once without an anchor part. */
let hasWarnedAnchor = false;

/**
 * Whether an item that ran closes the menu, by React Aria's rules
 * (Pointer and touch, Closing): an action or a link closes it, and so does
 * Enter; Space keeps a checkable item's menu open, and a press keeps a
 * checkbox item's.
 */
function closesAfter(ran: MenuRun): boolean {
  if (ran.kind === 'action' || ran.kind === 'link') return true;
  if (ran.via === 'enter') return true;
  if (ran.via === 'space') return false;
  return ran.kind === 'radio';
}

export const menu = defineBehavior({
  name: 'menu',
  parts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'target',
    'anchor',
    'root',
    'header',
    'list',
    'empty',
    'footer',
    'arrow',
  ],
  // A menu inside an item of another is its submenu (Submenus).
  links: [menuLink],
  provides: [menuLink],
  // They sit outside the popup (root AGENTS.md → Part markers).
  outsideParts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'target',
    'anchor',
  ],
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
    // MenuList's. The element reads them from its item and group parts
    // while the consumer sets none.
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
    getHref: prop<((item: never) => string | undefined) | undefined>(
      undefined,
      { attribute: false },
    ),
    getShortcut: prop<((item: never) => string | undefined) | undefined>(
      undefined,
      { attribute: false },
    ),
    getSelectionMode: prop<
      ((group: never) => MenuSelectionMode | undefined) | undefined
    >(undefined, { attribute: false }),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    selectionMode: prop<MenuSelectionMode>('none'),
    value: bindable<readonly string[]>([], { attribute: false }),
    shouldFocusWrap: prop(true),
    isDisabled: prop(false),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    pendingAnnouncement: prop('Loading'),
    // Popover's.
    isOpen: bindable(false),
    isDismissable: prop(true),
    isKeyboardDismissDisabled: prop(false),
    shouldCloseOnInteractOutside: prop<
      ((target: Element) => boolean) | undefined
    >(undefined, { attribute: false }),
    shouldBlockOutsidePress: prop<boolean | ((target: Element) => boolean)>(
      true,
    ),
    shouldRestoreFocus: prop(true),
    // Unset, below the trigger, or beside the item for a submenu
    // (Positioning).
    positionArea: prop<PositionArea | undefined>(undefined, {
      type: 'string',
    }),
    positionTryFallbacks: prop<string | undefined>(undefined, {
      type: 'string',
    }),
    // Menu's own.
    triggerMode: prop<MenuTriggerMode>('press'),
    // A submenu's item in its parent; on elements, the item it sits in.
    triggerKey: prop<string | undefined>(undefined, { type: 'string' }),
    shouldCloseOnSelect: prop<boolean | undefined>(undefined, {
      type: 'boolean',
    }),
  },
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['open', 'close'],
  events: {
    action: event<string>({ isAction: true }),
    dismiss: event<PopoverDismissEvent>(),
    // The trigger's own press, in long press mode.
    press: event<PressEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const value = keyList(props.value);
    const isOpen = props.isOpen;
    const isLongPress = () => props.triggerMode() === 'longPress';
    const triggerElement = () => partElement(ctx, 'trigger');
    const popupElement = () => partElement(ctx, 'root');
    const targetElement = () => partElement(ctx, 'target');
    // Its own `isDisabled`, or a disabled fieldset around what opens it
    // (see the module notes).
    const isInDisabledFieldset = createFieldsetDisabled(
      ctx,
      () => triggerElement() ?? targetElement() ?? popupElement(),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();

    // As a submenu (Submenus): the menu it opens from, and its item there.
    /** Its item's key in `parent`: `triggerKey`, else the item it sits in. */
    const keyIn = (parent: MenuLinkApi): string | null =>
      props.triggerKey() ??
      parent.itemKeyAround(popupElement() ?? partElement(ctx, 'list'));
    /**
     * The menu around it, unless it has a trigger or a target of its own:
     * then it is a separate menu (A menu inside an item).
     */
    const parentMenu = (): MenuLinkApi | undefined => {
      if (ctx.element('trigger') || ctx.element('target')) return undefined;
      return ctx.link(menuLink, (api) => {
        const key = keyIn(api);
        return key === null ? null : api.itemIdOf(key);
      })?.api;
    };
    const submenuAt = (): { parent: MenuLinkApi; key: string } | null => {
      const parent = parentMenu();
      const key = parent ? keyIn(parent) : null;
      return parent && key !== null ? { parent, key } : null;
    };

    // The list, named by the trigger (ARIA), or a submenu's item.
    const list = ctx.use(
      menuList,
      passProps(
        props,
        [
          'items',
          'getKey',
          'getTextValue',
          'isItemDisabled',
          'getChildren',
          'getHref',
          'getShortcut',
          'getSelectionMode',
          'disabledKeys',
          'selectionMode',
          'shouldFocusWrap',
          'pendingAnnouncement',
        ],
        {
          get value() {
            return value.get();
          },
          onValueChange: (next: readonly string[], details: ChangeDetails) =>
            value.set(next, details),
          get isDisabled() {
            return isDisabled();
          },
          get labelledBy() {
            return (
              props.labelledBy() ??
              (ctx.element('trigger') ? ctx.ids.trigger : submenuLabel())
            );
          },
          // Menu's action is MenuList's: what it waits for keeps the item
          // pending (Pending actions). The menu is still open, and lets go
          // of focus that the action moves to a field (Focus).
          onAction: (key: string, details: ActionDetails) =>
            letFocusLeave(() => ctx.emit('action', key, details)),
        },
      ),
      { parts: { root: 'list' } },
    );
    const collection = () => list.api.collection();
    function submenuLabel(): string | undefined {
      const at = submenuAt();
      return at ? at.parent.itemIdOf(at.key) : undefined;
    }
    const itemElementOf = (key: string) =>
      ctx.itemElement('item', key) as HTMLElement | null;
    /** Runs what may move focus out of this menu and those it opened from. */
    const letFocusLeave = <Result>(run: () => Result): Result =>
      layer.api.letFocusLeave(() => {
        const parent = parentMenu();
        return parent ? parent.letFocusLeave(run) : run();
      });

    /** Where focus goes when the menu opens: from the opening key. */
    let openEdge: 'first' | 'last' = 'first';
    /** The first or last enabled item, else the first item (Focus). */
    const edgeKey = (edge: 'first' | 'last'): string | null => {
      const items = collection();
      return (
        (edge === 'last' ? items.last() : items.first()) ??
        items.keys[0] ??
        null
      );
    };
    // Why the menu was last asked to close: a scroll took the trigger out
    // of view, and focusing it would scroll the page back (Popover spec,
    // Resolved questions 10).
    let closeReason: ChangeDetails['reason'] | null = null;

    /** How it last opened: `null` from the trigger (Context menus). */
    const contextOpening = ctx.state<ContextOpening | null>(null);
    /** open() placed this opening, which the watch below doesn't redo. */
    let isPlaced = false;
    /** placeFor() placed this opening: until the menu closes. */
    let isOpeningPlaced = false;

    /** What has focus, unless that is nothing or inside the popup. */
    const focusedOutside = (): HTMLElement | null => {
      const doc = (targetElement() ?? popupElement())?.ownerDocument;
      const active = doc && (deepActiveElement(doc) as HTMLElement | null);
      if (!doc || !active || active === doc.body) return null;
      return containsDeep(popupElement(), active) ? null : active;
    };

    /**
     * Without a trigger, the menu opens as a context menu at the target's
     * center, as from a key: open(), the agent bridge, a consumer's isOpen.
     */
    const defaultOpening = (): ContextOpening | null => {
      const target = targetElement();
      if (triggerElement() || !target) return null;
      const box = target.getBoundingClientRect();
      return {
        point: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
        returnTo: focusedOutside(),
        isAway: !target.isConnected,
      };
    };

    /**
     * Places the popup for an opening (Positioning): against the trigger,
     * or a context menu's point. CSS mode anchors to an element, so it
     * takes the anchor part, which is moved to the point while shown
     * (below), else the target.
     */
    const placeFor = (at: ContextOpening | null) => {
      contextOpening.set(at);
      isOpeningPlaced = true;
      // A submenu, beside its item, nested in the popup it sits in.
      const nested = submenuAt();
      const item = nested ? nested.parent.itemElementOf(nested.key) : null;
      if (item) {
        layer.api.placeAt({ source: item, anchor: item, isNested: true });
        return;
      }
      const target = targetElement();
      if (!at || !target) {
        layer.api.placeAt(null);
        return;
      }
      if (getSettings().positioning !== 'css') {
        layer.api.placeAt({ source: target, anchor: at.point });
        return;
      }
      const anchor = partElement(ctx, 'anchor');
      if (!anchor && !hasWarnedAnchor) {
        hasWarnedAnchor = true;
        warn(
          'menu: in CSS positioning mode, a context menu without an anchor ' +
            'part opens against its target. Render an anchor part for it ' +
            'to open at the point.',
        );
      }
      layer.api.placeAt({ source: target, anchor: anchor ?? target });
    };

    /** As a submenu: its item's element, heard also as it changes. */
    const itemInParent = (): HTMLElement | null => {
      const nested = submenuAt();
      if (!nested) return null;
      ctx.link(menuLink, (api) => api.itemElementOf(nested.key));
      return nested.parent.itemElementOf(nested.key);
    };
    // Its item gets another element while it is open: it stays, beside the new
    // one. Popover would take the old one for scrolled out of view (#607).
    ctx.watch(
      () => (isOpen.get() ? itemInParent() : null),
      (item, before) => {
        if (item && before) placeFor(contextOpening.get());
      },
    );

    /** Popover focuses the list as it opens, except for a hover's submenu. */
    let shouldFocusOnOpen = true;
    const open = (
      edge: 'first' | 'last',
      change?: ChangeOptions,
      at: ContextOpening | null = defaultOpening(),
      shouldFocus = true,
    ) => {
      if (isDisabled()) return;
      openEdge = edge;
      closeReason = null;
      shouldFocusOnOpen = shouldFocus;
      // Before it opens, so it is placed there from its first frame.
      placeFor(at);
      isPlaced = true;
      isOpen.set(true, change);
      // A consumer that keeps it closed leaves nothing for a later open.
      if (!isOpen.get()) openEdge = 'first';
    };
    const close = (change?: ChangeOptions) => {
      closeReason = change?.reason ?? null;
      isOpen.set(false, change);
    };

    /**
     * Where focus goes back to (Focus): the trigger, or where it was when a
     * context menu opened.
     */
    const returnElement = (): HTMLElement | null => {
      const nested = submenuAt();
      if (nested) return nested.parent.itemElementOf(nested.key);
      const at = contextOpening.get();
      return at ? at.returnTo : triggerElement();
    };

    // From where focus goes back to (Focus), else the target.
    const tabAway = createTabAway(
      ctx,
      () => returnElement() ?? targetElement(),
    );

    /**
     * The popup while the menu is open. An app that renders it only then has
     * taken it out, and focus with it, before the menu hears that it closed.
     * One that hasn't arrived (#701) took no focus.
     */
    let openPopup: HTMLElement | null = null;

    /**
     * Focus goes back a task later, unless something else took it by then:
     * an action that focused a field, a press outside that the menu let
     * through, Tab (Focus).
     */
    const restoreLater = () => {
      const returnTo = returnElement();
      const popup = openPopup;
      openPopup = null;
      if (!returnTo || !popup) return;
      if (!props.shouldRestoreFocus()) return;
      // For what an item's action opened (Focus).
      noteReturn(popup, [returnTo]);
      if (closeReason === 'scroll') return;
      // The menu it sits in closed: focus goes where that one's goes.
      if (closeReason === 'parent') return;
      const parent = parentMenu();
      const doc = returnTo.ownerDocument;
      const isLost = () => {
        const active =
          hiddenRootOf(popup)?.activeElement ?? deepActiveElement(doc);
        return (
          active === null || active === doc.body || containsDeep(popup, active)
        );
      };
      if (!isLost()) return;
      const stopAwaiting = awaitReturn(popup);
      doc.defaultView?.setTimeout(() => {
        stopAwaiting();
        if (isOpen.get() || !returnTo.isConnected || !isLost()) return;
        if (parent && !parent.isOpen()) return;
        restoreFocus(returnTo);
      });
    };

    // Before Popover's, so they run first in a flush: the list's tab stop is
    // set before Popover focuses the list on open.
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (isNowOpen) {
          // Opened by the consumer's isOpen: placed as open() would.
          if (!isPlaced) placeFor(defaultOpening());
          isPlaced = false;
          list.api.setTabStop(edgeKey(openEdge));
          openEdge = 'first';
        } else {
          isPlaced = false;
          isOpeningPlaced = false;
          // Its submenus close with it, through the layer stack.
          cancelHoverOpen();
          safeArea.stop();
          if (closeReason === 'blur') tabAway.moveOn();
          else tabAway.forget();
          restoreLater();
        }
        // A submenu tells the menu it opens from (Submenus).
        registration?.parent.submenuOpenChange(registration.key, isNowOpen);
      },
    );
    // Beside the menu it opens from, it looks right until that closes: what
    // has focus in it isn't in that menu then, so focus is lost (#768).
    if (isDevelopmentMode) {
      let hasWarned = false;
      partEffect(
        ctx,
        'root',
        (popup) => {
          const nested = submenuAt();
          const item = nested?.parent.itemElementOf(nested.key);
          if (hasWarned || !item?.isConnected || !popup.isConnected) return;
          if (containsDeep(item, popup)) return;
          hasWarned = true;
          warn(
            `menu: the popup of a submenu must be inside its item, '${nested!.key}'. ` +
              'Elsewhere, focus is lost when the menu closes. Render it in that item.',
          );
        },
        () => isOpen.get(),
      );
    }

    // Open from the start (`defaultOpen`, a consumer's `isOpen` on mount),
    // which the watch above never sees change: placed as open() would once
    // started. Popover falls back to the trigger, but a submenu's anchor is
    // its item and a context menu's its point, which only Menu knows
    // (Positioning). Not again on a restart, which keeps where it opened.
    ctx.effect(() => {
      if (isOpen.get() && !isOpeningPlaced) placeFor(defaultOpening());
    });

    // Each time the menu closes, so a wait that settles after it closed
    // and opened again closes nothing (Pending actions).
    let session = 0;
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (!isNowOpen) session++;
      },
    );

    // An item that ran closes the menu by the rules (Pointer and touch,
    // Closing), after its `action`: once what the action waits for
    // resolves, if the menu stayed open since (Pending actions). An action
    // that moves focus keeps it (Focus).
    list.api.onRun((ran) => {
      // A submenu still shows its items while it plays its exit animation:
      // one chosen then closes the menus it opened from (Submenus).
      if (!isOpen.get() && !submenuAt()) return;
      const shouldClose = props.shouldCloseOnSelect() ?? closesAfter(ran);
      if (!shouldClose) return;
      const change = changeOf(
        'option',
        ran.event,
        ctx.itemElement('item', ran.key) ?? partElement(ctx, 'list'),
      );
      // Every level, from a submenu's item (Submenus).
      if (!ran.settled) {
        closeTree(change);
        return;
      }
      const opened = session;
      void ran.settled.then((isResolved) => {
        if (!isResolved || session !== opened || !isOpen.get()) return;
        ctx.batch(() => closeTree(change));
      });
    });

    const layer = ctx.use(
      popover,
      passProps(
        props,
        [
          'isDisabled',
          'isDismissable',
          'isKeyboardDismissDisabled',
          'shouldCloseOnInteractOutside',
          'shouldBlockOutsidePress',
        ],
        {
          // The list names what the popup holds; the popup itself is a box
          // with no name (connect() drops it), so Popover doesn't warn that a
          // context menu, which has no trigger, has none.
          get labelledBy() {
            return ctx.ids.list;
          },
          get isOpen() {
            return isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) => {
            closeReason = next ? null : details.reason;
            return isOpen.set(next, details);
          },
          onDismiss: (detail: PopoverDismissEvent) =>
            ctx.emit('dismiss', detail),
          // Menu restores focus itself, a task later (Focus).
          shouldRestoreFocus: false,
          get shouldFocusOnOpen() {
            return shouldFocusOnOpen;
          },
          // Below the trigger, or beside a submenu's item (Positioning).
          get positionArea() {
            return (
              props.positionArea() ??
              (submenuAt()
                ? 'inline-end span-block-end'
                : 'block-end span-inline-end')
            );
          },
          get positionTryFallbacks() {
            return (
              props.positionTryFallbacks() ??
              (submenuAt()
                ? 'flip-inline, flip-block'
                : 'flip-block, flip-inline')
            );
          },
        },
      ),
      {
        parts: {
          triggerLabel: null,
          triggerDescription: null,
          title: null,
          description: null,
          close: null,
        },
      },
    );

    // After the layer's own effects, which find out whether it is here.
    partEffect(
      ctx,
      'root',
      (popup) => {
        openPopup = popup;
      },
      () => isOpen.get() && layer.api.isHere(),
    );

    // It arrives (#701): its target's place is known now, before it is shown,
    // and focus goes to the item of a submenu that is open too, which another
    // item's focus would close.
    ctx.watch(layer.api.isHere, (isHere) => {
      if (!isHere || !layer.api.isLate()) return;
      if (contextOpening.get()?.isAway) placeFor(defaultOpening());
      const key = openSubmenuKey.get();
      if (key !== null) list.api.setTabStop(key);
    });

    /**
     * A context menu asked for on the target (Context menus) opens the menu
     * at its point, or moves the open menu there, with focus on its first
     * enabled item again; focus still goes back to where it was when it
     * opened.
     */
    const onContextMenu = (asked: ContextMenuEvent) => {
      const popup = popupElement();
      const origin = asked.event.target as Node | null;
      // One asked inside the open menu, when its popup sits in the target.
      if (popup && origin && popup.contains(origin)) return;
      const box = asked.target.getBoundingClientRect();
      const point = { x: box.left + asked.x, y: box.top + asked.y };
      if (!isOpen.get()) {
        open('first', changeOf('trigger', asked.event, asked.target), {
          point,
          returnTo: focusedOutside(),
        });
        return;
      }
      const current = contextOpening.get();
      placeFor({
        point,
        returnTo: current ? current.returnTo : triggerElement(),
      });
      const key = edgeKey('first');
      list.api.setTabStop(key);
      if (key !== null) list.api.roving.focus(key);
    };
    const contextMenu = createContextMenu(ctx, {
      part: 'target',
      isDisabled,
      onContextMenu,
    });

    // A right press the menu lets through closes it, so the next context
    // menu, or the browser's, opens at once (Pointer and touch, Outside;
    // Context menus). The layer stack closes only for the primary button's
    // press it lets through; one it blocks, it closes itself.
    partEffect(
      ctx,
      'root',
      (root) => {
        const view = root.ownerDocument.defaultView;
        if (!view) return;
        const onPress = (pressEvent: MouseEvent) => {
          if (!isOpen.get()) return;
          if (pressEvent.type === 'pointerdown' && pressEvent.button !== 2) {
            return;
          }
          const origin = (pressEvent.composedPath?.()[0] ??
            pressEvent.target) as Element | null;
          if (origin?.nodeType !== 1) return;
          for (const own of [root, targetElement(), triggerElement()]) {
            if (own?.contains(origin)) return;
          }
          if (!props.isDismissable()) return;
          // A submenu blocks nothing: the menu it opens from blocks what
          // lies outside them both (Pointer and touch, Inside the tree).
          const shouldBlock = submenuAt()
            ? false
            : props.shouldBlockOutsidePress();
          const isBlocked =
            typeof shouldBlock === 'function'
              ? shouldBlock(origin)
              : shouldBlock;
          if (isBlocked) return;
          if (props.shouldCloseOnInteractOutside()?.(origin) === false) return;
          ctx.batch(() => layer.api.dismiss('outside', pressEvent));
        };
        view.addEventListener('pointerdown', onPress, true);
        view.addEventListener('contextmenu', onPress, true);
        return () => {
          view.removeEventListener('pointerdown', onPress, true);
          view.removeEventListener('contextmenu', onPress, true);
        };
      },
      () => isOpen.get() && layer.api.isHere(),
    );

    // CSS mode: the anchor part sits at a context menu's point while the
    // popup is shown, for the consumer's anchor positioning (Positioning).
    let unpin: (() => void) | undefined;
    ctx.watch(
      () => {
        const at = contextOpening.get();
        return at && layer.api.isShown() && getSettings().positioning === 'css'
          ? at.point
          : null;
      },
      (point) => {
        unpin?.();
        unpin = undefined;
        const anchor = partElement(ctx, 'anchor');
        if (point && anchor) unpin = pinToPoint(anchor, point);
      },
    );
    ctx.effect(() => () => {
      unpin?.();
      unpin = undefined;
    });

    /** Focuses the trigger without scrolling, unless it has focus. */
    const focusTrigger = () => {
      const trigger = triggerElement();
      if (trigger && focusedElementIn(trigger) !== trigger) {
        trigger.focus({ preventScroll: true });
      }
    };

    // Touch and screen readers open on release, on the click (Pointer and
    // touch); a mouse or pen opens on press start, below. In long press
    // mode, a press is the trigger's own.
    const trigger = ctx.use(
      button,
      () => ({
        // Its own only: Button follows a disabled fieldset around the
        // trigger itself, leaving its native `disabled` to the browser.
        isDisabled: props.isDisabled(),
        shouldPreventFocusOnPress: !isLongPress(),
        onPress: (pressEvent: PressEvent) => {
          const change = changeOf('trigger', pressEvent);
          if (isLongPress()) {
            if (isOpen.get()) close(change);
            else ctx.emit('press', pressEvent);
            return;
          }
          if (
            pressEvent.pointerType !== 'touch' &&
            pressEvent.pointerType !== 'virtual'
          ) {
            return;
          }
          focusTrigger();
          if (isOpen.get()) close(change);
          else open('first', change);
        },
      }),
      { parts: TRIGGER_PARTS },
    );
    const longPressDescription = createDescription(ctx, {
      part: 'trigger',
      text: () =>
        isLongPress() && !trigger.api.isDisabled() && !trigger.api.isPending()
          ? LONG_PRESS_DESCRIPTION
          : undefined,
      isHiddenFromKeyboard: () => true,
    });
    trigger.api.describeLongPress(longPressDescription.id);
    const onLongPress = (pressEvent: PressEvent) => {
      focusTrigger();
      open('first', changeOf('trigger', pressEvent));
    };
    addLongPress(trigger.api.press(), {
      get onLongPress() {
        return isLongPress() ? onLongPress : undefined;
      },
    });

    // A consumer's own `aria-haspopup` on the trigger stays (Anatomy,
    // Vaadin #511). Read from the element each time connect() runs, which
    // is before the binder writes to an element that attaches, so what the
    // element holds is the consumer's, or the `menu` written before.
    const hasPopup = () =>
      triggerElement()?.getAttribute('aria-haspopup') || 'menu';

    const onTriggerKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled() || isOpen.get()) return;
      if (keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.shiftKey) return;
      const isArrow =
        keyEvent.key === 'ArrowDown' || keyEvent.key === 'ArrowUp';
      if (isLongPress()) {
        // Enter and Space press it; Alt with an arrow opens it (Keyboard).
        if (!isArrow || !keyEvent.altKey) return;
      } else if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
        if (keyEvent.altKey) return;
      } else if (!isArrow) {
        return;
      }
      keyEvent.preventDefault();
      if (keyEvent.repeat) return;
      open(
        keyEvent.key === 'ArrowUp' ? 'last' : 'first',
        changeOf('trigger', keyEvent),
      );
    };

    // Press, drag and release (Pointer and touch): where the mouse or pen
    // press that opened the menu went down, until it is released.
    let drag: { pointerId: number; x: number; y: number } | null = null;
    let endDrag: (() => void) | undefined;

    const onTriggerPointerDown = (pointerEvent: PointerEvent) => {
      if (pointerEvent.button !== 0 || pointerEvent.pointerType === 'touch') {
        return;
      }
      if (isLongPress()) return;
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
      // After the items' own handlers, which run before the document's.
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

    /**
     * Ends the press, drag and release that `pointerEvent` releases, and
     * says whether it moved far enough to run an item. A submenu's is the
     * root's, whose trigger the press went down on, so a release over an
     * item of a submenu that opened during the drag runs it too.
     */
    const releaseDrag = (pointerEvent: PointerEvent): boolean => {
      const nested = submenuAt();
      if (nested) return nested.parent.releaseDrag(pointerEvent);
      const from = drag;
      if (!from || pointerEvent.pointerId !== from.pointerId) return false;
      endDrag?.();
      const distance = Math.hypot(
        pointerEvent.clientX - from.x,
        pointerEvent.clientY - from.y,
      );
      return distance >= DRAG_DISTANCE;
    };
    const onItemPointerUp = (key: string, pointerEvent: PointerEvent) => {
      if (releaseDrag(pointerEvent)) list.api.run(key, pointerEvent);
    };

    // Its submenus (Submenus): one registered per item that opens one.
    const submenus = ctx.state<ReadonlyMap<string, MenuSubmenu>>(new Map());
    /** The item whose submenu is open: one per level. */
    const openSubmenuKey = ctx.state<string | null>(null);
    const submenuOf = (key: string) => submenus.get().get(key);
    const hasSubmenu = (key: string) =>
      submenuOf(key) !== undefined && list.api.isEnabled(key);
    const safeArea = createSafeArea();
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;
    /** The item whose submenu the timer opens. */
    let hoverKey: string | null = null;
    const cancelHoverOpen = () => {
      clearTimeout(hoverTimer);
      hoverTimer = undefined;
      hoverKey = null;
    };
    /** The last mouse or pen move over an item's own content. */
    let lastMove: { key: string; event: PointerEvent } | null = null;
    ctx.effect(() => () => {
      cancelHoverOpen();
      safeArea.stop();
    });

    /** Closes the open submenu, as hover or focus left its item. */
    const closeSubmenu = (reason: ChangeReason, event?: unknown) => {
      const key = openSubmenuKey.get();
      if (key === null) return;
      submenuOf(key)?.close(changeOf(reason, event, itemElementOf(key)));
    };

    list.api.setSubmenus({
      has: hasSubmenu,
      // Enter, Space, a press or an agent: focus inside (Focus).
      open(key, event) {
        const submenu = submenuOf(key);
        if (!submenu) return;
        const change = changeOf('trigger', event, itemElementOf(key));
        if (!isOpen.get()) open('first', change);
        submenu.open(change, true);
      },
    });

    // A mouse or pen that moves onto an item and rests there opens its
    // submenu, with focus staying on the item; one that moves onto another
    // item closes the open one (Submenus). An item that comes to lie under
    // a resting pointer, as a list opens, does neither.
    list.api.setHoverListener((key, pointerEvent, isMove) => {
      if (!isMove) return;
      cancelHoverOpen();
      if (openSubmenuKey.get() !== key) closeSubmenu('hover', pointerEvent);
      const submenu = submenuOf(key);
      if (!submenu || !hasSubmenu(key) || submenu.isOpen()) return;
      hoverKey = key;
      hoverTimer = setTimeout(() => {
        hoverTimer = undefined;
        hoverKey = null;
        // A new element of the item gets no hover from a mouse that rests.
        const isHovered =
          list.api.hoveredKey() === key ||
          itemElementOf(key)?.matches(':hover');
        // It can be disabled by now, or have no submenu.
        if (!isOpen.get() || !isHovered || !hasSubmenu(key)) return;
        ctx.batch(() =>
          submenu.open(
            changeOf('hover', pointerEvent, itemElementOf(key)),
            false,
          ),
        );
      }, SUBMENU_HOVER_DELAY);
    });
    ctx.watch(list.api.hoveredKey, (key) => {
      if (key !== null && key !== hoverKey) cancelHoverOpen();
    });
    // Focus on another item closes it too.
    ctx.watch(list.api.roving.focusedKey, (key) => {
      if (key !== null && openSubmenuKey.get() !== key) closeSubmenu('focus');
    });

    // The safe area (Submenus): a pointer that leaves the open submenu's
    // item toward it crosses other items without taking them, until it
    // rests.
    list.api.setHoverGuard((key, pointerEvent, replay) => {
      const open = openSubmenuKey.get();
      if (open === null || open === key) {
        safeArea.stop();
        return false;
      }
      const point = { x: pointerEvent.clientX, y: pointerEvent.clientY };
      if (safeArea.contains(point, replay)) return true;
      safeArea.stop();
      return false;
    });
    /** Pointer moves and leaves on an item, for the safe area. */
    const onItemPointer = (key: string, pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerType === 'touch') return;
      if (list.api.isFromNested(key, pointerEvent)) {
        // In the submenu itself.
        lastMove = null;
        safeArea.stop();
        return;
      }
      if (pointerEvent.type === 'pointermove') {
        lastMove = { key, event: pointerEvent };
        return;
      }
      const from = lastMove?.key === key ? lastMove.event : null;
      lastMove = null;
      if (openSubmenuKey.get() !== key) {
        // Leaving an item the safe area may hold back, into the gap beside
        // the submenu or past the items: resting there gives that item no
        // hover, since the pointer is no longer on it, and the submenu
        // stays open.
        safeArea.leave();
        return;
      }
      // Leaving the item of the open submenu, from its own content.
      const popup = submenuOf(key)?.popup();
      if (!from || !popup) return;
      safeArea.start({ x: from.clientX, y: from.clientY }, popup, 'x');
    };

    /**
     * Keys on an item for submenus (Keyboard): the arrow toward a submenu
     * opens it, the one back closes this submenu, and Escape on an item
     * while a submenu that hover opened is open beside it closes that one.
     */
    const onItemSubmenuKey = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (list.api.isFromNested(key, keyEvent)) return;
      if (
        keyEvent.altKey ||
        keyEvent.ctrlKey ||
        keyEvent.metaKey ||
        keyEvent.shiftKey
      ) {
        return;
      }
      const element = itemElementOf(key);
      const isBackward = isRtl(element);
      const inward = isBackward ? 'ArrowLeft' : 'ArrowRight';
      const outward = isBackward ? 'ArrowRight' : 'ArrowLeft';
      if (keyEvent.key === inward && hasSubmenu(key)) {
        keyEvent.preventDefault();
        submenuOf(key)?.open(changeOf('trigger', keyEvent, element), true);
        return;
      }
      // Focus is at this level while a submenu of it is open: hover opened
      // it, on this item or while the keyboard held another one. The layer
      // stack closes only a layer focus is in, so Escape would close
      // nothing; it closes the level on top, one level at a time.
      const openKey = openSubmenuKey.get();
      if (keyEvent.key === 'Escape' && openKey !== null) {
        if (submenuOf(openKey)?.dismiss(keyEvent)) keyEvent.preventDefault();
        return;
      }
      if (keyEvent.key === outward && submenuAt()) {
        keyEvent.preventDefault();
        // As Escape: back to its item (Focus).
        layer.api.dismiss('escape', keyEvent);
      }
    };

    // As a submenu, it registers with the menu it opens from, which may
    // resolve after it starts (Submenus).
    const asSubmenu: MenuSubmenu = {
      isOpen: () => isOpen.get(),
      listId: () => ctx.ids.list,
      popup: popupElement,
      open(change, shouldFocus) {
        if (isOpen.get()) {
          if (shouldFocus) asSubmenu.focusFirst();
          return;
        }
        open('first', change, null, shouldFocus);
      },
      focusFirst() {
        const key = edgeKey('first');
        list.api.setTabStop(key);
        if (key !== null) list.api.roving.focus(key);
        else partElement(ctx, 'list')?.focus();
      },
      close: (change) => close(change),
      dismiss(event) {
        // A submenu of its own that hover opened is the level on top.
        const inner = openSubmenuKey.get();
        const submenu = inner === null ? undefined : submenuOf(inner);
        if (submenu?.isOpen()) return submenu.dismiss(event);
        // As Escape inside it, through the layer stack.
        if (!props.isDismissable() || props.isKeyboardDismissDisabled()) {
          return false;
        }
        layer.api.dismiss('escape', event);
        return true;
      },
    };
    let registration: {
      readonly parent: MenuLinkApi;
      readonly key: string;
      readonly unregister: () => void;
    } | null = null;
    const register = () => {
      const at = submenuAt();
      if (
        registration?.parent === at?.parent &&
        registration?.key === at?.key
      ) {
        return;
      }
      registration?.unregister();
      registration = at
        ? { ...at, unregister: at.parent.registerSubmenu(at.key, asSubmenu) }
        : null;
    };
    ctx.effect(() => {
      register();
      return () => {
        registration?.unregister();
        registration = null;
      };
    });
    ctx.watch(() => submenuAt()?.parent, register);
    ctx.watch(() => submenuAt()?.key, register);
    partEffect(ctx, 'root', () => register());
    // Hover in it takes focus while its parent has focus (Focus).
    list.api.setHoverFocus(() => {
      const parent = registration?.parent;
      return (
        !!parent &&
        isOpen.get() &&
        parent.hasFocus() &&
        !parent.isFocusVisible()
      );
    });

    /** Closes this menu and every menu it opened from. */
    const closeTree = (change?: ChangeOptions) => {
      submenuAt()?.parent.closeTree(change);
      close(change);
    };

    /**
     * Tab closes the menu and moves on, past the popup, from the trigger or
     * where a context menu found focus (Keyboard; Select's Resolved
     * questions 5).
     */
    const onPopupKeyDown = (keyEvent: KeyboardEvent): void => {
      // From a submenu, from the root of the tree (Keyboard).
      const nested = submenuAt();
      if (nested) {
        nested.parent.onPopupKeyDown(keyEvent);
        return;
      }
      if (keyEvent.key !== 'Tab' || keyEvent.defaultPrevented) return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const popup = popupElement();
      if (!(returnElement() ?? targetElement()) || !popup || !isOpen.get()) {
        return;
      }
      keyEvent.preventDefault();
      tabAway.leave(keyEvent, popup, () => close(changeOf('blur', keyEvent)));
    };

    return {
      list,
      layer,
      trigger,
      contextMenu,
      hasPopup,
      onTriggerKeyDown,
      onTriggerPointerDown,
      onItemPointerUp,
      onPopupKeyDown,
      onItemSubmenuKey,
      onItemPointer,
      submenuOf,
      isSubmenuEnabled: hasSubmenu,
      openSubmenuKey: () => openSubmenuKey.get(),
      // As Enter on the trigger opens it (spec, Actions).
      open: () => open('first'),
      close: () => close(),
      // The `menu` link (`MenuLinkApi`), for its submenus.
      isOpen: () => isOpen.get(),
      letFocusLeave,
      itemIdOf: (key: string) => list.api.itemId(key),
      itemElementOf,
      itemKeyAround(node: Node | null): string | null {
        if (!node) return null;
        for (const key of collection().keys) {
          if (itemElementOf(key)?.contains(node)) return key;
        }
        return null;
      },
      registerSubmenu(key: string, submenu: MenuSubmenu) {
        ctx.batch(() => {
          submenus.set(new Map(submenus.get()).set(key, submenu));
          if (submenu.isOpen()) openSubmenuKey.set(key);
          ctx.invalidateItems([key]);
        });
        return () => {
          if (submenus.get().get(key) !== submenu) return;
          ctx.batch(() => {
            const next = new Map(submenus.get());
            next.delete(key);
            submenus.set(next);
            if (openSubmenuKey.get() === key) openSubmenuKey.set(null);
            ctx.invalidateItems([key]);
          });
        };
      },
      submenuOpenChange(key: string, isNowOpen: boolean) {
        ctx.batch(() => {
          if (isNowOpen) {
            cancelHoverOpen();
            // One per level (Submenus).
            for (const [other, submenu] of submenus.get()) {
              if (other !== key && submenu.isOpen()) {
                submenu.close(
                  changeOf('trigger', undefined, itemElementOf(other)),
                );
              }
            }
            openSubmenuKey.set(key);
          } else if (openSubmenuKey.get() === key) {
            openSubmenuKey.set(null);
            safeArea.stop();
          }
          ctx.invalidateItems([key]);
        });
      },
      closeTree,
      releaseDrag,
      isDisabled,
      hasFocus: () => list.api.isFocusWithin(),
      isFocusVisible: () => list.api.isFocusVisible(),
    };
  },
  expose({ props, api }) {
    const list = api.list.state();
    return {
      value: keysOf(props.value.get()),
      focusedKey: list.focusedKey,
      isDisabled: api.isDisabled(),
      pendingKeys: list.pendingKeys,
      isOpen: props.isOpen.get(),
      isExiting: api.layer.api.isExiting(),
      placement: api.layer.api.placement(),
    };
  },
  connect({ props, ids, api }) {
    const listParts = api.list.connect();
    const layerParts = api.layer.connect();
    const buttonParts = api.trigger.connect();
    const buttonRoot = buttonParts.root as DomPartProps;
    const isOpen = props.isOpen.get();
    const isDisabled = api.isDisabled();
    const isLongPress = props.triggerMode() === 'longPress';
    const state = {
      'data-open': flag(isOpen),
      'data-entering': flag(api.layer.api.isEntering()),
      'data-exiting': flag(api.layer.api.isExiting()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const listRoot = listParts.root as DomPartProps;
    // Button's pointer, hover and focus handling. Its keys press it only in
    // long press mode: otherwise the trigger opens on keydown.
    const {
      keydown: _keydown,
      keyup: _keyup,
      ...pointerHandlers
    } = buttonRoot.on ?? ({} as DomHandlers);
    const trigger: DomPartProps = {
      attrs: {
        ...buttonRoot.attrs,
        id: ids.trigger,
        'aria-haspopup': api.hasPopup(),
        'aria-expanded': String(isOpen),
        'aria-controls': isOpen ? listRoot.attrs.id : undefined,
        ...state,
      },
      on: mergeHandlers(
        isLongPress ? (buttonRoot.on ?? {}) : pointerHandlers,
        {
          pointerdown: api.onTriggerPointerDown,
          keydown: api.onTriggerKeyDown,
        },
        // Escape on the trigger while the menu is open, as Popover's.
        { keydown: api.layer.api.onTriggerKeyDown },
      ),
    };
    const popupRoot = layerParts.root as DomPartProps;
    const box = {
      attrs: { ...state, 'data-disabled': flag(isDisabled) },
    };
    return {
      trigger,
      triggerLabel: buttonParts.label,
      triggerDescription: buttonParts.description,
      triggerFrame: withState(buttonParts.frame),
      triggerExtras: withState(buttonParts.extras),
      // No attributes, ARIA or state (Anatomy; w3c/aria#1971).
      target: { attrs: {}, on: api.contextMenu.handlers },
      anchor: withState(layerParts.anchor),
      root: {
        ...popupRoot,
        attrs: {
          ...popupRoot.attrs,
          // The list inside is the menu; without a role, Chromium makes the
          // box an unnamed group (Resolved questions 13).
          role: 'presentation',
          tabindex: undefined,
          'aria-labelledby': undefined,
          'aria-describedby': undefined,
          ...box.attrs,
        },
        on: { keydown: api.onPopupKeyDown },
      } as PartProps,
      header: box,
      list: {
        ...listRoot,
        attrs: {
          ...listRoot.attrs,
          // Popover focuses it on open, and MenuList hands focus on to the
          // item Menu made its tab stop (Focus).
          'data-autofocus': '',
          ...state,
        },
      } as PartProps,
      empty: withState(listParts.empty),
      footer: box,
      arrow: withState(layerParts.arrow),
    };
  },
  connectItem({ api }, part, key) {
    const item = api.list.connectItem(part, key) as DomItemPartProps;
    if (part !== 'item') return item as ItemPartProps;
    const on = mergeHandlers(
      // Before MenuList's, which would take the keys.
      { keydown: (keyEvent) => api.onItemSubmenuKey(key, keyEvent) },
      item.on ?? {},
      {
        pointerup(pointerEvent) {
          if (api.list.api.isFromNested(key, pointerEvent)) return;
          api.onItemPointerUp(key, pointerEvent);
        },
        pointermove: (pointerEvent) => api.onItemPointer(key, pointerEvent),
        pointerleave: (pointerEvent) => api.onItemPointer(key, pointerEvent),
      },
    );
    if (!api.submenuOf(key)) return { ...item, on } as ItemPartProps;
    // An item that opens a submenu (ARIA): a plain menuitem, which says so
    // unless disabled, and leaves the Tab order while it is open. It is
    // named by its text value too: the open submenu sits inside it, so
    // its content would join its name, and the submenu's, which browsers
    // take from the item's content while following `aria-labelledby`.
    const isEnabled = api.isSubmenuEnabled(key);
    const isOpen = api.openSubmenuKey() === key;
    const result: DomItemPartProps = {
      ...item,
      attrs: {
        ...item.attrs,
        role: 'menuitem',
        'aria-label':
          api.list.api.collection().get(key)?.textValue || undefined,
        'aria-checked': undefined,
        'aria-haspopup': isEnabled ? 'menu' : undefined,
        'aria-expanded': isEnabled ? String(isOpen) : undefined,
        'aria-controls': isOpen ? api.submenuOf(key)?.listId() : undefined,
        'data-open': flag(isOpen),
        'data-selected': undefined,
        'data-checkable': undefined,
        ...(isOpen ? { tabindex: '-1' } : {}),
      },
      on,
    };
    return result as ItemPartProps;
  },
  // The agent bridge's menu (Agent bridge): its items from its data, its
  // value only while an item can be checked, and `activate` without opening
  // it.
  agent: {
    kind: 'menu',
    state: {
      open: (state) => state.isOpen,
      value: (state, api) =>
        api.list.api.isSelectable() ? state.value : undefined,
    },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
      activate: {
        args: ['item'],
        run: (api, [keys]) => api.list.api.activate(toKeys(keys)[0] ?? ''),
      },
    },
    items: (api) => collectionItems(api.list.api.collection()),
    isClosed: true,
  },
});
