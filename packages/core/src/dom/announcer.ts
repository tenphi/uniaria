/*
 * Portions adapted from React Spectrum (LiveAnnouncer.tsx):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * The live announcer: messages for screen-reader users that nothing on the page
 * shows, like a result count or a value a spin button stepped to
 * (`docs/_internal/interaction-layer.md` §10). Modelled on React Aria's
 * `LiveAnnouncer`
 * (`references/react-spectrum/packages/react-aria/src/live-announcer/LiveAnnouncer.tsx`).
 *
 * - One visually hidden container per document, prepended to `<body>` on the
 *   first message, holding an assertive and a polite `role="log"` region.
 *   Screen readers only track live regions that exist before their content
 *   changes, so the regions stay between messages. On a page that had just
 *   opened, VoiceOver and NVDA missed a message sent with new regions, and
 *   read it once the regions were made ahead (`prepareAnnouncer`), as a toast
 *   region does; later on the page they read one sent with new regions too
 *   (real screen readers, 2026-12-22). The container sits outside every
 *   consumer tree, and `data-uni-live-announcer` keeps it exposed while a
 *   modal hides the rest of the page.
 * - Each message is a new node, so repeating a message announces it again.
 *   It is removed after its timeout. Empty messages are dropped: they would
 *   announce nothing.
 * - Safari ignores a region inserted less than about 100 ms earlier, so
 *   messages sent in that time wait and then go in together, in order. React
 *   Aria delays only the first one, which lets the second overtake it.
 * - The announcer is stored on the window under a `Symbol.for` key, so every
 *   copy of UniAria on a page shares one container. A container something else
 *   removed (a test, a framework that swaps `<body>`) is replaced on the next
 *   message.
 * - A modal `<dialog>` makes the rest of the page inert, and Chromium drops
 *   inert live regions from the accessibility tree (probed: ignored as
 *   `activeModalDialog`). So an open modal hosts the container
 *   (`hostAnnouncer`), the topmost one still in the document, and the
 *   container goes back to `<body>` when the last closes. A move waits the
 *   same 100 ms as a new container.
 * - To a screen reader, a message that moves along is a new one: NVDA read
 *   the last message again each time a dialog opened or closed (#266). So a
 *   move takes the messages out. One that has just gone in may not be heard:
 *   "Saved" as the dialog closes, which VoiceOver lost to the focus that went
 *   back. It goes in again after the move, unless the user pressed something
 *   since, which stops a screen reader anyway.
 */

export type Politeness = 'assertive' | 'polite';

/**
 * Text to read, or the id of an element to read instead, which may stay
 * hidden: screen readers read it through `aria-labelledby`.
 */
export type AnnouncerMessage = string | { readonly 'aria-labelledby': string };

export interface AnnounceOptions {
  /**
   * `assertive` (the default) interrupts the screen reader; `polite` waits
   * until it is idle.
   */
  readonly politeness?: Politeness;
  /** How long the message stays in its region, in ms. 7000 by default. */
  readonly timeout?: number;
  /** The document to announce in; the global `document` by default. */
  readonly document?: Document;
}

/** The window properties; part of the contract between copies of UniAria. */
const KEY = Symbol.for('@uniaria/announcer/v1');
const HOSTS = Symbol.for('@uniaria/announcer-hosts/v1');

const DEFAULT_TIMEOUT = 7000;

/**
 * Safari announces nothing into a region inserted too recently. React Aria
 * found shorter waits unreliable.
 */
const SETTLE_DELAY = 100;

/**
 * After this long in its region, a message counts as heard. Of those taken out
 * sooner, VoiceOver missed nearly all up to 100 ms, some at 200 ms and none
 * from 350 ms on, and NVDA only those taken out at once (probed, #266).
 */
const HEARD_DELAY = 500;

/** What the user does to go on, which stops a screen reader. */
const INPUTS = ['keydown', 'pointerdown'] as const;

/**
 * React Aria's visually hidden styles. Hiding the container is behaviour, so
 * UniAria sets them through the CSSOM, which needs no stylesheet or CSP nonce.
 */
const VISUALLY_HIDDEN = {
  border: '0',
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: '0',
  position: 'absolute',
  width: '1px',
  whiteSpace: 'nowrap',
} satisfies Partial<CSSStyleDeclaration>;

/** What the window holds; every copy of UniAria calls it the same way. */
interface Announcer {
  announce(
    message: AnnouncerMessage,
    politeness: Politeness,
    timeout: number,
  ): void;
  /** Both regions when `politeness` is missing. */
  clear(politeness?: Politeness): void;
  destroy(): void;
  isAttached(): boolean;
  /** Moves the container to the topmost host in the document, or `<body>`. */
  place(): void;
}

interface Announcement {
  readonly message: AnnouncerMessage;
  readonly politeness: Politeness;
  readonly timeout: number;
}

/** An announcement in its region. */
interface Inserted {
  readonly announcement: Announcement;
  /** When it went in, on the window's clock. */
  readonly time: number;
  /** Its removal timer. */
  readonly timer: number;
  /** The user pressed something since. */
  isPassed: boolean;
}

type AnnouncerWindow = Window & {
  [KEY]?: Announcer;
  /** The elements hosting the container, the last on top. */
  [HOSTS]?: Element[];
};

/**
 * Reads `message` to screen-reader users. Does nothing without a document
 * (on the server) or before `<body>` exists.
 */
export function announce(
  message: AnnouncerMessage,
  options: AnnounceOptions = {},
): void {
  const text =
    typeof message === 'string' ? message : message['aria-labelledby'];
  if (text === '') return;
  announcerOf(options.document)?.announce(
    message,
    options.politeness ?? 'assertive',
    options.timeout ?? DEFAULT_TIMEOUT,
  );
}

