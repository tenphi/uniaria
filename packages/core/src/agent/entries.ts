/**
 * The components on the page as the bridge sees them (agent bridge spec,
 * Finding components, Refs and order, Safety): one entry per instance on
 * the page registry that a person can reach, with its ref, kind, label, row,
 * sections and the state its definition reports, and `describe()`, which
 * turns an entry into the protocol's `AgentComponent`.
 *
 * A composed definition runs on its composer's instance, so Select is one
 * entry. An instance another one owns, such as a radio in its group, is
 * listed only where its surface says so; its owner reads it as a member.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/agent.ts and page/observe/registry.ts, at
 * 0.1.0-beta.24. Copyright Vercel, Inc. Licensed under the Apache License,
 * Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import { isDevelopment, warn } from '../dom/dev';
import { pageInstances } from '../dom/registry';
import type {
  AgentItem,
  AgentMember,
  AgentSurface,
  AnyDefinition,
  Instance,
} from '../runtime';
import {
  composedClosest,
  composedContains,
  confirmOf,
  isMarkedSecret,
  isOffLimits,
  isSecretControl,
} from './marks';
import { nameOf, rowElementOf, rowOf, sectionsOf, textOf } from './names';
import { isEmpty } from './text';
import type { AgentComponent } from './types';

type Surface = AgentSurface<unknown, unknown>;

/** One instance on the page, read once per scan. */
export interface Entry {
  readonly instance: Instance;
  readonly surface: Surface | undefined;
  readonly ref: string;
  readonly kind: string;
  readonly label: string | undefined;
  readonly row: string | undefined;
  readonly rowElement: Element | undefined;
  /** The labelled regions around it, outermost first. */
  readonly sections: readonly string[];
  /** Its part elements on the page, by part. */
  readonly parts: ReadonlyMap<string, Element>;
  readonly elements: readonly Element[];
  /** The part elements a person can see now. */
  readonly shown: readonly Element[];
  readonly isSecret: boolean;
  readonly isOffLimits: boolean;
  /** Whether its surface lists it now. */
  readonly isListed: boolean;
  /** What `expose()` returns now. */
  readonly state: Readonly<Record<string, unknown>>;
  /** What the surface reports, by the protocol's key. */
  readonly reported: Readonly<Record<string, unknown>>;
}

// What the bridge remembers, per realm and shared by every copy of it
// (agent bridge spec, Refs and order): each instance's ref, the refs of
// components that left by what named them, so the same component coming
// back takes its ref again, and what those showed when they left.
const MEMORY = Symbol.for('@uniaria/agent-memory/v1');

/** One component the bridge has read, while its instance is on the page. */
interface Seen {
  readonly ref: string;
  readonly instance: Instance;
  /** `kind|label|row|sections`: what names it on screen. */
  key: string;
  kind: string;
  label: string | undefined;
  row: string | undefined;
  sections: readonly string[];
  reported: Readonly<Record<string, unknown>>;
  /** Whether an agent could have read it: one hidden all along isn't kept. */
  wasListed: boolean;
  isPrivate: boolean;
  /** Its place among the listed components when last listed. */
  order: number;
}

interface Memory {
  count: number;
  readonly byInstance: WeakMap<Instance, Seen>;
  readonly live: Map<string, Seen>;
  /** Refs of components that left, by key, oldest first; the last 500 keys. */
  readonly retired: Map<string, string[]>;
  /** What components that left showed, by ref; the last 50. */
  readonly offPage: Map<string, OffPage>;
}

/** A component off the page, with the state it had. */
export interface OffPage {
  readonly component: AgentComponent;
  readonly sections: readonly string[];
  readonly order: number;
}

interface MemoryHolder {
  [MEMORY]?: Memory;
}

const RETIRED_LIMIT = 500;
const OFF_PAGE_LIMIT = 50;

function memory(): Memory {
  const holder = globalThis as MemoryHolder;
  return (holder[MEMORY] ??= {
    count: 0,
    byInstance: new WeakMap(),
    live: new Map(),
    retired: new Map(),
    offPage: new Map(),
  });
}

const keyOf = (
  kind: string,
  label: string | undefined,
  row: string | undefined,
  sections: readonly string[],
) => `${kind}|${label}|${row}|${sections.join('>')}`;

/**
 * The ref of an instance: the one it has, else one a component with the
 * same key left behind, else a new `c<N>`.
 */
