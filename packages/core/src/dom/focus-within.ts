/*
 * Portions adapted from React Spectrum (useFocusWithin.ts):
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
 * Focus within one part (`docs/_internal/interaction-layer.md` §4), after React
 * Aria's `useFocusWithin`: true while the part or anything inside it has focus,
 * unchanged while focus moves between descendants. Several parts watched
 * together count as one, so focus moving between them stays within: a
 * combo box's input and its popup, which no rendered element need hold.
 *
 * It listens on the part elements themselves rather than through part
 * handlers, so it sees focus on descendants that are parts of their own in
 * both adapters. Firefox and WebKit fire no `focusout` when the focused
 * element is removed, so while focused within, a document `focusin` outside
 * the parts ends it too. Chromium fires one, for nowhere, while the element
 * is still in the page: when that element is an item whose list moves focus
 * back inside (`markRecoverable()`: a tag deleted, an option filtered out),
 * focus within waits two tasks, since Tabs moves it a task after the
 * removal, and ends then only if focus isn't back inside, so it doesn't
 * end and start again in between. Focus within is visible, as
 * `createFocus`'s is, when the last focus inside came by keyboard or
 * assistive technology. Inside a shadow root, focus is read as the part's
 * own tree sees it: the document's `activeElement` and its events give the
 * host.
 */

import { isRecoverable } from './focus-recovery';
import { focusedElementIn, holdsFocus } from './focusable';
import { isFocusVisibleKey, modalityTrackerFor } from './modality';
import type { InteractionContext } from './types';
import { partEffect } from './types';

export interface FocusWithinOptions {
  /** The part to watch, or several watched as one. */
  readonly part: string | readonly string[];
  isDisabled?(): boolean;
  /**
   * Focus came in or left. A watcher of `isFocusWithin()` hears that only while
   * the component runs. This is called also once it has stopped, if focus left
   * with its element, moved or removed (#639): report it then, and do nothing
   * else: `hasStopped` is true. Not where the element still has focus as the
   * component stops, as when React unmounts it.
   */
  onChange?(isFocusWithin: boolean, hasStopped: boolean): void;
}

export interface FocusWithin {
  isFocusWithin(): boolean;
  /** Focus within came by keyboard or assistive technology. */
  isFocusVisible(): boolean;
  /**
   * Whether a watched part holds the focused element: still so once focus
   * within ended because the window lost focus, and focus didn't leave.
   */
  holdsFocus(): boolean;
}

