/**
 * The Vue adapter (design decisions 2 and 9, Vue adapter spec), behind
 * `useBehavior` and every component's own composable. Internal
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
  PartOf,
  PartProps,
  PropsOf,
} from '@uniaria/core';
import { createInstance, isOwnerDefinition, partRecord } from '@uniaria/core';
import type { Binder } from '@uniaria/core/dom';
import { createBinder, isDevelopmentMode, warn } from '@uniaria/core/dom';
import type { MaybeRefOrGetter, VNode } from 'vue';
import {
  inject,
  isProxy,
  isRef,
  markRaw,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  onUpdated,
  queuePostFlushCb,
  ssrContextKey,
  useId,
  watch,
} from 'vue';

import type { ItemState } from './items';
import { attributeOf, liveDefaults, toVueAttrs, vueEventName } from './props';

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

/** An attribute the consumer wrote over a part's, as the element had it. */
interface Overridden {
  readonly part: string;
  /** An item part's key; none for a named part. */
  readonly key: string | undefined;
  readonly name: string;
  readonly actual: string | null;
}

export interface Internal<D extends AnyDefinition> {
  readonly instance: Instance<D>;
  readonly binder: Binder;
  /** The parts a render has read. */
  readonly parts: Record<string, PartCache>;
  /** From the first item props a render asks for. */
  items?: ItemState;
  readonly getItemProps: GetItemProps;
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
  /** In development: what to report once the definition saw the element. */
  overridden?: Overridden[];
  /** Whether the binder writes to an element as it attaches. */
  isStarted?: boolean;
  /** With owner support: the lookups, and what this one provides. */
  owners?: OwnerLookups;
  /** What `connect()` returned for the first render: the parts' `defaults`. */
  first?: Readonly<Record<string, PartProps>>;
  /** Rendering on the server: its renderer provides the SSR context. */
  readonly isServer: boolean;
  rendered?: {
    readonly connected: unknown;
    readonly parts: Readonly<Record<string, VuePartProps>>;
  };
}

export type GetItemProps = (part: string, key: string) => VuePartProps;

/** What item parts need of the adapter (`./items`). */
export interface ItemSupport {
  createGetItemProps(internal: () => Internal<AnyDefinition>): GetItemProps;
  /** The items Vue may have patched with older props than the binder's. */
  itemsRenderedBeforeFlush(
    internal: Internal<AnyDefinition>,
  ): readonly string[];
  /** Has the binder write those again. */
  rewriteStaleItems(
    internal: Internal<AnyDefinition>,
    ids: readonly string[],
  ): void;
}

/** One component's owner and inherited links, and the owner it is itself. */
export interface OwnerLookups {
  start(): void;
  /** After new props: a prop may give an owner, or stop giving one. */
  update(): void;
  /** A part rendered after mount, or on another element, answers too. */
  updateParts(): void;
  stop(): void;
}

/** What owners and inherited links need of the adapter (`./owners`). */
export interface OwnerSupport {
  /** Links what the scope provides. Called in `setup()`. */
  setupOwners(internal: Internal<AnyDefinition>): OwnerLookups;
}

/**
 * The halves of the adapter only some definitions need. A component's own
 * composable names those it does, so it bundles no more (#457);
 * `useBehavior` takes any definition, so it has both.
 */
export interface Support {
  readonly items?: ItemSupport;
  readonly owners?: OwnerSupport;
}

/** Elements whose attributes were checked against the render, in development. */
const checked = new WeakMap<Element, object>();

/**
 * The element a ref target stands for: the element, or for a component
 * bound as a part (a router link), its root element.
 */
export function toElement(target: unknown): Element | null {
  let node = target;
  if (node && typeof node === 'object' && '$el' in node) node = node.$el;
  return node && typeof node === 'object' && (node as Node).nodeType === 1
    ? (node as Element)
    : null;
}

/**
 * Notes where the element was given other attributes than the part props Vue
 * just rendered: the template, or a parent's fallthrough attributes, wrote an
 * attribute the binder owns, which it would silently overwrite. What counts is
 * what they passed, which Vue keeps on the element in development, and not what
 * the element has: a page that hydrates keeps the server's attributes, also
 * where the client renders another state, such as a draft (#709).
 * `reportOverridden()` tells, once the definition has seen the element, since
 * it may keep the consumer's, as Menu's trigger keeps its `aria-haspopup`.
 */
function checkOwnership<D extends AnyDefinition>(
  internal: Internal<D>,
  { part, key, rendered }: Attaching,
  element: Element,
): void {
  const given = (element as { __vnode?: VNode }).__vnode?.props;
  for (const [name, value] of Object.entries(rendered?.attrs ?? {})) {
    // A named part keeps an id the template gives it after `v-bind`, and the
    // binder points every reference at it; an item's id is made from its key.
    if (name === 'id' && key === undefined) continue;
    const actual = given
      ? attributeOf(name, given[name])
      : element.getAttribute(name);
    if (actual === (value ?? null)) continue;
    (internal.overridden ??= []).push({ part, key, name, actual });
  }
}

/**
 * Warns about what `checkOwnership()` noted and the definition doesn't keep:
 * as the instance starts, before the binder writes, or for a part that
 * attaches later, right after it did.
 */
