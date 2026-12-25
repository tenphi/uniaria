/**
 * The DOM binder both adapters share (design decision 2, root AGENTS.md →
 * No re-renders for internal state).
 *
 * An adapter renders each part once and hands the binder the element. From
 * then on the binder subscribes to the instance's store, re-runs `connect()`
 * after every flush and writes only the attributes and styles that differ
 * from the element, so internal state never re-renders a framework
 * component.
 *
 * The binder owns every attribute `connect()` has ever returned for a part:
 * `undefined` removes it. It compares with the element itself rather than
 * with what it wrote last, so a framework writing the same attributes from a
 * render never leaves the two out of step. Live DOM properties (an input's
 * `value`) are set only when they differ from the element, so an input's
 * caret stays put while the two agree; `undefined` leaves one alone.
 *
 * Except `id` (owner, 2026-10-19): a part keeps an id the consumer gave its
 * element. The binder reads it as the element attaches, before each write
 * and whenever it changes (a mutation observer the page shares), and hands it
 * to the instance (`adoptId()`), so `ids` and every reference follow it; it
 * writes the part's own id only where the element has none. Item parts keep
 * the ids made from their key.
 *
 * When an element stops being a part (another element takes the part, or
 * none), the binder removes the attributes and styles it wrote there and
 * that still hold what it wrote, unless another part bound to the element,
 * of this instance or another started one, writes them too. What it never
 * wrote stays: the markers the consumer authored (`data-element`,
 * `data-key`, the root's class), an id the consumer gave, and what a
 * framework rendered from the part props, which React removes itself.
 *
 * Except while the browser's own change is on its way to the instance: the
 * browser changes an input's `value`, or a checkbox's or radio's `checked`,
 * before the `input` or `click` event that tells the instance. A consumer's
 * listener on the path that flushes the instance (by setting an attribute of
 * the host) would write the old value back, and the user's keystroke or
 * toggle would be lost. Until the instance hears of it (`isChanging()`), the
 * binder writes only a property the instance changed since it last wrote it.
 *
 * Item parts (Listbox spec, Item parts) are bound per part and key. After a
 * flush the binder writes only the items the instance reports invalidated,
 * so moving focus in a long list rewrites two rows, not all of them, and
 * skips an item whose cached props it wrote last. An adapter whose render
 * may have committed older props over them has it write one again
 * (`rewriteItem()`).
 *
 * A custom element's binder also delegates its parts' listeners
 * (`./host-binder`). React and Vue attach their own, so they bundle none of
 * it (#457).
 *
 * A started instance with a part element is on the page registry
 * (`./registry`), which the agent bridge lists components from.
 */

import type { AnyDefinition, Instance, PartProps } from '../runtime';
import { isDevelopmentMode, warn } from '#dev';
import { pageInstances } from './registry';

/** The listeners a custom element's binder delegates (`./host-binder`). */
export interface HostEvents {
  /** Listens for these event types too, from the first part that does. */
  listen(types: readonly string[]): void;
  /** The browser's own change is on its way to the instance. */
  isChanging(): boolean;
  start(): void;
  stop(): void;
}

/** Makes them, from the part, or item, an element is attached for. */
export type CreateHostEvents = (
  targetOf: (element: Element) => Target | undefined,
) => HostEvents;

export interface Binder {
  /** Registers (or with `null`, removes) a part's element; the ref target. */
  attach(part: string, element: Element | null): void;
  /**
   * Registers (or with `null`, removes) the element of an item part. Call it
   * in the instance's `batch()`.
   */
  attachItem(
    part: string,
    key: string,
    element: Element | null,
    /** The props the adapter rendered the element with, maybe old ones. */
    rendered?: PartProps,
  ): void;
  /** The item part and key an element is attached for. */
  itemOf(element: Element): ItemTarget | undefined;
  /** Subscribes to the store and writes the current part props. */
  start(): void;
  stop(): void;
  /** Writes the current part props to every attached element. */
  apply(): void;
  /**
   * Writes an item's current props even when they are the ones written
   * last: a framework committed a render's older props over them, as React
   * does after a flush in the middle of its commit (a focused item that
   * blurs as React removes its `tabindex`).
   */
  rewriteItem(part: string, key: string): void;
}

