/**
 * ToastRegion, from the approved spec (`./spec.md`): the region that shows a
 * queue's toasts (`./queue.ts`). The consumer renders them from
 * `toasts`; the region decides what is on screen, for how long, what is
 * announced and where focus goes.
 *
 * - **The region** is a persistent layer (`bindPersistentLayer`) and a
 *   manual popover, shown while it has toasts. With none it has no role, no
 *   name and no page-wide listener.
 * - **Which region** of a queue shows the toasts, when each modal dialog has
 *   one of its own, is `./seats.ts`'s to say. What a toast has left of its
 *   time and whether it was read stay with the queue, so a move changes
 *   neither.
 * - **`toasts`** are the newest `maxVisible`, and those still playing their
 *   exit animation, which are `inert`.
 * - **Time** (`./countdowns.ts`) stands still while the pointer or keyboard
 *   focus is in the region, the window has no focus, the page is hidden, a
 *   dialog makes the region inert, a pointer swipes a toast (`./swipes.ts`),
 *   or the toast's own action is pending.
 * - **Announcements** go through `announce()` a task after the toast
 *   rendered, so the text read is the text shown. The live regions are made
 *   as the region connects, or screen readers can miss a toast that comes
 *   just after the page opened.
 * - **Focus** never moves to a new toast. When the focused one goes, it
 *   moves to the next, else the one before, else back to where it was, and
 *   straight back after a pointer.
 *
 * Item props are cached per key and there are only a few toasts, so any
 * change writes them all again (`tick()`).
 */

import {
  announce,
  ariaKeyshortcuts,
  bindPersistentLayer,
  changeOf,
  createFocusWithin,
  createHover,
  createItemHover,
  createPending,
  firstFocusable,
  hostAnnouncer,
  isComposing,
  isDevelopmentMode,
  lastFocusable,
  prepareAnnouncer,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  registerShortcut,
  restoreFocus,
  shortcutLabel,
  supportsPopover,
  warn,
} from '../../dom';
import type {
  DomHandlers,
  DomItemHandlers,
  DomItemPartProps,
  DomPartProps,
  PressEvent,
} from '../../dom';
import { afterFrame } from '../../dom/after-frame';
import { focusedElementIn, holdsFocus } from '../../dom/focusable';
import { isOpenLayer } from '../../dom/layers';
import { keepShown } from '../../dom/moved';
import { containsDeep, deepActiveElement } from '../../dom/shadow';
import { animationsBefore, exitAnimations } from '../../dom/presence';
import { createPlainItemPress } from '../../dom/press';
import type { ChangeOptions, ItemPartProps, PartProps } from '../../runtime';
import { defineBehavior, event, itemId, prop } from '../../runtime';
import { createActionReport } from '../../runtime/action';
import { toKeys } from '../agent';
import { createCountdowns } from './countdowns';
import { durationOf, laneOf } from './queue';
import type {
  Toast,
  ToastLane,
  ToastPlace,
  ToastQueue,
  ToastRecord,
} from './queue';
import { settleSeats, takeSeat } from './seats';
import { createStack } from './stack';
import { createSwipes } from './swipes';
import type { ToastSwipeDirection } from './swipes';

/** Why a toast closed. */
export type ToastDismissReason =
  'timeout' | 'close' | 'escape' | 'drag' | 'press' | 'action';

/** What the `dismiss` event carries. */
export interface ToastDismissal {
  readonly id: string;
  readonly reason: ToastDismissReason;
}

// The behavior isn't generic: what a queue's toasts hold is the consumer's.
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyToast = Toast<any>;
type AnyQueue = ToastQueue<any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** A toast playing its exit animation. */
interface Exit {
  readonly toast: AnyToast;
  readonly order: number;
  /** The pointer was on it, so the region stays hovered until it left. */
  readonly holdsHover: boolean;
}

type ButtonPart = 'toastAction' | 'toastClose';
type FocusPart = 'toast' | ButtonPart;

const FOCUS_PARTS: readonly FocusPart[] = [
  'toast',
  'toastAction',
  'toastClose',
];

/** One toast's part, as a state holds it. */
const nameOf = (part: string, key: string) => `${part} ${key}`;

const NONE: readonly AnyToast[] = [];

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const defaultActionAnnouncement = (
  label: string,
  shortcut: string | null,
): string =>
  shortcut ? `${label} available, press ${shortcut}` : `${label} available`;