function reportOverridden<D extends AnyDefinition>(
  internal: Internal<D>,
): void {
  const list = internal.overridden?.splice(0);
  if (!list?.length) return;
  const { instance } = internal;
  const connected = instance.connect() as Readonly<Record<string, PartProps>>;
  for (const { part, key, name, actual } of list) {
    const props =
      key === undefined
        ? connected[part]
        : instance.connectItem(part as never, key);
    const attrs = props?.attrs ?? {};
    if (!(name in attrs) || (attrs[name] ?? null) === actual) continue;
    warn(
      `${instance.definition.name}: "${name}" on the ${part} part is ` +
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
    for (const [id, entry] of list) {
      const { part, key, element } = entry;
      const { instance } = internal;
      if (element && isDevelopmentMode && checked.get(element) !== instance) {
        checked.set(element, instance);
        checkOwnership(internal, entry, element);
      }
      internal.attached.set(id, element);
      if (key === undefined) internal.binder.attach(part, element);
      else internal.binder.attachItem(part, key, element);
    }
  });
  if (isDevelopmentMode && internal.isStarted) reportOverridden(internal);
}

/**
 * Records an element for the binder. Vue calls a ref again on every patch of
 * its element, so the same element again is a no-op. A part that moves to an
 * earlier sibling gets its new element first, then `null` as Vue unsets the
 * old one's ref: that `null` doesn't undo the move.
 */
export function queueAttaching<D extends AnyDefinition>(
  internal: Internal<D>,
  id: string,
  entry: Attaching,
): void {
  const pending = internal.attaching.get(id);
  if (pending) {
    if (!entry.element && pending.element) return;
    pending.element = entry.element;
    pending.rendered = entry.rendered;
    // Last, as it is the latest: an earlier patch of this flush may have
    // given the element to another item, which this one takes it from (#607).
    internal.attaching.delete(id);
    internal.attaching.set(id, pending);
    return;
  }
  // An item's element may have gone to another item meanwhile, under index
  // keys, and the binder took it from this one: it knows who has it.
  if (entry.key !== undefined && entry.element) {
    const held = internal.binder.itemOf(entry.element);
    if (held?.part === entry.part && held.key === entry.key) return;
  } else if (internal.attached.get(id) === entry.element) return;
  if (internal.attaching.size === 0) queuePostFlushCb(internal.flush);
  internal.attaching.set(id, entry);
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

/** `getItemProps` of a component without items. */
const noItems: GetItemProps = (part) => {
  throw new Error(`[uniaria] this component has no item part "${part}".`);
};

/** In development: what `definition` needs is there. */
function checkSupport(definition: AnyDefinition, support: Support): void {
  const isMissing =
    (!support.items && definition.itemParts !== undefined) ||
    (!support.owners &&
      (definition.owner !== undefined ||
        definition.links?.some((key) => key.isInherited) ||
        isOwnerDefinition(definition)));
  if (!isMissing) return;
  warn(
    `${definition.name}: its composable leaves out what it needs for items ` +
      `or owners. Call useBehavior() with the definition instead.`,
  );
}

/** `useBehavior()` with only the halves of the adapter `support` names. */
export function useInstance<D extends AnyDefinition>(
  definition: D,
  props: BehaviorProps<D> | undefined,
  { items, owners }: Support,
): BehaviorHandle<D> {
  // The runtime types `details.event` as `unknown`: it passes on the DOM
  // event the binder's handlers got, so it is an `Event` here.
  const read = propsReader(props) as () => PropsOf<D>;
  const instance = createInstance(definition, { props: read(), id: useId() });
  markRaw(instance);
  if (isDevelopmentMode) checkSupport(definition, { items, owners });
  const internal: Internal<D> = {
    instance,
    binder: createBinder(instance),
    parts: {},
    getItemProps:
      items?.createGetItemProps(
        () => internal as unknown as Internal<AnyDefinition>,
      ) ?? noItems,
    attaching: new Map(),
    attached: new Map(),
    flush: () => {
      flushAttaching(internal);
      internal.owners?.updateParts();
    },
    isServer: inject(ssrContextKey, null) !== null,
  };
  const { binder } = internal;
  // Most of the adapter takes any definition's.
  const any = internal as unknown as Internal<AnyDefinition>;
  internal.owners = owners?.setupOwners(any);

  const sync = () => {
    // Before this sync flushes the store itself.
    const flushed = items?.itemsRenderedBeforeFlush(any);
    flushAttaching(internal);
    instance.sync();
    internal.owners?.update();
    if (flushed) items!.rewriteStaleItems(any, flushed);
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
      if (isDevelopmentMode) reportOverridden(internal);
      binder.start();
    });
    internal.isStarted = true;
    internal.owners?.start();
    instance.sync();
    stop = () => {
      internal.isStarted = false;
      binder.stop();
      instance.stop();
      // After the stop: a field that still runs would report what it shows
      // without its form (#678).
      internal.owners?.stop();
    };
  };
  const end = () => {
    // Before the stop, which calls the app's `onFocusChange`: an error there
    // must not keep the component from starting again.
    const running = stop;
    stop = null;
    running?.();
  };
  onUpdated(binder.layBases);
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
