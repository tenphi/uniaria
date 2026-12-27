/**
 * Browser side of the conformance input helpers: real mouse, keyboard and
 * touch input through the Playwright commands in `../commands.ts`. Held
 * buttons, keys and fingers are tracked so the runner can release them after
 * each scenario, even one that failed mid-press, a native drag WebKit left
 * open so the next scenario's press starts with a `pointerdown`, a lifted
 * finger so the next scenario's mouse isn't taken for the one iOS emulates
 * after a touch, and a mouse that would hover what the next one renders.
 * The first key after focus moves to another frame, or back to this one, waits
 * until the browser sends keys there, and is sent again when it still reached the
 * page around.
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
    uniKeyPress(keys: readonly string[]): Promise<void>;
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
/** The page a button was last pressed in, which hears its release. */
let buttonView: Window = window;
const heldKeys = new Set<string>();
let isFingerDown = false;
let hasLiftedFinger = false;
/** Whether the mouse was moved since it was last taken to the corner. */
let hasMovedMouse = false;
/**
 * Where the mouse is, as far as the page heard. A test file starts with it in
 * the corner, where the one before left it.
 */
let mouse: { view: Window; x: number; y: number } | null = {
  view: window,
  x: 0,
  y: 0,
};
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
 * Sends input, and resolves as soon as the page has its last event, without
 * waiting for the command to return: a scenario looks at what lasts a moment,
 * or times a hold, and Node, which serves every page of the run, can take
 * most of a second to answer. It resolves in a task after the event, once
 * every listener has it and those that follow it, as a `click` does. The
 * command's answer still counts where the page hears nothing: a layer stops
 * the event at the window, or the mouse is there already.
 */
async function send(
  view: Window,
  type: string,
  command: () => Promise<void>,
  isLast: (event: Event) => boolean = () => true,
): Promise<void> {
  let stop = () => undefined as void;
  const arrival = new Promise<void>((resolve) => {
    const arrive = (event: Event) => {
      if (!event.isTrusted) return;
      if ('clientX' in event) {
        const { clientX, clientY } = event as MouseEvent;
        mouse = { view, x: clientX, y: clientY };
      }
      if (!isLast(event)) return;
      stop();
      setTimeout(resolve);
    };
    stop = () => view.removeEventListener(type, arrive, true);
    view.addEventListener(type, arrive, true);
  });
  try {
    await Promise.race([command(), arrival]);
  } finally {
    stop();
  }
}

const viewOf = (target: Element) => target.ownerDocument.defaultView ?? window;

const down: PointerInput['down'] = async (target, options) => {
  const button = options?.button ?? 'left';
  const view = viewOf(target);
  watchNativeDrags(view);
  hasMovedMouse = true;
  mouse = null;
  const command = () => commands.uniPointerDown(selectorFor(target), button);
  // The right button's menu may come after its press.
  await (button === 'left' ? send(view, 'pointerdown', command) : command());
  heldButtons.add(button);
  buttonView = view;
};

const up: PointerInput['up'] = async (options) => {
  const button = options?.button ?? 'left';
  const command = () => commands.uniPointerUp(button);
  await (button === 'left'
    ? send(buttonView, 'pointerup', command)
    : command());
  heldButtons.delete(button);
};

/**
 * Moves the mouse to a place on the target, or below it. It gets there in two
 * steps, and the page knows the second one by its place. Where that is too
 * near to tell the two apart, only the command's answer says that both are
 * made. Resolved after the first, the second one came after the next input.
 */
async function moveTo(
  target: Element,
  where: 'center' | 'outside',
): Promise<void> {
  const view = viewOf(target);
  const { left, top, width, height } = target.getBoundingClientRect();
  const x = left + width / 2;
  const y = where === 'center' ? top + height / 2 : top + height + 24;
  const command = () => commands.uniPointerMove(selectorFor(target), where);
  const from = mouse?.view === view ? mouse : null;
  const isFar = from !== null && Math.hypot(from.x - x, from.y - y) > 8;
  hasMovedMouse = true;
  mouse = null;
  await (isFar
    ? send(view, 'pointermove', command, (event) => {
        const { clientX, clientY } = event as PointerEvent;
        return Math.abs(clientX - x) <= 1 && Math.abs(clientY - y) <= 1;
      })
    : command());
  mouse = { view, x, y };
}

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
  move: (target) => moveTo(target, 'center'),
  moveOutside: (target) => moveTo(target, 'outside'),
  async wheel({ deltaX = 0, deltaY = 0 }) {
    const arrival = wheelArrival();
    await commands.uniWheel(deltaX, deltaY);
    await arrival;
  },
  // One command, so no round trip through this page sits between the press
  // and the release: on a loaded runner one can last long enough to count as
  // a hold (#443). A scenario that means to hold uses `down` and `up`.
  async click(target, options) {
    const button = options?.button ?? 'left';
    const view = viewOf(target);
    watchNativeDrags(view);
    hasMovedMouse = true;
    mouse = null;
    const command = () => commands.uniPointerClick(selectorFor(target), button);
    await (button === 'left' ? send(view, 'click', command) : command());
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

/** The document that the browser is known to send keys to. */
let routedDocument: Document | null = null;

/**
 * Keys go to this document until focus leaves its window. Focus may be back
 * before the next key, which `hasFocus()` can't tell: that key goes astray as
 * the first one does, in WebKit and Firefox, when the page is busy.
 */
function routeTo(target: Document): void {
  routedDocument = target;
  target.defaultView?.addEventListener(
    'blur',
    () => {
      if (routedDocument === target) routedDocument = null;
    },
    { once: true },
  );
}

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
  const press = () => commands.uniKeyDown(key);
  const target = await newlyFocused();
  if (target) {
    // On a loaded machine the wait isn't always enough (#538).
    await deliverKeyDown(target, press, () => commands.uniKeyUp(key));
    routeTo(target);
  } else {
    // Chromium inserts a key's text in a task after its `keydown`, so only
    // the answer tells that it is there.
    await press();
  }
  heldKeys.add(key);
};

const keyUp: KeyboardInput['up'] = async (key) => {
  await newlyFocused();
  await send(viewOfFocus(), 'keyup', () => commands.uniKeyUp(key));
  heldKeys.delete(key);
};

const viewOfFocus = () => focusedDocument().defaultView ?? window;

/** Presses keys one after another, in one command. */
async function pressKeys(keys: readonly string[]): Promise<void> {
  const [first, ...others] = keys;
  if (first === undefined) return;
  // The first key into a frame can go astray: `keyDown` sends it again.
  if (focusedDocument() !== routedDocument || !routedDocument.hasFocus()) {
    await keyDown(first);
    await keyUp(first);
    return pressKeys(others);
  }
  let left = keys.length;
  await send(
    viewOfFocus(),
    'keyup',
    () => commands.uniKeyPress(keys),
    () => --left === 0,
  );
}

export const keyboard: KeyboardInput = {
  down: keyDown,
  up: keyUp,
  press: (key) => pressKeys([key]),
  type: (text) =>
    pressKeys([...text].map((each) => (each === ' ' ? 'Space' : each))),
  tab(options) {
    const isBackward = options?.isBackward ?? false;
    return send(
      viewOfFocus(),
      'keyup',
      () => userEvent.tab({ shift: isBackward }),
      (event) =>
        (event as KeyboardEvent).key === (isBackward ? 'Shift' : 'Tab'),
    );
  },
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
    mouse = { view: window, x: 0, y: 0 };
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
