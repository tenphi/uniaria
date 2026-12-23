/*
 * Portions adapted from UI SDK
 * (packages/core/src/components/resizable/resizable-handles.ts and
 * packages/core/src/foundation/platform/scrollbar.ts):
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
 * Where presses and hovers find resize handles (Splitter spec, Hit area and
 * cursor; owner, #362). A handle is often a line a pixel or two wide, so it
 * takes the presses around it too, and where a nested splitter's handle
 * meets its parent's, one press drags both. UI SDK's handles, with these
 * differences: the cursor yields to the consumer's CSS, what is laid over a
 * splitter with its markup in a panel keeps its presses, and copies of
 * UniAria on a page share the handles.
 *
 * - **The hit area** is the handle's box, widened to 10 CSS pixels across
 *   for a mouse or a pen and 24 for a touch, centered on it, and as far past
 *   its ends. What is inside the handle's element is on it, wherever it is.
 * - **A press** in it, heard on the window after the page's own handlers,
 *   goes to `onPress`: of the nearest handle, and of the nearest one that
 *   moves the other way, if it is in reach too. Left alone: a press the page
 *   prevented, any but the main button, a second touch, one on a scrollbar,
 *   and one on something else than the handle's own container, or laid over
 *   it: an open popover or dialog, or anything `position: fixed`.
 * - **The click after** a press beside the handle never reaches what is
 *   under it: it is stopped at the window, as the layer stack stops a press
 *   outside a popup. A double-click there goes to `onDoubleClick`.
 * - **A touch** beside the handle lands where the page can scroll, so its
 *   moves are prevented until it lifts.
 * - **Hover** follows a mouse or a pen. Over a frame the page hears no
 *   moves, so the hover ends there.
 * - **The cursor** of the handle hovered or pressed shows on the whole page,
 *   from a constructed style sheet in an anonymous layer, so any cursor the
 *   consumer sets outside a layer wins; `move` for two that cross, and none
 *   for a touch.
 *
 * One set of listeners and one style sheet serve every handle of a document,
 * kept on it under a `Symbol.for` key, and only while it has handles.
 */

import { modalityTrackerFor } from './modality';
import { supportsPopover } from './support';

const KEY = Symbol.for('@uniaria/resize-handles/v1');

/** How wide a hit area is at least, in CSS pixels. */
const REACH = { fine: 10, touch: 24 } as const;

export interface ResizeHandle {
  readonly element: HTMLElement;
  /** What the handle divides: a press only counts on something in it. */
  container(): Element | null;
  /** The way it moves, or `null` while it can't. */
  axis(): 'x' | 'y' | null;
  /** Its cursor now; at a limit, one that points the way it can go. */
  cursor(): string;
  /**
   * A press on the handle or beside it. `isNearest` is false for the farther
   * of two that cross: it leaves the focus to the other.
   */
  onPress(event: PointerEvent, isNearest: boolean): void;
  /** A double-click beside the handle; one on it is the handle's own. */
  onDoubleClick(event: MouseEvent): void;
  onHoverChange(isHovered: boolean): void;
}

export interface ResizeHandleRegistration {
  /** Its drag ended before its pointer lifted. */
  release(): void;
  /** Its cursor may have changed, or whether it can move. */
  refresh(): void;
  /** It is gone. */
  remove(): void;
}

/**
 * What a document's handles share. Its shape is the contract between copies
 * of UniAria, so changing it needs a new key.
 */
interface ResizeHandles {
  add(handle: ResizeHandle): ResizeHandleRegistration;
}

type HandleDocument = Document & { [KEY]?: ResizeHandles };

/** Makes a handle findable by presses and hovers near it. */
export function bindResizeHandle(
  handle: ResizeHandle,
): ResizeHandleRegistration {
  const doc = handle.element.ownerDocument as HandleDocument;
  return (doc[KEY] ??= createResizeHandles(doc)).add(handle);
}

/** What the pointer is on, inside a shadow root too. */
function targetOf(event: Event): Element | null {
  const target = (event.composedPath()[0] ?? event.target) as Element | null;
  // The document itself, as for a move past the window's edge.
  return target?.localName ? target : null;
}

