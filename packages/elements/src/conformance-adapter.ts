/**
 * The custom-elements side of the mount contract (root AGENTS.md → The mount
 * contract): renders a conformance template as plain DOM, the way a consumer
 * writes it, wraps the part elements in the component's host, and applies
 * props as properties. Test support only; not exported.
 */

import { answers, callbackName, domEventName } from '@uniaria/core';
import type { AnyDefinition } from '@uniaria/core';
import { virtualizer } from '@uniaria/core/virtual';
import type {
  ConformanceAdapter,
  RenderedRows,
  RenderedToast,
  TemplateComponent,
  TemplateRows,
} from '@uniaria/testing';
import { VIRTUALIZER, renderTemplate } from '@uniaria/testing';

import type {
  UniActionEvent,
  UniChangeEvent,
  UniElement,
} from './define-element';

/**
 * Wraps the smallest run of siblings that holds every part in `host`, so
 * markup around the parts (a form, a sibling button) stays outside it.
 */
function wrap(parts: readonly Element[], host: HTMLElement): void {
  let ancestor = parts[0]!.parentNode!;
  while (!parts.every((part) => ancestor.contains(part))) {
    ancestor = ancestor.parentNode!;
  }
  const children = Array.from(ancestor.childNodes);
  const holding = children.filter((child) =>
    parts.some((part) => child.contains(part)),
  );
  const first = children.indexOf(holding[0]!);
  const last = children.indexOf(holding.at(-1)!);
  ancestor.insertBefore(host, holding[0]!);
  host.append(...children.slice(first, last + 1));
}

interface RenderedRowsState {
  readonly renderedKeys: readonly string[];
  readonly renderedSections: readonly string[];
  readonly toasts: readonly RenderedToast[];
}

/** A keyed row's identity: its part and `data-key`. */
function rowId(node: Node): string | null {
  if (!(node instanceof Element) || !node.hasAttribute('data-key')) return null;
  return `${node.getAttribute('data-element')}\n${node.getAttribute('data-key')}`;
}

/**
 * Makes `parent`'s children the `next` nodes, keeping each element whose
 * part and `data-key` stay (and patching its keyed children, a group's, or
 * else its text, a toast's title), as a keyed renderer such as lit-html's
 * `repeat` does. Kept rows are never
 * moved, so a focused option keeps focus.
 */
function patch(parent: ParentNode, next: readonly Node[]): void {
  const current = new Map<string, Element>();
  for (const child of Array.from(parent.childNodes)) {
    const id = rowId(child);
    if (id !== null) current.set(id, child as Element);
  }
  const wanted = next.map((node) => {
    const id = rowId(node);
    const kept = id === null ? undefined : current.get(id);
    if (!kept) return node;
    current.delete(id!);
    if (Array.from(node.childNodes).some((child) => rowId(child) !== null)) {
      patch(kept, Array.from(node.childNodes));
    } else if (kept.textContent !== node.textContent) {
      kept.replaceChildren(...node.childNodes);
    }
    return kept;
  });
  const keep = new Set(wanted);
  for (const child of Array.from(parent.childNodes)) {
    if (!keep.has(child)) child.remove();
  }
  wanted.forEach((node, index) => {
    const at = parent.childNodes[index] ?? null;
    if (at !== node) parent.insertBefore(node, at);
  });
}

/** Throws unless the running test file imports the component's entry. */
function assertRegistered(component: string): void {
  if (customElements.get(`uni-${component}`)) return;
  throw new Error(
    `<uni-${component}> is not registered: import '../${component}'.`,
  );
}

/** A registered component's parts outside its root, from its definition. */
function outsideParts(component: string): readonly string[] {
  assertRegistered(component);
  const element = document.createElement(`uni-${component}`);
  const { definition } = (element as UniElement<AnyDefinition>).instance;
  return definition.outsideParts ?? [];
}

/**
 * The details a React or Vue callback gets, from the event an element
 * dispatched: a change's `reason`, `source` and `event`, `cancel()` as the
 * event's `preventDefault()`, and an action event's `waitUntil()` (change
 * details spec).
 */