function refOf(instance: Instance, key: string): string {
  const mind = memory();
  const known = mind.byInstance.get(instance);
  if (known) return known.ref;
  const queue = mind.retired.get(key);
  const back = queue?.shift();
  if (queue && !queue.length) mind.retired.delete(key);
  if (back) mind.offPage.delete(back);
  return back ?? `c${++mind.count}`;
}

/**
 * Takes back the ref of an instance that left the page and came back (a
 * moved element), so a component mounting with its key doesn't get it
 * too. If one already did while it was away, it gets a new ref instead.
 */
function reclaim(instance: Instance): void {
  const mind = memory();
  const known = mind.byInstance.get(instance);
  if (!known || mind.live.get(known.ref) === known) return;
  if (mind.live.has(known.ref)) {
    mind.byInstance.delete(instance);
    return;
  }
  const queue = mind.retired.get(known.key);
  const at = queue?.indexOf(known.ref) ?? -1;
  if (at >= 0) queue!.splice(at, 1);
  if (queue && !queue.length) mind.retired.delete(known.key);
  mind.offPage.delete(known.ref);
  mind.live.set(known.ref, known);
}

/** Keeps what a component that left showed, if it held a value. */
function keepOffPage(seen: Seen): void {
  const mind = memory();
  if (!seen.wasListed || seen.isPrivate || mind.offPage.has(seen.ref)) return;
  const keys = Object.keys(seen.reported).filter(
    (key) => key === 'value' || key === 'checked' || key === 'pressed',
  );
  if (!keys.length) return;
  const component: AgentComponent = {
    ref: seen.ref,
    component: seen.kind,
    offPage: true,
    actions: [],
  };
  if (seen.label) component.label = seen.label;
  if (seen.row) component.row = seen.row;
  for (const key of keys) component[key] = seen.reported[key] ?? null;
  mind.offPage.set(seen.ref, {
    component,
    sections: seen.sections,
    order: seen.order,
  });
  if (mind.offPage.size > OFF_PAGE_LIMIT) {
    mind.offPage.delete(mind.offPage.keys().next().value!);
  }
}

/** Forgets an instance that left the page, keeping its ref for its key. */
function retire(seen: Seen): void {
  const mind = memory();
  mind.live.delete(seen.ref);
  if (!seen.wasListed || seen.isPrivate) return;
  const queue = mind.retired.get(seen.key) ?? [];
  // Deleted first, so the key moves to the newest end.
  mind.retired.delete(seen.key);
  mind.retired.set(seen.key, [...queue, seen.ref]);
  if (mind.retired.size > RETIRED_LIMIT) {
    mind.retired.delete(mind.retired.keys().next().value!);
  }
  keepOffPage(seen);
}

/** What left the page, in the order it was on the page. */
export function leftPage(): readonly OffPage[] {
  return [...memory().offPage.values()].sort(
    (a, b) =>
      a.order - b.order ||
      Number(a.component.ref.slice(1)) - Number(b.component.ref.slice(1)),
  );
}

const checked = new WeakSet<Surface>();

/**
 * A definition's surface. In development, an action without `run()` warns
 * once, as the bridge first reads it: the runtime leaves the check here, so
 * a page without the bridge pays nothing for it.
 */
function surfaceOf(definition: AnyDefinition): Surface | undefined {
  const surface = (definition as { agent?: Surface }).agent;
  if (surface && isDevelopment() && !checked.has(surface)) {
    checked.add(surface);
    for (const [action, spec] of Object.entries(surface.actions ?? {})) {
      if (typeof spec.run !== 'function') {
        warn(
          `${definition.name}: agent action "${action}" needs a run() function.`,
        );
      }
    }
  }
  return surface;
}

const isElement = (value: unknown): value is Element =>
  typeof value === 'object' &&
  value !== null &&
  'isConnected' in value &&
  'closest' in value;

// `visibility: hidden` hides an element too.
const VISIBLE = { visibilityProperty: true, checkVisibilityCSS: true };

/**
 * Whether a person can see an element: it renders, isn't hidden from
 * screen readers, and isn't an overlay on its way out.
 */
export function isShown(element: Element): boolean {
  const rendered =
    typeof element.checkVisibility === 'function'
      ? element.checkVisibility(VISIBLE)
      : !element.closest('[hidden]');
  return (
    rendered &&
    composedClosest(element, '[aria-hidden="true"], [data-exiting]') === null
  );
}

