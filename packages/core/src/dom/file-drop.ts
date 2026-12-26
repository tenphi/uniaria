/*
 * Portions adapted from UI SDK
 * (packages/core/src/components/file-input/file-drop.ts):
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
 * Files from outside the page, dropped on a part or pasted (FileField spec,
 * Dropping, Pasting, Dropping files on anything).
 *
 * - **Who gets them** is the same for all copies of UniAria and in every
 *   adapter: the innermost area around the event that can take files, else
 *   the last one mounted with the scope `page` that is rendered and inside
 *   the top modal dialog. It is worked out in the capture phase, before any
 *   area's own handler runs, whichever framework's comes first.
 * - **An area takes them in its part's own handler,** so the page's listeners
 *   on the path run first, and an event that one of them prevented stays with
 *   it. A page-wide area listens on the document, and what nobody takes is
 *   guarded on the window: a file dropped beside an area does nothing, where
 *   the browser would open it and leave the page.
 * - **While nothing is dragged** a window has two listeners, for the start of
 *   a drag in the page (never an upload, though an image's carries a file)
 *   and for one that enters. The others are added as files enter, so they run
 *   after what the page registered before.
 * - **What ends a drag:** a `dragleave` of the last entered element, a drop,
 *   or, when that element has left the page, which sends none (measured), a
 *   second without any event.
 * - **What a drag tells** is the number of files and their types, at most. So
 *   an area says that it won't take one only where it is sure, and takes the
 *   drop all the same: with a `dropEffect` of `none` the browser sends no
 *   `drop` (measured), and nobody would learn why.
 */

import { acceptTokens, isRuledOut } from './accept';
import { topModalDialog } from './modal-dialogs';
import { deepActiveElement, parentAcross } from './shadow';
import { isTextEntry } from './shortcuts';
import type { DomHandlers, InteractionContext } from './types';
import { elementEffect, partElement } from './types';

/** Where files can be dropped: on the part, or anywhere on the page. */
export type FileDropScope = 'field' | 'page';

export interface FileDropDetails {
  readonly files: readonly File[];
  /** Folders, which can't be read as files. */
  readonly folders: readonly File[];
  /** What `getTarget()` gave. */
  readonly target: string | null;
  readonly event: DragEvent;
}

export interface FileDropOptions {
  /** The part files are dropped on, or its element. */
  readonly part: string | (() => HTMLElement | null);
  /**
   * The native file input that the drop is for: the browser gives it no files
   * of its own, also while disabled. Any other input keeps its drop.
   */
  input?(): HTMLElement | null;
  /** As an `<input>`'s; only for `isRejecting()`. */
  accept?(): string | undefined;
  /** How many it has room for; only for `isRejecting()`. */
  maxFiles?(): number;
  /** `'field'`, the part, by default. */
  scope?(): FileDropScope;
  isDisabled?(): boolean;
  /**
   * The place inside the part an event is over, such as a row's key; `null`
   * for one that takes nothing. Not asked for a drop elsewhere on the page.
   */
  getTarget?(event: DragEvent): string | null;
  onDrop(details: FileDropDetails): void;
}

export interface FileDrop {
  /** For the part. */
  readonly handlers: DomHandlers;
  /** Whether files are where they would be taken. */
  isDropTarget(): boolean;
  /** Whether some of them won't be, as far as a drag tells. */
  isRejecting(): boolean;
  /** Whether files are over the page, wherever. */
  isFileDragActive(): boolean;
  /** The place they are over (`getTarget()`). */
  target(): string | null;
}

/** An area, as every copy of UniAria on the page sees it. */
interface Area {
  element(): HTMLElement | null;
  isPageWide(): boolean;
  isDisabled(): boolean;
  /** Whether a native file input is its own. */
  ownsInput(target: EventTarget | undefined): boolean;
  /** The place an event is over: `null` takes nothing, `''` is no place. */
  place(event: DragEvent): string | null;
  /** Files are over it at `target`; `null`, they aren't. */
  over(event: DragEvent | null, target: string | null): void;
  /** Files are over the page. */
  active(isActive: boolean): void;
  drop(event: DragEvent, target: string | null): void;
}

