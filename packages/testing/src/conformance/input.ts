/**
 * Browser side of the conformance input helpers: real mouse, keyboard and
 * touch input through the Playwright commands in `../commands.ts`. Held
 * buttons, keys and fingers are tracked so the runner can release them after
 * each scenario, even one that failed mid-press, a native drag WebKit left
 * open so the next scenario's press starts with a `pointerdown`, a lifted
 * finger so the next scenario's mouse isn't taken for the one iOS emulates
 * after a touch, and a mouse that would hover what the next one renders.
 * The first key after focus moves to another frame waits until WebKit sends
 * keys there, and is sent again when it still reached the page around.
 */

import { modalityTracker } from '@uniaria/core/dom';
import { commands, userEvent } from 'vitest/browser';

import type {
  KeyboardInput,
  MouseButton,
  PointerInput,
  TouchInput,
} from './scenario';

declare module 'vitest/browser' {
  interface BrowserCommands {
    uniPointerDown(selector: string, button: MouseButton): Promise<void>;
    uniPointerClick(selector: string, button: MouseButton): Promise<void>;
    uniPointerMove(
      selector: string,
      where: 'center' | 'outside',
    ): Promise<void>;
    uniPointerUp(button: MouseButton): Promise<void>;
    uniPointerReset(): Promise<void>;
    uniWheel(deltaX: number, deltaY: number): Promise<void>;
    uniKeyDown(key: string): Promise<void>;
    uniKeyUp(key: string): Promise<void>;
    uniTouchSupported(): Promise<boolean>;
    uniTouch(
      phase: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      selector?: string,
      where?: 'center' | 'outside',
    ): Promise<void>;
    uniTouchTap(selector: string): Promise<void>;
  }
}

const heldButtons = new Set<MouseButton>();
const heldKeys = new Set<string>();
let isFingerDown = false;
let hasLiftedFinger = false;
/** Whether the mouse was moved since it was last taken to the corner. */
let hasMovedMouse = false;
let touchSupport: Promise<boolean> | undefined;

/**
 * Whether a native drag started that the page has had no `pointerup` or
 * `pointercancel` after. A press that drags selected text drags it, and
 * WebKit ends that drag with `dragend` alone: it still takes the button for
 * held, so its next press comes as a `pointermove` with no `pointerdown`.
 * Chromium cancels the pointer as the drag starts, and Firefox's automation
 * starts no native drag.
 */
let isDragLeftOpen = false;
const watchedViews = new WeakSet<Window>();

function watchNativeDrags(view: Window): void {
  if (watchedViews.has(view)) return;
  watchedViews.add(view);
  const close = () => {
    isDragLeftOpen = false;
  };
  view.addEventListener(
    'dragstart',
    () => {
      isDragLeftOpen = true;
    },
    true,
  );
  view.addEventListener('pointerup', close, true);
  view.addEventListener('pointercancel', close, true);
}

/** Whether this browser takes `touch` input (Chromium only). */
export function isTouchSupported(): Promise<boolean> {
  return (touchSupport ??= commands.uniTouchSupported());
}

/**
 * A selector that finds exactly this element, without touching the DOM.
 * Playwright's CSS goes into open shadow roots, where a child of the root
 * follows its host, so an element in one is found from the document too.
 *
 * Among `<body>`'s children it counts from the last: a page's first
 * announcement puts the announcer's live region before them, which may
 * happen between this and the command that looks for the element.
 */
export function selectorFor(element: Element): string {
  const steps: string[] = [];
  let node: Element = element;
  for (;;) {
    const parent: Element | ShadowRoot | null =
      node.parentElement ??
      (node.parentNode instanceof ShadowRoot ? node.parentNode : null);
    if (!parent) break;
    const index = Array.prototype.indexOf.call(parent.children, node);
    steps.unshift(
      parent === node.ownerDocument.body
        ? `${node.localName}:nth-last-child(${parent.children.length - index})`
        : `${node.localName}:nth-child(${index + 1})`,
    );
    node = parent instanceof ShadowRoot ? parent.host : parent;
  }
  return [node.localName, ...steps].join(' > ');
}

/**
 * Resolves in a task after the page's next `pointerdown`, once every
 * listener has it, and `stop` ends the wait.
 */
function pressArrival(view: Window) {
  let stop = () => undefined as void;
  const arrival = new Promise<void>((resolve) => {
    const arrive = () => {
      stop();
      setTimeout(resolve);
    };
    stop = () => view.removeEventListener('pointerdown', arrive, true);
    view.addEventListener('pointerdown', arrive, true);
  });
  return { arrival, stop };
}

