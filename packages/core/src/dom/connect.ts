/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/canvas/connect.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Drawing a connection from one port to another (issue #123): wiring
 * nodes in an editor, linking cards on a board, joining steps of a flow.
 * UI SDK's `createConnect`, on `createDrag`.
 *
 * - **Pointer.** A press on a port that moves drags a loose line out of
 *   it, whose end snaps onto the nearest port that can take it, within
 *   `radius()` screen pixels; letting go there connects (reason `drag`).
 *   Escape lets go. A port gone from the page since takes nothing, and
 *   nothing connects to or from one.
 * - **Keyboard.** `start(port)`, from a key the definition chooses on the
 *   focused node, begins at a port; while it runs, `keydown()` sends each
 *   arrow to the nearest port that can take it that way, Enter or Space
 *   connects (reason `option`), and Escape or Tab lets go. Focus stays
 *   where it was, and every step is announced.
 * - **Ports** carry `data-connect`: `source`, `target` or `candidate`,
 *   while a connection is drawn, so styles light up where it can go.
 * - **The loose end** is in the draft, in `point()`'s units, like a canvas
 *   viewport's `toCanvas`, for the definition to draw; `onDraftChange()`
 *   hears it, to draw it without a render.
 *
 * Where it differs from UI SDK: the press is taken with `createDrag`,
 * which prevents it so a node's own drag (`createMove`) leaves it, rather
 * than `stopPropagation()`, which UniAria never calls; a press that never
 * moves draws nothing; a keyboard connection lets go when a press lands
 * anywhere; ports get `touch-action: none`; a port's name is its
 * `aria-label` or text before its key; and messages get both ports' names.
 * React Aria and Cube UI Kit have no connections.
 */

import { nearestInDirection, arrowSpatialDirection } from '../collections';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import type { ReorderContext } from './reorder';
import type { DomHandlers, DomPartProps } from './types';
import { mergeHandlers } from './types';

/** What connecting needs of `setup()`'s context. */
export type ConnectContext = ReorderContext;

/** The connection being drawn. */
export interface ConnectDraft {
  /** The port it starts at. */
  readonly from: string;
  /** The port it would land on, or `null`. */
  readonly to: string | null;
  /** Its loose end, in `point()`'s units: on the port it would land on, else under the pointer. */
  readonly x: number;
  readonly y: number;
  /** Whether the keyboard draws it. */
  readonly isKeyboard: boolean;
}

/** A step, for the message screen readers hear. */
export interface ConnectMessage {
  readonly type: 'start' | 'target' | 'connect' | 'cancel';
  readonly from: string;
  readonly to?: string;
  /** What the ports are called: `label(port)`. */
  readonly fromLabel: string;
  readonly toLabel?: string;
}

/** A port's part in the connection being drawn. */
export type ConnectRole = 'source' | 'target' | 'candidate';

export interface ConnectOptions {
  /** The port part, an item part keyed by port. */
  readonly port: string;
  /**
   * Makes the connection, like adding an edge to a bindable with `set()`,
   * passing `change` on. Cancelling it says the connection didn't go
   * through: `change.cancel()` here, or the bindable's owner cancelling the
   * details it got.
   */
  onConnect(from: string, to: string, change: ChangeDetails): void;
  /** Whether `from` can connect to `to`; any other port by default. */
  canConnect?(from: string, to: string): boolean;
  /** A point on screen in your units, like a canvas viewport's `toCanvas`; client pixels by default. */
  point?(clientX: number, clientY: number): { x: number; y: number };
  /** How near, in screen pixels, the pointer comes to a port to snap onto it; 28. */
  radius?(): number;
  /** What screen readers call a port; its `aria-label`, text or key by default. */
  label?(port: string): string;
  /**
   * What screen readers hear at each step, in the page's language;
   * `connectMessage` (English) by default. `''` says nothing.
   */
  message?(message: ConnectMessage): string;
  /** Hears the draft on every change, and `null` as it ends: to draw the loose line without a render. */
  onDraftChange?(draft: ConnectDraft | null): void;
}

export interface Connect {
  /** The connection being drawn, or `null`. */
  draft(): ConnectDraft | null;
  /** Whether a connection is being drawn. */
  isActive(): boolean;
  /** A port's part in the connection being drawn, if any. */
  role(port: string): ConnectRole | undefined;
  /** Starts a connection from a port with the keyboard. Returns whether it started: some port has to take it. */
  start(from: string): boolean;
  /** Points the connection at a port, or at none. */
  target(to: string | null): boolean;
  /** Makes the connection the draft points at, and ends it. The reason is `action` by default. */
  commit(change?: ChangeOptions): boolean;
  /** Lets go of the connection without making it. */
  cancel(): void;
  /**
   * While the keyboard draws a connection: the arrows, Enter, Space,
   * Escape and Tab. Call it from the focused element's `keydown`; returns
   * whether it took the key.
   */
  keydown(event: KeyboardEvent): boolean;
  /** A port's props: `data-connect` and its handlers. */
  portProps(port: string, handlers?: DomHandlers): DomPartProps;
}

/** The English messages `createConnect` announces unless you pass `message`. */
export function connectMessage(message: ConnectMessage): string {
  if (message.type === 'start') {
    return `Connecting from ${message.fromLabel}. Arrows choose a port, Enter connects, Escape cancels.`;
  }
  if (message.type === 'target') return `To ${message.toLabel}.`;
  if (message.type === 'connect') {
    return `Connected ${message.fromLabel} to ${message.toLabel}.`;
  }
  return 'Canceled.';
}

const centerOf = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

export function createConnect(
  ctx: ConnectContext,
  options: ConnectOptions,
): Connect {
  const draft = ctx.state<ConnectDraft | null>(null);
  const ports = new Map<string, HTMLElement>();
  let pressed: { key: string; element: HTMLElement } | null = null;
  /**
   * A press the drag hasn't taken yet: it becomes `pressed` only in
   * `shouldStart`, so a second finger the drag turns away never changes
   * the port a drag runs from.
   */
  let offered: { key: string; element: HTMLElement } | null = null;
  /** The ports a pointer drag can land on, and their middles on screen, measured as it starts. */
  let targets: { key: string; x: number; y: number }[] = [];
  /** Stops listening for the press that lets go of a keyboard connection. */
  let stopOutside: (() => void) | null = null;

  const point = (x: number, y: number) => options.point?.(x, y) ?? { x, y };
  const portElement = (key: string) =>
    ports.get(key) ??
    (ctx.itemElement(options.port, key) as HTMLElement | null) ??
    null;
  const can = (from: string, to: string) =>
    from !== to && (options.canConnect?.(from, to) ?? true);
  const live = () =>
    [...ports.entries()].filter(([, element]) => element.isConnected);
  /** Whether a port is on the page, rather than gone with its node. */
  const isLive = (key: string) => ports.get(key)?.isConnected ?? false;
  const label = (key: string) => {
    if (options.label) return options.label(key);
    const element = portElement(key);
    return (
      element?.getAttribute('aria-label')?.trim() ||
      element?.textContent?.trim() ||
      key
    );
  };
  const say = (type: ConnectMessage['type'], from: string, to?: string) => {
    const text = (options.message ?? connectMessage)({
      type,
      from,
      fromLabel: label(from),
      ...(to === undefined ? {} : { to, toLabel: label(to) }),
    });
    const node = portElement(from);
    if (text) announce(text, node ? { document: node.ownerDocument } : {});
  };

  ctx.itemEffect(options.port, (key, node) => {
    const element = node as HTMLElement;
    ports.set(key, element);
    // A finger on a port draws a line rather than scrolling.
    const hasOwnTouchAction = element.style.touchAction !== '';
    if (!hasOwnTouchAction) element.style.touchAction = 'none';
    return () => {
      if (ports.get(key) === element) ports.delete(key);
      if (!hasOwnTouchAction && element.style.touchAction === 'none') {
        element.style.removeProperty('touch-action');
      }
    };
  });

  const setDraft = (next: ConnectDraft | null) => {
    const previous = draft.get();
    draft.set(next);
    // Every port's role changes as a connection starts or ends; between,
    // only the old and the new target's.
    if (previous?.from !== next?.from) ctx.invalidateItems();
    else if (previous?.to !== next?.to) {
      ctx.invalidateItems(
        [previous?.to, next?.to].filter(
          (key): key is string => typeof key === 'string',
        ),
      );
    }
    options.onDraftChange?.(next);
  };

  const listenOutside = (doc: Document) => {
    stopOutside?.();
    const onPress = () => {
      if (draft.get()?.isKeyboard) cancel();
    };
    doc.addEventListener('pointerdown', onPress, true);
    stopOutside = () => {
      doc.removeEventListener('pointerdown', onPress, true);
      stopOutside = null;
    };
  };

  const commit = (change: ChangeOptions = { reason: 'action' }) =>
    ctx.batch(() => {
      const current = draft.get();
      stopOutside?.();
      if (!current) return false;
      setDraft(null);
      const { from, to } = current;
      if (!to) return false;
      const isDone = requestChange(change, (asked) =>
        options.onConnect(from, to, asked),
      );
      if (isDone) say('connect', from, to);
      return isDone;
    });

  const cancel = () =>
    ctx.batch(() => {
      const current = draft.get();
      stopOutside?.();
      if (current) setDraft(null);
      drag.cancel();
      if (current?.isKeyboard) say('cancel', current.from);
    });

  const nearest = (x: number, y: number) => {
    const radius = options.radius?.() ?? 28;
    let best: { key: string; x: number; y: number; distance: number } | null =
      null;
    for (const target of targets) {
      // Measured as the drag started: one that went since takes nothing.
      if (!isLive(target.key)) continue;
      const distance = Math.hypot(target.x - x, target.y - y);
      if (distance <= radius && (!best || distance < best.distance)) {
        best = { ...target, distance };
      }
    }
    return best;
  };

  const drag = createDrag(ctx, {
    element: () => (offered ?? pressed)?.element ?? null,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    shouldStart: (event) => {
      if (!offered || event.defaultPrevented) return false;
      pressed = offered;
      return true;
    },
    onDragStart: (detail) => {
      const from = pressed?.key;
      if (from === undefined) return false;
      targets = live()
        .filter(([key]) => can(from, key))
        .map(([key, element]) => ({ key, ...centerOf(element) }));
      setDraft({
        from,
        to: null,
        ...point(detail.x, detail.y),
        isKeyboard: false,
      });
      return true;
    },
    onDrag: (detail) => {
      const current = draft.get();
      if (!current || current.isKeyboard) return;
      const near = nearest(detail.x, detail.y);
      // Near a port, the loose end snaps onto it.
      setDraft({
        ...current,
        to: near?.key ?? null,
        ...(near ? point(near.x, near.y) : point(detail.x, detail.y)),
      });
    },
    onDragEnd: (detail) => {
      pressed = null;
      targets = [];
      const current = draft.get();
      if (!current || current.isKeyboard) return;
      // Either port may have gone since the last move, with its node.
      const isGone =
        !isLive(current.from) || (current.to !== null && !isLive(current.to));
      if (detail.isCanceled || isGone) setDraft(null);
      else commit(changeOf('drag', detail.event));
    },
  });

  // Stopping mid-connection lets go of it.
  ctx.effect(() => () => {
    stopOutside?.();
    if (draft.get()) setDraft(null);
  });

  const start = (from: string) =>
    ctx.batch(() => {
      const element = portElement(from);
      if (!element || !live().some(([key]) => can(from, key))) return false;
      drag.cancel();
      const at = centerOf(element);
      setDraft({ from, to: null, ...point(at.x, at.y), isKeyboard: true });
      listenOutside(element.ownerDocument);
      say('start', from);
      return true;
    });

  const target = (to: string | null) =>
    ctx.batch(() => {
      const current = draft.get();
      if (!current || (to !== null && !can(current.from, to))) return false;
      const element = to === null ? null : portElement(to);
      const at = element ? centerOf(element) : null;
      setDraft({ ...current, to, ...(at ? point(at.x, at.y) : {}) });
      if (to !== null && current.isKeyboard) say('target', current.from, to);
      return true;
    });

  const keydown = (event: KeyboardEvent) => {
    const current = draft.get();
    if (!current?.isKeyboard || event.defaultPrevented || isComposing(event)) {
      return false;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return false;
    const direction = arrowSpatialDirection(event.key);
    // The port it points at, unless that one went with its node.
    const to = current.to !== null && isLive(current.to) ? current.to : null;
    if (direction) {
      event.preventDefault();
      const from = portElement(to ?? current.from);
      if (!from) return true;
      const candidates = live()
        .filter(([key]) => key !== current.to && can(current.from, key))
        .map(([key, element]) => ({
          key,
          rect: element.getBoundingClientRect(),
        }));
      const next = nearestInDirection(
        from.getBoundingClientRect(),
        candidates,
        direction,
      );
      if (next !== undefined) target(next);
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (to) commit(changeOf('option', event));
      return true;
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      // Tab still moves focus on.
      if (event.key === 'Escape') event.preventDefault();
      cancel();
      return true;
    }
    return false;
  };

  const role = (key: string): ConnectRole | undefined => {
    const current = draft.get();
    if (!current) return undefined;
    if (current.from === key) return 'source';
    if (current.to === key) return 'target';
    return can(current.from, key) ? 'candidate' : undefined;
  };

  const portHandlers = new Map<string, DomHandlers>();

  return {
    draft: () => draft.get(),
    isActive: () => draft.get() !== null,
    role,
    start,
    target,
    commit,
    cancel,
    keydown,
    portProps(key, handlers = {}) {
      let on = portHandlers.get(key);
      if (!on) {
        on = {
          pointerdown: (event) => {
            const element = portElement(key);
            if (!element) return;
            offered = { key, element };
            try {
              drag.handlers.pointerdown?.(event as never);
            } finally {
              offered = null;
            }
          },
        } satisfies DomHandlers;
        portHandlers.set(key, on);
      }
      return {
        attrs: { 'data-connect': role(key) },
        on: mergeHandlers(on, handlers),
      };
    },
  };
}