/** The open modal dialog on top in a document, which makes the rest inert. */
function topModal(document: Document): Element | undefined {
  let modals: Element[];
  try {
    modals = [...document.querySelectorAll('dialog:modal')];
  } catch {
    return undefined;
  }
  const innermost = modals.filter(
    (modal) =>
      !modals.some((other) => other !== modal && modal.contains(other)),
  );
  return innermost.at(-1);
}

/**
 * Whether a person can't reach an element: it is inside `inert`, or behind
 * an open modal dialog, which makes the rest of the page inert natively.
 */
export function isBlocked(element: Element): boolean {
  if (composedClosest(element, '[inert]')) return true;
  const modal = topModal(element.ownerDocument);
  return modal !== undefined && !composedContains(modal, element);
}

/** Every part a person sees is out of reach, like the page behind a modal. */
export const isInert = (entry: Entry): boolean =>
  entry.shown.length > 0 && entry.shown.every(isBlocked);

/** The parts that name a component, in order (agent bridge spec, Labels). */
const LABEL_PARTS = ['label', 'input', 'title', 'trigger', 'root'];

function labelOf(
  parts: ReadonlyMap<string, Element>,
  shown: ReadonlySet<Element>,
  labelPart: string | undefined,
): string | undefined {
  const order = [
    ...(labelPart ? [labelPart] : []),
    ...LABEL_PARTS,
    ...parts.keys(),
  ];
  const named = (name: string, element: Element) =>
    (name === 'label' || name === 'title' ? textOf(element) : '') ||
    nameOf(element);
  const pass = (onlyShown: boolean) => {
    for (const name of order) {
      const element = parts.get(name);
      if (!element || (onlyShown && !shown.has(element))) continue;
      const text = named(name, element).slice(0, 80);
      if (text) return text;
    }
    return undefined;
  };
  return pass(true) ?? pass(false);
}

/** An instance's part elements on the page, by part. */
function partsOf(instance: Instance): Map<string, Element> {
  const parts = new Map<string, Element>();
  for (const part of instance.definition.parts) {
    const element = instance.element(part as never);
    if (isElement(element) && element.isConnected) parts.set(part, element);
  }
  return parts;
}

/**
 * The state a surface reports, by the protocol's key. A reader that returns
 * `undefined` leaves its key out, as a menu with nothing to check has no
 * `value`.
 */
function reportedOf(
  surface: Surface | undefined,
  state: unknown,
  api: unknown,
): Record<string, unknown> {
  const reported: Record<string, unknown> = {};
  for (const [key, read] of Object.entries(surface?.state ?? {})) {
    const value = read(state, api);
    if (value !== undefined) reported[key] = value;
  }
  return reported;
}

/**
 * The surface with only the actions it takes now: an action whose
 * `isShown()` says no is neither listed nor run.
 */
function takenNow(
  surface: Surface | undefined,
  api: unknown,
): Surface | undefined {
  const actions = surface?.actions;
  if (!actions || !Object.values(actions).some((spec) => spec.isShown)) {
    return surface;
  }
  return {
    ...surface,
    actions: Object.fromEntries(
      Object.entries(actions).filter(([, spec]) => spec.isShown?.(api) ?? true),
    ),
  };
}

/** Reads every instance on the registry once. */
function read(instance: Instance): Entry | undefined {
  const parts = partsOf(instance);
  if (parts.size === 0) return undefined;
  const surface = takenNow(surfaceOf(instance.definition), instance.api);
  const state = instance.getState() as Readonly<Record<string, unknown>>;
  const elements = [...new Set(parts.values())];
  const shown = elements.filter(isShown);
  const anchor =
    parts.get('trigger') ?? parts.get('root') ?? (elements[0] as Element);
  const rowElement = rowElementOf(anchor, elements);
  const kind =
    typeof surface?.kind === 'function'
      ? surface.kind(state, instance.api)
      : (surface?.kind ?? instance.definition.name);
  const label = labelOf(parts, new Set(shown), surface?.labelPart);
  const row = rowOf(rowElement, elements);
  const sections = sectionsOf(anchor, elements);
  return {
    instance,
    surface,
    ref: refOf(instance, keyOf(kind, label, row, sections)),
    kind,
    label,
    row,
    rowElement,
    sections,
    parts,
    elements,
    shown,
    isSecret:
      surface?.isSecret === true ||
      isMarkedSecret(elements) ||
      elements.some(isSecretControl),
    isOffLimits:
      isOffLimits(elements) ||
      elements.every(
        (element) =>
          element.localName === 'input' &&
          element.getAttribute('type') === 'hidden',
      ),
    isListed: surface?.isShown?.(state) ?? true,
    state,
    reported: reportedOf(surface, state, instance.api),
  };
}

