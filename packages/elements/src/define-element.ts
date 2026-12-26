/**
 * `defineElement` (design decisions 8 and 10): turns any definition into a
 * light-DOM custom element. The element is a thin host over the same
 * instance the React adapter uses; it renders nothing and has no shadow root.
 *
 * - Props: one property per prop, plus `default<Key>` for bindables. Plain
 *   props also have a kebab-case attribute; a bindable's attribute is
 *   `default-<key>` (uncontrolled), and setting its property makes it
 *   controlled, `undefined` uncontrolled again, keeping the value it had
 *   (owner, 2026-12-07, #266). The last write wins. A
 *   boolean attribute is true when present, except `"false"` on a prop that
 *   defaults to true (`dismissable="false"`).
 * - A bindable's property reads the current value, controlled or not, like a
 *   native input's `value` (owner, 2026-10-19): as the instance's state has
 *   it, else `instance.getValue()`. So writing back what it reads
 *   (`el.value = el.value`) makes the value controlled. Other properties
 *   read what was set, or the prop's default.
 * - Events: every event and bindable change is dispatched on the host as a
 *   bubbling, non-composed `CustomEvent` with the value in `detail`
 *   (`pressStart` → `pressstart`). An action event (`press`, `action`)
 *   also carries `source`, `event` and `waitUntil()`: a listener passes it
 *   a Promise while the event dispatches, and the action is pending until
 *   it settles (change details spec, Action events).
 * - Actions: one method per action the definition lists (`element.open()`),
 *   calling `instance.actions`.
 * - Parts: the element with `data-uni="<name>"` is the root, one with
 *   `data-uni-part="<name>-<part>"` a part outside it
 *   (`data-uni-part="dialog-trigger"`), and `data-element` marks the others
 *   (`data-element="Title"`), inside the host, minus those inside a nested UniAria element (of any kind) or a
 *   nested host of the same tag, re-scanned when the subtree changes or a
 *   nested element's tag is defined later. The DOM binder writes their
 *   attributes and delegates their listeners from the host's root. Item
 *   parts are every such element, keyed by the consumer's `data-key`; a prop
 *   that adopts `items` reads its collection from them while the consumer
 *   sets none, again whenever an item's text or `data-text-value` changes,
 *   and a bindable that does takes their keys as its default until its
 *   value changes (TagField's value, from its tags).
 *   In development, each scan reports markers that look like mistakes,
 *   once per page (`markers.ts`), and the first time an element becomes a
 *   part, attributes in its markup the binder is about to write over or
 *   remove (`owned.ts`).
 * - Lifecycle: `connectedCallback` → `start()`, `disconnectedCallback` →
 *   `stop()`, `attributeChangedCallback` → `setProps()` then `sync()`.
 * - Owners (decision 11): every host answers owner requests for its
 *   instance. A host whose definition names an owner links to the host its
 *   owner attribute names by id (`group="plan"`), else to the nearest
 *   owner around it; the `owner` property (an instance) wins over both. A
 *   link (`tooltip`) comes from its attribute or the host the element sits
 *   in directly, and has no property; a key found only by its attribute
 *   (`option-tooltip`) never comes from the host. An inherited link (a
 *   field's `form`) comes from its attribute or the nearest provider around
 *   the element, as an owner does, and an empty attribute (`form=""`) means
 *   none, as HTML's does. A host that answers lookups also answers them on
 *   its root part, so `form="signup"` finds `<form id="signup">` inside
 *   `<uni-form>`.
 */

import type {
  ActionDetails,
  ActionsOf,
  AnyDefinition,
  ChangeDetails,
  ChangeReason,
  ChangeSource,
  Instance,
  ItemsAdoption,
  LinkKey,
  OwnerLink,
  PartProps,
  PropInfo,
  PropsOf,
} from '@uniaria/core';
import {
  callbackName,
  createInstance,
  domEventName,
  isOwnerDefinition,
} from '@uniaria/core';
import type { Binder } from '@uniaria/core/dom';
import {
  createHostBinder,
  isDevelopmentMode,
  observeParts,
  provideOwner,
  queryItemParts,
  queryParts,
  requestOwner,
  UNI_HOST,
} from '@uniaria/core/dom';

import { checkMarkers, isHost, registerMarkers, warnOnce } from './markers';
import { checkOwned } from './owned';

