/*
 * Portions adapted from React Spectrum (usePress.ts, isVirtualEvent.ts):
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
 * Press: one `press` event for mouse, pen, keyboard and screen-reader clicks
 * (Button spec → Keyboard, Pointer and touch). Modelled on React Aria's
 * `usePress` (`references/react-spectrum/packages/react-aria/src/interactions/usePress.ts`).
 *
 * Covers keyboard, mouse, pen and touch pointers, virtual clicks, disabled
 * behavior, `touch-action`, text-selection suppression during touch presses
 * and nested pressables.
 *
 * Focus (owner, 2026-12-07, #266): a mouse or pen press focuses the part
 * as it goes down, as a native button does; a touch only as it is
 * released over the part, as iOS focuses natively, so a touch that turns
 * into a scroll, or is cancelled, leaves a focused text field alone.
 *
 * A release activates on the click that follows it. A click stopped before
 * it reaches the part ends the press without `press`, as in React Aria;
 * only a release with no click at all is clicked again (`awaitClick`). The
 * primary button coming up while another is held (a chord) releases too.
 * The document hears releases and keyups, and sees one from inside a shadow
 * root as its host's, so the event's composed path says whether it was on
 * the part.
 *
 * A press can start before the part is one, as when it loads UniAria: its
 * `pointerdown` went unseen, so its click does the whole press
 * (`isEarlierPress`).
 *
 * Nested pressables: only the innermost one handles a press. UniAria can't stop
 * propagation, and both adapters hand an event to every part on its path
 * (React's listeners on each element, the element adapter's delegation from
 * the root), so every pressable element joins a per-window registry
 * (`Symbol.for`) and a pressable ignores events whose target sits inside a
 * nearer one. That works in any order. An item press registers each item
 * element as it attaches, so an item part pressed inside another (a tag's
 * remove button, a menu item's inline action) presses only itself (TagGroup
 * spec, Changes outside this spec).
 *
 * Native controls nested in the part (a link, a button, an `<input>`, a
 * `<select>`, a `<textarea>`, a `<summary>`, editable content) keep their
 * own Enter and Space (decided 2026-12-07): the part neither prevents the
 * key's default nor presses, and the click the control's activation causes,
 * which has no pointer behind it, doesn't press the part either. React Aria
 * leaves the default alone too but still presses the part. A pointer press
 * on such a control still presses the part.
 *
 * Links (owner, 2026-12-07, #266), as in React Aria: Enter on an
 * `<a href>` part keeps its default, so the browser follows the link,
 * modifiers included, whatever its role. A role that makes Space press it
 * too (`role="button"`, a menu item) opens it on Space's release through
 * the anchor's own click (`openLink`), since browsers follow a link on
 * Enter alone.
 *
 * Order on activation: `pressstart`, `pressend`, `press`. A cancelled press
 * fires `pressstart` and `pressend` only.
 *
 * Long press (issue #116, React Aria's `useLongPress`): with `onLongPress`,
 * a mouse, pen or touch press held over the target for `longPressDelay`
 * (500 ms) ends without `press`: `pressstart`, `pressend`, `longpress`. The
 * click its release causes is prevented, so a link doesn't follow, and a
 * touch opens no context menu, and the target takes focus. Leaving the
 * target restarts the wait. `onLongPressStart` and `onLongPressEnd` bracket
 * each wait, as in React Aria, for a hold affordance;
 * `longPressPointerTypes` narrows the pointers, as React Aria's menu
 * trigger takes touch only. A screen reader never long presses, and a key
 * only when `longPressPointerTypes` names `keyboard`: a hold-to-confirm
 * button, as UI SDK's `bindHold`, which holding Space or Enter confirms.
 * React Aria leaves keys out, since a menu has the context-menu key; a
 * link or a submit button never holds from a key, since the browser acts
 * on its keydown. After a key's long press, its repeats and its keyup are
 * swallowed, so neither presses nor clicks. Otherwise the definition offers
 * another way to the same action and describes it: `longPressDescription()`
 * is a hidden description the part names through `descriptionId()` while
 * long press is enabled, left off while the user is on a keyboard unless
 * keys hold too (`createDescription`). `isHolding()` and `isHeld()` give a
 * hold affordance its state (UI SDK's `data-holding` and `data-held`).
 *
 * Items (issue #472): `createItemPress` is the same press for every item of
 * a collection, one at a time, with keys and long press. One engine runs
 * both (`press-engine.ts`), and its handlers find the item by the key they
 * get, so a hundred items share one set. A list that handles its own keys,
 * as UniAria's do, takes `createPlainItemPress`, which bundles neither.
 */

