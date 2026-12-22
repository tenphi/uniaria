/**
 * The Vue adapter (design decisions 2 and 9, Vue adapter spec). Internal
 * state never re-renders: each render reads the current part props, and the
 * DOM binder from `@uniaria/core/dom` writes later changes straight to the
 * elements. The store isn't reactive, so reading part props subscribes a
 * render to nothing; a component renders again for state only through
 * `useBehaviorState`, and only when the selected value changes.
 */

import type {
  ActionsOf,
  AnyDefinition,
  Instance,
  ItemPartOf,
  LinkKey,
  OwnerLink,
  PartOf,
  PartProps,
  PropsOf,
} from '@uniaria/core';
import { createInstance, isOwnerDefinition, partRecord } from '@uniaria/core';
import type { Binder, PartProvision } from '@uniaria/core/dom';
import {
  createBinder,
  isDevelopmentMode,
  provideOnParts,
  requestOwner,
  warn,
} from '@uniaria/core/dom';
import type { MaybeRefOrGetter } from 'vue';
import {
  inject,
  isProxy,
  isRef,
  markRaw,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  queuePostFlushCb,
  ssrContextKey,
  useId,
  watch,
} from 'vue';

import { findOwner, injectScope, provideScope } from './owner';
import { liveDefaults, toVueAttrs, vueEventName } from './props';

/** Props to bind onto a part element: attributes, stable handlers, a ref. */
export type VuePartProps = Readonly<Record<string, unknown>> & {
  readonly ref: (target: unknown) => void;
};

export interface BehaviorHandle<D extends AnyDefinition> {
  /** The stable instance: pass it to `useBehaviorState` or as an `owner`. */
  readonly instance: Instance<D>;
  /** The component's public actions, such as a popover's `open()` and `close()`. */
  readonly actions: ActionsOf<D>;
  /** Props for each part, read when the render reads them. */
  readonly parts: Readonly<Record<PartOf<D>, VuePartProps>>;
  /**
   * Props for one item part of one item (Listbox spec, Item parts), read
   * when the render reads them. Later changes reach the element through the
   * binder, so the component rendering the rows doesn't render again for
   * them. An item's live DOM properties render as defaults from its first
   * render, as a part's do.
   */
  getItemProps(part: ItemPartOf<D>, key: string): VuePartProps;
}

/**
 * What `useBehavior` takes as props: a getter, a ref, a reactive object
 * such as the component's own `defineProps()`, or a plain object read once.
 * The change and commit callbacks get `details.event` typed as the DOM
 * event it is (`Event`).
 */
export type BehaviorProps<D extends AnyDefinition> = MaybeRefOrGetter<
  PropsOf<D, Event>
>;

/** An element the binder will get, and the part props it rendered with. */
interface Attaching {
  readonly part: string;
  /** An item part's key; none for a named part. */
  readonly key?: string;
  element: Element | null;
  rendered: PartProps | undefined;
}

/** What a part keeps from one render to the next, once a render read it. */
interface PartCache {
  readonly ref: (target: unknown) => void;
  /** Its live values from the first render. */
  readonly defaults: Readonly<Record<string, unknown>>;
  /** Handles every event of the part. */
  readonly handler: (event: Event) => void;
}

/** What a component with items keeps for them. */
interface ItemState {
  /** Per item part and event type; the key comes from the element. */
  readonly handlers: Map<string, (event: Event) => void>;
  /**
   * Per item part and key: its ref, its live defaults from its first
   * render, and the props it last rendered.
   */
  readonly cache: Map<
    string,
    {
      readonly ref: (target: unknown) => void;
      defaults?: Readonly<Record<string, unknown>>;
      rendered?: { readonly props: PartProps; readonly vue: VuePartProps };
    }
  >;
  /**
   * Items rendered since the last post-patch sync, by part and key, with
   * the store's version they rendered at; an item that unmounts leaves.
   */
  readonly rendered: Map<string, number>;
}