export interface DefineElementOptions {
  /** Name prefix: `<prefix>-<definition name>`. Default: `uni`. */
  readonly prefix?: string;
  /** The full element name; overrides `prefix`. */
  readonly name?: string;
}

/** `on` + a capital: a callback prop, which the element dispatches instead. */
type IsCallback<Key> = Key extends `on${infer First}${string}`
  ? First extends Uppercase<First>
    ? true
    : false
  : false;

/**
 * The props a link sets in React (`tooltip`): an element takes a link from
 * its attribute or the host around it instead, so it has no such property.
 */
type LinkName<D extends AnyDefinition> = D['links'] extends readonly LinkKey[]
  ? D['links'][number]['name']
  : never;

/**
 * The element's prop properties, typed from the definition's schema: every
 * prop, and `default<Key>` for each bindable.
 */
export type ElementProperties<D extends AnyDefinition> = {
  -readonly [
    K in keyof PropsOf<D> as IsCallback<K> extends true
      ? never
      : K extends LinkName<D>
        ? never
        : K
  ]: PropsOf<D>[K];
};

/**
 * A value's change event (`selectedchange`, `openchange`, `valuechange`):
 * `detail` is the value, `reason` and `source` say why and who, `event` is
 * the DOM event behind it, when there is one (change details spec), and
 * `preventDefault()` cancels the change.
 */
export type UniChangeEvent<T = unknown> = CustomEvent<T> & {
  readonly reason: ChangeReason;
  readonly source: ChangeSource;
  /**
   * The DOM event that asked, as `details.event` in React and Vue: its
   * target tells which descendant a context menu was asked on, including
   * the iOS hold and Control+Enter that fire no `contextmenu`.
   */
  readonly event: Event | undefined;
};

/**
 * An action event (`press`, `action`; change details spec, Action events):
 * `detail` is the event's detail, `source` and `event` say who ran it and
 * the DOM event behind it, and `waitUntil(promise)`, called while the event
 * dispatches, keeps the action pending until the Promise settles.
 */
export type UniActionEvent<T = unknown> = CustomEvent<T> & {
  readonly source: ChangeSource;
  readonly event: Event | undefined;
  waitUntil(promise: PromiseLike<unknown>): void;
};

export type UniElement<D extends AnyDefinition> = HTMLElement &
  ElementProperties<D> &
  ActionsOf<D> & {
    /** The instance behind the element: `getState()` reads public state. */
    readonly instance: Instance<D>;
  };

/**
 * An element's class, as `defineElement()` returns it. Every element's
 * export is annotated with it: inferred, its declaration has to name the
 * definition's internal types (a tooltip link's, Popover's), which the
 * declaration build can't always reach (TS2883 in CI).
 */
export interface UniElementConstructor<D extends AnyDefinition> {
  new (): UniElement<D>;
  readonly prototype: UniElement<D>;
}

/** The details a change or commit event carries as its own properties. */
function detailsOf(details: ChangeDetails) {
  return {
    reason: details.reason,
    source: details.source,
    // Always a DOM event in the browser, from any realm (an iframe's).
    event: details.event as Event | undefined,
  };
}

function convert(info: PropInfo, value: string | null): unknown {
  if (value === null) return undefined;
  if (value === info.nullAttribute) return null;
  switch (info.type) {
    case 'boolean':
      // Present means true, as in HTML; `"false"` turns off a prop that is
      // on by default, which presence alone never could.
      return info.defaultValue !== true || value !== 'false';
    case 'number':
      return Number(value);
    case 'json':
      return JSON.parse(value) as unknown;
    default:
      return value;
  }
}

interface AdoptedItem {
  readonly key: string;
  readonly textValue?: string;
  readonly items?: AdoptedItem[];
  readonly [field: string]: unknown;
}

/**
 * An element's text as typeahead reads it: whitespace collapsed, without
 * the text of the elements in `excluded`, or of a UniAria host inside it,
 * such as a submenu inside its trigger item (Menu spec, Submenus).
 */
function textOf(
  element: HTMLElement,
  excluded: readonly HTMLElement[] = [],
): string {
  return ownText(element, excluded).replace(/\s+/g, ' ').trim();
}

