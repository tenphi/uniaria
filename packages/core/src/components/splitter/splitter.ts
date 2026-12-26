/**
 * Splitter (spec, `./spec.md`): panels side by side, or stacked, with a
 * handle between each pair that resizes them, the APG's window splitter.
 * A handle is a slider, not the APG's separator: NVDA passes a slider the
 * arrows on any page, and keeps them from a separator (owner, 2026-12-23,
 * #480).
 * UI SDK's `resizable` is the model; Cube UI Kit's `LayoutPanel` adds sizes
 * in pixels that stay when the window resizes and a reset to the default
 * size.
 *
 * - **Layout.** `layout` is a bindable record by key, in percent of the
 *   space the panels share; what the panels show is that record fitted to
 *   their bounds (`./layout.ts`), so a layout from props that isn't kept
 *   is shown as it would be, and not reported. Without one, panels start
 *   at their `defaultSize`.
 * - **Space.** The root and the handles are measured (a `ResizeObserver`),
 *   so sizes in `px` and `rem` turn into percent. Until the first measure a
 *   layout with them isn't known: handles take no keys and carry no values,
 *   and panels lay out from the layout given, or without one from their
 *   `defaultSize`, a pixel one as their flex basis, so server HTML shows
 *   them at their sizes. A hidden root, with no size, keeps the space it
 *   had. When the space changes, a panel with `shouldKeepSizeOnResize`
 *   keeps its pixels (Resolved questions 2) and a pixel bound can move the
 *   layout, reported with `resize` and never committed.
 * - **Handles.** A pointer drag goes through `createDrag`, from the layout
 *   the drag started with plus the pointer's offset, so the handle follows
 *   the pointer from where it was pressed and waits at a bound for it to
 *   come back; a collapsible panel snaps at half the way below its minimum.
 *   Escape and the window losing focus put back the layout the drag
 *   started from; `pointercancel` (a touch turned scroll, a system
 *   gesture), disabling and a stop commit what it reached, as in Slider.
 *   Keys are the definition's own: a held key's repeats report each move
 *   and commit once, on release, when focus leaves or at a stop, and one
 *   step past a collapsible panel's minimum collapses it. Enter and a
 *   double-click collapse or expand (Resolved questions 3).
 * - **Styles.** The layout is inline and constant, under the consumer's own
 *   (`PartProps.baseStyle`), and what changes is in a variable that the binder
 *   writes, so a drag renders nothing in React or Vue.
 * - **Collapsed to 0** a panel is `inert`, and focus inside it moves to the
 *   handle beside it first.
 * - **A disabled `<fieldset>`** around the root disables it as `isDisabled`
 *   does (Field spec, A disabled fieldset; owner, 2026-12-08, #362): the
 *   handles leave the tab order and take no keys or drags.
 * - **Disabled handles** (`disabledHandleKeys`; owner, 2026-12-08, #362)
 *   take no input, and a person's or an agent's move of another handle
 *   stops at them (`./layout.ts`); the app's `collapse()`, `expand()` and
 *   `layout` move panels across them, as UI SDK's controller does.
 * - **Saving** (`storageKey`; owner, 2026-12-08, #362) writes the layout on
 *   every commit (`./saved-layouts.ts`). Until the first change, an
 *   uncontrolled layout follows the entry saved for its panels, read when
 *   the splitter starts, when the panels change and when `storageKey` or
 *   `storage` changes (one of UniAria's storages by its kind, so one made
 *   on every render doesn't count), before `defaultLayout`, so starting
 *   from it reports nothing.
 */