/** Nodes in separate shadow roots don't compare: each goes by its hosts. */
function composedOrder(a: Node, b: Node): number {
  const path = (node: Node) => {
    const nodes = [node];
    for (
      let root = node.getRootNode() as Node & { host?: Element };
      root.host;
      root = root.host.getRootNode()
    ) {
      nodes.unshift(root.host);
    }
    return nodes;
  };
  const from = path(a);
  const to = path(b);
  let at = 0;
  while (at < from.length && at < to.length && from[at] === to[at]) at++;
  if (at === from.length) return -1;
  if (at === to.length) return 1;
  // `Node.DOCUMENT_POSITION_FOLLOWING`
  return from[at]!.compareDocumentPosition(to[at]!) & 4 ? -1 : 1;
}

/** Every instance on the page now, listed or not, by instance. */
export interface Page {
  /** The components an agent can reach, in document order. */
  readonly listed: readonly Entry[];
  /** Every instance with an element, listed or not. */
  readonly all: ReadonlyMap<Instance, Entry>;
}

/**
 * The page now: every instance on the registry with an element, and the
 * ones an agent can reach, in document order of their first shown part.
 */
export function scanPage(): Page {
  // Those that left first, so one coming back in their place takes its ref.
  const instances = pageInstances();
  for (const seen of [...memory().live.values()]) {
    if (!instances.has(seen.instance)) retire(seen);
  }
  for (const instance of instances) reclaim(instance);
  const all = new Map<Instance, Entry>();
  for (const instance of instances) {
    const entry = read(instance);
    if (entry) all.set(instance, entry);
  }
  const listed = [...all.values()]
    .filter(
      (entry) => entry.isListed && !entry.isOffLimits && entry.shown.length > 0,
    )
    .sort((a, b) => composedOrder(a.shown[0]!, b.shown[0]!));
  remember(all, listed);
  return { listed, all };
}

/**
 * Updates what the bridge remembers: each instance's key and state while
 * listed; one that left the page keeps its ref for its key and its last
 * state, and so does one still there but hidden now, like a field in a
 * closed dialog.
 */
function remember(
  all: ReadonlyMap<Instance, Entry>,
  listed: readonly Entry[],
): void {
  const mind = memory();
  const isListed = new Set(listed);
  for (const entry of all.values()) {
    let seen = mind.byInstance.get(entry.instance);
    if (!seen) {
      seen = {
        ref: entry.ref,
        instance: entry.instance,
        key: '',
        kind: entry.kind,
        label: undefined,
        row: undefined,
        sections: [],
        reported: {},
        wasListed: false,
        isPrivate: false,
        order: Infinity,
      };
      mind.byInstance.set(entry.instance, seen);
    }
    mind.live.set(seen.ref, seen);
    seen.isPrivate = entry.isSecret || entry.isOffLimits;
    if (isListed.has(entry)) {
      seen.key = keyOf(entry.kind, entry.label, entry.row, entry.sections);
      seen.kind = entry.kind;
      seen.label = entry.label;
      seen.row = entry.row;
      seen.sections = entry.sections;
      seen.reported = entry.reported;
      seen.wasListed = true;
      seen.order = listed.indexOf(entry);
      mind.offPage.delete(seen.ref);
    } else {
      keepOffPage(seen);
    }
  }
  // On the page with no element now: gone, as far as an agent can tell.
  for (const seen of [...mind.live.values()]) {
    if (!all.has(seen.instance)) retire(seen);
  }
}

/** The instances `entry` owns, as its surface reads them. */
export function membersOf(page: Page, entry: Entry): AgentMember[] {
  const members: AgentMember[] = [];
  for (const other of page.all.values()) {
    if (other.instance.owner() !== entry.instance || other.isOffLimits) {
      continue;
    }
    members.push({
      props: other.instance.getProps() as Readonly<Record<string, unknown>>,
      state: other.state,
      label: other.label,
      isDisabled: isDisabled(page, other),
    });
  }
  return members;
}

