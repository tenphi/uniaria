/*
 * Portions adapted from React Spectrum (useHover.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Hover for one part, and for every item of a collection, modelled on React
 * Aria's `useHover`
 * (`references/react-spectrum/packages/react-aria/src/interactions/useHover.ts`).
 *
 * - Starts on pointer enter for mouse and pen only: touch has no hover.
 * - Ignores the mouse enter iOS emulates after a tap (within 500 ms of a
 *   touch pointer up, from the shared modality tracker).
 * - Never starts while disabled, and ends when the part becomes disabled or
 *   the instance stops.
 * - Checks containment rather than the exact target: React hands over the
 *   native `pointerover` and `pointerout` behind its enter and leave events.
 *   When the pointer moves between two React elements, React builds both
 *   from the one `pointerout`, so the entered node is its `relatedTarget`.
 * - While hovered, a document `pointerover` that lands outside the part ends
 *   hover too: a part that is removed or shrinks under a still pointer gets
 *   no `pointerleave`.
 *
 * `createItemHover` hovers one item at a time. An item removed under a still
 * pointer stops being hovered as its element detaches.
 */

import { modalityTrackerFor } from './modality';
import type {
  DomHandlers,
  DomItemHandlers,
  DomKeyedPartProps,
  InteractionContext,
  ItemInteractionContext,
} from './types';
import { elementEffect, followItems, partElement } from './types';

export interface HoverOptions {
  /**
   * The hoverable part, or a function naming it now: Button's frame while
   * one is rendered, else its root (items spec, Extras).
   */
  readonly part: string | (() => string);
  isDisabled(): boolean;
}

export interface Hover {
  isHovered(): boolean;
  /** Handlers for the hoverable part. */
  readonly handlers: DomHandlers;
  /**
   * Handlers for one of the parts `part` may name, which act only while it
   * names that one. A part gets its handlers on every render: React binds
   * only the events of its first.
   */
  handlersFor(part: string): DomHandlers;
}

export interface ItemHoverOptions {
  /** The item part hovered. */
  readonly part: string;
  /** The element of an item, from its key; the part's, unless you say so. */
  element?(key: string): HTMLElement | null;
  isDisabled?(key: string): boolean;
  /**
   * The items' presses, if any: one that started on an item holds the
   * pointer until it ends, so what it crosses takes no hover.
   */
  readonly presses?: readonly { activeKey(): string | null }[];
}

export interface ItemHover {
  /** The item under a mouse or a pen, or `null`. */
  hoveredKey(): string | null;
  /**
   * Whether a pointer event on an item may hover it: a mouse or a pen, not
   * touch or the mouse iOS emulates after it, on an enabled item, with no
   * press holding the pointer. For a handler of your own, such as focus that
   * follows the pointer.
   */
  canHover(key: string, event: PointerEvent): boolean;
  /** Hovers an item, or none. */
  setHovered(key: string | null): void;
  /** Handlers for the item part, the same for every item. */
  readonly handlers: DomItemHandlers;
  /** An item's part props: the handlers, and `data-hovered` while hovered. */
  itemProps(key: string): DomKeyedPartProps;
}

/** Touch has no hover, and iOS follows a tap with a mouse that isn't there. */
function isHoverPointer(event: PointerEvent, element: Element): boolean {
  if (event.pointerType === 'touch') return false;
  return !(
    event.pointerType === 'mouse' &&
    modalityTrackerFor(element)?.isEmulatingMouse()
  );
}

/** The node the pointer entered (see the module notes on React). */
function enteredNode(event: PointerEvent): Node | null {
  return (
    event.type === 'pointerout' ? event.relatedTarget : event.target
  ) as Node | null;
}

