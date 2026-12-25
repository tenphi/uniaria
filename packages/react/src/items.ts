/**
 * The React adapter's half for item parts (Listbox spec, Item parts):
 * `getItemProps`, the refs and handlers behind it, and keeping what React
 * commits for a row in step with what the binder wrote. Only the hooks of
 * components that have items bundle it (`Support`, #457).
 */

import type { AnyDefinition, PartProps } from '@uniaria/core';
import { isDevelopmentMode, refreshStyles } from '@uniaria/core/dom';
import type { SyntheticEvent } from 'react';

import { reactEventName } from './props';
import type { Internal, ItemSupport, ReactPartProps } from './use-instance';
import {
  checkOwnership,
  isUnchecked,
  listenNatively,
  liveDefaults,
  reportOverridden,
  toReactAttrs,
} from './use-instance';

interface ItemCache {
  readonly ref: (element: Element | null) => void;
  defaults?: Readonly<Record<string, unknown>>;
  rendered?: { readonly props: PartProps; readonly react: ReactPartProps };
}

/** What a component with items keeps for them. */
export interface ItemState {
  /** Per item part and event type; the key comes from the element. */
  readonly handlers: Map<string, (event: SyntheticEvent) => void>;
  /** Per item part, for `NATIVE_EVENTS`; the key comes from the element. */
  readonly listeners: Map<string, (event: Event) => void>;
  /**
   * Per item part and key: its ref, its live defaults from its first
   * render, and the props it last rendered.
   */
  readonly cache: Map<string, ItemCache>;
  /**
   * Items rendered since the owner last committed, by part and key, with
   * the store's version they rendered at; an item that unmounts leaves.
   */
  readonly rendered: Map<string, number>;
  /**
   * Item elements React attached or detached since the last flush, per part
   * and key: each row has its own ref, so a commit that swaps a range of
   * rows reaches the binder as one batch, in a microtask.
   */
  readonly attaching: Map<
    string,
    {
      readonly part: string;
      readonly key: string;
      element: Element | null;
      /** What it was rendered with, maybe before the last changes. */
      rendered: PartProps | undefined;
    }
  >;
}

/**
 * Hands the binder every item element attached or detached since the last
 * flush: in a microtask, or before the owner's layout effects when the
 * owner rendered in the same commit, so its instance starts and syncs with
 * its items attached.
 */
function flushAttaching(internal: Internal<AnyDefinition>): void {
  const attaching = internal.items?.attaching;
  if (!attaching?.size) return;
  const list = Array.from(attaching.values());
  attaching.clear();
  internal.instance.batch(() => {
    for (const { part, key, element, rendered } of list) {
      refreshStyles(internal.instance, part, key, element, rendered);
      internal.binder.attachItem(part, key, element);
    }
  });
  if (isDevelopmentMode && internal.isStarted) reportOverridden(internal);
}

function itemsOf(internal: Internal<AnyDefinition>): ItemState {
  return (internal.items ??= {
    handlers: new Map(),
    listeners: new Map(),
    cache: new Map(),
    rendered: new Map(),
    attaching: new Map(),
  });
}

/**
 * `getItemProps` for one instance: React props from the cached
 * `connectItem()`, reused while it returns the same object, with handlers
 * stable per part and event type and a ref stable per part and key.
 */
