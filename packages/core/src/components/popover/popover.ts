/**
 * Popover, from the approved spec (`./spec.md`): a dialog anchored to its
 * trigger, over the page but not blocking it. The root is a manual popover
 * (`popover="manual"`, Resolved questions 1) that UniAria shows in the top layer
 * with `showPopover({ source })`, so every close runs through the state, the
 * layer stack and the closing phase; without the Popover API it opens in
 * place (Resolved questions 2). `dom/`'s positioning wrapper places it
 * against the anchor part, else the trigger (Resolved questions 3).
 *
 * Modal by default: Tab wraps, the page is hidden with `aria-hidden`
 * (Resolved questions 4), and a press outside closes it and reaches nothing
 * else, from any button (`shouldBlockOutsidePress`, Resolved questions 13).
 * The page stays hoverable and scrollable, and is never inert.
 * `isNonModal` keeps the page exposed, lets Tab continue past it, closes it
 * when focus leaves, and lets a press outside act as it closes it.
 * A composer that opens it from inside another popup (Menu's submenu, from
 * its item) places it with `isNested`: non-modal, restoring no focus, and
 * focus going back to that item or a press on it closes nothing.
 *
 * The inline state (`./inline.md`, `isInline`) makes the root plain
 * content: none of the overlay's attributes, nothing opening it.
 *
 * Native popover markup (`./native.md`): the root's `popover` is UniAria's
 * while it runs, and the markup's again when it stops. A button whose
 * `popovertarget` names the root acts through the state: its click's
 * default is prevented, which cancels the browser's toggle, and its
 * `popovertargetaction` runs here; it stands in for the trigger while the
 * popover it opened is open. A show UniAria didn't make (`showPopover()`
 * from a script, or the browser's, before UniAria started) is asked of the
 * state, and a hide it didn't make is followed with reason `'browser'`.
 *
 * The trigger and the close button are Button, composed twice. The trigger
 * takes a tooltip through the popover's `tooltip` link (Tooltip spec,
 * Resolved questions 2), and Button's label, description, frame and extras
 * as `triggerLabel`, `triggerDescription`, `triggerFrame` and
 * `triggerExtras` (items spec). Without an anchor part, the frame is the
 * anchor.
 */

import {
  changeOf,
  createFocusScope,
  createLayer,
  createPosition,
  createPresence,
  hideOutside,
  isComposing,
  isDevelopmentMode,
  isFocusable,
  mergeHandlers,
  partEffect,
  partElement,
  restoreFocus,
  supportsPopover,
  warn,
  watchLeavingView,
} from '../../dom';
import type {
  AnchorPoint,
  DomPartProps,
  PositionArea,
  PressEvent,
} from '../../dom';
import { focusedElementIn, holdsFocus } from '../../dom/focusable';
import { exposeOver } from '../../dom/hide-outside';
import { focusInitial } from '../../dom/initial-focus';
import { createArrival } from '../../dom/arrival';
import { keepShown, showWaiting } from '../../dom/moved';
import {
  focusOrigin,
  forgetReturn,
  noteReturn,
  returnFocus,
} from '../../dom/return-focus';
import {
  containsDeep,
  deepActiveElement,
  hiddenRootOf,
} from '../../dom/shadow';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { NO_ITEM_PARTS, TRIGGER_PARTS, button } from '../button/button';
import { linkTooltip, relationAttributes, tooltipLink } from '../tooltip/link';

/**
 * What a composing definition places the popover against instead of its
 * anchor part or trigger: a context menu's point (Menu spec, Context menus).
 */
export interface PopoverPlace {
  /**
   * What opened it, such as a context menu's target: the layer's source,
   * and what closes it once scrolled out of view.
   */
  readonly source: HTMLElement;
  /** What it is placed against: an element, or a point in the viewport. */
  readonly anchor: HTMLElement | AnchorPoint;
  /**
   * It opened from inside another popup, as a submenu from its item (Menu
   * spec, Submenus): non-modal, and focus going back to the source or a
   * press on it closes nothing; Tab is the composer's.
   */
  readonly isNested?: boolean;
}

/** Why the user closed the popover (spec, Events). */
export type PopoverDismissReason =
  | 'escape'
  | 'outside'
  | 'trigger'
  | 'close'
  | 'blur'
  | 'scroll'
  | 'parent'
  | 'browser';

export interface PopoverDismissEvent {
  readonly reason: PopoverDismissReason;
}

type PopoverPart =
  | 'trigger'
  | 'triggerLabel'
  | 'anchor'
  | 'root'
  | 'arrow'
  | 'title'
  | 'description'
  | 'close';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

function isEscape(event: KeyboardEvent): boolean {
  return (
    event.key === 'Escape' &&
    !event.repeat &&
    !isComposing(event) &&
    !event.shiftKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey
  );
}

