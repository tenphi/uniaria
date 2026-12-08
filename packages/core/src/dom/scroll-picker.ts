/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/lists/scroll-picker.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * A wheel picker (issue #362), UI SDK's `bindScrollPicker`: a scrolling
 * listbox whose option at the center is its value, like the hour and minute
 * drums of a time picker. A standalone binding on the element that scrolls,
 * not a Listbox option, so it changes no component's API: the listbox keeps
 * one selected option, which screen readers and forms see as usual.
 *
 * - **Scrolling selects.** The wheel, a flick, the scrollbar and a mouse
 *   drag select the option at the center as it passes; at rest the list
 *   settles on the nearest enabled option. A drag turns snapping off while
 *   it lasts, coasts after a flick (`projectDistance`, a scroll view's
 *   deceleration), and the click its release causes is consumed, so it
 *   presses nothing.
 * - **Selecting scrolls.** When the list selects an option itself (a click,
 *   a key, code), the list glides there and selects nothing on the way.
 * - **Keys select.** Keyboard focus moving from one option to another
 *   centers it and selects it, so the value stays the option at the
 *   center: UniAria's Listbox moves only focus with the arrows, Home, End,
 *   the page keys and typeahead, and this makes them pick. Tab into the
 *   list goes on to the selected option, which the wheel may have moved
 *   since the option focused last. Focus from a pointer or a screen reader
 *   selects nothing: a click selects through the list.
 * - **Page Up and Page Down** go a page of options where the list doesn't
 *   handle them itself (a handler that prevents them first wins).
 * - **`--picker-offset`** on each option, its distance from the center in
 *   options, fractional while moving, for CSS to draw the wheel.
 * - **Reduced motion** jumps instead of gliding (`dom/motion.ts`).
 *
 * Beyond UI SDK: keys that move only focus select, and Tab goes on to the
 * value (above); a disabled or read-only listbox (`aria-disabled`,
 * `aria-readonly`) selects nothing, takes no drag and settles back on its
 * selected option; the center is the snapport's, inside the list's
 * `scroll-padding`, as snapping centers; a glide something cut short goes
 * on to its option once more, and a scroll away from where an instant one
 * of its own went, in the same frame, counts as a person's; the element
 * bound may be a box around the listbox (Listbox's `scroller` part); Page
 * keys reach a list in a shadow root; and a drag's click is consumed and
 * prevented (`dom/consumed-click.ts`), not stopped, since UniAria never
 * stops events outside the layer stack. `scrollend` isn't Baseline yet, so
 * rest is also 120 ms without a scroll, as in UI SDK.
 */

import { createVelocityTracker, projectDistance } from '../gesture/gesture';
import { consumeNextClick } from './consumed-click';
import { preventNextClick } from './drag';
import { isComposing } from './events';
import { isRtl } from './locale';
import { modalityTracker } from './modality';
import { prefersReducedMotion } from './motion';

/** No scroll for this long, with no finger down, is rest without `scrollend`. */
const REST_TIMEOUT = 120;

/** A scroll view's normal deceleration, for where a flick coasts to. */
const DECELERATION = 0.998;

/** How far a mouse moves before a press is a drag (UI SDK, `dom/drag.ts`). */
const DRAG_THRESHOLD = 3;

/** What `onSelect` hears with the option it brought to the center. */
export interface ScrollPickerSelectDetails {
  /** The option at the center. */
  readonly element: HTMLElement;
  /**
   * What brought it there: a `scroll`, a drag's pointer event, a Page Up or
   * Page Down `keydown`, or the `focusin` of focus a key moved.
   */
  readonly event?: Event;
}

/** Options of {@link bindScrollPicker}. */
export interface ScrollPickerOptions {
  /**
   * Which way the list scrolls; a horizontal list runs from the right in
   * right-to-left text. Defaults to the listbox's `aria-orientation`, else
   * vertical.
   */
  readonly orientation?: 'horizontal' | 'vertical';
  /**
   * Called when a scroll, a drag, a page key or a key moving focus brings
   * another enabled option to the center, with its index among all the
   * options, disabled ones included. Select it here. A click and the keys a
   * list selects with go through the list itself.
   */
  readonly onSelect?: (
    index: number,
    details: ScrollPickerSelectDetails,
  ) => void;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/**
 * Where `at` falls among the option `centers`, ascending, as a fractional
 * index: 2 at the third option's center, 2.5 halfway to the fourth. Past
 * either end it carries on at the spacing of the last two.
 */
export function pickerPosition(centers: readonly number[], at: number): number {
  const last = centers.length - 1;
  if (last < 1) return 0;
  let low = 0;
  let high = last - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (centers[middle]! <= at) low = middle;
    else high = middle - 1;
  }
  const span = centers[low + 1]! - centers[low]!;
  return span > 0 ? low + (at - centers[low]!) / span : low;
}

/**
 * The enabled index nearest `position`, a fractional index from
 * `pickerPosition`, or -1 when every option is disabled. A tie goes the way
 * the position leans.
 */
export function nearestEnabled(
  position: number,
  count: number,
  isDisabled: (index: number) => boolean,
): number {
  if (count < 1) return -1;
  const start = clamp(Math.round(position), 0, count - 1);
  const lean = position >= start ? 1 : -1;
  for (let distance = 0; distance < count; distance += 1) {
    const near = start + distance * lean;
    if (near >= 0 && near < count && !isDisabled(near)) return near;
    const far = start - distance * lean;
    if (far >= 0 && far < count && !isDisabled(far)) return far;
  }
  return -1;
}

const isDisabledOption = (element: Element): boolean =>
  element.getAttribute('aria-disabled') === 'true';

/**
 * Makes a scrolling listbox pick by scrolling, like a wheel: the option at
 * the center is its value (see the module notes). `scroller` is the element
 * that scrolls, the listbox or a box around it. Give it `scroll-snap-type`
 * and room at both ends for the first and last options to reach the center,
 * and its options `scroll-snap-align: center`. Returns a cleanup, which
 * removes `--picker-offset` and the styles a drag set.
 *
 * ```ts
 * const unbind = bindScrollPicker(list, {
 *   onSelect: (index) => (listbox.value = [hours[index].key]),
 * });
 * ```
 */
export function bindScrollPicker(
  scroller: HTMLElement,
  options: ScrollPickerOptions = {},
): () => void {
  const doc = scroller.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => undefined;
  const supportsScrollEnd = 'onscrollend' in scroller;
  const tracker = createVelocityTracker();
  const modality = modalityTracker(view);
  let isVertical = true;
  let isRightToLeft = false;
  let items: HTMLElement[] = [];
  let centers: number[] = [];
  let isSized = false;
  // `scroll-padding` at the start and the end of the axis.
  let paddingStart = 0;
  let paddingEnd = 0;
  let painted: string[] = [];
  let position = 0;
  // The option selected last, by the picker or the list.
  let selected = -1;
  // Where the picker is scrolling to itself, so its own scroll selects
  // nothing it passes.
  let target: number | null = null;
  // Whether it goes there smoothly: an instant scroll is there at once.
  let isGliding = false;
  // The option it goes to, and whether this is its second try.
  let targetIndex = -1;
  let isRetry = false;
  let isScrolling = false;
  let isTouching = false;
  let isRestMissed = false;
  let isMovingFocus = false;
  let isBound = true;
  let lastEvent: Event | undefined;
  let frame = 0;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let drag: {
    readonly id: number;
    readonly from: number;
    readonly scroll: number;
    isMoved: boolean;
  } | null = null;
  const observed = new Set<HTMLElement>();
  // The scroller's own inline values, put back after a drag, since a
  // framework doesn't write a style prop that didn't change.
  const overridden = new Map<string, readonly [string, string]>();

  const override = (name: string, value: string) => {
    if (!overridden.has(name)) {
      overridden.set(name, [
        scroller.style.getPropertyValue(name),
        scroller.style.getPropertyPriority(name),
      ]);
    }
    scroller.style.setProperty(name, value);
  };

  const restore = (name: string) => {
    const previous = overridden.get(name);
    if (!previous) return;
    overridden.delete(name);
    if (previous[0]) scroller.style.setProperty(name, ...previous);
    else scroller.style.removeProperty(name);
  };

  /** The listbox: the scroller, or the one inside it. */
  const listbox = (): Element =>
    scroller.matches('[role="listbox"]')
      ? scroller
      : (scroller.querySelector('[role="listbox"]') ?? scroller);

  /** A disabled or read-only list: nothing selects, it stays on its value. */
  const isLocked = () => {
    const list = listbox();
    return (
      list.getAttribute('aria-disabled') === 'true' ||
      list.getAttribute('aria-readonly') === 'true'
    );
  };

  const scroll = () =>
    isVertical
      ? scroller.scrollTop
      : isRightToLeft
        ? -scroller.scrollLeft
        : scroller.scrollLeft;
  const viewSize = () =>
    isVertical ? scroller.clientHeight : scroller.clientWidth;
  /** The center of the snapport, from the start of the view. */
  const middle = () =>
    paddingStart + (viewSize() - paddingStart - paddingEnd) / 2;
  const maxScroll = () =>
    isVertical
      ? scroller.scrollHeight - scroller.clientHeight
      : scroller.scrollWidth - scroller.clientWidth;
  const along = (event: PointerEvent) =>
    isVertical ? event.clientY : isRightToLeft ? -event.clientX : event.clientX;
  const isBusy = () => isScrolling || isTouching || drag?.isMoved === true;

  const writeScroll = (to: number, behavior: ScrollBehavior = 'instant') => {
    if (isVertical) scroller.scrollTo({ top: to, behavior });
    else scroller.scrollTo({ left: isRightToLeft ? -to : to, behavior });
  };

  const measure = () => {
    // Read each time: a custom element writes its ARIA once it connects.
    const orientation =
      options.orientation ?? listbox().getAttribute('aria-orientation');
    isVertical = orientation !== 'horizontal';
    isRightToLeft = !isVertical && isRtl(scroller);
    items = [...scroller.querySelectorAll<HTMLElement>('[role="option"]')];
    painted = [];
    const style = view.getComputedStyle(scroller);
    // A percentage stays one in the computed value: of the view's size.
    const padding = (side: string) => {
      const value = style.getPropertyValue(`scroll-padding-${side}`).trim();
      const amount = parseFloat(value) || 0;
      return value.endsWith('%') ? (amount * viewSize()) / 100 : amount;
    };
    [paddingStart, paddingEnd] = isVertical
      ? [padding('top'), padding('bottom')]
      : isRightToLeft
        ? [padding('right'), padding('left')]
        : [padding('left'), padding('right')];
    const box = scroller.getBoundingClientRect();
    const size = isVertical ? box.height : box.width;
    isSized = size > 0;
    // A transform around the list, like a popup's scale as it opens, scales
    // these boxes and not the scroll position, so the centers are scaled
    // back. The layout size is rounded: a size within that isn't scaled.
    const layout = isVertical ? scroller.offsetHeight : scroller.offsetWidth;
    const scale = isSized && Math.abs(layout - size) > 0.5 ? layout / size : 1;
    const at = scroll();
    centers = items.map((item) => {
      const rect = item.getBoundingClientRect();
      const offset = isVertical
        ? (rect.top + rect.height / 2 - box.top) * scale - scroller.clientTop
        : (rect.left + rect.width / 2 - box.left) * scale - scroller.clientLeft;
      return (isRightToLeft ? scroller.clientWidth - offset : offset) + at;
    });
    for (const item of items) {
      if (observed.has(item)) continue;
      observed.add(item);
      resizes?.observe(item);
    }
    for (const item of observed) {
      if (item.isConnected) continue;
      observed.delete(item);
      resizes?.unobserve(item);
    }
  };

  const paint = () => {
    frame = 0;
    const at = scroll() + middle();
    position = pickerPosition(centers, at);
    // Scroll positions round to whole pixels: within one is centered.
    const nearest = Math.round(position);
    if (Math.abs((centers[nearest] ?? Infinity) - at) < 1) position = nearest;
    items.forEach((item, index) => {
      const offset = String(Math.round((index - position) * 1000) / 1000);
      if (painted[index] === offset) return;
      painted[index] = offset;
      item.style.setProperty('--picker-offset', offset);
    });
  };

  const activeElement = () =>
    (scroller.getRootNode() as Document | ShadowRoot).activeElement;

  /** Focuses an option that can take focus, without following it. */
  const focusQuietly = (element: HTMLElement) => {
    if (!element.hasAttribute('tabindex')) return;
    isMovingFocus = true;
    try {
      element.focus({ preventScroll: true });
    } finally {
      isMovingFocus = false;
    }
  };

  /**
   * Moves roving focus along with the center, so the next key starts there
   * and nothing that reveals the focused option scrolls back to the old one.
   */
  const focusAlong = (element: HTMLElement) => {
    const active = activeElement();
    if (active && active !== element && items.includes(active as HTMLElement)) {
      focusQuietly(element);
    }
  };

  const select = (index: number, event?: Event) => {
    const element = items[index];
    if (!element || isLocked()) return;
    selected = index;
    options.onSelect?.(index, { element, ...(event ? { event } : {}) });
    focusAlong(element);
  };

  const arrive = () => {
    target = null;
    restore('scroll-snap-type');
  };

  const waitForRest = () => {
    clearTimeout(restTimer);
    if (!supportsScrollEnd || target !== null) {
      restTimer = setTimeout(onRest, REST_TIMEOUT);
    }
  };

  const centerOn = (index: number, shouldAnimate = true, isAgain = false) => {
    const center = centers[index];
    if (center === undefined) return arrive();
    const to = clamp(center - middle(), 0, maxScroll());
    if (Math.abs(to - scroll()) < 1) return arrive();
    target = to;
    targetIndex = index;
    isRetry = isAgain;
    isGliding = shouldAnimate && !prefersReducedMotion(scroller);
    writeScroll(to, isGliding ? 'smooth' : 'instant');
    waitForRest();
  };

  const selectedIndex = () =>
    items.findIndex((item) => item.getAttribute('aria-selected') === 'true');

  const follow = () => {
    paint();
    if (target !== null || !isScrolling || items.length === 0) return;
    const index = clamp(Math.round(position), 0, items.length - 1);
    if (index !== selected && !isDisabledOption(items[index]!)) {
      select(index, lastEvent);
    }
  };

  /** Ends on the enabled option nearest `at`, or, locked, on the value. */
  const settleAt = (at: number, event?: Event) => {
    if (isLocked()) {
      const index = selectedIndex();
      return index === -1 ? arrive() : centerOn(index);
    }
    const index = nearestEnabled(at, items.length, (each) =>
      isDisabledOption(items[each]!),
    );
    if (index === -1) return arrive();
    if (index !== selected) select(index, event);
    centerOn(index);
  };

  const onRest = () => {
    clearTimeout(restTimer);
    if (target !== null) {
      const isThere = Math.abs(scroll() - target) < 1;
      arrive();
      // Something cut the glide short, like a browser scrolling the option
      // focus went to into view, or a busy page missing frames: it goes on
      // to its option, once.
      if (!isThere && !isRetry && !isBusy()) centerOn(targetIndex, true, true);
      return;
    }
    if (!isScrolling || drag?.isMoved) return;
    // The browser's scroll can end before the page hears the finger lift.
    if (isTouching) {
      isRestMissed = true;
      return;
    }
    isScrolling = false;
    paint();
    settleAt(position, lastEvent);
  };

  const onScroll = (event: Event) => {
    // Bound while hidden, it measured nothing, and the list can scroll as
    // it shows, before its new size is observed.
    if (!isSized) return onResize();
    // Away from where an instant scroll of its own went: someone scrolled
    // since, in the same frame.
    if (target !== null && !isGliding && Math.abs(scroll() - target) >= 1) {
      target = null;
    }
    if (target !== null) {
      if (Math.abs(scroll() - target) < 1) arrive();
      else waitForRest();
    } else if (!drag?.isMoved) {
      isScrolling = true;
      lastEvent = event;
      waitForRest();
    }
    frame ||= view.requestAnimationFrame(follow);
  };

  // A smooth scroll the picker replaced ends on its way, so only one that
  // arrived counts; the timer catches one that never does.
  const onScrollEnd = () => {
    if (target === null || Math.abs(scroll() - target) < 1) onRest();
  };

  /** Someone took over from the picker's own scroll. */
  const interrupt = () => {
    target = null;
  };

  const onTouchStart = () => {
    isTouching = true;
    isRestMissed = false;
    interrupt();
  };

  const onTouchEnd = () => {
    isTouching = false;
    if (!isRestMissed) return;
    isRestMissed = false;
    onRest();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    const at = along(event);
    if (!drag.isMoved) {
      if (Math.abs(at - drag.from) < DRAG_THRESHOLD) return;
      drag.isMoved = true;
      isScrolling = true;
      // Snapping would pull each write back to an option.
      override('scroll-snap-type', 'none');
      override('user-select', 'none');
      doc.getSelection()?.removeAllRanges();
      try {
        scroller.setPointerCapture(event.pointerId);
      } catch {
        // A synthetic event has no active pointer to capture.
      }
    }
    tracker.add(event.timeStamp, at);
    lastEvent = event;
    writeScroll(drag.scroll - (at - drag.from));
  };

  const stopDrag = () => {
    doc.removeEventListener('pointermove', onPointerMove, true);
    doc.removeEventListener('pointerup', onPointerUp, true);
    doc.removeEventListener('pointercancel', onPointerUp, true);
  };

  function onPointerUp(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    const { isMoved } = drag;
    drag = null;
    stopDrag();
    if (!isMoved) return;
    restore('user-select');
    // WebKit sends the click to the option the drag started on.
    const stopConsuming = consumeNextClick(doc);
    setTimeout(stopConsuming);
    preventNextClick(doc);
    isScrolling = false;
    const velocity =
      event.type === 'pointercancel' ? 0 : tracker.velocity(event.timeStamp);
    const coast = clamp(
      scroll() - projectDistance(velocity, DECELERATION),
      0,
      maxScroll(),
    );
    settleAt(pickerPosition(centers, coast + middle()), event);
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || event.button !== 0 || drag) return;
    if (isLocked()) return;
    // A press on the scroller's own scrollbar drags the scrollbar.
    if (
      event.target === scroller &&
      (event.offsetX > scroller.clientWidth ||
        event.offsetY > scroller.clientHeight)
    ) {
      return;
    }
    interrupt();
    const from = along(event);
    drag = { id: event.pointerId, from, scroll: scroll(), isMoved: false };
    tracker.reset();
    tracker.add(event.timeStamp, from);
    doc.addEventListener('pointermove', onPointerMove, true);
    doc.addEventListener('pointerup', onPointerUp, true);
    doc.addEventListener('pointercancel', onPointerUp, true);
  };

  // Pressing an option would focus it, and the browser would scroll it into
  // view at once.
  const onMouseDown = (event: MouseEvent) => {
    if ((event.target as Element).closest?.('[role="option"]')) {
      event.preventDefault();
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const direction =
      event.key === 'PageDown' ? 1 : event.key === 'PageUp' ? -1 : 0;
    if (direction === 0 || event.defaultPrevented || isComposing(event)) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    // From inside a shadow root, the document hears its host as the target.
    if (!event.composedPath().includes(scroller)) return;
    if (items.length < 2 || isLocked()) return;
    event.preventDefault();
    const spacing =
      (centers[items.length - 1]! - centers[0]!) / (items.length - 1);
    const snapport = viewSize() - paddingStart - paddingEnd;
    const page =
      spacing > 0 ? Math.max(1, Math.round(snapport / spacing) - 1) : 1;
    const from = selected === -1 ? Math.round(position) : selected;
    settleAt(clamp(from + direction * page, 0, items.length - 1), event);
  };

  /**
   * Focus a key moved between options centers that option and selects it,
   * after the handler that moved it is done: a list scrolls the option it
   * focuses into view after that, which would cut the glide short.
   */
  const onFocusIn = (event: FocusEvent) => {
    if (isMovingFocus || modality.get() !== 'keyboard') return;
    const element = event.target as HTMLElement;
    if (!element.matches?.('[role="option"]')) return;
    const from = event.relatedTarget as Node | null;
    const isEntering = !from || !scroller.contains(from);
    queueMicrotask(() => {
      if (!isBound || activeElement() !== element) return;
      if (!items.includes(element)) measure();
      const index = items.indexOf(element);
      if (index === -1) return;
      if (isEntering || isLocked() || isDisabledOption(element)) {
        // Tab comes back to the option focused last, which the wheel may
        // have left since: focus goes on to the value. Locked, keys don't
        // move it either.
        const value = selectedIndex();
        const at = value === -1 ? index : value;
        if (at !== index) focusQuietly(items[at]!);
        return centerOn(at);
      }
      if (index !== selected) {
        if (element.getAttribute('aria-selected') === 'true') selected = index;
        else select(index, event);
      }
      centerOn(index);
    });
  };

  const onMutations = (records: MutationRecord[]) => {
    const isLayout = records.some(
      (record) =>
        record.type === 'childList' || record.attributeName !== 'aria-selected',
    );
    if (isLayout) {
      measure();
      paint();
    }
    const index = selectedIndex();
    if (index === -1 || index === selected || isBusy()) return;
    // A list whose options bind after it, like custom elements, starts
    // there at once.
    const shouldAnimate = selected !== -1;
    selected = index;
    focusAlong(items[index]!);
    centerOn(index, shouldAnimate);
  };

  function onResize() {
    measure();
    if (selected !== -1 && !isBusy() && target === null) {
      centerOn(selected, false);
    }
    paint();
  }

  const resizes =
    typeof view.ResizeObserver === 'function'
      ? new view.ResizeObserver(onResize)
      : undefined;
  const mutations = new view.MutationObserver(onMutations);

  measure();
  resizes?.observe(scroller);
  mutations.observe(scroller, {
    subtree: true,
    childList: true,
    attributeFilter: ['aria-selected', 'aria-orientation', 'role'],
  });
  selected = selectedIndex();
  if (selected !== -1) centerOn(selected, false);
  paint();

  scroller.addEventListener('scroll', onScroll, { passive: true });
  if (supportsScrollEnd) scroller.addEventListener('scrollend', onScrollEnd);
  scroller.addEventListener('wheel', interrupt, { passive: true });
  scroller.addEventListener('touchstart', onTouchStart, { passive: true });
  scroller.addEventListener('touchend', onTouchEnd, { passive: true });
  scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });
  scroller.addEventListener('pointerdown', onPointerDown);
  scroller.addEventListener('mousedown', onMouseDown);
  scroller.addEventListener('focusin', onFocusIn);
  // On the document, so the list's own handlers, a framework's delegated
  // ones included, run first and can take the key.
  doc.addEventListener('keydown', onKeyDown);

  return () => {
    isBound = false;
    scroller.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('scrollend', onScrollEnd);
    scroller.removeEventListener('wheel', interrupt);
    scroller.removeEventListener('touchstart', onTouchStart);
    scroller.removeEventListener('touchend', onTouchEnd);
    scroller.removeEventListener('touchcancel', onTouchEnd);
    scroller.removeEventListener('pointerdown', onPointerDown);
    scroller.removeEventListener('mousedown', onMouseDown);
    scroller.removeEventListener('focusin', onFocusIn);
    doc.removeEventListener('keydown', onKeyDown);
    stopDrag();
    drag = null;
    resizes?.disconnect();
    mutations.disconnect();
    view.cancelAnimationFrame(frame);
    clearTimeout(restTimer);
    restore('user-select');
    arrive();
    for (const item of items) item.style.removeProperty('--picker-offset');
  };
}
