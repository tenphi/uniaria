/**
 * The DOM binder of a custom element (`./binder`), which also delegates each
 * part's listeners for its host from the host's root, the document or a
 * shadow root, as React delegates from its root container (owner,
 * 2026-10-19): in the bubble phase for events that bubble, so the consumer's
 * listeners on the path run first and can prevent one, and in the capture
 * phase for those that don't, like `pointerenter`. A bubbling event reaches
 * every part on its path, innermost first, as React's listeners on each part
 * element would; one that doesn't bubble reaches only its target's part.
 *
 * Never from the host itself: Chromium exposes an element with a `click` or
 * `mousedown` listener as clickable, and NVDA then says "clickable" before
 * every control inside it (probed; listeners on the document are not
 * reported). One pair of listeners per event type and root serves every host
 * in it, and none after a handler stops propagation.
 *
 * From the root capturing an event that comes after the browser changed a
 * live property until the root's bubble phase, where the instance hears of
 * it, the binder keeps that change (`isChanging()`).
 */

import type { AnyDefinition, Instance, PartProps } from '../runtime';
import { createBinder } from './binder';
import type { Binder, HostEvents, Target } from './binder';

type Dispatch = (event: Event) => void;

/**
 * One event type's listeners on a root, and the hosts they serve: with no
 * dispatch, a host that only guards its properties from the type's events.
 */
interface RootListener {
  readonly hosts: Map<Node, Dispatch | undefined>;
  readonly capture: Dispatch;
  readonly bubble: Dispatch;
}

const rootListeners = new WeakMap<Node, Map<string, RootListener>>();

/** Event types that come after the browser changed a live property. */
const CHANGING = new Set(['click', 'input', 'change']);

/** Per root, such events between its capture and bubble phases. */
const changingEvents = new WeakMap<Node, Set<Event>>();

/**
 * Whether an event of a `CHANGING` type is on its way to the hosts of
 * `root`. One whose propagation a listener stopped never reaches the bubble
 * phase, and counts until its dispatch ends.
 */
function isChanging(root: Node): boolean {
  const events = changingEvents.get(root);
  if (!events) return false;
  for (const event of events) {
    if (event.eventPhase === Event.NONE) events.delete(event);
  }
  return events.size > 0;
}

/**
 * Browsers send these only where an element or the document listens for them.
 * They don't look at a shadow root, so its host listens too, for nothing.
 */
const ASKED_FOR = new Set([
  'pointerenter',
  'pointerleave',
  'mouseenter',
  'mouseleave',
]);

const ignore = () => undefined;

/** The host that has to listen along with `root`, for events of `type`. */
const hostFor = (root: Node, type: string): Element | undefined =>
  ASKED_FOR.has(type) ? (root as Partial<ShadowRoot>).host : undefined;

/** The browser treats these as passive on the document unless told not to. */
const PASSIVE_BY_DEFAULT = new Set([
  'touchstart',
  'touchmove',
  'wheel',
  'mousewheel',
]);

/**
 * Hands `event` to every host on its path: innermost first for one that
 * bubbles, as the bubble phase reaches them, outermost first for one that
 * doesn't, as the capture phase does. None after a handler stops it.
 */
function dispatchToHosts(
  hosts: Map<Node, Dispatch | undefined>,
  event: Event,
): void {
  const reached: Dispatch[] = [];
  for (let node = event.target as Node | null; node; node = node.parentNode) {
    const dispatch = hosts.get(node);
    if (dispatch) reached.push(dispatch);
  }
  if (!event.bubbles) reached.reverse();
  for (const dispatch of reached) {
    dispatch(event);
    if (event.cancelBubble) return;
  }
}