/** A field that files are pasted into. */
export interface PasteArea {
  element(): HTMLElement | null;
  isPageWide(): boolean;
  isDisabled(): boolean;
  paste(files: readonly File[], event: ClipboardEvent): void;
}

interface Winner {
  readonly area: Area;
  readonly target: string | null;
}

/** A window's drop areas, and the drag over it. */
interface Tracker {
  /** The area each event goes to, worked out before any handler runs. */
  winner: Winner | null;
  /** The event no area and no guard has settled yet. */
  open: DragEvent | null;
  add(area: Area): void;
  /** Takes the event for `area`, if it is its. */
  take(area: Area, event: DragEvent): void;
  remove(area: Area): void;
}

const KEY = Symbol.for('@uniaria/file-drop/v1');
/** The areas of each document that take pastes, and how to stop listening. */
type Pastes = Map<Document, { readonly areas: Set<PasteArea>; stop(): void }>;
type Holder = Window & {
  [KEY]?: { tracker?: Tracker; pastes?: Pastes };
};

const sharedOf = (view: Window) => ((view as Holder)[KEY] ??= {});

/** How long nothing may follow a last element that has left the page, in ms. */
const LOST = 1000;

const typesOf = (event: DragEvent): readonly string[] =>
  Array.from(event.dataTransfer?.types ?? []);

const carriesFiles = (event: DragEvent) => {
  const types = typesOf(event);
  // Firefox names them twice.
  return types.includes('Files') || types.includes('application/x-moz-file');
};

const isFileInput = (target: EventTarget | undefined) =>
  (target as Element | undefined)?.localName === 'input' &&
  (target as HTMLInputElement).type === 'file';

/** A custom element, which may have a shadow root that nobody can look into. */
const isClosed = (target: EventTarget | undefined) => {
  const element = target as Partial<Element> | undefined;
  return element?.localName?.includes('-') && !element.shadowRoot;
};

/** Whether the element, or its content where it has no box, is on the page. */
function isRendered(element: Element | null): boolean {
  let current = element;
  while (current) {
    if (current.checkVisibility()) return true;
    const view = current.ownerDocument.defaultView;
    if (view?.getComputedStyle(current).display !== 'contents') return false;
    let parent = parentAcross(current);
    if (parent?.nodeType === 11) parent = parentAcross(parent);
    current = parent?.nodeType === 1 ? (parent as Element) : null;
  }
  return false;
}

interface Candidate {
  element(): HTMLElement | null;
  isPageWide(): boolean;
  isDisabled(): boolean;
}

/**
 * The innermost of `areas` on one of the `paths`, else the last page-wide one
 * that is there for the person.
 */
function choose<T extends Candidate>(
  areas: ReadonlySet<T>,
  document: Document,
  paths: readonly (readonly EventTarget[])[],
  accepts: (area: T) => boolean = () => true,
): T | null {
  const enabled = [...areas].filter((area) => !area.isDisabled());
  for (const target of paths.flat()) {
    const found = enabled.find(
      (area) => area.element() === target && accepts(area),
    );
    if (found) return found;
  }
  const pageWide = enabled.filter((area) => area.isPageWide());
  if (pageWide.length === 0) return null;
  const dialog = topModalDialog(document, null, true);
  return (
    pageWide.findLast((area) => {
      const element = area.element();
      if (!element || !isRendered(element)) return false;
      return !dialog || pathOf(element).includes(dialog);
    }) ?? null
  );
}

/** The elements around one, itself first, across shadow roots. */
function pathOf(element: Element | null): EventTarget[] {
  const path: EventTarget[] = [];
  let node: Node | null = element;
  while (node) {
    path.push(node);
    node = parentAcross(node);
  }
  return path;
}

