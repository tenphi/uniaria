/**
 * The React adapter (design decisions 2 and 9). Internal state never
 * re-renders: each part renders once with its current props and a ref, and
 * the DOM binder from `@uniaria/core/dom` writes later changes straight to the
 * element. A component re-renders for state only through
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
  StateOf,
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
import type { SyntheticEvent } from 'react';
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

import { OwnerContext, findOwner } from './owner';
import {
  NATIVE_EVENTS,
  domEventType,
  reactEventName,
  reactPropName,
  reactPropValue,
  reactStyleName,
} from './props';

/** Props to spread onto a part element: attributes, stable handlers, a ref. */
export type ReactPartProps = Readonly<Record<string, unknown>> & {
  readonly ref: (element: Element | null) => void;
};

export interface BehaviorHandle<D extends AnyDefinition> {
  /** The stable instance: pass it to `useBehaviorState` or as an `owner`. */
  readonly instance: Instance<D>;
  /** The component's public actions, such as a popover's `open()` and `close()`. */
  readonly actions: ActionsOf<D>;
  /** Props for each part, from this render. */
  readonly parts: Readonly<Record<PartOf<D>, ReactPartProps>>;
  /**
   * Props for one item part of one item (Listbox spec, Item parts), from
   * this render. Later changes reach the element through the binder, so the
   * component rendering the rows doesn't render again for them. An item's
   * live DOM properties render as defaults from its first render, as a
   * part's do.
   */
  getItemProps(part: ItemPartOf<D>, key: string): ReactPartProps;
}

/**
 * Live DOM properties React renders once as defaults, so it never controls
 * the element; the binder sets them after that.
 */
const DEFAULT_PROPS: Readonly<Record<string, string>> = {
  value: 'defaultValue',
  checked: 'defaultChecked',
};

/** A part's or an item's live properties as React defaults. */
function liveDefaults(props: PartProps): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props.properties ?? {})) {
    const prop = DEFAULT_PROPS[name];
    if (prop && value !== undefined) result[prop] = value;
  }
  return result;
}

/** What a part keeps from one render to the next, once a render read it. */
interface PartCache {
  readonly ref: (element: Element | null) => void;
  /** Its live defaults from the first render. */
  readonly defaults: Readonly<Record<string, unknown>>;
  /** Handles every event of the part. */
  readonly handler: (event: SyntheticEvent) => void;
}

/** What a component with items keeps for them. */
interface ItemState {
  /** Per item part and event type; the key comes from the element. */
  readonly handlers: Map<string, (event: SyntheticEvent) => void>;
  /** Per item part, for `NATIVE_EVENTS`; the key comes from the element. */
  readonly listeners: Map<string, (event: Event) => void>;
  /**
   * Per item part and key: its ref, its live defaults from its first
   * render, and the props it last rendered.
   */
  readonly cache: Map<
    string,
    {
      readonly ref: (element: Element | null) => void;
      defaults?: Readonly<Record<string, unknown>>;
      rendered?: { readonly props: PartProps; readonly react: ReactPartProps };
    }
  >;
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
    { readonly part: string; readonly key: string; element: Element | null }
  >;
}

interface Internal<D extends AnyDefinition> {
  readonly instance: Instance<D>;
  readonly binder: Binder;
  /** The parts a render has read. */
  readonly parts: Record<string, PartCache>;
  /** From the first item props a render asks for. */
  items?: ItemState;
  readonly getItemProps: (part: string, key: string) => ReactPartProps;
  /** The element each part, or item, listens on for `NATIVE_EVENTS`. */
  listened?: Map<string, Element>;
  /** What `connect()` returned for the first render: the parts' `defaults`. */
  first?: Readonly<Record<string, PartProps>>;
  /** Whether the instance's owner came from React context. */
  isLinkedByContext: boolean;
  /** The inherited links that came from React context. */
  keysLinkedByContext?: Set<LinkKey>;
  /** The owner provided on its part elements while started. */
  provision?: PartProvision;
  /** The props of the last render React committed, or of the first render. */
  committed: BehaviorProps<D>;
  /** The handle and props of the latest render, committed or not. */
  latest?: object;
  latestProps?: BehaviorProps<D>;
  rendered?: {
    readonly connected: unknown;
    readonly parts: Readonly<Record<string, ReactPartProps>>;
  };
}

