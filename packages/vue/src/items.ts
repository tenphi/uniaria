/**
 * The Vue adapter's half for item parts (Listbox spec, Item parts):
 * `getItemProps`, the refs and handlers behind it, and keeping what Vue
 * patches for a row in step with what the binder wrote. Only the composables
 * of components that have items bundle it (`Support`, #457).
 */

import type { AnyDefinition, PartProps } from '@uniaria/core';
import { refreshStyles } from '@uniaria/core/dom';

import { liveDefaults, toVueAttrs, vueEventName } from './props';
import type {
  GetItemProps,
  Internal,
  ItemSupport,
  VuePartProps,
} from './use-instance';
import { queueAttaching, toElement } from './use-instance';

interface ItemCache {
  readonly ref: (target: unknown) => void;
  defaults?: Readonly<Record<string, unknown>>;
  rendered?: { readonly props: PartProps; readonly vue: VuePartProps };
}

/** What a component with items keeps for them. */
export interface ItemState {
  /** Per item part and event type; the key comes from the element. */
  readonly handlers: Map<string, (event: Event) => void>;
  /**
   * Per item part and key: its ref, its live defaults from its first
   * render, and the props it last rendered.
   */
  readonly cache: Map<string, ItemCache>;
  /**
   * Items rendered since the last post-patch sync, by part and key, with
   * the store's version they rendered at; an item that unmounts leaves.
   */
  readonly rendered: Map<string, number>;
}

function itemsOf(internal: Internal<AnyDefinition>): ItemState {
  return (internal.items ??= {
    handlers: new Map(),
    cache: new Map(),
    rendered: new Map(),
  });
}

/**
 * `getItemProps` for one instance: Vue props from the cached
 * `connectItem()`, reused while it returns the same object, with handlers
 * stable per part and event type and a ref stable per part and key.
 */
function createGetItemProps(
  internal: () => Internal<AnyDefinition>,
): GetItemProps {
  return (part, key) => {
    const { instance, binder, isServer } = internal();
    const items = itemsOf(internal());
    const props = instance.connectItem(part as never, key);
    const id = `${part}\n${key}`;
    items.rendered.set(id, instance.getSnapshot());
    let item = items.cache.get(id);
    if (!item) {
      // Not from the cache: as another element takes its place, the old one's
      // detach may have deleted it.
      let own: ItemCache;
      const ref = (target: unknown) => {
        const current = internal();
        const element = toElement(target);
        const { cache, rendered } = itemsOf(current);
        const entry = cache.get(id);
        queueAttaching(current, id, {
          part,
          key,
          element,
          rendered: own.rendered?.props,
          refresh: refreshStyles,
        });
        // An item that unmounts takes its cache with it; a remount gets a
        // new ref, and the old one's detach leaves the new one's alone. Its
        // render record goes too, so rows scrolled through between two
        // syncs don't pile up.
        if (!element && entry?.ref === ref) {
          cache.delete(id);
          rendered.delete(id);
        }
      };
      item = own = { ref };
      items.cache.set(id, item);
    }
    if (item.rendered?.props === props) return item.rendered.vue;
    // From the item's first render only, as a part's: a later one would
    // reset the value attribute, which a form reset goes back to.
    item.defaults ??= liveDefaults(props, isServer);
    const result = toVueAttrs(props, { ...item.defaults });
    for (const type of Object.keys(props.on ?? {})) {
      const handlerKey = `${part}:${type}`;
      let handler = items.handlers.get(handlerKey);
      if (!handler) {
        handler = (event: Event) => {
          const target = binder.itemOf(event.currentTarget as Element);
          if (!target) return;
          instance
            .connectItem(target.part as never, target.key)
            .on?.[type]?.(event as never);
        };
        items.handlers.set(handlerKey, handler);
      }
      result[vueEventName(type)] = handler;
    }
    const vue = { ...result, ref: item.ref } as VuePartProps;
    item.rendered = { props, vue };
    return vue;
  };
}

const NO_ITEMS: readonly string[] = [];

/**
 * The items rendered before the store last flushed, which Vue may have
 * patched with older props than the binder wrote. Vue's patch removes an
 * element's old attributes before it sets the new ones, so a flush in the
 * middle of it (a focused item that blurs as Vue removes its `tabindex`,
 * with the render's props already on the instance) lets the binder write
 * the newer props first, and Vue then sets the render's over them.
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
  itemsRenderedBeforeFlush,
  rewriteStaleItems,
};