/**
 * Resolves as soon as the page has the press, without waiting for the
 * command to return: a scenario that times a hold counts from here, and Node,
 * which serves every page of the run, can take over 150 ms to answer. The
 * command's answer still counts where the page hears no press: another
 * button is held already, or a layer stops the event at the window. Only the
 * left button is held on purpose, and the right one's menu may come after
 * its press.
 */
const down: PointerInput['down'] = async (target, options) => {
  const button = options?.button ?? 'left';
  const view = target.ownerDocument.defaultView ?? window;
  watchNativeDrags(view);
  const { arrival, stop } = pressArrival(view);
  hasMovedMouse = true;
  const command = commands.uniPointerDown(selectorFor(target), button);
  try {
    await (button === 'left' ? Promise.race([command, arrival]) : command);
  } finally {
    stop();
  }
  heldButtons.add(button);
};

const up: PointerInput['up'] = async (options) => {
  const button = options?.button ?? 'left';
  await commands.uniPointerUp(button);
  heldButtons.delete(button);
};

/** How long `pointer.wheel` waits for its event to reach the page. */
const WHEEL_TIMEOUT = 1000;

/** How long `pointer.wheel` waits for its event after a scroll. */
const SCROLL_GRACE = 250;

/**
 * Resolves once the page gets a `wheel` event: Firefox's wheel command can
 * resolve before it. A scroll gives the event `SCROLL_GRACE` more, then
 * resolves: WebKit sends no `wheel` event while a button is held, only the
 * scroll, and a scroll can come first that isn't this wheel's (Firefox
 * scrolling one ahead of its event, or one left from an earlier step). A
 * wheel that neither reaches the page nor scrolls gives up after
 * `WHEEL_TIMEOUT`.
 *
 * It resolves in a task after the event, not in the capture listener:
 * there, the caller would go on in the microtasks after that listener,
 * before the event reached the page's own listeners.
 */
export function wheelArrival(): Promise<void> {
  return new Promise((resolve) => {
    let timer = setTimeout(done, WHEEL_TIMEOUT);
    function done() {
      clearTimeout(timer);
      window.removeEventListener('wheel', done, true);
      window.removeEventListener('scroll', scrolled, true);
      setTimeout(resolve);
    }
    function scrolled() {
      window.removeEventListener('scroll', scrolled, true);
      clearTimeout(timer);
      timer = setTimeout(done, SCROLL_GRACE);
    }
    window.addEventListener('wheel', done, true);
    window.addEventListener('scroll', scrolled, true);
  });
}

export const pointer: PointerInput = {
  down,
  up,
  move(target) {
    hasMovedMouse = true;
    return commands.uniPointerMove(selectorFor(target), 'center');
  },
  moveOutside(target) {
    hasMovedMouse = true;
    return commands.uniPointerMove(selectorFor(target), 'outside');
  },
  async wheel({ deltaX = 0, deltaY = 0 }) {
    const arrival = wheelArrival();
    await commands.uniWheel(deltaX, deltaY);
    await arrival;
  },
  // One command, so no round trip through this page sits between the press
  // and the release: on a loaded runner one can last long enough to count as
  // a hold (#443). A scenario that means to hold uses `down` and `up`.
  async click(target, options) {
    watchNativeDrags(target.ownerDocument.defaultView ?? window);
    hasMovedMouse = true;
    await commands.uniPointerClick(
      selectorFor(target),
      options?.button ?? 'left',
    );
  },
};

/**
 * The document focus is in, looking into same-origin frames: a key goes to
 * the frame that holds focus.
 */
function focusedDocument(): Document {
  let current = document;
  for (;;) {
    const active = current.activeElement;
    const inner =
      active?.tagName === 'IFRAME'
        ? (active as HTMLIFrameElement).contentDocument
        : null;
    if (!inner) return current;
    current = inner;
  }
}

/** Resolves after the page's next rendering update. */
function renderingUpdate(): Promise<void> {
  return new Promise((resolve) => {
    // A hidden page renders nothing: don't wait for it forever.
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }),
    );
  });
}

let routedDocument: Document | null = null;

/** How often a key that went astray is sent before giving up. */
const MAX_SENDS = 20;

/**
 * Sends a key's press for a document that has focus, and sends it again when
 * a page around that document got it instead. `send` and `release` press and
 * release the key.
 */
