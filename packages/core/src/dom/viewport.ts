/*
 * Portions adapted from UI SDK (packages/core/src/foundation/platform/viewport.ts,
 * keyboard.ts and foundation/popups/presentation.ts):
 * Copyright 2026 Vercel, Inc.
 * Portions adapted from React Spectrum (react-aria/src/utils/useViewportSize.ts):
 * Copyright 2020 Adobe. All rights reserved.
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
 * Mobile viewport helpers (issue #125): what a phone's screen leaves for the
 * page. iOS and Android browsers shrink only the visual viewport when the
 * on-screen keyboard opens, so a bar fixed to the bottom or a centered
 * dialog sits under it. UI SDK's `bindViewport`, `bindAvoidKeyboard` and
 * `matchesSheet`, with two of React Aria's refinements (`useViewportSize`).
 *
 * - **`trackViewport(element)`** writes `--keyboard-inset`,
 *   `--visual-viewport-width`, `--visual-viewport-height` and
 *   `--visual-viewport-top` on the element, and `data-keyboard` while the
 *   keyboard is open, for CSS to place things by.
 * - **`avoidKeyboard(element)`** lifts an element, like a chat composer, by
 *   as much of it as the keyboard covers, through its `translate`.
 * - **Measuring the keyboard.** Its height is how much less of the screen
 *   the page gets while a field has focus than before it, compared on
 *   screen (scaled by the zoom), so pinch-zoom or a layout viewport that
 *   shrinks with it doesn't hide it. Focus moving from one field to the
 *   next keeps it open; turning the phone while typing measures again.
 * - **Only under a coarse pointer** (owner, 2026-12-07, #266). A desktop
 *   window resized, or DevTools docked, while a field has focus shrinks
 *   the page just as a keyboard does, so a keyboard is reported only while
 *   the primary pointer is coarse. Android with
 *   `interactive-widget=resizes-content` shows its keyboard the same way,
 *   by resizing the page, so a device driven by a mouse or a trackpad
 *   reports none there either.
 * - **The inset** is how much of the layout viewport's bottom the keyboard
 *   covers: less while iOS pans the page to keep a field in view, and 0
 *   where the browser resizes the page instead. Unmeasured, a pinch-zoomed
 *   page covers none.
 * - **Closing early** (React Aria). Focus leaving the fields drops the
 *   inset to 0 at once, as the keyboard starts to close, since iOS reports
 *   the visual viewport only once it has closed. The inset stays 0 until
 *   the page shows the keyboard gone, a field takes focus again, or a
 *   second passes.
 * - **Width** leaves out a classic scrollbar, which the visual viewport
 *   counts in some browsers (React Aria; CSS WG issue 8099).
 * - **One set of listeners per window**, kept under a `Symbol.for` key, so
 *   every helper on a page, from any copy of UniAria, measures once per
 *   event.
 * - A browser told to lay the keyboard over the page
 *   (`interactive-widget=overlays-content`) changes no viewport, so the
 *   keyboard can't be measured there.
 */

/** What `trackViewport` reports, in CSS pixels. */
export interface ViewportState {
  /** The on-screen keyboard's height while a field has focus. 0 without one. */
  keyboardHeight: number;
  /** How much of the layout viewport's bottom the keyboard covers. */
  keyboardInset: number;
  /** The visual viewport's width, without a classic scrollbar: what's on screen. */
  width: number;
  /** The visual viewport's height: what's on screen, above the keyboard. */
  height: number;
  /** How far the visual viewport is scrolled down the layout viewport. */
  offsetTop: number;
  /** How far the visual viewport is scrolled across the layout viewport. */
  offsetLeft: number;
  /** The pinch-zoom scale, 1 when not zoomed. */
  scale: number;
  /** The safe-area insets around a notch or a home indicator; 0 without `viewport-fit=cover`. */
  safeArea: { top: number; right: number; bottom: number; left: number };
}

export interface TrackViewportOptions {
  /** Hears every change, and once at the start. */
  onChange?: (viewport: ViewportState) => void;
}

interface ViewportSize {
  width: number;
  layoutHeight: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
  scale: number;
}

type KeyboardFollower = (
  size: ViewportSize,
  keyboardHeight: number,
  event?: Event,
) => void;

interface SharedKeyboard {
  followers: Set<KeyboardFollower>;
  height: number;
  stop: () => void;
}

type ViewportWindow = Window & { [KEY]?: SharedKeyboard };

const KEY = Symbol.for('@uniaria/viewport/v1');

/** How long the inset may stay 0 after focus left the fields. */
const CLOSING_TIMEOUT = 1000;

