/**
 * Dialog, from the approved spec (`./spec.md`): a modal dialog on the native
 * `<dialog>`, opened with `showModal()`, which makes the page inert and
 * draws the `::backdrop`. UniAria adds the open state, Escape and backdrop
 * dismissal through the layer stack, Tab wrapping, scroll lock, initial
 * focus, focus restore and a closing phase for exit animations, and runs
 * every native close through the state so a controlled dialog can refuse it.
 *
 * The trigger and the close button are Button, composed twice. The trigger
 * takes Button's label, description, frame and extras as `triggerLabel`,
 * `triggerDescription`, `triggerFrame` and `triggerExtras` (items spec).
 */

import { settleFocus } from '../../dom/focusable';
import { focusInitial } from '../../dom/initial-focus';
import {
  changeOf,
  createFocusScope,
  createLayer,
  createPresence,
  createScrollLock,
  hostAnnouncer,
  isDevelopmentMode,
  isTopLayer,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomPartProps, PressEvent } from '../../dom';
import { exposeOver } from '../../dom/hide-outside';
import { isKeyIn, settleEscape } from '../../dom/layers';
import { dialogsAround } from '../../dom/modal-dialogs';
import { createArrival } from '../../dom/arrival';
import { keepShown, showWaiting } from '../../dom/moved';
import {
  focusOrigin,
  forgetReturn,
  noteReturn,
  returnFocus,
} from '../../dom/return-focus';
import { containsDeep, deepActiveElement } from '../../dom/shadow';
import type { ChangeOptions, PartProps } from '../../runtime';
import {
  bindable,
  defineBehavior,
  event,
  popupResult,
  prop,
} from '../../runtime';
import { NO_ITEM_PARTS, TRIGGER_PARTS, button } from '../button/button';
import { linkTooltip, relationAttributes, tooltipLink } from '../tooltip/link';

/**
 * Why the user closed the dialog (Resolved questions 9); `'parent'` when a
 * dialog or popover it sits in closed.
 */
export type DialogDismissReason =
  'escape' | 'outside' | 'close' | 'submit' | 'browser' | 'parent';

export interface DialogDismissEvent {
  readonly reason: DialogDismissReason;
  /** The submitter's `value` for `'submit'`, else `''`. */
  readonly returnValue: string;
}

/**
 * Why a dialog that `openForResult()` waits on closed: what the user did,
 * `'action'` for `close()` or a controlled `isOpen` set to `false`,
 * `'refused'` for an open a change callback cancelled, and `'unmount'` for
 * a dialog stopped while open.
 */
export type DialogCloseReason =
  DialogDismissReason | 'action' | 'refused' | 'unmount';

/** What `openForResult()`'s promise settles with when the dialog closes. */
export interface DialogResult {
  readonly reason: DialogCloseReason;
  /**
   * The value `close(returnValue)` gave, or the submitter's `value` of a
   * `method="dialog"` form; `''` otherwise.
   */
  readonly returnValue: string;
}

type DialogPart = 'trigger' | 'root' | 'title' | 'description' | 'close';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** The method a submission uses: the submitter's `formmethod` wins. */
function methodOf(form: HTMLFormElement, submitter: HTMLElement | null) {
  const button = submitter as HTMLButtonElement | null;
  return button?.hasAttribute('formmethod') ? button.formMethod : form.method;
}

