/**
 * Splitter conformance, from the spec approved by @tenphi on 2026-12-06
 * (`packages/core/src/components/splitter/spec.md`): panels and handles as
 * item parts keyed by `data-key`, each handle a `separator` for the panel
 * before it; the inline layout styles and the consumer's inline values they
 * yield to; the keyboard map in both orientations and right to left, a held
 * key's single commit; pointer drags from where the handle was pressed, the
 * collapse threshold, the cascade past a panel at its minimum, Escape, touch
 * and double-clicks; `inert` on a panel collapsed to 0 with focus moved out;
 * the `collapse` and `expand` actions; `layoutChange` and `layoutCommit`;
 * pixel sizes and `shouldKeepSizeOnResize` as the space changes; public
 * state, render counts, the warning for an unnamed handle and spoken
 * output.
 *
 * Phase 11. Every scenario is skipped until the implementation raises the
 * adapters to phase 11.
 *
 * Phase 30, the first step of the spec's changes of 2026-12-08 (owner,
 * #362): saving the layout under `storageKey`, in `localStorage` or a
 * storage of the scenario's own (an entry per set of panels, on each
 * commit, rounded to three decimals, after a controlled layout and before
 * `defaultLayout`, fitted to the bounds, with text that isn't a layout and
 * a storage that throws read as nothing saved); and handles disabled one by
 * one (`disabledHandleKeys`): marked alone, out of the tab order, taking no
 * input, stopping the other handles' keys, drags and Enter and an agent's
 * actions but not the app's, ending a drag, and read as disabled.
 *
 * Phase 31, the second step (owner, 2026-12-08, #362): a hit area around
 * a thin handle, 10px across for a mouse and 24 for a touch, where a press
 * drags the handle, focuses it and clicks nothing beneath, and a hover
 * marks it; what it leaves alone (a press the page prevented, another
 * button, a popover over it, a disabled handle or splitter, a handle as
 * wide already); handles that cross, which one press drags together, and
 * two of one orientation, which it doesn't; and the page's cursor while a
 * handle is hovered or dragged, at a limit, right to left and vertical,
 * under any cursor the consumer sets.
 *
 * Every scenario passes `panels`, which React needs and the element then
 * takes as set; reading panels from markup is the element's own test.
 *
 * Geometry: a horizontal splitter is 400px of panels plus 2px per handle,
 * so a percent is 4px. A drag moves the pointer to a mark: an element of
 * the template, `pointer-events: none`, whose center sits at the mark's
 * pixel along the axis, counted from the root's start edge. A spot is a
 * mark in two dimensions, `[x, y]` from the root's top left corner.
 */

import { createAgent } from '@uniaria/core/agent';
import type { ActResult, Agent, AgentComponent } from '@uniaria/core/agent';
import type { ValueStorage } from '@uniaria/core/preferences';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  PointerInput,
  TemplateNode,
} from '@uniaria/testing';
import { expect, vi } from 'vitest';

import type {
  SplitterLayout,
  SplitterPanel,
  SplitterProps,
  SplitterState,
} from './types';

type MountedSplitter = Mounted<SplitterProps, SplitterState>;

const PHASE = { phase: 11 } as const;
const TOUCH = { phase: 11, needs: ['touch'] } as const;
/** Saved layouts and disabled handles (owner, 2026-12-08, #362). */
const PHASE_30 = { phase: 30 } as const;
/**
 * The hit area, handles that cross and the page's cursor (owner,
 * 2026-12-08, #362).
 */
const PHASE_31 = { phase: 31 } as const;
const TOUCH_31 = { phase: 31, needs: ['touch'] } as const;

const EVENTS = ['layoutChange', 'layoutCommit'];

/** Two panels without sizes: 50 and 50. */
const TWO: readonly SplitterPanel[] = [{ key: 'files' }, { key: 'editor' }];

/** The spec's spoken-output example: Files at 25, from 10 to 60. */
const BOUNDED: readonly SplitterPanel[] = [
  { key: 'files', defaultSize: 25, minSize: 10, maxSize: 60 },
  { key: 'editor' },
];

/** Files collapses to 0 below its minimum of 20. */
const COLLAPSIBLE: readonly SplitterPanel[] = [
  { key: 'files', minSize: 20, isCollapsible: true },
  { key: 'editor' },
];

/** Three panels at 25, 50 and 25, each with a minimum. */
const THREE: readonly SplitterPanel[] = [
  { key: 'files', defaultSize: 25, minSize: 10 },
  { key: 'editor', defaultSize: 50, minSize: 30 },
  { key: 'preview', defaultSize: 25, minSize: 10 },
];

/**
 * Files, collapsed at 0, needs 20 to open, which Editor at its minimum of
 * 30 can't give: only Preview, past Editor's handle, can.
 */
const SQUEEZED: readonly SplitterPanel[] = [
  { key: 'files', minSize: 20, isCollapsible: true },
  { key: 'editor', minSize: 30 },
  { key: 'preview' },
];

const STYLE = h(
  'style',
  null,
  '.sp-root { position: relative; box-sizing: border-box; width: 402px;' +
    ' height: 120px; margin: 0; padding: 0; border: 0; font: 12px/1 sans-serif }' +
    ' .sp-root.sp-3 { width: 404px }' +
    ' .sp-root.sp-v { width: 120px; height: 402px }' +
    ' .sp-root.sp-v.sp-3 { height: 404px }' +
    ' .sp-root.sp-inner.sp-v { position: absolute; top: 0; left: 202px;' +
    ' width: 200px; height: 102px }' +
    ' .sp-panel { overflow: hidden; margin: 0; padding: 0; border: 0 }' +
    ' .sp-handle { flex: none; box-sizing: border-box; width: 2px;' +
    ' margin: 0; padding: 0; border: 0; background: #888 }' +
    ' .sp-v > .sp-handle { width: auto; height: 2px }' +
    ' .sp-ruler { position: absolute; inset: 0; pointer-events: none }' +
    ' .sp-mark { position: absolute; top: 0; left: 0; width: 2px; height: 2px }',
);

type Attrs = Readonly<Record<string, string>>;

const title = (key: string) => key[0]!.toUpperCase() + key.slice(1);

interface SplitterOptions {
  /** The panels' keys, in order; a handle sits between each pair. */
  readonly keys?: readonly string[];
  readonly isVertical?: boolean;
  /** Attributes on the root part. */
  readonly root?: Attrs;
  /** Attributes on a panel, by key. */
  readonly panel?: Readonly<Record<string, Attrs>>;
  /** Attributes on a handle, by the key of the panel before it. */
  readonly handle?: Readonly<Record<string, Attrs>>;
  /** A panel's content, by key; its title by default. */
  readonly content?: Readonly<Record<string, readonly TemplateNode[]>>;
  /** Handles named with `aria-label`, the title of the panel before; true. */
  readonly isNamed?: boolean;
  /** Where along the axis the marks a drag moves to are, in pixels. */
  readonly marks?: readonly number[];
  /** Marks in two dimensions, `[x, y]` in pixels from the top left corner. */
  readonly spots?: readonly (readonly [number, number])[];
  /** Text fields before and after, for Tab. */
  readonly isBetween?: boolean;
}

/**
 * A splitter as the spec's adapter surface writes it: a root around panel,
 * handle, panel, …, each handle keyed by the panel before it.
 */
function splitter({
  keys = ['files', 'editor'],
  isVertical = false,
  root = {},
  panel = {},
  handle = {},
  content = {},
  isNamed = true,
  marks = [],
  spots = [],
  isBetween = false,
}: SplitterOptions = {}): TemplateNode[] {
  const children: TemplateNode[] = [];
  keys.forEach((key, index) => {
    children.push(
      h(
        'div',
        { part: 'panel', 'data-key': key, class: 'sp-panel', ...panel[key] },
        ...(content[key] ?? [title(key)]),
      ),
    );
    if (index === keys.length - 1) return;
    children.push(
      h('div', {
        part: 'handle',
        'data-key': key,
        class: 'sp-handle',
        ...(isNamed ? { 'aria-label': title(key) } : {}),
        ...handle[key],
      }),
    );
  });
  if (marks.length > 0 || spots.length > 0) {
    children.push(
      h(
        'div',
        { class: 'sp-ruler', 'aria-hidden': 'true' },
        ...marks.map((mark) =>
          h('div', {
            id: `mark-${mark}`,
            class: 'sp-mark',
            style: `${isVertical ? 'top' : 'left'}: ${mark - 1}px`,
          }),
        ),
        ...spots.map(([x, y]) =>
          h('div', {
            id: `spot-${x}-${y}`,
            class: 'sp-mark',
            style: `left: ${x - 1}px; top: ${y - 1}px`,
          }),
        ),
      ),
    );
  }
  const node = h(
    'div',
    {
      part: 'root',
      class: `sp-root sp-${keys.length}${isVertical ? ' sp-v' : ''}`,
      ...root,
    },
    ...children,
  );
  return isBetween
    ? [
        STYLE,
        h('input', { id: 'before', 'aria-label': 'Before' }),
        node,
        h('input', { id: 'after', 'aria-label': 'After' }),
      ]
    : [STYLE, node];
}

function byId(mounted: MountedSplitter, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`No #${id}.`);
  return element;
}

function activeElement(mounted: MountedSplitter): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