const VARIABLES = [
  '--keyboard-inset',
  '--visual-viewport-width',
  '--visual-viewport-height',
  '--visual-viewport-top',
] as const;

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/** Input types a tap opens no keyboard for. */
const KEYBOARDLESS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/**
 * A field, the only thing focus opens the keyboard for. A frame's field
 * can't be seen from here, so a focused frame counts.
 */
function isField(target: EventTarget | null): boolean {
  let element = target as HTMLElement | null;
  while (element?.shadowRoot?.activeElement) {
    element = element.shadowRoot.activeElement as HTMLElement;
  }
  if (!element?.localName) return false;
  if (
    element.isContentEditable ||
    element.localName === 'textarea' ||
    element.localName === 'iframe'
  ) {
    return true;
  }
  return (
    element.localName === 'input' &&
    !KEYBOARDLESS.has((element as HTMLInputElement).type)
  );
}

/** The visual viewport, or the window where a browser has none. */
function sizeOf(view: Window): ViewportSize {
  const visual = view.visualViewport;
  const clientWidth = view.document.documentElement.clientWidth;
  if (!visual) {
    return {
      width: clientWidth || view.innerWidth,
      layoutHeight: view.innerHeight,
      height: view.innerHeight,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
    };
  }
  return {
    width: clientWidth ? Math.min(visual.width, clientWidth) : visual.width,
    layoutHeight: view.innerHeight,
    height: visual.height,
    offsetTop: visual.offsetTop,
    offsetLeft: visual.offsetLeft,
    scale: visual.scale,
  };
}

/**
 * The keyboard's height, from how much less of the screen the page gets
 * while a field has focus than before it.
 */
function keyboardMeter(view: Window) {
  let before = { width: 0, height: 0 };
  return (size: ViewportSize, event?: Event): number => {
    const now = {
      width: size.width * size.scale,
      height: size.height * size.scale,
    };
    const isMoving =
      event?.type === 'focusout' &&
      isField((event as FocusEvent).relatedTarget);
    if (!isField(view.document.activeElement) && !isMoving) {
      // Focus leaves before the keyboard closes, so only a resize or a
      // scroll measures the page without it.
      if (!event?.type.startsWith('focus')) before = now;
      return 0;
    }
    // Turned while typing, or tracked with the keyboard up: the layout
    // viewport is the page without it.
    if (Math.abs(now.width - before.width) > 1) {
      before = { width: now.width, height: size.layoutHeight * size.scale };
    }
    return Math.max(0, Math.round((before.height - now.height) / size.scale));
  };
}

const pageZoom = new WeakMap<Window, number>();

/**
 * How much of the layout viewport's bottom the keyboard covers, up to a
 * measured keyboard. Unmeasured, a pinch-zoomed page covers none, while
 * Safari's own page zoom (its scale at full height) does.
 */
function insetOf(view: Window, size: ViewportSize, keyboardHeight: number) {
  const covered = Math.max(0, size.layoutHeight - size.offsetTop - size.height);
  if (Math.abs(size.height - size.layoutHeight) <= 1) {
    pageZoom.set(view, size.scale);
  }
  if (keyboardHeight > 0) return Math.round(Math.min(keyboardHeight, covered));
  return size.scale > (pageZoom.get(view) ?? 1) + 0.01
    ? 0
    : Math.round(covered);
}

/** Made apart from any follower, so its closures never keep one alive. */
function shareKeyboard(view: ViewportWindow): SharedKeyboard {
  const followers = new Set<KeyboardFollower>();
  const meter = keyboardMeter(view);
  // A desktop window resized while a field has focus looks like a keyboard
  // opening; only a touch screen has one. The meter still runs, so it knows
  // the page without a keyboard if the pointer turns coarse.
  const coarse = view.matchMedia?.('(pointer: coarse)');
  const keyboardOf = (size: ViewportSize, event?: Event) => {
    const height = meter(size, event);
    return coarse?.matches ? height : 0;
  };
  const shared: SharedKeyboard = {
    followers,
    height: 0,
    stop: () => undefined,
  };
  const measure = (event: Event) => {
    const size = sizeOf(view);
    const height = keyboardOf(size, event);
    shared.height = height;
    for (const follow of followers) follow(size, height, event);
  };
  const visual = view.visualViewport;
  const doc = view.document;
  visual?.addEventListener('resize', measure);
  visual?.addEventListener('scroll', measure);
  view.addEventListener('resize', measure);
  doc.addEventListener('focusin', measure);
  doc.addEventListener('focusout', measure);
  shared.stop = () => {
    visual?.removeEventListener('resize', measure);
    visual?.removeEventListener('scroll', measure);
    view.removeEventListener('resize', measure);
    doc.removeEventListener('focusin', measure);
    doc.removeEventListener('focusout', measure);
    delete view[KEY];
  };
  shared.height = keyboardOf(sizeOf(view));
  view[KEY] = shared;
  return shared;
}