export const dialog = defineBehavior({
  name: 'dialog',
  parts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'root',
    'title',
    'description',
    'close',
  ],
  // The trigger's parts sit outside the dialog (root AGENTS.md → Part
  // markers).
  outsideParts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
  ],
  // The trigger takes a tooltip (Tooltip spec, Resolved questions 2).
  links: [tooltipLink],
  // The only members of setup()'s result consumers may call (spec,
  // Actions).
  actions: ['open', 'openForResult', 'close'],
  props: {
    isOpen: bindable(false),
    isDismissable: prop(true),
    isKeyboardDismissDisabled: prop(false),
    // The element adopts the root's role: one on the host would be the host's.
    role: prop<'dialog' | 'alertdialog'>('dialog', {
      attribute: false,
      adopt: { part: 'root', attribute: 'role' },
    }),
    isDisabled: prop(false),
    shouldRestoreFocus: prop(true),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
  },
  events: {
    dismiss: event<DialogDismissEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const isOpen = props.isOpen;
    // The value the next native `close()` reports as `returnValue`.
    let returnValue = '';

    /**
     * Where focus was when a key asked to open it (CommandPalette's
     * shortcut): it goes back there before the trigger. It counts for the
     * next opening only, and only while focus is still there. An owner may
     * answer late, or refuse and open it later from somewhere else.
     */
    let keyOrigin: HTMLElement | null | undefined;
    const open = (change?: ChangeOptions) => {
      keyOrigin = undefined;
      returnValue = '';
      closing = null;
      isParentClose = false;
      forgetClosed();
      isOpen.set(true, change);
    };

    // The promise `openForResult()` returns, settled when the dialog closes
    // (issue #124, as UI SDK's popup controllers), and why the next close
    // happens. `open()` itself stays synchronous: code and scenarios await
    // it to mean "it opened".
    let pending: {
      readonly promise: Promise<DialogResult>;
      readonly resolve: (result: DialogResult) => void;
    } | null = null;
    let closing: DialogResult | null = null;
    // The last close request came from the dialog this one sits in.
    let isParentClose = false;
    const settle = (result: DialogResult) => {
      const current = pending;
      pending = null;
      closing = null;
      current?.resolve(result);
    };
    const result = () => {
      if (!pending) {
        let resolve!: (result: DialogResult) => void;
        // Settles when the dialog closes, so an action that returns it
        // isn't pending while it is open (change details spec, Action
        // events).
        const promise = popupResult(
          new Promise<DialogResult>((done) => {
            resolve = done;
          }),
        );
        pending = { promise, resolve };
      }
      return pending.promise;
    };
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (!isNowOpen) settle(closing ?? { reason: 'action', returnValue });
      },
    );
    ctx.effect(() => () => {
      if (pending) settle({ reason: 'unmount', returnValue: '' });
    });
    /**
     * A close the user asked for: reported, then requested. A
     * `method="dialog"` form's close is the change reason `close`.
     */
    const requestClose = (
      reason: DialogDismissReason,
      value = '',
      event?: unknown,
    ) => {
      if (!isOpen.get()) return false;
      returnValue = value;
      const request = { reason, returnValue: value };
      closing = request;
      isParentClose = reason === 'parent';
      let isCanceled = false;
      const change = {
        ...changeOf(
          reason === 'submit' ? 'close' : reason,
          event,
          partElement(ctx, 'root'),
        ),
        cancel: () => {
          isCanceled = true;
        },
      };
      ctx.batch(() => {
        ctx.emit('dismiss', { reason, returnValue: value });
        isOpen.set(false, change);
      });
      // Refused: no reason for a later close.
      if (isCanceled && closing === request) forget();
      return !isCanceled;
    };
    /**
     * Drops a close request still open: one its change callback refused, or
     * a controlled owner didn't take before the user went on in the dialog.
     * A later close is then `close()`'s or the owner's, `'action'`.
     */
    const forget = () => {
      if (!closing || !isOpen.get()) return;
      closing = null;
      returnValue = '';
      isParentClose = false;
    };
    const canEscape = () =>
      props.isDismissable() && !props.isKeyboardDismissDisabled();

    const trigger = ctx.use(
      button,
      () => ({
        isDisabled: props.isDisabled(),
        onPress: (pressEvent: PressEvent) =>
          open(changeOf('trigger', pressEvent)),
      }),
      { parts: TRIGGER_PARTS },
    );
    const closeButton = ctx.use(
      button,
      () => ({
        onPress: (pressEvent: PressEvent) =>
          requestClose('close', '', pressEvent),
      }),
      { parts: { root: 'close', ...NO_ITEM_PARTS } },
    );
    const tooltip = linkTooltip(ctx, {
      hover: 'trigger',
      focus: 'trigger',
      text: ['triggerLabel', 'triggerDescription'],
    });

    // Only rendered parts are referenced, as in Field. React attaches
    // elements before `start()`; the watch follows parts added later.
    const present = () =>
      (['title', 'description'] as const)
        .filter((part) => ctx.element(part) !== null)
        .join(' ');
    const rendered = ctx.state('');
    ctx.effect(() => rendered.set(present()));
    ctx.watch(present, (value) => rendered.set(value));
    const isRendered = (part: DialogPart) =>
      rendered.get().split(' ').includes(part);

    // Shown: open, or closed and still exiting. The dialog is modal, scroll
    // is locked and focus is contained the whole time it is shown.
    const presence = createPresence(ctx, {
      part: 'root',
      isOpen: () => isOpen.get(),
      // Closed with the dialog it sits in: it goes at once, so focus comes
      // back inside that one before it restores focus itself.
      shouldSkipExit: () => isParentClose,
    });
    const isShown = presence.isShown;
    // Before all that needs the page (#701).
    const { isHere } = createArrival(ctx, {
      part: 'root',
      isOpen: () => isOpen.get(),
      isShown,
    });

    /**
     * Open, and not shown while another overlay is over it, since it was moved
     * (#622). It leaves the page usable meanwhile.
     */
    const isWaiting = ctx.state(false);
    const isBlocking = () => isHere() && !isWaiting.get();

    createScrollLock(ctx, { part: 'root', isActive: isBlocking });
    // Before the dialog takes focus, so the scope is active when it does.
    createFocusScope(ctx, {
      part: 'root',
      isActive: isHere,
      shouldContain: () => !isWaiting.get(),
    });
    // Off the stack while exiting: the dialog still prevents Escape, and the
    // inert page takes no press.
    const layer = createLayer(ctx, {
      part: 'root',
      isOpen: () => isOpen.get() && isHere(),
      isDismissable: () => props.isDismissable() && !isWaiting.get(),
      isKeyboardDismissDisabled: () => !canEscape(),
      // The inert page takes no press, and a press on the backdrop closes
      // only the top dialog.
      isModal: () => !isWaiting.get(),
      isWaiting: isWaiting.get,
      // Never 'blur': closing on blur is off. 'parent' when a dialog or
      // popover it sits in closes, which would hide it while still modal.
      // There is no source: a dialog a menu item opened outlives the menu.
      onDismiss: (reason) =>
        requestClose(reason as 'escape' | 'outside' | 'parent'),
    });

    // Set by the last cleanup on `stop()`, which runs before the others.
    let isStopping = false;
    /**
     * Closed while it is out of the page, it opens anew later, and isn't the
     * one that stopped any more. No watcher runs then, so opening it and each
     * render ask.
     */
    const forgetClosed = () => {
      if (isStopping && !isOpen.get()) forgetStop();
    };
    const forgetStop = () => {
      focusedAtStop = undefined;
      layer.forgetOrder();
    };
    /** Shows it as a modal dialog, while it is open or exiting. */
    let show: (() => void) | null = null;
    let stopFocus: (() => void) | undefined;
    const takeFocus = (element: HTMLElement) => {
      stopFocus?.();
      stopFocus = focusInitial(element);
    };
    /**
     * What had focus inside as it stopped while open, as a custom element does
     * when its host is moved, and starts again.
     */
    let focusedAtStop: HTMLElement | null | undefined;
    /** What had focus as it opened, also over such a stop. */
    let before: HTMLElement | null = null;
    let isFromKey = false;
    // Opened again before its exit ended, and out of the top layer: it left
    // the page meanwhile (#622).
    ctx.watch(
      () => isOpen.get(),
      (isOpening) => {
        if (!isOpening) {
          stopFocus?.();
          // Nothing below runs for one that hasn't arrived.
          if (!isHere()) forgetStop();
        }
        if (!isOpening || !show) return;
        ctx.afterFlush(() => {
          const root = partElement(ctx, 'root');
          if (isOpen.get() && !root?.matches(':modal')) show?.();
        });
      },
    );

    partEffect(
      ctx,
      'root',
      (root) => {
        const element = root as HTMLDialogElement;
        if (typeof element.showModal !== 'function') return;
        const document = element.ownerDocument;
        if (focusedAtStop === undefined) {
          before = focusOrigin(document);
          isFromKey = keyOrigin === before;
        }
        forgetReturn(element);
        keyOrigin = undefined;
        // A dialog opened from inside another returns focus there at last.
        const below = before && dialogsAround(before)[0];
        let isClosedByBrowser = false;
        let release: (() => void) | undefined;
        let conceal: (() => void) | undefined;
        // A modal popover below hides the page, and what is in it, from
        // assistive technology (#745).
        const reveal = () => {
          conceal?.();
          conceal = exposeOver(element);
        };
        const raise = () => {
          isClosedByBrowser = false;
          // An `open` attribute in the markup opened it non-modally, or a move
          // left it so. `close()` would fire a `close` event, and it doesn't.
          if (element.open && !element.matches(':modal')) {
            element.removeAttribute('open');
          }
          if (element.open) return;
          element.showModal();
          // On top now, also of the dialogs that opened before it came back.
          release?.();
          release = hostAnnouncer(element);
          reveal();
        };
        const showModal = () => {
          kept.endWaiting();
          settleFocus(document, () => {
            raise();
            takeFocus(element);
          });
        };
        const kept = keepShown(element, {
          isOpen: () => isOpen.get(),
          isOnTop: () => element.matches(':modal'),
          show: raise,
          // `moveBefore()` keeps it on top.
          onMoved: reveal,
          isBlocking: true,
          onWaiting: (isNow) => {
            // A move leaves its attribute, which draws it in the page.
            // `close()` would fire an event.
            if (isNow) {
              element.removeAttribute('open');
              conceal?.();
              conceal = undefined;
            }
            ctx.batch(() => isWaiting.set(isNow));
          },
          // It would show in the page, in no top layer, until its exit ends.
          hide: () => {
            if (element.open) element.close(returnValue);
          },
          focus: () => takeFocus(element),
        });
        const resumed = focusedAtStop;
        focusedAtStop = undefined;
        // Still exiting as it comes back to the page (#622): it isn't shown
        // again, so nothing plays, and it ends in a frame.
        if (isOpen.get()) {
          if (resumed === undefined) showModal();
          else kept.resume(resumed);
        }
        show = showModal;
        // A custom element may get its title after its root: check later.
        const nameCheck = isDevelopmentMode
          ? setTimeout(() => checkNames(element))
          : undefined;

        // UniAria prevents every Escape that reaches the dialog, so the browser
        // never closes it on its own (probed): on the window, after a widget
        // inside that handles Escape (a combobox's, delegated from a React
        // root or the document), and after the layers have seen it.
        const view = document.defaultView;
        const onKeyDown = (keyEvent: KeyboardEvent) => {
          if (keyEvent.key !== 'Escape') return;
          if (!isKeyIn(keyEvent, element)) return;
          settleEscape(keyEvent);
          keyEvent.preventDefault();
        };
        // A close request without a keydown here: Android's back gesture, a
        // `requestClose()`. Chromium makes it uncancelable without a recent
        // user activation; then `close` reports it.
        const onCancel = (cancelEvent: Event) => {
          if (cancelEvent.target !== element || !cancelEvent.cancelable) return;
          cancelEvent.preventDefault();
          if (canEscape() && isTopLayer(element)) {
            requestClose('escape', '', cancelEvent);
          }
        };
        // The browser closed it anyway. A `close` queued by UniAria's own
        // `close()` finds the dialog open again or the listener gone.
        const onClose = (closeEvent: Event) => {
          if (closeEvent.target !== element || element.open) return;
          // Of the stop before it came back under another one.
          if (kept.isWaiting()) return;
          isClosedByBrowser = true;
          requestClose('browser', '', closeEvent);
          // Controlled and still open: open it again, as a refused toggle.
          if (isOpen.get()) showModal();
        };
        // After the consumer's handlers, which may prevent it to validate:
        // the document is above every React root.
        const onSubmit = (submitEvent: SubmitEvent) => {
          const form = submitEvent.target as HTMLFormElement;
          if (submitEvent.defaultPrevented) return;
          if (form.closest('dialog') !== element) return;
          const submitter = submitEvent.submitter as HTMLButtonElement | null;
          if (methodOf(form, submitter) !== 'dialog') return;
          submitEvent.preventDefault();
          requestClose('submit', submitter?.value ?? '', submitEvent);
        };
        view?.addEventListener('keydown', onKeyDown);
        // Before the press or key that may ask to close again.
        element.addEventListener('pointerdown', forget, true);
        element.addEventListener('keydown', forget, true);
        element.addEventListener('cancel', onCancel);
        element.addEventListener('close', onClose);
        document.addEventListener('submit', onSubmit);

        return () => {
          const isAway = isStopping && isOpen.get();
          const focused = kept.stop(isAway);
          if (isAway) focusedAtStop = focused;
          stopFocus?.();
          show = null;
          clearTimeout(nameCheck);
          view?.removeEventListener('keydown', onKeyDown);
          element.removeEventListener('pointerdown', forget, true);
          element.removeEventListener('keydown', forget, true);
          element.removeEventListener('cancel', onCancel);
          element.removeEventListener('close', onClose);
          document.removeEventListener('submit', onSubmit);
          release?.();
          conceal?.();
          const isRemoved = !element.isConnected && isShown() && !isStopping;
          // Read before `close()`, which moves focus itself.
          const active = deepActiveElement(document);
          const triggerElement = partElement(ctx, 'trigger');
          // Where the browser's own close put focus is no handoff.
          const isHandedOff =
            active !== null &&
            active !== document.body &&
            !containsDeep(element, active) &&
            !containsDeep(triggerElement, active) &&
            !(isClosedByBrowser && active === before);
          if (element.open) element.close(returnValue);
          // One it was opened from may have been moved, and takes focus back.
          showWaiting(view);
          keyOrigin = undefined;
          // The trigger, else where focus was, else the dialog below
          // (Resolved questions 6).
          const targets = isFromKey
            ? [before, triggerElement, below]
            : [triggerElement, before, below];
          if (props.shouldRestoreFocus()) {
            // For what an action in it opened (Focus).
            noteReturn(element, targets);
            // On stop, once the other cleanups have ended the focus scope,
            // unless it started again meanwhile (React's Strict Mode).
            if (isHandedOff) {
              // Nothing to return.
            } else if (isStopping) {
              queueMicrotask(() => {
                if (isStopping && !element.open) returnFocus(targets);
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
      if (!isOpen.get()) focusedAtStop = undefined;
      return () => {
        isStopping = true;
      };
    });

    if (isDevelopmentMode) {
      partEffect(ctx, 'root', (root) => {
        if (root.localName !== 'dialog') {
          warn(
            `dialog: the root is <${root.localName}>, not <dialog>. UniAria ` +
              'opens the native dialog with showModal(), which nothing else has.',
          );
        }
      });
    }

    /** Development checks for a dialog that just opened. */
    function checkNames(root: HTMLElement) {
      const hasName =
        partElement(ctx, 'title') !== null ||
        props.labelledBy() !== undefined ||
        root.hasAttribute('aria-label');
      if (!hasName) {
        warn(
          'dialog: the dialog has no name. Render a title part, or pass ' +
            'labelledBy or an aria-label.',
        );
      }
      const hasDescription =
        partElement(ctx, 'description') !== null ||
        props.describedBy() !== undefined;
      if (props.role() === 'alertdialog' && !hasDescription) {
        warn(
          'dialog: an alertdialog needs a description part (or describedBy) ' +
            'with its message.',
        );
      }
    }

    return {
      trigger,
      closeButton,
      tooltip,
      isRendered,
      isEntering: presence.isEntering,
      isExiting: presence.isExiting,
      forgetClosed,
      /** Open, or closed and still exiting. */
      isShown,
      isHere,
      /** Opens it from a key, not the trigger (CommandPalette's shortcut). */
      openFromKey: (change: ChangeOptions) => {
        const root = partElement(ctx, 'root');
        open(change);
        if (root) keyOrigin = focusOrigin(root.ownerDocument);
      },
      /**
       * A drawer's drag asks to close it (Drawer spec); `false` when the
       * change was cancelled. Dialog itself never reports `drag`.
       */
      dismissByDrag: (dragEvent: Event) =>
        requestClose('drag' as DialogDismissReason, '', dragEvent),
      open: () => open(),
      /**
       * Asks to open the dialog, and returns a promise that settles with
       * why it closed and its return value: `await
       * dialog.openForResult()` for a confirmation. The same promise while
       * one is waiting, also for a dialog already open.
       */
      openForResult: (): Promise<DialogResult> => {
        const promise = result();
        if (isOpen.get()) return promise;
        open();
        // Cancelled by the change callback: nothing opened. A controlled
        // dialog opens once its owner sets `isOpen`.
        if (!isOpen.get() && !isOpen.isControlled()) {
          settle({ reason: 'refused', returnValue: '' });
        }
        return promise;
      },
      /** An alert dialog, which agents see as `alert-dialog`. */
      isAlert: () => props.role() === 'alertdialog',
      /**
       * Asks to close the dialog; `returnValue` is what `openForResult()`'s
       * promise settles with, and the native dialog's `returnValue`.
       */
      close: (value = '') => {
        if (!isOpen.get()) return;
        returnValue = value;
        closing = { reason: 'action', returnValue: value };
        isParentClose = false;
        isOpen.set(false);
      },
    };
  },
  expose({ props, api }) {
    return {
      isOpen: props.isOpen.get(),
      isEntering: api.isEntering(),
      isExiting: api.isExiting(),
    };
  },
  connect({ props, ids, api }) {
    api.forgetClosed();
    const state = {
      'data-open': flag(props.isOpen.get()),
      'data-entering': flag(api.isEntering()),
      'data-exiting': flag(api.isExiting()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const has = api.isRendered;
    const root: DomPartProps = {
      attrs: {
        id: ids.root,
        role: props.role() === 'alertdialog' ? 'alertdialog' : undefined,
        tabindex: '-1',
        'aria-labelledby': references(
          has('title') ? ids.title : undefined,
          props.labelledBy(),
        ),
        'aria-describedby': references(
          has('description') ? ids.description : undefined,
          props.describedBy(),
        ),
        ...state,
      },
    };
    const triggerParts = api.trigger.connect();
    const trigger = triggerParts.root;
    return {
      trigger: withState({
        ...trigger,
        attrs: {
          ...trigger.attrs,
          // After Button's label and description.
          ...relationAttributes(api.tooltip, {
            labelledBy: trigger.attrs['aria-labelledby'],
            describedBy: trigger.attrs['aria-describedby'],
          }),
        },
      }),
      triggerLabel: triggerParts.label,
      triggerDescription: triggerParts.description,
      triggerFrame: withState(triggerParts.frame),
      triggerExtras: withState(triggerParts.extras),
      root,
      title: { attrs: { id: ids.title, ...state } },
      description: { attrs: { id: ids.description, ...state } },
      close: withState(api.closeButton.connect().root),
    };
  },
  // The agent bridge's dialog (agent bridge spec, Components): a press on a
  // button inside opens it first.
  agent: {
    kind: (_state, api) => (api.isAlert() ? 'alert-dialog' : 'dialog'),
    state: { open: (state) => state.isOpen },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