function callbackDetails(domEvent: Event) {
  const carried = domEvent as Partial<UniChangeEvent & UniActionEvent>;
  const { waitUntil } = carried;
  return {
    reason: carried.reason,
    source: carried.source,
    event: carried.event,
    cancel: () => domEvent.preventDefault(),
    get isCanceled() {
      return domEvent.defaultPrevented;
    },
    ...(waitUntil
      ? {
          waitUntil: (promise: PromiseLike<unknown>) =>
            waitUntil.call(domEvent, promise),
        }
      : {}),
  };
}

/** A component's events by the name of their callback: `onAction`, `action`. */
function eventsByCallback(host: Element): ReadonlyMap<string, string> {
  const { schema } = (host as UniElement<AnyDefinition>).instance.definition;
  return new Map(schema.events.map((event) => [callbackName(event), event]));
}

/**
 * Calls the scenario's own handlers of the events of `host` (`onAction`),
 * which a consumer of elements writes as listeners. They get what React and
 * Vue pass: `cancel()` prevents a change event's default, and a Promise the
 * handler returns goes to an action event's `waitUntil()` (change details
 * spec, Action events). Events bubble, and a component nested in this one
 * has handlers of its own.
 */
function callHandlers(
  host: Element,
  handlers: ReadonlyMap<string, unknown>,
): void {
  for (const [key, event] of eventsByCallback(host)) {
    host.addEventListener(domEventName(event), (domEvent) => {
      if (domEvent.target !== host) return;
      const handler = handlers.get(key);
      if (typeof handler !== 'function') return;
      const details = callbackDetails(domEvent);
      const returned: unknown = handler(
        (domEvent as CustomEvent).detail,
        details,
      );
      if (
        details.waitUntil &&
        typeof (returned as PromiseLike<unknown> | undefined)?.then ===
          'function'
      ) {
        details.waitUntil(returned as PromiseLike<unknown>);
      }
    });
  }
}

/** Props with `VIRTUALIZER` replaced by the virtualizer it stands for. */
function resolveProps(
  props: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    result[key] = value === VIRTUALIZER ? virtualizer : value;
  }
  return result;
}

/** Ids for hosts a nested component names by attribute. */
let hostIds = 0;