interface Internal<D extends AnyDefinition> {
  readonly instance: Instance<D>;
  readonly binder: Binder;
  /** The parts a render has read. */
  readonly parts: Record<string, PartCache>;
  /** From the first item props a render asks for. */
  items?: ItemState;
  readonly getItemProps: (part: string, key: string) => VuePartProps;
  /**
   * Elements Vue set or cleared through a ref since the last flush, per
   * part, or per item part and key. On first mount Vue calls a ref before
   * the element is in the document, so the binder gets them only once the
   * patch is done (Vue adapter spec, Refs).
   */
  readonly attaching: Map<string, Attaching>;
  /** The element the binder has, per part, or per item part and key. */
  readonly attached: Map<string, Element | null>;
  /** Hands `attaching` to the binder; stable, so Vue queues it once. */
  readonly flush: () => void;
  /** The owner provided on its part elements while started. */
  provision?: PartProvision;
  /** What `connect()` returned for the first render: the parts' `defaults`. */
  first?: Readonly<Record<string, PartProps>>;
  /** Rendering on the server: its renderer provides the SSR context. */
  readonly isServer: boolean;
  rendered?: {
    readonly connected: unknown;
    readonly parts: Readonly<Record<string, VuePartProps>>;
  };
}

/** Elements whose attributes were checked against the render, in development. */
const checked = new WeakMap<Element, object>();

/**
 * The element a ref target stands for: the element, or for a component
 * bound as a part (a router link), its root element.
 */
function toElement(target: unknown): Element | null {
  let node = target;
  if (node && typeof node === 'object' && '$el' in node) node = node.$el;
  return node && typeof node === 'object' && (node as Node).nodeType === 1
    ? (node as Element)
    : null;
}

/**
 * Warns when the element's attributes differ from the part props Vue
 * rendered: the template, or a parent's fallthrough attributes, wrote an
 * attribute the binder owns, which the binder would silently overwrite.
 */
function checkOwnership<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
  element: Element,
  rendered: PartProps | undefined,
): void {
  // A named part keeps an id the template gives it after `v-bind`, and the
  // binder points every reference at it; an item's id is made from its key.
  const isItem =
    internal.instance.definition.itemParts?.includes(part) ?? false;
  for (const [name, value] of Object.entries(rendered?.attrs ?? {})) {
    if (name === 'id' && !isItem) continue;
    const actual = element.getAttribute(name);
    if (actual === (value ?? null)) continue;
    warn(
      `${internal.instance.definition.name}: "${name}" on the ${part} part is ` +
        `written by UniAria, but the element has ${actual === null ? 'none' : `"${actual}"`}. ` +
        'Pass it as a prop, or drop it from the template.',
    );
  }
}

/** Hands the binder every element Vue set or cleared since the last flush. */
function flushAttaching<D extends AnyDefinition>(internal: Internal<D>): void {
  if (internal.attaching.size === 0) return;
  const list = Array.from(internal.attaching);
  internal.attaching.clear();
  internal.instance.batch(() => {
    for (const [id, { part, key, element, rendered }] of list) {
      const { instance } = internal;
      if (element && isDevelopmentMode && checked.get(element) !== instance) {
        checked.set(element, instance);
        checkOwnership(internal, part, element, rendered);
      }
      internal.attached.set(id, element);
      if (key === undefined) internal.binder.attach(part, element);
      else internal.binder.attachItem(part, key, element);
    }
  });
}

/**
 * Records an element for the binder. Vue calls a ref again on every patch of
 * its element, so the same element again is a no-op. A part that moves to an
 * earlier sibling gets its new element first, then `null` as Vue unsets the
 * old one's ref: that `null` doesn't undo the move.
 */
function queueAttaching<D extends AnyDefinition>(
  internal: Internal<D>,
  id: string,
  entry: Attaching,
): void {
  const pending = internal.attaching.get(id);
  if (pending) {
    if (!entry.element && pending.element) return;
    pending.element = entry.element;
    pending.rendered = entry.rendered;
    return;
  }
  if (internal.attached.get(id) === entry.element) return;
  if (internal.attaching.size === 0) queuePostFlushCb(internal.flush);
  internal.attaching.set(id, entry);
}