export interface ItemTarget {
  readonly part: string;
  readonly key: string;
}

interface Bound {
  readonly element: Element;
  /** Reads the ids of a named part's binder again (`idObserver()`). */
  readonly readIds?: () => void;
  /** Every attribute `connect()` has returned for the part (`namesOf()`). */
  attrs: ReadonlySet<string>;
  /** The same for styles. */
  style: ReadonlySet<string>;
  /** Each live property as the binder last wrote or found it. */
  properties?: Map<string, unknown>;
  /** Attributes the binder set on the element, with the value it set. */
  written?: Map<string, string>;
  /** Styles the binder set, with the value the element then held. */
  writtenStyle?: Map<string, string>;
  /**
   * The part's id when the element last held it, written or rendered from
   * the part props: still the part's own while the id changes.
   */
  partId?: string;
}

/**
 * Sets of names shared by every element with the same ones: a part returns
 * the same twenty attributes on a thousand buttons (#457). There are as many
 * sets as parts have shapes.
 */
const nameSets = new Map<string, ReadonlySet<string>>();
const NO_NAMES: ReadonlySet<string> = new Set();

/** `known` with every name in `values`: itself while it has them all. */
function namesOf(
  known: ReadonlySet<string>,
  values: Readonly<Record<string, unknown>>,
): ReadonlySet<string> {
  const names = Object.keys(values).filter((name) => !known.has(name));
  if (names.length === 0) return known;
  const all = [...known, ...names];
  const id = all.join('\n');
  let shared = nameSets.get(id);
  if (!shared) nameSets.set(id, (shared = new Set(all)));
  return shared;
}

/** Every part bound to each element, by any binder: nearly always one. */
const boundOn = new WeakMap<Element, readonly Bound[]>();

function register(entry: Bound): void {
  const entries = boundOn.get(entry.element) ?? [];
  if (!entries.includes(entry)) {
    boundOn.set(entry.element, [...entries, entry]);
  }
}

/**
 * Takes back a part's claim on its element while its binder is stopped: a
 * host taken off the page keeps its parts, and its claims would keep
 * another part's writes on an element it hands on. Started again, the
 * binder claims and writes them again.
 */
function unregister(entry: Bound): void {
  const others = boundOn.get(entry.element)?.filter((each) => each !== entry);
  if (others?.length) boundOn.set(entry.element, others);
  else boundOn.delete(entry.element);
}

/**
 * Removes what the binder wrote on an element that stopped being this part
 * (see the module comment): only what still holds the value it wrote, and
 * nothing another part bound to the element writes too.
 */
function release(entry: Bound): void {
  const { element } = entry;
  unregister(entry);
  const others = boundOn.get(element);
  const isClaimed = (name: string, kind: 'attrs' | 'style') => {
    for (const other of others ?? []) if (other[kind].has(name)) return true;
    return false;
  };
  for (const [name, value] of entry.written ?? []) {
    if (element.getAttribute(name) === value && !isClaimed(name, 'attrs')) {
      element.removeAttribute(name);
    }
  }
  const style = (element as HTMLElement).style as
    CSSStyleDeclaration | undefined;
  for (const [name, value] of entry.writtenStyle ?? []) {
    if (style?.getPropertyValue(name) === value && !isClaimed(name, 'style')) {
      style.removeProperty(name);
    }
  }
  entry.written = undefined;
  entry.writtenStyle = undefined;
}

/**
 * Brings the styles an element was rendered with up to date, where it still
 * has them. A child that replaces its own root renders the props its owner
 * gave it, from before the last changes (#601), and the definition would
 * take an old value for the consumer's. One that differs is theirs.
 */
