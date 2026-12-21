/**
 * Toolbar, from the approved spec (`./spec.md`): a `role="toolbar"` root
 * around controls of any kind, with one tab stop and the arrow keys between
 * the controls.
 *
 * A focus manager on the root, as React Aria's `useToolbar` is, not roving
 * `tabindex` (Resolved questions 1): the controls are other components that
 * write their own `tabindex`, so it writes nothing on them, and the one tab
 * stop comes from where Tab goes.
 *
 * - The controls are the elements Tab would reach inside the root, in
 *   document order (`focusableWalker` with `isTabbable`), leaving out those
 *   inside an overlay in its markup: a popover, a dialog, a layer open in
 *   place. A natively disabled control is skipped; one disabled with
 *   `aria-disabled` stays.
 * - The keys run on the root in the bubble phase, after the control's own,
 *   and never stop propagation: a key the control prevented, a key from
 *   inside an overlay, a key an IME composition owns and the arrows across
 *   the orientation stay the control's. The arrows of the orientation
 *   (swapped right to left), Home and End move focus, wrapping with
 *   `shouldFocusWrap`; Shift and Ctrl (Alt on Apple devices) move as the
 *   plain key, combinations the page keeps move nothing
 *   (`navigationIntentOf`).
 * - Text fields keep the keys that move their caret, as UI SDK's toolbar
 *   does (`fieldKeepsKey`, Resolved questions 6): Left and Right leave only
 *   from the end they point at with nothing selected, Home and End always
 *   stay, Up and Down stay with a textarea, a number input and a select,
 *   and any key with a modifier stays. The field focus moves into gets its
 *   caret at the end the move pointed to, so the same arrow again moves on.
 *   Native range and radio inputs keep their arrows, as in
 *   `createRovingFocus`.
 * - Tab and Shift+Tab move focus to the last or first control first, so
 *   the browser's own Tab leaves from the end, unprevented: a focus scope
 *   around the toolbar still sees it.
 * - Focus a Tab brings in from outside moves to the control focused last,
 *   if it can still take focus, else the first not `aria-disabled`, else
 *   the first. A Tab's focus comes in the task of its `keydown`, which the
 *   modality tracker reports. A Tab inside a frame or in the browser's own
 *   controls fires its `keydown` where the page never sees it, so focus the
 *   window gets back with no input on the page counts as a Tab's too
 *   (`isFocusFromOutside()`, #439), a screen reader's moving out of a frame
 *   included, since nothing tells the two apart. A pointer's, a script's or
 *   a screen reader's focus otherwise stays where it lands. The control
 *   focused last is the one focus left the toolbar from, by any means;
 *   focus passing an end on its way out doesn't count.
 * - When the focused control leaves the page or stops taking focus, focus
 *   moves to the control after it, else the one before, as
 *   `createRovingFocus` does for its items. The controls are DOM, not data,
 *   so a mutation observer on the root watches while a control has focus.
 *   Focus that left for the page (a click on its text) stays there.
 * - Moving focus doesn't let the browser scroll, then brings the control
 *   just into view, as `createRovingFocus` does.
 * - Inside another toolbar (the inherited `toolbar` link), the root is a
 *   `group` and handles nothing: the outer toolbar's keys reach its
 *   controls.
 */