function createGetItemProps(
  internal: () => Internal<AnyDefinition>,
): (part: string, key: string) => ReactPartProps {
  return (part, key) => {
    const { instance, binder } = internal();
    const items = itemsOf(internal());
    const props = instance.connectItem(part as never, key);
    const id = `${part}\n${key}`;
    items.rendered.set(id, instance.getSnapshot());
    let item = items.cache.get(id);
    if (!item) {
      // Not from the cache: as another element takes its place, the old one's
      // detach has deleted it.
      let own: ItemCache;
      const ref = (element: Element | null) => {
        const current = internal();
        const { cache, rendered, attaching, listeners } = itemsOf(current);
        const entry = cache.get(id);
        const props = own.rendered?.props;
        if (isUnchecked(element, current.instance)) {
          checkOwnership(current, part, element!, key, props);
        }
        let listener = listeners.get(part);
        if (!listener) {
          listener = (event: Event) => {
            const target = current.binder.itemOf(
              event.currentTarget as Element,
            );
            if (!target) return;
            current.instance
              .connectItem(target.part as never, target.key)
              .on?.[event.type]?.(event as never);
          };
          listeners.set(part, listener);
        }
        listenNatively(current, id, element, props?.on, listener);
        const pending = attaching.get(id);
        if (pending) {
          pending.element = element;
          pending.rendered = props;
        } else {
          if (attaching.size === 0) {
            queueMicrotask(() => flushAttaching(current));
          }
          attaching.set(id, { part, key, element, rendered: props });
        }
        // An item that unmounts takes its cache with it; a remount gets a
        // new ref, and the old one's detach leaves the new one's alone. Its
        // render record goes too: rows a child component renders commit
        // without the owner, whose layout effect clears the records, so a
        // list scrolled through thousands of rows would keep them all. The
        // rewrite covers the items the owner renders in its own commit.
        if (!element && entry?.ref === ref) {
          cache.delete(id);
          rendered.delete(id);
        }
      };
      item = own = { ref };
      items.cache.set(id, item);
    }
    if (item.rendered?.props === props) return item.rendered.react;
    // From the item's first render only, as a part's: a later default would
    // reset the value attribute, which a form reset goes back to.
    item.defaults ??= liveDefaults(props);
    const result = toReactAttrs(props, { ...item.defaults });
    for (const type of Object.keys(props.on ?? {})) {
      const name = reactEventName(type);
      // Listened for on the element: the ref.
      if (name === undefined) continue;
      const handlerKey = `${part}:${type}`;
      let handler = items.handlers.get(handlerKey);
      if (!handler) {
        handler = (event: SyntheticEvent) => {
          const target = binder.itemOf(event.currentTarget as Element);
          if (!target) return;
          instance
            .connectItem(target.part as never, target.key)
            .on?.[type]?.(event.nativeEvent as never);
        };
        items.handlers.set(handlerKey, handler);
      }
      result[name] = handler;
    }
    const react = { ...result, ref: item.ref } as ReactPartProps;
    item.rendered = { props, react };
    return react;
  };
}

const NO_ITEMS: readonly string[] = [];

/**
 * The items rendered before the store last flushed, which React may have
 * committed with older props than the binder wrote. A flush in the middle
 * of React's commit (a focused item that blurs as React removes its
 * `tabindex`, with the render's props already on the instance) lets the
 * binder write the newer props first, and React then writes the render's
 * over them.
 */
function itemsRenderedBeforeFlush(
  internal: Internal<AnyDefinition>,
): readonly string[] {
  const rendered = internal.items?.rendered;
  if (!rendered?.size) return NO_ITEMS;
  const version = internal.instance.getSnapshot();
  const ids: string[] = [];
  for (const [id, renderedAt] of rendered) {
    if (renderedAt !== version) ids.push(id);
  }
  rendered.clear();
  return ids;
}

/**
 * Has the binder write again each of `ids` whose rendered props are no
 * longer current, since it skips an item whose props it wrote last.
 */
function rewriteStaleItems(
  internal: Internal<AnyDefinition>,
  ids: readonly string[],
): void {
  const { instance, binder, items } = internal;
  for (const id of ids) {
    const rendered = items?.cache.get(id)?.rendered;
    if (!rendered) continue;
    const at = id.indexOf('\n');
    const part = id.slice(0, at);
    const key = id.slice(at + 1);
    if (instance.connectItem(part as never, key) !== rendered.props) {
      binder.rewriteItem(part, key);
    }
  }
}

export const itemSupport: ItemSupport = {
  createGetItemProps,
  flushAttaching,
  itemsRenderedBeforeFlush,
  rewriteStaleItems,
};