function trackerOf(view: Window): Tracker {
  const shared = sharedOf(view);
  if (shared.tracker) return shared.tracker;
  const { document } = view;
  const areas = new Set<Area>();
  /** The start of a drag that began in the page, until that ends. */
  let ownStart: DragEvent | null = null;
  let isActive = false;
  /** The last element files entered, and how often in a row. */
  let last: EventTarget | undefined;
  let entries = 0;
  /** Counts the drags, for what is left to do after one. */
  let drags = 0;
  let over: Area | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Stops the listeners of a drag. */
  let listening: AbortController | undefined;

  const hover = (area: Area | null, event: DragEvent | null) => {
    if (over !== area) over?.over(null, null);
    over = area;
    area?.over(event, tracker.winner?.target ?? null);
  };
  /** What nobody settled, as a listener stopped it on its way, is no area's. */
  const settleOpen = () => {
    if (!tracker.open) return;
    tracker.open = null;
    hover(null, null);
  };
  const watchLoss = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if ((last as Partial<Node> | undefined)?.isConnected === false) end();
      else watchLoss();
    }, LOST);
  };

  /** Each drag event of files, before any handler of the page. */
  const onCapture = (event: DragEvent) => {
    settleOpen();
    if (event.type === 'drop') {
      // Also where the page stops the event before it comes to the window.
      const drag = drags;
      setTimeout(() => {
        if (drag === drags) end();
      });
    }
    const path = event.composedPath();
    if (event.type === 'dragenter') {
      // What is inside a closed shadow root enters and leaves as its host.
      const isAgain = path[0] === last && isClosed(last);
      entries = isAgain ? entries + 1 : 1;
      last = path[0];
    }
    if (event.type === 'dragleave') {
      // The browser enters the next element before it leaves this one.
      if (path[0] === last && --entries === 0) end();
      return;
    }
    if (!isFileDrag(event)) return;
    if (!isActive) start();
    watchLoss();
    tracker.open = event;
    tracker.winner = null;
    if (isOthersInput(path[0])) return;
    const area = choose(
      areas,
      document,
      [path],
      (each) => each.place(event) !== null,
    );
    if (!area) return;
    const isInside = path.includes(area.element()!);
    tracker.winner = { area, target: isInside ? area.place(event) : null };
  };
  /** A native file input that is no area's keeps its drop. */
  const isOthersInput = (target: EventTarget | undefined) =>
    isFileInput(target) && ![...areas].some((area) => area.ownsInput(target));
  // Asked late: a start that the page prevented is no drag, and has no end.
  const isOwnDrag = () => ownStart !== null && !ownStart.defaultPrevented;
  const isFileDrag = (event: DragEvent) => !isOwnDrag() && carriesFiles(event);

  /** What the areas' own handlers left: a page-wide one's. */
  const onDocument = (event: DragEvent) => {
    const area = tracker.winner?.area;
    if (area?.isPageWide()) tracker.take(area, event);
  };
  const onWindow = (event: DragEvent) => {
    if (tracker.open === event) {
      settleOpen();
      if (!event.defaultPrevented && !isOthersInput(event.composedPath()[0])) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
      }
    }
    if (event.type === 'drop') end();
  };
  const start = () => {
    isActive = true;
    drags++;
    listening = new AbortController();
    const { signal } = listening;
    for (const type of ['dragover', 'dragleave', 'drop'] as const) {
      view.addEventListener(type, onCapture, { capture: true, signal });
    }
    for (const type of ['dragenter', 'dragover', 'drop'] as const) {
      document.addEventListener(type, onDocument, { signal });
      view.addEventListener(type, onWindow, { signal });
    }
    for (const area of areas) area.active(true);
  };
  const end = () => {
    if (!isActive) return;
    isActive = false;
    clearTimeout(timer);
    listening?.abort();
    tracker.open = null;
    last = undefined;
    hover(null, null);
    for (const area of areas) area.active(false);
  };

  const onOwnEnd = () => {
    ownStart = null;
  };
  const onOwnStart = (event: DragEvent) => {
    // One without data only ends a press, as a swiped Drawer's: no drag either.
    if (!event.dataTransfer) return;
    ownStart = event;
    // On the source itself: one removed meanwhile still gets it, and the
    // window doesn't.
    event.composedPath()[0]?.addEventListener('dragend', onOwnEnd, {
      once: true,
    });
  };

  const tracker: Tracker = {
    winner: null,
    open: null,
    add(area) {
      areas.add(area);
      if (isActive) area.active(true);
    },
    take(area, event) {
      if (tracker.open !== event || tracker.winner?.area !== area) return;
      if (event.defaultPrevented) return;
      tracker.open = null;
      event.preventDefault();
      const { target } = tracker.winner;
      if (event.dataTransfer) event.dataTransfer.dropEffect = effectOf(event);
      if (event.type !== 'drop') return hover(area, event);
      end();
      area.drop(event, target);
    },
    remove(area) {
      areas.delete(area);
      if (over === area) hover(null, null);
      if (areas.size > 0) return;
      end();
      view.removeEventListener('dragstart', onOwnStart, true);
      view.removeEventListener('dragenter', onCapture, true);
      delete shared.tracker;
    },
  };
  view.addEventListener('dragstart', onOwnStart, true);
  view.addEventListener('dragenter', onCapture, true);
  return (shared.tracker = tracker);
}

