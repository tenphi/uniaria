/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/preview.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Trying an option before choosing it (owner, 2026-12-08, #362): a theme, a
 * font, a layout, a filter on a photo. UI SDK's `createPreview`. The
 * preview is state of its own beside the value, so the page shows
 * `preview ?? value`, and the value changes once, when someone chooses.
 *
 * - **Hover.** A mouse or a pen over an option previews it, and leaving the
 *   options puts the page back. Moving from one option to the next
 *   previews the next without putting the page back in between.
 * - **Press and slide.** A press on an option previews it and follows the
 *   pointer across the others, each previewing in turn, like a scrub. The
 *   options are measured once, on the press. Letting go on an option
 *   chooses it; letting go off them puts the page back. Escape, the window
 *   losing focus and `pointercancel` end the slide and put the page back.
 *   The click the release causes is prevented and marked consumed, so a
 *   press handler of yours skips it.
 * - **Click.** A click that no slide took, such as a screen reader's or one
 *   from a pointer type that doesn't slide, chooses the option.
 * - **Keyboard.** `show(key, changeOf('navigation', event))`, where roving
 *   focus moves, previews the option and announces it. Enter or Space
 *   chooses what shows, else the focused option. Escape puts the page back,
 *   and is left alone when nothing shows, for a popup around.
 * - **Focus leaving** the options (or the `group` part) puts the page back,
 *   except while a press slides and when the window loses focus.
 *
 * Beyond UI SDK: `data-previewing` and the handlers come in `itemProps()`;
 * every change carries UniAria's change details, and `onPreviewChange` can
 * refuse one with `change.cancel()`; hover previews without the consumer
 * wiring it, and leaving one option for the next doesn't clear between;
 * letting go on the chosen option chooses it, as a click does, so a popup
 * around can close; the window losing focus and `pointercancel` end a
 * slide; options get `touch-action: none` inline (unless they have an
 * inline value, or touch doesn't slide); the announcement is polite, so it
 * follows the option's name.
 */

import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { changeOf, requestChange } from './change';
import { consumeNextClick, isConsumedClick } from './consumed-click';
import { isComposing } from './events';
import { focusFromPress, isFocusable } from './focusable';
import { isTextEntry } from './shortcuts';
import { disableTextSelection, restoreTextSelection } from './text-selection';
import type {
  DomItemHandlers,
  DomKeyedPartProps,
  InteractionContext,
} from './types';
import { partElement } from './types';

/** A pointer that can press an option and slide across the others. */
export type PreviewPointerType = 'mouse' | 'touch' | 'pen';

/** What a preview needs of `setup()`'s context: any `SetupContext` has it. */
export interface PreviewContext extends InteractionContext {
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
  invalidateItems(keys?: Iterable<string>): void;
}

export interface PreviewOptions {
  /** The item part whose items are the options. */
  readonly item: string;
  /**
   * The part around the options: focus moving anywhere inside it keeps the
   * preview. Without it, focus moving between the options does.
   */
  readonly group?: string;
  /** The chosen option's key now, which previews as nothing. */
  value?(): string | null;
  /**
   * Chooses an option. Pass `change` on to the value's bindable `set()`.
   * Cancelling it refuses the choice.
   */
  onChoose(key: string, change: ChangeDetails): void;
  /**
   * The option previewed now, for a preview you keep, such as in a
   * bindable. Without it, the preview keeps its own.
   */
  preview?(): string | null;
  /**
   * Hears the preview change, with why: `hover`, `drag`, `navigation`,
   * `escape`, `blur`, `option` or `action`. Pass `change` on to the
   * bindable `preview()` reads. Cancelling it refuses the preview.
   */
  onPreviewChange?(key: string | null, change: ChangeDetails): void;
  /** An option that can't be previewed or chosen. */
  isDisabled?(key: string): boolean;
  /** A mouse or a pen over an option previews it; `true`. */
  shouldPreviewOnHover?(): boolean;
  /**
   * The pointers that press and slide; all three. Without touch, options
   * get no `touch-action`, so a finger scrolls the list and a tap chooses.
   */
  readonly slidePointerTypes?: readonly PreviewPointerType[];
  /** An option's name for screen readers; its key by default. */
  label?(key: string): string;
  /**
   * What screen readers hear when the keyboard previews an option:
   * "Previewing Serif. Enter to keep it." by default.
   */
  message?(label: string): string;
}

export interface Preview {
  /** The option previewed now, or `null`. */
  previewKey(): string | null;
  /** Whether a press slides across the options now. */
  isSliding(): boolean;
  /**
   * An option's props: `data-previewing` while it shows, and its pointer,
   * click, key and focus handlers. Merge them after roving focus's, so a
   * key it took (Space while typing ahead) doesn't choose.
   */
  itemProps(key: string): DomKeyedPartProps;
  /**
   * Previews an option. The chosen option, a disabled one and `null` end
   * the preview. Returns whether the preview changed.
   */
  show(key: string | null, change?: ChangeOptions): boolean;
  /** Ends the preview. Returns whether there was one to end. */
  clear(change?: ChangeOptions): boolean;
  /**
   * Chooses `key`, or the option previewed now, and ends the preview.
   * Returns whether the choice stands.
   */
  choose(key?: string, change?: ChangeOptions): boolean;
}

interface Slide {
  readonly key: string;
  readonly pointerId: number;
  readonly pointerType: PreviewPointerType;
  readonly boxes: readonly { readonly key: string; readonly box: DOMRect }[];
  /** Escape or the window losing focus ended it; its release still comes. */
  isCanceled: boolean;
  stop(): void;
}

const ALL_POINTERS: readonly PreviewPointerType[] = ['mouse', 'touch', 'pen'];
const TOUCH_ACTION = 'none';
/** How long a slide's release waits for the click it causes. */
const CLICK_WAIT = 1000;

const ACTION: ChangeOptions = { reason: 'action' };

export function createPreview(
  ctx: PreviewContext,
  options: PreviewOptions,
): Preview {
  const own = ctx.state<string | null>(null);
  const isSlidingNow = ctx.state(false);
  /** The options' elements, as each attaches. */
  const elements = new Map<string, HTMLElement>();
  let slide: Slide | null = null;

  const current = () =>
    (options.preview ? options.preview() : own.get()) ?? null;
  const value = () => options.value?.() ?? null;
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const label = (key: string) => options.label?.(key) ?? key;
  const slidePointers = () => options.slidePointerTypes ?? ALL_POINTERS;
  const isInsideOptions = (node: Node | null, except?: string) => {
    if (!node) return false;
    for (const [key, element] of elements) {
      if (key !== except && element.contains(node)) return true;
    }
    return false;
  };

  const set = (next: string | null, change: ChangeOptions) => {
    const isDone = requestChange(change, (details) =>
      options.onPreviewChange?.(next, details),
    );
    if (isDone && !options.preview) own.set(next);
    return isDone;
  };

  const show = (key: string | null, change: ChangeOptions = ACTION) =>
    ctx.batch(() => {
      const next =
        key !== null && !isDisabled(key) && key !== value() ? key : null;
      if (next === current()) return false;
      const isDone = set(next, change);
      if (isDone && next !== null && change.reason === 'navigation') {
        const name = label(next);
        const doc = elements.get(next)?.ownerDocument;
        announce(
          options.message?.(name) ?? `Previewing ${name}. Enter to keep it.`,
          { politeness: 'polite', ...(doc ? { document: doc } : {}) },
        );
      }
      return isDone;
    });

  const clear = (change: ChangeOptions = ACTION) =>
    ctx.batch(() => current() !== null && set(null, change));

  const choose = (key?: string, change: ChangeOptions = ACTION) =>
    ctx.batch(() => {
      const target = key ?? current();
      if (target === null || isDisabled(target)) return false;
      const isDone = requestChange(change, (details) =>
        options.onChoose(target, details),
      );
      // The preview ends either way, for the same reason, but its own
      // refusal doesn't refuse the choice.
      clear({
        reason: change.reason,
        event: change.event,
        source: change.source,
      });
      return isDone;
    });

  const under = (from: Slide, x: number, y: number) =>
    from.boxes.find(
      ({ box }) =>
        x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
    )?.key ?? null;

  const finish = (ended: Slide) => {
    if (slide !== ended) return;
    slide = null;
    ended.stop();
    isSlidingNow.set(false);
  };

  const onPointerDown = (key: string, event: PointerEvent) => {
    if (event.button !== 0 || event.defaultPrevented) return;
    // A second finger or pen; a mouse is always primary.
    if (!event.isPrimary && event.pointerType !== 'mouse') return;
    const pointerType: PreviewPointerType =
      event.pointerType === 'touch' || event.pointerType === 'pen'
        ? event.pointerType
        : 'mouse';
    if (slide) {
      // One pointer slides at a time; a press of the same kind means the
      // slide missed its release.
      if (slide.pointerType !== pointerType) return;
      finish(slide);
      clear(changeOf('drag', event));
    }
    const element = elements.get(key);
    if (!element || !slidePointers().includes(pointerType)) return;
    // No text selection and no native drag; focus moves as a press's would.
    event.preventDefault();
    const doc = element.ownerDocument;
    if (doc.activeElement !== element && isFocusable(element)) {
      focusFromPress(element);
    }
    const view = doc.defaultView;
    const { pointerId } = event;

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId || slide !== running) return;
      // A mouse released where the page didn't hear it, like another frame.
      if (move.pointerType === 'mouse' && move.buttons === 0) {
        return release(move);
      }
      if (running.isCanceled) return;
      ctx.batch(() => {
        show(
          under(running, move.clientX, move.clientY),
          changeOf('drag', move),
        );
      });
    };
    const release = (up: PointerEvent) => {
      if (slide !== running) return;
      takeReleaseClick(doc);
      ctx.batch(() => {
        finish(running);
        if (running.isCanceled) return;
        const landed = under(running, up.clientX, up.clientY);
        if (landed === null || !choose(landed, changeOf('option', up))) {
          clear(changeOf('drag', up));
        }
      });
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId === pointerId) release(up);
    };
    // The browser took the pointer, as for a scroll: no click follows.
    const onCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId !== pointerId || slide !== running) return;
      ctx.batch(() => {
        finish(running);
        clear(changeOf('drag', cancel));
      });
    };
    // Ends the slide where nobody can see it go on; listening goes on until
    // the pointer lifts, so its release chooses nothing and its click is
    // taken.
    const abandon = (change: ChangeOptions) => {
      if (running.isCanceled) return;
      running.isCanceled = true;
      ctx.batch(() => {
        isSlidingNow.set(false);
        clear(change);
      });
    };
    const onEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape' || running.isCanceled) return;
      // A layer around skips a key that was handled.
      keyEvent.preventDefault();
      abandon(changeOf('escape', keyEvent));
    };
    const onBlur = (blur: Event) => {
      if (blur.target === view) abandon(changeOf('blur', blur));
    };

    const listeners = [
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onCancel],
    ] as const;
    for (const [type, listener] of listeners) {
      doc.addEventListener(type, listener);
    }
    doc.addEventListener('keydown', onEscape, true);
    view?.addEventListener('blur', onBlur);
    if (pointerType === 'touch') disableTextSelection(element);
    try {
      // Moves outside the window still arrive, and hovering stops for the
      // other options while this one slides.
      element.setPointerCapture(pointerId);
    } catch {
      // A synthetic press has no active pointer to capture.
    }

    const running: Slide = {
      key,
      pointerId,
      pointerType,
      // Measured once, so sliding measures nothing.
      boxes: Array.from(elements, ([each, node]) => ({
        key: each,
        box: node.getBoundingClientRect(),
      })),
      isCanceled: false,
      stop() {
        for (const [type, listener] of listeners) {
          doc.removeEventListener(type, listener);
        }
        doc.removeEventListener('keydown', onEscape, true);
        view?.removeEventListener('blur', onBlur);
        if (element.hasPointerCapture?.(pointerId)) {
          element.releasePointerCapture(pointerId);
        }
        if (pointerType === 'touch') restoreTextSelection(element);
      },
    };
    slide = running;
    isSlidingNow.set(true);
    show(key, changeOf('drag', event));
  };

  const shouldHover = (event: PointerEvent) =>
    event.pointerType !== 'touch' &&
    !slide &&
    (options.shouldPreviewOnHover?.() ?? true);

  const onPointerEnter = (key: string, event: PointerEvent) => {
    if (shouldHover(event)) show(key, changeOf('hover', event));
  };

  const onPointerLeave = (key: string, event: PointerEvent) => {
    if (!shouldHover(event)) return;
    // The next option's own `pointerenter` previews it.
    if (isInsideOptions(event.relatedTarget as Node | null, key)) return;
    clear(changeOf('hover', event));
  };

  const onClick = (key: string, event: MouseEvent) => {
    if (event.defaultPrevented || isConsumedClick(event)) return;
    choose(key, changeOf('option', event));
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      isComposing(event) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      isTextEntry(event.composedPath?.()[0] ?? event.target)
    ) {
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && !event.shiftKey) {
      event.preventDefault();
      choose(current() ?? key, changeOf('option', event));
      return;
    }
    if (event.key === 'Escape' && current() !== null) {
      event.preventDefault();
      clear(changeOf('escape', event));
    }
  };

  const onFocusOut = (event: FocusEvent) => {
    if (slide || current() === null) return;
    const related = event.relatedTarget as Node | null;
    const doc = (event.target as Node | null)?.ownerDocument;
    // The window lost focus: the option keeps it, and gets it back.
    if (related === null && doc && !doc.hasFocus()) return;
    const group =
      options.group === undefined ? null : partElement(ctx, options.group);
    if (group ? related && group.contains(related) : isInsideOptions(related)) {
      return;
    }
    clear(changeOf('blur', event));
  };

  ctx.itemEffect(options.item, (key, node) => {
    const element = node as HTMLElement;
    elements.set(key, element);
    // A finger slides across the options instead of scrolling the page.
    const isTouchActionOurs =
      element.style.touchAction === '' && slidePointers().includes('touch');
    if (isTouchActionOurs) element.style.touchAction = TOUCH_ACTION;
    return () => {
      if (elements.get(key) === element) elements.delete(key);
      if (isTouchActionOurs && element.style.touchAction === TOUCH_ACTION) {
        element.style.removeProperty('touch-action');
      }
    };
  });

  ctx.watch(current, (next, previous) => {
    ctx.invalidateItems(
      [next, previous].filter((key): key is string => key !== null),
    );
  });

  // Stopping mid-slide ends it and puts the page back.
  ctx.effect(() => () => {
    const ended = slide;
    if (!ended) return;
    ctx.batch(() => {
      finish(ended);
      clear({ reason: 'drag' });
    });
  });

  const handlers: DomItemHandlers = {
    pointerdown: (event, key) => onPointerDown(key, event),
    pointerenter: (event, key) => onPointerEnter(key, event),
    pointerleave: (event, key) => onPointerLeave(key, event),
    click: (event, key) => onClick(key, event),
    keydown: (event, key) => onKeyDown(key, event),
    focusout: onFocusOut,
  };

  return {
    previewKey: current,
    isSliding: () => isSlidingNow.get(),
    itemProps: (key) => ({
      key,
      attrs: { 'data-previewing': current() === key ? '' : undefined },
      on: handlers,
    }),
    show,
    clear,
    choose,
  };
}

/**
 * Takes the click a slide's release causes: its default is prevented and
 * it is marked consumed, since the release already chose. The next press
 * forgets it, as does a second without one, for a release that clicks
 * nothing (a finger that moved too far for a tap).
 */
function takeReleaseClick(doc: Document): void {
  const stopConsuming = consumeNextClick(doc);
  const view = doc.defaultView;
  const onClick = (event: Event) => {
    event.preventDefault();
    forget();
  };
  const forget = () => {
    stopConsuming();
    view?.clearTimeout(timer);
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('pointerdown', forget, true);
  };
  const timer = view?.setTimeout(forget, CLICK_WAIT);
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('pointerdown', forget, true);
}