import { createDescription } from './description';
import {
  createPressEngine,
  joinPressables,
  preparePressable,
} from './press-engine';
import type { PressEngine, PressListener } from './press-engine';
import { createPressHold } from './press-hold';
import type { PressHold } from './press-hold';
import { createPressKeys, hasNativeActivation } from './press-keys';
import type {
  DomHandlers,
  DomItemHandlers,
  DomKeyedPartProps,
  InteractionContext,
  ItemInteractionContext,
} from './types';
import { followItems, partEffect, partElement } from './types';
import { isVirtualClick } from './virtual-click';

export { isVirtualClick };

export type PointerType = 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';

export interface PressEvent {
  readonly type:
    | 'pressstart'
    | 'pressend'
    | 'press'
    | 'longpressstart'
    | 'longpressend'
    | 'longpress';
  readonly pointerType: PointerType;
  /** The pressable part. */
  readonly target: Element;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** Keyboard presses only. */
  readonly key?: string;
  /** Relative to the target; its centre when the press has no coordinates. */
  readonly x: number;
  readonly y: number;
}

export interface LongPressOptions {
  /**
   * A mouse, pen or touch press held over the target for `longPressDelay`
   * (and a key's, when `longPressPointerTypes` names `keyboard`): the press
   * ends without `press`, and its click does nothing.
   */
  onLongPress?(event: PressEvent): void;
  /**
   * The wait for a long press started: a pointer that can long press went
   * down on the target, or came back over it. Only with `onLongPress`.
   */
  onLongPressStart?(event: PressEvent): void;
  /**
   * The wait ended: the long press fired, or the press ended, left the
   * target or moved away before it did.
   */
  onLongPressEnd?(event: PressEvent): void;
  /** Milliseconds a press is held before it is a long press; 500. */
  readonly longPressDelay?: number;
  /**
   * The pointers that long press; mouse, pen and touch. React Aria's menu
   * trigger takes touch only, so a slow mouse click stays a click.
   * `keyboard` lets Space and Enter hold too, for a hold-to-confirm button
   * a keyboard user must reach; never on a link or a submit button.
   */
  readonly longPressPointerTypes?: readonly (
    'mouse' | 'pen' | 'touch' | 'keyboard'
  )[];
  /**
   * Tells assistive technology a long press is there, such as "Long press
   * to open the menu" (React Aria's `accessibilityDescription`): a hidden
   * element `descriptionId()` names while long press is enabled, except
   * while the last input was a keyboard.
   */
  longPressDescription?(): string | undefined;
}

export interface PressOptions extends LongPressOptions {
  /** The pressable part. */
  readonly part: string;
  isDisabled(): boolean;
  /**
   * A pointer press leaves focus where it was. Otherwise a mouse or pen
   * press focuses the part as it goes down, and a touch as it is released
   * over it.
   */
  shouldPreventFocusOnPress?(): boolean;
  onPressStart?(event: PressEvent): void;
  onPressEnd?(event: PressEvent): void;
  onPress?(event: PressEvent): void;
}

/** What `createPlainPress()` returns. */
export interface PlainPress extends Pick<Press, 'isPressed' | 'handlers'> {
  readonly engine: PressEngine;
}

