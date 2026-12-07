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
  isDevelopment,
  isFocusable,
  keepVisible,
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

/** The marked element to focus on open, else the popover (as Dialog). */
function initialFocus(root: HTMLElement): HTMLElement {
  const marked = root.querySelectorAll<HTMLElement>(
    '[autofocus], [data-autofocus]',
  );
  for (const element of marked) if (isFocusable(element)) return element;
  return root;
}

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

    const open = (change?: ChangeOptions) => {
      isClosedByScroll = false;
      isOpen.set(true, change);
    };
    /**
     * A close the user asked for: reported, then requested, with the same
     * reason (change details spec).
     */
    const requestClose = (reason: PopoverDismissReason, event?: unknown) => {
      if (!isOpen.get()) return;
      isClosedByScroll = reason === 'scroll';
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
    const isModal = () => !props.isNonModal() && !isNested();

    const trigger = ctx.use(
      button,
      () => ({
        // Whatever the trigger is (Combobox's is its input), so Button
        // gives it the right role and keys.
        elementType: triggerElement()?.localName ?? 'button',
        isDisabled: props.isDisabled(),
        onPress: (pressEvent: PressEvent) =>
          isOpen.get()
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

    // Shown: open, or closed and still exiting.
    const presence = createPresence(ctx, {
      part: 'root',
      isOpen: () => isOpen.get(),
    });
    const isShown = presence.isShown;

    // Before the popover takes focus, so the scope is active when it does.
    // A modal popover wraps Tab while open, except for focus a press
    // outside that closes it moves, which only one that lets the press
    // through does (Resolved questions 5 and 13). A non-modal one
    // restores while open only for its Tab-out rule: UniAria restores focus
    // itself, after the closing phase.
    createFocusScope(ctx, {
      part: 'root',
      isActive: isShown,
      shouldContain: () => isModal() && isOpen.get() && !layer.isClosingPress(),
      shouldRestoreFocus: () => !isModal() && !isNested() && isOpen.get(),
    });
    // Off the stack while exiting: Escape and presses go to what's below.
    const layer = createLayer(ctx, {
      part: 'root',
      isOpen: () => isOpen.get(),
      isDismissable: props.isDismissable,
      isKeyboardDismissDisabled: () => !canEscape(),
      // Focus may go back to the trigger of a non-modal popover, or to the
      // item a nested one opened from.
      shouldCloseOnBlur: (next) =>
        !isModal() &&
        props.isDismissable() &&
        !triggerElement()?.contains(next) &&
        !(isNested() && place.get()?.source.contains(next)),
      // A press on the trigger toggles it through the trigger instead, and
      // one on a nested popover's item is the composer's.
      shouldCloseOnInteractOutside: (target) =>
        !triggerElement()?.contains(target) &&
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

    partEffect(
      ctx,
      'root',
      (root) => {
        const document = root.ownerDocument;
        const view = document.defaultView;
        if (!view || !root.isConnected) return;
        const before = document.activeElement as HTMLElement | null;
        const isNative = supportsPopover(view);
        if (isNative) {
          if (root.popover !== 'manual') root.popover = 'manual';
          if (!root.matches(':popover-open')) {
            // The source puts it right after the trigger in the Tab order.
            root.showPopover({ source: triggerElement() ?? undefined });
          }
        } else {
          root.hidden = false;
        }
        // The element adapter attaches a part before the binder writes its
        // attributes, and a popover that takes focus itself must be able to
        // now. One that hands it to a marked element, as Select's, needn't.
        if (props.shouldFocusOnOpen()) {
          const target = initialFocus(root);
          if (target === root && !root.hasAttribute('tabindex')) {
            root.tabIndex = -1;
          }
          target.focus();
        }
        // A custom element may get its title after its root: check later.
        const checks = isDevelopment()
          ? setTimeout(() => checkOpen(root))
          : undefined;

        return () => {
          clearTimeout(checks);
          const isRemoved = !root.isConnected && isShown() && !isStopping;
          // Read before hiding, which drops focus inside to the body.
          const active = document.activeElement;
          const trigger = triggerElement();
          const isHandedOff =
            active !== null &&
            active !== document.body &&
            !root.contains(active) &&
            !trigger?.contains(active);
          if (isNative && root.matches(':popover-open')) root.hidePopover();
          // The trigger, else where focus was (spec, Focus).
          const restore = () => {
            for (const target of [trigger, before]) {
              if (!target?.isConnected || !isFocusable(target)) continue;
              restoreFocus(target);
              if (document.activeElement === target) return;
            }
          };
          if (props.shouldRestoreFocus() && !isHandedOff && !isClosedByScroll) {
            // On stop, once the other cleanups have ended the focus scope,
            // unless it started again meanwhile (React's Strict Mode).
            if (isStopping) {
              queueMicrotask(() => {
                if (!isShown()) restore();
              });
            } else {
              restore();
            }
          }
          if (isRemoved) requestClose('browser');
        };
      },
      isShown,
    );
    ctx.effect(() => {
      isStopping = false;
      return () => {
        isStopping = true;
      };
    });

    // A modal popover hides the page from assistive technology while open
    // (never with `inert`: the page stays hoverable and scrollable, and
    // the layer stack blocks presses); a non-modal one stays
    // visible inside a modal around it.
    partEffect(
      ctx,
      'root',
      (root) => hideOutside([root]),
      () => isOpen.get() && isModal(),
    );
    partEffect(ctx, 'root', keepVisible, () => isOpen.get() && !isModal());

    const position = createPosition(ctx, {
      part: 'root',
      arrowPart: 'arrow',
      isActive: isShown,
      anchor: () => place.get()?.anchor ?? anchorElement(),
      positionArea: props.positionArea,
      positionTryFallbacks: props.positionTryFallbacks,
    });

    // Closes once the anchor has been scrolled out of view (Resolved
    // questions 10). The browser keeps it attached while scrolling.
    watchLeavingView(
      ctx,
      () => (isOpen.get() ? sourceElement() : null),
      () => requestClose('scroll'),
    );

    /** Escape on the trigger of an open popover closes it (spec, Keyboard). */
    const onTriggerKeyDown = (keyEvent: KeyboardEvent) => {
      if (!isEscape(keyEvent) || keyEvent.defaultPrevented) return;
      if (!isOpen.get() || !canEscape()) return;
      keyEvent.preventDefault();
      requestClose('escape', keyEvent);
    };

    /**
     * Development checks for a popover that just opened, unless it closed
     * again first: an agent's press can close it in the same task.
     */
    function checkOpen(root: HTMLElement) {
      if (!isOpen.get()) return;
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
      isEntering: presence.isEntering,
      isExiting: presence.isExiting,
      placement: position.side,
      onTriggerKeyDown,
      open: () => open(),
      close: () => {
        isOpen.set(false);
      },
      /**
       * Places it against an element or a point instead of its anchor part
       * or trigger, until called with `null`. For composers only.
       */
      placeAt: (next: PopoverPlace | null) => place.set(next),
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
    };
  },
  connect({ props, ids, api }) {
    const isOpen = props.isOpen.get();
    const state = {
      'data-open': flag(isOpen),
      'data-entering': flag(api.isEntering()),
      'data-exiting': flag(api.isExiting()),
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
        'aria-expanded': String(isOpen),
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
      attrs: {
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