/** The entries `entry` owns, for the marks on what a step chooses. */
export const ownedBy = (page: Page, entry: Entry): Entry[] =>
  [...page.all.values()].filter(
    (other) => other.instance.owner() === entry.instance,
  );

/** Its items, from its data or its members. */
export function itemsOf(page: Page, entry: Entry): readonly AgentItem[] {
  const items = entry.surface?.items;
  return items ? items(entry.instance.api, membersOf(page, entry)) : [];
}

/**
 * The elements of the items with these keys: its item parts' and its
 * members', whose `value` is the key.
 */
export function itemElements(
  page: Page,
  entry: Entry,
  keys: readonly string[],
): Element[] {
  const elements: Element[] = [];
  for (const key of keys) {
    for (const part of entry.instance.definition.itemParts ?? []) {
      const element = entry.instance.itemElement(part as never, key);
      if (isElement(element) && element.isConnected) elements.push(element);
    }
  }
  for (const member of ownedBy(page, entry)) {
    const value = (member.instance.getProps() as { value?: unknown }).value;
    if (keys.includes(String(value))) elements.push(...member.elements);
  }
  return elements;
}

/** The button a component is, which `press` presses with no text. */
export function ownButton(entry: Entry): Element | undefined {
  const root = entry.parts.get('root');
  return root?.matches('button, [role="button"], a[href]') ? root : undefined;
}

const isDisabledElement = (element: Element) =>
  element.matches(':disabled') ||
  element.getAttribute('aria-disabled') === 'true';

/**
 * Whether a person can't change it now: disabled or read-only, behind a
 * modal or inside `inert`, a disabled native root or fields (a disabled
 * fieldset), or a closed overlay whose trigger is disabled.
 */
export function isDisabled(_page: Page, entry: Entry): boolean {
  const { state, reported, parts } = entry;
  if (state.isDisabled === true || state.isReadOnly === true) return true;
  if (isInert(entry)) return true;
  const button = ownButton(entry);
  if (button && isDisabledElement(button)) return true;
  if (parts.get('root')?.matches(':disabled')) return true;
  const fields = entry.elements.filter((element) =>
    element.matches('input:not([type=hidden]), textarea, select'),
  );
  if (
    fields.length > 0 &&
    fields.every((field) => field.matches(':disabled'))
  ) {
    return true;
  }
  const trigger = parts.get('trigger');
  return (
    reported.open === false &&
    trigger !== undefined &&
    isDisabledElement(trigger) &&
    !parts.has('input')
  );
}

/** A private value reads `"[redacted]"`; how it shows, like `open`, doesn't. */
export const redact = (entry: Entry, value: unknown, key = 'value'): unknown =>
  entry.isSecret && key !== 'open' && value !== '' && value != null
    ? '[redacted]'
    : value;

/**
 * Buttons and menu items inside a component's parts, like a dialog's
 * Cancel and Delete: visible, not inert and not inside `data-agent-hidden`.
 * An overlay's trigger is its `setOpen`, not one of its buttons.
 */
export function buttonsOf(entry: Entry): Element[] {
  const inside = entry.elements
    .filter((element) => element !== entry.parts.get('trigger'))
    .flatMap((element) => [
      ...element.querySelectorAll('button, [role=button], [role^=menuitem]'),
    ]);
  return [...new Set(inside)]
    .filter(
      (element) =>
        isShown(element) &&
        !composedClosest(element, '[inert], [data-agent-hidden]'),
    )
    .sort((a, b) => composedOrder(a, b));
}

/** A button's text, else its accessible name, like "Close" for an icon. */
export const textOrName = (element: Element): string =>
  textOf(element) || nameOf(element);

/** The state shown beside the reported keys when it says something. */
const SHOWN = [
  'min',
  'max',
  'step',
  'placeholder',
  'query',
  'multiple',
  'required',
  'errors',
];

/** The most characters of an open overlay's own text one entry carries. */
const READS = 1500;

/** The keys a field's value is under: `checked`, else `value`. */
export const fieldKey = (keys: readonly string[]): string | undefined =>
  keys.includes('checked')
    ? 'checked'
    : keys.includes('value')
      ? 'value'
      : undefined;