/** An element's text as it is read: whitespace collapsed. */
const textOf = (element: unknown): string =>
  ((element as Element | null)?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Joins texts into sentences: "Message deleted. Undo available". */
const sentences = (...texts: string[]): string =>
  texts
    .filter(Boolean)
    .reduce(
      (all, text) =>
        (all && `${all}${/[.!?…:;。！？]$/.test(all) ? '' : '.'} ${text}`) ||
        text,
      '',
    );

export const toastRegion = defineBehavior({
  name: 'toast-region',
  parts: ['root'],
  itemParts: [
    'toast',
    'toastTitle',
    'toastDescription',
    'toastAction',
    'toastClose',
  ],
  props: {
    queue: prop<AnyQueue | undefined>(undefined, { attribute: false }),
    maxVisible: prop(3),
    shortcut: prop<string | null>('F8', { nullAttribute: 'none' }),
    shouldPauseOnHover: prop(true),
    shouldPauseOnWindowBlur: prop(true),
    swipeDirections: prop<readonly ToastSwipeDirection[]>(['end']),
    isStacked: prop(false),
    regionLabel: prop('Notifications'),
    closeLabel: prop('Dismiss'),
    actionAnnouncement: prop<
      (label: string, shortcut: string | null) => string
    >(defaultActionAnnouncement, { attribute: false }),
    pendingAnnouncement: prop('Loading'),
  },
  events: {
    toastsChange: event<readonly AnyToast[]>(),
    dismiss: event<ToastDismissal>({ hasDetails: true }),
  },
  setup(ctx) {
    const { props } = ctx;
    /** The toasts to render, newest first, those exiting included. */
    const rendered = ctx.state(NONE);
    /** Where the queue's toasts show now, when it is here. */
    const place = ctx.state<ToastPlace | null>(null);
    const isPageHidden = ctx.state(false);
    const isWindowBlurred = ctx.state(false);
    /** The part with focus (`nameOf()`). */
    const focusedPart = ctx.state<string | null>(null);
    const ticks = ctx.state(0);
    /** What these hold changed: `connect()` reads them. */
    const tick = () => ticks.set(ticks.get() + 1);
    const exits = new Map<string, Exit>();
    const entering = new Set<string>();

    let lane: ToastLane | undefined;
    const root = () => partElement(ctx, 'root');
    const itemOf = (part: string, key: string) =>
      ctx.itemElement(part, key) as HTMLElement | null;
    const toastElement = (key: string) => itemOf('toast', key);
    const isLive = (key: string) =>
      !exits.has(key) && rendered.get().some((toast) => toast.id === key);
    /** The shown toasts that aren't closing, newest first. */
    const live = () => rendered.get().filter((toast) => !exits.has(toast.id));
    const isEmpty = () => rendered.get().length === 0;

    const close = (key: string, change: ChangeOptions): boolean =>
      lane?.close([key], change) ?? false;

    // Hover, focus and the window.
    const hover = createHover(ctx, { part: 'root', isDisabled: isEmpty });
    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    const isHovered = () => {
      if (hover.isHovered()) return true;
      for (const exit of exits.values()) if (exit.holdsHover) return true;
      return false;
    };
    const swipes = createSwipes(ctx, {
      toast: toastElement,
      directions: props.swipeDirections,
      canDismiss: (key) => canDismiss(key),
      onDismiss: (key, dragEvent) => {
        close(key, changeOf('drag', dragEvent, toastElement(key)));
      },
    });
    const stack = createStack({
      keys: () => live().map((toast) => toast.id),
      onChange: () => ctx.batch(tick),
    });
    const hasKeyboardFocus = () =>
      focusWithin.isFocusWithin() && focusWithin.isFocusVisible();
    const isExpanded = () => !isEmpty() && (isHovered() || hasKeyboardFocus());
    const isPaused = () =>
      !isEmpty() &&
      (place.get()?.isInert === true ||
        isPageHidden.get() ||
        (props.shouldPauseOnWindowBlur() && isWindowBlurred.get()) ||
        (props.shouldPauseOnHover() && isHovered()) ||
        swipes.isSwiping() ||
        hasKeyboardFocus());

    const pending = createPending(ctx, {
      part: 'root',
      announcement: props.pendingAnnouncement,
    });

    // Time.
    const countdowns = createCountdowns(({ toast }) =>
      close(toast.id, { reason: 'timeout' }),
    );
    const countDown = () => {
      const records: ToastRecord[] = [];
      if (lane && !isPaused()) {
        for (const { id } of live()) {
          const record = lane.records.get(id);
          if (record && !pending.isPending(id)) records.push(record);
        }
      }
      countdowns.run(records);
    };

    // Announcements (Announcements): a task after the change, once the
    // adapter has rendered it, oldest first.
    let reading: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      reading = undefined;
      for (const { id } of live().reverse()) {
        const record = lane?.records.get(id);
        const element = toastElement(id);
        if (!record?.isUnread || !element) continue;
        record.isUnread = false;
        const { toast } = record;
        const partText = (part: string, content: unknown) =>
          textOf(itemOf(part, id)) ||
          (typeof content === 'string' ? content : '');
        const text = sentences(
          partText('toastTitle', toast.title),
          partText('toastDescription', toast.description),
        );
        const toRead = `${toast.type ?? ''} ${text}`;
        if (!text || toRead === record.lastRead) continue;
        record.lastRead = toRead;
        const action = itemOf('toastAction', id);
        const label = action?.getAttribute('aria-label') || textOf(action);
        const shortcut = props.shortcut();
        const hint =
          toast.action && label
            ? props.actionAnnouncement()(
                label,
                shortcut === null ? null : shortcutLabel(shortcut),
              )
            : '';
        announce(sentences(text, hint), {
          politeness:
            toast.politeness ??
            (toast.type === 'error' ? 'assertive' : 'polite'),
          document: element.ownerDocument,
        });
      }
    };
    const readSoon = () => {
      reading ??= setTimeout(read);
    };

    // Focus.
    /** Where focus was before it came into the region. */
    let returnTarget: HTMLElement | null = null;
    /** What focus left last, in shadow roots too, while there is a toast. */
    let leftLast: HTMLElement | null = null;
    /** The shortcut brought it, so Tab at either end takes it back. */
    let cameByShortcut = false;
    /** A toast to focus once it renders. */
    let awaitedKey: string | null = null;
    const focusedInside = (): HTMLElement | null => {
      const element = root();
      const active = element && focusedElementIn(element);
      return active && element.contains(active)
        ? (active as HTMLElement)
        : null;
    };
    const focus = (element: HTMLElement) =>
      restoreFocus(element, { preventScroll: true });
    /** Takes focus back to where it was, or out of the region at least. */
    const goBack = () => {
      const target = returnTarget;
      returnTarget = null;
      cameByShortcut = false;
      if (target?.isConnected) focus(target);
      focusedInside()?.blur();
    };
    /** Moves focus off a toast that goes, to one of those that `stay`. */
    const leaveToast = (key: string, stay: readonly ToastRecord[]) => {
      const element = toastElement(key);
      const active = focusedInside();
      if (!element || !active || !element.contains(active)) return;
      // After a pointer, straight back: here it would hold the timers.
      if (modalityTrackerFor(element)?.isFocusVisible() ?? true) {
        const keys = rendered.get().map((toast) => toast.id);
        const index = keys.indexOf(key);
        const around = [
          ...keys.slice(index + 1),
          ...keys.slice(0, index).reverse(),
        ];
        const next = around.find(
          (each) =>
            toastElement(each) !== null &&
            stay.some((record) => record.toast.id === each),
        );
        if (next !== undefined) return focus(toastElement(next)!);
        // The next one waited for room and renders in a moment.
        if (stay.length > 0) {
          awaitedKey = stay[0]!.toast.id;
          return;
        }
      }
      goBack();
    };

    // Exits: as `createPresence`, for each toast.
    const nextFrame = (then: () => void) => {
      const view = root()?.ownerDocument.defaultView;
      if (view) afterFrame(view, () => ctx.batch(then));
      else then();
    };
    const finishExit = (key: string, exit: Exit) => {
      if (exits.get(key) !== exit) return;
      ctx.batch(() => {
        const finish = () => {
          if (exits.get(key) !== exit) return;
          exits.delete(key);
          tick();
        };
        rendered.set(rendered.get().filter((toast) => toast.id !== key));
        // The page is laid out without it before the pointer counts again.
        if (exit.holdsHover) nextFrame(() => nextFrame(finish));
        else finish();
      });
      if (lane) settleSeats(lane);
    };
    const startExit = (toast: AnyToast, order: number) => {
      swipes.release(toast.id);
      const element = toastElement(toast.id);
      const before = animationsBefore(element ?? null);
      const exit: Exit = {
        toast,
        order,
        holdsHover: hover.isHovered() && (element?.matches(':hover') ?? false),
      };
      exits.set(toast.id, exit);
      if (!element) return finishExit(toast.id, exit);
      // Read once the exiting attribute is written, which starts them.
      nextFrame(() => {
        if (exits.get(toast.id) !== exit) return;
        const animations = exitAnimations(element, before);
        if (animations.length === 0) return finishExit(toast.id, exit);
        void Promise.all(
          animations.map(({ finished }) => finished.catch(() => undefined)),
        ).then(() => finishExit(toast.id, exit));
      });
    };

    /** Shows what the queue has now (Showing toasts). */
    const refresh = () => {
      if (!lane) return;
      const { records } = lane;
      const shown = Array.from(records.values())
        .reverse()
        .slice(0, Math.max(0, props.maxVisible()));
      const orders = new Map(shown.map((each) => [each.toast.id, each.order]));
      for (const toast of rendered.get()) {
        const { id } = toast;
        if (orders.has(id) || exits.has(id)) continue;
        leaveToast(id, shown);
        const waiting = records.get(id);
        entering.delete(id);
        // One that has to wait leaves at once, and keeps its time.
        if (waiting) waiting.isShown = false;
        else startExit(toast, ordersShown.get(id) ?? 0);
      }
      for (const record of shown) {
        const { id } = record.toast;
        // Added again under the id of one that is closing.
        if (exits.delete(id)) swipes.forget(id);
        if (!record.isShown) entering.add(id);
        record.isShown = true;
      }
      ordersShown = orders;
      const list = [
        ...shown.map(({ toast, order }) => ({ toast, order })),
        ...[...exits.values()].filter((exit) =>
          rendered.get().includes(exit.toast),
        ),
      ]
        .sort((a, b) => b.order - a.order)
        .map(({ toast }) => toast);
      const current = rendered.get();
      if (
        list.length !== current.length ||
        list.some((toast, index) => toast !== current[index])
      ) {
        rendered.set(list.length > 0 ? list : NONE);
      }
      for (const { id } of shown.map((record) => record.toast)) {
        swipes.followTouch(id);
      }
      stack.update();
      tick();
      countDown();
      readSoon();
    };
    let ordersShown: ReadonlyMap<string, number> = new Map();

    // The queue, and this region's seat among those that show it.
    let leaveQueue: (() => void) | undefined;
    const joinQueue = () => {
      leaveQueue?.();
      leaveQueue = undefined;
      const element = root();
      const joined = laneOf(props.queue());
      if (!element || !joined) return;
      lane = joined;
      const unsubscribe = props.queue()!.subscribe(() => {
        if (place.get()) ctx.batch(refresh);
        settleSeats(joined);
      });
      const leaveSeat = takeSeat(joined, {
        element,
        isBusy: () => !isEmpty(),
        enter(next) {
          ctx.batch(() => {
            place.set(next);
            refresh();
            // An action still runs that was pressed in another region, which
            // closes its toast, or warns that it failed.
            for (const [id, { wait }] of joined.records) {
              if (!wait || pending.isPending(id)) continue;
              void pending.track(
                wait.catch(() => undefined),
                id,
              );
            }
          });
        },
        leave() {
          ctx.batch(() => {
            place.set(null);
            swipes.cancel();
            exits.clear();
            entering.clear();
            rendered.set(NONE);
            countdowns.run([]);
            tick();
          });
        },
        report(toast, change) {
          const reason = change.reason as ToastDismissReason;
          ctx.emit('dismiss', { id: toast.id, reason }, change);
        },
      });
      leaveQueue = () => {
        unsubscribe();
        leaveSeat();
        lane = undefined;
      };
    };
    partEffect(ctx, 'root', () => {
      joinQueue();
      return () => {
        leaveQueue?.();
        leaveQueue = undefined;
      };
    });
    ctx.watch(props.queue, joinQueue);
    ctx.watch(props.maxVisible, () => {
      if (place.get()) refresh();
    });
    ctx.effect(() => () => {
      clearTimeout(reading);
      reading = undefined;
      awaitedKey = null;
    });

    ctx.watch(rendered.get, (toasts) => {
      swipes.keep(toasts.map((toast) => toast.id));
      ctx.emit('toastsChange', toasts);
    });
    ctx.watch(props.swipeDirections, () => {
      for (const { id } of live()) swipes.followTouch(id);
    });
    ctx.watch(isPaused, countDown);
    ctx.watch(pending.keys, countDown);

    // A toast that rendered: its first two frames, so CSS can transition
    // from them, its text, and focus that waited for it.
    ctx.itemEffect('toast', (key) => {
      if (awaitedKey === key) {
        const back = returnTarget;
        awaitedKey = null;
        ctx.afterFlush(() => {
          const element = toastElement(key);
          if (element) focus(element);
          returnTarget = back;
        });
      }
      readSoon();
      swipes.followTouch(key);
      if (!entering.has(key)) return;
      nextFrame(() =>
        nextFrame(() => {
          if (entering.delete(key)) tick();
        }),
      );
    });

    // Its place in the stack, measured only while there is one.
    const measured = new Map<
      string,
      { readonly element: HTMLElement; stop?: (() => void) | undefined }
    >();
    ctx.itemEffect('toast', (key, element) => {
      const entry: { element: HTMLElement; stop?: (() => void) | undefined } = {
        element: element as HTMLElement,
      };
      measured.set(key, entry);
      if (props.isStacked()) entry.stop = stack.observe(key, entry.element);
      return () => {
        entry.stop?.();
        if (measured.get(key) === entry) measured.delete(key);
      };
    });
    ctx.watch(props.isStacked, (isStacked) => {
      for (const [key, entry] of measured) {
        entry.stop?.();
        entry.stop = isStacked ? stack.observe(key, entry.element) : undefined;
      }
      tick();
    });

    /** How many times it has started. */
    let starts = 0;
    /**
     * It stopped with toasts, and what had focus in it then: only for that task,
     * in which a move puts it back. One that comes back later takes no focus.
     */
    let stopped: {
      readonly starts: number;
      focused: HTMLElement | null;
    } | null = null;
    ctx.effect(() => {
      starts++;
      // One whose toasts have gone meanwhile has nothing to come back to.
      queueMicrotask(() => {
        stopped = null;
      });
    });

    // While it has toasts: in the top layer, live above every layer, and
    // following the window and the page.
    partEffect(
      ctx,
      'root',
      (element) => {
        const doc = element.ownerDocument;
        const view = doc.defaultView;
        if (!view || !element.isConnected) return;
        const isNative = supportsPopover(view);
        if (isNative) {
          // The element adapter attaches a part before the binder writes it.
          if (element.popover !== 'manual') element.popover = 'manual';
        }
        const isOnTop = () => !isNative || element.matches(':popover-open');
        const show = () => {
          if (!isOnTop()) element.showPopover();
        };
        // One that stopped comes back by the rules of a move (#762): a custom
        // element whose host is moved, a `<KeepAlive>`.
        const isBack = stopped !== null && stopped.starts !== starts;
        if (!isBack) show();
        const release = bindPersistentLayer(element);
        // Moved in the page, it is shown again, above what is open (#762).
        const kept = keepShown(element, {
          isOpen: () => !isEmpty(),
          isOnTop,
          show,
          // A toast gets back the focus it had, and nothing else takes it.
          focus: () => undefined,
        });
        if (isBack) kept.resume(stopped!.focused);

        let blurring: number | undefined;
        const followWindow = () => {
          const isBlurred =
            modalityTrackerFor(element)?.isWindowBlurred?.() ?? false;
          // Focus in a frame of this page is still on the page.
          isWindowBlurred.set(
            isBlurred && doc.activeElement?.localName !== 'iframe',
          );
        };
        // The frame has focus a task after the window lost it.
        const onBlur = () => {
          blurring = view.setTimeout(() => ctx.batch(followWindow));
        };
        const onFocus = () => {
          view.clearTimeout(blurring);
          ctx.batch(() => isWindowBlurred.set(false));
        };
        const onVisibility = () =>
          ctx.batch(() => isPageHidden.set(doc.visibilityState === 'hidden'));
        const onFocusOut = (event: FocusEvent) => {
          leftLast = event.composedPath()[0] as HTMLElement;
        };
        doc.addEventListener('focusout', onFocusOut, true);
        view.addEventListener('blur', onBlur);
        view.addEventListener('focus', onFocus);
        doc.addEventListener('visibilitychange', onVisibility);
        followWindow();
        onVisibility();
        return () => {
          view.clearTimeout(blurring);
          leftLast = null;
          doc.removeEventListener('focusout', onFocusOut, true);
          view.removeEventListener('blur', onBlur);
          view.removeEventListener('focus', onFocus);
          doc.removeEventListener('visibilitychange', onVisibility);
          const own = (stopped = { starts, focused: kept.stop(true) });
          if (own.focused) view.setTimeout(() => (own.focused = null));
          release();
          if (isNative && element.matches(':popover-open')) {
            element.hidePopover();
          }
        };
      },
      () => !isEmpty(),
    );

    // The shortcut (Keyboard), registered only while there is a toast to go
    // to: in a dialog, for the keys pressed in it. A dialog the page opened
    // itself doesn't host the announcer, so the region has it hosted.
    const reach = ctx.memo(
      () => [isEmpty() ? null : place.get(), props.shortcut()] as const,
      (current, shortcut) => current && { ...current, shortcut },
    );
    let unreach: (() => void) | undefined;
    const followReach = () => {
      unreach?.();
      unreach = undefined;
      const current = reach();
      if (!current) return;
      const { modal, isInert, shortcut } = current;
      const unhost = modal ? hostAnnouncer(modal) : undefined;
      const unregister =
        shortcut === null || isInert
          ? undefined
          : registerShortcut(
              shortcut,
              () =>
                ctx.batch(() => {
                  if (focusedInside()) return goBack();
                  const element = toastElement(live()[0]!.id);
                  const doc = current.seat.element.ownerDocument;
                  const active = deepActiveElement(doc);
                  if (!element) return;
                  returnTarget =
                    active === doc.body ? null : (active as HTMLElement | null);
                  focus(element);
                  cameByShortcut = true;
                }),
              {
                document: current.seat.element.ownerDocument,
                allowsInTextField: true,
                isEnabled: () => live().length > 0,
                description: props.regionLabel(),
                ...(modal ? { within: modal } : {}),
              },
            );
      unreach = () => {
        unregister?.();
        unhost?.();
      };
    };
    ctx.watch(reach, followReach);
    ctx.effect(() => {
      // Live regions as new as the first toast can lose it.
      prepareAnnouncer(root()?.ownerDocument);
      followReach();
      return () => {
        unreach?.();
        unreach = undefined;
      };
    });

    /** Leaving either end after the shortcut goes back (Keyboard). */
    const onTab = (keyEvent: KeyboardEvent) => {
      if (
        !cameByShortcut ||
        !returnTarget?.isConnected ||
        keyEvent.key !== 'Tab' ||
        keyEvent.defaultPrevented ||
        keyEvent.ctrlKey ||
        keyEvent.metaKey ||
        isComposing(keyEvent)
      ) {
        return;
      }
      const element = root();
      const end = keyEvent.shiftKey ? firstFocusable : lastFocusable;
      if (!element || end(element, { isTabbable: true }) !== focusedInside()) {
        return;
      }
      keyEvent.preventDefault();
      goBack();
    };
    const rootHandlers: DomHandlers = mergeHandlers(hover.handlers, {
      focusin(focusEvent) {
        const from = focusEvent.relatedTarget as HTMLElement | null;
        if (!from || root()?.contains(from)) return;
        // From inside a shadow root, `from` is only the host.
        returnTarget = containsDeep(from, leftLast) ? leftLast : from;
      },
      focusout(focusEvent) {
        const to = focusEvent.relatedTarget as Node | null;
        if (!to || root()?.contains(to)) return;
        returnTarget = null;
        cameByShortcut = false;
      },
      keydown: onTab,
    });

    /** Escape closes the toast it is pressed in (Keyboard). */
    const onEscape = (key: string, keyEvent: KeyboardEvent) => {
      const element = toastElement(key);
      if (
        keyEvent.key !== 'Escape' ||
        keyEvent.defaultPrevented ||
        keyEvent.repeat ||
        keyEvent.shiftKey ||
        keyEvent.ctrlKey ||
        keyEvent.altKey ||
        keyEvent.metaKey ||
        isComposing(keyEvent) ||
        !element ||
        !canDismiss(key)
      ) {
        return;
      }
      // A menu opened in the toast takes it first.
      const path = keyEvent.composedPath() as Element[];
      if (path.slice(0, path.indexOf(element)).some(isOpenLayer)) return;
      keyEvent.preventDefault();
      close(key, changeOf('escape', keyEvent, element));
    };
    const toastHandlers: DomItemHandlers = {
      pointerdown: (pointerEvent, key) =>
        swipes.onPointerDown(key, pointerEvent),
      keydown: (keyEvent, key) => onEscape(key, keyEvent),
      focusin(focusEvent, key) {
        const part = FOCUS_PARTS.find(
          (each) => itemOf(each, key) === focusEvent.target,
        );
        focusedPart.set(part ? nameOf(part, key) : null);
      },
      focusout: () => focusedPart.set(null),
    };
    // A region that starts again may have lost focus without hearing of it, as
    // it left the page (WebKit, Firefox) or as its popover closed. Asked once
    // the popover shows again: until then the element may seem to have it.
    for (const part of FOCUS_PARTS) {
      ctx.itemEffect(part, (key, element) => {
        if (focusedPart.get() !== nameOf(part, key)) return;
        ctx.afterFlush(() => {
          if (!holdsFocus(element as Element)) focusedPart.set(null);
        });
      });
    }

    const toastOf = (key: string) =>
      isLive(key) ? lane?.records.get(key)?.toast : undefined;
    const canDismiss = (key: string) => {
      const toast = toastOf(key);
      return toast !== undefined && toast.isDismissable !== false;
    };

    // Buttons (Buttons).
    const canRun = (key: string) =>
      toastOf(key)?.action !== undefined && !pending.isPending(key);
    /** Runs a toast's action, then closes it unless the action keeps it. */
    const runAction = (key: string, change: ChangeOptions): boolean => {
      const record = lane?.records.get(key);
      if (!lane || !record || !canRun(key)) return false;
      const from = lane;
      const report = createActionReport(change);
      const { source } = report.details;
      const finish = () => void from.close([key], { ...change, source });
      let returned: unknown;
      try {
        returned = record.toast.action!.onAction?.(
          report.details as Parameters<
            NonNullable<NonNullable<AnyToast['action']>['onAction']>
          >[0],
        );
      } catch (error) {
        // Throws as any callback does; waits it passed still end handled.
        report.finish()?.then(undefined, () => undefined);
        throw error;
      }
      const wait = report.finish(returned);
      if (!wait) {
        if (returned !== false) finish();
        return true;
      }
      let isKept = returned === false;
      const settled = wait.then((results) => {
        isKept ||= (results as readonly unknown[]).includes(false);
      });
      const current = from.records.get(key);
      if (current) current.wait = settled;
      void pending.track(settled, key)?.then((isDone) => {
        const latest = from.records.get(key);
        if (latest?.wait === settled) latest.wait = null;
        if (isDone && !isKept) finish();
      });
      return true;
    };
    /**
     * A native button's key press arrives as a click with no pointer: the
     * source is the keyboard's when a key was just pressed.
     */
    const pressChange = (
      reason: 'press' | 'close',
      pressEvent: PressEvent,
    ): ChangeOptions =>
      pressEvent.pointerType === 'virtual'
        ? changeOf(reason, undefined, pressEvent.target)
        : changeOf(reason, pressEvent, pressEvent.target);
    const presses = {
      toastAction: createPlainItemPress(ctx, {
        part: 'toastAction',
        element: (key) => itemOf('toastAction', key),
        isDisabled: (key) => !canRun(key),
        onPress: (key, pressEvent) => {
          runAction(key, pressChange('press', pressEvent));
        },
      }),
      toastClose: createPlainItemPress(ctx, {
        part: 'toastClose',
        element: (key) => itemOf('toastClose', key),
        isDisabled: (key) => !isLive(key),
        onPress: (key, pressEvent) => {
          close(key, pressChange('close', pressEvent));
        },
      }),
    };
    const hovers = {
      toastAction: createItemHover(ctx, {
        part: 'toastAction',
        element: (key) => itemOf('toastAction', key),
      }),
      toastClose: createItemHover(ctx, {
        part: 'toastClose',
        element: (key) => itemOf('toastClose', key),
      }),
    };
    const buttonHandlers = {
      toastAction: mergeHandlers(
        presses.toastAction.handlers,
        hovers.toastAction.handlers,
      ),
      toastClose: mergeHandlers(
        presses.toastClose.handlers,
        hovers.toastClose.handlers,
      ),
    };

    // There are only a few toasts, so every change writes them all again.
    const changes: readonly (() => unknown)[] = [
      ticks.get,
      isPaused,
      isExpanded,
      focusedPart.get,
      focusWithin.isFocusVisible,
      pending.keys,
    ];
    for (const read of changes) ctx.watchItems(read);

    if (isDevelopmentMode) {
      ctx.effect(() => {
        const timer = setTimeout(() => {
          if (!laneOf(props.queue())) {
            warn(
              'toast-region: it has no queue, so it shows nothing. Pass it ' +
                'the one your app adds toasts to: createToastQueue().',
            );
          } else if (!root()) {
            warn(
              'toast-region: it has no root part, so it shows nothing. ' +
                'Render it always, also while it is empty.',
            );
          }
        });
        return () => clearTimeout(timer);
      });
      let hasWarnedName = false;
      ctx.itemEffect('toast', (key, element) => {
        const timer = setTimeout(() => {
          if (
            hasWarnedName ||
            itemOf('toastTitle', key) ||
            (element as Element).hasAttribute('aria-label')
          ) {
            return;
          }
          hasWarnedName = true;
          warn(
            `toast-region: toast "${key}" has no toastTitle part, so it has ` +
              'no name. Put its message in one.',
          );
        });
        return () => clearTimeout(timer);
      });
      let hasWarnedInert = false;
      ctx.watch(
        () => !isEmpty() && place.get()?.isInert === true,
        (isInert) => {
          if (!isInert || hasWarnedInert) return;
          hasWarnedInert = true;
          warn(
            'toast-region: a toast waits under an open modal dialog, which ' +
              'makes the page inert. Render a region with the same queue ' +
              'inside the dialog too.',
          );
        },
      );
    }

    return {
      toasts: rendered.get,
      live,
      toastOf: (key: string) =>
        rendered.get().find((toast) => toast.id === key),
      isPaused,
      isExpanded,
      isExiting: (key: string) => exits.has(key),
      isEntering: (key: string) => entering.has(key),
      isPending: pending.isPending,
      swipeOf: swipes.of,
      placeOf: (key: string) => (props.isStacked() ? stack.of(key) : undefined),
      stackSize: () => (props.isStacked() ? stack.size() : undefined),
      isFocused: (part: string, key: string) =>
        focusedPart.get() === nameOf(part, key),
      isFocusVisible: focusWithin.isFocusVisible,
      isHovered: (part: ButtonPart, key: string) =>
        hovers[part].hoveredKey() === key,
      isPressed: (part: ButtonPart, key: string) =>
        presses[part].pressedKey() === key,
      isRendered: (part: string, key: string) => itemOf(part, key) !== null,
      isButton: (part: ButtonPart, key: string) => {
        const element = itemOf(part, key);
        return element === null || element.localName === 'button';
      },
      titleOf: (key: string) => {
        const title: unknown = toastOf(key)?.title;
        return (
          textOf(itemOf('toastTitle', key)) ||
          (typeof title === 'string' ? title : '')
        );
      },
      base: () => ctx.ids.root,
      rootHandlers,
      toastHandlers,
      buttonHandlers,
      canDismiss,
      canRun,
      /** Closes toasts a person may dismiss: the agent bridge's path. */
      dismiss: (keys: readonly string[], change: ChangeOptions): boolean =>
        keys.length > 0 &&
        keys.every(canDismiss) &&
        (lane?.close(keys, change) ?? false),
      /** Runs toasts' actions as a press does: the agent bridge's path. */
      press: (keys: readonly string[], change: ChangeOptions): boolean =>
        keys.length > 0 &&
        keys.every(canRun) &&
        keys.every((key) => runAction(key, change)),
    };
  },
  expose({ api }) {
    return {
      toasts: api.toasts(),
      isEmpty: api.toasts().length === 0,
      isPaused: api.isPaused(),
      isExpanded: api.isExpanded(),
    };
  },
  connect({ props, api }) {
    const isEmpty = api.toasts().length === 0;
    const shortcut = props.shortcut();
    const size = api.stackSize();
    const root: DomPartProps = {
      attrs: {
        popover: 'manual',
        // No empty landmark (ARIA and state attributes per state).
        role: isEmpty ? undefined : 'region',
        'aria-label': isEmpty ? undefined : props.regionLabel(),
        'aria-keyshortcuts':
          isEmpty || shortcut === null ? undefined : ariaKeyshortcuts(shortcut),
        'data-empty': flag(isEmpty),
        'data-expanded': flag(api.isExpanded()),
        'data-paused': flag(api.isPaused()),
        'data-stacked': flag(props.isStacked()),
      },
      style: {
        '--toast-front-height': size && `${size.front}px`,
        '--stack-height': size && `${size.all}px`,
      },
      on: api.rootHandlers,
    };
    return { root: root as PartProps };
  },
  connectItem({ props, api }, part, key) {
    const toast = api.toastOf(key);
    // No toast with its key: left alone.
    if (!toast) return { attrs: {} };
    const base = api.base();
    const id = itemId(base, part, key);
    const refer = (to: string) =>
      api.isRendered(to, key) ? itemId(base, to, key) : undefined;
    const common = { id, 'data-type': toast.type };
    const isFocused = api.isFocused(part, key);
    const focused = {
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocused && api.isFocusVisible()),
    };
    switch (part) {
      case 'toastTitle':
      case 'toastDescription':
        return { attrs: common };
      case 'toastAction':
      case 'toastClose': {
        const isPending = part === 'toastAction' && api.isPending(key);
        const title = refer('toastTitle');
        const button: DomItemPartProps = {
          attrs: {
            ...common,
            type: api.isButton(part, key) ? 'button' : undefined,
            tabindex: '0',
            ...(part === 'toastClose'
              ? {
                  'aria-label': props.closeLabel(),
                  // "Dismiss Saved": its own name, then the toast's.
                  'aria-labelledby': title && `${id} ${title}`,
                }
              : {
                  'aria-disabled': isPending ? 'true' : undefined,
                  'aria-busy': isPending ? 'true' : undefined,
                  'data-pending': flag(isPending),
                }),
            'data-hovered': flag(!isPending && api.isHovered(part, key)),
            'data-pressed': flag(api.isPressed(part, key)),
            ...focused,
          },
          on: api.buttonHandlers[part],
        };
        return button as ItemPartProps;
      }
    }
    const duration = durationOf(toast);
    const isExiting = api.isExiting(key);
    const swipe = api.swipeOf(key);
    const place = api.placeOf(key);
    const group: DomItemPartProps = {
      attrs: {
        ...common,
        role: 'group',
        tabindex: '0',
        'aria-labelledby': refer('toastTitle'),
        'aria-describedby': refer('toastDescription'),
        inert: flag(isExiting),
        'data-front': flag(api.live()[0]?.id === key),
        'data-entering': flag(api.isEntering(key)),
        'data-exiting': flag(isExiting),
        'data-expanded': flag(api.isExpanded()),
        'data-paused': flag(
          duration !== null && (api.isPaused() || api.isPending(key)),
        ),
        'data-swiping': flag(swipe?.isSwiping === true),
        'data-swipe': swipe?.direction,
        ...focused,
      },
      style: {
        '--toast-duration': duration === null ? undefined : `${duration}ms`,
        '--swipe-x': swipe && `${swipe.x}px`,
        '--swipe-y': swipe && `${swipe.y}px`,
        '--toast-index': place && `${place.index}`,
        '--toast-offset': place && `${place.offset}px`,
        '--toast-height':
          place?.height === undefined ? undefined : `${place.height}px`,
      },
      on: api.toastHandlers,
    };
    return group as ItemPartProps;
  },
  // The agent bridge's toast region (Agent bridge): listed only while it has
  // toasts, which are its items.
  agent: {
    isShown: (state) => !state.isEmpty,
    items: (api) =>
      api.live().map(({ id }) => ({ value: id, label: api.titleOf(id) })),
    isClosed: true,
    actions: {
      close: {
        args: ['items'],
        run: (api, [keys]) => api.dismiss(toKeys(keys), changeOf('action')),
        isShown: (api) => api.live().some(({ id }) => api.canDismiss(id)),
      },
      press: {
        args: ['items'],
        run: (api, [keys]) => api.press(toKeys(keys), changeOf('press')),
        isShown: (api) => api.live().some(({ id }) => api.canRun(id)),
      },
    },
  },
});
