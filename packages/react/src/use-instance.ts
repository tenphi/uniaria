/**
 * The React adapter (design decisions 2 and 9), behind `useBehavior` and
 * every component's own hook. Internal state never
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
  noteServed,
  warn,
} from '@uniaria/core/dom';
import type { SyntheticEvent } from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

import type { ItemState } from './items';
import type { WantedOwners } from './owners';
import {
  NATIVE_EVENTS,
  attributeOf,
  domEventType,
  givenProps,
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

/**
 * A part's or an item's live properties as React defaults, from its first
 * render: a later default would reset the value attribute, which a form reset
 * goes back to.
 *
 * A hidden input has no value besides its default, and React writes that
 * again each time it updates the element: also from a child that renders with
 * older props, or from a render that commits late (#659). So its default is
 * read from `latest` as React turns it into text, which is when it writes it.
 */
export function liveDefaults(
  props: PartProps,
  latest: () => PartProps | undefined,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props.properties ?? {})) {
    const prop = DEFAULT_PROPS[name];
    if (prop && value !== undefined) result[prop] = value;
  }
  if ('defaultValue' in result && props.attrs.type === 'hidden') {
    result.defaultValue = {
      toString: () => String(latest()?.properties?.value ?? ''),
    };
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
  /** The element each part, or item, listens on for `NATIVE_EVENTS`. */
  listened?: Map<string, Element>;
  /** What `connect()` returned for the first render: the parts' `defaults`. */
  first?: Readonly<Record<string, PartProps>>;
  /** In development: what to report once the definition saw the element. */
  overridden?: Overridden[];
  /** Whether the binder writes to an element as it attaches. */
  isStarted?: boolean;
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

type GetItemProps = (part: string, key: string) => ReactPartProps;

/** What item parts need of the adapter (`./items`). */
export interface ItemSupport {
  createGetItemProps(internal: () => Internal<AnyDefinition>): GetItemProps;
  /** Hands the binder the item elements React attached or detached. */
  flushAttaching(internal: Internal<AnyDefinition>): void;
  /** The items React may have committed with older props than the binder's. */
  itemsRenderedBeforeFlush(
    internal: Internal<AnyDefinition>,
  ): readonly string[];
  /** Has the binder write those again. */
  rewriteStaleItems(
    internal: Internal<AnyDefinition>,
    ids: readonly string[],
  ): void;
}

/** What owners and inherited links need of the adapter (`./owners`). */
export interface OwnerSupport {
  useContextOwners(
    internal: Internal<AnyDefinition>,
    props: object,
  ): WantedOwners;
  useDomOwners(internal: Internal<AnyDefinition>, wanted: WantedOwners): void;
  /** Answers who looks for this instance in the DOM, if anyone may. */
  provide(instance: Instance): PartProvision | undefined;
}

/**
 * The halves of the adapter only some definitions need. A component's own
 * hook names those it does, so it bundles no more (#457); `useBehavior`
 * takes any definition, so it has both.
 */
export interface Support {
  readonly items?: ItemSupport;
  readonly owners?: OwnerSupport;
}

/**
 * What `useBehavior` takes as props: the definition's props, with
 * `details.event` typed as the DOM event it is (`Event`) in the change and
 * commit callbacks.
 */
export type BehaviorProps<D extends AnyDefinition> = PropsOf<D, Event>;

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

/**
 * Whether `element` is new to `instance`, which has seen it from now on. Check
 * `isDevelopmentMode` before it, so that a production bundle drops the check.
 */
export function isUnchecked(
  element: Element | null,
  instance: object,
): boolean {
  if (!element) return false;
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
export const useIsomorphicLayoutEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Notes where the element was given other attributes than the part props React
 * just rendered: the consumer wrote an attribute the binder owns, which it would
 * silently overwrite. What counts is what the JSX passed, not what the element
 * has: a page that hydrates keeps the server's attributes, also where the client
 * renders another state, such as a draft (#709). `reportOverridden()` tells, once the definition has seen
 * the element, since it may keep the consumer's, as Menu's trigger keeps its
 * `aria-haspopup`.
 */
export function checkOwnership<D extends AnyDefinition>(
  internal: Internal<D>,
  part: string,
  element: Element,
  key?: string,
  rendered: PartProps | undefined = (
    internal.rendered?.connected as
      Readonly<Record<string, PartProps>> | undefined
  )?.[part],
): void {
  const given = givenProps(element);
  for (const [name, value] of Object.entries(rendered?.attrs ?? {})) {
    // A named part keeps an id the JSX gives it after the spread, and the
    // binder points every reference at it; an item's id is made from its key.
    if (name === 'id' && key === undefined) continue;
    const prop = reactPropName(name);
    const actual = given
      ? attributeOf(prop, given[prop])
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
export function reportOverridden<D extends AnyDefinition>(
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
        'Pass it as a prop, or drop it from the JSX.',
    );
  }
}

/**
 * Listens on a part's element, under `id` (the part, or an item's part and
 * key), for the `NATIVE_EVENTS` its props handle as it attaches, which React
 * has no prop for, and no longer on the element `id` had before.
 */
export function listenNatively(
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
export function toReactAttrs(
  props: PartProps,
  result: Record<string, unknown>,
): Record<string, unknown> {
  for (const [name, value] of Object.entries(props.attrs)) {
    if (value === undefined) continue;
    const prop = reactPropName(name);
    result[prop] = reactPropValue(prop, value);
  }
  if (props.style || props.baseStyle) {
    const style: Record<string, string> = {};
    const all = { ...props.baseStyle?.styles, ...props.style };
    for (const [name, value] of Object.entries(all)) {
      if (value !== undefined) style[reactStyleName(name)] = value;
    }
    result.style = style;
  }
  return result;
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
      if (isDevelopmentMode && isUnchecked(element, instance)) {
        checkOwnership(internal, part, element!);
      }
      listenNatively(internal, part, element, latest()?.on, listener);
      binder.attach(part, element);
      if (isDevelopmentMode && internal.isStarted) reportOverridden(internal);
    },
    defaults: liveDefaults(internal.first![part]!, latest),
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

const subscribeToNothing = () => () => undefined;
const nothing = () => undefined;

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
    `${definition.name}: its hook leaves out what it needs for items or ` +
      `owners. Call useBehavior() with the definition instead.`,
  );
}

/**
 * `useBehavior()` with only the halves of the adapter `support` names, which
 * must be the same on every render, as hooks are.
 */
export function useInstance<D extends AnyDefinition>(
  definition: D,
  props: NoInfer<BehaviorProps<D>>,
  { items, owners }: Support,
): BehaviorHandle<D> {
  const id = useId();
  // React asks for a server's snapshot only while it hydrates, also a part in a
  // `<Suspense>` that comes later, and before it writes the client's defaults
  // over the server's (#688). It gets the same as a client's, so nothing renders
  // again.
  useSyncExternalStore(subscribeToNothing, nothing, noteServed);
  const ref = useRef<Internal<D> | null>(null);
  if (ref.current?.instance.definition !== definition) {
    // The runtime types `details.event` as `unknown`: it passes on the DOM
    // event the binder's handlers got, so it is an `Event` here.
    const instance = createInstance(definition, {
      props: props as PropsOf<D>,
      id,
    });
    if (isDevelopmentMode) checkSupport(definition, { items, owners });
    ref.current = {
      instance,
      binder: createBinder(instance),
      parts: {},
      getItemProps:
        items?.createGetItemProps(
          () => ref.current as unknown as Internal<AnyDefinition>,
        ) ?? noItems,
      isLinkedByContext: false,
      committed: props,
    };
  } else {
    applyProps(ref.current as unknown as Internal<AnyDefinition>, props);
  }
  const internal = ref.current;
  const { instance, binder } = internal;
  // Most of the adapter takes any definition's.
  const any = internal as unknown as Internal<AnyDefinition>;
  // `owners` never changes for a component, so neither do its hooks.
  const wanted = owners?.useContextOwners(any, props);

  useIsomorphicLayoutEffect(() => {
    items?.flushAttaching(any);
    // In one batch, so the start's element effects run once the binder has
    // written the parts: an overlay open from the start is `data-entering`
    // as it shows.
    instance.batch(() => {
      instance.start();
      if (isDevelopmentMode) reportOverridden(internal);
      binder.start();
    });
    internal.isStarted = true;
    const provision = owners?.provide(any.instance);
    provision?.update();
    internal.provision = provision;
    return () => {
      provision?.stop();
      internal.provision = undefined;
      internal.isStarted = false;
      binder.stop();
      instance.stop();
    };
  }, [instance, binder]);

  if (wanted) owners!.useDomOwners(any, wanted);

  useIsomorphicLayoutEffect(() => {
    // This render's props, which the end of a task between render and
    // commit gave back (`rendered`).
    internal.committed = props;
    // Before this effect flushes the store itself.
    const flushed = items?.itemsRenderedBeforeFlush(any);
    applyProps(any, props);
    items?.flushAttaching(any);
    // A part rendered after mount, or on another element, answers too.
    internal.provision?.update();
    instance.sync();
    if (flushed) items!.rewriteStaleItems(any, flushed);
    binder.layBases();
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
  internalOf.set(handle, any);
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

  // Skips a notification that brings the value this hook already committed.
  // React compares it with the snapshot it recorded, which it does only in a
  // passive effect: until then, a notification (the prop sync after a commit,
  // an item's element that just mounted) would render the component again
  // with the same value.
  const subscribe = useCallback(
    (onChange: () => void) =>
      instance.subscribe(() => {
        const last = committed.current;
        if (last && Object.is(last.value, last.getSnapshot())) return;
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