/** An `<input>` type that is a button, and can invoke a popover. */
const INPUT_BUTTONS = new Set(['button', 'reset', 'submit', 'image']);

/**
 * The popover a button invokes: its `popoverTargetElement`, or, without the
 * Popover API, the element its `popovertarget` names in its own tree.
 */
function invokedBy(button: HTMLElement): Element | null {
  if ('popoverTargetElement' in button) {
    return (button as HTMLButtonElement).popoverTargetElement;
  }
  const id = button.getAttribute('popovertarget');
  const scope = button.getRootNode() as Document | ShadowRoot;
  return id && 'getElementById' in scope ? scope.getElementById(id) : null;
}

/**
 * Whether `element` is a button that invokes `root` and the browser would
 * act on (native markup spec, Native invokers): not disabled, and not a
 * submit button with a form, which submits instead.
 */
function isInvokerOf(element: Element, root: HTMLElement): boolean {
  const { localName } = element;
  if (localName !== 'button' && localName !== 'input') return false;
  const button = element as HTMLButtonElement | HTMLInputElement;
  if (localName === 'input' && !INPUT_BUTTONS.has(button.type)) return false;
  if (button.disabled) return false;
  if ((button.type === 'submit' || button.type === 'image') && button.form) {
    return false;
  }
  return invokedBy(button) === root;
}

/** The invoker of `root` a click activates, if any. */
function invokerOf(event: Event, root: HTMLElement): HTMLElement | null {
  for (const node of event.composedPath()) {
    if ((node as Node).nodeType !== 1) continue;
    const element = node as HTMLElement;
    if (element.localName === 'button' || element.localName === 'input') {
      return isInvokerOf(element, root) ? element : null;
    }
  }
  return null;
}

type InvokerAction = 'toggle' | 'show' | 'hide';

/** An invoker's `popovertargetaction`, `toggle` unless it is a known one. */
function actionOf(invoker: HTMLElement): InvokerAction {
  const action = invoker.getAttribute('popovertargetaction')?.toLowerCase();
  return action === 'show' || action === 'hide' ? action : 'toggle';
}