/**
 * Adds a follower to the window's keyboard. One joining later hears the
 * keyboard as it stands without measuring anew: between one field's blur
 * and the next one's focus, that would read the page under an open
 * keyboard as the page without one.
 */
function followKeyboard(
  view: ViewportWindow,
  follower: KeyboardFollower,
): () => void {
  const shared = view[KEY] ?? shareKeyboard(view);
  shared.followers.add(follower);
  follower(sizeOf(view), shared.height);
  return () => {
    if (shared.followers.delete(follower) && !shared.followers.size) {
      shared.stop();
    }
  };
}

/** `env()` can't be read from script, so a hidden element pads itself with it. */
function safeAreaProbe(doc: Document): HTMLElement {
  const probe = doc.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = `position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;${SIDES.map(
    (side) => `padding-${side}:env(safe-area-inset-${side},0px)`,
  ).join(';')}`;
  doc.body.append(probe);
  return probe;
}

function safeAreaOf(view: Window, probe: HTMLElement) {
  const style = view.getComputedStyle(probe);
  const inset = (side: (typeof SIDES)[number]) =>
    Math.round(
      Number.parseFloat(style.getPropertyValue(`padding-${side}`)) || 0,
    );
  return {
    top: inset('top'),
    right: inset('right'),
    bottom: inset('bottom'),
    left: inset('left'),
  };
}

/**
 * Follows the viewport on `element`: `--keyboard-inset`,
 * `--visual-viewport-width`, `--visual-viewport-height` and
 * `--visual-viewport-top`, in pixels, plus `data-keyboard` while the
 * keyboard is open. A keyboard is reported only while the primary pointer
 * is coarse. `onChange` hears every change, and once at the start.
 * Returns a cleanup that removes what it wrote.
 */
export function trackViewport(
  element: HTMLElement,
  options: TrackViewportOptions = {},
): () => void {
  const doc = element.ownerDocument;
  const view = doc.defaultView as ViewportWindow | null;
  if (!view) return () => undefined;
  const probe = safeAreaProbe(doc);
  let safeArea = safeAreaOf(view, probe);
  let last = '';
  let lastKeyboard = 0;
  let isClosing = false;
  let closing = 0;
  const write = (name: string, px: number) => {
    const value = `${px}px`;
    if (element.style.getPropertyValue(name) !== value) {
      element.style.setProperty(name, value);
    }
  };
  const update: KeyboardFollower = (size, keyboardHeight, event) => {
    // Safe areas change only with the window's size, and reading them
    // costs a style recalculation.
    if (event?.type === 'resize') safeArea = safeAreaOf(view, probe);
    if (keyboardHeight > 0) {
      isClosing = false;
    } else if (lastKeyboard > 0 && event?.type === 'focusout') {
      isClosing = true;
      view.clearTimeout(closing);
      closing = view.setTimeout(() => {
        isClosing = false;
        update(sizeOf(view), view[KEY]?.height ?? 0);
      }, CLOSING_TIMEOUT);
    }
    lastKeyboard = keyboardHeight;
    let keyboardInset = insetOf(view, size, keyboardHeight);
    if (isClosing) {
      if (keyboardInset <= 1) isClosing = false;
      keyboardInset = 0;
    }
    if (!isClosing) view.clearTimeout(closing);
    const viewport: ViewportState = {
      keyboardHeight,
      keyboardInset,
      width: Math.round(size.width),
      height: Math.round(size.height),
      offsetTop: Math.round(size.offsetTop),
      offsetLeft: Math.round(size.offsetLeft),
      scale: size.scale,
      safeArea,
    };
    write('--keyboard-inset', viewport.keyboardInset);
    write('--visual-viewport-width', viewport.width);
    write('--visual-viewport-height', viewport.height);
    write('--visual-viewport-top', viewport.offsetTop);
    element.toggleAttribute('data-keyboard', keyboardHeight > 0);
    const key = JSON.stringify(viewport);
    if (key === last) return;
    last = key;
    options.onChange?.(viewport);
  };
  const stop = followKeyboard(view, update);
  return () => {
    stop();
    view.clearTimeout(closing);
    probe.remove();
    for (const name of VARIABLES) element.style.removeProperty(name);
    element.removeAttribute('data-keyboard');
  };
}

/**
 * A translate's y as computed style keeps it, percentage and pixels apart,
 * like `-50%`, `12px` or `calc(-50% - 120px)`.
 */
function lengthOf(value: string): { percent: number; px: number } {
  const length = { percent: 0, px: 0 };
  for (const [, number = '0', unit] of value
    .replaceAll(' ', '')
    .matchAll(/([+-]?[\d.]+(?:e[+-]?\d+)?)(%|px)?/gi)) {
    length[unit === '%' ? 'percent' : 'px'] += Number.parseFloat(number);
  }
  return length;
}