/** Listens for `host`; with no `dispatch`, only to guard its properties. */
function listenFromRoot(
  root: Node,
  type: string,
  host: Node,
  dispatch?: Dispatch,
): void {
  let types = rootListeners.get(root);
  if (!types) rootListeners.set(root, (types = new Map()));
  let entry = types.get(type);
  if (!entry) {
    const hosts = new Map<Node, Dispatch | undefined>();
    entry = {
      hosts,
      // Events that don't bubble reach the root only while capturing, and
      // reach the hosts before any consumer's listener.
      capture: (event) => {
        if (!event.bubbles) dispatchToHosts(hosts, event);
        else if (CHANGING.has(type)) {
          let events = changingEvents.get(root);
          if (!events) changingEvents.set(root, (events = new Set()));
          events.add(event);
        }
      },
      // Bubbling ones once every listener on their path has run, so a
      // consumer's listener can prevent one first, as with React.
      bubble: (event) => {
        changingEvents.get(root)?.delete(event);
        dispatchToHosts(hosts, event);
      },
    };
    types.set(type, entry);
    const passive = PASSIVE_BY_DEFAULT.has(type) ? { passive: false } : {};
    root.addEventListener(type, entry.capture, { ...passive, capture: true });
    root.addEventListener(type, entry.bubble, passive);
    hostFor(root, type)?.addEventListener(type, ignore, true);
  }
  if (dispatch || !entry.hosts.has(host)) entry.hosts.set(host, dispatch);
}

function unlistenFromRoot(root: Node, type: string, host: Node): void {
  const types = rootListeners.get(root);
  const entry = types?.get(type);
  if (!types || !entry) return;
  entry.hosts.delete(host);
  if (entry.hosts.size > 0) return;
  root.removeEventListener(type, entry.capture, true);
  root.removeEventListener(type, entry.bubble);
  hostFor(root, type)?.removeEventListener(type, ignore, true);
  types.delete(type);
}

/** `createBinder()` for a custom element, whose part listeners it delegates. */
export function createHostBinder<D extends AnyDefinition>(
  instance: Instance<D>,
  host: HTMLElement,
): Binder {
  return createBinder(instance, (targetOf): HostEvents => {
    const delegated = new Set<string>();
    /** The root the listeners are on, from the first one to the last. */
    let root: Node | undefined;

    /**
     * The parts an event reaches, innermost first: every part on the path from
     * the target up to the host for a bubbling event, as the bubble phase
     * would, and only the target's own part for one that doesn't bubble.
     */
    const partsOf = (event: Event): Target[] => {
      let node = event.target as Node | null;
      if (!event.bubbles) {
        const target = node ? targetOf(node as Element) : undefined;
        return target === undefined ? [] : [target];
      }
      const path: Target[] = [];
      while (node && node !== host) {
        const target = targetOf(node as Element);
        if (target !== undefined) path.push(target);
        node = node.parentNode;
      }
      return path;
    };

    const dispatch = (event: Event): void => {
      for (const target of partsOf(event)) {
        // Fresh props for each part: a handler may have changed state.
        const props =
          typeof target === 'string'
            ? (instance.connect() as Readonly<Record<string, PartProps>>)[
                target
              ]
            : instance.connectItem(target.part as never, target.key);
        props?.on?.[event.type]?.(event as never);
      }
    };

    return {
      listen(types) {
        for (const type of types) {
          if (delegated.has(type)) continue;
          delegated.add(type);
          root ??= host.getRootNode();
          listenFromRoot(root, type, host, dispatch);
        }
      },
      isChanging: () => root !== undefined && isChanging(root),
      start() {
        root ??= host.getRootNode();
        for (const type of CHANGING) listenFromRoot(root, type, host);
        // Again, for a host that was moved: items with nothing new to write
        // don't ask for their events once more.
        for (const type of delegated)
          listenFromRoot(root, type, host, dispatch);
      },
      stop() {
        if (!root) return;
        for (const type of [...delegated, ...CHANGING]) {
          unlistenFromRoot(root, type, host);
        }
        root = undefined;
      },
    };
  });
}