/** `copy`, or what the source allows. */
function effectOf(event: DragEvent): DataTransfer['dropEffect'] {
  switch (event.dataTransfer?.effectAllowed) {
    case 'link':
      return 'link';
    case 'move':
    case 'linkMove':
      return 'move';
    default:
      return 'copy';
  }
}

/** The files of a drop, and its folders, which come as files too. */
function dropped(event: DragEvent): Pick<FileDropDetails, 'files' | 'folders'> {
  const data = event.dataTransfer;
  const files: File[] = [];
  const folders: File[] = [];
  // An entry is there only during the event.
  for (const item of Array.from(data?.items ?? [])) {
    if (item.kind !== 'file') continue;
    const file = item.getAsFile();
    if (!file) continue;
    const isFolder = item.webkitGetAsEntry?.()?.isDirectory;
    (isFolder ? folders : files).push(file);
  }
  return files.length + folders.length > 0
    ? { files, folders }
    : { files: Array.from(data?.files ?? []), folders };
}

/**
 * Takes files from outside the page that are dropped on a part, or anywhere
 * with the scope `page`. `event.preventDefault()` in a listener of the page
 * below it keeps a drag for that listener.
 */
export function createFileDrop(
  ctx: InteractionContext,
  options: FileDropOptions,
): FileDrop {
  const { part, onDrop } = options;
  const element = () =>
    typeof part === 'function' ? part() : partElement(ctx, part);
  const isDisabled = () => options.isDisabled?.() ?? false;

  const isActive = ctx.state(false);
  const isOver = ctx.state(false);
  const isRejecting = ctx.state(false);
  const place = ctx.state<string | null>(null);

  /** Whether some files surely won't be taken. */
  const isSure = (event: DragEvent): boolean => {
    const items = Array.from(event.dataTransfer?.items ?? []).filter(
      ({ kind }) => kind === 'file',
    );
    const { known } = acceptTokens(options.accept?.());
    return (
      items.length > (options.maxFiles?.() ?? Infinity) ||
      items.some(({ type }) => isRuledOut(type, known))
    );
  };

  const area: Area = {
    element,
    isPageWide: () => options.scope?.() === 'page',
    isDisabled,
    ownsInput: (target) => options.input?.() === target,
    place: (event) => (options.getTarget ? options.getTarget(event) : ''),
    over: (event, target) =>
      ctx.batch(() => {
        isOver.set(event !== null);
        isRejecting.set(event !== null && isSure(event));
        place.set(target || null);
      }),
    active: (isNow) => ctx.batch(() => isActive.set(isNow)),
    drop: (event, target) =>
      ctx.batch(() =>
        onDrop({ ...dropped(event), target: target || null, event }),
      ),
  };
  let tracker: Tracker | undefined;
  elementEffect(ctx, element, (current) => {
    const view = current.ownerDocument.defaultView;
    if (!view) return;
    const joined = trackerOf(view);
    tracker = joined;
    joined.add(area);
    return () => {
      joined.remove(area);
      tracker = undefined;
      ctx.batch(() => isActive.set(false));
    };
  });

  /** An address dropped here would replace the page. */
  const keepPage = (event: DragEvent) => {
    if (event.defaultPrevented || !typesOf(event).includes('text/uri-list')) {
      return;
    }
    const path = event.composedPath();
    if (isTextEntry(path[0]) || !path.includes(element()!)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
  };
  const onDrag = (event: DragEvent) => {
    if (tracker?.open === event) tracker.take(area, event);
    else keepPage(event);
  };

  return {
    handlers: { dragenter: onDrag, dragover: onDrag, drop: onDrag },
    isDropTarget: () => isOver.get() && !isDisabled(),
    isRejecting: () => isRejecting.get() && !isDisabled(),
    isFileDragActive: isActive.get,
    target: () => (isDisabled() ? null : place.get()),
  };
}

/** Markup that holds a picture alone, in what a browser wraps it in. */
const LONE_IMAGE =
  /^(?:\s|<!--(?:[^-]|-(?!->))*-->|<\/?(?:html|head|body|meta)\b[^>]*>)*<img\b[^>]*>(?:\s|<!--(?:[^-]|-(?!->))*-->|<\/?(?:html|head|body|meta)\b[^>]*>)*$/i;
const ADDRESS = /^[a-z][\w+.-]*:\S+$/i;

/**
 * The files of a paste, such as a screenshot; none where it is the text's.
 * In a text entry that is text with HTML beside it: cells carry a picture of
 * themselves. A copied picture does too, with its address as the text.
 */
export function readPastedFiles(event: ClipboardEvent): File[] {
  const data = event.clipboardData;
  if (!data) return [];
  let files = Array.from(data.files);
  if (files.length === 0) {
    files = Array.from(data.items ?? [])
      .filter(({ kind }) => kind === 'file')
      .map((item) => item.getAsFile())
      .filter((file) => file !== null);
  }
  if (files.length === 0 || !isTextEntry(event.composedPath()[0])) {
    return files;
  }
  const text = data.getData('text/plain').trim();
  const html = data.getData('text/html').trim();
  if (!text || !html) return files;
  return ADDRESS.test(text) && LONE_IMAGE.test(html) ? files : [];
}

/**
 * Takes files pasted in an element, or anywhere on the page. A paste goes to
 * the selected text, not to the focus, so both are looked at.
 */
export function followPastes(
  ctx: InteractionContext,
  options: PasteArea,
): void {
  elementEffect(ctx, options.element, ({ ownerDocument }) => {
    const view = ownerDocument.defaultView;
    if (!view) return;
    const pastes: Pastes = (sharedOf(view).pastes ??= new Map());
    let joined = pastes.get(ownerDocument);
    if (!joined) {
      const areas = new Set<PasteArea>();
      const onPaste = (event: ClipboardEvent) => {
        if (event.defaultPrevented) return;
        const files = readPastedFiles(event);
        if (files.length === 0) return;
        const area = choose(areas, ownerDocument, [
          event.composedPath(),
          pathOf(deepActiveElement(ownerDocument)),
        ]);
        if (!area) return;
        event.preventDefault();
        area.paste(files, event);
      };
      ownerDocument.addEventListener('paste', onPaste);
      joined = {
        areas,
        stop: () => ownerDocument.removeEventListener('paste', onPaste),
      };
      pastes.set(ownerDocument, joined);
    }
    const { areas, stop } = joined;
    areas.add(options);
    return () => {
      areas.delete(options);
      if (areas.size > 0) return;
      stop();
      pastes.delete(ownerDocument);
    };
  });
}