const cssLength = ({ percent, px }: { percent: number; px: number }) =>
  !percent
    ? `${px}px`
    : `calc(${percent}% ${px < 0 ? '-' : '+'} ${Math.abs(px)}px)`;

/**
 * Keeps `element` above the on-screen keyboard, like a chat composer or a
 * toolbar at the bottom of the screen: while the keyboard is open, lifts it
 * by as much of it as lies below what's on screen, through its `translate`,
 * and sets `data-keyboard`. Its own translate stays, percentages too, read
 * where a transition running on it ends (bound again with the keyboard
 * open, the cleanup's transition back down isn't its own). An
 * element below the layout viewport stays put, and scrolling the page or a
 * container around it measures again. Returns a cleanup that puts its own
 * `translate` back.
 */
export function avoidKeyboard(element: HTMLElement): () => void {
  const doc = element.ownerDocument;
  const view = doc.defaultView as ViewportWindow | null;
  const visual = view?.visualViewport;
  if (!view || !visual) return () => undefined;
  const own = element.style.translate;
  // A computed translate's parts. Its x and z stay as written; its y takes
  // the lift.
  const parse = (value: string) => {
    // Spaces inside calc() aren't between parts.
    const [x = '0px', y = '0px', z] =
      value === 'none' ? [] : value.split(/ (?![^(]*\))/);
    return { x, y: lengthOf(y), z };
  };
  // The translate the element has now, as shown, mid-transition too.
  const shown = () => parse(view.getComputedStyle(element).translate);
  // Its own translate is where a transition running on it ends, such as the
  // one taking it back down from an earlier lift: what it shows now would
  // count that lift as its own.
  const transition = element
    .getAnimations?.()
    .find(
      (animation) =>
        (animation as Partial<CSSTransition>).transitionProperty ===
        'translate',
    );
  const to = (transition?.effect as KeyframeEffect | null | undefined)
    ?.getKeyframes()
    .at(-1)?.translate;
  const rest = typeof to === 'string' ? parse(to) : shown();
  // iOS measures boxes from the visual viewport while it's panned, others
  // from the layout viewport; a fixed element at the top is where the
  // layout starts.
  const origin = doc.createElement('div');
  origin.setAttribute('aria-hidden', 'true');
  origin.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none';
  doc.body.append(origin);
  // Where the element would be without the lift, in the layout viewport,
  // against where the visible part of the page ends.
  const covered = () => {
    const box = element.getBoundingClientRect();
    const now = shown().y;
    const shift =
      now.px -
      rest.y.px +
      ((now.percent - rest.y.percent) * box.height) / 100 +
      origin.getBoundingClientRect().top;
    const bottom = Math.min(box.bottom - shift, view.innerHeight);
    const below =
      box.top - shift < view.innerHeight
        ? bottom - visual.offsetTop - visual.height
        : 0;
    return Math.round(Math.max(0, below));
  };
  let keyboardHeight = 0;
  let lifted = 0;
  const update = () => {
    element.toggleAttribute('data-keyboard', keyboardHeight > 0);
    const next = keyboardHeight ? covered() : 0;
    if (next === lifted) return;
    lifted = next;
    const y = cssLength({ percent: rest.y.percent, px: rest.y.px - lifted });
    element.style.translate = lifted
      ? [rest.x, y, rest.z].filter(Boolean).join(' ')
      : own;
  };
  // Scrolling reports late and often, so it measures once a frame, and
  // only while the keyboard is open or the element is lifted.
  let frame = 0;
  const scrolled = () => {
    if (!keyboardHeight && !lifted) return;
    view.cancelAnimationFrame(frame);
    frame = view.requestAnimationFrame(update);
  };
  const stop = followKeyboard(view, (_size, height, event) => {
    keyboardHeight = height;
    if (event?.type === 'scroll') scrolled();
    else update();
  });
  // A container's scroll doesn't bubble, so the window hears each one as it
  // passes down.
  view.addEventListener('scroll', scrolled, { capture: true, passive: true });
  return () => {
    view.cancelAnimationFrame(frame);
    stop();
    view.removeEventListener('scroll', scrolled, { capture: true });
    origin.remove();
    element.style.translate = own;
    element.removeAttribute('data-keyboard');
  };
}

/**
 * Whether the screen is a phone's: at most 640px wide, with a coarse
 * pointer. Where a popup could show as a bottom sheet instead, this is
 * when it should. `false` without a window, as on the server.
 */
export function isSmallTouchScreen(
  view: Pick<Window, 'matchMedia'> | null | undefined = globalThis.window,
): boolean {
  return (
    view?.matchMedia?.('(max-width: 640px) and (pointer: coarse)').matches ??
    false
  );
}
