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
 *
 * Context menus (the `target` part) and submenus are later steps of the
 * spec's Phases.
 */

import {
  changeOf,
  firstFocusable,
  focusableWalker,
  isComposing,
  lastFocusable,
  mergeHandlers,
  partElement,
  restoreFocus,
} from '../../dom';
import type {
  DomHandlers,
  DomPartProps,
  PositionArea,
  PressEvent,
} from '../../dom';
import { containingScopeOf } from '../../dom/focus-scope';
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

    const open = (edge: 'first' | 'last', change?: ChangeOptions) => {
      if (isDisabled()) return;
      openEdge = edge;
      closeReason = null;
      isOpen.set(true, change);
      // A consumer that keeps it closed leaves nothing for a later open.
      if (!isOpen.get()) openEdge = 'first';
    };
    const close = (change?: ChangeOptions) => {
      closeReason = change?.reason ?? null;
      isOpen.set(false, change);
    };

    /**
     * Focus goes back to the trigger a task later, unless something else
     * took it by then: an action that focused a field, a press outside
     * that the menu let through, Tab (Focus).
     */
    const restoreLater = () => {
      const trigger = triggerElement();
      const popup = popupElement();
      if (!trigger || !popup) return;
      if (!props.shouldRestoreFocus() || closeReason === 'scroll') return;
      const doc = trigger.ownerDocument;
      const isLost = () => {
        const active = doc.activeElement;
        return active === null || active === doc.body || popup.contains(active);
      };
      if (!isLost()) return;
      doc.defaultView?.setTimeout(() => {
        if (isOpen.get() || !trigger.isConnected || !isLost()) return;
        restoreFocus(trigger);
      });
    };

    // Before Popover's, so they run first in a flush: the list's tab stop is
    // set before Popover focuses the list on open.
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (isNowOpen) {
          list.api.setTabStop(edgeKey(openEdge));
          openEdge = 'first';
          return;
        }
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
     * Tab closes the menu and moves on from the trigger, past the popup
     * (Keyboard; Select's Resolved questions 5).
     */
    const onPopupKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Tab' || keyEvent.defaultPrevented) return;
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      const element = triggerElement();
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