/**
 * What `useBehavior` takes as props: the definition's props, with
 * `details.event` typed as the DOM event it is (`Event`) in the change and
 * commit callbacks.
 */
export type BehaviorProps<D extends AnyDefinition> = PropsOf<D, Event>;

/**
 * Instances whose new props `useBehavior` is syncing after a commit. React's
 * `useSyncExternalStore` records the snapshot it rendered only in a passive
 * effect, so a notification from this layout-effect sync is compared with the
 * previous snapshot, and a component whose render already showed the new
 * props would render again with the same value.
 */
const syncing = new WeakSet<object>();

/**
 * Instances a render gave props in this task (#255). React may never commit a
 * render: a transition it throws away, interrupts or keeps suspended, one an
 * urgent update supersedes, a sibling that suspends. So the render's props
 * last until the end of the task, which renders and commits run in, and the
 * instance then goes back to the props of its last commit: a handler, a
 * flush, a timer or an action never reads props the page doesn't show. The
 * commit gives the render's props back.
 */
const rendered = new Set<Internal<AnyDefinition>>();

/** Elements whose attributes were checked against the render, in development. */
const checked = new WeakMap<Element, object>();

/** Whether `element` is new to `instance`, which has seen it from now on. */
function isUnchecked(element: Element | null, instance: object): boolean {
  if (!element || !isDevelopmentMode) return false;
  if (checked.get(element) === instance) return false;
  checked.set(element, instance);
  return true;
}

/** The instance behind each handle `useBehavior` returned. */
const internalOf = new WeakMap<object, Internal<AnyDefinition>>();

/** Gives the instance a render's props until the end of the task. */
function applyProps(internal: Internal<AnyDefinition>, props: object): void {
  if (internal.instance.getProps() === props) return;
  internal.instance.setProps(props as never);
  if (rendered.size === 0) queueMicrotask(restoreCommitted);
  rendered.add(internal);
}

/**
 * Silent, like `setProps()` during render: nothing outside the render has
 * read its props yet.
 */
function restoreCommitted(): void {
  for (const internal of rendered) applyProps(internal, internal.committed);
  rendered.clear();
}

// Layout effects attach the binder before paint; on the server they never
// run, and React 18 would warn about them.
const useIsomorphicLayoutEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Warns when the element's attributes differ from the part props React just
 * rendered: the consumer wrote an attribute the binder owns, which the binder
 * would silently overwrite.
 */
function checkOwnership<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
  element: Element,
  rendered: PartProps | undefined = (
    internal.rendered?.connected as
      Readonly<Record<string, PartProps>> | undefined
  )?.[part],
): void {
  // A named part keeps an id the JSX gives it after the spread, and the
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
        'Pass it as a prop, or drop it from the JSX.',
    );
  }
}

/**
 * Listens on a part's element, under `id` (the part, or an item's part and
 * key), for the `NATIVE_EVENTS` its props handle as it attaches, which React
 * has no prop for, and no longer on the element `id` had before.
 */
function listenNatively(
  internal: Pick<Internal<AnyDefinition>, 'listened'>,
  id: string,
  element: Element | null,
  on: PartProps['on'],
  listener: (event: Event) => void,
): void {
  const previous = internal.listened?.get(id);
  if (previous === element) return;
  internal.listened?.delete(id);
  for (const type of NATIVE_EVENTS) {
    previous?.removeEventListener(type, listener);
    if (!element || !on?.[type]) continue;
    element.addEventListener(type, listener);
    (internal.listened ??= new Map()).set(id, element);
  }
}