export interface Press {
  /** A press is active and releasing now would activate. */
  isPressed(): boolean;
  /**
   * Waiting for a long press: held by a pointer or key that long presses,
   * not yet for `longPressDelay`. A hold-to-confirm fill runs while it is
   * (UI SDK's `data-holding`).
   */
  isHolding(): boolean;
  /**
   * A long press fired and its pointer or key isn't released yet (UI SDK's
   * `data-held`).
   */
  isHeld(): boolean;
  /** Handlers for the pressable part. */
  readonly handlers: DomHandlers;
  /**
   * The id of the long press description for the part's
   * `aria-describedby`, joined with any other ids it names; `undefined`
   * without one.
   */
  descriptionId(): string | undefined;
}

export interface ItemPressOptions {
  /**
   * The item part pressed. Its elements join the nested pressables as they
   * attach, so a press on an item inside another item, or inside a part
   * `createPress` handles, presses only the innermost.
   */
  readonly part: string;
  /** The element of an item, from its key; the part's, unless you say so. */
  element?(key: string): HTMLElement | null;
  isDisabled?(key: string): boolean;
  /**
   * Leaves focus where it is: the item takes none, and its `mousedown` is
   * prevented (a list in virtual focus, whose input keeps focus).
   */
  shouldPreventFocusOnPress?(): boolean;
  onPressStart?(key: string, event: PressEvent): void;
  onPressEnd?(key: string, event: PressEvent): void;
  onPress?(key: string, event: PressEvent): void;
}

export interface ItemLongPressOptions extends Pick<
  PressOptions,
  'longPressDelay' | 'longPressPointerTypes'
> {
  /**
   * As `createPress`'s. Describe the other way to do the same with
   * `createDescription()`, one for every item.
   */
  onLongPress?(key: string, event: PressEvent): void;
  onLongPressStart?(key: string, event: PressEvent): void;
  onLongPressEnd?(key: string, event: PressEvent): void;
}

export interface PlainItemPress {
  /** The item pressed while releasing now would activate it, or `null`. */
  pressedKey(): string | null;
  /**
   * The item a press started on while it lasts, the pointer over it or not,
   * or `null`. Not state: read it in a handler.
   */
  activeKey(): string | null;
  /** Handlers for the item part, the same for every item. */
  readonly handlers: DomItemHandlers;
}

export interface ItemPress extends PlainItemPress {
  /** The item waiting for its long press (`isHolding()`), or `null`. */
  holdingKey(): string | null;
  /**
   * The item a long press fired on, until its pointer or key is released
   * (`isHeld()`), or `null`.
   */
  heldKey(): string | null;
  /**
   * An item's part props: the handlers, and `data-pressed`, `data-holding`
   * and `data-held` while they apply.
   */
  itemProps(key: string): DomKeyedPartProps;
}

const flag = (isOn: boolean) => (isOn ? '' : undefined);

/** The options of a single part that hear a press, called without a key. */
function partListener(options: Partial<PressOptions>): PressListener {
  return (name) => {
    const run = options[name];
    return run && ((event) => run.call(options, event));
  };
}

/**
 * `createPress()` without long press, for Button (#457): a definition that
 * composes it gives it one with `addLongPress()`, as Menu does its trigger.
 * Button makes it with the first event, so it makes the part pressable
 * itself, before that (`preparePressable`).
 */
export function createPlainPress(
  ctx: InteractionContext,
  options: Omit<PressOptions, keyof LongPressOptions>,
): PlainPress {
  const { part } = options;
  const engine = createPressEngine(ctx, {
    element: () => partElement(ctx, part),
    isDisabled: () => options.isDisabled(),
    shouldPreventFocusOnPress: () =>
      options.shouldPreventFocusOnPress?.() ?? false,
    listener: partListener(options),
    onElement: (effect) => partEffect(ctx, part, effect),
  });
  const keys = createPressKeys(engine);
  return {
    engine,
    isPressed: () => engine.pressedKey.get() !== null,
    handlers: { ...engine.handlers, ...keys.handlers },
  };
}

/**
 * Gives a part's press a long press, while there is an `onLongPress`: read
 * on every press, so a getter turns it on and off.
 */
export function addLongPress(
  engine: PressEngine,
  options: LongPressOptions,
): PressHold {
  return createPressHold(engine, options, partListener(options));
}