/** The element and those around it, out of shadow roots too. */
function pathOf(from: Element | null): Element[] {
  const path: Element[] = [];
  for (let element = from; element;) {
    path.push(element);
    element =
      element.assignedSlot ??
      element.parentElement ??
      (element.getRootNode() as Partial<ShadowRoot>).host ??
      null;
  }
  return path;
}

/** The deepest element at a point. */
function elementAt(doc: Document, x: number, y: number): Element | null {
  let element = doc.elementFromPoint(x, y);
  while (element?.shadowRoot) {
    const inner = element.shadowRoot.elementFromPoint(x, y);
    if (!inner || inner === element) break;
    element = inner;
  }
  return element;
}

/** Whether an element is laid over the page around it, rather than in it. */
function isOverlay(element: Element): boolean {
  return (
    (element.localName === 'dialog' && element.hasAttribute('open')) ||
    (supportsPopover(element.ownerDocument.defaultView!) &&
      element.matches(':popover-open')) ||
    getComputedStyle(element).position === 'fixed'
  );
}

/** Whether a point on `element` is on its scrollbar, not on its content. */
function isOnScrollbar(element: Element, x: number, y: number): boolean {
  const { clientLeft, clientTop, clientWidth, clientHeight } = element;
  // The page's own is outside its root element.
  if (element === element.ownerDocument.documentElement) {
    return x >= clientWidth || y >= clientHeight;
  }
  if (clientWidth === 0 && clientHeight === 0) return false;
  const box = element.getBoundingClientRect();
  const left = x - box.left;
  const top = y - box.top;
  // Right to left, `clientLeft` counts a scrollbar on the left as well.
  if (
    left >= clientLeft &&
    left < clientLeft + clientWidth &&
    top >= clientTop &&
    top < clientTop + clientHeight
  ) {
    return false;
  }
  const style = getComputedStyle(element);
  return (
    left >= parseFloat(style.borderLeftWidth) &&
    left < box.width - parseFloat(style.borderRightWidth) &&
    top >= parseFloat(style.borderTopWidth) &&
    top < box.height - parseFloat(style.borderBottomWidth)
  );
}

interface Hit {
  readonly handle: ResizeHandle;
  readonly axis: 'x' | 'y';
  readonly distance: number;
}

interface Found {
  readonly list: readonly ResizeHandle[];
  readonly isBeside: boolean;
}

const NOTHING: Found = { list: [], isBeside: false };

