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
 *   what holds both, so a link opens through its own click (#321).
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
 * Submenus are step 3 of the spec's Phases.
 */

import {
  changeOf,
  createContextMenu,
  firstFocusable,
  focusableWalker,
  getSettings,
  isComposing,
  lastFocusable,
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
  DomPartProps,
  PositionArea,
  PressEvent,
} from '../../dom';
import { containingScopeOf } from '../../dom/focus-scope';
import { pinToPoint } from '../../dom/position';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { collectionItems, toKeys } from '../agent';
import { TRIGGER_PARTS, button } from '../button/button';
import { keyList, keysOf } from '../listbox/keys';
import { menuList } from '../menu-list/menu-list';
import type { MenuRun, MenuSelectionMode } from '../menu-list/menu-list';
import { popover } from '../popover/popover';
import type { PopoverDismissEvent } from '../popover/popover';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/**
 * How far a press that opened the menu must move before its release runs
 * an item (Pointer and touch, as Select's Resolved questions 6).
 */
const DRAG_DISTANCE = 10;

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
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    // Menu's own.
    triggerMode: prop<MenuTriggerMode>('press'),
    shouldCloseOnSelect: prop<boolean | undefined>(undefined, {
      type: 'boolean',
    }),
  },
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['open', 'close'],
  events: {
    action: event<string>(),
    dismiss: event<PopoverDismissEvent>(),
    // The trigger's own press, in long press mode.
    press: event<PressEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const value = keyList(props.value);
    const isOpen = props.isOpen;
    const isDisabled = props.isDisabled;
    const isLongPress = () => props.triggerMode() === 'longPress';
    const triggerElement = () => partElement(ctx, 'trigger');
    const popupElement = () => partElement(ctx, 'root');
    const targetElement = () => partElement(ctx, 'target');

    // The list, named by the trigger (ARIA).
    const list = ctx.use(
      menuList,
      () => ({
        items: props.items(),
        getKey: props.getKey(),
        getTextValue: props.getTextValue(),
        isItemDisabled: props.isItemDisabled(),
        getChildren: props.getChildren(),
        getHref: props.getHref(),
        getShortcut: props.getShortcut(),
        getSelectionMode: props.getSelectionMode(),
        disabledKeys: props.disabledKeys(),
        selectionMode: props.selectionMode(),
        value: value.get(),
        onValueChange: (next: readonly string[], details: ChangeDetails) =>
          value.set(next, details),
        shouldFocusWrap: props.shouldFocusWrap(),
        isDisabled: isDisabled(),
        labelledBy:
          props.labelledBy() ??
          (ctx.element('trigger') ? ctx.ids.trigger : undefined),
        onAction: (key: string) => ctx.emit('action', key),
      }),
      { parts: { root: 'list' } },
    );
    const collection = () => list.api.collection();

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

    /** What has focus, unless that is nothing or inside the popup. */
    const focusedOutside = (): HTMLElement | null => {
      const doc = (targetElement() ?? popupElement())?.ownerDocument;
      const active = doc?.activeElement as HTMLElement | null | undefined;
      if (!doc || !active || active === doc.body) return null;
      return popupElement()?.contains(active) ? null : active;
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

    const open = (
      edge: 'first' | 'last',
      change?: ChangeOptions,
      at: ContextOpening | null = defaultOpening(),
    ) => {
      if (isDisabled()) return;
      openEdge = edge;
      closeReason = null;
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
      const at = contextOpening.get();
      return at ? at.returnTo : triggerElement();
    };

    /**
     * Focus goes back a task later, unless something else took it by then:
     * an action that focused a field, a press outside that the menu let
     * through, Tab (Focus).
     */
    const restoreLater = () => {
      const returnTo = returnElement();
      const popup = popupElement();
      if (!returnTo || !popup) return;
      if (!props.shouldRestoreFocus() || closeReason === 'scroll') return;
      const doc = returnTo.ownerDocument;
      const isLost = () => {
        const active = doc.activeElement;
        return active === null || active === doc.body || popup.contains(active);
      };
      if (!isLost()) return;
      doc.defaultView?.setTimeout(() => {
        if (isOpen.get() || !returnTo.isConnected || !isLost()) return;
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
          return;
        }
        isPlaced = false;
        restoreLater();
      },
    );

    // An item that ran closes the menu by the rules (Pointer and touch,
    // Closing), before its `action`, so an action that moves focus wins.
    list.api.onRun((ran) => {
      if (!isOpen.get()) return;
      const shouldClose = props.shouldCloseOnSelect() ?? closesAfter(ran);
      if (!shouldClose) return;
      close(
        changeOf(
          'option',
          ran.event,
          ctx.itemElement('item', ran.key) ?? partElement(ctx, 'list'),
        ),
      );
    });

    const layer = ctx.use(
      popover,
      () => ({
        // The list names what the popup holds; the popup itself is a box
        // with no name (connect() drops it), so Popover doesn't warn that a
        // context menu, which has no trigger, has none.
        labelledBy: ctx.ids.list,
        isOpen: isOpen.get(),
        onOpenChange: (next: boolean, details: ChangeDetails) => {
          closeReason = next ? null : details.reason;
          return isOpen.set(next, details);
        },
        onDismiss: (detail: PopoverDismissEvent) => ctx.emit('dismiss', detail),
        isDisabled: isDisabled(),
        isDismissable: props.isDismissable(),
        isKeyboardDismissDisabled: props.isKeyboardDismissDisabled(),
        shouldCloseOnInteractOutside: props.shouldCloseOnInteractOutside(),
        shouldBlockOutsidePress: props.shouldBlockOutsidePress(),
        // Menu restores focus itself, a task later (Focus).
        shouldRestoreFocus: false,
        positionArea: props.positionArea(),
        positionTryFallbacks: props.positionTryFallbacks(),
      }),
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
          const shouldBlock = props.shouldBlockOutsidePress();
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
      () => isOpen.get(),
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
      if (trigger && trigger.ownerDocument.activeElement !== trigger) {
        trigger.focus({ preventScroll: true });
      }
    };

    // Touch and screen readers open on release, on the click (Pointer and
    // touch); a mouse or pen opens on press start, below. In long press
    // mode, a press is the trigger's own.
    const trigger = ctx.use(
      button,
      () => ({
        isDisabled: isDisabled(),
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
    trigger.api.setLongPress({
      isEnabled: isLongPress,
      onLongPress: (pressEvent) => {
        focusTrigger();
        open('first', changeOf('trigger', pressEvent));
      },
      description: () => LONG_PRESS_DESCRIPTION,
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

    const onItemPointerUp = (key: string, pointerEvent: PointerEvent) => {
      const from = drag;
      if (!from || pointerEvent.pointerId !== from.pointerId) return;
      endDrag?.();
      const distance = Math.hypot(
        pointerEvent.clientX - from.x,
        pointerEvent.clientY - from.y,
      );
      if (distance >= DRAG_DISTANCE) list.api.run(key, pointerEvent);
    };

    /**
     * Tab closes the menu and moves on, past the popup, from the trigger or
     * where a context menu found focus (Keyboard; Select's Resolved
     * questions 5).
     */
    const onPopupKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Tab' || keyEvent.defaultPrevented) return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      // From where focus goes back to (Focus), else the target.
      const element = returnElement() ?? targetElement();
      const popup = popupElement();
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
      // As Enter on the trigger opens it (spec, Actions).
      open: () => open('first'),
      close: () => close(),
    };
  },
  expose({ props, api }) {
    const list = api.list.state();
    return {
      value: keysOf(props.value.get()),
      focusedKey: list.focusedKey,
      isDisabled: props.isDisabled(),
      isOpen: props.isOpen.get(),
      placement: api.layer.api.placement(),
    };
  },
  connect({ props, ids, api }) {
    const listParts = api.list.connect();
    const layerParts = api.layer.connect();
    const buttonParts = api.trigger.connect();
    const buttonRoot = buttonParts.root as DomPartProps;
    const isOpen = props.isOpen.get();
    const isDisabled = props.isDisabled();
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
    const item = api.list.connectItem(part, key) as DomPartProps;
    if (part !== 'item') return item as PartProps;
    const result: DomPartProps = {
      ...item,
      on: mergeHandlers(item.on ?? {}, {
        pointerup: (pointerEvent) =>
          api.onItemPointerUp(key, pointerEvent as PointerEvent),
      }),
    };
    return result as PartProps;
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