function itemPart(
  mounted: MountedSplitter,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector('splitter', part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const panel = (mounted: MountedSplitter, key: string) =>
  itemPart(mounted, 'panel', key);
const handle = (mounted: MountedSplitter, key: string) =>
  itemPart(mounted, 'handle', key);
const mark = (mounted: MountedSplitter, at: number) =>
  byId(mounted, `mark-${at}`);
const spot = (mounted: MountedSplitter, x: number, y: number) =>
  byId(mounted, `spot-${x}-${y}`);

/** The cursor the page shows outside the splitter: its container's. */
function pageCursor(mounted: MountedSplitter): string {
  return getComputedStyle(mounted.container).cursor;
}

/**
 * Waits two frames, before checking that a hover changed nothing: a hover
 * beside a handle may be read once a frame.
 */
function frames(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

/** The details of every recorded event of one name, in order. */
function details(mounted: MountedSplitter, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

const changes = (mounted: MountedSplitter) => details(mounted, 'layoutChange');
const commits = (mounted: MountedSplitter) => details(mounted, 'layoutCommit');

/** A layout, to half a percent: drags divide pixels by the space. */
function expectLayout(
  actual: unknown,
  expected: SplitterLayout,
  message = 'layout',
): void {
  const layout = actual as SplitterLayout;
  expect(Object.keys(layout).sort(), message).toEqual(
    Object.keys(expected).sort(),
  );
  for (const [key, size] of Object.entries(expected)) {
    expect(layout[key], `${message}: ${key}`).toBeCloseTo(size, 0);
  }
}

/** Each layout in a list of recorded ones. */
function expectLayouts(
  actual: readonly unknown[],
  expected: readonly SplitterLayout[],
  message = 'layouts',
): void {
  expect(actual.length, `${message}: count`).toBe(expected.length);
  expected.forEach((layout, index) =>
    expectLayout(actual[index], layout, `${message} ${index}`),
  );
}

/** A handle's `aria-valuenow`, `aria-valuemin` and `aria-valuemax`. */
function values(element: HTMLElement): (string | null)[] {
  return ['aria-valuenow', 'aria-valuemin', 'aria-valuemax'].map((name) =>
    element.getAttribute(name),
  );
}

/** The panel's inline `flex-grow`, the size the binder wrote. */
function grow(element: HTMLElement): number {
  return parseFloat(element.style.flexGrow);
}

/** Presses `key` with Shift held. */
async function shifted(keyboard: KeyboardInput, key: string): Promise<void> {
  await keyboard.down('Shift');
  await keyboard.press(key);
  await keyboard.up('Shift');
}

/**
 * Records whether each keydown was prevented once the page has seen it,
 * until `stop()`.
 */
function watchKeys(mounted: MountedSplitter): {
  readonly prevented: Record<string, boolean>;
  stop(): void;
} {
  const prevented: Record<string, boolean> = {};
  const document = mounted.container.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented[event.key] = event.defaultPrevented;
  };
  document.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => document.removeEventListener('keydown', onKeyDown),
  };
}

/**
 * Two real clicks, then the `dblclick` they stand for: the input commands
 * press with a click count of 1, so a browser never sends one itself.
 */
async function doubleClick(
  pointer: PointerInput,
  element: HTMLElement,
): Promise<void> {
  await pointer.click(element);
  await pointer.click(element);
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new MouseEvent('dblclick', {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail: 2,
      button: 0,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

/** The key the scenarios save under in a storage of their own. */
const KEY = 'editor-layout';

/** What a storage holds under `KEY`: an entry per set of panels. */
type SavedLayouts = Record<string, Record<string, number>>;

/**
 * A storage of the scenario's own, in memory, holding `saved` under `KEY`
 * (as JSON, unless it is text already), and recording the key of each
 * write.
 */
function memoryStorage(saved?: SavedLayouts | string): {
  readonly storage: ValueStorage;
  readonly writes: string[];
  /** What is saved under `KEY` now, parsed, or as it is if it isn't JSON. */
  saved(): SavedLayouts | string | undefined;
} {
  const texts = new Map<string, string>();
  if (saved !== undefined) {
    texts.set(KEY, typeof saved === 'string' ? saved : JSON.stringify(saved));
  }
  const writes: string[] = [];
  return {
    storage: {
      get: (key) => texts.get(key) ?? null,
      set: (key, value) => {
        texts.set(key, value);
        writes.push(key);
        return true;
      },
      remove: (key) => {
        texts.delete(key);
        return true;
      },
    },
    writes,
    saved: () => {
      const text = texts.get(KEY);
      if (text === undefined) return undefined;
      try {
        return JSON.parse(text) as SavedLayouts;
      } catch {
        return text;
      }
    },
  };
}

/** A `localStorage` key no other run uses. */
function localKey(): string {
  return `uniaria-splitter-${Math.random().toString(36).slice(2)}`;
}

/** What `localStorage` holds under `key`, parsed. */
function savedLocally(key: string): unknown {
  const text = globalThis.localStorage.getItem(key);
  return text === null ? null : JSON.parse(text);
}

/** The page's one splitter, as an agent sees it. */
function agentSplitter(agent: Agent): AgentComponent {
  const found = agent
    .snapshot()
    .filter((entry) => entry.component === 'resizable' && !entry.offPage);
  expect(found).toHaveLength(1);
  return found[0]!;
}

/** Runs one agent action on the page's one splitter. */
async function agentAct(
  action: string,
  ...args: unknown[]
): Promise<ActResult> {
  const agent = createAgent();
  const { ref } = agentSplitter(agent);
  return agent.act({ steps: [{ ref, action, args }] });
}

export const splitterConformance = defineConformance<
  SplitterProps,
  SplitterState
>('splitter', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'each handle is a separator for the panel before it, with its value and bounds',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED },
        });
        const files = panel(mounted, 'files');
        const separator = handle(mounted, 'files');
        expect(separator.getAttribute('role')).toBe('separator');
        expect(separator.getAttribute('tabindex')).toBe('0');
        expect(separator.getAttribute('aria-orientation')).toBe('vertical');
        expect(files.id).toMatch(/-panel-files$/);
        expect(separator.getAttribute('aria-controls')).toBe(files.id);
        expect(values(separator)).toEqual(['25', '10', '60']);
        expect(separator.getAttribute('aria-disabled')).not.toBe('true');
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          ...mounted.parts('handle'),
        ]) {
          expect(element.getAttribute('data-orientation')).toBe('horizontal');
          for (const name of ['data-disabled', 'data-dragging']) {
            expect(element.hasAttribute(name), name).toBe(false);
          }
        }
        for (const name of [
          'data-hovered',
          'data-focused',
          'data-focus-visible',
        ]) {
          expect(separator.hasAttribute(name), name).toBe(false);
        }
        for (const element of mounted.parts('panel')) {
          for (const name of ['data-collapsed', 'data-collapsible', 'inert']) {
            expect(element.hasAttribute(name), name).toBe(false);
          }
        }
        expectLayout(mounted.state().layout, { files: 25, editor: 75 });
        expect(mounted.state().collapsedKeys).toEqual([]);
        expect(mounted.state().isDragging).toBe(false);
        expect(mounted.state().isDisabled).toBe(false);
      },
      PHASE,
    );

    scenario(
      'with three panels each handle controls the panel before it, bounded by the panels on both sides',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: { panels: THREE },
        });
        expect(mounted.parts('handle')).toHaveLength(2);
        const first = handle(mounted, 'files');
        const second = handle(mounted, 'editor');
        expect(first.getAttribute('aria-controls')).toBe(
          panel(mounted, 'files').id,
        );
        expect(second.getAttribute('aria-controls')).toBe(
          panel(mounted, 'editor').id,
        );
        // Files grows until Editor and Preview are at their minimums.
        expect(values(first)).toEqual(['25', '10', '60']);
        // Editor shrinks to its minimum and grows until Preview is at its.
        expect(values(second)).toEqual(['50', '30', '65']);
      },
      PHASE,
    );

    scenario(
      'writes the layout inline: flex on the root, each panel’s share, no minimum from content, and touch-action on the handles',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED },
        });
        const root = mounted.part();
        expect(root.style.display).toBe('flex');
        expect(root.style.flexDirection).toBe('row');
        for (const [key, size] of [
          ['files', 25],
          ['editor', 75],
        ] as const) {
          const element = panel(mounted, key);
          expect(grow(element), key).toBeCloseTo(size, 3);
          expect(element.style.flexShrink, key).toBe('1');
          expect(element.style.flexBasis, key).toBe('0px');
          expect(element.style.minWidth, key).toBe('0px');
          expect(element.style.minHeight, key).toBe('0px');
        }
        expect(handle(mounted, 'files').style.touchAction).toBe('none');
        expect(
          panel(mounted, 'files').getBoundingClientRect().width,
        ).toBeCloseTo(100, 0);
        expect(
          panel(mounted, 'editor').getBoundingClientRect().width,
        ).toBeCloseTo(300, 0);
      },
      PHASE,
    );

    scenario(
      'vertical: the handle is a horizontal separator and the panels stack',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true }),
          props: { panels: BOUNDED, orientation: 'vertical' },
        });
        expect(handle(mounted, 'files').getAttribute('aria-orientation')).toBe(
          'horizontal',
        );
        expect(mounted.part().style.flexDirection).toBe('column');
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          ...mounted.parts('handle'),
        ]) {
          expect(element.getAttribute('data-orientation')).toBe('vertical');
        }
        expect(
          panel(mounted, 'files').getBoundingClientRect().height,
        ).toBeCloseTo(100, 0);
      },
      PHASE,
    );

    scenario(
      'keeps the inline values the consumer sets, and writes the rest',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({
            root: { style: 'display: inline-flex' },
            panel: {
              files: { style: 'min-width: 40px' },
              editor: { style: 'flex: 1 1 0px' },
            },
            handle: { files: { style: 'touch-action: pan-y' } },
          }),
          props: { panels: TWO },
        });
        const root = mounted.part();
        const files = panel(mounted, 'files');
        const editor = panel(mounted, 'editor');
        const separator = handle(mounted, 'files');
        expect(root.style.display).toBe('inline-flex');
        expect(root.style.flexDirection).toBe('row');
        expect(files.style.minWidth).toBe('40px');
        expect(files.style.minHeight).toBe('0px');
        expect(grow(files)).toBe(50);
        expect(editor.style.flex).toBe('1 1 0px');
        expect(editor.style.minWidth).toBe('0px');
        expect(separator.style.touchAction).toBe('pan-y');
      },
      PHASE,
    );

    scenario(
      'the consumer’s inline values stay as the layout changes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({
            panel: { editor: { style: 'flex: 1 1 0px' } },
          }),
          props: { panels: TWO },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        expect(grow(panel(mounted, 'files'))).toBe(51);
        expect(panel(mounted, 'editor').style.flex).toBe('1 1 0px');
      },
      PHASE,
    );

    scenario(
      'a panel that can collapse is marked data-collapsible',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE },
        });
        expect(panel(mounted, 'files').hasAttribute('data-collapsible')).toBe(
          true,
        );
        expect(panel(mounted, 'editor').hasAttribute('data-collapsible')).toBe(
          false,
        );
      },
      PHASE,
    );
  });

  group('layout', () => {
    scenario(
      'panels without a size share what the others leave, and nothing is reported',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: {
            panels: [
              { key: 'files', defaultSize: 30 },
              { key: 'editor' },
              { key: 'preview', defaultSize: 20 },
            ],
          },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, {
          files: 30,
          editor: 50,
          preview: 20,
        });
        expect(grow(panel(mounted, 'editor'))).toBeCloseTo(50, 3);
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'defaultLayout seeds the layout, kept inside the bounds, without reporting',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED, defaultLayout: { files: 80, editor: 20 } },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(handle(mounted, 'files'))[0]).toBe('60');
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a controlled layout follows props, and a key only requests a change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO, layout: { files: 50, editor: 50 } },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expectLayouts(changes(mounted), [{ files: 51, editor: 49 }]);
        expect(values(handle(mounted, 'files'))[0]).toBe('50');
        expect(grow(panel(mounted, 'files'))).toBe(50);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });

        await mounted.setProps({ layout: { files: 70, editor: 30 } });
        expect(values(handle(mounted, 'files'))[0]).toBe('70');
        expect(grow(panel(mounted, 'files'))).toBe(70);
        expectLayout(mounted.state().layout, { files: 70, editor: 30 });
        expect(changes(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'a controlled layout outside the bounds is shown as it would be kept, and not reported',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED, layout: { files: 80, editor: 20 } },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(handle(mounted, 'files'))[0]).toBe('60');
        expect(grow(panel(mounted, 'files'))).toBeCloseTo(60, 3);
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a panel with shouldKeepSizeOnResize keeps its pixels when the space changes, without a commit',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: [
              {
                key: 'files',
                defaultSize: '100px',
                shouldKeepSizeOnResize: true,
              },
              { key: 'editor' },
            ],
          },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 25, editor: 75 });
        mounted.part().style.width = '802px';
        await expect
          .poll(() => mounted.state().layout.files)
          .toBeCloseTo(12.5, 0);
        expectLayout(mounted.state().layout, { files: 12.5, editor: 87.5 });
        expect(
          panel(mounted, 'files').getBoundingClientRect().width,
        ).toBeCloseTo(100, 0);
        expect(changes(mounted).length).toBeGreaterThan(0);
        expectLayout(changes(mounted).at(-1), { files: 12.5, editor: 87.5 });
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'otherwise a panel keeps its share as the space changes, inside its pixel bounds',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: [
              { key: 'files', defaultSize: 30, minSize: '120px' },
              { key: 'editor' },
            ],
          },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 30, editor: 70 });
        // 120px of 300 is 40 percent.
        mounted.part().style.width = '302px';
        await expect
          .poll(() => mounted.state().layout.files)
          .toBeCloseTo(40, 0);
        expectLayout(changes(mounted).at(-1), { files: 40, editor: 60 });
        expect(values(handle(mounted, 'files'))[1]).toBe('40');
        // 120px of 800 is 15 percent: Files keeps its 40.
        mounted.part().style.width = '802px';
        await expect.poll(() => values(handle(mounted, 'files'))[1]).toBe('15');
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'the arrows along the axis move the handle a step; the other arrows do nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        separator.focus();
        const keys = watchKeys(mounted);
        try {
          await keyboard.press('ArrowRight');
          expectLayout(mounted.state().layout, { files: 51, editor: 49 });
          expect(values(separator)[0]).toBe('51');
          expect(grow(panel(mounted, 'files'))).toBe(51);
          await keyboard.press('ArrowLeft');
          await keyboard.press('ArrowLeft');
          expectLayout(mounted.state().layout, { files: 49, editor: 51 });
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowDown');
          expectLayout(mounted.state().layout, { files: 49, editor: 51 });
          expect(keys.prevented).toEqual({
            ArrowRight: true,
            ArrowLeft: true,
            ArrowUp: false,
            ArrowDown: false,
          });
        } finally {
          keys.stop();
        }
        expectLayouts(changes(mounted), [
          { files: 51, editor: 49 },
          { files: 50, editor: 50 },
          { files: 49, editor: 51 },
        ]);
        expectLayouts(commits(mounted), [
          { files: 51, editor: 49 },
          { files: 50, editor: 50 },
          { files: 49, editor: 51 },
        ]);
      },
      PHASE,
    );

    scenario(
      'vertical: Down and Up move the handle; Left and Right do nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true }),
          props: { panels: TWO, orientation: 'vertical' },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowDown');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        await keyboard.press('ArrowUp');
        await keyboard.press('ArrowUp');
        expectLayout(mounted.state().layout, { files: 49, editor: 51 });
      },
      PHASE,
    );

    scenario(
      'right to left: Left grows the panel before',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ root: { dir: 'rtl' } }),
          props: { panels: TWO },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 49, editor: 51 });
      },
      PHASE,
    );

    scenario(
      'Shift with an arrow takes pageStep; step sets an arrow’s move',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO, step: 5, pageStep: 20 },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 55, editor: 45 });
        await shifted(keyboard, 'ArrowRight');
        expectLayout(mounted.state().layout, { files: 75, editor: 25 });
        await shifted(keyboard, 'ArrowLeft');
        expectLayout(mounted.state().layout, { files: 55, editor: 45 });
      },
      PHASE,
    );

    scenario(
      'Shift with an arrow takes 10 by default',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
        });
        handle(mounted, 'files').focus();
        await shifted(keyboard, 'ArrowLeft');
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
      },
      PHASE,
    );

    scenario(
      'Home and End take the panel before to its smallest and its largest',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED },
        });
        const separator = handle(mounted, 'files');
        separator.focus();
        await keyboard.press('Home');
        expectLayout(mounted.state().layout, { files: 10, editor: 90 });
        expect(values(separator)).toEqual(['10', '10', '60']);
        await keyboard.press('End');
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(separator)).toEqual(['60', '10', '60']);
      },
      PHASE,
    );

    scenario(
      'Home collapses a panel that can; a step out of collapsed opens it at its minimum, and a step past the minimum collapses it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE },
        });
        const separator = handle(mounted, 'files');
        separator.focus();
        await keyboard.press('Home');
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(panel(mounted, 'files').hasAttribute('data-collapsed')).toBe(
          true,
        );
        expect(values(separator)).toEqual(['0', '0', '100']);
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 20, editor: 80 });
        expect(panel(mounted, 'files').hasAttribute('data-collapsed')).toBe(
          false,
        );
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
      },
      PHASE,
    );

    scenario(
      'a panel at its minimum passes the rest of a move to the next one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: { panels: THREE },
        });
        handle(mounted, 'files').focus();
        await shifted(keyboard, 'ArrowRight');
        await shifted(keyboard, 'ArrowRight');
        await shifted(keyboard, 'ArrowRight');
        expectLayout(mounted.state().layout, {
          files: 55,
          editor: 30,
          preview: 15,
        });
        await keyboard.press('End');
        expectLayout(mounted.state().layout, {
          files: 60,
          editor: 30,
          preview: 10,
        });
      },
      PHASE,
    );

    scenario(
      'Enter collapses the panel before, and puts it back at its size',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: COLLAPSIBLE,
            defaultLayout: { files: 40, editor: 60 },
          },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(mounted.state().collapsedKeys).toEqual(['files']);
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        expect(mounted.state().collapsedKeys).toEqual([]);
        expectLayouts(commits(mounted), [
          { files: 0, editor: 100 },
          { files: 40, editor: 60 },
        ]);
      },
      PHASE,
    );

    scenario(
      'Enter collapses the panel after when only it can collapse',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: [
              { key: 'files' },
              { key: 'editor', minSize: 20, isCollapsible: true },
            ],
          },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 100, editor: 0 });
        expect(mounted.state().collapsedKeys).toEqual(['editor']);
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
      },
      PHASE,
    );

    scenario(
      'Enter does nothing when neither panel can collapse',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a held key reports each repeat and commits once, when it is released',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.down('ArrowRight');
        await keyboard.down('ArrowRight');
        await keyboard.down('ArrowRight');
        expectLayouts(changes(mounted), [
          { files: 51, editor: 49 },
          { files: 52, editor: 48 },
          { files: 53, editor: 47 },
        ]);
        expect(commits(mounted)).toEqual([]);
        expect(mounted.state().isDragging).toBe(true);
        await keyboard.up('ArrowRight');
        expectLayouts(commits(mounted), [{ files: 53, editor: 47 }]);
        expect(mounted.state().isDragging).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a held key commits once when focus leaves',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ isBetween: true }),
          props: { panels: TWO },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.down('ArrowRight');
        expect(commits(mounted)).toEqual([]);
        byId(mounted, 'after').focus();
        expectLayouts(commits(mounted), [{ files: 51, editor: 49 }]);
        await keyboard.up('ArrowRight');
        expect(commits(mounted)).toHaveLength(1);
      },
      PHASE,
    );
  });

  group('pointer', () => {
    scenario(
      'a drag moves the handle with the pointer from where it was pressed, reporting each move and committing once',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 161] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(separator)[0]).toBe('60');
        expect(grow(panel(mounted, 'files'))).toBeCloseTo(60, 0);
        expect(mounted.state().isDragging).toBe(true);
        await pointer.move(mark(mounted, 161));
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        expect(commits(mounted)).toEqual([]);
        await pointer.up();
        expect(mounted.state().isDragging).toBe(false);
        expect(changes(mounted).length).toBeGreaterThanOrEqual(2);
        expectLayout(changes(mounted).at(-1), { files: 40, editor: 60 });
        expectLayouts(commits(mounted), [{ files: 40, editor: 60 }]);
        expect(
          panel(mounted, 'files').getBoundingClientRect().width,
        ).toBeCloseTo(160, 0);
      },
      PHASE,
    );

    scenario(
      'while a handle is dragged the root, the panels and that handle are marked data-dragging',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            marks: [201],
          }),
          props: { panels: THREE },
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 201));
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          handle(mounted, 'files'),
        ]) {
          expect(element.hasAttribute('data-dragging')).toBe(true);
        }
        expect(handle(mounted, 'editor').hasAttribute('data-dragging')).toBe(
          false,
        );
        await pointer.up();
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          ...mounted.parts('handle'),
        ]) {
          expect(element.hasAttribute('data-dragging')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'a drag pushes past a panel at its minimum to the next one',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            marks: [201],
          }),
          props: { panels: THREE },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 201));
        await pointer.up();
        expectLayout(mounted.state().layout, {
          files: 50,
          editor: 30,
          preview: 20,
        });
        expectLayouts(commits(mounted), [
          { files: 50, editor: 30, preview: 20 },
        ]);
      },
      PHASE,
    );

    scenario(
      'a panel that can’t collapse stops at its bounds, and the handle waits for the pointer to come back',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [21, 81, 341, 201] }),
          props: { panels: BOUNDED },
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 21));
        expectLayout(mounted.state().layout, { files: 10, editor: 90 });
        await pointer.move(mark(mounted, 81));
        expectLayout(mounted.state().layout, { files: 20, editor: 80 });
        await pointer.move(mark(mounted, 341));
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        await pointer.move(mark(mounted, 201));
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        await pointer.up();
      },
      PHASE,
    );

    scenario(
      'past its minimum a collapsible panel collapses at half the way, and opens again coming back past it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [101, 61, 31] }),
          props: { panels: COLLAPSIBLE },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 101));
        expectLayout(mounted.state().layout, { files: 25, editor: 75 });
        // 15 percent: less than half the way from 20 to 0.
        await pointer.move(mark(mounted, 61));
        expectLayout(mounted.state().layout, { files: 20, editor: 80 });
        // 7.5 percent: past half the way.
        await pointer.move(mark(mounted, 31));
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(panel(mounted, 'files').hasAttribute('data-collapsed')).toBe(
          true,
        );
        expect(mounted.state().collapsedKeys).toEqual(['files']);
        await pointer.move(mark(mounted, 61));
        expectLayout(mounted.state().layout, { files: 20, editor: 80 });
        await pointer.up();
        expectLayouts(commits(mounted), [{ files: 20, editor: 80 }]);
      },
      PHASE,
    );

    scenario(
      'vertical: the handle follows the pointer down',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true, marks: [241] }),
          props: { panels: TWO, orientation: 'vertical' },
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 241));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
      },
      PHASE,
    );

    scenario(
      'right to left: a drag toward the left grows the panel before',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ root: { dir: 'rtl' }, marks: [161] }),
          props: { panels: TWO },
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 161));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
      },
      PHASE,
    );

    scenario(
      'Escape during a drag puts the layout back where it started, without a commit',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 161] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 241));
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        await keyboard.press('Escape');
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expectLayout(changes(mounted).at(-1), { files: 50, editor: 50 });
        expect(mounted.state().isDragging).toBe(false);
        expect(mounted.part().hasAttribute('data-dragging')).toBe(false);
        const reported = changes(mounted).length;
        await pointer.move(mark(mounted, 161));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(changes(mounted)).toHaveLength(reported);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press focuses the handle without a focus ring, and changes nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await pointer.click(separator);
        expect(activeElement(mounted)).toBe(separator);
        expect(separator.hasAttribute('data-focused')).toBe(true);
        expect(separator.hasAttribute('data-focus-visible')).toBe(false);
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'only the main button drags',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        for (const button of ['right', 'middle'] as const) {
          await pointer.down(handle(mounted, 'files'), { button });
          await pointer.move(mark(mounted, 241));
          await pointer.up({ button });
        }
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'disabling the splitter during a drag ends it, as finished',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 161] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 241));
        await mounted.setProps({ isDisabled: true });
        expect(mounted.state().isDragging).toBe(false);
        expect(mounted.part().hasAttribute('data-dragging')).toBe(false);
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        await pointer.move(mark(mounted, 161));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(commits(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'a double-click collapses a collapsible panel and puts it back',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE },
          events: EVENTS,
        });
        await doubleClick(pointer, handle(mounted, 'files'));
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        await doubleClick(pointer, handle(mounted, 'files'));
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expectLayouts(commits(mounted), [
          { files: 0, editor: 100 },
          { files: 50, editor: 50 },
        ]);
      },
      PHASE,
    );

    scenario(
      'a double-click puts back the default size of a panel that can’t collapse',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: [
              { key: 'files', defaultSize: 30, minSize: 10 },
              { key: 'editor' },
            ],
          },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await shifted(keyboard, 'ArrowRight');
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        mounted.clearEvents();
        await doubleClick(pointer, handle(mounted, 'files'));
        expectLayout(mounted.state().layout, { files: 30, editor: 70 });
        expectLayouts(commits(mounted), [{ files: 30, editor: 70 }]);
      },
      PHASE,
    );

    scenario(
      'hovering a handle marks it data-hovered',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO },
        });
        const separator = handle(mounted, 'files');
        await pointer.move(separator);
        expect(separator.hasAttribute('data-hovered')).toBe(true);
        await pointer.moveOutside(separator);
        expect(separator.hasAttribute('data-hovered')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a touch drags a handle',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        await touch.down(handle(mounted, 'files'));
        await touch.move(mark(mounted, 241));
        await touch.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
      },
      TOUCH,
    );
  });

  group('focus and disabled', () => {
    scenario(
      'Tab reaches each handle in order, with a visible focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            isBetween: true,
          }),
          props: { panels: THREE },
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        const first = handle(mounted, 'files');
        expect(activeElement(mounted)).toBe(first);
        expect(first.hasAttribute('data-focused')).toBe(true);
        expect(first.hasAttribute('data-focus-visible')).toBe(true);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(handle(mounted, 'editor'));
        expect(first.hasAttribute('data-focused')).toBe(false);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'disabled: handles leave the tab order and take no keys or drags',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: splitter({ isBetween: true, marks: [241] }),
          props: { panels: TWO, isDisabled: true },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        expect(separator.getAttribute('aria-disabled')).toBe('true');
        expect(separator.hasAttribute('tabindex')).toBe(false);
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          ...mounted.parts('handle'),
        ]) {
          expect(element.hasAttribute('data-disabled')).toBe(true);
        }
        expect(mounted.state().isDisabled).toBe(true);
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        separator.focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('Home');
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);

        await mounted.setProps({ isDisabled: false });
        expect(separator.getAttribute('tabindex')).toBe('0');
        expect(separator.getAttribute('aria-disabled')).not.toBe('true');
        expect(mounted.part().hasAttribute('data-disabled')).toBe(false);
      },
      PHASE,
    );
  });

  group('collapse and expand', () => {
    scenario(
      'collapse() collapses a panel to 0, making it inert and moving focus from inside it to its handle; expand() puts it back',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({
            content: { files: [h('button', { id: 'open' }, 'Open')] },
          }),
          props: { panels: COLLAPSIBLE },
          events: EVENTS,
        });
        byId(mounted, 'open').focus();
        expect(await mounted.call('collapse', 'files')).toBe(true);
        const files = panel(mounted, 'files');
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(mounted.state().collapsedKeys).toEqual(['files']);
        expect(files.hasAttribute('data-collapsed')).toBe(true);
        expect(files.hasAttribute('inert')).toBe(true);
        expect(activeElement(mounted)).toBe(handle(mounted, 'files'));
        expectLayouts(changes(mounted), [{ files: 0, editor: 100 }]);
        expectLayouts(commits(mounted), [{ files: 0, editor: 100 }]);

        expect(await mounted.call('collapse', 'files')).toBe(false);
        expect(await mounted.call('expand', 'files')).toBe(true);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(files.hasAttribute('inert')).toBe(false);
        expect(files.hasAttribute('data-collapsed')).toBe(false);
        expect(mounted.state().collapsedKeys).toEqual([]);
        expect(await mounted.call('expand', 'files')).toBe(false);
        expect(commits(mounted)).toHaveLength(2);
      },
      PHASE,
    );

    scenario(
      'collapse() and expand() refuse a panel that can’t collapse',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE },
          events: EVENTS,
        });
        expect(await mounted.call('collapse', 'editor')).toBe(false);
        expect(await mounted.call('expand', 'editor')).toBe(false);
        expect(await mounted.call('collapse', 'nothing')).toBe(false);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'expand() puts back the size the panel had before it collapsed',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: COLLAPSIBLE,
            defaultLayout: { files: 35, editor: 65 },
          },
        });
        await mounted.call('collapse', 'files');
        await mounted.call('expand', 'files');
        expectLayout(mounted.state().layout, { files: 35, editor: 65 });
      },
      PHASE,
    );

    scenario(
      'a panel collapsed above 0 stays out of inert',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: [
              {
                key: 'files',
                minSize: 20,
                isCollapsible: true,
                collapsedSize: 5,
              },
              { key: 'editor' },
            ],
          },
        });
        await mounted.call('collapse', 'files');
        expectLayout(mounted.state().layout, { files: 5, editor: 95 });
        const files = panel(mounted, 'files');
        expect(files.hasAttribute('data-collapsed')).toBe(true);
        expect(files.hasAttribute('inert')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'focus inside the last panel moves to the handle before it when it collapses',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({
            content: { editor: [h('button', { id: 'save' }, 'Save')] },
          }),
          props: {
            panels: [
              { key: 'files' },
              { key: 'editor', minSize: 20, isCollapsible: true },
            ],
          },
        });
        byId(mounted, 'save').focus();
        await mounted.call('collapse', 'editor');
        expect(panel(mounted, 'editor').hasAttribute('inert')).toBe(true);
        expect(activeElement(mounted)).toBe(handle(mounted, 'files'));
      },
      PHASE,
    );
  });

  group('renders', () => {
    scenario(
      'hovering, dragging, keys and collapsing render nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: COLLAPSIBLE },
        });
        const renders = mounted.renderCount();
        const separator = handle(mounted, 'files');
        await pointer.move(separator);
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        await pointer.up();
        await keyboard.press('ArrowLeft');
        await keyboard.press('Enter');
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, { files: 59, editor: 41 });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('warnings', () => {
    scenario(
      'a handle with neither aria-label nor aria-labelledby warns in development',
      async ({ mount }) => {
        const spy = vi
          .spyOn(console, 'warn')
          .mockImplementation(() => undefined);
        try {
          await mount({
            template: splitter({ isNamed: false }),
            props: { panels: TWO },
          });
          const messages = spy.mock.calls.map((call) => String(call[0]));
          expect(
            messages.some(
              (message) =>
                message.includes('splitter') &&
                message.includes('aria-labelledby'),
            ),
          ).toBe(true);
        } finally {
          spy.mockRestore();
        }
      },
      PHASE,
    );

    scenario(
      'a handle labelled by another element does not warn',
      async ({ mount }) => {
        const spy = vi
          .spyOn(console, 'warn')
          .mockImplementation(() => undefined);
        try {
          await mount({
            template: [
              h('span', { id: 'files-label' }, 'Files'),
              ...splitter({
                isNamed: false,
                handle: { files: { 'aria-labelledby': 'files-label' } },
              }),
            ],
            props: { panels: TWO },
          });
          const messages = spy.mock.calls.map((call) => String(call[0]));
          expect(
            messages.filter((message) => message.includes('aria-labelledby')),
          ).toEqual([]);
        } finally {
          spy.mockRestore();
        }
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads a handle as a separator with its name, orientation, bounds, panel and value',
      async ({ mount, spoken }) => {
        await mount({ template: splitter(), props: { panels: BOUNDED } });
        expect(await spoken()).toContain(
          'separator, Files, orientated vertically, max value 60, min value 10, 1 control, 25',
        );
      },
      PHASE,
    );
  });

  group('saving the layout', () => {
    scenario(
      'with a storageKey, each commit saves the layout in localStorage under that key, by the panels’ keys',
      async ({ mount, keyboard }) => {
        const key = localKey();
        try {
          const mounted = await mount({
            template: splitter(),
            props: { panels: TWO, storageKey: key },
            events: EVENTS,
          });
          expect(savedLocally(key)).toBeNull();
          handle(mounted, 'files').focus();
          await keyboard.press('ArrowRight');
          expect(savedLocally(key)).toEqual({
            'files,editor': { files: 51, editor: 49 },
          });
          await shifted(keyboard, 'ArrowRight');
          expect(savedLocally(key)).toEqual({
            'files,editor': { files: 61, editor: 39 },
          });
          expectLayouts(commits(mounted), [
            { files: 51, editor: 49 },
            { files: 61, editor: 39 },
          ]);
        } finally {
          globalThis.localStorage.removeItem(key);
        }
      },
      PHASE_30,
    );

    scenario(
      'a splitter with the same storageKey starts from the saved layout, before defaultLayout, reporting nothing',
      async ({ mount, keyboard }) => {
        const key = localKey();
        try {
          const first = await mount({
            template: splitter(),
            props: { panels: TWO, storageKey: key },
          });
          handle(first, 'files').focus();
          await shifted(keyboard, 'ArrowRight');
          const second = await mount({
            template: splitter(),
            props: {
              panels: TWO,
              storageKey: key,
              defaultLayout: { files: 30, editor: 70 },
            },
            events: EVENTS,
          });
          expectLayout(second.state().layout, { files: 60, editor: 40 });
          expect(values(handle(second, 'files'))[0]).toBe('60');
          expect(grow(panel(second, 'files'))).toBeCloseTo(60, 3);
          expect(second.events).toEqual([]);
        } finally {
          globalThis.localStorage.removeItem(key);
        }
      },
      PHASE_30,
    );

    scenario(
      'a controlled layout comes before the saved one',
      async ({ mount }) => {
        const memory = memoryStorage({
          'files,editor': { files: 30, editor: 70 },
        });
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: TWO,
            layout: { files: 40, editor: 60 },
            storageKey: KEY,
            storage: memory.storage,
          },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        expect(values(handle(mounted, 'files'))[0]).toBe('40');
        expect(mounted.events).toEqual([]);
        expect(memory.writes).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'a saved layout is fitted to the panels’ bounds',
      async ({ mount }) => {
        const memory = memoryStorage({
          'files,editor': { files: 80, editor: 20 },
        });
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED, storageKey: KEY, storage: memory.storage },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(handle(mounted, 'files'))[0]).toBe('60');
        expect(mounted.events).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'text that isn’t a layout for these panels reads as nothing saved, and the next commit saves over it',
      async ({ mount, keyboard }) => {
        const texts = [
          'not JSON',
          'null',
          JSON.stringify([30, 70]),
          JSON.stringify({ 'files,editor': [30, 70] }),
          JSON.stringify({ 'files,editor': { files: 30 } }),
          JSON.stringify({ 'files,editor': { files: '30', editor: 70 } }),
          JSON.stringify({ 'files,editor': { files: null, editor: 70 } }),
          JSON.stringify({ 'editor,files': { files: 30, editor: 70 } }),
        ];
        for (const text of texts) {
          const memory = memoryStorage(text);
          const mounted = await mount({
            template: splitter(),
            props: {
              panels: TWO,
              defaultLayout: { files: 40, editor: 60 },
              storageKey: KEY,
              storage: memory.storage,
            },
            events: EVENTS,
          });
          expectLayout(mounted.state().layout, { files: 40, editor: 60 }, text);
          expect(mounted.events, text).toEqual([]);
          if (text !== 'not JSON') continue;
          handle(mounted, 'files').focus();
          await keyboard.press('ArrowRight');
          expect(memory.saved()).toEqual({
            'files,editor': { files: 41, editor: 59 },
          });
        }
      },
      PHASE_30,
    );

    scenario(
      'a storage that throws is left alone, without a warning, and the splitter works',
      async ({ mount, keyboard }) => {
        const blocked = (): never => {
          throw new Error('The storage is blocked.');
        };
        const storage: ValueStorage = {
          get: blocked,
          set: blocked,
          remove: blocked,
        };
        const warnings = vi
          .spyOn(console, 'warn')
          .mockImplementation(() => undefined);
        const errors = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          const mounted = await mount({
            template: splitter(),
            props: {
              panels: TWO,
              defaultLayout: { files: 40, editor: 60 },
              storageKey: KEY,
              storage,
            },
            events: EVENTS,
          });
          expectLayout(mounted.state().layout, { files: 40, editor: 60 });
          handle(mounted, 'files').focus();
          await keyboard.press('ArrowRight');
          expectLayout(mounted.state().layout, { files: 41, editor: 59 });
          expectLayouts(commits(mounted), [{ files: 41, editor: 59 }]);
          const messages = [...warnings.mock.calls, ...errors.mock.calls].map(
            (call) => String(call[0]),
          );
          expect(
            messages.filter((message) =>
              /splitter|storage|blocked/i.test(message),
            ),
          ).toEqual([]);
        } finally {
          warnings.mockRestore();
          errors.mockRestore();
        }
      },
      PHASE_30,
    );

    scenario(
      'without a storageKey nothing is read or saved',
      async ({ mount, keyboard }) => {
        const memory = memoryStorage({
          'files,editor': { files: 30, editor: 70 },
        });
        const mounted = await mount({
          template: splitter(),
          props: { panels: TWO, storage: memory.storage },
        });
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        expect(memory.writes).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'a drag saves nothing until it ends, then its layout, rounded to three decimals',
      async ({ mount, pointer }) => {
        const memory = memoryStorage();
        const mounted = await mount({
          template: splitter({ marks: [213] }),
          props: { panels: TWO, storageKey: KEY, storage: memory.storage },
          events: EVENTS,
        });
        // 303px of panels: no pixel is a share with three decimals or fewer.
        mounted.part().style.width = '305px';
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 213));
        expect(mounted.state().isDragging).toBe(true);
        expect(changes(mounted).length).toBeGreaterThan(0);
        expect(memory.writes).toEqual([]);
        await pointer.up();
        expect(memory.writes).toEqual([KEY]);
        const { layout } = mounted.state();
        expect(layout.files).toBeGreaterThan(65);
        const entry = (memory.saved() as SavedLayouts)['files,editor'];
        expect(Object.keys(entry ?? {}).sort()).toEqual(['editor', 'files']);
        for (const panelKey of ['files', 'editor']) {
          const size = entry![panelKey]!;
          expect(size, panelKey).toBeCloseTo(layout[panelKey]!, 3);
          expect(Number(size.toFixed(3)), panelKey).toBe(size);
        }
      },
      PHASE_30,
    );

    scenario(
      'a controlled layout is saved once the consumer passes it back',
      async ({ mount, keyboard }) => {
        const memory = memoryStorage();
        const mounted = await mount({
          template: splitter(),
          props: {
            panels: TWO,
            layout: { files: 50, editor: 50 },
            storageKey: KEY,
            storage: memory.storage,
          },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expectLayouts(changes(mounted), [{ files: 51, editor: 49 }]);
        expect(memory.writes).toEqual([]);
        await mounted.setProps({ layout: { files: 51, editor: 49 } });
        expect(memory.saved()).toEqual({
          'files,editor': { files: 51, editor: 49 },
        });
      },
      PHASE_30,
    );

    scenario(
      'each set of panels keeps its own entry, and a change of panels starts from the new set’s, reported but not saved',
      async ({ mount, keyboard }) => {
        const memory = memoryStorage({
          'files,editor': { files: 30, editor: 70 },
          'files,editor,preview': { files: 20, editor: 50, preview: 30 },
        });
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: { panels: THREE, storageKey: KEY, storage: memory.storage },
          events: EVENTS,
        });
        expectLayout(mounted.state().layout, {
          files: 20,
          editor: 50,
          preview: 30,
        });
        expect(mounted.events).toEqual([]);

        await mounted.setProps({ panels: TWO });
        expectLayout(mounted.state().layout, { files: 30, editor: 70 });
        expectLayout(changes(mounted).at(-1), { files: 30, editor: 70 });
        expect(commits(mounted)).toEqual([]);
        expect(memory.writes).toEqual([]);

        await mounted.setProps({ panels: THREE });
        expectLayout(mounted.state().layout, {
          files: 20,
          editor: 50,
          preview: 30,
        });
        expectLayout(changes(mounted).at(-1), {
          files: 20,
          editor: 50,
          preview: 30,
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowRight');
        expect(memory.saved()).toEqual({
          'files,editor': { files: 30, editor: 70 },
          'files,editor,preview': { files: 21, editor: 49, preview: 30 },
        });
      },
      PHASE_30,
    );

    scenario(
      'saving renders nothing',
      async ({ mount, pointer, keyboard }) => {
        const memory = memoryStorage();
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: TWO, storageKey: KEY, storage: memory.storage },
        });
        const renders = mounted.renderCount();
        const separator = handle(mounted, 'files');
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        await pointer.up();
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, { files: 59, editor: 41 });
        expect(memory.writes).toEqual([KEY, KEY]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE_30,
    );
  });

  group('disabled handles', () => {
    scenario(
      'a disabled handle is marked alone, leaves the tab order and keeps its values; the others stop at it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            isBetween: true,
          }),
          props: { panels: THREE, disabledHandleKeys: ['editor'] },
        });
        const files = handle(mounted, 'files');
        const editor = handle(mounted, 'editor');
        expect(editor.getAttribute('role')).toBe('separator');
        expect(editor.getAttribute('aria-disabled')).toBe('true');
        expect(editor.hasAttribute('tabindex')).toBe(false);
        expect(editor.hasAttribute('data-disabled')).toBe(true);
        expect(values(editor)).toEqual(['50', '30', '65']);
        for (const element of [
          mounted.part(),
          ...mounted.parts('panel'),
          files,
        ]) {
          expect(element.hasAttribute('data-disabled')).toBe(false);
        }
        expect(files.getAttribute('aria-disabled')).not.toBe('true');
        expect(files.getAttribute('tabindex')).toBe('0');
        // Without the disabled handle Files could reach 60.
        expect(values(files)).toEqual(['25', '10', '45']);
        expect(mounted.state().isDisabled).toBe(false);
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(files);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));

        await mounted.setProps({ disabledHandleKeys: [] });
        expect(editor.getAttribute('tabindex')).toBe('0');
        expect(editor.getAttribute('aria-disabled')).not.toBe('true');
        expect(editor.hasAttribute('data-disabled')).toBe(false);
        expect(values(files)).toEqual(['25', '10', '60']);
      },
      PHASE_30,
    );

    scenario(
      'a disabled handle takes no press, drag, double-click or hover',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: COLLAPSIBLE, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await pointer.move(separator);
        expect(separator.hasAttribute('data-hovered')).toBe(false);
        await pointer.down(separator);
        expect(activeElement(mounted)).not.toBe(separator);
        await pointer.move(mark(mounted, 241));
        expect(mounted.state().isDragging).toBe(false);
        expect(separator.hasAttribute('data-dragging')).toBe(false);
        await pointer.up();
        await doubleClick(pointer, separator);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.state().collapsedKeys).toEqual([]);
        expect(mounted.events).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'keys on another handle stop at a disabled one, and the panels past it keep their sizes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: { panels: THREE, disabledHandleKeys: ['editor'] },
          events: EVENTS,
        });
        handle(mounted, 'files').focus();
        await shifted(keyboard, 'ArrowRight');
        await shifted(keyboard, 'ArrowRight');
        await shifted(keyboard, 'ArrowRight');
        expectLayout(mounted.state().layout, {
          files: 45,
          editor: 30,
          preview: 25,
        });
        await keyboard.press('End');
        expectLayout(mounted.state().layout, {
          files: 45,
          editor: 30,
          preview: 25,
        });
        expectLayout(commits(mounted).at(-1), {
          files: 45,
          editor: 30,
          preview: 25,
        });

        // Past Editor’s minimum the move would pass to Files, beyond the
        // disabled handle.
        await mounted.setProps({ disabledHandleKeys: ['files'] });
        handle(mounted, 'editor').focus();
        await keyboard.press('Home');
        expectLayout(mounted.state().layout, {
          files: 45,
          editor: 30,
          preview: 25,
        });
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, {
          files: 45,
          editor: 30,
          preview: 25,
        });
      },
      PHASE_30,
    );

    scenario(
      'a drag of another handle stops at a disabled one',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            marks: [201],
          }),
          props: { panels: THREE, disabledHandleKeys: ['editor'] },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 201));
        await pointer.up();
        expectLayout(mounted.state().layout, {
          files: 45,
          editor: 30,
          preview: 25,
        });
        expectLayouts(commits(mounted), [
          { files: 45, editor: 30, preview: 25 },
        ]);
      },
      PHASE_30,
    );

    scenario(
      'Enter on another handle does nothing when the space would come from past a disabled one; expand() moves panels across it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: {
            panels: SQUEEZED,
            defaultLayout: { files: 0, editor: 30, preview: 70 },
            disabledHandleKeys: ['editor'],
          },
          events: EVENTS,
        });
        expect(mounted.state().collapsedKeys).toEqual(['files']);
        handle(mounted, 'files').focus();
        await keyboard.press('Enter');
        expectLayout(mounted.state().layout, {
          files: 0,
          editor: 30,
          preview: 70,
        });
        expect(mounted.events).toEqual([]);

        expect(await mounted.call('expand', 'files')).toBe(true);
        expectLayout(mounted.state().layout, {
          files: 20,
          editor: 30,
          preview: 50,
        });
        expectLayouts(commits(mounted), [
          { files: 20, editor: 30, preview: 50 },
        ]);
      },
      PHASE_30,
    );

    scenario(
      'collapse() and expand() move a disabled handle',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        expect(await mounted.call('collapse', 'files')).toBe(true);
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(await mounted.call('expand', 'files')).toBe(true);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(commits(mounted)).toHaveLength(2);
      },
      PHASE_30,
    );

    scenario(
      'disabling the handle being dragged ends the drag, as finished',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 161] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        await mounted.setProps({ disabledHandleKeys: ['files'] });
        expect(mounted.state().isDragging).toBe(false);
        expect(separator.hasAttribute('data-dragging')).toBe(false);
        expect(separator.hasAttribute('data-disabled')).toBe(true);
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        await pointer.move(mark(mounted, 161));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(commits(mounted)).toHaveLength(1);
      },
      PHASE_30,
    );

    scenario(
      'an agent keeps its actions, but moves no panel across a disabled handle',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        expect(agentSplitter(createAgent()).actions).toEqual(
          expect.arrayContaining(['setLayout', 'collapse', 'expand']),
        );
        expect((await agentAct('collapse', 'files')).ok).toBe(false);
        expect(
          (await agentAct('setLayout', { files: 30, editor: 70 })).ok,
        ).toBe(false);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'an agent’s setLayout moves the handles a person can drag and refuses one that moves a disabled handle',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: { panels: THREE, disabledHandleKeys: ['editor'] },
          events: EVENTS,
        });
        const moved = await agentAct('setLayout', {
          files: 30,
          editor: 45,
          preview: 25,
        });
        expect(moved.error).toBeUndefined();
        expect(moved.ok).toBe(true);
        expectLayout(mounted.state().layout, {
          files: 30,
          editor: 45,
          preview: 25,
        });
        expect(
          (
            await agentAct('setLayout', {
              files: 25,
              editor: 45,
              preview: 30,
            })
          ).ok,
        ).toBe(false);
        expectLayout(mounted.state().layout, {
          files: 30,
          editor: 45,
          preview: 25,
        });
        expectLayouts(commits(mounted), [
          { files: 30, editor: 45, preview: 25 },
        ]);
      },
      PHASE_30,
    );

    scenario(
      'an agent’s expand stops at a disabled handle, as Enter does',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ keys: ['files', 'editor', 'preview'] }),
          props: {
            panels: SQUEEZED,
            defaultLayout: { files: 0, editor: 30, preview: 70 },
            disabledHandleKeys: ['editor'],
          },
          events: EVENTS,
        });
        expect((await agentAct('expand', 'files')).ok).toBe(false);
        expectLayout(mounted.state().layout, {
          files: 0,
          editor: 30,
          preview: 70,
        });
        expect(mounted.events).toEqual([]);
      },
      PHASE_30,
    );

    scenario(
      'reads a disabled handle with its values, as disabled',
      async ({ mount, spoken }) => {
        await mount({
          template: splitter(),
          props: { panels: BOUNDED, disabledHandleKeys: ['files'] },
        });
        expect(await spoken()).toContain(
          'separator, Files, orientated vertically, max value 60, min value 10, 1 control, disabled, 25',
        );
      },
      PHASE_30,
    );
  });

  group('hit area', () => {
    scenario(
      'a mouse press 3px beside a thin handle drags it as a press on it does, and focuses it without a ring',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197, 237] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await pointer.down(mark(mounted, 197));
        expect(activeElement(mounted)).toBe(separator);
        expect(separator.hasAttribute('data-focus-visible')).toBe(false);
        await pointer.move(mark(mounted, 237));
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(mounted.state().isDragging).toBe(true);
        expect(separator.hasAttribute('data-dragging')).toBe(true);
        await pointer.up();
        expect(mounted.state().isDragging).toBe(false);
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        expect(activeElement(mounted)).toBe(separator);
      },
      PHASE_31,
    );

    scenario(
      'a mouse press 3px below a vertical handle drags it too',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true, marks: [205, 165] }),
          props: { panels: TWO, orientation: 'vertical' },
          events: EVENTS,
        });
        await pointer.down(mark(mounted, 205));
        expect(activeElement(mounted)).toBe(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 165));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 40, editor: 60 });
        expectLayouts(commits(mounted), [{ files: 40, editor: 60 }]);
      },
      PHASE_31,
    );

    scenario(
      'a mouse press 6px beside a thin handle stays the content’s',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [194, 234] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        await pointer.down(mark(mounted, 194));
        expect(activeElement(mounted)).not.toBe(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 234));
        expect(mounted.state().isDragging).toBe(false);
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE_31,
    );

    scenario(
      'a handle 10px wide or more takes presses only on its box',
      async ({ mount, pointer }) => {
        // 390px of panels: Files ends at 195, and the handle at 207.
        const mounted = await mount({
          template: splitter({
            handle: { files: { style: 'width: 12px' } },
            marks: [193, 233],
          }),
          props: { panels: TWO },
          events: EVENTS,
        });
        await pointer.down(mark(mounted, 193));
        expect(activeElement(mounted)).not.toBe(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 233));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE_31,
    );

    scenario(
      'a touch 9px beside a thin handle drags it, with no hover and no cursor; one 15px beside doesn’t',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: splitter({ marks: [185, 225, 191, 231] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        await touch.down(mark(mounted, 185));
        await touch.move(mark(mounted, 225));
        await touch.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);

        await touch.down(mark(mounted, 191));
        await touch.move(mark(mounted, 231));
        expect(mounted.state().isDragging).toBe(true);
        expect(separator.hasAttribute('data-dragging')).toBe(true);
        expect(separator.hasAttribute('data-hovered')).toBe(false);
        expect(pageCursor(mounted)).toBe('auto');
        await touch.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
      },
      TOUCH_31,
    );

    scenario(
      'hovering beside a handle marks it data-hovered until the pointer leaves',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197] }),
          props: { panels: TWO },
        });
        const separator = handle(mounted, 'files');
        await pointer.move(mark(mounted, 197));
        await expect
          .poll(() => separator.hasAttribute('data-hovered'))
          .toBe(true);
        await pointer.moveOutside(mounted.part());
        await expect
          .poll(() => separator.hasAttribute('data-hovered'))
          .toBe(false);
      },
      PHASE_31,
    );

    scenario(
      'a press the page prevented, or with another button, starts no drag beside the handle or on it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197, 237, 241] }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        for (const button of ['right', 'middle'] as const) {
          await pointer.down(mark(mounted, 197), { button });
          expect(activeElement(mounted)).not.toBe(separator);
          await pointer.move(mark(mounted, 237));
          await pointer.up({ button });
        }
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);

        // Content that must keep its presses prevents them.
        const root = mounted.part();
        const prevent = (event: Event) => event.preventDefault();
        root.addEventListener('pointerdown', prevent);
        await pointer.down(mark(mounted, 197));
        expect(activeElement(mounted)).not.toBe(separator);
        await pointer.move(mark(mounted, 237));
        expect(mounted.state().isDragging).toBe(false);
        await pointer.up();
        await pointer.down(separator);
        await pointer.move(mark(mounted, 241));
        expect(mounted.state().isDragging).toBe(false);
        expect(separator.hasAttribute('data-dragging')).toBe(false);
        await pointer.up();
        root.removeEventListener('pointerdown', prevent);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE_31,
    );

    scenario(
      'the click a press beside the handle causes doesn’t reach the content under it',
      async ({ mount, pointer }) => {
        // Beside: x from 194 to 200, centered 3px from the handle. Away:
        // from 150 to 156.
        const button = (id: string, left: number) =>
          h('button', {
            id,
            type: 'button',
            'aria-label': title(id),
            style:
              `position: absolute; left: ${left}px; top: 40px; width: 6px;` +
              ' height: 20px; margin: 0; padding: 0; border: 0',
          });
        const mounted = await mount({
          template: splitter({
            content: {
              files: ['Files', button('beside', 194), button('away', 150)],
            },
          }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const clicks: string[] = [];
        for (const id of ['beside', 'away']) {
          byId(mounted, id).addEventListener('click', () => clicks.push(id));
        }
        await pointer.click(byId(mounted, 'beside'));
        expect(clicks).toEqual([]);
        expect(activeElement(mounted)).toBe(handle(mounted, 'files'));
        expect(mounted.state().isDragging).toBe(false);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        await pointer.click(byId(mounted, 'away'));
        expect(clicks).toEqual(['away']);
      },
      PHASE_31,
    );

    scenario(
      'a popover open over the hit area keeps its presses, though its markup sits in a panel',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            content: {
              files: [
                'Files',
                h('div', {
                  id: 'over',
                  popover: 'manual',
                  style:
                    'position: fixed; inset: auto; width: 6px; height: 30px;' +
                    ' margin: 0; padding: 0; border: 0',
                }),
              ],
            },
          }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        const over = byId(mounted, 'over');
        // From 194 to 200, as the content beside the handle would be.
        const box = mounted.part().getBoundingClientRect();
        over.style.left = `${box.left + 194}px`;
        over.style.top = `${box.top + 40}px`;
        over.showPopover();
        const clicks: Event[] = [];
        over.addEventListener('click', (event) => clicks.push(event));
        await pointer.down(over);
        expect(mounted.state().isDragging).toBe(false);
        expect(separator.hasAttribute('data-dragging')).toBe(false);
        expect(activeElement(mounted)).not.toBe(separator);
        await pointer.up();
        expect(clicks).toHaveLength(1);
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
        over.hidePopover();
      },
      PHASE_31,
    );

    scenario(
      'a disabled handle, and every handle of a disabled splitter, has no hit area',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197, 237] }),
          props: { panels: TWO, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        const separator = handle(mounted, 'files');
        const tryBeside = async () => {
          await pointer.move(mark(mounted, 197));
          await frames();
          expect(separator.hasAttribute('data-hovered')).toBe(false);
          expect(pageCursor(mounted)).toBe('auto');
          await pointer.down(mark(mounted, 197));
          expect(activeElement(mounted)).not.toBe(separator);
          await pointer.move(mark(mounted, 237));
          expect(mounted.state().isDragging).toBe(false);
          await pointer.up();
          expectLayout(mounted.state().layout, { files: 50, editor: 50 });
          expect(mounted.events).toEqual([]);
        };
        await tryBeside();
        await pointer.moveOutside(mounted.part());
        await mounted.setProps({ disabledHandleKeys: [], isDisabled: true });
        await tryBeside();
      },
      PHASE_31,
    );

    scenario(
      'hovering beside a handle and dragging from there render nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197, 237] }),
          props: { panels: TWO },
        });
        const renders = mounted.renderCount();
        const separator = handle(mounted, 'files');
        await pointer.move(mark(mounted, 197));
        await expect
          .poll(() => separator.hasAttribute('data-hovered'))
          .toBe(true);
        await pointer.down(mark(mounted, 197));
        await pointer.move(mark(mounted, 237));
        await pointer.up();
        await pointer.moveOutside(mounted.part());
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE_31,
    );
  });

  group('handles that cross', () => {
    /** A vertical splitter in Editor, laid over it at the outer root's 202px. */
    const crossing = () =>
      splitter({
        spots: [
          [203, 47],
          [243, 57],
        ],
        content: {
          editor: [
            nested(
              'splitter',
              {
                panels: [{ key: 'code' }, { key: 'terminal' }],
                orientation: 'vertical',
              },
              h(
                'div',
                { part: 'root', class: 'sp-root sp-2 sp-v sp-inner' },
                h(
                  'div',
                  { part: 'panel', 'data-key': 'code', class: 'sp-panel' },
                  'Code',
                ),
                h('div', {
                  part: 'handle',
                  'data-key': 'code',
                  class: 'sp-handle',
                  'aria-label': 'Code',
                }),
                h(
                  'div',
                  { part: 'panel', 'data-key': 'terminal', class: 'sp-panel' },
                  'Terminal',
                ),
              ),
            ),
          ],
        },
      });

    scenario(
      'a press where a nested splitter’s handle meets its parent’s drags both; the nearer takes focus',
      async ({ mount, pointer }) => {
        // The outer handle spans x 200 to 202; the inner one y 50 to 52,
        // from x 202. At [203, 47] the outer is 1px away and the inner 3px.
        const mounted = await mount({
          template: crossing(),
          props: { panels: TWO },
          events: EVENTS,
        });
        const outer = handle(mounted, 'files');
        const inner = handle(mounted, 'code');
        await pointer.move(spot(mounted, 203, 47));
        await expect.poll(() => outer.hasAttribute('data-hovered')).toBe(true);
        await expect.poll(() => inner.hasAttribute('data-hovered')).toBe(true);
        await expect.poll(() => pageCursor(mounted)).toBe('move');

        await pointer.down(spot(mounted, 203, 47));
        expect(activeElement(mounted)).toBe(outer);
        await pointer.move(spot(mounted, 243, 57));
        expect(outer.hasAttribute('data-dragging')).toBe(true);
        expect(inner.hasAttribute('data-dragging')).toBe(true);
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(inner.getAttribute('aria-valuenow')).toBe('60');
        await expect.poll(() => pageCursor(mounted)).toBe('move');
        await pointer.up();
        expect(outer.hasAttribute('data-dragging')).toBe(false);
        expect(inner.hasAttribute('data-dragging')).toBe(false);
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        expect(inner.getAttribute('aria-valuenow')).toBe('60');
      },
      PHASE_31,
    );

    scenario(
      'two handles of one orientation never drag together: the nearer one does',
      async ({ mount, pointer }) => {
        // Editor is 4px wide, from 198 to 202, between the two handles: at
        // 199 Files' handle is 1px away and Editor's 3px.
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            marks: [199, 179],
          }),
          props: {
            panels: [
              { key: 'files', defaultSize: 49 },
              { key: 'editor', defaultSize: 1 },
              { key: 'preview', defaultSize: 50 },
            ],
          },
          events: EVENTS,
        });
        await pointer.down(mark(mounted, 199));
        expect(activeElement(mounted)).toBe(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 179));
        expect(handle(mounted, 'files').hasAttribute('data-dragging')).toBe(
          true,
        );
        expect(handle(mounted, 'editor').hasAttribute('data-dragging')).toBe(
          false,
        );
        await pointer.up();
        expectLayout(mounted.state().layout, {
          files: 44,
          editor: 6,
          preview: 50,
        });
        expectLayouts(commits(mounted), [
          { files: 44, editor: 6, preview: 50 },
        ]);
      },
      PHASE_31,
    );
  });

  group('the page’s cursor', () => {
    scenario(
      'hovering a handle, or beside it, shows its cursor on the whole page until the pointer leaves',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197] }),
          props: { panels: TWO },
        });
        expect(pageCursor(mounted)).toBe('auto');
        await pointer.move(mark(mounted, 197));
        await expect.poll(() => pageCursor(mounted)).toBe('col-resize');
        expect(getComputedStyle(panel(mounted, 'files')).cursor).toBe(
          'col-resize',
        );
        await pointer.moveOutside(mounted.part());
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
        await pointer.move(handle(mounted, 'files'));
        await expect.poll(() => pageCursor(mounted)).toBe('col-resize');
        await pointer.moveOutside(mounted.part());
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
      },
      PHASE_31,
    );

    scenario(
      'a mouse drag keeps the cursor wherever the pointer goes, shows the limit’s at a limit, and takes it away once it ends',
      async ({ mount, pointer }) => {
        // Files at 25, from 10 to 60: the handle starts at 100.
        const mounted = await mount({
          template: splitter({ marks: [121, 21] }),
          props: { panels: BOUNDED },
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 121));
        await expect.poll(() => pageCursor(mounted)).toBe('col-resize');
        await pointer.move(mark(mounted, 21));
        expectLayout(mounted.state().layout, { files: 10, editor: 90 });
        await expect.poll(() => pageCursor(mounted)).toBe('e-resize');
        // The handle stays at 40, 19px from the pointer.
        await pointer.up();
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
      },
      PHASE_31,
    );

    scenario(
      'a handle at a limit shows the way it can go; one that can’t move either way, the plain cursor',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED, layout: { files: 10, editor: 90 } },
        });
        const separator = handle(mounted, 'files');
        const hovered = async (cursor: string) => {
          await pointer.move(separator);
          await expect.poll(() => pageCursor(mounted)).toBe(cursor);
          await pointer.moveOutside(mounted.part());
          await expect.poll(() => pageCursor(mounted)).toBe('auto');
        };
        await hovered('e-resize');
        await mounted.setProps({ layout: { files: 60, editor: 40 } });
        await hovered('w-resize');
        await mounted.setProps({
          panels: [
            { key: 'files', minSize: 50, maxSize: 50 },
            { key: 'editor' },
          ],
          layout: { files: 50, editor: 50 },
        });
        expect(values(separator)).toEqual(['50', '50', '50']);
        await hovered('col-resize');
      },
      PHASE_31,
    );

    scenario(
      'right to left, the limit cursors point the other way',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ root: { dir: 'rtl' } }),
          props: { panels: BOUNDED, layout: { files: 10, editor: 90 } },
        });
        const separator = handle(mounted, 'files');
        await pointer.move(separator);
        await expect.poll(() => pageCursor(mounted)).toBe('w-resize');
        await pointer.moveOutside(mounted.part());
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
        await mounted.setProps({ layout: { files: 60, editor: 40 } });
        await pointer.move(separator);
        await expect.poll(() => pageCursor(mounted)).toBe('e-resize');
      },
      PHASE_31,
    );

    scenario(
      'a vertical splitter’s handle shows row-resize, s-resize at its smallest and n-resize at its largest',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true }),
          props: {
            panels: BOUNDED,
            orientation: 'vertical',
            layout: { files: 25, editor: 75 },
          },
        });
        const separator = handle(mounted, 'files');
        const hovered = async (cursor: string) => {
          await pointer.move(separator);
          await expect.poll(() => pageCursor(mounted)).toBe(cursor);
          await pointer.moveOutside(mounted.part());
          await expect.poll(() => pageCursor(mounted)).toBe('auto');
        };
        await hovered('row-resize');
        await mounted.setProps({ layout: { files: 10, editor: 90 } });
        await hovered('s-resize');
        await mounted.setProps({ layout: { files: 60, editor: 40 } });
        await hovered('n-resize');
      },
      PHASE_31,
    );

    scenario(
      'any cursor the consumer sets wins, inline or in a style sheet, on a handle or elsewhere',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            marks: [197],
            handle: { files: { style: 'cursor: ew-resize' } },
            content: {
              files: [
                h('span', { id: 'inline', style: 'cursor: text' }, 'Files'),
              ],
              editor: [
                h('style', null, '.sp-own { cursor: pointer }'),
                h('span', { id: 'sheet', class: 'sp-own' }, 'Editor'),
              ],
            },
          }),
          props: { panels: TWO },
        });
        await pointer.move(mark(mounted, 197));
        await expect.poll(() => pageCursor(mounted)).toBe('col-resize');
        expect(getComputedStyle(byId(mounted, 'inline')).cursor).toBe('text');
        expect(getComputedStyle(byId(mounted, 'sheet')).cursor).toBe('pointer');
        expect(getComputedStyle(handle(mounted, 'files')).cursor).toBe(
          'ew-resize',
        );
        await pointer.moveOutside(mounted.part());
        await expect.poll(() => pageCursor(mounted)).toBe('auto');
      },
      PHASE_31,
    );
  });
});