function createResizeHandles(doc: Document): ResizeHandles {
  const view = doc.defaultView! as Window & typeof globalThis;
  const handles = new Set<ResizeHandle>();
  let hovered: readonly ResizeHandle[] = [];
  /** The handles the pointer that is down drags. */
  let pressed: readonly ResizeHandle[] = [];
  let press: PointerEvent | null = null;
  /** Where that pointer was last. */
  let last: PointerEvent | null = null;
  let stopPress: (() => void) | null = null;
  let stopListening: (() => void) | null = null;
  /** Looks for what the pointer is on once a press is over. */
  let frame = 0;
  let stopTouch: (() => void) | null = null;

  /**
   * The handles at a point, `target` being what is there: the nearest, and
   * the nearest that crosses it. `isBeside` when the point is on neither.
   */
  const find = (
    target: Element | null,
    { clientX: x, clientY: y, pointerType }: PointerEvent,
  ): Found => {
    if (target?.localName === 'iframe') return NOTHING;
    const path = pathOf(target);
    // Without measuring, since most moves are nowhere near a splitter.
    if (![...handles].some((each) => path.includes(each.container()!))) {
      return NOTHING;
    }
    const reach = pointerType === 'touch' ? REACH.touch : REACH.fine;
    const hits: Hit[] = [];
    for (const handle of handles) {
      const axis = handle.axis();
      if (axis === null) continue;
      if (path.includes(handle.element)) {
        hits.push({ handle, axis, distance: 0 });
        continue;
      }
      const box = handle.element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      const thickness = axis === 'x' ? box.width : box.height;
      const beside = Math.max(0, (reach - thickness) / 2);
      const across = Math.max(box.left - x, 0, x - box.right);
      const along = Math.max(box.top - y, 0, y - box.bottom);
      if (across <= beside && along <= beside) {
        hits.push({ handle, axis, distance: Math.hypot(across, along) });
      }
    }
    if (hits.length === 0) return NOTHING;
    const overlay = path.findIndex(isOverlay);
    /** The point is on it, not on something laid over it. */
    const isOn = (element: Element | null) => {
      const index = path.indexOf(element!);
      return index !== -1 && (overlay === -1 || index <= overlay);
    };
    // Those whose container the point is on, and those nested in one: the
    // hit area of a nested handle goes past its own container's edge.
    const owners = [...handles]
      .map((handle) => handle.container())
      .filter(isOn);
    const near = hits
      .filter(({ handle }) => {
        const around = pathOf(handle.container());
        return owners.some((owner) => around.includes(owner!));
      })
      .sort((one, other) => one.distance - other.distance);
    const nearest = near[0];
    if (!nearest) return NOTHING;
    const crossing = near.find((hit) => hit.axis !== nearest.axis);
    const list = crossing
      ? [nearest.handle, crossing.handle]
      : [nearest.handle];
    const isBeside = !list.some(({ element }) => isOn(element));
    return isBeside && isOnScrollbar(target!, x, y)
      ? NOTHING
      : { list, isBeside };
  };

  // Writing the sheet styles the whole page again, so only a new cursor is.
  let sheet: CSSStyleSheet | null = null;
  let shownCursor = '';
  const showCursor = () => {
    const shown = pressed.length > 0 ? pressed : hovered;
    const cursor =
      shown.length === 0 || press?.pointerType === 'touch'
        ? ''
        : shown.length > 1
          ? 'move'
          : shown[0]!.cursor();
    if (cursor === shownCursor) return;
    shownCursor = cursor;
    if (cursor === '') {
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(
        (each) => each !== sheet,
      );
      sheet = null;
      return;
    }
    if (!sheet) {
      sheet = new view.CSSStyleSheet();
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    }
    sheet.replaceSync(`@layer{*,*::before,*::after{cursor:${cursor}}}`);
  };

  const setHovered = (next: readonly ResizeHandle[]) => {
    const previous = hovered;
    hovered = next;
    for (const handle of previous) {
      if (!next.includes(handle)) handle.onHoverChange(false);
    }
    for (const handle of next) {
      if (!previous.includes(handle)) handle.onHoverChange(true);
    }
    showCursor();
  };

  const endPress = () => {
    const end = last;
    stopPress?.();
    stopPress = null;
    press = last = null;
    pressed = [];
    showCursor();
    if (!end || end.pointerType === 'touch') return;
    // The handles move as the page draws, and the pointer was the handle's
    // while it was captured: what it is on now shows a frame later.
    frame = view.requestAnimationFrame(() => {
      setHovered(find(elementAt(doc, end.clientX, end.clientY), end).list);
    });
  };

  /**
   * Keeps the click a press beside a handle causes, and the double-click two
   * of them do, from what is under the pointer. They come right after the
   * release, in its task, also when Escape ended the drag before it.
   */
  const stopClicks = (
    { pointerId }: PointerEvent,
    list: readonly ResizeHandle[],
  ) => {
    const onClick = (event: MouseEvent) => {
      // The pointer's capture may have sent it to the handle already; and a
      // script's click, or a screen reader's, isn't the press's.
      const path = pathOf(targetOf(event));
      if (event.detail === 0) return;
      if (list.some(({ element }) => path.includes(element))) return;
      event.stopPropagation();
      event.preventDefault();
      if (event.type === 'dblclick') list[0]!.onDoubleClick(event);
    };
    let timeout = 0;
    const stop = () => {
      view.clearTimeout(timeout);
      for (const type of ends) view.removeEventListener(type, onEnd, true);
      view.removeEventListener('click', onClick, true);
      view.removeEventListener('dblclick', onClick, true);
    };
    const onEnd = (event: PointerEvent) => {
      // A new press has clicks of its own.
      if (event.type === 'pointerdown') stop();
      else if (event.pointerId === pointerId) timeout = view.setTimeout(stop);
    };
    const ends = ['pointerdown', 'pointerup', 'pointercancel'] as const;
    for (const type of ends) view.addEventListener(type, onEnd, true);
    view.addEventListener('click', onClick, true);
    view.addEventListener('dblclick', onClick, true);
  };

  /** Keeps a touch beside a handle from scrolling, and from clicking. */
  const holdTouch = () => {
    const onTouch = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
      if (event.type !== 'touchmove' && event.touches.length === 0) {
        stopTouch?.();
      }
    };
    const options = { capture: true, passive: false } as const;
    stopTouch = () => {
      stopTouch = null;
      doc.removeEventListener('touchmove', onTouch, options);
      doc.removeEventListener('touchend', onTouch, options);
      doc.removeEventListener('touchcancel', onTouch, options);
    };
    doc.addEventListener('touchmove', onTouch, options);
    doc.addEventListener('touchend', onTouch, options);
    doc.addEventListener('touchcancel', onTouch, options);
  };

  // Bubbling to the window, so the page's handlers come first, and those of
  // custom elements, which listen for their parts on the document.
  const onPointerDown = (event: PointerEvent) => {
    // The page misses the end of a touch whose target is removed.
    if (event.isPrimary) stopTouch?.();
    if (event.button !== 0 || event.defaultPrevented) return;
    if (!event.isPrimary && event.pointerType !== 'mouse') return;
    if (press) {
      // Another pointer leaves the drag alone, and one of the same kind is
      // a press whose release the page missed, as in `createDrag`.
      if (press.pointerType !== event.pointerType) return;
      endPress();
    }
    const { list, isBeside } = find(targetOf(event), event);
    if (list.length === 0) return;
    view.cancelAnimationFrame(frame);
    event.preventDefault();
    if (isBeside) {
      stopClicks(event, list);
      if (event.pointerType === 'touch') holdTouch();
    }
    press = last = event;
    pressed = list;
    const onEnd = (end: PointerEvent) => {
      if (end.pointerId !== event.pointerId) return;
      last = end;
      endPress();
    };
    doc.addEventListener('pointerup', onEnd);
    doc.addEventListener('pointercancel', onEnd);
    stopPress = () => {
      doc.removeEventListener('pointerup', onEnd);
      doc.removeEventListener('pointercancel', onEnd);
    };
    list.forEach((handle, index) => handle.onPress(event, index === 0));
    showCursor();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (press) {
      if (event.pointerId !== press.pointerId) return;
      last = event;
      // A mouse with no button down: the page missed its release.
      if (event.pointerType === 'mouse' && event.buttons === 0) endPress();
      return;
    }
    if (event.pointerType === 'touch' || event.buttons !== 0) return;
    // The mouse a touch stands in for hovers nothing.
    if (
      event.pointerType === 'mouse' &&
      modalityTrackerFor(doc.documentElement)?.isEmulatingMouse()
    ) {
      return;
    }
    const { list } = find(targetOf(event), event);
    view.cancelAnimationFrame(frame);
    if (list.length > 0 || hovered.length > 0) setHovered(list);
  };

  const onPointerLeave = () => {
    if (hovered.length > 0 && !press) setHovered([]);
  };
  // Entering a frame is the last the page hears of the pointer. Nothing else
  // is read from it: as a pointer is captured, WebKit sends one that says no
  // button is down.
  const onPointerOver = (event: PointerEvent) => {
    if (targetOf(event)?.localName === 'iframe') onPointerLeave();
  };

  const listen = () => {
    const root = doc.documentElement;
    view.addEventListener('pointerdown', onPointerDown);
    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('pointerover', onPointerOver, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave);
    return () => {
      view.removeEventListener('pointerdown', onPointerDown);
      doc.removeEventListener('pointermove', onPointerMove);
      doc.removeEventListener('pointerover', onPointerOver);
      root.removeEventListener('pointerleave', onPointerLeave);
    };
  };

  return {
    add(handle) {
      handles.add(handle);
      stopListening ??= listen();
      const release = () => {
        if (!pressed.includes(handle)) return;
        pressed = pressed.filter((each) => each !== handle);
        if (pressed.length === 0) endPress();
        else showCursor();
      };
      return {
        release,
        refresh() {
          if (hovered.includes(handle) && handle.axis() === null) {
            setHovered(hovered.filter((each) => each !== handle));
          } else if (pressed.includes(handle) || hovered.includes(handle)) {
            showCursor();
          }
        },
        remove() {
          handles.delete(handle);
          release();
          if (hovered.includes(handle)) {
            setHovered(hovered.filter((each) => each !== handle));
          }
          if (handles.size > 0) return;
          view.cancelAnimationFrame(frame);
          stopListening?.();
          stopListening = null;
        },
      };
    },
  };
}