/** The reported keys that are the component's state, not extras. */
export const stateKeys = (entry: Entry): string[] =>
  Object.keys(entry.reported).filter((key) => !SHOWN.includes(key));

/**
 * The reported keys a change can move, for `observe`: the state, and an
 * autocomplete's `query`, which a person types and an agent sets.
 */
export const changeKeys = (entry: Entry): string[] =>
  Object.keys(entry.reported).filter(
    (key) => key === 'query' || !SHOWN.includes(key),
  );

/** The text of a field's error, while it shows one. */
function errorsOf(entry: Entry): string[] {
  if (entry.state.isErrorShown !== true) return [];
  const part = entry.parts.get('errorText') ?? entry.parts.get('error');
  const text = part && isShown(part) ? textOf(part) : '';
  return text ? [entry.isSecret ? '[redacted]' : text] : [];
}

/** One entry as the protocol shows it. */
export function describe(page: Page, entry: Entry): AgentComponent {
  const out: AgentComponent = {
    ref: entry.ref,
    component: entry.kind,
    actions: [],
  };
  if (entry.label) out.label = entry.label;
  if (entry.row) out.row = entry.row;
  const { reported } = entry;
  for (const key of stateKeys(entry)) {
    out[key] = redact(entry, reported[key] ?? null, key);
  }
  const extras: Record<string, unknown> = {
    required: entry.state.isRequired,
    errors: errorsOf(entry),
  };
  for (const key of SHOWN) {
    const value = key in reported ? reported[key] : extras[key];
    if (
      value === '' ||
      value == null ||
      value === false ||
      (Array.isArray(value) && !value.length)
    ) {
      continue;
    }
    out[key] = entry.isSecret && key === 'query' ? '[redacted]' : value;
  }
  if (entry.surface?.items) {
    const items = itemsOf(page, entry).map(({ value, label }) => ({
      value,
      label: entry.isSecret ? '[redacted]' : label,
    }));
    if (items.length <= 10) {
      if (items.length) out.items = items;
    } else {
      out.more = items.length;
    }
  }
  // What an empty field asks for, like "Name or email": an input's
  // attribute, or the text a value part shows in its place (a Select's).
  if (out.placeholder === undefined && isEmpty(out.value)) {
    const shown = entry.parts.get('value');
    const asks =
      entry.parts.get('input')?.getAttribute('placeholder') ??
      (shown?.hasAttribute('data-placeholder') ? textOf(shown) : '');
    if (asks) out.placeholder = asks;
  }
  const text = ['title', 'description']
    .map((name) => entry.parts.get(name))
    .filter((part): part is Element => !!part && isShown(part))
    .map((part) => textOf(part))
    .filter(Boolean);
  // What an open overlay says beside its title, without its buttons.
  const isOpen = reported.open === true;
  const content =
    isOpen && !entry.isSecret && !entry.surface?.items
      ? entry.parts.get('root')
      : undefined;
  if (content && isShown(content)) {
    const said = textOf(content, [
      ...['title', 'description', 'close']
        .map((name) => entry.parts.get(name))
        .filter((part): part is Element => !!part),
      ...content.querySelectorAll(
        'button, [role=button], [role^=menuitem], [data-agent-secret]',
      ),
    ]);
    if (said)
      text.push(said.length > READS ? `${said.slice(0, READS)}…` : said);
  }
  if (text.length) out.text = text;
  const confirm = confirmOf(entry.elements);
  if (confirm) out.confirm = confirm;
  // A toolbar's buttons are always on the page, as UI SDK lists them.
  const buttons =
    isOpen || entry.kind === 'toolbar' ? buttonsOf(entry).map(textOrName) : [];
  if (buttons.length) out.buttons = buttons;
  if (isDisabled(page, entry)) {
    out.disabled = true;
    return out;
  }
  out.actions = Object.keys(entry.surface?.actions ?? {});
  // An overlay that isn't a list opens itself to press one of its buttons.
  // A tooltip holds no buttons (the APG's tooltip pattern).
  const presses =
    'setOpen' in (entry.surface?.actions ?? {}) &&
    !entry.surface?.items &&
    entry.kind !== 'tooltip';
  if (buttons.length || presses || (!out.actions.length && ownButton(entry))) {
    out.actions.push('press');
  }
  return out;
}