export function createPress(
  ctx: InteractionContext,
  options: PressOptions,
): Press {
  const { engine, isPressed, handlers } = createPlainPress(ctx, options);
  engine.options.onElement(preparePressable);
  const hold = 'onLongPress' in options ? addLongPress(engine, options) : null;
  const press = {
    isPressed,
    isHolding: () => hold !== null && hold.holdingKey() !== null,
    isHeld: () => hold !== null && hold.heldKey() !== null,
    handlers,
  };
  if (!options.longPressDescription) {
    return { ...press, descriptionId: () => undefined };
  }
  const description = createDescription(ctx, {
    part: options.part,
    text: () =>
      options.onLongPress && !options.isDisabled()
        ? options.longPressDescription?.()
        : undefined,
    // Keys long press only where they hold: not on a link or submit button.
    isHiddenFromKeyboard: () => {
      if (!options.longPressPointerTypes?.includes('keyboard')) return true;
      const target = partElement(ctx, options.part);
      return target !== null && hasNativeActivation(target);
    },
  });
  return { ...press, descriptionId: () => description.id() };
}

function createItemEngine(
  ctx: ItemInteractionContext,
  options: ItemPressOptions & ItemLongPressOptions,
): PressEngine {
  const engine = createPressEngine(ctx, {
    element: (key) =>
      options.element
        ? options.element(key)
        : (ctx.itemElement(options.part, key) as HTMLElement | null),
    isDisabled: (key) => options.isDisabled?.(key) ?? false,
    shouldPreventFocusOnPress: () =>
      options.shouldPreventFocusOnPress?.() ?? false,
    listener(name) {
      const run = options[name];
      return run && ((event, key) => run.call(options, key, event));
    },
    onElement: (effect) =>
      ctx.itemEffect(options.part, (_key, element) =>
        effect(element as HTMLElement),
      ),
  });
  followItems(ctx, engine.pressedKey.get);
  return engine;
}

/**
 * Press for the items of a collection that handles its own keys (Listbox
 * spec, Pointer and touch), so without keys or long press: one press at a
 * time across every item, for mouse, pen, touch and virtual clicks,
 * activating when it ends on the item it started on, and cancelled when
 * that item becomes disabled. A pointer press focuses the item, which needs
 * a `tabindex`, as `createPress` does its part.
 */
export function createPlainItemPress(
  ctx: ItemInteractionContext,
  options: ItemPressOptions,
): PlainItemPress {
  const engine = createItemEngine(ctx, options);
  engine.options.onElement(joinPressables);
  return {
    pressedKey: engine.pressedKey.get,
    activeKey: () => engine.active()?.key ?? null,
    handlers: engine.handlers,
  };
}

/**
 * `createPress` for every item of an item part, by the item's key: Space
 * and Enter, long press and all. The items it changes are written again by
 * themselves. A key another interaction took first (`preventDefault()`), such
 * as a Space typed into a typeahead search, doesn't press.
 */
export function createItemPress(
  ctx: ItemInteractionContext,
  options: ItemPressOptions & ItemLongPressOptions,
): ItemPress {
  const engine = createItemEngine(ctx, options);
  const { handlers: keys } = createPressKeys(engine);
  engine.options.onElement(preparePressable);
  const hold =
    'onLongPress' in options ? createPressHold(engine, options) : null;
  const pressedKey = engine.pressedKey.get;
  const holdingKey = () => hold?.holdingKey() ?? null;
  const heldKey = () => hold?.heldKey() ?? null;
  if (hold) {
    followItems(ctx, holdingKey);
    followItems(ctx, heldKey);
  }
  const handlers: DomItemHandlers = {
    ...engine.handlers,
    ...keys,
    keydown(event, key) {
      if (!event.defaultPrevented) keys.keydown!(event, key);
    },
  };
  return {
    pressedKey,
    holdingKey,
    heldKey,
    activeKey: () => engine.active()?.key ?? null,
    handlers,
    itemProps: (key) => ({
      key,
      attrs: {
        'data-pressed': flag(pressedKey() === key),
        'data-holding': flag(holdingKey() === key),
        'data-held': flag(heldKey() === key),
      },
      on: handlers,
    }),
  };
}