export function createFocusWithin(
  ctx: InteractionContext,
  options: FocusWithinOptions,
): FocusWithin {
  const isFocusWithin = ctx.state(false);
  const isFocusVisible = ctx.state(false);
  /** What `onChange` heard last. */
  let told = false;
  const tell = (hasStopped: boolean) => {
    const isIn = isFocusWithin.get();
    if (isIn === told) return;
    told = isIn;
    options.onChange?.(isIn, hasStopped);
  };
  /** The parts watched as the component began to stop, until it has. */
  let stopping: readonly Element[] | null = null;
  ctx.watch(isFocusWithin.get, () => tell(false));
  // One that moves as it reports something stops and starts within that batch:
  // what the stop has to tell comes after this.
  ctx.effect(() => {
    if (!stopping) told = isFocusWithin.get();
  });
  /**
   * Called as a part goes, which can be the first of all of them: reports once
   * the last one is gone, and asks them together. A handler may put the element
   * back, which starts the component again.
   */
  const tellAfter = () => {
    if (stopping) return;
    stopping = [...elements];
    ctx.afterFlush(() => {
      const watched = stopping!;
      stopping = null;
      if (!watched.some(holdsFocus)) tell(true);
    });
  };
  const parts =
    typeof options.part === 'string' ? [options.part] : options.part;
  /** The watched parts' elements, as they attach. */
  const elements = new Set<Element>();
  const isInside = (node: Node | null) =>
    node !== null && [...elements].some((element) => element.contains(node));
  /** Focus is in a watched part, as the part's own tree sees it. */
  const isHeld = () => [...elements].some(holdsFocus);

  let stopListening: (() => void) | undefined;
  let stopWaiting: (() => void) | undefined;
  const begin = (element: Element) => {
    const document = element.ownerDocument;
    const tracker = modalityTrackerFor(element);
    isFocusWithin.set(true);
    isFocusVisible.set(tracker?.isFocusVisible() ?? true);
    if (stopListening) return;
    // Focus landed outside without a focusout (the focused node was
    // removed). The document sees focus in a shadow root on its host, so
    // the path tells where it is.
    const onDocumentFocusIn = (event: FocusEvent) => {
      const path = event.composedPath();
      if (!path.some((node) => elements.has(node as Element))) ctx.batch(end);
    };
    document.addEventListener('focusin', onDocumentFocusIn, true);
    const unsubscribe = tracker?.subscribe((modality, event) => {
      if (!isFocusWithin.get() || !isFocusVisibleKey(event)) return;
      ctx.batch(() => isFocusVisible.set(modality !== 'pointer'));
    });
    stopListening = () => {
      document.removeEventListener('focusin', onDocumentFocusIn, true);
      unsubscribe?.();
    };
  };
  const end = () => {
    stopWaiting?.();
    stopListening?.();
    stopListening = undefined;
    isFocusWithin.set(false);
    isFocusVisible.set(false);
  };

  /**
   * Focus left a recoverable item for nowhere, which may be the item leaving
   * the page: ends two tasks later unless focus is back inside by then.
   * Focus landing outside meanwhile ends it at once (`onDocumentFocusIn`).
   */
  const waitForRecovery = (view: Window) => {
    if (stopWaiting) return;
    let timer = view.setTimeout(() => {
      timer = view.setTimeout(() => {
        stopWaiting = undefined;
        if (isFocusWithin.get() && !isHeld()) ctx.batch(end);
      });
    });
    stopWaiting = () => {
      view.clearTimeout(timer);
      stopWaiting = undefined;
    };
  };

  for (const part of parts) {
    partEffect(ctx, part, (element) => {
      const tracker = modalityTrackerFor(element);
      const onFocusIn = (event: FocusEvent) => {
        if (options.isDisabled?.()) return;
        // An earlier handler may already have moved focus on.
        if (event.target !== focusedElementIn(element)) return;
        // Focus moving inside keeps focus within, and may change how it came.
        if (isFocusWithin.get()) {
          ctx.batch(() =>
            isFocusVisible.set(tracker?.isFocusVisible() ?? true),
          );
          return;
        }
        ctx.batch(() => begin(element));
      };
      const onFocusOut = (event: FocusEvent) => {
        if (!isFocusWithin.get()) return;
        const related = event.relatedTarget as Node | null;
        if (isInside(related)) return;
        // A window losing focus keeps the focused element, and ends it now.
        const view = element.ownerDocument.defaultView;
        if (
          related === null &&
          view &&
          isRecoverable(event.target as Node) &&
          !isHeld()
        ) {
          waitForRecovery(view);
          return;
        }
        ctx.batch(end);
      };
      elements.add(element);
      element.addEventListener('focusin', onFocusIn);
      element.addEventListener('focusout', onFocusOut);
      if (
        !isFocusWithin.get() &&
        !options.isDisabled?.() &&
        holdsFocus(element)
      ) {
        begin(element);
      }
      return () => {
        if (told) tellAfter();
        elements.delete(element);
        element.removeEventListener('focusin', onFocusIn);
        element.removeEventListener('focusout', onFocusOut);
        if (!isHeld()) end();
      };
    });
  }

  if (options.isDisabled) {
    ctx.watch(options.isDisabled, (isDisabled) => {
      if (isDisabled) {
        isFocusWithin.set(false);
        isFocusVisible.set(false);
      }
    });
  }

  return {
    isFocusWithin: () => isFocusWithin.get(),
    isFocusVisible: () => isFocusVisible.get(),
    holdsFocus: isHeld,
  };
}