function ownText(node: Node, excluded: readonly HTMLElement[]): string {
  let text = '';
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      text += child.nodeValue ?? '';
    } else if (
      child.nodeType === Node.ELEMENT_NODE &&
      !isHost(child as Element) &&
      !excluded.includes(child as HTMLElement)
    ) {
      text += ownText(child, excluded);
    }
  }
  return text;
}

/** An item's level from its attribute: a whole number from 1, else 1. */
function levelOf(element: HTMLElement, attribute: string): number {
  const level = Math.floor(Number(element.getAttribute(attribute)));
  return Number.isFinite(level) && level > 1 ? level : 1;
}

/** The same entries, in any order. */
const isSameSet = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && b.every((entry) => a.includes(entry));

/**
 * The collection an `items` adoption reads (`ItemsAdoption`): items and
 * sections in document order, each item inside the section around it, and,
 * with a `level`, inside the shallower item before it. The items in a `page`
 * are a field of the item with its key.
 */
function readItems(
  found: ReadonlyMap<string, ReadonlyMap<string, HTMLElement>>,
  adoption: ItemsAdoption,
): AdoptedItem[] {
  const entries = [
    ...[...(found.get(adoption.item) ?? [])].map(([key, element]) => ({
      key,
      element,
      isSection: false,
    })),
    ...[...(adoption.section ? (found.get(adoption.section) ?? []) : [])].map(
      ([key, element]) => ({ key, element, isSection: true }),
    ),
  ].sort((a, b) =>
    a.element.compareDocumentPosition(b.element) &
    Node.DOCUMENT_POSITION_FOLLOWING
      ? -1
      : 1,
  );
  const result: AdoptedItem[] = [];
  const sections: { element: HTMLElement; items: AdoptedItem[] }[] = [];
  const pages = adoption.page
    ? [...(found.get(adoption.page.part) ?? [])].map(([key, element]) => ({
        key,
        element,
        items: [] as AdoptedItem[],
      }))
    : [];
  /** The list of the innermost page around an element, else the first. */
  const listAround = (element: HTMLElement) => {
    let inner: (typeof pages)[number] | undefined;
    for (const page of pages) {
      if (!page.element.contains(element)) continue;
      if (!inner || inner.element.contains(page.element)) inner = page;
    }
    return inner?.items ?? result;
  };
  const byKey = new Map<string, Record<string, unknown>>();
  /** The items open for children, by the list they started in. */
  const open = new Map<AdoptedItem[], { level: number; item: AdoptedItem }[]>();
  for (const { key, element, isSection } of entries) {
    if (isSection) {
      const items: AdoptedItem[] = [];
      sections.push({ element, items });
      listAround(element).push({ key, items });
      continue;
    }
    const item: Record<string, unknown> = { key };
    if (adoption.hasText !== false) {
      const label = adoption.textPart
        ? found.get(adoption.textPart)?.get(key)
        : undefined;
      const excluded = (adoption.textExcludes ?? []).flatMap((part) => {
        const each = found.get(part)?.get(key);
        return each ? [each] : [];
      });
      item.textValue =
        element.getAttribute('data-text-value') ??
        (label ? textOf(label) : textOf(element, excluded));
    }
    for (const [attribute, { field, type }] of Object.entries(
      adoption.fields ?? {},
    )) {
      if (type === 'boolean') {
        if (element.hasAttribute(attribute)) item[field] = true;
        continue;
      }
      const value = element.getAttribute(attribute);
      if (value !== null) item[field] = value;
    }
    const section = sections.find((each) => each.element.contains(element));
    const list = section?.items ?? listAround(element);
    if (!byKey.has(key)) byKey.set(key, item);
    if (!adoption.level) {
      list.push(item as AdoptedItem);
      continue;
    }
    // Flat items nest by level: under the nearest shallower one before.
    const level = levelOf(element, adoption.level);
    const stack = open.get(list) ?? [];
    open.set(list, stack);
    while (stack.length > 0 && stack[stack.length - 1]!.level >= level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1]?.item as
      Record<string, unknown> | undefined;
    if (parent) {
      ((parent.items ??= []) as AdoptedItem[]).push(item as AdoptedItem);
    } else list.push(item as AdoptedItem);
    stack.push({ level, item: item as AdoptedItem });
  }
  for (const { key, items } of pages) {
    const opener = byKey.get(key);
    if (opener) opener[adoption.page!.field] = items;
  }
  return result;
}