/**
 * Creates the live regions now, for a message that comes later: on a page
 * that has just opened, screen readers can miss one sent with regions as new
 * as itself. Does nothing when they are there, or on the server.
 */
export function prepareAnnouncer(document?: Document): void {
  announcerOf(document);
}

/**
 * Removes the messages still in a region, and those waiting to go in, so the
 * next message is the only one read. Clears both regions by default.
 */
export function clearAnnouncer(
  politeness?: Politeness,
  document?: Document,
): void {
  windowOf(document)?.[KEY]?.clear(politeness);
}

/**
 * Removes the container and drops pending messages. The next `announce()`
 * creates it again.
 */
export function destroyAnnouncer(document?: Document): void {
  const view = windowOf(document);
  if (!view) return;
  view[KEY]?.destroy();
  delete view[KEY];
}

/**
 * Moves the container into `element`, a modal dialog the rest of the page is
 * inert under, until the returned function releases it. Hosts stack: the
 * topmost one still in the document has it.
 */
export function hostAnnouncer(element: Element): () => void {
  const view = element.ownerDocument.defaultView as AnnouncerWindow | null;
  if (!view) return () => undefined;
  const hosts = (view[HOSTS] ??= []);
  hosts.push(element);
  view[KEY]?.place();
  let isHosting = true;
  return () => {
    if (!isHosting) return;
    isHosting = false;
    hosts.splice(hosts.indexOf(element), 1);
    view[KEY]?.place();
  };
}

/** Read inside the functions only, so the module imports on the server. */
function windowOf(document: Document | undefined): AnnouncerWindow | null {
  const target = document ?? globalThis.document;
  return target?.defaultView ?? null;
}

/** The document's announcer, made when it has none in the page. */
function announcerOf(document: Document | undefined): Announcer | undefined {
  const view: AnnouncerWindow | null = windowOf(document);
  if (!view?.document.body) return undefined;
  let announcer = view[KEY];
  if (!announcer?.isAttached()) {
    announcer?.destroy();
    announcer = view[KEY] = createAnnouncer(view);
  }
  return announcer;
}

function createAnnouncer(view: Window): Announcer {
  const document = view.document;
  const container = document.createElement('div');
  container.setAttribute('data-uni-live-announcer', '');
  Object.assign(container.style, VISUALLY_HIDDEN);
  const logs: Record<Politeness, HTMLElement> = {
    assertive: createLog(document, 'assertive'),
    polite: createLog(document, 'polite'),
  };
  container.append(logs.assertive, logs.polite);

  // The message nodes in the regions, the oldest first.
  const inserted = new Map<Element, Inserted>();
  let queue: Announcement[] = [];
  let isSettled = false;

  const onInput = () => {
    for (const each of inserted.values()) each.isPassed = true;
  };

  const remove = (node: Element) => {
    view.clearTimeout(inserted.get(node)?.timer);
    inserted.delete(node);
    node.remove();
    if (inserted.size > 0) return;
    for (const type of INPUTS) view.removeEventListener(type, onInput, true);
  };

  const insert = (announcement: Announcement) => {
    const { message, politeness, timeout } = announcement;
    const node = document.createElement('div');
    if (typeof message === 'string') {
      node.textContent = message;
    } else {
      // Only an element with a role that takes a name reads its label.
      node.setAttribute('role', 'img');
      node.setAttribute('aria-labelledby', message['aria-labelledby']);
    }
    logs[politeness].append(node);
    inserted.set(node, {
      announcement,
      time: view.performance.now(),
      timer: view.setTimeout(() => remove(node), timeout),
      isPassed: false,
    });
    for (const type of INPUTS) view.addEventListener(type, onInput, true);
  };

  let settleTimer = 0;
  const settle = () => {
    isSettled = false;
    view.clearTimeout(settleTimer);
    settleTimer = view.setTimeout(() => {
      isSettled = true;
      const settled = queue;
      queue = [];
      settled.forEach(insert);
    }, SETTLE_DELAY);
  };

  const place = () => {
    const hosts = (view as AnnouncerWindow)[HOSTS] ?? [];
    let host: Element | undefined;
    for (let index = hosts.length - 1; index >= 0 && !host; index--) {
      if (hosts[index]!.isConnected) host = hosts[index];
    }
    if (container.parentNode === (host ?? document.body)) return;
    const heardBefore = view.performance.now() - HEARD_DELAY;
    const unheard: Announcement[] = [];
    for (const [node, { announcement, time, isPassed }] of inserted) {
      if (time > heardBefore && !isPassed) unheard.push(announcement);
      remove(node);
    }
    queue.unshift(...unheard);
    if (host) host.append(container);
    else document.body.prepend(container);
    // Inserted again: Safari needs the same wait as for a new one.
    settle();
  };
  place();

  return {
    announce(message, politeness, timeout) {
      const announcement = { message, politeness, timeout };
      if (isSettled) insert(announcement);
      else queue.push(announcement);
    },
    clear(politeness) {
      const cleared: readonly Politeness[] = politeness
        ? [politeness]
        : ['assertive', 'polite'];
      for (const [node, { announcement }] of inserted) {
        if (cleared.includes(announcement.politeness)) remove(node);
      }
      queue = queue.filter((waiting) => !cleared.includes(waiting.politeness));
    },
    destroy() {
      view.clearTimeout(settleTimer);
      [...inserted.keys()].forEach(remove);
      queue = [];
      container.remove();
    },
    isAttached: () => container.isConnected,
    place,
  };
}

function createLog(document: Document, politeness: Politeness): HTMLElement {
  const log = document.createElement('div');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', politeness);
  log.setAttribute('aria-relevant', 'additions');
  return log;
}