export function createHover(
  ctx: InteractionContext,
  options: HoverOptions,
): Hover {
  const isHovered = ctx.state(false);
  let stopTracking: (() => void) | undefined;
  const currentPart = () =>
    typeof options.part === 'string' ? options.part : options.part();
  const hoverable = () => partElement(ctx, currentPart());

  const end = () => {
    stopTracking?.();
    stopTracking = undefined;
    isHovered.set(false);
  };

  const start = (event: PointerEvent) => {
    const element = hoverable();
    if (
      !element?.contains(enteredNode(event)) ||
      isHovered.get() ||
      options.isDisabled() ||
      !isHoverPointer(event, element)
    ) {
      return;
    }
    isHovered.set(true);
    const document = element.ownerDocument;
    const onPointerOver = (over: PointerEvent) => {
      if (!element.contains(over.target as Node | null)) ctx.batch(end);
    };
    document.addEventListener('pointerover', onPointerOver, true);
    stopTracking = () =>
      document.removeEventListener('pointerover', onPointerOver, true);
  };

  ctx.watch(options.isDisabled, (isDisabled) => {
    if (isDisabled) end();
  });
  elementEffect(ctx, hoverable, (element) => {
    // Started early, so it has seen the tap before iOS's emulated mouse
    // enter.
    modalityTrackerFor(element);
    // Also for another hoverable part, such as a frame rendered later: hover
    // starts over again there.
    return end;
  });

  // React passes the native pointerover and pointerout behind its enter
  // and leave events, so the target may be a descendant.
  const leave = (event: PointerEvent) => {
    const element = hoverable();
    if (element?.contains(event.target as Node | null)) end();
  };

  return {
    isHovered: () => isHovered.get(),
    handlers: { pointerenter: start, pointerleave: leave },
    handlersFor: (part) => ({
      pointerenter(event) {
        if (currentPart() === part) start(event);
      },
      pointerleave(event) {
        if (currentPart() === part) leave(event);
      },
    }),
  };
}

/**
 * Hover for the items of a collection, one at a time, by the item's key.
 * The items it changes are written again by themselves.
 */
export function createItemHover(
  ctx: ItemInteractionContext,
  options: ItemHoverOptions,
): ItemHover {
  const hovered = ctx.state<string | null>(null);
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const elementOf = (key: string) =>
    options.element
      ? options.element(key)
      : (ctx.itemElement(options.part, key) as HTMLElement | null);
  const leave = (key: string) => {
    if (hovered.get() === key) hovered.set(null);
  };
  const canHover = (key: string, event: PointerEvent) => {
    const element = elementOf(key);
    if (!element || isDisabled(key) || !isHoverPointer(event, element)) {
      return false;
    }
    return (options.presses ?? []).every(
      (press) => (press.activeKey() ?? key) === key,
    );
  };

  // A mouse that rests on an item gets no pointerleave from a tap elsewhere
  // (a laptop with both). Only a touch: a mouse that goes on tells by itself.
  let stopTracking: (() => void) | undefined;
  const track = (key: string | null) => {
    stopTracking?.();
    stopTracking = undefined;
    const element = key === null ? null : elementOf(key);
    if (!element) return;
    const document = element.ownerDocument;
    const onPointerOver = (over: PointerEvent) => {
      if (over.pointerType !== 'touch') return;
      if (element.contains(over.target as Node | null)) return;
      ctx.batch(() => hovered.set(null));
    };
    document.addEventListener('pointerover', onPointerOver, true);
    stopTracking = () =>
      document.removeEventListener('pointerover', onPointerOver, true);
  };
  ctx.watch(hovered.get, track);
  ctx.effect(() => () => stopTracking?.());

  followItems(ctx, hovered.get);
  ctx.watch(
    () => {
      const key = hovered.get();
      return key !== null && isDisabled(key);
    },
    (isOn) => {
      if (isOn) hovered.set(null);
    },
  );
  ctx.itemEffect(options.part, (key, element) => {
    // Started early, as `createHover` does.
    modalityTrackerFor(element as Element);
    // An item that unmounts under a resting pointer gets no pointerleave.
    return () => leave(key);
  });

  const handlers: DomItemHandlers = {
    pointerenter(event, key) {
      if (canHover(key, event)) hovered.set(key);
    },
    pointerleave: (_event, key) => leave(key),
  };
  return {
    hoveredKey: hovered.get,
    canHover,
    setHovered: (key) => hovered.set(key),
    handlers,
    itemProps: (key) => ({
      key,
      attrs: { 'data-hovered': hovered.get() === key ? '' : undefined },
      on: handlers,
    }),
  };
}