export async function deliverKeyDown(
  target: Document,
  send: () => Promise<void>,
  release: () => Promise<void>,
): Promise<void> {
  const outer: Window[] = [];
  let page: Window | null = target.defaultView;
  while (page && page !== page.parent) {
    page = page.parent;
    outer.push(page);
  }
  let isAstray = false;
  const stray = (event: Event) => {
    if (event.type === 'keydown') isAstray = true;
    // It was never meant for that page.
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const page of outer) {
    page.addEventListener('keydown', stray, true);
    page.addEventListener('keyup', stray, true);
  }
  try {
    for (let sends = 1; ; sends++) {
      isAstray = false;
      await send();
      if (!isAstray || sends === MAX_SENDS) return;
      await release();
      await renderingUpdate();
    }
  } finally {
    for (const page of outer) {
      page.removeEventListener('keydown', stray, true);
      page.removeEventListener('keyup', stray, true);
    }
  }
}

/**
 * WebKit's UI process sends a key to the frame it last knew had focus, and
 * learns of a new one only from the page's next rendering update. A key sent
 * right after focus first moves into a frame, as in the first test of a file,
 * reaches the page's top document instead (#105). So the first key after
 * focus moves to another document waits for a rendering update; the keys
 * after it don't. Resolves with that document, or `null` when the last key
 * went there too, or it has no focus.
 */
async function newlyFocused(): Promise<Document | null> {
  const target = focusedDocument();
  if (target === routedDocument && target.hasFocus()) return null;
  await renderingUpdate();
  if (target.hasFocus()) return target;
  routedDocument = null;
  return null;
}

const keyDown: KeyboardInput['down'] = async (key) => {
  const send = () => commands.uniKeyDown(key);
  const target = await newlyFocused();
  if (target) {
    // On a loaded machine the wait isn't always enough (#538).
    await deliverKeyDown(target, send, () => commands.uniKeyUp(key));
    routedDocument = target;
  } else {
    await send();
  }
  heldKeys.add(key);
};

const keyUp: KeyboardInput['up'] = async (key) => {
  await newlyFocused();
  await commands.uniKeyUp(key);
  heldKeys.delete(key);
};

export const keyboard: KeyboardInput = {
  down: keyDown,
  up: keyUp,
  async press(key) {
    await keyDown(key);
    await keyUp(key);
  },
  tab: (options) => userEvent.tab({ shift: options?.isBackward ?? false }),
};

const touchDown: TouchInput['down'] = async (target) => {
  await commands.uniTouch('touchStart', selectorFor(target));
  isFingerDown = true;
};

const touchUp: TouchInput['up'] = async () => {
  await commands.uniTouch('touchEnd');
  isFingerDown = false;
  hasLiftedFinger = true;
};

export const touch: TouchInput = {
  down: touchDown,
  up: touchUp,
  move: (target) => commands.uniTouch('touchMove', selectorFor(target)),
  moveOutside: (target) =>
    commands.uniTouch('touchMove', selectorFor(target), 'outside'),
  // One command, as `pointer.click`.
  async tap(target) {
    isFingerDown = true;
    await commands.uniTouchTap(selectorFor(target));
    isFingerDown = false;
    hasLiftedFinger = true;
  },
};

/**
 * Releases every button and key a scenario left held, and cancels a touch
 * left down, so it presses nothing in the next scenario. After a native drag
 * WebKit left open, it releases the button once more, which gives the page
 * the `pointerup` it missed. After a finger lifted, it also waits until the
 * page takes the mouse for a mouse again. Last, it takes the mouse to the
 * page's corner: the next scenario often renders its own element in the same
 * place, and a browser may report a hover there that nobody made (#505).
 */
export async function releaseInput(): Promise<void> {
  for (const button of [...heldButtons]) await up({ button });
  if (isDragLeftOpen) {
    isDragLeftOpen = false;
    await commands.uniPointerUp('left');
  }
  for (const key of [...heldKeys]) await keyUp(key);
  if (isFingerDown) {
    await commands.uniTouch('touchCancel');
    isFingerDown = false;
  }
  if (hasLiftedFinger) {
    hasLiftedFinger = false;
    await waitOutEmulatedMouse();
  }
  if (hasMovedMouse) {
    hasMovedMouse = false;
    await commands.uniPointerReset();
  }
}

/**
 * For a moment after a touch ends, UniAria takes mouse events for the ones
 * iOS emulates after a touch and ignores their hover (`isEmulatingMouse()`
 * of the modality tracker). A person takes longer than that to reach for a
 * mouse, but the next scenario doesn't: in a fast run its mouse came within
 * the moment, after a touch at the end of the scenario before, and hovered
 * nothing. The tracker is the page's own, shared by every copy of UniAria.
 */
async function waitOutEmulatedMouse(): Promise<void> {
  const tracker = modalityTracker(window);
  while (tracker.isEmulatingMouse()) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