import { arrowDirection } from '../../collections';
import {
  focusableWalker,
  isComposing,
  isFocusable,
  isRtl,
  isTextEntry,
  modalityTrackerFor,
  navigationIntentOf,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import { isOpenLayer } from '../../dom/layers';
import { defineBehavior, prop } from '../../runtime';

import type { ToolbarLinkApi, ToolbarOrientation } from './link';
import { toolbarLink } from './link';

/** An overlay's own element, whose controls aren't the toolbar's. */
const OVERLAY = '[popover], dialog';

/** Whether `node` sits inside an overlay in `root`'s markup, open or not. */
function isInOverlay(node: Node, root: Element): boolean {
  for (
    let element: Element | null =
      node.nodeType === 1 ? (node as Element) : node.parentElement;
    element && element !== root;
    element = element.parentElement
  ) {
    if (element.matches(OVERLAY) || isOpenLayer(element)) return true;
  }
  return false;
}

/** The controls inside `root`, in document order. */
function controlsOf(root: HTMLElement): HTMLElement[] {
  const walker = focusableWalker(root, {
    isTabbable: true,
    accept: (element) => !isInOverlay(element, root),
  });
  const controls: HTMLElement[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    controls.push(node as HTMLElement);
  }
  return controls;
}

/** A native input whose arrows change its value: a range, a radio. */
function takesArrows(element: Element, key: string): boolean {
  if (element.localName !== 'input') return false;
  const { type } = element as HTMLInputElement;
  if (type === 'range') return key !== 'Tab';
  return type === 'radio' && key.startsWith('Arrow');
}

/**
 * Whether a text field keeps a key for its caret (UI SDK's
 * `fieldKeepsKey`): Left and Right leave only from the end they point at
 * with nothing selected, Home and End never, Up and Down only fields that
 * use them. A field with no caret to read, like a native number input,
 * lets Left and Right go.
 */
function fieldKeeps(element: Element, event: KeyboardEvent): boolean {
  if (!isTextEntry(element)) return false;
  if ((element as HTMLElement).isContentEditable) return true;
  // Shift selects, Ctrl and Alt move by words: editing, not leaving.
  if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) {
    return true;
  }
  const { key } = event;
  if (key === 'Home' || key === 'End') return true;
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    return (
      element.localName === 'textarea' ||
      element.localName === 'select' ||
      (element as HTMLInputElement).type === 'number'
    );
  }
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return false;
  if (element.localName === 'select') return false;
  const field = element as HTMLInputElement | HTMLTextAreaElement;
  const { selectionStart: start, selectionEnd: end } = field;
  if (start === null || end === null) return false;
  if (start !== end) return true;
  const isBackward = key === (isRtl(element) ? 'ArrowRight' : 'ArrowLeft');
  return isBackward ? start > 0 : end < field.value.length;
}

/**
 * Puts the caret of a text field focus moved into at the end the move
 * pointed to, so the same arrow again moves on (UI SDK's `placeCaret`).
 */
function placeCaret(element: HTMLElement, isForward: boolean): void {
  const field = element as HTMLInputElement | HTMLTextAreaElement;
  if (
    (element.localName !== 'input' && element.localName !== 'textarea') ||
    field.selectionStart === null
  ) {
    return;
  }
  const at = isForward ? field.value.length : 0;
  field.setSelectionRange(at, at);
}

/** Focuses `element` without the browser's scroll, then just into view. */
function focusOn(element: HTMLElement): boolean {
  element.focus({ preventScroll: true });
  // `:focus` holds inside a shadow root too, where the document's
  // `activeElement` is the host.
  if (!element.matches(':focus')) return false;
  element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
}

const isAriaDisabled = (element: Element) =>
  element.getAttribute('aria-disabled') === 'true';

