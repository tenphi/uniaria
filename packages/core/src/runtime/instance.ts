/**
 * One running component: its props, store, the actions `setup()` returned,
 * and the lifecycle both adapters drive (design decisions 7 and 9).
 *
 * Adapters call `setProps()` with every new set of props — silently, because
 * notifying during a React render triggers React's update-while-rendering
 * warning — then `sync()` once the new props are committed. `start()` and
 * `stop()` bracket the time the instance is live in a document; both are
 * idempotent, because React StrictMode mounts twice.
 */

import type {
  ActionsOf,
  AnyDefinition,
  ApiOf,
  Bindable,
  BindableKeyOf,
  BindableSource,
  Cell,
  ConnectedParts,
  Env,
  ItemPartOf,
  ItemPartProps,
  LinkKey,
  Owned,
  PartHandler,
  PartOf,
  PartProps,
  PropsOf,
  ResetOptions,
  SetupContext,
  StateOf,
  StateOptions,
  ViewContext,
} from './define';
import { linkTarget, partMarker } from './define';
import { createActionReport } from './action';
import type { ChangeDetails, ChangeOptions } from './change';
import {
  UNANSWERED,
  createChangeDetails,
  hasPendingReports,
  noteDropped,
  noteReported,
} from './change';
import type { ObservedChange } from './observe';
import { reportChange } from './observe';
import { isBatched, recordOf, sharedRecordOf, viewOf } from './record';
import type { BindableSpec, EventsSchema, PropsSchema } from './schema';
import { callbackName, stateName } from './schema';
import { createStore } from './store';

export interface InstanceOptions<D extends AnyDefinition> {
  readonly props?: PropsOf<D>;
  /** Base for part ids. Adapters pass a stable one (`useId` in React). */
  readonly id?: string;
  readonly env?: Env;
  /**
   * A bindable whose prop goes from a value to `undefined` keeps that
   * value as its own, rather than going back to the uncontrolled value it
   * had before (owner, 2026-12-07, #266). The custom element passes it,
   * where `el.value = undefined` reads as "stop controlling, keep what's
   * shown"; React and Vue keep the default, `false`.
   */
  readonly shouldKeepControlledValue?: boolean;
}

export interface Instance<D extends AnyDefinition = AnyDefinition> {
  readonly definition: D;
  readonly id: string;
  /**
   * Each part's id now: the id the consumer gave its element (`adoptId()`),
   * else the prop that names it (`idOf`, such as Field's `controlId`), else
   * `<id>-<part>`.
   */
  readonly ids: Readonly<Record<PartOf<D>, string>>;
  /**
   * Internal: what `setup()` returned, for composing definitions, owned
   * components, adapters and tests. Consumers call `actions` and read
   * `getState()` instead.
   */
  readonly api: ApiOf<D>;
  /**
   * The definition's public actions (its `actions`), such as an overlay's
   * `open()` and `close()`. Each runs in a batch, so it notifies once.
   */
  readonly actions: ActionsOf<D>;
  /**
   * Internal: the composed parts left out because the composer has no part
   * of their name and maps them nowhere (composition spec, Runtime changes
   * 1). The DOM binder warns about them in development, which the DOM-free
   * runtime can't tell.
   */
  readonly leftOutParts: readonly LeftOutPart[];
  getProps(): PropsOf<D>;
  /**
   * The current value of the bindable `key`: the consumer's while
   * controlled, else the instance's own, as `setup()` reads it. A custom
   * element's property reads it, like a native input's `value`.
   */
  getValue<K extends BindableKeyOf<D>>(
    key: K,
  ): D['props'][K] extends BindableSpec<infer T, infer _Event> ? T : never;
  /** Stores new props without notifying. Call `sync()` once they are committed. */
  setProps(props: PropsOf<D>): void;
  /** Notifies for props changed since the last sync, so watchers and the binder run. */
  sync(): void;
  start(): void;
  stop(): void;
  isStarted(): boolean;
  /** The store version: stable between changes (`useSyncExternalStore`). */
  getSnapshot(): number;
  subscribe(listener: () => void): () => void;
  /**
   * What `expose()` returns, cached until state or props change, and the
   * same object until one of its values does.
   */
  getState(): StateOf<D>;
  /**
   * Part props from `connect()`, cached until state or props change, with
   * the part markers added (the root's `data-uni`, an outside part's
   * `data-uni-part`, every other part's `data-element`) and every handler
   * run in a batch.
   */
  connect(): ConnectedParts<PartOf<D>>;
  /**
   * Registers the element for a part (`null` removes it). While started, a
   * different element counts as a state change, so watchers see it: a
   * custom element's parts can arrive after it connects.
   */
  attach(part: PartOf<D>, element: unknown): void;
  element(part: PartOf<D>): unknown;
  /**
   * Keeps the id the consumer gave a part's element (owner, 2026-10-19), so
   * `ids` and every reference to the part follow it; `undefined`, or the id
   * the part has anyway, gives the part back its own. The DOM binder calls
   * it as an element attaches and when its id changes. It counts as a
   * change of state, and notifies even before `start()`: an instance that
   * reads the id may follow this one already. Item ids made from it are
   * written again.
   */
  adoptId(part: PartOf<D>, id: string | undefined): void;
  /**
   * Props for one item part of one item from the definition's
   * `connectItem()`, with `data-element` added and every
   * handler run in a batch; cached per part and key until the key is
   * invalidated (`ctx.invalidateItems()`, a change of props, or one of the
   * key's item parts attached or detached). A key whose last element
   * detaches drops its cache, so a long list scrolled end to end keeps
   * entries only for the rows rendered.
   */
  connectItem(part: ItemPartOf<D>, key: string): PartProps;
  /**
   * Registers (or with `null`, removes) the element for an item part. While
   * started it counts as a change of state, so `connect()` runs again for
   * named parts that refer to an item (an input's active descendant), and
   * the definition's item effects run for it.
   */
  attachItem(part: ItemPartOf<D>, key: string, element: unknown): void;
  itemElement(part: ItemPartOf<D>, key: string): unknown;
  /**
   * Calls `listener` with the keys of items invalidated, or `null` when
   * every item was, so the binder rewrites only those after the flush.
   */
  subscribeItems(
    listener: (keys: readonly string[] | null) => void,
  ): () => void;
  batch<T>(fn: () => T): T;
  /**
   * Links the instance this one works inside, found by the adapter (React
   * context, the DOM), or `undefined` to unlink. With `key`, one of the
   * definition's `links`, links that instead. Silent like `setProps()`: call
   * `sync()` after it. The `owner` prop, or the key's, wins over the link.
   */
  link(owner: Instance | undefined, key?: LinkKey): void;
  /** The owner now: the `owner` prop, else the link. */
  owner(): Instance | undefined;
  /** The instance linked by `key` now: the key's prop, else the link. */
  linked(key: LinkKey): Instance | undefined;
}