/** Attributes and style as React props. */
function toReactAttrs(
  props: PartProps,
  result: Record<string, unknown>,
): Record<string, unknown> {
  for (const [name, value] of Object.entries(props.attrs)) {
    if (value === undefined) continue;
    const prop = reactPropName(name);
    result[prop] = reactPropValue(prop, value);
  }
  if (props.style) {
    const style: Record<string, string> = {};
    for (const [name, value] of Object.entries(props.style)) {
      if (value !== undefined) style[reactStyleName(name)] = value;
    }
    result.style = style;
  }
  return result;
}

/**
 * Hands the binder every item element attached or detached since the last
 * flush: in a microtask, or before the owner's layout effects when the
 * owner rendered in the same commit, so its instance starts and syncs with
 * its items attached.
 */
function flushAttaching<D extends AnyDefinition>(internal: Internal<D>): void {
  const attaching = internal.items?.attaching;
  if (!attaching?.size) return;
  const list = Array.from(attaching.values());
  attaching.clear();
  internal.instance.batch(() => {
    for (const { part, key, element } of list) {
      internal.binder.attachItem(part, key, element);
    }
  });
}

function itemsOf<D extends AnyDefinition>(internal: Internal<D>): ItemState {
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
function createGetItemProps<D extends AnyDefinition>(
  internal: () => Internal<D>,
): (part: string, key: string) => ReactPartProps {
  return (part, key) => {
    const { instance, binder } = internal();
    const items = itemsOf(internal());
    const props = instance.connectItem(part as never, key);
    const id = `${part}\n${key}`;
    items.rendered.set(id, instance.getSnapshot());
    let item = items.cache.get(id);
    if (!item) {
      const ref = (element: Element | null) => {
        const current = internal();
        const { cache, rendered, attaching, listeners } = itemsOf(current);
        const entry = cache.get(id);
        if (isUnchecked(element, current.instance)) {
          checkOwnership(current, part, element!, entry?.rendered?.props);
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
        listenNatively(
          current,
          id,
          element,
          entry?.rendered?.props.on,
          listener,
        );
        const pending = attaching.get(id);
        if (pending) pending.element = element;
        else {
          if (attaching.size === 0) {
            queueMicrotask(() => flushAttaching(current));
          }
          attaching.set(id, { part, key, element });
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
      item = { ref };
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

/** A part's ref, live defaults and handlers, kept for every later render. */
function partCache<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
): PartCache {
  const { instance, binder } = internal;
  const latest = () =>
    (instance.connect() as Readonly<Record<string, PartProps>>)[part];
  const listener = (event: Event) =>
    latest()?.on?.[event.type]?.(event as never);
  return {
    ref: (element) => {
      // Once per element: one attached again (StrictMode does) carries what
      // the binder wrote since the render.
      if (isUnchecked(element, instance)) {
        checkOwnership(internal, part, element!);
      }
      listenNatively(internal, part, element, latest()?.on, listener);
      binder.attach(part, element);
    },
    // From the first render only: a later default would reset the value
    // attribute, which a form reset goes back to.
    defaults: liveDefaults(internal.first![part]!),
    // Calls the handler from the latest connect() with the native event.
    handler: (event) => {
      const on = latest()?.on;
      const type = on && domEventType(event.type, on);
      if (type) on[type]!(event.nativeEvent as never);
    },
  };
}

function toReactPart<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
  props: PartProps,
): ReactPartProps {
  const { ref, defaults, handler } = (internal.parts[part] ??= partCache(
    internal,
    part,
  ));
  const result = toReactAttrs(props, { ...defaults });
  for (const type of Object.keys(props.on ?? {})) {
    const name = reactEventName(type);
    // Listened for on the element: the ref.
    if (name !== undefined) result[name] = handler;
  }
  result.ref = ref;
  return result as ReactPartProps;
}

/**
 * Each part's React props, made when the JSX first reads the part: most
 * components have parts most uses never render (#457).
 */
function toReactParts<D extends AnyDefinition>(
  internal: Internal<D>,
  connected: Readonly<Record<string, PartProps>>,
): Readonly<Record<string, ReactPartProps>> {
  const read: Record<string, ReactPartProps> = {};
  return partRecord(
    internal.instance.definition,
    (part) => (read[part] ??= toReactPart(internal, part, connected[part]!)),
  );
}

/**
 * Creates an instance of `definition` for this component and returns props
 * for its parts. Props are stored silently during render and synced after
 * commit; internal state changes never re-render this component.
 */
export function useBehavior<D extends AnyDefinition>(
  definition: D,
  props: NoInfer<BehaviorProps<D>>,
): BehaviorHandle<D> {
  const id = useId();
  const ref = useRef<Internal<D> | null>(null);
  if (ref.current?.instance.definition !== definition) {
    // The runtime types `details.event` as `unknown`: it passes on the DOM
    // event the binder's handlers got, so it is an `Event` here.
    const instance = createInstance(definition, {
      props: props as PropsOf<D>,
      id,
    });
    ref.current = {
      instance,
      binder: createBinder(instance),
      parts: {},
      getItemProps: createGetItemProps(() => ref.current!),
      isLinkedByContext: false,
      committed: props,
    };
  } else {
    applyProps(ref.current as Internal<AnyDefinition>, props);
  }
  const internal = ref.current;
  const { instance, binder } = internal;

  // Decision 11: the `owner` prop, else React context during render (so the
  // first render and SSR have it), else the DOM after mount.
  const scope = useContext(OwnerContext);
  const ownerLink = (definition as { owner?: OwnerLink }).owner;
  const contextOwner = ownerLink
    ? findOwner(scope, ownerLink.definition)
    : undefined;
  if (contextOwner) {
    instance.link(contextOwner);
    internal.isLinkedByContext = true;
  } else if (internal.isLinkedByContext) {
    instance.link(undefined);
    internal.isLinkedByContext = false;
  }
  const isLinkedByDom =
    ownerLink !== undefined &&
    contextOwner === undefined &&
    (props as { owner?: unknown }).owner === undefined;

  // Inherited links (a field's form) the same way, unless the key's prop
  // gives the instance, or `null` for none (Form spec, Runtime changes 1).
  const keysByDom: LinkKey[] = [];
  for (const key of (definition.links ?? []) as readonly LinkKey[]) {
    if (!key.isInherited) continue;
    const own = (props as Readonly<Record<string, unknown>>)[key.name];
    const found = own === undefined ? findOwner(scope, key) : undefined;
    if (found) {
      instance.link(found, key);
      (internal.keysLinkedByContext ??= new Set()).add(key);
    } else {
      if (internal.keysLinkedByContext?.delete(key)) {
        instance.link(undefined, key);
      }
      if (own === undefined) keysByDom.push(key);
    }
  }
  const keysByDomName = keysByDom.map((key) => key.name).join(' ');

  useIsomorphicLayoutEffect(() => {
    flushAttaching(internal);
    // In one batch, so the start's element effects run once the binder has
    // written the parts: an overlay open from the start is `data-entering`
    // as it shows.
    instance.batch(() => {
      instance.start();
      binder.start();
    });
    // Answers owner requests from custom elements and React components that
    // find their owner through the DOM, on the part elements as they change.
    const provision = isOwnerDefinition(definition)
      ? provideOnParts(instance as unknown as Instance)
      : undefined;
    provision?.update();
    internal.provision = provision;
    return () => {
      provision?.stop();
      internal.provision = undefined;
      binder.stop();
      instance.stop();
    };
  }, [instance, binder]);

  useIsomorphicLayoutEffect(() => {
    if (!isLinkedByDom) return;
    const element = definition.parts
      .map((part: string) => instance.element(part as PartOf<D>))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    const forget = requestOwner(element, ownerLink!.definition, (owner) => {
      instance.link(owner);
      instance.sync();
    });
    return () => {
      forget();
      instance.link(undefined);
      instance.sync();
    };
  }, [instance, isLinkedByDom]);

  useIsomorphicLayoutEffect(() => {
    if (keysByDom.length === 0) return;
    const element = definition.parts
      .map((part: string) => instance.element(part as PartOf<D>))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    // Never this instance itself, which may provide the key it takes, as a
    // toolbar does.
    const forgets = keysByDom.map((key) =>
      requestOwner(
        element,
        key,
        (target) => {
          instance.link(target, key);
          instance.sync();
        },
        undefined,
        instance as unknown as Instance,
      ),
    );
    return () => {
      for (const forget of forgets) forget();
      for (const key of keysByDom) instance.link(undefined, key);
      instance.sync();
    };
    // By name: `keysByDom` is a new array every render.
  }, [instance, keysByDomName]);

  useIsomorphicLayoutEffect(() => {
    // This render's props, which the end of a task between render and
    // commit gave back (`rendered`).
    internal.committed = props;
    // Before this effect flushes the store itself.
    const flushed = itemsRenderedBeforeFlush(
      internal as Internal<AnyDefinition>,
    );
    applyProps(internal as Internal<AnyDefinition>, props);
    flushAttaching(internal);
    // A part rendered after mount, or on another element, answers too.
    internal.provision?.update();
    syncing.add(instance);
    try {
      instance.sync();
    } finally {
      syncing.delete(instance);
    }
    rewriteStaleItems(internal as Internal<AnyDefinition>, flushed);
  });

  const connected = instance.connect();
  internal.first ??= connected;
  if (internal.rendered?.connected !== connected) {
    internal.rendered = {
      connected,
      parts: toReactParts(internal, connected),
    };
  }

  const handle = {
    instance,
    actions: instance.actions,
    parts: internal.rendered.parts as BehaviorHandle<D>['parts'],
    getItemProps: internal.getItemProps as BehaviorHandle<D>['getItemProps'],
  };
  internalOf.set(handle, internal as Internal<AnyDefinition>);
  internal.latest = handle;
  internal.latestProps = props;
  return handle;
}

/**
 * Reads one value of an instance's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`). Takes the instance or the handle
 * `useBehavior` returned.
 */
export function useBehaviorState<D extends AnyDefinition, T>(
  source: Instance<D> | BehaviorHandle<D>,
  selector: (state: StateOf<D>) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const instance = 'instance' in source ? source.instance : source;
  const cache = useRef<{
    state: StateOf<D>;
    selector: (state: StateOf<D>) => T;
    value: T;
  } | null>(null);

  // The selected value is the snapshot, so it must be stable between
  // changes: reuse it while the state object is the same, or while the new
  // selection is equal to the last one.
  const owning = internalOf.get(source);
  const getSnapshot = (): T => {
    // The props of the latest render, when it returned the handle, which
    // the end of a task may have given back (`rendered`): React reads a
    // transition's snapshots again once it has rendered, and renders it
    // again in full, without yielding, if one changed. An older render's
    // never: React calls the previous one's until its passive effects run.
    if (owning?.latest === source) applyProps(owning, owning.latestProps!);
    const state = instance.getState();
    const last = cache.current;
    if (last?.state === state && last.selector === selector) return last.value;
    const value = selector(state);
    const stable = last && isEqual(last.value, value) ? last.value : value;
    cache.current = { state, selector, value: stable };
    return stable;
  };

  // The committed value and snapshot function. Insertion effects run before
  // every layout effect, so they are current when `useBehavior` syncs.
  const committed = useRef<{ value: T; getSnapshot: () => T } | null>(null);

  // Skips the notification from the prop sync after a commit when this hook
  // already rendered the value it would bring (see `syncing`). A change the
  // sync itself makes, such as hover ending on disable, still re-renders.
  const subscribe = useCallback(
    (onChange: () => void) =>
      instance.subscribe(() => {
        const last = committed.current;
        if (
          syncing.has(instance) &&
          last &&
          Object.is(last.value, last.getSnapshot())
        ) {
          return;
        }
        onChange();
      }),
    [instance],
  );

  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useInsertionEffect(() => {
    committed.current = { value, getSnapshot };
  });
  return value;
}