export const toolbar = defineBehavior({
  name: 'toolbar',
  parts: ['root'],
  props: {
    orientation: prop<ToolbarOrientation>('horizontal'),
    shouldFocusWrap: prop(true),
  },
  links: [toolbarLink],
  provides: [toolbarLink],
  actions: ['focus'],
  setup(ctx) {
    const { props } = ctx;

    /** Anything but `vertical` is `horizontal`, as an attribute may be any text. */
    const orientation = (): ToolbarOrientation =>
      props.orientation() === 'vertical' ? 'vertical' : 'horizontal';
    /** Inside another toolbar, which handles the keys. */
    const isNested = () => ctx.link(toolbarLink) !== undefined;
    const rootOf = () => partElement(ctx, 'root');

    // Nothing renders these, so they aren't state.
    /** The control that had focus last while focus was inside. */
    let current: HTMLElement | null = null;
    /** The control focus left the toolbar from. */
    let remembered: HTMLElement | null = null;
    /** Focus passes an end on its way out: it isn't the one focused last. */
    let isLeaving = false;
    /**
     * A Tab's `keydown` arrived in this task: the focus that comes before
     * the next task is the Tab's. The last input alone can't say, since a
     * Tab that leaves the page takes its `keyup` with it.
     */
    let isTabPending = false;

    // Started before any input, so it knows a Tab's focus from the start.
    partEffect(
      ctx,
      'root',
      (root) => {
        const view = root.ownerDocument.defaultView;
        let timer: number | undefined;
        const unsubscribe = modalityTrackerFor(root)?.subscribe((_, event) => {
          isTabPending =
            event?.type === 'keydown' && (event as KeyboardEvent).key === 'Tab';
          if (!isTabPending || !view) return;
          view.clearTimeout(timer);
          timer = view.setTimeout(() => {
            isTabPending = false;
          });
        });
        return () => {
          unsubscribe?.();
          view?.clearTimeout(timer);
          isTabPending = false;
        };
      },
      () => !isNested(),
    );

    /**
     * Where focus enters: the control focused last, if it can still take
     * focus, else the first not `aria-disabled`, else the first.
     */
    const entryControl = (root: HTMLElement): HTMLElement | null => {
      if (
        remembered?.isConnected &&
        root.contains(remembered) &&
        isFocusable(remembered) &&
        !isInOverlay(remembered, root)
      ) {
        return remembered;
      }
      const controls = controlsOf(root);
      return (
        controls.find((control) => !isAriaDisabled(control)) ??
        controls[0] ??
        null
      );
    };

    // Recovery: the control with focus, the controls around it when it got
    // it, and the observer that sees it leave.
    let watched: HTMLElement | null = null;
    let order: HTMLElement[] = [];
    let observer: MutationObserver | null = null;

    const stopWatching = () => {
      observer?.disconnect();
      observer = null;
      watched = null;
      order = [];
    };
    ctx.effect(() => stopWatching);

    /** After the mutations of a task: has the focused control left? */
    const check = () => {
      const root = rootOf();
      const element = watched;
      if (!root || !element) return stopWatching();
      const active = focusedElementIn(root);
      const isLost =
        !element.isConnected ||
        !root.contains(element) ||
        !isFocusable(element);
      if (!isLost) {
        if (active && !root.contains(active)) return stopWatching();
        order = controlsOf(root);
        return;
      }
      // Focus went somewhere else meanwhile, such as a dialog the removal
      // opened: it stays there.
      const doc = root.ownerDocument;
      if (
        active &&
        active !== element &&
        active !== doc.body &&
        active !== doc.documentElement
      ) {
        if (!root.contains(active)) stopWatching();
        return;
      }
      const index = order.indexOf(element);
      const isUsable = (control: HTMLElement | undefined) =>
        control !== undefined &&
        control !== element &&
        control.isConnected &&
        root.contains(control) &&
        isFocusable(control) &&
        !isInOverlay(control, root);
      const next =
        order.slice(index + 1).find(isUsable) ??
        order.slice(0, Math.max(index, 0)).reverse().find(isUsable);
      if (!next || !focusOn(next)) stopWatching();
    };

    /** A control took focus: remember it, and watch it leave. */
    const watch = (root: HTMLElement, element: HTMLElement) => {
      current = element;
      watched = element;
      order = controlsOf(root);
      if (observer) return;
      const View = root.ownerDocument.defaultView?.MutationObserver;
      if (!View) return;
      observer = new View(check);
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'disabled',
          'hidden',
          'inert',
          'tabindex',
          'style',
          'class',
        ],
      });
    };

    /**
     * Tab and Shift+Tab leave from the toolbar's last or first control:
     * focus goes there first, and the browser's own Tab goes on from it.
     */
    const leave = (root: HTMLElement, from: Element, isBackward: boolean) => {
      const controls = controlsOf(root);
      const edge = isBackward ? controls[0] : controls.at(-1);
      if (!edge || edge === from) return;
      // Forward, from inside the last control, the browser leaves on its own.
      if (!isBackward && edge.contains(from)) return;
      isLeaving = true;
      try {
        edge.focus({ preventScroll: true });
      } finally {
        isLeaving = false;
      }
    };

    /** The control a key moves to from `from`, `null` for none. */
    const stepFrom = (
      controls: readonly HTMLElement[],
      from: Element,
      direction: 1 | -1,
    ): HTMLElement | null => {
      const isWrapping = props.shouldFocusWrap();
      const count = controls.length;
      let index = controls.indexOf(from as HTMLElement);
      if (index === -1)
        index = controls.findIndex((each) => each.contains(from));
      if (index === -1) {
        // Between controls, like a focused element no Tab reaches.
        const after = controls.findIndex(
          (each) =>
            (from.compareDocumentPosition(each) &
              Node.DOCUMENT_POSITION_FOLLOWING) !==
            0,
        );
        if (direction > 0) {
          return after === -1
            ? isWrapping
              ? controls[0]!
              : null
            : controls[after]!;
        }
        const before = (after === -1 ? count : after) - 1;
        return before >= 0
          ? controls[before]!
          : isWrapping
            ? controls[count - 1]!
            : null;
      }
      const next = index + direction;
      if (next >= 0 && next < count) return controls[next]!;
      return isWrapping ? controls[(next + count) % count]! : null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const root = rootOf();
      if (!root || isNested() || event.defaultPrevented) return;
      if (isComposing(event)) return;
      const target = event.target as Element | null;
      // React delegates events from portals through the tree too.
      if (!target || target === root || !root.contains(target)) return;
      if (isInOverlay(target, root)) return;
      if (event.key === 'Tab') {
        if (!event.ctrlKey && !event.altKey && !event.metaKey) {
          leave(root, target, event.shiftKey);
        }
        return;
      }
      const isHome = event.key === 'Home';
      const isEnd = event.key === 'End';
      const direction = arrowDirection(event.key, {
        axis: orientation(),
        isRtl: isRtl(root),
      });
      if (direction === null && !isHome && !isEnd) return;
      if (!navigationIntentOf(event)) return;
      const origin =
        (event.composedPath?.()[0] as Element | undefined) ?? target;
      if (takesArrows(origin, event.key) || fieldKeeps(origin, event)) return;
      const controls = controlsOf(root);
      if (controls.length === 0) return;
      event.preventDefault();
      const next = isHome
        ? controls[0]!
        : isEnd
          ? controls[controls.length - 1]!
          : stepFrom(controls, target, direction!);
      if (!next || next === target) return;
      if (focusOn(next)) placeCaret(next, isEnd || direction === 1);
    };

    const onFocusIn = (event: FocusEvent) => {
      const root = rootOf();
      if (!root || isNested() || isLeaving) return;
      const target = event.target as HTMLElement | null;
      if (!target || target === root || !root.contains(target)) return;
      if (isInOverlay(target, root)) return;
      const from = event.relatedTarget as Node | null;
      // A Tab inside a frame, or in the browser's own controls, fires its
      // `keydown` where the page never sees it: the focus the window gets
      // back with it is the Tab's (#439).
      const focused =
        (event.composedPath?.()[0] as Element | undefined) ?? target;
      if (
        (!from || !root.contains(from)) &&
        (isTabPending ||
          modalityTrackerFor(root)?.isFocusFromOutside(focused) === true)
      ) {
        const entry = entryControl(root);
        // Its own `focusin` remembers it.
        if (entry && entry !== target && focusOn(entry)) return;
      }
      watch(root, target);
    };

    const onFocusOut = (event: FocusEvent) => {
      const root = rootOf();
      if (!root || isNested()) return;
      const target = event.target as Node | null;
      if (!target || !root.contains(target)) return;
      const next = event.relatedTarget as Node | null;
      if (next && root.contains(next)) return;
      // Focus left the toolbar: from the control focused last, or from an
      // overlay a control opened.
      if (current) remembered = current;
      // Gone elsewhere: nothing to recover.
      if (next) return stopWatching();
      // Gone nowhere, the control may have left the page or stopped taking
      // focus, which the observer sees. Else focus went to the page (a
      // click on its text, `blur()`), and a control leaving later mustn't
      // take it back. A window that loses focus keeps it on the control.
      const element = target as HTMLElement;
      queueMicrotask(() => {
        if (watched !== element) return;
        if (!element.isConnected || !isFocusable(element)) return;
        const active = focusedElementIn(root);
        if (active && root.contains(active)) return;
        stopWatching();
      });
    };

    const rootHandlers: DomPartProps['on'] = {
      keydown: onKeyDown,
      focusin: onFocusIn,
      focusout: onFocusOut,
    };

    // The `toolbar` link hands the components inside what `ToolbarLinkApi`
    // names.
    const api: ToolbarLinkApi & {
      rootHandlers(): DomPartProps['on'];
      focus(): void;
    } = {
      orientation,
      isNested,
      rootHandlers: () => rootHandlers,
      /**
       * Moves focus to the control focused last, else the first enabled
       * control, as a Tab in does: the public action. Focus already on a
       * control stays.
       */
      focus(): void {
        const root = rootOf();
        if (!root) return;
        const active = focusedElementIn(root);
        if (
          active &&
          active !== root &&
          root.contains(active) &&
          !isInOverlay(active, root)
        ) {
          return;
        }
        const entry = entryControl(root);
        if (entry) focusOn(entry);
      },
    };
    return api;
  },
  expose({ api }) {
    return {
      orientation: api.orientation(),
      isNested: api.isNested(),
    };
  },
  connect({ api }) {
    const orientation = api.orientation();
    return {
      root: {
        attrs: {
          role: api.isNested() ? 'group' : 'toolbar',
          'aria-orientation': orientation,
          'data-orientation': orientation,
        },
        // Always handed over, so an adapter that renders the handlers once
        // has them when a nested toolbar stops being one; they do nothing
        // while it is.
        on: api.rootHandlers(),
      },
    };
  },
  // The agent bridge lists a toolbar as it lists a dialog: its buttons, and
  // `press`, which clicks one by its text (agent bridge spec, Components).
  agent: {
    kind: 'toolbar',
  },
});