function freshenStyles(
  element: Element,
  rendered: PartProps,
  now: PartProps,
): void {
  const { style } = element as HTMLElement;
  if (!style) return;
  let probe: CSSStyleDeclaration | undefined;
  const current = { ...now.yieldedStyle, ...now.style };
  const old = { ...rendered.yieldedStyle, ...rendered.style };
  for (const [name, value] of Object.entries(old)) {
    const next = current[name];
    if (value === undefined || next === undefined || next === value) continue;
    probe ??= element.ownerDocument.createElement('div').style;
    probe.setProperty(name, value);
    if (probe.getPropertyValue(name) === style.getPropertyValue(name)) {
      style.setProperty(name, next);
    }
  }
}

interface BoundItem extends Bound {
  readonly part: string;
  readonly key: string;
  /** The props written last: unchanged cached props need no write. */
  last?: PartProps;
}

const idObservers = new WeakMap<Window, MutationObserver>();

/**
 * A window's observer of part ids, one for every binder in it (#457). An
 * element that stops being a part has nothing bound to it, so a change of
 * its id reaches nobody.
 */
function idObserver(view: Window & typeof globalThis): MutationObserver {
  let observer = idObservers.get(view);
  if (!observer) {
    observer = new view.MutationObserver((records) => {
      const readers = new Set<() => void>();
      for (const { target } of records) {
        for (const { readIds } of boundOn.get(target as Element) ?? []) {
          if (readIds) readers.add(readIds);
        }
      }
      for (const readIds of readers) readIds();
    });
    idObservers.set(view, observer);
  }
  return observer;
}

/** A part element, or an item part's with its key. */
export type Target = string | ItemTarget;

const itemEntryId = (part: string, key: string) => `${part}\n${key}`;

/** The left-out parts already warned about, once per page. */
const warnedLeftOut = new Set<string>();

/**
 * Warns once about each composed part that has nowhere to render (composition
 * spec, Runtime changes 1): the runtime leaves it out, and can't tell a
 * development build.
 */
function warnLeftOut(parts: Instance['leftOutParts']): void {
  for (const { composer, composed, part } of parts) {
    const id = `${composer}\n${composed}\n${part}`;
    if (warnedLeftOut.has(id)) continue;
    warnedLeftOut.add(id);
    warn(
      `${composer} composes ${composed}, whose "${part}" part has no part ` +
        `to render on, so it is left out. Map it to null to leave it out ` +
        `on purpose.`,
    );
  }
}