export const elementsAdapter: ConformanceAdapter = {
  name: 'elements',
  async mount({ component, props, template, events, record, container }) {
    const name = `uni-${component}`;
    assertRegistered(component);
    // Nested components get their own hosts, props set as properties and
    // handlers as listeners.
    const nestedHosts = new Map<Element, Readonly<Record<string, unknown>>>();
    const nestedHost = (node: TemplateComponent) => {
      assertRegistered(node.component);
      const element = document.createElement(`uni-${node.component}`);
      const ownEvents = eventsByCallback(element);
      const { links = [] } = (element as UniElement<AnyDefinition>).instance
        .definition;
      for (const [key, value] of Object.entries(node.props)) {
        if (ownEvents.has(key)) continue;
        const link = links.find(({ name }) => name === key);
        // No link on purpose: an element says so with an empty attribute.
        if (link && value === null) {
          element.setAttribute(link.attribute ?? link.name, '');
          continue;
        }
        (element as unknown as Record<string, unknown>)[key] = value;
      }
      callHandlers(element, new Map(Object.entries(node.props)));
      nestedHosts.set(element, node.props);
      return element;
    };
    const rowSites: { node: TemplateRows; parent: ParentNode }[] = [];
    /** The nested host around an element, if any. */
    const nestedHostOf = (element: ParentNode): Element | undefined => {
      let node: ParentNode | null = element;
      while (node && !nestedHosts.has(node as Element)) node = node.parentNode;
      return (node as Element | null) ?? undefined;
    };
    /**
     * Renders `sites`, the rows of the component `owner` hosts, once it has
     * its props, and again on each renderedkeyschange or toastschange.
     */
    const renderRowsOf = (
      owner: UniElement<AnyDefinition>,
      sites: readonly { node: TemplateRows; parent: ParentNode }[],
    ) => {
      if (sites.length === 0) return;
      const state = owner.instance.getState() as Partial<RenderedRowsState>;
      let rendered: RenderedRows = {
        keys: state.renderedKeys ?? [],
        sections: state.renderedSections ?? [],
        toasts: state.toasts ?? [],
      };
      const render = (changes: Partial<RenderedRows>) => {
        rendered = { ...rendered, ...changes };
        for (const { node, parent } of sites) {
          const fragment = renderTemplate(
            node.rows(rendered),
            document,
            owner.instance.definition.name,
            { host: nestedHost, outsideParts },
          );
          patch(parent, Array.from(fragment.childNodes));
        }
      };
      render({});
      // Synchronously, as the virtualization spec asks of consumers.
      owner.addEventListener('renderedkeyschange', (domEvent) => {
        if (domEvent.target !== owner) return;
        render((domEvent as CustomEvent<Partial<RenderedRows>>).detail);
      });
      owner.addEventListener('toastschange', (domEvent) => {
        if (domEvent.target !== owner) return;
        const { detail } = domEvent as CustomEvent<readonly RenderedToast[]>;
        render({ toasts: detail });
      });
    };
    container.appendChild(
      renderTemplate(template, document, component, {
        host: nestedHost,
        rowsIn: (node, parent) => rowSites.push({ node, parent }),
        outsideParts,
      }),
    );
    const isOwn = (part: Element) => {
      for (let node = part.parentElement; node; node = node.parentElement) {
        if (nestedHosts.has(node)) return false;
      }
      return true;
    };
    const parts = Array.from(
      container.querySelectorAll('[data-element], [data-uni], [data-uni-part]'),
    ).filter(isOwn);
    if (parts.length === 0) throw new Error('The template has no parts.');

    const host = document.createElement(name) as UniElement<never>;
    // A nested component that links to this one goes inside its host, as a
    // consumer writes `<uni-tooltip><uni-button>…</uni-button>…</uni-tooltip>`.
    // A key found only by its attribute names the host by id, as a consumer
    // writes `option-tooltip="…"`, unless the nested props leave it unset.
    for (const [nestedHost, nestedProps] of nestedHosts) {
      if (!isOwn(nestedHost)) continue;
      const { definition } = (nestedHost as UniElement<AnyDefinition>).instance;
      const keys = (definition.links ?? []).filter((key) =>
        answers(host.instance.definition, key),
      );
      if (keys.length > 0) parts.push(nestedHost);
      for (const key of keys) {
        if (!key.isAttributeOnly) continue;
        if (key.name in nestedProps && nestedProps[key.name] == null) {
          continue;
        }
        host.id ||= `${component}-${(hostIds += 1)}`;
        nestedHost.setAttribute(key.attribute ?? key.name, host.id);
      }
    }
    // The scenario's own handlers of the component's events (`onPress`,
    // `onValueChange`) are listeners: see `callHandlers()`.
    const ownEvents = eventsByCallback(host);
    const handlers = new Map<string, unknown>();
    const apply = (next: Readonly<Record<string, unknown>>) => {
      for (const [key, value] of Object.entries(resolveProps(next))) {
        if (ownEvents.has(key)) handlers.set(key, value);
        else (host as unknown as Record<string, unknown>)[key] = value;
      }
    };
    apply(props);
    renderRowsOf(
      host as UniElement<AnyDefinition>,
      rowSites.filter(({ parent }) => !nestedHostOf(parent)),
    );
    for (const nestedElement of nestedHosts.keys()) {
      renderRowsOf(
        nestedElement as UniElement<AnyDefinition>,
        rowSites.filter(({ parent }) => nestedHostOf(parent) === nestedElement),
      );
    }
    // Events bubble: a nested component's own events aren't this one's.
    for (const event of events) {
      host.addEventListener(domEventName(event), (domEvent) => {
        if (domEvent.target !== host) return;
        record(event, (domEvent as CustomEvent).detail);
      });
    }
    // After recording, as React and Vue call them.
    callHandlers(host, handlers);
    wrap(parts, host);

    return {
      async setProps(next) {
        apply(next);
      },
      state: () =>
        host.instance.getState() as Readonly<Record<string, unknown>>,
      async call(action, ...args) {
        // The element's own method, as a consumer calls it.
        return await (
          host as unknown as Record<
            string,
            (...args: readonly unknown[]) => unknown
          >
        )[action]!(...args);
      },
      renderCount: () => 0,
      async unmount() {
        container.replaceChildren();
      },
    };
  },
};
