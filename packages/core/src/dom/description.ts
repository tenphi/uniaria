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
 * - With `isKeyboardOnly()`, the opposite: the part names it only while the
 *   last input was a keyboard, or a screen reader on a device without
 *   touch, as React Aria's tag does with its removal hint (TagGroup spec,
 *   Removal): "Press Delete" means nothing to a mouse or a touch screen
 *   reader, which has no Delete key.
 * - While the instance is stopped the element is gone and its id is kept,
 *   so a list that starts again needn't write each item that names it.
 * - `createTextDescriptions()` holds one for each of several texts at
 *   once, for item parts that each name one: a menu item's shortcut,
 *   spoken ("Command C"), while the shortcut itself is hidden (Menu spec,
 *   Resolved questions 11).
 */

import { modalityTrackerFor } from './modality';
import type { Modality } from './modality';
import type { InteractionContext } from './types';
import { partEffect, partElement } from './types';

export interface DescriptionOptions {
  /** The part the description is for. */
  readonly part: string;
  /** The text; `undefined` or `''` for none. */
  text(): string | undefined;
  /** Leave it off while the last input was a keyboard. */
  isHiddenFromKeyboard?(): boolean;
  /**
   * Leave it off unless the last input was a keyboard, or a screen reader
   * on a device without touch: a hint about a key.
   */
  isKeyboardOnly?(): boolean;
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

/**
 * Takes the shared element for `text` in `root`, creating it if needed: with
 * `id`, the one it had in this root, so nothing that names it changes.
 */
function acquire(
  root: Document | ShadowRoot,
  text: string,
  id?: string,
): { readonly id: string; release(): void } | null {
  const host = root as RegistryRoot;
  const registry = (host[KEY] ??= { entries: new Map(), next: 0 });
  let entry = registry.entries.get(text);
  if (!entry) {
    const doc = isDocument(root) ? root : root.ownerDocument;
    const parent = isDocument(root) ? root.body : root;
    if (!parent) return null;
    const element = doc.createElement('div');
    element.id = id ?? `uni-description-${registry.next++}`;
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
  const modality = ctx.state<Modality | null>(null);
  // A screen reader on a touch device has no keys to press, as React Aria
  // reads it (`'ontouchstart' in window`).
  const hasTouch = ctx.state(false);
  const isHiddenFromKeyboard = () => options.isHiddenFromKeyboard?.() ?? false;
  const isKeyboardOnly = () => options.isKeyboardOnly?.() ?? false;

  let held: {
    readonly text: string;
    readonly root: Node;
    readonly id: string;
    release(): void;
  } | null = null;
  /** Between start and stop. */
  let isLive = false;
  /** Whether `held` is taken: a stop gives it back, and keeps its id. */
  let isTaken = false;
  const sync = () => {
    if (!isLive) return;
    const element = partElement(ctx, options.part);
    const text = element ? options.text() || undefined : undefined;
    const root = element?.getRootNode();
    const isSame = held?.text === text && held?.root === root;
    if (isSame && isTaken) return;
    held?.release();
    const before = isSame ? held?.id : undefined;
    held = null;
    if (text && root && isRoot(root)) {
      const taken = acquire(root, text, before);
      if (taken) held = { text, root, ...taken };
    }
    isTaken = true;
    const next = held?.id;
    ctx.batch(() => id.set(next));
  };
  ctx.effect(() => {
    isLive = true;
    ctx.afterFlush(sync);
    return () => {
      isLive = false;
      isTaken = false;
      held?.release();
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
      const view = element.ownerDocument.defaultView;
      ctx.batch(() => {
        hasTouch.set(!!view && 'ontouchstart' in view);
        modality.set(tracker.get());
      });
      return tracker.subscribe((next) => ctx.batch(() => modality.set(next)));
    },
    // Only with a text: the tracker tells every subscriber about each key
    // press, so following it with nothing to show would make a key press
    // cost more with every button on the page.
    () => !!options.text() && (isHiddenFromKeyboard() || isKeyboardOnly()),
  );

  const isShown = () => {
    const current = modality.get();
    if (isHiddenFromKeyboard() && current === 'keyboard') return false;
    if (!isKeyboardOnly()) return true;
    return current === 'keyboard' || (current === 'virtual' && !hasTouch.get());
  };

  return { id: () => (isShown() ? id.get() : undefined) };
}

export interface TextDescriptionsOptions {
  /** The part whose root node holds the descriptions, such as a list. */
  readonly part: string;
  /** Every text to describe with, each once; empty ones are skipped. */
  texts(): readonly string[];
}

export interface TextDescriptions {
  /**
   * The id of the description for `text`, for an item's
   * `aria-describedby`, or `undefined` until it is there.
   */
  id(text: string): string | undefined;
}

/**
 * Hidden descriptions for several texts, shared as `createDescription`'s
 * are, in the root node of `part`: item parts name the one for their text.
 * Each is there while `texts()` lists it and the part is rendered.
 */
export function createTextDescriptions(
  ctx: InteractionContext,
  options: TextDescriptionsOptions,
): TextDescriptions {
  const ids = ctx.state<ReadonlyMap<string, string>>(new Map());
  const held = new Map<string, { readonly id: string; release(): void }>();
  let heldRoot: Node | null = null;
  /** Between start and stop. */
  let isLive = false;
  /** Whether all in `held` are taken: a stop gives them back. */
  let isTaken = false;

  const sync = () => {
    if (!isLive) return;
    const node = partElement(ctx, options.part)?.getRootNode() ?? null;
    const root = node && isRoot(node) ? node : null;
    if (root !== heldRoot) {
      for (const each of held.values()) each.release();
      held.clear();
      heldRoot = root;
    }
    const wanted = new Set(root ? options.texts().filter(Boolean) : []);
    for (const [text, each] of held) {
      if (wanted.has(text)) continue;
      each.release();
      held.delete(text);
    }
    for (const text of wanted) {
      const before = held.get(text);
      if (!root || (before && isTaken)) continue;
      const taken = acquire(root, text, before?.id);
      if (taken) held.set(text, taken);
      else held.delete(text);
    }
    isTaken = true;
    const known = ids.get();
    if (
      known.size === held.size &&
      [...held].every(([text, { id }]) => known.get(text) === id)
    ) {
      return;
    }
    const next = new Map([...held].map(([text, each]) => [text, each.id]));
    ctx.batch(() => ids.set(next));
  };
  ctx.effect(() => {
    isLive = true;
    ctx.afterFlush(sync);
    return () => {
      isLive = false;
      isTaken = false;
      for (const each of held.values()) each.release();
    };
  });
  ctx.watch(
    () => partElement(ctx, options.part),
    () => ctx.afterFlush(sync),
  );
  ctx.watch(
    () => options.texts().join('\n'),
    () => ctx.afterFlush(sync),
  );

  return { id: (text) => ids.get().get(text) };
}