export function createBinder<D extends AnyDefinition>(
  instance: Instance<D>,
  /** Internal: `createHostBinder()` gives a custom element's. */
  createHostEvents?: CreateHostEvents,
): Binder {
  // The registry holds instances of any definition.
  const onPage = instance as unknown as Instance;
  if (isDevelopmentMode) warnLeftOut(instance.leftOutParts);
  const bound = new Map<string, Bound>();
  /** Only in a component with items. */
  let items: Map<string, BoundItem> | undefined;
  let itemsByKey: Map<string, Set<BoundItem>> | undefined;
  /** Items, and a host's parts: nobody asks for another component's part. */
  let targets: Map<Element, Target> | undefined;
  const host = createHostEvents?.((element) => targets?.get(element));
  let unsubscribe: (() => void) | undefined;
  let unsubscribeItems: (() => void) | undefined;
  /** Keys of items to write on the next apply, or `'all'`. */
  let pending: Set<string> | 'all' = 'all';

  /**
   * Hands the instance the id the consumer gave a part's element: one that
   * differs from the part's id and from the one the element last held for
   * it, or none.
   */
  const readId = (part: string, entry: Bound): void => {
    const value = entry.element.getAttribute('id') || undefined;
    if (value === (instance.ids as Readonly<Record<string, string>>)[part]) {
      entry.partId = value;
      return;
    }
    // The part's id as it was (its id prop changed): the write that follows
    // brings it up to date.
    if (value !== undefined && value === entry.partId) return;
    entry.written?.delete('id');
    instance.adoptId(part as never, value);
    entry.partId = value;
  };

  const readIds = (): void => {
    instance.batch(() => {
      for (const [part, entry] of bound) readId(part, entry);
    });
  };

  /** Hears of a change of the element's id while started. */
  const observeId = (element: Element): void => {
    const view = element.ownerDocument.defaultView;
    if (!unsubscribe || !view) return;
    idObserver(view).observe(element, {
      attributes: true,
      attributeFilter: ['id'],
    });
  };

  const write = (part: string, entry: Bound): void => {
    const props = (instance.connect() as Readonly<Record<string, PartProps>>)[
      part
    ];
    if (props) writeProps(entry, props);
  };

  const writeItem = (entry: BoundItem): void => {
    const props = instance.connectItem(entry.part as never, entry.key);
    if (props === entry.last) return;
    entry.last = props;
    writeProps(entry, props);
  };

  const writeProps = (entry: Bound, props: PartProps): void => {
    const { element } = entry;
    entry.attrs = namesOf(entry.attrs, props.attrs);
    for (const name of entry.attrs) {
      const value = props.attrs[name];
      if (value === undefined) {
        if (element.hasAttribute(name)) element.removeAttribute(name);
        entry.written?.delete(name);
      } else if (element.getAttribute(name) !== value) {
        element.setAttribute(name, value);
        (entry.written ??= new Map()).set(name, value);
        if (name === 'id') entry.partId = value;
      }
    }
    const style = (element as HTMLElement).style as
      CSSStyleDeclaration | undefined;
    if (style) {
      if (props.style) entry.style = namesOf(entry.style, props.style);
      for (const name of entry.style) {
        const value = props.style?.[name];
        if (value === undefined) {
          style.removeProperty(name);
          entry.writtenStyle?.delete(name);
        } else if (style.getPropertyValue(name) !== value) {
          style.setProperty(name, value);
          (entry.writtenStyle ??= new Map()).set(
            name,
            style.getPropertyValue(name),
          );
        }
      }
    }
    if (props.properties) {
      const changing = host?.isChanging() ?? false;
      const target = element as unknown as Record<string, unknown>;
      const last = (entry.properties ??= new Map());
      for (const [name, value] of Object.entries(props.properties)) {
        if (value === undefined) continue;
        const known = changing ? last.get(name) : target[name];
        if (known !== value) target[name] = value;
        last.set(name, value);
      }
    }
    if (host && props.on && unsubscribe) host.listen(Object.keys(props.on));
  };

  const apply = (): void => {
    // An id the consumer changed is the part's from now on, not overwritten:
    // the observer hears of it only after a flush that comes first.
    readIds();
    for (const [part, entry] of bound) write(part, entry);
    const keys = pending;
    // Without items, there is nothing to tell apart.
    if (instance.definition.itemParts) pending = new Set();
    if (keys === 'all') {
      for (const entry of items?.values() ?? []) writeItem(entry);
      return;
    }
    for (const key of keys) {
      for (const entry of itemsByKey?.get(key) ?? []) writeItem(entry);
    }
  };

  const detachItem = (entry: BoundItem): void => {
    items?.delete(itemEntryId(entry.part, entry.key));
    // Two rows that swap keys in place (an index-keyed list) map each
    // element to the other key first: forget only this key's mapping.
    const target = targets?.get(entry.element);
    if (
      typeof target === 'object' &&
      target.part === entry.part &&
      target.key === entry.key
    ) {
      targets!.delete(entry.element);
    }
    const siblings = itemsByKey?.get(entry.key);
    siblings?.delete(entry);
    if (siblings?.size === 0) itemsByKey?.delete(entry.key);
    release(entry);
  };

  return {
    attach(part, element) {
      const current = bound.get(part);
      if ((current?.element ?? null) === element) return;
      const entry: Bound | undefined = element
        ? { element, readIds, attrs: NO_NAMES, style: NO_NAMES }
        : undefined;
      // One flush for the element and its id, which references follow.
      instance.batch(() => {
        if (current) {
          // Two elements that swap parts map each to the other part first.
          if (targets?.get(current.element) === part) {
            targets.delete(current.element);
          }
          bound.delete(part);
          release(current);
        }
        if (entry) {
          bound.set(part, entry);
          if (host) (targets ??= new Map()).set(entry.element, part);
          register(entry);
          observeId(entry.element);
          readId(part, entry);
        } else {
          // The element that gave the part an id is gone.
          instance.adoptId(part as never, undefined);
        }
        instance.attach(part as never, element);
      });
      if (unsubscribe && entry) {
        write(part, entry);
        pageInstances().add(onPage);
      }
    },
    attachItem(part, key, element, rendered) {
      const current = items?.get(itemEntryId(part, key));
      if (current?.element === element) return;
      if (element && rendered) {
        const now = instance.connectItem(part as never, key);
        if (now !== rendered) freshenStyles(element, rendered, now);
      }
      // The item that has the element until now: under index keys, rows that
      // change order pass theirs on.
      const holder = element ? targets?.get(element) : undefined;
      const other =
        typeof holder === 'object' && holder.part === part
          ? items?.get(itemEntryId(part, holder.key))
          : undefined;
      if (current) detachItem(current);
      // Another element for the item: the instance hears that the old one is
      // gone before the write below, or it would answer for that one, and
      // Splitter's own style would replace the consumer's (#601). The caller
      // batches, so nobody sees the item without an element.
      if (current && element) instance.attachItem(part as never, key, null);
      if (element) {
        const entry: BoundItem = {
          element,
          attrs: NO_NAMES,
          style: NO_NAMES,
          part,
          key,
        };
        register(entry);
        (items ??= new Map()).set(itemEntryId(part, key), entry);
        itemsByKey ??= new Map();
        let siblings = itemsByKey.get(key);
        if (!siblings) itemsByKey.set(key, (siblings = new Set()));
        siblings.add(entry);
        (targets ??= new Map()).set(element, { part, key });
      }
      // Written before the instance hears of it, so its item effects see
      // the element with its attributes (a row focused as it attaches needs
      // its tabindex).
      const entry = items?.get(itemEntryId(part, key));
      if (unsubscribe && entry) writeItem(entry);
      // It lets go before the instance reads the element, or its styles there
      // would count as the consumer's. After the write, which leaves alone
      // what both have: a focused row without its tabindex loses focus.
      if (other?.element === element) {
        detachItem(other!);
        instance.attachItem(part as never, other!.key, null);
      }
      // Invalidates the key, so its other parts are written on the flush.
      instance.attachItem(part as never, key, element);
    },
    rewriteItem(part, key) {
      const entry = items?.get(itemEntryId(part, key));
      if (!unsubscribe || !entry) return;
      entry.last = undefined;
      writeItem(entry);
    },
    itemOf(element) {
      const target = targets?.get(element);
      return typeof target === 'object' ? target : undefined;
    },
    start() {
      if (unsubscribe) return;
      host?.start();
      pending = 'all';
      unsubscribeItems = instance.subscribeItems((keys) => {
        if (pending === 'all') return;
        if (keys === null) pending = 'all';
        else for (const key of keys) pending.add(key);
      });
      unsubscribe = instance.subscribe(apply);
      for (const entry of bound.values()) {
        register(entry);
        observeId(entry.element);
      }
      for (const entry of items?.values() ?? []) register(entry);
      apply();
      // On the page once it has an element (agent bridge spec, Runtime
      // changes 2); a custom element's parts can attach later.
      if (bound.size > 0) pageInstances().add(onPage);
    },
    stop() {
      pageInstances().delete(onPage);
      for (const entry of bound.values()) unregister(entry);
      for (const entry of items?.values() ?? []) unregister(entry);
      unsubscribe?.();
      unsubscribe = undefined;
      unsubscribeItems?.();
      unsubscribeItems = undefined;
      host?.stop();
    },
    apply,
  };
}
