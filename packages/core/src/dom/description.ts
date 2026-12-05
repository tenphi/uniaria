/**
 * Hidden descriptions (issue #150, React Aria's `useDescription`): text a
 * part's `aria-describedby` names and nobody sees, such as "Long press to
 * open the menu".
 *
 * - One element per text and root, shared by every part that names it and
 *   removed with the last one, as React Aria shares them. The registry sits
 *   on the root under a `Symbol.for` key, so copies of UniAria share it.
 * - The element goes outside the consumer's tree, at the end of the body,
 *   or of the shadow root the part is in, since an id reference doesn't
 *   cross a shadow boundary (React Aria always uses the body).
 * - It is `hidden`: a description reference reads hidden text (accname 1.2,
 *   step 2B).
 * - With `isHiddenFromKeyboard()`, the part names it only while the last
 *   input wasn't a keyboard, as React Aria's preview trigger does: "long
 *   press" means nothing to someone on a keyboard.
 */

import { modalityTrackerFor } from './modality';
import type { InteractionContext } from './types';
import { partEffect, partElement } from './types';

export interface DescriptionOptions {
  /** The part the description is for. */
  readonly part: string;
  /** The text; `undefined` or `''` for none. */
  text(): string | undefined;
  /** Leave it off while the last input was a keyboard. */
  isHiddenFromKeyboard?(): boolean;
}

export interface Description {
  /** The id for the part's `aria-describedby`, or `undefined` for none. */
  id(): string | undefined;
}

/** The root property; part of the contract between copies of UniAria. */
const KEY = Symbol.for('@uniaria/descriptions/v1');

interface Registry {
  readonly entries: Map<string, { readonly element: Element; count: number }>;
  next: number;
}

type RegistryRoot = (Document | ShadowRoot) & { [KEY]?: Registry };

const isDocument = (node: Node): node is Document => node.nodeType === 9;
const isRoot = (node: Node): node is Document | ShadowRoot =>
  isDocument(node) || node.nodeType === 11;

/** Takes the shared element for `text` in `root`, creating it if needed. */
function acquire(
  root: Document | ShadowRoot,
  text: string,
): { readonly id: string; release(): void } | null {
  const host = root as RegistryRoot;
  const registry = (host[KEY] ??= { entries: new Map(), next: 0 });
  let entry = registry.entries.get(text);
  if (!entry) {
    const doc = isDocument(root) ? root : root.ownerDocument;
    const parent = isDocument(root) ? root.body : root;
    if (!parent) return null;
    const element = doc.createElement('div');
    element.id = `uni-description-${registry.next++}`;
    element.hidden = true;
    element.textContent = text;
    parent.append(element);
    entry = { element, count: 0 };
    registry.entries.set(text, entry);
  }
  const held = entry;
  held.count++;
  let isReleased = false;
  return {
    id: held.element.id,
    release() {
      if (isReleased) return;
      isReleased = true;
      if (--held.count > 0) return;
      held.element.remove();
      if (registry.entries.get(text) === held) registry.entries.delete(text);
    },
  };
}

/**
 * Links a hidden description to a part: put `id()` in the part's
 * `aria-describedby`, joined with any other ids it names.
 */
export function createDescription(
  ctx: InteractionContext,
  options: DescriptionOptions,
): Description {
  const id = ctx.state<string | undefined>(undefined);
  const isKeyboard = ctx.state(false);

  let held: {
    readonly text: string;
    readonly root: Node;
    readonly id: string;
    release(): void;
  } | null = null;
  let isLive = false;
  const sync = () => {
    const element = isLive ? partElement(ctx, options.part) : null;
    const text = element ? options.text() || undefined : undefined;
    const root = element?.getRootNode();
    if (held?.text === text && held?.root === root) return;
    held?.release();
    held = null;
    if (text && root && isRoot(root)) {
      const taken = acquire(root, text);
      if (taken) held = { text, root, ...taken };
    }
    const next = held?.id;
    ctx.batch(() => id.set(next));
  };
  ctx.effect(() => {
    isLive = true;
    ctx.afterFlush(sync);
    return () => {
      isLive = false;
      sync();
    };
  });
  ctx.watch(
    () => partElement(ctx, options.part),
    () => ctx.afterFlush(sync),
  );
  ctx.watch(
    () => options.text(),
    () => ctx.afterFlush(sync),
  );

  partEffect(
    ctx,
    options.part,
    (element) => {
      const tracker = modalityTrackerFor(element);
      if (!tracker) return;
      ctx.batch(() => isKeyboard.set(tracker.get() === 'keyboard'));
      return tracker.subscribe((modality) =>
        ctx.batch(() => isKeyboard.set(modality === 'keyboard')),
      );
    },
    () => options.isHiddenFromKeyboard?.() ?? false,
  );

  return {
    id: () =>
      (options.isHiddenFromKeyboard?.() ?? false) && isKeyboard.get()
        ? undefined
        : id.get(),
  };
}