import {
  changeOf,
  createDrag,
  createFieldsetDisabled,
  createFocusWithin,
  isComposing,
  isDevelopmentMode,
  isRtl,
  localeOf,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
  watchLanguage,
} from '../../dom';
import type { DomHandlers, DomPartProps, DragDetail } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import { createBaseStyle } from '../../dom/base-style';
import { watchDirection } from '../../dom/locale';
import { createOwnProperty } from '../../dom/own-property';
import { createPendingCommit } from '../../dom/pending-commit';
import { bindResizeHandle } from '../../dom/resize-handle';
import type { ResizeHandleRegistration } from '../../dom/resize-handle';
import type { ValueStorage } from '../../preferences';
import type { AgentItem, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import {
  boundsOf,
  carryLayout,
  endDelta,
  handleBounds,
  homeDelta,
  initialLayout,
  isAbsolute,
  isCollapsed,
  isSameLayout,
  keepLocked,
  keepPixels,
  fitLayout,
  resizeAt,
  resizePanel,
  toggleTarget,
} from './layout';
import type { PanelBounds, SplitterSize } from './layout';
import { createSavedLayouts, entryKeyOf } from './saved-layouts';

export type { SplitterSize } from './layout';

/** A panel, in order (spec, Props). */
export interface SplitterPanel {
  readonly key: string;
  /** Without one, panels share what's left evenly. */
  readonly defaultSize?: SplitterSize;
  /** 0. */
  readonly minSize?: SplitterSize;
  /** 100. */
  readonly maxSize?: SplitterSize;
  readonly isCollapsible?: boolean;
  /** 0. */
  readonly collapsedSize?: SplitterSize;
  /** It keeps its pixels when the space changes (Resolved questions 2). */
  readonly shouldKeepSizeOnResize?: boolean;
}

/** Each panel's size in percent, by key, adding up to 100. */
export type SplitterLayout = Readonly<Record<string, number>>;

type Orientation = 'horizontal' | 'vertical';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const NO_KEYS: readonly string[] = [];
const NO_LOCKS: readonly boolean[] = [];

/** How a pointer collapses: past half the way below the minimum. */
const POINTER_THRESHOLD = 0.5;
/** How keys collapse: one step past the minimum. */
const KEY_THRESHOLD = 1;
/** How far from its limit, in percent, a handle still counts as at it. */
const LIMIT_TOLERANCE = 0.05;

/** A size as a flex basis before the space is known: `240px`, `16rem`. */
const basisOf = (size: SplitterSize | undefined): string | undefined =>
  isAbsolute(size) ? String(size).trim() : undefined;

const px = (value: string): number => parseFloat(value) || 0;

/** A panel as the consumer or the markup gave it: anything with a key. */
function isPanel(value: unknown): value is SplitterPanel {
  return (
    typeof value === 'object' &&
    value !== null &&
    'key' in value &&
    (typeof value.key === 'string' || typeof value.key === 'number')
  );
}

/** A pointer drag or a held key in progress. */
interface Move {
  /** The handle's key. */
  readonly key: string;
  /** The panels it moves: its layouts say nothing about another set. */
  readonly panels: string;
  /** The layout it started from. */
  readonly start: readonly number[];
  /** The last layout it asked for. */
  last: readonly number[];
  /** Whether the layout shown is another than `start`. */
  isMoved: boolean;
}

interface Session extends Move {
  readonly index: number;
  /** Pointer drags: the axis runs right to left. */
  readonly isReversed: boolean;
}

/** Whether a `storageKey` names where to save. */
const isStorageKey = (key: unknown): key is string =>
  typeof key === 'string' && key !== '';

const DIRECTION = '--splitter-direction';
const FLEX = '--splitter-panel-flex';

const REGISTER = [DIRECTION, FLEX].map((name) =>
  createOwnProperty({ name, syntax: '*' }),
);

/**
 * The layout, inline and under the consumer's own styles: the same for every
 * panel of every splitter, so what differs is the consumer's. What changes is
 * in a variable (Styling tokens).
 */
const ROOT_BASE = createBaseStyle({
  display: 'flex',
  'flex-direction': `var(${DIRECTION})`,
});
const PANEL_BASE = createBaseStyle({
  flex: `var(${FLEX})`,
  'min-width': '0px',
  'min-height': '0px',
});
const HANDLE_BASE = createBaseStyle({ 'touch-action': 'none' });

export const splitter = defineBehavior({
  name: 'splitter',
  parts: ['root'],
  itemParts: ['panel', 'handle'],
  props: {
    // Without the property, the element reads its panels from their parts
    // (Panels from markup).
    panels: prop<readonly SplitterPanel[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'panel',
          hasText: false,
          fields: {
            'data-default-size': { field: 'defaultSize', type: 'text' },
            'data-min-size': { field: 'minSize', type: 'text' },
            'data-max-size': { field: 'maxSize', type: 'text' },
            'data-collapsed-size': { field: 'collapsedSize', type: 'text' },
            'data-collapsible': { field: 'isCollapsible', type: 'boolean' },
            'data-keep-size': {
              field: 'shouldKeepSizeOnResize',
              type: 'boolean',
            },
          },
        },
      },
    }),
    layout: bindable<SplitterLayout | undefined>(undefined, { type: 'json' }),
    orientation: prop<Orientation>('horizontal'),
    step: prop(1),
    pageStep: prop(10),
    isDisabled: prop(false),
    // The handles people can't move, by the key of the panel before each
    // (Disabled handles).
    disabledHandleKeys: prop<readonly string[]>([], { type: 'json' }),
    // Where the layout is saved, and started from (Saving the layout).
    storageKey: prop<string | undefined>(undefined, { type: 'string' }),
    storage: prop<ValueStorage | undefined>(undefined, { attribute: false }),
  },
  events: {
    layoutCommit: event<SplitterLayout>({ hasDetails: true }),
  },
  actions: ['collapse', 'expand'],
  setup(ctx) {
    const { props } = ctx;

    /** The pixels the panels share; 0 until measured. */
    const space = ctx.state(0);
    const remSize = ctx.state(16);
    /** The handle a pointer drags, or a held key moves. */
    const draggingKey = ctx.state<string | null>(null);
    const focusedKey = ctx.state<string | null>(null);
    const hoveredKey = ctx.state<string | null>(null);
    /** Side by side in a right-to-left page: Left grows the panel before. */
    const isMirrored = ctx.state(false);

    const focusWithin = createFocusWithin(ctx, { part: 'root' });

    // The language a size is read in, once attached; `en-US` on the server.
    const language = ctx.state('en-US');
    partEffect(ctx, 'root', (root) => {
      for (const register of REGISTER) register(root);
      const read = () => language.set(localeOf(root) ?? 'en-US');
      read();
      return watchLanguage(root.ownerDocument, () => ctx.batch(read));
    });
    const percent = ctx.memo(
      () => [language.get()] as const,
      (locale) => new Intl.NumberFormat(locale, { style: 'percent' }),
    );

    const panels = ctx.memo(
      () => [props.panels()] as const,
      (list): readonly SplitterPanel[] => {
        const seen = new Set<string>();
        const result: SplitterPanel[] = [];
        for (const panel of Array.isArray(list) ? list : []) {
          if (!isPanel(panel)) continue;
          const key = String(panel.key);
          if (seen.has(key)) {
            if (isDevelopmentMode) {
              warn(
                `splitter: the key "${key}" appears more than once; only ` +
                  'the first panel with it is laid out.',
              );
            }
            continue;
          }
          seen.add(key);
          result.push(key === panel.key ? panel : { ...panel, key });
        }
        return result;
      },
    );
    const keys = ctx.memo(
      () => [panels()] as const,
      (list) => list.map((panel) => panel.key),
    );
    const hasAbsolute = ctx.memo(
      () => [panels()] as const,
      (list) =>
        list.some((panel) =>
          [
            panel.defaultSize,
            panel.minSize,
            panel.maxSize,
            panel.collapsedSize,
          ].some(isAbsolute),
        ),
    );
    /** Sizes in `px` and `rem` are known once the space is measured. */
    const isKnown = () => !hasAbsolute() || space.get() > 0;
    const bounds = ctx.memo(
      () => [panels(), space.get(), remSize.get()] as const,
      (list, pixels, rem): readonly PanelBounds[] =>
        list.map((panel) => boundsOf(panel, pixels, rem)),
    );
    /** The set of panels: their keys, as its saved entry is named. */
    const panelSet = ctx.memo(() => [keys()] as const, entryKeyOf);
    // The layout saved for these panels (Saving the layout): read when the
    // splitter starts, when the panels change, and when `storageKey` or
    // `storage` does, so an element given its storage after it connects
    // starts from it. Only a layout that still follows its defaults shows
    // it. Before it starts, only from a storage the server reads too, so
    // hydration matches.
    const saved = createSavedLayouts(props.storage);
    const starts = ctx.state(0);
    ctx.effect(() => {
      starts.set(starts.get() + 1);
    });
    // Which storage it is: one of UniAria's by its kind, so one made on
    // every render isn't a new storage, which would follow another tab's
    // save; a storage of the consumer's by its identity.
    const storageId = () => {
      const given = props.storage();
      if (typeof given !== 'object' || given === null) return undefined;
      return given.kind ?? given;
    };
    let lastEntry: SplitterLayout | null = null;
    const savedEntry = ctx.memo(
      () =>
        [panelSet(), props.storageKey(), storageId(), starts.get()] as const,
      (_set, key, _storage, started) => {
        const list = keys();
        const entry = isStorageKey(key)
          ? saved.read(key, list, started > 0)
          : null;
        // The same entry read again (a storage of the consumer's made on
        // every render) keeps the layout as it is.
        if (
          !entry ||
          !lastEntry ||
          Object.keys(lastEntry).length !== list.length ||
          list.some((panel) => entry[panel] !== lastEntry![panel])
        ) {
          lastEntry = entry;
        }
        return lastEntry;
      },
    );
    /**
     * Whether the layout still comes from its defaults: uncontrolled and
     * not changed yet, so a saved entry comes before `defaultLayout`.
     */
    const isFollowingDefault = () =>
      !props.layout.isControlled() &&
      props.layout.get() === props.layout.getDefault();

    /** The kept layout, in panel order. */
    const sizes = ctx.memo(
      () =>
        [
          props.layout.get(),
          keys(),
          bounds(),
          isFollowingDefault() ? savedEntry() : null,
        ] as const,
      (record, list, panelBounds, entry): readonly number[] => {
        const from = entry ?? record;
        return typeof from === 'object' && from !== null
          ? carryLayout(from, list, panelBounds)
          : initialLayout(panelBounds);
      },
    );
    const toRecord = (next: readonly number[]): SplitterLayout =>
      Object.freeze(
        Object.fromEntries(keys().map((key, index) => [key, next[index]!])),
      );
    const layout = ctx.memo(
      () => [sizes()] as const,
      (next): SplitterLayout => toRecord(next),
    );
    let lastCollapsed: readonly string[] = NO_KEYS;
    /** The collapsed panels' keys, the same array while they stay. */
    const collapsedKeys = ctx.memo(
      () => [sizes(), bounds()] as const,
      (next, panelBounds): readonly string[] => {
        const list = keys().filter((_, index) =>
          isCollapsed(panelBounds[index]!, next[index]!),
        );
        if (
          list.length !== lastCollapsed.length ||
          list.some((key, index) => key !== lastCollapsed[index])
        ) {
          lastCollapsed = list.length === 0 ? NO_KEYS : list;
        }
        return lastCollapsed;
      },
    );
    /** Panels collapsed to 0, which are `inert`. */
    const isHidden = (index: number): boolean => {
      const panel = bounds()[index];
      return (
        !!panel && panel.collapsed === 0 && isCollapsed(panel, sizes()[index]!)
      );
    };
    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const isIdle = () => isDisabled() || !isKnown();

    /** Each handle's lock, by its index (Disabled handles). */
    const lockedHandles = ctx.memo(
      () => [keys(), props.disabledHandleKeys()] as const,
      (list, disabled): readonly boolean[] => {
        if (!Array.isArray(disabled) || disabled.length === 0) return NO_LOCKS;
        const set = new Set(disabled.map(String));
        return list.slice(0, -1).map((key) => set.has(key));
      },
    );
    /** Whether a person can't move this handle, on its own or with all. */
    const isHandleLocked = (key: string | null): boolean =>
      key !== null && lockedHandles()[keys().indexOf(key)] === true;

    // The size each panel had before it last collapsed, for expand(): set
    // by collapse(), and by a watcher for drags, keys and a controlled
    // layout.
    const restored = new Map<string, number>();
    ctx.watch(layout, (next, previous) => {
      const panelBounds = bounds();
      keys().forEach((key, index) => {
        const was = previous[key];
        const panel = panelBounds[index]!;
        if (
          was !== undefined &&
          isCollapsed(panel, next[key]!) &&
          !isCollapsed(panel, was)
        ) {
          restored.set(key, was);
        }
      });
    });

    /** Asks for a layout; returns whether it took. */
    const request = (next: readonly number[], change: ChangeOptions) =>
      props.layout.set(toRecord(next), change);

    // A change that commits at once waits for a controlled layout to
    // arrive, and a cancelled one commits nothing.
    const pending = createPendingCommit(ctx, {
      read: sizes,
      isSame: isSameLayout,
    });

    /** Reports the layout as done, and saves it under `storageKey`. */
    const commitLayout = (change: ChangeOptions) => {
      const key = props.storageKey();
      if (isStorageKey(key)) saved.save(key, keys(), sizes());
      ctx.emit('layoutCommit', layout(), change);
    };

    /** The panels in their order, to tell another set by. */
    const panelList = () => keys().join('\n');
    const startMove = (key: string): Move => ({
      key,
      panels: panelList(),
      start: sizes(),
      last: sizes(),
      isMoved: false,
    });

    /**
     * Commits a drag's or a held key's layout once it ends: now, when the
     * last one it asked for took; when a controlled layout hasn't caught up
     * with it yet (it may hold an earlier step), once the consumer passes
     * it back, a render of the step it holds waiting on; else the layout
     * that took, if it moved. A known limit: a layout more than one step
     * behind drops the commit, since the step between is another layout.
     */
    const commitEnd = (
      { start, last, panels: set, isMoved }: Move,
      change: ChangeOptions,
    ) => {
      // A panel came or went: what is left of the move is the layout carried
      // over, once that is reported.
      if (set !== panelList()) {
        pending.clear();
        if (isMoved) ctx.afterFlush(() => commitLayout(change));
        return;
      }
      const now = sizes();
      if (isSameLayout(now, last)) {
        if (!isSameLayout(now, start)) commitLayout(change);
      } else if (props.layout.isControlled() && !isSameLayout(last, start)) {
        pending.after(last, false, true, () => commitLayout(change), {
          shouldWaitThroughSame: true,
        });
      } else if (!isSameLayout(now, start)) {
        commitLayout(change);
      }
    };

    /**
     * Asks for a layout and commits it once it took: Enter, a double-click,
     * an action. Returns whether it took.
     */
    const changeNow = (next: readonly number[], change: ChangeOptions) => {
      pending.clear();
      if (isSameLayout(next, sizes())) return false;
      const isTaken = request(next, change);
      pending.after(next, isTaken, props.layout.isControlled(), () =>
        commitLayout(change),
      );
      return isTaken;
    };

    const indexOf = (key: string) => keys().indexOf(key);

    /**
     * Collapses a collapsible panel to its collapsed size (Actions). A
     * person's and an agent's stop at the locked handles; the app's don't.
     */
    const collapse = (
      key: string,
      change: ChangeOptions,
      locked: readonly boolean[] = NO_LOCKS,
    ): boolean => {
      const index = indexOf(key);
      const panel = bounds()[index];
      if (!panel?.isCollapsible || !isKnown()) return false;
      const current = sizes();
      if (isCollapsed(panel, current[index]!)) return false;
      const next = resizePanel(
        current,
        bounds(),
        index,
        panel.collapsed,
        KEY_THRESHOLD,
        locked,
      );
      if (!isCollapsed(panel, next[index]!)) return false;
      restored.set(key, current[index]!);
      return changeNow(next, change);
    };

    /**
     * Puts a collapsed panel back at the size it had before it collapsed,
     * or its minimum (Actions), stopping at `locked` handles as `collapse`.
     */
    const expand = (
      key: string,
      change: ChangeOptions,
      locked: readonly boolean[] = NO_LOCKS,
    ): boolean => {
      const index = indexOf(key);
      const panel = bounds()[index];
      if (!panel || !isKnown()) return false;
      const current = sizes();
      if (!isCollapsed(panel, current[index]!)) return false;
      const target = Math.min(
        panel.max,
        Math.max(panel.min, restored.get(key) ?? panel.min),
      );
      const next = resizePanel(
        current,
        bounds(),
        index,
        target,
        KEY_THRESHOLD,
        locked,
      );
      if (isCollapsed(panel, next[index]!)) return false;
      return changeNow(next, change);
    };

    /**
     * Enter and a double-click on handle `index`: collapse or expand the
     * panel Enter takes; a double-click on a pair where neither can
     * collapse puts back the panel before at its default size (Resolved
     * questions 3).
     */
    const toggle = (index: number, domEvent: Event, isDoubleClick: boolean) => {
      const target = toggleTarget(bounds(), index);
      const locked = lockedHandles();
      if (target !== null) {
        const key = keys()[target]!;
        const change = changeOf('collapse', domEvent);
        return isCollapsed(bounds()[target]!, sizes()[target]!)
          ? expand(key, change, locked)
          : collapse(key, change, locked);
      }
      if (!isDoubleClick) return false;
      const initial = initialLayout(bounds())[index]!;
      return changeNow(
        resizePanel(sizes(), bounds(), index, initial, KEY_THRESHOLD, locked),
        changeOf('reset', domEvent),
      );
    };

    // Pointer drags (Pointer and touch).
    let session: Session | null = null;
    /** The handle a press landed on or beside, for `createDrag`. */
    let pressedKey: string | null = null;
    /** Whether it takes focus: of two that cross, the nearer does. */
    let isPressNearest = true;
    /** The handles as the page's presses and hovers find them. */
    const registrations = new Map<string, ResizeHandleRegistration>();
    const handleElement = (key: string) =>
      ctx.itemElement('handle', key) as HTMLElement | null;
    /** The drag's offset along the axis, toward the end. */
    const offsetOf = (detail: DragDetail, isReversed: boolean) =>
      props.orientation() === 'vertical'
        ? detail.offsetY
        : isReversed
          ? -detail.offsetX
          : detail.offsetX;

    const drag = createDrag(ctx, {
      element: () => (pressedKey === null ? null : handleElement(pressedKey)),
      // Disabling the handle dragged ends the drag as finished, as
      // disabling the splitter does (Disabled handles).
      isDisabled: () => isIdle() || isHandleLocked(session?.key ?? pressedKey),
      shouldCancelOnEscape: () => true,
      shouldFocus: () => isPressNearest,
      allowsKeyboard: () => false,
      onDragStart() {
        const key = pressedKey;
        const index = key === null ? -1 : indexOf(key);
        if (key === null || index === -1 || index >= keys().length - 1) {
          return false;
        }
        endKeys();
        pending.clear();
        session = {
          ...startMove(key),
          index,
          isReversed:
            props.orientation() === 'horizontal' && isRtl(handleElement(key)),
        };
        draggingKey.set(key);
        return undefined;
      },
      onDrag(detail) {
        const drag = session;
        const pixels = space.get();
        if (!drag || pixels <= 0) return;
        const delta = (offsetOf(detail, drag.isReversed) / pixels) * 100;
        const next = resizeAt(
          drag.start,
          bounds(),
          drag.index,
          delta,
          POINTER_THRESHOLD,
          lockedHandles(),
        );
        if (isSameLayout(next, drag.last)) return;
        drag.last = next;
        request(next, changeOf('drag', detail.event));
      },
      onDragEnd(detail) {
        const drag = session;
        session = null;
        if (draggingKey.get() === drag?.key) draggingKey.set(null);
        if (!drag) return;
        registrations.get(drag.key)?.release();
        const isMoved = !isSameLayout(sizes(), drag.start);
        // Escape and the window losing focus put the layout back. The
        // browser's `pointercancel`, disabling the splitter (Props) and a
        // stop end a drag as finished: its changes already reported the
        // layout it reached, so a consumer that saves on commit stays in
        // step, as with Slider and `createArea`.
        if (detail.cause === 'escape' || detail.cause === 'blur') {
          if (isMoved) request(drag.start, changeOf('drag', detail.event));
          return;
        }
        // The layout that took: a cancelled or refused change isn't one.
        commitEnd(drag, changeOf('drag', detail.event));
      },
    });

    // Keys (Keyboard): the definition's own, since a held key commits once.
    let pressing: (Move & { readonly code: string; event: Event }) | null =
      null;
    /** Commits what the keys moved, as the key is released or focus leaves. */
    const endKeys = (domEvent?: Event) => {
      const held = pressing;
      if (!held) return;
      pressing = null;
      if (draggingKey.get() === held.key && !drag.isDragging()) {
        draggingKey.set(null);
      }
      // The layout that took: a cancelled or refused change isn't one.
      commitEnd(held, changeOf('step', domEvent ?? held.event));
    };

    /** How far a key moves handle `index`, or `null` for a key it ignores. */
    const deltaOf = (index: number, keyEvent: KeyboardEvent): number | null => {
      const current = sizes();
      if (keyEvent.key === 'Home') return homeDelta(current, bounds(), index);
      if (keyEvent.key === 'End') return endDelta(current, bounds(), index);
      const step = keyEvent.shiftKey ? props.pageStep() : props.step();
      switch (keyEvent.key) {
        // In a vertical splitter too, where VoiceOver's "more" is Right
        // (#530). In a right-to-left page, Left grows the panel before.
        case 'ArrowRight':
        case 'ArrowLeft': {
          const isRight = keyEvent.key === 'ArrowRight';
          return isRight !== isRtl(handleElement(keys()[index]!))
            ? step
            : -step;
        }
        case 'ArrowDown':
        case 'ArrowUp': {
          const isDown = keyEvent.key === 'ArrowDown';
          if (props.orientation() === 'vertical') return isDown ? step : -step;
          // By the value in a right-to-left page, where VoiceOver's "more"
          // is Up (#530).
          if (!isMirrored.get()) return null;
          return isDown ? -step : step;
        }
        default:
          return null;
      }
    };

    const onHandleKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      // Alt, Control and Meta with a key belong to the browser and the
      // system, like Alt with Left Arrow going back (UI SDK). Only Shift
      // changes the step.
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      if (isIdle() || isHandleLocked(key) || drag.isDragging()) return;
      const index = indexOf(key);
      if (index === -1 || index >= keys().length - 1) return;
      if (keyEvent.key === 'Enter') {
        keyEvent.preventDefault();
        if (keyEvent.repeat) return;
        endKeys();
        toggle(index, keyEvent, false);
        return;
      }
      const delta = deltaOf(index, keyEvent);
      if (delta === null) return;
      keyEvent.preventDefault();
      // Another key, or the same one pressed again rather than held,
      // starts a move of its own.
      if (
        pressing &&
        (pressing.key !== key ||
          pressing.code !== keyEvent.key ||
          !keyEvent.repeat)
      ) {
        endKeys(keyEvent);
      }
      if (keyEvent.repeat && pressing) draggingKey.set(key);
      if (!pressing) pending.clear();
      pressing ??= { ...startMove(key), code: keyEvent.key, event: keyEvent };
      pressing.event = keyEvent;
      const next = resizeAt(
        sizes(),
        bounds(),
        index,
        delta,
        KEY_THRESHOLD,
        lockedHandles(),
      );
      if (isSameLayout(next, sizes())) return;
      pressing.last = next;
      request(next, changeOf('step', keyEvent));
    };

    const onHandleKeyUp = (key: string, keyEvent: KeyboardEvent) => {
      if (pressing?.key === key && pressing.code === keyEvent.key)
        endKeys(keyEvent);
    };
    ctx.watch(sizes, (now) => {
      for (const move of [session, pressing]) {
        if (move?.panels === panelList()) {
          move.isMoved = !isSameLayout(now, move.start);
        }
      }
    });
    // A drag and a held key end as finished when a panel comes or goes: their
    // handle may be gone, or be between two others (#630). Before the watches
    // that read the handles.
    ctx.watch(panelList, () => {
      drag.cancel();
      endKeys();
    });
    // Stopping commits what a held key moved, as it commits a drag, and so
    // does disabling the handle it moves.
    ctx.effect(() => () => endKeys());
    ctx.watch(
      () => isHandleLocked(pressing?.key ?? null),
      (isLocked) => {
        if (isLocked) endKeys();
      },
    );

    // Measuring the space (Space, in the module notes).
    let root: HTMLElement | null = null;
    let observer: ResizeObserver | null = null;
    const handles = new Set<HTMLElement>();

    /** The pixels left for the panels: the root's box less the handles. */
    const measure = (element: HTMLElement): number => {
      const view = element.ownerDocument.defaultView;
      if (!view) return 0;
      const isVertical = props.orientation() === 'vertical';
      const style = view.getComputedStyle(element);
      const box = element.getBoundingClientRect();
      let left = isVertical
        ? box.height -
          px(style.borderTopWidth) -
          px(style.borderBottomWidth) -
          px(style.paddingTop) -
          px(style.paddingBottom)
        : box.width -
          px(style.borderLeftWidth) -
          px(style.borderRightWidth) -
          px(style.paddingLeft) -
          px(style.paddingRight);
      let items = 0;
      for (const key of keys()) {
        if (ctx.itemElement('panel', key)) items++;
        const handle = handleElement(key);
        if (!handle) continue;
        items++;
        const own = view.getComputedStyle(handle);
        const rect = handle.getBoundingClientRect();
        left -= isVertical
          ? rect.height + px(own.marginTop) + px(own.marginBottom)
          : rect.width + px(own.marginLeft) + px(own.marginRight);
      }
      left -= px(isVertical ? style.rowGap : style.columnGap) * (items - 1);
      return Math.max(0, left);
    };

    /**
     * Takes a new space: a panel that keeps its size keeps its pixels, and
     * the layout fits the bounds there, reported with `resize`. The first
     * measure isn't a change.
     */
    const resize = () => {
      if (!root) return;
      const next = measure(root);
      // A root with no size is hidden (`display: none`, a closed tab), not
      // a space: it keeps the one it had, as UI SDK does, so pixel bounds
      // and collapsed panels hold while hidden, and a space that changed
      // meanwhile is a resize from that one once it shows again.
      if (next <= 0) return;
      const view = root.ownerDocument.defaultView;
      const rem =
        px(
          view?.getComputedStyle(root.ownerDocument.documentElement).fontSize ??
            '',
        ) || 16;
      const previous = space.get();
      if (Math.abs(next - previous) < 0.01 && rem === remSize.get()) return;
      ctx.batch(() => {
        const wasKnown = isKnown() && previous > 0;
        const before = sizes();
        space.set(next);
        remSize.set(rem);
        if (!wasKnown || session) return;
        const keeps = panels().map(
          (panel) => panel.shouldKeepSizeOnResize === true,
        );
        const target = fitLayout(
          keepPixels(before, keeps, previous, next),
          bounds(),
        );
        // Against what shows now too: a layout no one changed yet comes
        // from the space, so its pixel sizes would follow it unreported.
        if (!isSameLayout(target, before) || !isSameLayout(target, sizes())) {
          request(target, changeOf('resize'));
        }
      });
    };

    partEffect(ctx, 'root', (element) => {
      root = element;
      resize();
      const Observer = element.ownerDocument.defaultView?.ResizeObserver;
      if (Observer) {
        observer = new Observer(() => resize());
        observer.observe(element);
        for (const handle of handles) observer.observe(handle);
      }
      return () => {
        observer?.disconnect();
        observer = null;
        root = null;
      };
    });
    ctx.watch(props.orientation, () => ctx.afterFlush(resize));
    partEffect(
      ctx,
      'root',
      (element) => {
        const update = () => isMirrored.set(isRtl(element));
        update();
        const stop = watchDirection(element, update);
        return () => {
          stop();
          isMirrored.set(false);
        };
      },
      () => props.orientation() === 'horizontal',
    );

    // A panel came or went: the layout carried over is reported, or the one
    // saved for the new set of panels, which comes first (Saving the
    // layout). A splitter that had no panels starts from it unreported.
    ctx.watch(
      () => panelSet(),
      (_set, previous) => {
        const entry = savedEntry();
        if (entry && !props.layout.isControlled() && isKnown()) {
          if (previous !== '') {
            request(carryLayout(entry, keys(), bounds()), changeOf('resize'));
          }
          return;
        }
        const record = props.layout.get();
        if (typeof record !== 'object' || record === null || !isKnown()) {
          return;
        }
        const next = sizes();
        const recordKeys = Object.keys(record);
        if (
          recordKeys.length !== keys().length ||
          keys().some((key, index) => record[key] !== next[index])
        ) {
          request(next, changeOf('resize'));
        }
      },
    );

    ctx.itemEffect('handle', (_key, element) => {
      const handle = element as HTMLElement;
      handles.add(handle);
      observer?.observe(handle);
      return () => {
        handles.delete(handle);
        observer?.unobserve(handle);
      };
    });

    // Focus inside a panel that collapses to 0 would be lost to `inert`:
    // it moves to the handle beside it first (Focus).
    const hiddenKeys = () =>
      keys()
        .filter((_, index) => isHidden(index))
        .join('\n');
    ctx.watch(hiddenKeys, () => {
      const list = keys();
      list.forEach((key, index) => {
        if (!isHidden(index)) return;
        const panel = ctx.itemElement('panel', key) as HTMLElement | null;
        const active = panel?.ownerDocument.activeElement;
        if (!panel || !active || !panel.contains(active)) return;
        const beside = index < list.length - 1 ? key : list[index - 1];
        if (beside !== undefined) {
          handleElement(beside)?.focus({ preventScroll: true });
        }
      });
    });

    // Every item shows the layout, the drag and the focus, and a handle its
    // size in the page's language: a splitter has a few, so all of them are
    // written again.
    const itemState = ctx.memo(
      () =>
        [
          sizes(),
          bounds(),
          isKnown(),
          draggingKey.get(),
          focusedKey.get(),
          hoveredKey.get(),
          isMirrored.get(),
          focusWithin.isFocusVisible(),
          lockedHandles(),
          percent(),
        ] as const,
      (...state) => state,
    );
    ctx.watchItems(itemState);
    /**
     * A handle enabled again that still holds focus, as Firefox and WebKit
     * leave one whose `tabindex` goes, is focused once more: it gets no
     * `focusin`, and `focus()` on it does nothing. Focus is read in the
     * handle's own tree, so this holds in a shadow root.
     */
    const refocus = () => {
      if (isDisabled() || focusedKey.get() !== null) return;
      const key = keys().find((handleKey) => {
        const element = handleElement(handleKey);
        return (
          element !== null &&
          !isHandleLocked(handleKey) &&
          focusedElementIn(element) === element
        );
      });
      if (key !== undefined) focusedKey.set(key);
    };
    // Every handle and panel follows it, from a prop or a fieldset.
    // A disabled handle is neither hovered nor focused: React sends no
    // `focusout` for the blur its commit causes as it removes `tabindex`,
    // and Firefox and WebKit don't blur it at all.
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) {
        hoveredKey.set(null);
        focusedKey.set(null);
      } else {
        refocus();
      }
    });
    ctx.watchItems(isDisabled);
    // Nor is a handle disabled on its own.
    ctx.watch(
      () => isHandleLocked(hoveredKey.get()),
      (isLocked) => {
        if (isLocked) hoveredKey.set(null);
      },
    );
    ctx.watch(
      () => isHandleLocked(focusedKey.get()),
      (isLocked) => {
        if (isLocked) focusedKey.set(null);
      },
    );
    ctx.watch(lockedHandles, refocus);
    // A handle that unmounts under a resting pointer gets no pointerleave,
    // and one that unmounts with focus no focusout. One that has focus as it
    // attaches got its focusin before.
    ctx.itemEffect('handle', (key, element) => {
      if (focusedElementIn(element as Element) === element) refocus();
      return () => {
        if (hoveredKey.get() === key) hoveredKey.set(null);
        if (focusedKey.get() === key) focusedKey.set(null);
        // Nothing is left to drag.
        if (session?.key === key) drag.cancel();
      };
    });

    if (isDevelopmentMode) {
      // A handle without a name reads as "slider, 25%" (Anatomy).
      let hasWarned = false;
      ctx.itemEffect('handle', (key, element) => {
        const handle = element as HTMLElement;
        if (
          hasWarned ||
          handle.getAttribute('aria-label')?.trim() ||
          handle.getAttribute('aria-labelledby')?.trim()
        ) {
          return;
        }
        hasWarned = true;
        warn(
          `splitter: the handle "${key}" has no name, so it reads as ` +
            '"slider". Give it an aria-label or aria-labelledby, usually ' +
            'the name of the panel before it.',
        );
      });
    }

    /** Whether a person can move this handle now. */
    const isMovable = (key: string): boolean => {
      const index = indexOf(key);
      return (
        index !== -1 &&
        index < keys().length - 1 &&
        !isIdle() &&
        !isHandleLocked(key)
      );
    };
    const onDoubleClick = (key: string, mouseEvent: MouseEvent) => {
      if (!isMovable(key)) return;
      endKeys();
      toggle(indexOf(key), mouseEvent, true);
    };

    /**
     * The handle's cursor: at a limit, the way it can still go (The page's
     * cursor). One that can't go either way shows the ordinary one.
     */
    const cursorOf = (key: string): string => {
      const index = indexOf(key);
      // It divides nothing any more, and may still be hovered.
      if (index === -1 || index >= keys().length - 1) return '';
      const isVertical = props.orientation() === 'vertical';
      const size = sizes()[index]!;
      const { min, max } = handleBounds(
        sizes(),
        bounds(),
        index,
        lockedHandles(),
      );
      const isSmallest = size - min < LIMIT_TOLERANCE;
      const isLargest = max - size < LIMIT_TOLERANCE;
      if (isSmallest === isLargest) {
        return isVertical ? 'row-resize' : 'col-resize';
      }
      if (isVertical) return isSmallest ? 's-resize' : 'n-resize';
      return isSmallest !== isRtl(handleElement(key)) ? 'e-resize' : 'w-resize';
    };
    // Presses and hovers find a handle through the document: its hit area
    // is wider than it is, and may cross another splitter's (Hit area).
    ctx.itemEffect('handle', (key, element) => {
      const registration = bindResizeHandle({
        element: element as HTMLElement,
        container: () => partElement(ctx, 'root'),
        axis: () =>
          !isMovable(key)
            ? null
            : props.orientation() === 'vertical'
              ? 'y'
              : 'x',
        cursor: () => cursorOf(key),
        onPress(pointerEvent, isNearest) {
          pressedKey = key;
          isPressNearest = isNearest;
          drag.handlers.pointerdown?.(pointerEvent as never);
        },
        onDoubleClick: (mouseEvent) => onDoubleClick(key, mouseEvent),
        onHoverChange(isHovered) {
          if (isHovered) hoveredKey.set(key);
          else if (hoveredKey.get() === key) hoveredKey.set(null);
        },
      });
      registrations.set(key, registration);
      return () => {
        registrations.delete(key);
        registration.remove();
      };
    });
    ctx.watch(
      () => {
        const key = draggingKey.get() ?? hoveredKey.get();
        return key !== null && isMovable(key) ? cursorOf(key) : null;
      },
      () => {
        for (const registration of registrations.values()) {
          registration.refresh();
        }
      },
    );

    const handlerCache = new Map<string, DomHandlers>();
    const handleHandlers = (key: string): DomHandlers => {
      let handlers = handlerCache.get(key);
      if (handlers) return handlers;
      handlers = mergeHandlers({
        keydown: (keyEvent) => onHandleKeyDown(key, keyEvent),
        keyup: (keyEvent) => onHandleKeyUp(key, keyEvent),
        dblclick: (mouseEvent) => onDoubleClick(key, mouseEvent),
        focusin(focusEvent) {
          if (focusEvent.target === handleElement(key)) focusedKey.set(key);
        },
        focusout(focusEvent) {
          if (focusEvent.target !== handleElement(key)) return;
          if (focusedKey.get() === key) focusedKey.set(null);
          if (pressing?.key === key) endKeys(focusEvent);
        },
      });
      handlerCache.set(key, handlers);
      return handlers;
    };

    /**
     * Whether the layout given (`layout`, `defaultLayout`, or the one saved
     * before `defaultLayout`) sizes a panel.
     */
    const hasGivenSize = (key: string): boolean => {
      const record = isFollowingDefault()
        ? (savedEntry() ?? props.layout.get())
        : props.layout.get();
      return (
        typeof record === 'object' &&
        record !== null &&
        Object.prototype.hasOwnProperty.call(record, key) &&
        typeof record[key] === 'number' &&
        Number.isFinite(record[key])
      );
    };

    /**
     * Each panel's flex before the space is known (Styling tokens): its
     * share of the layout given, so the server renders a saved layout, or
     * without one its `defaultSize`.
     */
    const unknownFlex = (index: number): readonly [string, string, string] => {
      const list = panels();
      const panel = list[index]!;
      if (hasGivenSize(panel.key)) return [String(sizes()[index]!), '1', '0px'];
      const basis = basisOf(panel.defaultSize);
      if (basis !== undefined) return ['0', '0', basis];
      const given = list.filter(
        (each) =>
          each.defaultSize !== undefined && !isAbsolute(each.defaultSize),
      );
      const left = Math.max(
        0,
        100 -
          given.reduce((total, each) => total + Number(each.defaultSize), 0),
      );
      const others = list.filter((each) => each.defaultSize === undefined);
      const share = others.length > 0 ? left / others.length : 0;
      const grow =
        panel.defaultSize === undefined ? share : Number(panel.defaultSize);
      return [String(Number.isFinite(grow) ? grow : share), '1', '0px'];
    };

    return {
      keys,
      sizes,
      bounds,
      layout,
      collapsedKeys,
      isKnown,
      isHidden,
      isIdle,
      isDisabled,
      lockedHandles,
      isHandleLocked,
      indexOf,
      percent,
      isDragging: () => draggingKey.get() !== null,
      draggingKey: () => draggingKey.get(),
      focusedKey: () => focusedKey.get(),
      hoveredKey: () => hoveredKey.get(),
      isMirrored: () => isMirrored.get(),
      isFocusVisible: () =>
        focusWithin.isFocusWithin() && focusWithin.isFocusVisible(),
      base: () => ctx.ids.root,
      handleHandlers,
      /** The panels' direction, for `ROOT_BASE`. */
      rootStyle: () => ({
        [DIRECTION]: props.orientation() === 'vertical' ? 'column' : 'row',
      }),
      /** A panel's `flex`, for `PANEL_BASE`. */
      panelStyle: (index: number) => ({
        [FLEX]: (isKnown()
          ? [String(sizes()[index]!), '1', '0px']
          : unknownFlex(index)
        ).join(' '),
      }),
      /** Collapses a panel: the public action, reported with `action`. */
      collapse: (key: string): boolean =>
        collapse(String(key), changeOf('action')),
      /** Expands a panel: the public action, reported with `action`. */
      expand: (key: string): boolean => expand(String(key), changeOf('action')),
      /**
       * An agent's collapse, which acts for a person: it stops at the
       * disabled handles, as Enter does (Agent bridge).
       */
      agentCollapse: (key: string): boolean =>
        collapse(String(key), changeOf('action'), lockedHandles()),
      /** An agent's expand, stopping at the disabled handles. */
      agentExpand: (key: string): boolean =>
        expand(String(key), changeOf('action'), lockedHandles()),
      /**
       * Sets a whole layout by key, fitted to the bounds, committed with
       * `action`: the agent bridge's `setLayout`. Throws, changing nothing,
       * for a layout that leaves out a panel (as UI SDK refuses one), that
       * fitting would change, or that moves a disabled handle, since an
       * agent acts for a person (as UI SDK's `agentLocked`).
       */
      setLayout(value: unknown): boolean {
        if (
          typeof value !== 'object' ||
          value === null ||
          Array.isArray(value)
        ) {
          throw new Error(
            'setLayout takes each panel’s size in percent by key, like ' +
              `${JSON.stringify(toRecord(sizes().map(Math.round)))}.`,
          );
        }
        const asked = value as Readonly<Record<string, unknown>>;
        for (const [key, size] of Object.entries(asked)) {
          if (!keys().includes(key)) {
            throw new Error(
              `The splitter has no panel "${key}". Its panels are: ${keys().join(', ')}.`,
            );
          }
          if (typeof size !== 'number' || !Number.isFinite(size)) {
            throw new Error(
              `setLayout takes sizes as numbers, in percent, not ${JSON.stringify(size)} for "${key}".`,
            );
          }
        }
        const missing = keys().filter((key) => !(key in asked));
        if (missing.length > 0) {
          throw new Error(
            `setLayout takes every panel’s size, not only some: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing. ` +
              `The layout now: ${JSON.stringify(toRecord(sizes().map(Math.round)))}.`,
          );
        }
        const next = carryLayout(
          asked as Readonly<Record<string, number>>,
          keys(),
          bounds(),
        );
        // Refused before anything changes, so the agent can ask again.
        const fitted = toRecord(next.map((size) => Math.round(size * 10) / 10));
        if (
          Object.entries(asked).some(
            ([key, size]) => Math.abs(fitted[key]! - (size as number)) > 0.5,
          )
        ) {
          throw new Error(
            `setLayout can’t take ${JSON.stringify(asked)}; it fits to ${JSON.stringify(fitted)}: ` +
              'the layout adds up to 100 and each panel stays within its bounds.',
          );
        }
        const kept = keepLocked(sizes(), next, lockedHandles(), bounds(), 0.5);
        if (!kept) {
          const disabled = keys().filter((_, index) => lockedHandles()[index]);
          throw new Error(
            `setLayout can’t move a disabled handle: ${disabled.map((key) => `"${key}"`).join(', ')} ${disabled.length === 1 ? 'stays' : 'stay'} where ${disabled.length === 1 ? 'it is' : 'they are'}. ` +
              `The layout now: ${JSON.stringify(toRecord(sizes().map(Math.round)))}.`,
          );
        }
        return changeNow(kept, changeOf('action'));
      },
      /** The panels as agents see them: each one's key. */
      agentItems: (): AgentItem[] =>
        keys().map((key) => ({ value: key, label: key })),
    };
  },
  expose({ api }) {
    return {
      layout: api.layout(),
      collapsedKeys: api.collapsedKeys(),
      isDragging: api.isDragging(),
      isDisabled: api.isDisabled(),
    };
  },
  connect({ props, api }) {
    return {
      root: {
        attrs: {
          'data-orientation': props.orientation(),
          'data-disabled': flag(api.isDisabled()),
          'data-dragging': flag(api.isDragging()),
        },
        style: api.rootStyle(),
        baseStyle: ROOT_BASE,
      },
    };
  },
  connectItem({ props, api }, part, key) {
    const index = api.indexOf(key);
    const count = api.keys().length;
    const orientation = props.orientation();
    const isDisabled = api.isDisabled();
    const state = {
      'data-orientation': orientation,
      'data-disabled': flag(isDisabled),
      'data-dragging': flag(api.isDragging()),
    };
    if (part === 'panel') {
      // No panel with its key: left alone.
      if (index === -1) return { attrs: {} };
      const panel = api.bounds()[index]!;
      return {
        attrs: {
          id: itemId(api.base(), 'panel', key),
          inert: flag(api.isHidden(index)),
          'data-collapsed': flag(isCollapsed(panel, api.sizes()[index]!)),
          'data-collapsible': flag(panel.isCollapsible),
          ...state,
        },
        style: api.panelStyle(index),
        baseStyle: PANEL_BASE,
      };
    }
    // A handle sits between its panel and the next one.
    if (index === -1 || index >= count - 1) return { attrs: {} };
    const isKnown = api.isKnown();
    const sizes = api.sizes();
    const locked = api.lockedHandles();
    const range = isKnown
      ? handleBounds(sizes, api.bounds(), index, locked)
      : null;
    const isFocused = api.focusedKey() === key;
    // Disabled with the splitter, or on its own (Disabled handles).
    const isOff = isDisabled || locked[index] === true;
    const handle: DomPartProps = {
      attrs: {
        role: 'slider',
        // A slider needs a value, so none until the layout is known (ARIA
        // and state attributes per state).
        tabindex: isOff || !isKnown ? undefined : '0',
        // WebKit turns VoiceOver's "more" into Arrow Up for a slider that says
        // it is vertical, and into Arrow Right for any other (#530). Up would
        // make the panel before smaller in a vertical splitter, which doesn't
        // say so, and Right in a right-to-left page, where a horizontal one
        // says vertical.
        'aria-orientation':
          orientation === 'vertical'
            ? undefined
            : api.isMirrored()
              ? 'vertical'
              : orientation,
        'aria-controls': itemId(api.base(), 'panel', key),
        'aria-valuenow': range ? String(Math.round(sizes[index]!)) : undefined,
        'aria-valuemin': range ? String(Math.round(range.min)) : undefined,
        'aria-valuemax': range ? String(Math.round(range.max)) : undefined,
        // Without it VoiceOver reads how far the value is between its bounds
        // (#478).
        'aria-valuetext': range
          ? api.percent().format(Math.round(sizes[index]!) / 100)
          : undefined,
        'aria-disabled': isOff ? 'true' : undefined,
        ...state,
        'data-disabled': flag(isOff),
        'data-dragging': flag(api.draggingKey() === key),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isFocusVisible()),
        'data-hovered': flag(!isOff && api.hoveredKey() === key),
      },
      baseStyle: HANDLE_BASE,
      on: api.handleHandlers(key),
    };
    return handle as PartProps;
  },
  // The agent bridge's resizable (agent bridge spec, Components): the
  // layout by key and the collapsed panels; each action commits once.
  agent: {
    kind: 'resizable',
    state: {
      layout: (state) => state.layout,
      collapsed: (state) => state.collapsedKeys,
    },
    actions: {
      setLayout: { run: (api, [layout]) => api.setLayout(layout) },
      // An agent acts for a person, so its moves stop at the disabled
      // handles (Agent bridge).
      collapse: {
        args: ['item'],
        run: (api, [key]) => api.agentCollapse(String(key)),
      },
      expand: {
        args: ['item'],
        run: (api, [key]) => api.agentExpand(String(key)),
      },
    },
    items: (api) => api.agentItems(),
  },
});