function itemsOf<D extends AnyDefinition>(internal: Internal<D>): ItemState {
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
function createGetItemProps<D extends AnyDefinition>(
  internal: () => Internal<D>,
): (part: string, key: string) => VuePartProps {
  return (part, key) => {
    const { instance, binder, isServer } = internal();
    const items = itemsOf(internal());
    const props = instance.connectItem(part as never, key);
    const id = `${part}\n${key}`;
    items.rendered.set(id, instance.getSnapshot());
    let item = items.cache.get(id);
    if (!item) {
      const ref = (target: unknown) => {
        const current = internal();
        const element = toElement(target);
        const { cache, rendered } = itemsOf(current);
        const entry = cache.get(id);
        queueAttaching(current, id, {
          part,
          key,
          element,
          rendered: entry?.rendered?.props,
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
      item = { ref };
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

/** A part's ref, live defaults and handler, kept for every later render. */
function partCache<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
): PartCache {
  const { instance, isServer } = internal;
  return {
    ref: (target) =>
      queueAttaching(internal, part, {
        part,
        element: toElement(target),
        rendered: (
          internal.rendered?.connected as
            Readonly<Record<string, PartProps>> | undefined
        )?.[part],
      }),
    // From the first render only: a later one would reset the value
    // attribute, which a form reset goes back to.
    defaults: liveDefaults(internal.first![part]!, isServer),
    // Calls the handler from the latest connect() with the native event.
    handler: (event) => {
      const latest = instance.connect() as Readonly<Record<string, PartProps>>;
      latest[part]?.on?.[event.type]?.(event as never);
    },
  };
}

function toVuePart<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
  props: PartProps,
): VuePartProps {
  const { ref, defaults, handler } = (internal.parts[part] ??= partCache(
    internal,
    part,
  ));
  const result = toVueAttrs(props, { ...defaults });
  for (const type of Object.keys(props.on ?? {})) {
    result[vueEventName(type)] = handler;
  }
  return { ...result, ref } as VuePartProps;
}

/**
 * Each part's Vue props, made when the render first reads the part: most
 * components have parts most uses never render (#457).
 */
function toVueParts<D extends AnyDefinition>(
  internal: Internal<D>,
  connected: Readonly<Record<string, PartProps>>,
): Readonly<Record<string, VuePartProps>> {
  const read: Record<string, VuePartProps> = {};
  return partRecord(
    internal.instance.definition,
    (part) => (read[part] ??= toVuePart(internal, part, connected[part]!)),
  );
}

/** A getter for the props, whichever form they came in. */
function propsReader<P>(source: MaybeRefOrGetter<P> | undefined): () => P {
  if (typeof source === 'function') return source as () => P;
  if (isRef(source)) return () => source.value;
  // A reactive object, such as `defineProps()`: spreading it reads, and so
  // tracks, every key.
  if (isProxy(source)) return () => ({ ...source }) as P;
  const props = (source ?? {}) as P;
  return () => props;
}

/**
 * Creates an instance of `definition` for this component and returns props
 * for its parts. Call it in `setup()`. Props are stored silently before the
 * render reads them and synced after the patch; internal state changes
 * never re-render this component.
 */
export function useBehavior<D extends AnyDefinition>(
  definition: D,
  // Optional when every prop is.
  ...[props]: Partial<PropsOf<D, Event>> extends PropsOf<D, Event>
    ? [props?: NoInfer<BehaviorProps<D>>]
    : [props: NoInfer<BehaviorProps<D>>]
): BehaviorHandle<D> {
  // The runtime types `details.event` as `unknown`: it passes on the DOM
  // event the binder's handlers got, so it is an `Event` here.
  const read = propsReader(props) as () => PropsOf<D>;
  const instance = createInstance(definition, { props: read(), id: useId() });
  markRaw(instance);
  const internal: Internal<D> = {
    instance,
    binder: createBinder(instance),
    parts: {},
    getItemProps: createGetItemProps(() => internal),
    attaching: new Map(),
    attached: new Map(),
    flush: () => {
      flushAttaching(internal);
      // A part rendered after mount, or on another element, answers too.
      internal.provision?.update();
    },
    isServer: inject(ssrContextKey, null) !== null,
  };
  const { binder } = internal;

  // Decision 11: the `owner` prop, else the nearest provided owner during
  // setup (so the first render and the server HTML have it), else the DOM
  // after mount.
  const scope = injectScope();
  const ownerLink = (definition as { owner?: OwnerLink }).owner;
  const scopeOwner = ownerLink
    ? findOwner(scope, ownerLink.definition)
    : undefined;
  if (scopeOwner) instance.link(scopeOwner);
  // Inherited links (a field's form) the same way, unless the key's prop
  // gives the instance, or `null` for none (Form spec, Runtime changes 1).
  const inherited = ((definition.links ?? []) as readonly LinkKey[]).filter(
    (key) => key.isInherited,
  );
  const keysInScope = new Set<LinkKey>();
  for (const key of inherited) {
    const found = findOwner(scope, key);
    if (found) {
      keysInScope.add(key);
      instance.link(found, key);
    }
  }
  provideScope(instance as unknown as Instance, scope);

  let isRunning = false;
  let lookup: (() => void) | null = null;
  /** Inherited links looked up in the DOM, by key. */
  const keyLookups = new Map<LinkKey, () => void>();
  /** Looks up the inherited links neither a prop nor a provide gives. */
  const updateKeyLookups = () => {
    const props = instance.getProps() as Readonly<Record<string, unknown>>;
    const element = definition.parts
      .map((part: string) => instance.element(part as PartOf<D>))
      .find(Boolean) as Element | undefined;
    for (const key of inherited) {
      const isWanted =
        isRunning &&
        element !== undefined &&
        !keysInScope.has(key) &&
        props[key.name] === undefined;
      if (isWanted === keyLookups.has(key)) continue;
      if (!isWanted) {
        keyLookups.get(key)!();
        keyLookups.delete(key);
        continue;
      }
      // Never this instance itself, which may provide the key it takes, as
      // a toolbar does.
      const forget = requestOwner(
        element,
        key,
        (target) => {
          instance.link(target, key);
          instance.sync();
        },
        undefined,
        instance as unknown as Instance,
      );
      keyLookups.set(key, () => {
        forget();
        instance.link(undefined, key);
        instance.sync();
      });
    }
  };
  const isLinkedByDom = () =>
    ownerLink !== undefined &&
    scopeOwner === undefined &&
    (instance.getProps() as { owner?: unknown }).owner === undefined;
  // Looks for the owner through the DOM while neither the `owner` prop nor
  // a provided owner gives one.
  const updateLookup = () => {
    if (isLinkedByDom() === (lookup !== null)) return;
    if (lookup) {
      lookup();
      lookup = null;
      return;
    }
    const element = definition.parts
      .map((part: string) => instance.element(part as PartOf<D>))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    const forget = requestOwner(element, ownerLink!.definition, (owner) => {
      instance.link(owner);
      instance.sync();
    });
    lookup = () => {
      forget();
      instance.link(undefined);
      instance.sync();
    };
  };

  const sync = () => {
    // Before this sync flushes the store itself.
    const flushed = itemsRenderedBeforeFlush(
      internal as Internal<AnyDefinition>,
    );
    flushAttaching(internal);
    instance.sync();
    if (isRunning) updateLookup();
    updateKeyLookups();
    rewriteStaleItems(internal as Internal<AnyDefinition>, flushed);
  };
  watch(
    read,
    (next) => {
      instance.setProps(next);
      queuePostFlushCb(sync);
    },
    { flush: 'pre' },
  );

  let stop: (() => void) | null = null;
  const begin = () => {
    if (stop) return;
    // A first render that read no part has its values all the same.
    internal.first ??= instance.connect();
    flushAttaching(internal);
    // In one batch, so the start's element effects run once the binder has
    // written the parts: an overlay open from the start is `data-entering`
    // as it shows.
    instance.batch(() => {
      instance.start();
      binder.start();
    });
    // Answers owner requests from custom elements and components that find
    // their owner through the DOM, on the part elements as they change.
    const provision = isOwnerDefinition(definition)
      ? provideOnParts(instance as unknown as Instance)
      : undefined;
    provision?.update();
    internal.provision = provision;
    isRunning = true;
    updateLookup();
    updateKeyLookups();
    instance.sync();
    stop = () => {
      isRunning = false;
      lookup?.();
      lookup = null;
      updateKeyLookups();
      provision?.stop();
      internal.provision = undefined;
      binder.stop();
      instance.stop();
    };
  };
  const end = () => {
    stop?.();
    stop = null;
  };
  onMounted(begin);
  onActivated(begin);
  onDeactivated(end);
  onBeforeUnmount(end);

  return markRaw({
    instance,
    actions: instance.actions,
    get parts() {
      const connected = instance.connect();
      internal.first ??= connected;
      if (internal.rendered?.connected !== connected) {
        internal.rendered = {
          connected,
          parts: toVueParts(internal, connected),
        };
      }
      return internal.rendered.parts as BehaviorHandle<D>['parts'];
    },
    getItemProps: internal.getItemProps as BehaviorHandle<D>['getItemProps'],
  });
}
