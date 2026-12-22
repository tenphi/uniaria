/**
 * Following a disabled `<fieldset>` (Field spec, A disabled fieldset; owner,
 * 2026-12-08, #362). HTML disables a form control inside a fieldset with
 * `disabled`, unless the control sits in that fieldset's first `<legend>`
 * child, and a fieldset inside another the same way. A field or control
 * built on other elements, or one that keeps its own state, doesn't follow
 * that by itself, so `createFieldsetDisabled` watches the fieldsets around
 * an element and reports whether one disables it: the definition folds it
 * into its `isDisabled`, and its parts follow from there.
 *
 * After UI SDK's `watchFieldsets` (Apache 2.0, vercel-labs/ui,
 * `packages/core/src/foundation/forms/form.ts`): a mutation observer on every
 * ancestor up to the outermost fieldset sees a `disabled` change, and a move
 * out of a fieldset, which removes the element or a node between it and the
 * fieldset from its parent. With no fieldset around it, nothing is watched:
 * an element that moves into one is attached again, which runs the effect
 * again. Vue attaches an element before it is in its parents, so one that
 * isn't connected is checked a microtask later. Fieldsets are told by their
 * tag, not `instanceof`, so a fieldset in another frame counts.
 *
 * Nothing runs on the server: the state starts `false` until the instance
 * starts. `followFieldsets` is the same for one element, for a definition
 * that has an element effect of its own (Button, #457).
 */

import type { InteractionContext } from './types';
import { elementEffect } from './types';

/** Whether `fieldset` disables what sits in it at `element`. */
function disables(fieldset: Element, element: Element): boolean {
  if (!fieldset.hasAttribute('disabled')) return false;
  const legend = fieldset.querySelector(':scope > legend');
  return !legend?.contains(element);
}

/**
 * Tells `onChange` whether a fieldset around `element` disables it, now if
 * one does and whenever that changes, until the returned function is called.
 */
export function followFieldsets(
  element: HTMLElement,
  onChange: (isDisabled: boolean) => void,
): (() => void) | undefined {
  // Nothing to watch, as on most pages: `closest()` finds that out fast.
  if (element.isConnected && !element.parentElement?.closest('fieldset')) {
    return undefined;
  }
  let observer: MutationObserver | undefined;
  let isActive = true;
  const check = () => {
    if (!isActive) return;
    let outermost: Element | null = null;
    let isNow = false;
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (node.localName !== 'fieldset') continue;
      outermost = node;
      if (!isNow && disables(node, element)) isNow = true;
    }
    observer?.disconnect();
    if (outermost) {
      const view = element.ownerDocument.defaultView;
      observer ??= view ? new view.MutationObserver(check) : undefined;
      for (let node = element.parentElement; node; node = node.parentElement) {
        observer?.observe(node, {
          childList: true,
          attributeFilter: ['disabled'],
        });
        if (node === outermost) break;
      }
    }
    onChange(isNow);
  };
  if (element.isConnected) check();
  else queueMicrotask(check);
  return () => {
    isActive = false;
    observer?.disconnect();
  };
}

/**
 * Follows the fieldsets around the element `read()` returns while the
 * instance is started, and returns a reader for whether one disables it,
 * as HTML decides for a form control there. The element itself doesn't
 * count, so a fieldset's own `disabled` isn't read as one around it. A
 * definition reads it in its `isDisabled`.
 */
export function createFieldsetDisabled(
  ctx: InteractionContext,
  read: () => HTMLElement | null,
): () => boolean {
  const isDisabled = ctx.state(false);
  const update = (value: boolean) => ctx.batch(() => isDisabled.set(value));
  elementEffect(ctx, read, (element) => {
    const stop = followFieldsets(element, update);
    return () => {
      stop?.();
      update(false);
    };
  });
  return () => isDisabled.get();
}