/** A composed definition's part with nowhere to render. */
export interface LeftOutPart {
  /** The composing definition's name. */
  readonly composer: string;
  /** The composed definition's name. */
  readonly composed: string;
  readonly part: string;
}

interface Watcher {
  read(): unknown;
  callback(value: unknown, previous: unknown): void;
  value: unknown;
  /** From `watchItems()`: also called for a change while stopped. */
  readonly isForItems?: boolean;
}

/** An item part's props, for the versions they were computed from. */
interface CachedItem {
  readonly all: number;
  readonly key: number;
  /** The handlers the definition returned; most return the same every time. */
  readonly on: ItemPartProps['on'];
  /** The key they get. */
  readonly of: string;
  readonly props: PartProps;
}

/** `ctx.itemEffect()`: its part, and the cleanup per key it ran for. */
interface ItemEffect {
  readonly part: string;
  readonly effect: (key: string, element: unknown) => void | (() => void);
  readonly cleanups: Map<string, () => void>;
}

type Callback = ((value: unknown, details?: unknown) => unknown) | undefined;

/** A value that a controlled value's owner was told of, and when. */
interface Told {
  readonly value: unknown;
  readonly at: number;
}

/** For an owner that refuses everything. */
const MOST_TOLD = 100;

/** Also two lists of the same: an owner may make a new one in each render. */
const isSameValue = (one: unknown, other: unknown): boolean =>
  Object.is(one, other) ||
  (Array.isArray(one) &&
    Array.isArray(other) &&
    one.length === other.length &&
    one.every((each, index) => Object.is(each, other[index])));

let counter = 0;

/**
 * Each instance's props version, read by the instances linked to it: a
 * parent's render sets an owner's props before its store flushes, and the
 * children rendered after it must read them already (root AGENTS.md → No
 * re-renders for internal state: every render reads current state).
 */
const propsVersions = new WeakMap<object, () => number>();

/** What every instance of a definition shares, worked out once. */
interface Facts {
  /** Each part a prop names the id of (`idOf`), with that prop. */
  readonly idProps: ReadonlyMap<string, string>;
  /** Each part's and item part's marker (root AGENTS.md → Part markers). */
  readonly markers: ReadonlyMap<string, readonly [string, string]>;
  /** The links it may read, never changed. */
  readonly links: ReadonlySet<LinkKey>;
  /** A record with a value per part, for a consumer. */
  readonly partRecord: ReturnType<typeof recordOf>;
  /** The same, only read by name. */
  readonly partView: ReturnType<typeof viewOf>;
}

const factsOf = new WeakMap<AnyDefinition, Facts>();

function facts(definition: AnyDefinition): Facts {
  let result = factsOf.get(definition);
  if (!result) {
    const idProps = new Map<string, string>();
    for (const info of definition.schema.props) {
      if (info.idOf !== undefined) idProps.set(info.idOf, info.key);
    }
    const outside: readonly string[] = definition.outsideParts ?? [];
    const markers = new Map(
      [...definition.parts, ...(definition.itemParts ?? [])].map(
        (part: string) =>
          [
            part,
            partMarker(definition.name, part, outside.includes(part)),
          ] as const,
      ),
    );
    result = {
      idProps,
      markers,
      links: new Set(definition.links),
      partRecord: recordOf(definition.parts),
      partView: viewOf(definition.parts),
    };
    factsOf.set(definition, result);
  }
  return result;
}

/**
 * For adapters: a record with a value per part of `definition`, read
 * through `read` when someone reads the part.
 */
export const partRecord = <T>(
  definition: AnyDefinition,
  read: (part: string) => T,
): Readonly<Record<string, T>> => facts(definition).partRecord(read);

/** One handle per owner or linked instance, so it is stable while it is the same. */
const handles = new WeakMap<Instance, Owned<AnyDefinition>>();

function handleOf(owner: Instance): Owned<AnyDefinition> {
  let handle = handles.get(owner);
  if (!handle) {
    handle = {
      instance: owner,
      api: owner.api,
      state: () => owner.getState(),
    };
    handles.set(owner, handle);
  }
  return handle;
}

/**
 * The bindable a commit event commits, by name: `valueCommit` → `value`,
 * `openCommit` → `isOpen`.
 */
