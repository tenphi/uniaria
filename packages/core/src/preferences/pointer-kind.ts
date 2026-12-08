/**
 * The pointer people use (owner, 2026-12-08, #362): a finger or a mouse,
 * and whether it can hover, for behavior like opening on a tap where
 * nothing hovers. Styles need none of it: the `pointer` and `hover` media
 * queries are right from the first paint.
 *
 * It reads the media features (`pointer`, `hover`, `any-pointer`,
 * `any-hover`), which describe the device, and the last pointer people
 * pressed with, which the shared input-modality tracker reports
 * (`dom/modality.ts`), so a laptop with a touch screen follows the hand in
 * use. The server can't know the device: everything is `null` there unless
 * `initial` says.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/preferences/pointer-kind.ts, at
 * 0.1.0-beta.24. Copyright Vercel, Inc. Licensed under the Apache License,
 * Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import { modalityTracker } from '../dom/modality';

/** How precise a pointer is: a mouse, trackpad or stylus is `fine`, a finger `coarse`. */
export type PointerPrecision = 'fine' | 'coarse' | 'none';

/** What a pointer event comes from, as its `pointerType` says. */
export type PointerType = 'mouse' | 'touch' | 'pen';

/** What a pointer kind knows, from `get()` and `subscribe()`. `null` while unknown. */
export interface PointerKindState {
  /**
   * What people point with: the last pointer they pressed with, or before
   * one, a guess from the main pointer (`touch` for a coarse one, `mouse`
   * for a fine one).
   */
  readonly pointerType: PointerType | null;
  /**
   * Whether that pointer can hover: a mouse can and a finger can't. Before
   * any press, and for a pen, whether the main pointer can (`hover`).
   */
  readonly canHover: boolean | null;
  /** The main pointer's precision, `(pointer: …)`: `coarse` on a phone. */
  readonly pointer: PointerPrecision | null;
  /**
   * The most precise pointer attached, `(any-pointer: …)`: `fine` for a
   * tablet with a trackpad.
   */
  readonly anyPointer: PointerPrecision | null;
  /** Whether the main pointer can hover, `(hover: …)`. */
  readonly hover: 'hover' | 'none' | null;
  /** Whether any pointer attached can hover, `(any-hover: …)`. */
  readonly anyHover: 'hover' | 'none' | null;
}

/** Options for `createPointerKind`. */
export interface PointerKindOptions {
  /**
   * What the server, and the browser's first render, assume, like a guess
   * from the request's `Sec-CH-UA-Mobile` header. Fields left out are
   * `null`, or follow from the media fields given.
   */
  readonly initial?: Partial<PointerKindState>;
  /** The window to read, like a frame's. The page's by default. */
  readonly view?: Window;
}

/** A pointer kind, from `createPointerKind`. */
export interface PointerKind {
  /** What it knows now. The same object until something changes. */
  get(): PointerKindState;
  /**
   * What the server renders, so the browser's first render hydrates
   * without a mismatch: `initial`.
   */
  getServerValue(): PointerKindState;
  /**
   * Runs `listener` after every change: a press with another pointer, or
   * a mouse plugged into a tablet. Returns the function that stops it.
   */
  subscribe(listener: (state: PointerKindState) => void): () => void;
}

type Media = Pick<
  PointerKindState,
  'pointer' | 'anyPointer' | 'hover' | 'anyHover'
>;

const QUERIES = {
  fine: '(pointer: fine)',
  coarse: '(pointer: coarse)',
  hover: '(hover: hover)',
  anyFine: '(any-pointer: fine)',
  anyCoarse: '(any-pointer: coarse)',
  anyHover: '(any-hover: hover)',
} as const;

type Lists = Record<keyof typeof QUERIES, MediaQueryList>;

const FIELDS: readonly (keyof PointerKindState)[] = [
  'pointerType',
  'canHover',
  'pointer',
  'anyPointer',
  'hover',
  'anyHover',
];