export const popover = defineBehavior({
  name: 'popover',
  parts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'anchor',
    'root',
    'arrow',
    'title',
    'description',
    'close',
  ],
  // They sit outside the popover (root AGENTS.md → Part markers).
  outsideParts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'anchor',
  ],
  links: [tooltipLink],
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['open', 'close'],
  props: {
    isOpen: bindable(false),
    isNonModal: prop(false),
    isDismissable: prop(true),
    isKeyboardDismissDisabled: prop(false),
    shouldCloseOnInteractOutside: prop<
      ((target: Element) => boolean) | undefined
    >(undefined, { attribute: false }),
    // `block-outside-press="false"` on the element; a function as a
    // property only.
    shouldBlockOutsidePress: prop<boolean | ((target: Element) => boolean)>(
      true,
    ),
    isDisabled: prop(false),
    shouldRestoreFocus: prop(true),
    // Combobox's popup leaves focus in its input.
    shouldFocusOnOpen: prop(true),
    positionArea: prop<PositionArea>('bottom'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
    // Plain content, not an overlay (`./inline.md`). Attribute `inline`.
    isInline: prop(false),
  },
  events: {
    dismiss: event<PopoverDismissEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const isOpen = props.isOpen;
    // The server HTML assumes the Popover API; the browser says otherwise.
    const hasPopoverApi = ctx.state(true);
    // A close for scrolling doesn't restore focus, which would scroll back.
    let isClosedByScroll = false;
    // The native invoker that opened it, which stands in for the trigger
    // while it is open (native markup spec, Native invokers).
    let openedBy: HTMLElement | null = null;
    // Open as the overlay: open, and not inline (`./inline.md`).
    const isOpenNow = () => isOpen.get() && !props.isInline();

    const open = (
      change?: ChangeOptions,
      invoker: HTMLElement | null = null,
    ) => {
      if (props.isInline()) return;
      isClosedByScroll = false;
      forgetClosed();
      openedBy = invoker;
      isOpen.set(true, change);
    };
    /**
     * A close the user asked for: reported, then requested, with the same
     * reason (change details spec).
     */
    const requestClose = (reason: PopoverDismissReason, event?: unknown) => {
      if (!isOpenNow()) return;
      // Gone with the overlay around it, nothing was scrolled.
      isClosedByScroll =
        reason === 'scroll' && sourceElement()?.checkVisibility() === true;
      ctx.batch(() => {
        ctx.emit('dismiss', { reason });
        isOpen.set(false, changeOf(reason, event, partElement(ctx, 'root')));
      });
    };
    const canEscape = () =>
      props.isDismissable() && !props.isKeyboardDismissDisabled();
    const triggerElement = () => partElement(ctx, 'trigger');
    const anchorElement = () =>
      partElement(ctx, 'anchor') ??
      partElement(ctx, 'triggerFrame') ??
      partElement(ctx, 'trigger');
    // A composer's place, which goes before the parts (`placeAt()`).
    const place = ctx.state<PopoverPlace | null>(null);
    const sourceElement = () => place.get()?.source ?? anchorElement();
    const isNested = () => place.get()?.isNested === true;
    // Where Tab out of a non-modal one goes on from, when a composer opens
    // it with focus elsewhere than on its trigger (`tabOutFrom()`).
    let tabOrigin: (() => HTMLElement | null) | undefined;
    // Where focus was as it opened, or as it opened again while it closed: a
    // popover several buttons share goes back to the one that opened it.
    let cameFrom: HTMLElement | null = null;
    let isReopened = false;
    /** Shows the root unless it is shown, while it is open or exiting. */
    let show: (() => void) | null = null;
    /** Until the end of the task in which focus moved in. */
    let isArriving = false;
    let stopFocus: (() => void) | undefined;
    const takeFocus = (root: HTMLElement) => {
      stopFocus?.();
      stopFocus = focusInitial(root);
    };
    /** As it opens, or opens again: `isTakenBack()` may have to repeat it. */
    const arrive = (root: HTMLElement) => {
      isArriving = true;
      queueMicrotask(() => {
        isArriving = false;
      });
      takeFocus(root);
    };
    /**
     * What had focus inside as it stopped while open, as a custom element does
     * when its host is moved, and starts again; `null` when nothing had.
     */
    let focusedAtStop: HTMLElement | null | undefined;
    /** Hides the page around it anew, from the place it has now. */
    let hideAgain: (() => void) | undefined;
    const isModal = () => !props.isNonModal() && !isNested();

    const trigger = ctx.use(
      button,
      () => ({
        // Whatever the trigger is (Combobox's is its input), so Button
        // gives it the right role and keys.
        elementType: triggerElement()?.localName ?? 'button',
        isDisabled: props.isDisabled(),
        onPress: (pressEvent: PressEvent) =>
          isOpenNow()
            ? requestClose('trigger', pressEvent)
            : open(changeOf('trigger', pressEvent)),
      }),
      { parts: TRIGGER_PARTS },
    );
    const closeButton = ctx.use(
      button,
      () => ({
        onPress: (pressEvent: PressEvent) => requestClose('close', pressEvent),
      }),
      { parts: { root: 'close', ...NO_ITEM_PARTS } },
    );
    const tooltip = linkTooltip(ctx, {
      hover: 'trigger',
      focus: 'trigger',
      text: ['triggerLabel', 'triggerDescription'],
    });

    // Rendered parts, and a name the consumer put on the root, as in Dialog.
    // React attaches elements before `start()`; the watch follows changes.
    const present = () => {
      const names: string[] = (
        ['trigger', 'triggerLabel', 'title', 'description'] as const
      ).filter((part) => ctx.element(part) !== null);
      if (partElement(ctx, 'root')?.hasAttribute('aria-label')) {
        names.push('label');
      }
      return names.join(' ');
    };
    const rendered = ctx.state('');
    ctx.effect(() => rendered.set(present()));
    ctx.watch(present, (value) => rendered.set(value));
    const isRendered = (name: PopoverPart | 'label') =>
      rendered.get().split(' ').includes(name);

    partEffect(ctx, 'root', (root) => {
      const view = root.ownerDocument.defaultView;
      if (view) hasPopoverApi.set(supportsPopover(view));
    });

    // Set while UniAria shows or hides the root itself, so its `beforetoggle`
    // isn't taken for someone else's.
    let isTogglingItself = false;
    const toggleItself = (run: () => void) => {
      isTogglingItself = true;
      try {
        run();
      } finally {
        isTogglingItself = false;
      }
    };
    // A show without entering frames (a root the browser already showed),
    // and a hide without a closing phase (one the browser already made).
    let isAlreadyShown = false;
    let isAlreadyHidden = false;

    // The markup's `popover` on each root, read before UniAria writes its
    // own, and given back when UniAria stops or the element stops being
    // the root (native markup spec, The root's `popover`).
    const markup = new WeakMap<HTMLElement, string | null>();
    const remember = (root: HTMLElement | null) => {
      if (root && !markup.has(root)) {
        markup.set(root, root.getAttribute('popover'));
      }
    };
    const giveBack = (root: HTMLElement | null) => {
      if (!root || !markup.has(root)) return;
      const value = markup.get(root) ?? null;
      markup.delete(root);
      if (root.getAttribute('popover') === value) return;
      if (value === null) root.removeAttribute('popover');
      else root.setAttribute('popover', value);
    };
    // Shown by the browser when UniAria started on it (an invoker pressed
    // while UniAria loaded), with the element focused inside it then.
    let shownAtStart: {
      readonly root: HTMLElement;
      readonly focused: HTMLElement | null;
    } | null = null;
    // Focus to put back inside a root shown before UniAria started, which
    // the browser moved out as UniAria made it manual.
    let focusAtStart: HTMLElement | null = null;
    // Effects run as UniAria starts, before the binder writes the parts; a
    // watcher sees a root attached later before the binder does.
    ctx.effect(() => {
      const root = partElement(ctx, 'root');
      remember(root);
      const view = root?.ownerDocument.defaultView;
      if (
        root &&
        view &&
        supportsPopover(view) &&
        !isOpenNow() &&
        root.matches(':popover-open')
      ) {
        const active = deepActiveElement(
          root.ownerDocument,
        ) as HTMLElement | null;
        shownAtStart = {
          root,
          focused: containsDeep(root, active) ? active : null,
        };
      }
      return () => {
        shownAtStart = null;
        giveBack(partElement(ctx, 'root'));
      };
    });
    ctx.watch(
      () => partElement(ctx, 'root'),
      (root, previous) => {
        giveBack(previous);
        remember(root);
      },
    );
    // Once the binder has made it manual, which hides it, it opens through
    // the state like any show UniAria didn't make, without entering again.
    partEffect(ctx, 'root', (root) => {
      const shown = shownAtStart;
      if (shown?.root !== root) return;
      shownAtStart = null;
      if (props.isInline()) {
        // Nothing opens it: the binder removed its `popover`, which hid it
        // and moved focus out, and it shows again as content.
        const { focused } = shown;
        if (focused?.isConnected && containsDeep(root, focused)) {
          focused.focus({ preventScroll: true });
        }
        return;
      }
      focusAtStart = shown.focused;
      isAlreadyShown = true;
      open(changeOf('browser'));
      isAlreadyShown = false;
      if (!isOpenNow()) focusAtStart = null;
    });

    // Shown: open, or closed and still exiting.
    const presence = createPresence(ctx, {
      part: 'root',
      isOpen: isOpenNow,
      shouldSkipEnter: () => isAlreadyShown,
      shouldSkipExit: () => isAlreadyHidden || props.isInline(),
    });
    const isShown = presence.isShown;
    // Before all that needs the page (#701).
    const { isHere, isLate, hasGoneOn } = createArrival(ctx, {
      part: 'root',
      isOpen: isOpenNow,
      isShown,
    });
    /**
     * Open, and not shown while another overlay is over it, since it was moved
     * (#622). It leaves the page usable meanwhile.
     */
    const isWaiting = ctx.state(false);
    const isBlocking = () => isModal() && !isWaiting.get();

    // Before the popover takes focus, so the scope is active when it does.
    // A modal popover wraps Tab while open, except for focus a press
    // outside that closes it moves, which only one that lets the press
    // through does (Resolved questions 5 and 13). A non-modal one
    // restores while open only for its Tab-out rule: UniAria restores focus
    // itself, after the closing phase.
    let mayFocusLeave = false;
    createFocusScope(ctx, {
      part: 'root',
      isActive: isHere,
      shouldContain: () =>
        isBlocking() &&
        isOpenNow() &&
        !mayFocusLeave &&
        !layer.isClosingPress(),
      shouldRestoreFocus: () => !isModal() && !isNested() && isOpenNow(),
      isClosing: () => !isOpenNow(),
      tabOrigin: () => tabOrigin?.() ?? (isReopened ? cameFrom : null),
    });
    // Off the stack while exiting: Escape and presses go to what's below.
    const layer = createLayer(ctx, {
      part: 'root',
      isOpen: () => isOpenNow() && isHere(),
      isDismissable: () => props.isDismissable() && !isWaiting.get(),
      // Nor does Escape go to one that arrived and left focus elsewhere.
      isWaiting: () =>
        isWaiting.get() ||
        (isLate() && !isModal() && !holdsFocus(partElement(ctx, 'root'))),
      isKeyboardDismissDisabled: () => !canEscape(),
      // Focus may go back to the trigger of a non-modal popover, or to the
      // item a nested one opened from.
      shouldCloseOnBlur: (next) =>
        !isTakenBack(next) &&
        !isModal() &&
        !mayFocusLeave &&
        props.isDismissable() &&
        !isOpener(next),
      // A press on the trigger, or on a native invoker, toggles it through
      // them instead, and one on a nested popover's item is the composer's.
      shouldCloseOnInteractOutside: (target) =>
        !triggerElement()?.contains(target) &&
        !isOnInvoker(target) &&
        !(isNested() && place.get()?.source.contains(target)) &&
        props.shouldCloseOnInteractOutside()?.(target) !== false,
      // A non-modal popover lets the page act (Resolved questions 13).
      shouldBlockOutsidePress: (target) => {
        if (!isModal()) return false;
        const shouldBlock = props.shouldBlockOutsidePress();
        return typeof shouldBlock === 'function'
          ? shouldBlock(target)
          : shouldBlock;
      },
      source: sourceElement,
      onDismiss: (reason) => requestClose(reason),
    });

    // Set by the last cleanup on `stop()`, which runs before the others.
    let isStopping = false;
    /**
     * Closed while it is out of the page, it opens anew later, and isn't the
     * one that stopped any more. No watcher runs then, so opening it and each
     * render ask.
     */
    const forgetClosed = () => {
      if (isStopping && !isOpenNow()) forgetStop();
    };
    const forgetStop = () => {
      focusedAtStop = undefined;
      layer.forgetOrder();
    };

    /** Whether `element` is in what it was opened from. */
    function isOpener(element: Element): boolean {
      return (
        triggerElement()?.contains(element) === true ||
        openedBy?.contains(element) === true ||
        (isNested() && place.get()?.source.contains(element) === true)
      );
    }

    /** Whether `target` is in a native invoker of the root. */
    function isOnInvoker(target: Element): boolean {
      const root = partElement(ctx, 'root');
      const button = target.closest('button, input');
      return root !== null && button !== null && isInvokerOf(button, root);
    }

    /**
     * Focus went straight back to where it was as this opened. React does it
     * at the end of a commit, when its refs opened the popover in the middle
     * of one (#621): focus moves in again.
     */
    function isTakenBack(next: Element): boolean {
      if (!isArriving || next !== cameFrom) return false;
      queueMicrotask(() => {
        const root = partElement(ctx, 'root');
        if (!root || !isOpenNow()) return;
        // Not what the page focused in the same commit.
        const active = deepActiveElement(root.ownerDocument);
        if (!active || active === next || active === root.ownerDocument.body) {
          takeFocus(root);
        }
      });
      return true;
    }

    /**
     * Runs a native invoker's action through the state (native markup
     * spec, Native invokers).
     */
    function invoke(invoker: HTMLElement, event: Event): void {
      const action = actionOf(invoker);
      if (isOpenNow()) {
        if (action === 'toggle') requestClose('trigger', event);
        else if (action === 'hide') requestClose('close', event);
      } else if (action !== 'hide' && !props.isDisabled()) {
        open(changeOf('trigger', event), invoker);
      }
    }

    // Native invokers act through the state: the browser checks a click's
    // default before it toggles the popover, so preventing it cancels the
    // toggle (probed with the pointer, Enter and Space). The trigger and the
    // close part act through Button's press. Delegated from the root node,
    // in the bubble phase, so a click the consumer prevented does nothing.
    partEffect(
      ctx,
      'root',
      (root) => {
        const node = root.getRootNode();
        const onClick = (event: Event) => {
          if (event.defaultPrevented) return;
          const invoker = invokerOf(event, root);
          if (!invoker) return;
          event.preventDefault();
          if (
            triggerElement()?.contains(invoker) ||
            partElement(ctx, 'close')?.contains(invoker)
          ) {
            return;
          }
          ctx.batch(() => invoke(invoker, event));
        };
        node.addEventListener('click', onClick);
        return () => node.removeEventListener('click', onClick);
      },
      () => !props.isInline(),
    );

    // A show or a hide UniAria didn't make (native markup spec): a show is
    // cancelled and asked of the state, a hide followed. Both are handled
    // after the event, since the browser is still toggling the popover.
    partEffect(ctx, 'root', (root) => {
      const view = root.ownerDocument.defaultView;
      if (!view || !supportsPopover(view)) return;
      let isLive = true;
      const later = (run: () => void) =>
        queueMicrotask(() => {
          if (isLive) ctx.batch(run);
        });
      const onBeforeToggle = (event: Event) => {
        if (isTogglingItself) return;
        const toggle = event as ToggleEvent & { readonly source?: unknown };
        if (toggle.newState === 'open') {
          event.preventDefault();
          const source =
            toggle.source instanceof view.HTMLElement ? toggle.source : null;
          later(() => {
            if (!isOpenNow()) open(changeOf('browser', event), source);
          });
        } else {
          later(() => followHide(root));
        }
      };
      root.addEventListener('beforetoggle', onBeforeToggle);
      return () => {
        isLive = false;
        root.removeEventListener('beforetoggle', onBeforeToggle);
      };
    });

    /**
     * Follows a hide UniAria didn't make: reported with reason `'browser'`;
     * a controlled popover the consumer keeps open is shown again.
     */
    function followHide(root: HTMLElement): void {
      if (partElement(ctx, 'root') !== root || !isOpenNow()) return;
      if (root.matches(':popover-open')) return;
      isAlreadyHidden = true;
      try {
        requestClose('browser');
      } finally {
        isAlreadyHidden = false;
      }
      if (!isOpenNow() || !root.isConnected) return;
      toggleItself(() =>
        root.showPopover({ source: openedBy ?? triggerElement() ?? undefined }),
      );
      if (props.shouldFocusOnOpen()) takeFocus(root);
    }

    // Turning the inline state on while open closes it at once and keeps
    // focus inside, since the root stays; turning it off with focus inside
    // hides the root, so focus goes to the trigger (`./inline.md`).
    ctx.watch(props.isInline, (isInline) => {
      const root = partElement(ctx, 'root');
      const document = root?.ownerDocument;
      const active = document && deepActiveElement(document);
      const focused = containsDeep(root, active)
        ? (active as HTMLElement)
        : null;
      if (isInline && isOpen.get()) isOpen.set(false);
      if (!focused) return;
      ctx.afterFlush(() => {
        if (isInline) {
          if (focused.isConnected && focusedElementIn(focused) !== focused) {
            focused.focus({ preventScroll: true });
          }
          return;
        }
        const trigger = triggerElement();
        if (trigger && isFocusable(trigger)) restoreFocus(trigger);
      });
    });

    partEffect(
      ctx,
      'root',
      (root) => {
        const document = root.ownerDocument;
        const view = document.defaultView;
        if (!view || !root.isConnected) return;
        // One that comes back gives focus to what had it as it opened.
        if (focusedAtStop === undefined) cameFrom = focusOrigin(document);
        forgetReturn(root);
        isReopened = false;
        const isNative = supportsPopover(view);
        const showRoot = () => {
          if (!isNative) {
            root.hidden = false;
            return;
          }
          toggleItself(() => {
            if (root.popover !== 'manual') root.popover = 'manual';
            if (!root.matches(':popover-open')) {
              // The source puts it right after the trigger, or the invoker
              // that opened it, in the Tab order.
              root.showPopover({
                source: openedBy ?? triggerElement() ?? undefined,
              });
            }
          });
        };
        const kept = keepShown(root, {
          isOpen: isOpenNow,
          isOnTop: () => !isNative || root.matches(':popover-open'),
          show() {
            // The browser would focus an `autofocus` element inside, also away
            // from a field the person types in. It passes an inert one by.
            const { inert } = root;
            root.inert = true;
            showRoot();
            root.inert = inert;
          },
          onMoved: () => hideAgain?.(),
          focus: () => {
            if (props.shouldFocusOnOpen()) arrive(root);
          },
          isModal,
          onWaiting: (isNow) => ctx.batch(() => isWaiting.set(isNow)),
        });
        const resumed = focusedAtStop;
        focusedAtStop = undefined;
        // Still exiting as it comes back to the page (#622): it isn't shown
        // again, so nothing plays, and it ends in a frame.
        const isComingIn = isOpenNow();
        const isResuming = isComingIn && resumed !== undefined;
        if (isComingIn && !isResuming) showRoot();
        show = () => {
          kept.endWaiting();
          showRoot();
        };
        // Shown before UniAria started: focus goes back where it was
        // inside. Otherwise the element adapter attaches a part before the
        // binder writes its attributes, and a popover that takes focus
        // itself must be able to now. One that hands it to a marked
        // element, as Select's, needn't.
        const focused = focusAtStart;
        focusAtStart = null;
        if (isResuming) {
          kept.resume(resumed);
        } else if (focused?.isConnected && containsDeep(root, focused)) {
          focused.focus({ preventScroll: true });
        } else if (isComingIn && props.shouldFocusOnOpen()) {
          // The person may have gone on meanwhile. A modal one stops that.
          if (isModal() || !hasGoneOn()) arrive(root);
        }
        // A custom element may get its title after its root: check later.
        const checks = isDevelopmentMode
          ? setTimeout(() => checkOpen(root))
          : undefined;

        return () => {
          const isAway = isStopping && isOpenNow();
          const wasFocused = kept.stop(isAway);
          if (isAway) focusedAtStop = wasFocused;
          stopFocus?.();
          show = null;
          clearTimeout(checks);
          const isRemoved = !root.isConnected && isShown() && !isStopping;
          // Read before hiding, which drops focus inside to the body.
          // A closed root's own: the document tells only its host.
          const active =
            hiddenRootOf(root)?.activeElement ?? deepActiveElement(document);
          const trigger = triggerElement();
          const invoker = openedBy;
          const isHandedOff =
            active !== null &&
            active !== document.body &&
            !containsDeep(root, active) &&
            !containsDeep(trigger, active) &&
            !containsDeep(invoker, active);
          if (isNative && root.matches(':popover-open')) {
            toggleItself(() => root.hidePopover());
          }
          // One it was opened from may have been moved, and takes focus back.
          showWaiting(view);
          // The invoker that opened it, else the trigger, else where focus
          // was (spec, Focus; native markup spec, Focus).
          const targets = [invoker, trigger, cameFrom];
          if (focusedAtStop === undefined) {
            cameFrom = null;
            openedBy = null;
          }
          const shouldRestore = props.shouldRestoreFocus() && !props.isInline();
          // For what an action in it opened (Focus).
          if (shouldRestore) noteReturn(root, targets);
          if (shouldRestore && !isHandedOff && !isClosedByScroll) {
            // On stop, once the other cleanups have ended the focus scope,
            // unless it started again meanwhile (React's Strict Mode).
            if (isStopping) {
              queueMicrotask(() => {
                if (!isShown()) returnFocus(targets);
              });
            } else {
              returnFocus(targets);
            }
          }
          // Not one whose part has another element by then (#724): Vue and a page
          // take the old one out first.
          if (isRemoved) {
            queueMicrotask(() => {
              if (!isStopping && !partElement(ctx, 'root')) {
                requestClose('browser');
              }
            });
          }
        };
      },
      isHere,
    );
    ctx.effect(() => {
      isStopping = false;
      if (!isOpenNow()) focusedAtStop = undefined;
      return () => {
        isStopping = true;
      };
    });
    // Opened again while it still exits, it stays shown, so nothing above
    // runs. Focus may be back outside already: Select and Menu give it back
    // as the closing starts.
    ctx.watch(isOpenNow, (isOpening) => {
      const root = partElement(ctx, 'root');
      if (!isOpening) {
        stopFocus?.();
        // Nothing above runs for one that hasn't arrived.
        if (!isHere()) forgetStop();
      }
      if (!isOpening || !root || !show) return;
      ctx.afterFlush(() => {
        if (!isOpenNow()) return;
        show?.();
        // Something modal may have opened over it meanwhile.
        if (!isModal()) hideAgain?.();
        if (holdsFocus(root)) return;
        // Safari focuses no button on a click: the first place stays then.
        const from = focusOrigin(root.ownerDocument);
        if (from && from !== root.ownerDocument.body) {
          cameFrom = from;
          isReopened = true;
        }
        if (props.shouldFocusOnOpen()) arrive(root);
      });
    });

    // A modal popover hides the page from assistive technology while open
    // (never with `inert`: the page stays hoverable and scrollable, and
    // the layer stack blocks presses). A non-modal one is exposed over the
    // modal ones below it, and so is any while it exits: focus may be in it.
    const hiding = (hide: (root: Element) => () => void) => (root: Element) => {
      let reveal = hide(root);
      const again = () => {
        reveal();
        reveal = hide(root);
      };
      hideAgain = again;
      return () => {
        if (hideAgain === again) hideAgain = undefined;
        reveal();
      };
    };
    partEffect(
      ctx,
      'root',
      hiding((root) => hideOutside([root])),
      () => isOpenNow() && isHere() && isBlocking(),
    );
    partEffect(
      ctx,
      'root',
      hiding(exposeOver),
      () => isHere() && !(isOpenNow() && isModal()) && !isWaiting.get(),
    );

    const position = createPosition(ctx, {
      part: 'root',
      arrowPart: 'arrow',
      isActive: isHere,
      anchor: () => place.get()?.anchor ?? anchorElement(),
      positionArea: props.positionArea,
      positionTryFallbacks: props.positionTryFallbacks,
    });

    // Closes once the anchor has been scrolled out of view (Resolved
    // questions 10). The browser keeps it attached while scrolling.
    watchLeavingView(
      ctx,
      () => (isOpenNow() ? sourceElement() : null),
      () => requestClose('scroll'),
    );

    /** Escape on the trigger of an open popover closes it (spec, Keyboard). */
    const onTriggerKeyDown = (keyEvent: KeyboardEvent) => {
      if (!isEscape(keyEvent) || keyEvent.defaultPrevented) return;
      if (!isOpenNow() || !canEscape()) return;
      keyEvent.preventDefault();
      requestClose('escape', keyEvent);
    };

    /**
     * Development checks for a popover that just opened, unless it closed
     * again first: an agent's press can close it in the same task.
     */
    function checkOpen(root: HTMLElement) {
      if (!isOpenNow()) return;
      const hasName =
        partElement(ctx, 'title') !== null ||
        props.labelledBy() !== undefined ||
        root.hasAttribute('aria-label') ||
        triggerElement() !== null;
      if (!hasName) {
        warn(
          'popover: the popover has no name. Render a title or a trigger ' +
            'part, or pass labelledBy or an aria-label.',
        );
      }
      for (const dialog of root.ownerDocument.querySelectorAll('dialog')) {
        if (dialog.matches(':modal') && !dialog.contains(root)) {
          warn(
            'popover: it opened while a modal dialog it is not inside is ' +
              'open, which makes it inert. Render the popover inside the dialog.',
          );
          break;
        }
      }
    }

    return {
      trigger,
      closeButton,
      tooltip,
      isRendered,
      hasPopoverApi: () => hasPopoverApi.get(),
      isShown,
      isHere,
      isLate,
      isEntering: presence.isEntering,
      isExiting: presence.isExiting,
      placement: position.side,
      onTriggerKeyDown,
      open: () => open(),
      close: () => {
        isOpen.set(false);
      },
      isOpenNow,
      forgetClosed,
      /**
       * Places it against an element or a point instead of its anchor part
       * or trigger, until called with `null`. For composers only.
       */
      placeAt: (next: PopoverPlace | null) => place.set(next),
      /**
       * Names the element Tab goes on from past a non-modal one, in place of
       * the one that had focus as it opened. For composers only.
       */
      tabOutFrom: (read: () => HTMLElement | null) => void (tabOrigin = read),
      /**
       * Runs what may move focus out of it while it is open: a modal one
       * doesn't pull it back, another doesn't close (composers only).
       */
      letFocusLeave<Result>(run: () => Result): Result {
        mayFocusLeave = true;
        try {
          return run();
        } finally {
          mayFocusLeave = false;
        }
      },
      /** Closes it as the user would, reporting `dismiss` (composers only). */
      dismiss: (reason: PopoverDismissReason, event?: unknown) =>
        requestClose(reason, event),
    };
  },
  expose({ props, api }) {
    return {
      isOpen: props.isOpen.get(),
      isEntering: api.isEntering(),
      isExiting: api.isExiting(),
      placement: api.placement(),
      isInline: props.isInline(),
    };
  },
  connect({ props, ids, api }) {
    api.forgetClosed();
    // The inline state is plain content: no overlay state (`./inline.md`).
    const isInline = props.isInline();
    const isOpen = api.isOpenNow();
    const state = {
      'data-open': flag(isOpen),
      'data-entering': flag(api.isEntering()),
      'data-exiting': flag(api.isExiting()),
      'data-inline': flag(isInline),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const has = api.isRendered;
    const placement = api.placement();
    const hasPopoverApi = api.hasPopoverApi();
    const triggerParts = api.trigger.connect();
    const triggerRoot = triggerParts.root as DomPartProps;
    const trigger: DomPartProps = {
      ...triggerRoot,
      attrs: {
        ...triggerRoot.attrs,
        id: ids.trigger,
        'aria-expanded': isInline ? undefined : String(isOpen),
        'aria-controls': isOpen ? ids.root : undefined,
        // After Button's label and description.
        ...relationAttributes(api.tooltip, {
          labelledBy: triggerRoot.attrs['aria-labelledby'],
          describedBy: triggerRoot.attrs['aria-describedby'],
        }),
        ...state,
      },
      on: mergeHandlers(triggerRoot.on ?? {}, {
        keydown: api.onTriggerKeyDown,
      }),
    };
    const root: DomPartProps = {
      attrs: isInline
        ? // Named, so the binder removes the markup's too (native markup
          // spec, The inline state).
          { id: ids.root, popover: undefined, ...state }
        : {
            id: ids.root,
            popover: hasPopoverApi ? 'manual' : undefined,
            hidden: flag(!hasPopoverApi && !api.isShown()),
            role: 'dialog',
            tabindex: '-1',
            // The trigger names it when nothing else does (Resolved questions
            // 7): its label part alone, while rendered.
            'aria-labelledby':
              references(
                has('title') ? ids.title : undefined,
                props.labelledBy(),
              ) ??
              (!has('label') && has('trigger')
                ? has('triggerLabel')
                  ? ids.triggerLabel
                  : ids.trigger
                : undefined),
            'aria-describedby': references(
              has('description') ? ids.description : undefined,
              props.describedBy(),
            ),
            'data-placement': placement,
            ...state,
          },
    };
    return {
      trigger,
      triggerLabel: triggerParts.label,
      triggerDescription: triggerParts.description,
      triggerFrame: withState(triggerParts.frame),
      triggerExtras: withState(triggerParts.extras),
      anchor: { attrs: {} },
      root,
      arrow: {
        attrs: { 'aria-hidden': 'true', 'data-placement': placement, ...state },
      },
      title: { attrs: { id: ids.title, ...state } },
      description: { attrs: { id: ids.description, ...state } },
      close: withState(api.closeButton.connect().root),
    };
  },
  // The agent bridge's popover (agent bridge spec, Components): a press on a
  // button inside opens it first.
  agent: {
    kind: 'popover',
    state: { open: (state) => state.isOpen },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