function committedBy(
  definition: AnyDefinition,
  event: string,
): string | undefined {
  if (!event.endsWith('Commit')) return undefined;
  const name = event.slice(0, -'Commit'.length);
  return definition.schema.props.find(
    (info) => info.kind === 'bindable' && stateName(info.key) === name,
  )?.key;
}

/** The id `values` give `part` through its `idOf` prop, if set. */
function idFrom(
  keys: ReadonlyMap<string, string>,
  values: Readonly<Record<string, unknown>>,
  part: string,
): string | undefined {
  const key = keys.get(part);
  const value = key === undefined ? undefined : values[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** True when a value other than a callback differs. Callbacks change every render. */
function havePropsChanged(
  previous: Readonly<Record<string, unknown>>,
  next: Readonly<Record<string, unknown>>,
): boolean {
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    const a = previous[key];
    const b = next[key];
    if (typeof a === 'function' && typeof b === 'function') continue;
    if (!Object.is(a, b)) return true;
  }
  return false;
}

/** `next`, or `previous` while every value in it is the same. */
function keepEqual(previous: unknown, next: unknown): unknown {
  const a = previous as Readonly<Record<string, unknown>> | undefined;
  const b = next as Readonly<Record<string, unknown>>;
  if (a === undefined) return next;
  const keys = Object.keys(b);
  return keys.length === Object.keys(a).length &&
    keys.every((key) => key in a && Object.is(a[key], b[key]))
    ? previous
    : next;
}

export function createInstance<D extends AnyDefinition>(
  definition: D,
  options: InstanceOptions<D> = {},
): Instance<D> {
  const store = createStore();
  // Counts every change, even inside a batch where the store version waits
  // for the flush, so cached connect() and expose() results are never stale.
  let changes = 0;
  const changed = () => {
    changes++;
    store.notify();
  };
  // Item parts: elements per part and key, and connectItem() results cached
  // per part and key until every item (`allVersion`) or the key is
  // invalidated. Like every map here, only for an instance that uses it: a
  // page has thousands of buttons, and an empty map is 200 bytes (#457).
  const items = definition.itemParts && {
    elements: new Map<string, Map<string, unknown>>(),
    cache: new Map<string, CachedItem>(),
    versions: new Map<string, number>(),
    listeners: new Set<(keys: readonly string[] | null) => void>(),
  };
  let allVersion = 0;
  const markItems = (keys: readonly string[] | null) => {
    if (!items) return;
    if (keys === null) allVersion++;
    else {
      for (const key of keys) {
        items.versions.set(key, (items.versions.get(key) ?? 0) + 1);
      }
    }
    for (const listener of Array.from(items.listeners)) listener(keys);
  };
  // Not a change of state: connect() and expose() stay cached, and the
  // flush only lets the binder write the items.
  const invalidateItems = (keys?: Iterable<string>) => {
    if (!items) return;
    const list = keys === undefined ? null : Array.from(keys);
    if (list?.length === 0) return;
    markItems(list);
    store.notify();
  };
  let props = (options.props ?? {}) as Readonly<Record<string, unknown>>;
  /**
   * The component's own bindables, each taking the value its prop held as
   * its uncontrolled one (`shouldKeepControlledValue`).
   */
  let keepers: Map<string, (value: unknown) => void> | undefined;
  let propsVersion = 0;
  let hasUnsyncedProps = false;
  let isStarted = false;
  /** For good, so a second start is told from the first. */
  let hasStarted = false;
  const id = options.id ?? `uni-${++counter}`;
  // Part ids (root AGENTS.md → DOM, lifecycle and SSR): the consumer's id on
  // the element, else the prop that names it, else one made from `id`.
  let adoptedIds: Map<string, string> | undefined;
  const {
    idProps: ownIdProps,
    markers,
    links,
    partRecord: ownRecord,
    partView: ownView,
  } = facts(definition);
  /** The id a part has without the consumer's. */
  const ownId = (part: string) =>
    idFrom(ownIdProps, props, part) ?? `${id}-${part}`;
  const ids = ownRecord((part) => adoptedIds?.get(part) ?? ownId(part));
  const elements: Record<string, unknown> = {};
  let linked: Instance | undefined;
  const currentOwner = () => (props.owner as Instance | undefined) ?? linked;
  let linkedByKey: Map<LinkKey, Instance> | undefined;
  // The key's prop wins: an instance or a handle, and `null` for none
  // (Form spec, Runtime changes 4).
  const currentLink = (key: LinkKey) => {
    const own = linkTarget(props[key.name]);
    return own === null ? undefined : (own ?? linkedByKey?.get(key));
  };
  // What a definition follows of each linked instance (`ctx.link(key,
  // select)`), and what it last selected, from which instance.
  let selectors: Map<LinkKey, (api: unknown) => unknown> | undefined;
  let selected: Map<LinkKey, { target: Instance; value: unknown }> | undefined;
  // While started, the owner's and linked instances' changes count as this
  // instance's, so the binder re-runs connect() and watchers see them;
  // nothing renders. A key followed through a selector counts only the
  // changes that change what it selects.
  let following: Map<Instance, () => void> | undefined;
  /** The keys `target` is linked by now; none when it is the owner. */
  const keysOf = (target: Instance): LinkKey[] | null => {
    if (currentOwner() === target) return null;
    return (definition.links ?? []).filter(
      (key: LinkKey) => currentLink(key) === target,
    );
  };
  const onLinkedChange = (target: Instance) => {
    const keys = keysOf(target);
    if (keys === null) return changed();
    let hasChanged = false;
    for (const key of keys) {
      const select = selectors?.get(key);
      if (!select) {
        hasChanged = true;
        continue;
      }
      const value = select(target.api);
      const last = selected?.get(key);
      if (last?.target === target && Object.is(last.value, value)) continue;
      (selected ??= new Map()).set(key, { target, value });
      hasChanged = true;
    }
    if (hasChanged) changed();
  };
  const follow = () => {
    let next: Set<Instance> | undefined;
    const add = (target: Instance | undefined) => {
      if (target) (next ??= new Set()).add(target);
    };
    if (isStarted) {
      add(currentOwner());
      for (const key of definition.links ?? []) add(currentLink(key));
    }
    for (const [target, stop] of following ?? []) {
      if (next?.has(target)) continue;
      stop();
      following!.delete(target);
    }
    for (const target of next ?? []) {
      if (!following?.has(target)) {
        (following ??= new Map()).set(
          target,
          target.subscribe(() => onLinkedChange(target)),
        );
      }
    }
    // A new link, or none, is selected afresh, and so is every link once
    // stopped: its changes go unseen until the next start, which reads it
    // anew.
    for (const [key, last] of Array.from(selected ?? [])) {
      if (!isStarted || currentLink(key) !== last.target) {
        selected!.delete(key);
      }
    }
  };
  const leftOutParts: LeftOutPart[] = [];
  const watchers: Watcher[] = [];
  const effects: (() => void | (() => void))[] = [];
  let cleanups: (() => void)[] = [];

  const runEffect = (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (typeof cleanup === 'function') cleanups.push(cleanup);
  };

  const itemEffects: ItemEffect[] = [];
  /** Ends an item effect's run for `key`, then starts one for `element`. */
  const runItemEffect = (entry: ItemEffect, key: string, element: unknown) => {
    const cleanup = entry.cleanups.get(key);
    entry.cleanups.delete(key);
    cleanup?.();
    if (element == null) return;
    const next = entry.effect(key, element);
    if (typeof next === 'function') entry.cleanups.set(key, next);
  };
  const runItemEffects = (entry: ItemEffect) => {
    for (const [key, element] of items?.elements.get(entry.part) ?? []) {
      runItemEffect(entry, key, element);
    }
  };

  /**
   * State set with `shouldTellLater` that no flush has told of yet: the store
   * version it was set at. A flush for anything else tells of it too, and
   * moves the version on.
   */
  let untold: number | undefined;
  let isTelling = false;
  const tell = () => {
    const isUntold = untold === store.getSnapshot();
    untold = undefined;
    if (isUntold) store.notify();
  };
  const tellLater = () => {
    changes++;
    untold = store.getSnapshot();
    if (isTelling) return;
    isTelling = true;
    queueMicrotask(() => {
      isTelling = false;
      // Stopped meanwhile: the next start tells, if there is one.
      if (untold !== undefined && (isStarted || !hasStarted)) tell();
    });
  };

  const state = <T>(
    initial: T,
    { shouldTellLater = false }: StateOptions = {},
  ): Cell<T> => {
    let value = initial;
    return {
      get: () => value,
      set(next) {
        if (Object.is(next, value)) return;
        value = next;
        if (shouldTellLater) tellLater();
        else changed();
      },
    };
  };

  /** A definition's public actions on `api`, each run in a batch. */
  const actionsOf = (scoped: AnyDefinition, api: unknown) => {
    const result: Record<string, (...args: unknown[]) => unknown> = {};
    for (const name of scoped.actions ?? []) {
      const action = (api as Record<string, unknown>)[name];
      if (typeof action !== 'function') {
        throw new Error(
          `[uniaria] ${scoped.name}: action "${name}" is not a function setup() returns.`,
        );
      }
      result[name] = (...args) => store.batch(() => action(...args));
    }
    return result;
  };

  const memo: SetupContext<string, PropsSchema, EventsSchema>['memo'] = (
    deps,
    compute,
  ) => {
    let last: readonly unknown[] | undefined;
    let value: unknown;
    return () => {
      const next = deps();
      const hasChanged =
        last === undefined ||
        next.length !== last.length ||
        next.some((dep, index) => !Object.is(dep, last![index]));
      if (hasChanged) {
        last = next;
        value = compute(...next);
      }
      return value as never;
    };
  };

  /**
   * A change report reading the state with one of the component's own
   * bindables held at another value (`ObservedChange.readWith`).
   */
  let reading: { key: string; value: unknown } | null = null;
  const readWith = <T>(key: string, value: unknown, read: () => T): T => {
    const was = reading;
    reading = { key, value };
    try {
      return read();
    } finally {
      reading = was;
    }
  };

  /** Settle what a controlled value's owner was told, as its props commit. */
  let takers: Set<() => void> | undefined;

  /**
   * Runs one definition's `setup()` against this instance: the component
   * itself, or one it composes with `ctx.use()`. `readProps` returns its
   * props, `partOf` names this instance's part for each of its parts, or
   * `null` for a part left out, `outerId` gives the id of each part it
   * renders on, as its composer has it (`ids` for the component itself),
   * and `links` holds the link keys it reads: the component's own, or those
   * its composer passed on.
   */
  const scope = (
    scoped: AnyDefinition,
    readProps: () => Readonly<Record<string, unknown>>,
    partOf: (part: string) => string | null,
    outerId: (part: string) => string,
    links: ReadonlySet<LinkKey>,
  ): { api: unknown; view: ViewContext<string, PropsSchema, unknown> } => {
    const readers: Record<string, (() => unknown) | Bindable<unknown>> = {};
    /** What a change report reads its state with (`readWith`). */
    const reportOf = (
      key: string,
      change: Omit<ObservedChange, 'instance' | 'key' | 'readWith'>,
    ): ObservedChange => ({
      instance,
      key,
      ...change,
      readWith: (value, read) => readWith(key, value, read),
    });
    for (const info of scoped.schema.props) {
      const { key, defaultValue } = info;
      if (info.kind === 'prop') {
        readers[key] = info.nullAttribute
          ? () => {
              const value = readProps()[key];
              return value === undefined ? defaultValue : value;
            }
          : () => readProps()[key] ?? defaultValue;
        continue;
      }
      // Like a form control's value attribute, the default applies until the
      // first uncontrolled change ("dirty"), so a default that arrives late
      // (an element's attribute after construction) still seeds the value,
      // and again after a reset.
      const defaultKey = info.defaultKey!;
      let isDirty = false;
      let inner: unknown;
      const onChange = callbackName(info.changeEvent!);
      // A source the value is bound to (Form spec, Runtime changes 2).
      let source: (() => BindableSource<unknown> | null) | undefined;
      const bound = () => source?.() ?? null;
      const isControlled = () =>
        bound() !== null || readProps()[key] !== undefined;
      // What the owner of a controlled value was told and hasn't taken yet,
      // oldest first (#716). While any waits, the value it holds is old.
      let told: readonly Told[] = [];
      /** The value it holds, as committed: a render may be thrown away. */
      let held: unknown;
      /**
       * A value that arrives answers the oldest one like it, and those before.
       * Another one answers the oldest: an owner may keep a limit.
       */
      const take = () => {
        const given = readProps()[key];
        if (isSameValue(given, held)) return;
        held = given;
        const index = told.findIndex(({ value }) => isSameValue(value, given));
        told = told.slice(Math.max(index, 0) + 1);
      };
      /**
       * Tells the owner, which may answer as it hears. A cancelled change
       * doesn't wait.
       */
      const report = (value: unknown, details: ChangeDetails) => {
        const entry: Told = { value, at: Date.now() };
        if (scoped === definition && readProps()[key] !== undefined) {
          (takers ??= new Set()).add(take);
          if (told.length === 0) held = readProps()[key];
          told = [...told, entry].slice(-MOST_TOLD);
        }
        (readProps()[onChange] as Callback)?.(value, details);
        if (details.isCanceled) told = told.filter((each) => each !== entry);
      };
      const get = () => {
        if (reading?.key === key && scoped === definition) return reading.value;
        const target = bound();
        if (target) return target.get();
        if (readProps()[key] !== undefined) return readProps()[key];
        if (isDirty) return inner;
        return readProps()[defaultKey] ?? defaultValue;
      };
      if (scoped === definition && options.shouldKeepControlledValue) {
        (keepers ??= new Map()).set(key, (value: unknown) => {
          // A bound value stays its source's.
          if (bound() !== null) return;
          const own = isDirty
            ? inner
            : (readProps()[defaultKey] ?? defaultValue);
          if (Object.is(own, value)) return;
          inner = value;
          isDirty = true;
        });
      }
      readers[key] = {
        get,
        isControlled,
        getDefault: () => readProps()[defaultKey] ?? undefined,
        bind(next) {
          source = next;
          changed();
        },
        set(value, change?: ChangeOptions) {
          // Equal to what the owner holds is no change, unless it holds an old
          // value and hears of the newer ones later (`hasPending`).
          const isOld =
            hasPendingReports(change) &&
            bound() === null &&
            readProps()[key] !== undefined;
          if (!isOld && Object.is(value, get())) {
            noteDropped();
            return true;
          }
          const previous = get();
          return store.batch(() => {
            const target = bound();
            // The uncontrolled value before, to go back to if cancelled.
            const before = { inner, isDirty };
            let isCommitted = false;
            if (target) target.set(value);
            else if (readProps()[key] === undefined) {
              inner = value;
              isDirty = true;
              isCommitted = true;
              changed();
            }
            const details = createChangeDetails(change);
            if (scoped === definition) noteReported();
            report(value, details);
            // A cancelled uncontrolled change goes back before the flush;
            // a controlled or bound one is the owner's (change details spec,
            // Cancelling).
            if (details.isCanceled && isCommitted) {
              inner = before.inner;
              isDirty = before.isDirty;
              changed();
            }
            if (scoped === definition && !details.isCanceled) {
              reportChange(reportOf(key, { value, previous, details }));
            }
            return Object.is(get(), value);
          });
        },
        reset({
          fallback,
          readDefault = (value) => value,
          isEqual = Object.is,
          beforeReport,
          change,
        }: ResetOptions<unknown> = {}) {
          // A bound value is its source's, which resets it.
          if (bound()) return get();
          const isControlledNow = isControlled();
          // A composed definition's controlled value is its composer's, and
          // the composer resets it (composition spec, Runtime changes 4).
          if (isControlledNow && scoped !== definition) return get();
          // A null default reads as none, as in `get()`.
          const own = readProps()[defaultKey] ?? undefined;
          const previous =
            isControlledNow || isDirty ? get() : readDefault(get());
          const next =
            own !== undefined
              ? readDefault(own)
              : isControlledNow && fallback !== undefined
                ? fallback
                : readDefault(defaultValue);
          return store.batch(() => {
            const before = { inner, isDirty };
            const isCommitted = !isControlledNow && isDirty;
            if (isCommitted) {
              isDirty = false;
              inner = undefined;
              changed();
            }
            // Told of another value, the owner is about to take that one.
            const last = told.at(-1);
            const isOwed =
              isControlledNow &&
              last !== undefined &&
              Date.now() - last.at < UNANSWERED &&
              !isEqual(last.value, next);
            const isSame = isEqual(previous, next);
            if (isOwed || !isSame) {
              beforeReport?.(next);
              const details = createChangeDetails({
                ...change,
                reason: 'reset',
              });
              report(next, details);
              if (details.isCanceled && isCommitted) {
                inner = before.inner;
                isDirty = before.isDirty;
                changed();
                return get();
              }
              if (scoped === definition) {
                // The value held is no change, and nobody would hear of it.
                const from = isOwed && isSame ? last.value : previous;
                reportChange(
                  reportOf(key, { value: next, previous: from, details }),
                );
              }
            }
            return next;
          });
        },
      };
    }

    // A composed definition's ids are its parts' here, its own `idOf`
    // props coming after the consumer's id and before the outer's: its
    // composer's, whose own `idOf` props come before its composer's, so
    // every level agrees on the id of the element they render on.
    const { idProps: scopedIdProps, partRecord: scopedRecord } = facts(scoped);
    const scopedIds: Readonly<Record<string, string>> =
      scoped === definition
        ? ids
        : scopedRecord((part) => {
            const own = partOf(part);
            // A part left out still gets an id of its own, which nothing
            // renders.
            if (own === null) return `${id}-${scoped.name}-${part}`;
            return (
              adoptedIds?.get(own) ??
              idFrom(scopedIdProps, readProps(), part) ??
              outerId(part)
            );
          });

    // The readers match the schema by construction; the generic types can't
    // see that, so they are cast once here.
    const watch = (
      read: () => unknown,
      callback: Watcher['callback'],
      isForItems?: boolean,
    ) => {
      const value = isStarted ? read() : undefined;
      watchers.push({ read, callback, value, isForItems });
    };
    const ctx: SetupContext<string, PropsSchema, EventsSchema> = {
      props: readers as never,
      ids: scopedIds,
      env: options.env ?? {},
      state,
      memo,
      effect(effect) {
        effects.push(effect);
        if (isStarted) store.batch(() => runEffect(effect));
      },
      watch: (read, callback) => watch(read, callback as Watcher['callback']),
      emit(name, detail, change) {
        const callback = readProps()[callbackName(name)] as Callback;
        if (scoped.events[name]?.isAction) {
          // An action event: its callback may wait (change details spec,
          // Action events).
          const report = createActionReport(change);
          let returned: unknown;
          try {
            returned = callback?.(detail, report.details);
          } catch (error) {
            // Throws as any callback does; waits it passed still end
            // handled.
            report.finish()?.then(undefined, () => undefined);
            throw error;
          }
          return report.finish(returned) as never;
        }
        if (change === undefined) {
          callback?.(detail);
          return;
        }
        const details = createChangeDetails(change);
        callback?.(detail, details);
        // `valueCommit` commits `value`: the bridge reports its steps once.
        const committed =
          scoped === definition ? committedBy(scoped, name) : undefined;
        const reader = committed && readers[committed];
        if (reader && typeof reader === 'object') {
          const value = reader.get();
          reportChange(
            reportOf(committed, {
              value,
              previous: value,
              details,
              isCommit: true,
            }),
          );
        }
      },
      element: (part) => {
        const own = partOf(part);
        return own === null ? null : (elements[own] ?? null);
      },
      itemElement: (part, key) => items?.elements.get(part)?.get(key) ?? null,
      itemEffect(part, effect) {
        const entry: ItemEffect = { part, effect, cleanups: new Map() };
        itemEffects.push(entry);
        if (isStarted) store.batch(() => runItemEffects(entry));
      },
      invalidateItems,
      watchItems: (
        read,
        keys?: (value: never, previous: never) => Iterable<string>,
      ) =>
        watch(
          read,
          (next, previous) =>
            invalidateItems(keys?.(next as never, previous as never)),
          true,
        ),
      batch: store.batch,
      afterFlush: store.afterFlush,
      owner(ownerDefinition) {
        const owner = currentOwner();
        return owner?.definition === ownerDefinition
          ? (handleOf(owner) as never)
          : undefined;
      },
      link(key, select) {
        // Links are the instance's own. A composed definition, such as the
        // Button in a Popover's trigger, reads only those passed on to it,
        // and a link passed on is no longer the composer's (composition
        // spec, Runtime changes 3).
        if (!links.has(key)) return undefined;
        if (select) {
          selectors ??= new Map();
          selectors.set(key, select as (api: unknown) => unknown);
        }
        const target = currentLink(key);
        return target?.definition.provides?.includes(key)
          ? (handleOf(target) as never)
          : undefined;
      },
      use(child, childProps, composeOptions) {
        const map: Readonly<Record<string, string | null | undefined>> =
          composeOptions?.parts ?? {};
        // This definition's part for each of the composed one's, or `null`.
        // A part with no mapping and no part of its name is left out, so a
        // control that gains a part doesn't break its composers (composition
        // spec, Runtime changes 1); a mapping to a missing part is a mistake.
        const placed: Record<string, string | null> = {};
        for (const part of child.parts) {
          const own = map[part];
          if (own === undefined && !scoped.parts.includes(part)) {
            placed[part] = null;
            leftOutParts.push({
              composer: scoped.name,
              composed: child.name,
              part,
            });
          } else if (own !== null && !scoped.parts.includes(own ?? part)) {
            throw new Error(
              `[uniaria] ${scoped.name} composes ${child.name}, whose "${part}" part has no "${own}" part to render on.`,
            );
          } else {
            placed[part] = own === undefined ? part : own;
          }
        }
        const passed = new Set<LinkKey>();
        for (const key of composeOptions?.links ?? []) {
          if (!links.has(key) || !child.links?.includes(key)) {
            throw new Error(
              `[uniaria] ${scoped.name} passes the "${key.name}" link to ${child.name}, but only a link both take can be passed on.`,
            );
          }
          // A new set: every instance starts with the definition's.
          links = new Set(Array.from(links).filter((each) => each !== key));
          passed.add(key);
        }
        const composed = scope(
          child,
          childProps as () => Readonly<Record<string, unknown>>,
          (part) => {
            const own = placed[part];
            return own === null || own === undefined ? null : partOf(own);
          },
          (part) => scopedIds[placed[part]!]!,
          passed,
        );
        return {
          api: composed.api,
          actions: actionsOf(child, composed.api),
          state: () => child.expose(composed.view),
          connect: () => child.connect(composed.view),
          connectItem: (part: string, key: string) =>
            child.connectItem!(composed.view, part, key),
        } as never;
      },
    };

    const api = scoped.setup(ctx);
    return { api, view: { props: readers as never, ids: scopedIds, api } };
  };

  const { api, view } = scope(
    definition,
    () => props,
    (part) => part,
    (part) => ids[part]!,
    links,
  );

  // Subscribed before any adapter, so watchers settle state before the
  // binder and selectors read it.
  store.subscribe(() => {
    if (!isStarted || watchers.length === 0) return;
    store.batch(() => {
      for (const watcher of watchers) {
        // A callback can stop the instance: a consumer that removes an
        // element when it reports an event. Watchers run only while started.
        if (!isStarted) break;
        const next = watcher.read();
        if (Object.is(next, watcher.value)) continue;
        const previous = watcher.value;
        watcher.value = next;
        watcher.callback(next, previous);
      }
    });
  });

  /**
   * Handlers that each run in a batch, made as their first event comes. An
   * item's also get its key.
   */
  const batched = (
    on: NonNullable<ItemPartProps['on']>,
    key = '',
  ): NonNullable<PartProps['on']> => {
    if (key === '' && isBatched(on)) return on as NonNullable<PartProps['on']>;
    const made: Record<string, PartHandler> = {};
    return sharedRecordOf(Object.keys(on).filter((type) => on[type]))(
      (type) =>
        (made[type] ??= (event) => store.batch(() => on[type]!(event, key))),
    );
  };

  /** A part's props as adapters get them: marked, each handler in a batch. */
  const finished = (
    part: string,
    { attrs, style, baseStyle, properties }: ItemPartProps,
    handlers: PartProps['on'],
  ): PartProps => {
    const [attribute, value] = markers.get(part)!;
    return {
      attrs: { ...attrs, [attribute]: value },
      ...(handlers ? { on: handlers } : {}),
      ...(style ? { style } : {}),
      ...(baseStyle ? { baseStyle } : {}),
      ...(properties ? { properties } : {}),
    };
  };

  /**
   * Each part's handlers as the definition last returned them, and batched:
   * most definitions return the same ones every time.
   */
  const batchedHandlers: Record<
    string,
    {
      readonly on: ItemPartProps['on'];
      readonly key: string | undefined;
      readonly batched: PartProps['on'];
    }
  > = {};
  const handlersOf = (
    part: string,
    { on, key }: ItemPartProps,
  ): PartProps['on'] => {
    if (!on) return undefined;
    let last = batchedHandlers[part];
    if (last?.on !== on || last.key !== key) {
      last = batchedHandlers[part] = { on, key, batched: batched(on, key) };
    }
    return last.batched;
  };

  // The props versions of the owner and the linked instances, summed: each
  // only grows, and a new owner or link changes this instance's own.
  const linkedVersion = () => {
    let version = 0;
    const owner = currentOwner();
    if (owner) version += propsVersions.get(owner)?.() ?? 0;
    for (const key of definition.links ?? []) {
      const target = currentLink(key);
      if (target) version += propsVersions.get(target)?.() ?? 0;
    }
    return version;
  };

  let connected:
    | {
        changes: number;
        propsVersion: number;
        linkedVersion: number;
        parts: Readonly<Record<string, PartProps>>;
      }
    | undefined;
  let exposed:
    | {
        changes: number;
        propsVersion: number;
        linkedVersion: number;
        state: unknown;
      }
    | undefined;

  const actions = actionsOf(definition, api);

  const instance: Instance<AnyDefinition> = {
    definition,
    id,
    ids,
    api,
    actions,
    leftOutParts,
    getProps: () => props as never,
    getValue(key) {
      // Plain props read as functions, bindables as objects.
      const reader = (view.props as Record<string, unknown>)[key];
      if (typeof reader !== 'object' || reader === null) {
        throw new Error(
          `[uniaria] ${definition.name}: "${key}" is not a bindable.`,
        );
      }
      return (reader as Bindable<never>).get();
    },
    setProps(next) {
      const previous = props;
      props = next as Readonly<Record<string, unknown>>;
      for (const [key, keep] of keepers ?? []) {
        if (previous[key] !== undefined && props[key] === undefined) {
          keep(previous[key]);
        }
      }
      if (havePropsChanged(previous, props)) {
        propsVersion++;
        hasUnsyncedProps = true;
        markItems(null);
      }
    },
    sync() {
      if (!hasUnsyncedProps) return;
      hasUnsyncedProps = false;
      if (takers) for (const take of takers) take();
      follow();
      store.notify();
    },
    start() {
      if (isStarted) return;
      isStarted = true;
      follow();
      // What connect() and expose() read from an owner or a linked instance
      // may have changed while this one didn't follow it (an id it adopted
      // as its elements attached), so their caches go.
      if (following?.size) changes++;
      store.batch(() => {
        for (const watcher of watchers) {
          const previous = watcher.value;
          const next = (watcher.value = watcher.read());
          // What changed as it stopped, or since (the hovered item, a value
          // its form holds), has reached no item yet.
          if (hasStarted && watcher.isForItems && !Object.is(next, previous)) {
            watcher.callback(next, previous);
          }
        }
        hasStarted = true;
        for (const effect of effects) runEffect(effect);
        for (const entry of itemEffects) runItemEffects(entry);
        if (untold !== undefined && !isTelling) tell();
      });
    },
    stop() {
      if (!isStarted) return;
      isStarted = false;
      follow();
      const list = cleanups;
      cleanups = [];
      store.batch(() => {
        for (const entry of itemEffects) {
          for (const key of Array.from(entry.cleanups.keys())) {
            runItemEffect(entry, key, null);
          }
        }
        for (let index = list.length - 1; index >= 0; index--) list[index]!();
      });
    },
    isStarted: () => isStarted,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    getState() {
      // A change report reading its state as of before or after: no cache.
      if (reading) return definition.expose(view);
      const linked = linkedVersion();
      if (
        exposed?.changes !== changes ||
        exposed.propsVersion !== propsVersion ||
        exposed.linkedVersion !== linked
      ) {
        // Most changes are internal (an element attached, a press under way)
        // and change nothing here. A new object each time would render a
        // component that reads the whole state for every one of them.
        exposed = {
          changes,
          propsVersion,
          linkedVersion: linked,
          state: keepEqual(exposed?.state, definition.expose(view)),
        };
      }
      return exposed.state;
    },
    connect() {
      const linked = linkedVersion();
      if (
        connected?.changes === changes &&
        connected.propsVersion === propsVersion &&
        connected.linkedVersion === linked
      ) {
        return connected.parts;
      }
      const raw = definition.connect(view) as Record<string, ItemPartProps>;
      // Only the parts someone reads: the ones rendered.
      const read: Record<string, PartProps> = {};
      const parts = ownView(
        (part) =>
          (read[part] ??= finished(
            part,
            raw[part]!,
            handlersOf(part, raw[part]!),
          )),
      );
      connected = { changes, propsVersion, linkedVersion: linked, parts };
      return parts;
    },
    attach(part, element) {
      if ((elements[part] ?? null) === (element ?? null)) return;
      elements[part] = element ?? undefined;
      if (isStarted) changed();
    },
    element: (part) => elements[part] ?? null,
    adoptId(part, value) {
      const next =
        value === undefined || value === '' || value === ownId(part)
          ? undefined
          : value;
      if (adoptedIds?.get(part) === next) return;
      if (next === undefined) adoptedIds?.delete(part);
      else (adoptedIds ??= new Map()).set(part, next);
      // Item ids may be made from it (Listbox's from the list's).
      markItems(null);
      // Even before start: an instance that reads these ids (a radio its
      // group's error, a button its tooltip's root) may already follow it.
      changed();
    },
    connectItem(part, key) {
      const id = `${part}\n${key}`;
      const { cache, versions } = items!;
      const version = versions.get(key) ?? 0;
      const cached = cache.get(id);
      if (cached?.all === allVersion && cached.key === version) {
        return cached.props;
      }
      const raw = definition.connectItem!(view, part, key);
      const { on, key: of = key } = raw;
      const handlers =
        on &&
        (cached?.on === on && cached.of === of
          ? cached.props.on
          : batched(on, of));
      const result = finished(part, raw, handlers);
      cache.set(id, { all: allVersion, key: version, on, of, props: result });
      return result;
    },
    attachItem(part, key, element) {
      const { elements: itemElements, cache, versions } = items!;
      let byKey = itemElements.get(part);
      if ((byKey?.get(key) ?? null) === (element ?? null)) return;
      if (element == null) {
        byKey?.delete(key);
        cache.delete(`${part}\n${key}`);
      } else {
        if (!byKey) itemElements.set(part, (byKey = new Map()));
        byKey.set(key, element);
      }
      // The key's other parts may point at this one (an option at its
      // label), so all of them are written again.
      markItems([key]);
      // A key no part renders any more drops its cached props and version
      // together, so a later version can't match a stale entry.
      if (
        element == null &&
        definition.itemParts!.every((each) => !itemElements.get(each)?.has(key))
      ) {
        versions.delete(key);
        for (const each of definition.itemParts!) {
          cache.delete(`${each}\n${key}`);
        }
      }
      if (!isStarted) return;
      store.batch(() => {
        for (const entry of itemEffects) {
          if (entry.part === part) runItemEffect(entry, key, element);
        }
        changed();
      });
    },
    itemElement: (part, key) => items?.elements.get(part)?.get(key) ?? null,
    subscribeItems(listener) {
      items?.listeners.add(listener);
      return () => {
        items?.listeners.delete(listener);
      };
    },
    batch: store.batch,
    link(owner, key) {
      const previous = key ? linkedByKey?.get(key) : linked;
      if (owner === previous) return;
      if (!key) linked = owner;
      else if (owner) (linkedByKey ??= new Map()).set(key, owner);
      else linkedByKey?.delete(key);
      // A new owner changes what connect() and expose() return.
      propsVersion++;
      hasUnsyncedProps = true;
      markItems(null);
    },
    owner: currentOwner,
    linked: currentLink,
  };
  propsVersions.set(instance, () => propsVersion);
  return instance as unknown as Instance<D>;
}