/**
 * Defines `<uni-<name>>` for `definition` and returns its class. Returns the
 * existing class when the name is already defined, and `undefined` where
 * there is no `customElements` (Node, SSR).
 */
export function defineElement<D extends AnyDefinition>(
  definition: D,
  options: DefineElementOptions = {},
): UniElementConstructor<D> | undefined {
  if (typeof customElements === 'undefined') return undefined;
  if (isDevelopmentMode) registerMarkers(definition);
  const name = options.name ?? `${options.prefix ?? 'uni'}-${definition.name}`;
  const existing = customElements.get(name);
  if (existing) return existing as unknown as UniElementConstructor<D>;

  const infos = definition.schema.props;
  // Attributes items are read from, watched as the markers are.
  const itemAttributes = infos.flatMap((info) =>
    info.adopt && 'items' in info.adopt
      ? [
          ...Object.keys(info.adopt.items.fields ?? {}),
          ...(info.adopt.items.level ? [info.adopt.items.level] : []),
        ]
      : [],
  );
  const byAttribute = new Map<string, PropInfo>();
  for (const info of infos) {
    if (info.attribute !== false) byAttribute.set(info.attribute, info);
  }
  /**
   * Property name → the prop it sets. Bindables also take `default<Key>`;
   * an owned component's `owner` property sets no schema prop.
   */
  const properties = new Map<string, PropInfo | undefined>();
  for (const info of infos) {
    properties.set(info.key, info);
    if (info.kind === 'bindable') {
      properties.set(info.defaultKey!, info);
    }
  }
  const ownerLink = (definition as { owner?: OwnerLink }).owner;
  if (ownerLink) properties.set('owner', undefined);
  // Each link's attribute names its host by id (Tooltip spec, Resolved
  // questions 2).
  const links: readonly LinkKey[] = definition.links ?? [];
  const linkAttribute = (key: LinkKey) => key.attribute ?? key.name;
  const linkAttributes = new Map(links.map((key) => [linkAttribute(key), key]));
  const builtIn = Object.getOwnPropertyNames(HTMLElement.prototype);
  for (const property of properties.keys()) {
    if (builtIn.includes(property) || property === 'instance') {
      throw new Error(
        `[uniaria] ${definition.name}: prop "${property}" would shadow an element property.`,
      );
    }
  }
  const actions: readonly string[] = definition.actions ?? [];
  for (const action of actions) {
    // A host is never focused itself, so a `focus()` action (Toolbar's)
    // does what the host's own would mean: it moves focus into it.
    if (action === 'focus') continue;
    if (action in HTMLElement.prototype || action === 'instance') {
      throw new Error(
        `[uniaria] ${definition.name}: action "${action}" would shadow an element member.`,
      );
    }
  }

  class Element extends HTMLElement {
    /** Hosts around this element leave its parts alone. */
    static readonly [UNI_HOST] = true;

    static get observedAttributes(): string[] {
      return [
        ...byAttribute.keys(),
        ...(ownerLink ? [ownerLink.attribute] : []),
        ...linkAttributes.keys(),
      ];
    }

    static {
      for (const [property, info] of properties) {
        Object.defineProperty(this.prototype, property, {
          configurable: true,
          enumerable: true,
          get(this: Element) {
            // A bindable reads its current value, controlled or not, as a
            // native input's `value` does: as the component's state has it
            // (NumberField's number, not the text it adopted), else as the
            // bindable holds it. `default<Key>` reads what was set.
            if (info?.kind === 'bindable' && property === info.key) {
              const instance = this.instance as Instance;
              const state = instance.getState() as Record<string, unknown>;
              return property in state
                ? state[property]
                : instance.getValue(property);
            }
            const value = this.#values[property];
            return value === undefined && property === info?.key
              ? info.defaultValue
              : value;
          },
          set(this: Element, value: unknown) {
            this.#set(property, value);
          },
        });
      }
      for (const action of actions) {
        Object.defineProperty(this.prototype, action, {
          configurable: true,
          writable: true,
          value(this: Element, ...args: unknown[]) {
            const run = (
              this.instance.actions as Record<
                string,
                (...args: unknown[]) => unknown
              >
            )[action]!;
            return run(...args);
          },
        });
      }
    }

    readonly instance: Instance<D>;
    readonly #binder: Binder;
    readonly #values: Record<string, unknown> = {};
    /** Props the consumer set, which adoption never overrides. */
    readonly #explicit = new Set<string>();
    readonly #callbacks: Record<string, (detail: unknown) => void> = {};
    readonly #parts = new Map<string, HTMLElement>();
    readonly #items = new Map<string, Map<string, HTMLElement>>();
    /** What each `items` adoption last read, to set it only on a change. */
    readonly #adoptedItems = new Map<string, string>();
    /** Part elements whose markup was compared with their props. */
    readonly #checked = new WeakSet<HTMLElement>();
    /** Part elements attached while stopped, compared as the binder starts. */
    readonly #unchecked: {
      part: string;
      key?: string;
      element: HTMLElement;
    }[] = [];
    #unobserve: (() => void) | undefined;
    #unprovide: (() => void) | undefined;
    /** The provider on the root part, and its element. */
    #rootProvider: { element: HTMLElement; stop: () => void } | undefined;
    #unlink: (() => void) | undefined;
    readonly #unlinks = new Map<LinkKey, () => void>();

    constructor() {
      super();
      // A value's change event is cancelable and carries the change's
      // reason, source and event; `preventDefault()` cancels the change
      // (change details spec). `detail` is still the value.
      const changeEvents = new Set(
        definition.schema.props.flatMap((info) =>
          info.changeEvent ? [info.changeEvent] : [],
        ),
      );
      const actionEvents: Readonly<Record<string, { isAction?: boolean }>> =
        definition.events;
      for (const event of definition.schema.events) {
        if (actionEvents[event]?.isAction) {
          // Not cancelable: an action already ran. A listener waits through
          // the details' `waitUntil()`, which throws once this returns.
          this.#callbacks[callbackName(event)] = (
            detail: unknown,
            details?: ActionDetails,
          ) => {
            const actionEvent = new CustomEvent(domEventName(event), {
              detail,
              bubbles: true,
            });
            if (details) {
              Object.assign(actionEvent, {
                source: details.source,
                event: details.event as Event | undefined,
                waitUntil: (promise: PromiseLike<unknown>) =>
                  details.waitUntil(promise),
              });
            }
            this.dispatchEvent(actionEvent);
          };
          continue;
        }
        this.#callbacks[callbackName(event)] = changeEvents.has(event)
          ? (value: unknown, details?: ChangeDetails) => {
              const changeEvent = new CustomEvent(domEventName(event), {
                detail: value,
                bubbles: true,
                cancelable: true,
              });
              if (details) Object.assign(changeEvent, detailsOf(details));
              if (!this.dispatchEvent(changeEvent)) details?.cancel();
            }
          : (detail: unknown, details?: ChangeDetails) => {
              const plainEvent = new CustomEvent(domEventName(event), {
                detail,
                bubbles: true,
              });
              // A commit event (`layoutcommit`) says why and who, as a
              // change event does, and can't be cancelled.
              if (details) Object.assign(plainEvent, detailsOf(details));
              this.dispatchEvent(plainEvent);
            };
      }
      this.instance = createInstance(definition, {
        props: this.#props(),
        env: { document: this.ownerDocument },
        // `el.value = undefined` stops controlling and keeps what's shown.
        shouldKeepControlledValue: true,
      });
      this.#binder = createHostBinder(this.instance, this);
      // Properties a framework set before the element was defined shadow the
      // accessors; move them onto the accessors.
      for (const property of properties.keys()) {
        if (!Object.prototype.hasOwnProperty.call(this, property)) continue;
        const value = (this as Record<string, unknown>)[property];
        delete (this as Record<string, unknown>)[property];
        this.#set(property, value);
      }
    }

    connectedCallback(): void {
      this.#scan();
      this.#unobserve ??= observeParts(
        this,
        () => this.#scan(),
        itemAttributes,
      );
      this.#unprovide ??= provideOwner(this.instance as Instance, this);
      this.#provideOnRoot();
      // Linked before the first write, so a checkbox in a group starts with
      // the group's state.
      this.#relink();
      for (const key of links) this.#relinkKey(key);
      // In one batch, so the start's element effects run once the binder
      // has written the parts: an overlay open from the start is
      // `data-entering` as it shows.
      this.instance.batch(() => {
        this.instance.start();
        // Linked and started: the props the binder is about to write.
        for (const { part, key, element } of this.#unchecked.splice(0)) {
          this.#checkOwned(part, element, key);
        }
        this.#binder.start();
      });
    }

    disconnectedCallback(): void {
      this.#unobserve?.();
      this.#unobserve = undefined;
      this.#unprovide?.();
      this.#unprovide = undefined;
      this.#rootProvider?.stop();
      this.#rootProvider = undefined;
      // Before it lets go of its links: a field that still runs would report
      // what it shows without its form (#678).
      this.#binder.stop();
      this.instance.stop();
      this.#unlink?.();
      this.#unlink = undefined;
      this.instance.link(undefined);
      for (const [key, unlink] of this.#unlinks) {
        unlink();
        this.instance.link(undefined, key);
      }
      this.#unlinks.clear();
      this.instance.sync();
    }

    /** Asks for the owner again: on connect and when the attribute changes. */
    #relink(): void {
      if (!ownerLink) return;
      this.#unlink?.();
      // The owner named before is no longer this one's unless it answers.
      this.instance.link(undefined);
      this.#unlink = requestOwner(
        this,
        ownerLink.definition,
        (owner) => {
          this.instance.link(owner);
          this.instance.sync();
        },
        this.getAttribute(ownerLink.attribute) ?? undefined,
      );
      this.instance.sync();
    }

    /**
     * Answers lookups on the root part too, while connected: an id names
     * the part, as `form="signup"` names a `<form>`.
     */
    #provideOnRoot(): void {
      if (!isOwnerDefinition(definition)) return;
      const root = this.isConnected ? this.#parts.get('root') : undefined;
      if (root === this.#rootProvider?.element) return;
      this.#rootProvider?.stop();
      this.#rootProvider =
        root && root !== this
          ? {
              element: root,
              stop: provideOwner(this.instance as Instance, root),
            }
          : undefined;
    }

    /** Asks for a link again: on connect and when its attribute changes. */
    #relinkKey(key: LinkKey): void {
      this.#unlinks.get(key)?.();
      this.#unlinks.delete(key);
      this.instance.link(undefined, key);
      const id = this.getAttribute(linkAttribute(key)) ?? undefined;
      // An empty attribute is no link, as HTML's empty `form` is no form.
      if (id === '' && key.isInherited) {
        this.instance.sync();
        return;
      }
      // A key found only by its attribute never takes the host around.
      if (id !== undefined || !key.isAttributeOnly) {
        this.#unlinks.set(
          key,
          requestOwner(
            this,
            key,
            (target) => {
              this.instance.link(target, key);
              this.instance.sync();
            },
            id,
            // Never itself, which may provide the key it takes, as a
            // toolbar does.
            this.instance as Instance,
          ),
        );
      }
      this.instance.sync();
    }

    attributeChangedCallback(
      attribute: string,
      _previous: string | null,
      value: string | null,
    ): void {
      if (attribute === ownerLink?.attribute) {
        if (this.isConnected) this.#relink();
        return;
      }
      const key = linkAttributes.get(attribute);
      if (key) {
        if (this.isConnected) this.#relinkKey(key);
        return;
      }
      const info = byAttribute.get(attribute);
      if (!info) return;
      const property = info.kind === 'bindable' ? info.defaultKey! : info.key;
      this.#set(property, convert(info, value));
    }

    #props(): PropsOf<D> {
      return { ...this.#values, ...this.#callbacks } as PropsOf<D>;
    }

    #set(property: string, value: unknown, isExplicit = true): void {
      if (isExplicit && value !== undefined) this.#explicit.add(property);
      else this.#explicit.delete(property);
      if (Object.is(this.#values[property], value)) return;
      if (value === undefined) delete this.#values[property];
      else this.#values[property] = value;
      this.instance.setProps(this.#props());
      this.instance.sync();
    }

    /** Finds parts, adopts props from new part elements, attaches them. */
    #scan(): void {
      this.instance.batch(() => {
        const found = queryParts(this, definition);
        for (const part of definition.parts) {
          const element = found.get(part);
          if (element && element !== this.#parts.get(part)) {
            this.#adopt(part, element);
            this.#checkOwned(part, element);
          }
          if (element) this.#parts.set(part, element);
          else this.#parts.delete(part);
          this.#binder.attach(part, element ?? null);
        }
        if (definition.itemParts?.length) this.#scanItems();
      });
      if (this.#unprovide) this.#provideOnRoot();
      if (isDevelopmentMode) checkMarkers(this, definition);
    }

    /** Attaches item parts by key, and reads adopted collections. */
    #scanItems(): void {
      const found = queryItemParts(
        this,
        definition.itemParts!,
        isDevelopmentMode
          ? (element, reason) =>
              warnOnce(
                `${definition.name}: the ${element.getAttribute('data-element')} part ` +
                  (reason === 'no-key'
                    ? 'has no data-key, so it is left alone.'
                    : `with data-key "${element.getAttribute('data-key')}" repeats an earlier one, so it is left alone.`),
              )
          : undefined,
      );
      for (const info of infos) {
        const { adopt } = info;
        if (!adopt || !('items' in adopt)) continue;
        if (this.#explicit.has(info.key)) {
          this.#adoptedItems.delete(info.key);
          continue;
        }
        const items = readItems(found, adopt.items);
        if (info.kind === 'bindable') {
          this.#adoptKeys(info, items);
          continue;
        }
        const serialized = JSON.stringify(items);
        if (this.#adoptedItems.get(info.key) === serialized) continue;
        this.#adoptedItems.set(info.key, serialized);
        this.#set(info.key, items, false);
      }
      for (const part of definition.itemParts!) {
        const next = found.get(part) ?? new Map<string, HTMLElement>();
        const current = this.#items.get(part) ?? new Map<string, HTMLElement>();
        for (const key of current.keys()) {
          if (!next.has(key)) this.#binder.attachItem(part, key, null);
        }
        for (const [key, element] of next) {
          if (current.get(key) !== element) {
            this.#checkOwned(part, element, key);
            this.#binder.attachItem(part, key, element);
          }
        }
        this.#items.set(part, next);
      }
    }

    /**
     * In development, compares an element that becomes a part for the first
     * time with the props the binder writes there first (`owned.ts`): now
     * while started, else as the binder starts, once linked.
     */
    #checkOwned(part: string, element: HTMLElement, key?: string): void {
      if (!isDevelopmentMode || this.#checked.has(element)) return;
      if (!this.instance.isStarted()) {
        this.#unchecked.push({ part, key, element });
        return;
      }
      this.#checked.add(element);
      checkOwned({
        name: definition.name,
        tag: this.localName,
        part,
        isItem: key !== undefined,
        element,
        props:
          key === undefined
            ? (this.instance.connect() as Readonly<Record<string, PartProps>>)[
                part
              ]
            : this.instance.connectItem(part as never, key),
      });
    }

    /**
     * A bindable that adopts `items` takes their keys as its default
     * (TagField's value, from the `data-key`s of its tags), while the
     * consumer sets neither and its value is still the default adopted
     * last: once the value changes, the items are rendered from it.
     */
    #adoptKeys(info: PropInfo, items: readonly AdoptedItem[]): void {
      const property = info.defaultKey!;
      if (this.#explicit.has(property)) return;
      const keys = [...new Set(items.map((item) => item.key))];
      const adopted = (this.#values[property] ?? []) as readonly unknown[];
      if (isSameSet(keys, adopted)) return;
      const value = (this as unknown as Record<string, unknown>)[info.key];
      if (!Array.isArray(value) || !isSameSet(value, adopted)) return;
      this.#set(property, keys.length > 0 ? keys : undefined, false);
    }

    /**
     * Reads props the consumer left unset from a part (decision 8). A
     * bindable adopts into its default, so it stays uncontrolled.
     */
    #adopt(part: string, element: HTMLElement): void {
      for (const info of infos) {
        const { adopt } = info;
        if (!adopt || !('part' in adopt) || adopt.part !== part) continue;
        if (this.#explicit.has(info.key)) continue;
        const property = info.kind === 'bindable' ? info.defaultKey! : info.key;
        if (this.#explicit.has(property)) continue;
        const value =
          'tag' in adopt
            ? element.localName
            : 'property' in adopt
              ? (element as unknown as Record<string, unknown>)[adopt.property]
              : (element.getAttribute(adopt.attribute) ?? undefined);
        this.#set(property, value, false);
      }
    }
  }

  customElements.define(name, Element);
  return Element as unknown as UniElementConstructor<D>;
}