const isPointerType = (type: unknown): type is PointerType =>
  type === 'mouse' || type === 'touch' || type === 'pen';

const precision = (
  fine: MediaQueryList,
  coarse: MediaQueryList,
): PointerPrecision =>
  fine.matches ? 'fine' : coarse.matches ? 'coarse' : 'none';

/** The media fields, and what they and the last press say together. */
function stateOf(media: Media, pressed: PointerType | null): PointerKindState {
  const guess: PointerType | null =
    media.pointer === 'coarse'
      ? 'touch'
      : media.pointer === 'fine'
        ? 'mouse'
        : null;
  const canMediaHover = media.hover === null ? null : media.hover === 'hover';
  return {
    pointerType: pressed ?? guess,
    canHover:
      pressed === 'mouse' ? true : pressed === 'touch' ? false : canMediaHover,
    ...media,
  };
}

const isSame = (a: PointerKindState, b: PointerKindState) =>
  FIELDS.every((field) => a[field] === b[field]);

/**
 * Whether people use a finger or a mouse, and whether it can hover: read
 * it with `get()` and hear changes with `subscribe()`.
 */
export function createPointerKind(
  options: PointerKindOptions = {},
): PointerKind {
  const initial = options.initial ?? {};
  const server: PointerKindState = {
    ...stateOf(
      {
        pointer: initial.pointer ?? null,
        anyPointer: initial.anyPointer ?? null,
        hover: initial.hover ?? null,
        anyHover: initial.anyHover ?? null,
      },
      null,
    ),
    ...initial,
  };

  const view = (): Window | undefined =>
    options.view ?? (typeof window === 'undefined' ? undefined : window);
  let lists: Lists | undefined;
  const listsOf = (): Lists | undefined => {
    const target = view();
    if (!target) return undefined;
    lists ??= Object.fromEntries(
      Object.entries(QUERIES).map(([name, query]) => [
        name,
        target.matchMedia(query),
      ]),
    ) as Lists;
    return lists;
  };

  // The pointer of the last press heard while something subscribes.
  let pressed: PointerType | null = null;
  let current = server;

  const get = (): PointerKindState => {
    const media = listsOf();
    if (!media) return current;
    const next = stateOf(
      {
        pointer: precision(media.fine, media.coarse),
        anyPointer: precision(media.anyFine, media.anyCoarse),
        hover: media.hover.matches ? 'hover' : 'none',
        anyHover: media.anyHover.matches ? 'hover' : 'none',
      },
      pressed,
    );
    if (!isSame(current, next)) current = next;
    return current;
  };

  const listeners = new Set<(state: PointerKindState) => void>();
  let last: PointerKindState | undefined;
  let stop: (() => void) | undefined;

  const notify = () => {
    const next = get();
    if (next === last) return;
    last = next;
    for (const listener of [...listeners]) listener(next);
  };

  return {
    get,
    getServerValue: () => server,
    subscribe(listener) {
      // A wrapper per subscription, so one listener subscribed twice stops
      // once per call.
      const entry = (next: PointerKindState) => listener(next);
      listeners.add(entry);
      const target = view();
      if (listeners.size === 1 && target) {
        last = get();
        const media = Object.values(listsOf() ?? {});
        for (const list of media) list.addEventListener('change', notify);
        const stopPresses = modalityTracker(target).subscribe(
          (_modality, event) => {
            if (event?.type !== 'pointerdown') return;
            const type = (event as PointerEvent).pointerType;
            if (!isPointerType(type) || type === pressed) return;
            pressed = type;
            notify();
          },
        );
        stop = () => {
          for (const list of media) list.removeEventListener('change', notify);
          stopPresses();
        };
      }
      return () => {
        if (!listeners.delete(entry) || listeners.size > 0) return;
        stop?.();
        stop = undefined;
      };
    },
  };
}
