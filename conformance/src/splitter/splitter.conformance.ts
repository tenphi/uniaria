/**
 * Splitter conformance, from the spec approved by @tenphi on 2026-12-06
 * (`packages/core/src/components/splitter/spec.md`): panels and handles as
 * item parts keyed by `data-key`, each handle a `slider` for the panel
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
 * Phase 39 (owner, 2026-12-23): a handle is a `slider` rather than the
 * APG's `separator`, which NVDA keeps the arrows from in browse mode (#480),
 * and its value text is the size as a percentage in the page's language,
 * since VoiceOver otherwise reads how far the size is between its bounds
 * (#478).
 *
 * Phase 41, the second step of the changes of 2026-12-08 (owner, #362): a
 * press within a handle's hit area, 10 pixels across for a mouse and 24 for
 * a touch, drags it and clicks nothing under it, unless the page prevented
 * the press or something is laid over the splitter; where a nested
 * splitter's handle meets its parent's, one press drags both; and the
 * handle's cursor shows on the whole page while it is hovered or dragged,
 * under any cursor of the consumer's.
 *
 * Phase 52 (owner, 2026-12-24, #530): a vertical handle doesn't say that it
 * is vertical, and Right and Left move it too, by its value. WebKit turns
 * VoiceOver's "more" into an arrow key: Up for a slider that says it is
 * vertical, which moves the handle up and makes the panel before smaller,
 * and Right for any other.
 *
 * Phase 55 (owner, 2026-12-24, #530): in a right-to-left page a horizontal
 * handle says that it is vertical, since Right makes the panel before smaller
 * there, and Up and Down move it too, by its value.
 *
 * Every scenario passes `panels`, which React needs and the element then
 * takes as set; reading panels from markup is the element's own test.
 *
 * Geometry: a horizontal splitter is 400px of panels plus 2px per handle,
 * so a percent is 4px. A drag moves the pointer to a mark: an element of
 * the template, `pointer-events: none`, whose center sits at the mark's
 * pixel along the axis, counted from the root's start edge.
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
/** A handle as a slider with its size as a percentage (#478, #480). */
const PHASE_39 = { phase: 39 } as const;
/** The hit area, handles that cross, the page's cursor (owner, #362). */
const PHASE_41 = { phase: 41 } as const;
const TOUCH_41 = { phase: 41, needs: ['touch'] } as const;
/** VoiceOver's "more" on a vertical handle (owner, #530). */
const PHASE_52 = { phase: 52 } as const;
/** VoiceOver's "more" in a right-to-left page (#530). */
const PHASE_55 = { phase: 55 } as const;
/** The consumer's inline values through later renders (#589). */
const PHASE_65 = { phase: 65 } as const;
/** An owner that answers after the drag has ended (#671). */
const PHASE_77 = { phase: 77 } as const;
/** An owner that answers an action at once, with its own layout. */
const PHASE_78 = { phase: 78 } as const;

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
    ' .sp-panel { overflow: hidden; margin: 0; padding: 0; border: 0 }' +
    ' .sp-handle { flex: none; box-sizing: border-box; width: 2px;' +
    ' margin: 0; padding: 0; border: 0; background: #888 }' +
    ' .sp-v > .sp-handle { width: auto; height: 2px }' +
    ' .sp-ruler { position: absolute; inset: 0; pointer-events: none }' +
    ' .sp-mark { position: absolute; top: 0; left: 0; width: 2px; height: 2px }' +
    ' .sp-fill { display: block; box-sizing: border-box; width: 100%;' +
    ' height: 100%; margin: 0; padding: 0; border: 0 }',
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
  /** Marks at a point of the root, `[x, y]` in pixels: `spot()`. */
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

/** The cursor an element shows. */
const cursor = (element: Element) => getComputedStyle(element).cursor;

/** Counts the clicks that reach an element from now on. */
function countClicks(element: HTMLElement): () => number {
  let count = 0;
  element.addEventListener('click', () => (count += 1));
  return () => count;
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

/** The panel's size: its `flex-grow` as the browser applies it. */
function grow(element: HTMLElement): number {
  return parseFloat(getComputedStyle(element).flexGrow);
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
      'each handle is a slider for the panel before it, with its value and bounds',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED },
        });
        const files = panel(mounted, 'files');
        const resizer = handle(mounted, 'files');
        expect(resizer.getAttribute('role')).toBe('slider');
        expect(resizer.getAttribute('tabindex')).toBe('0');
        expect(resizer.getAttribute('aria-orientation')).toBe('horizontal');
        expect(files.id).toMatch(/-panel-files$/);
        expect(resizer.getAttribute('aria-controls')).toBe(files.id);
        expect(values(resizer)).toEqual(['25', '10', '60']);
        expect(resizer.getAttribute('aria-valuetext')).toBe('25%');
        expect(resizer.getAttribute('aria-disabled')).not.toBe('true');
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
          expect(resizer.hasAttribute(name), name).toBe(false);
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
      PHASE_39,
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
        expect(getComputedStyle(root).flexDirection).toBe('row');
        for (const [key, size] of [
          ['files', 25],
          ['editor', 75],
        ] as const) {
          const element = panel(mounted, key);
          expect(grow(element), key).toBeCloseTo(size, 3);
          const style = getComputedStyle(element);
          expect(style.flexShrink, key).toBe('1');
          expect(style.flexBasis, key).toBe('0px');
          expect(style.minWidth, key).toBe('0px');
          expect(style.minHeight, key).toBe('0px');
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
      'the size is read as a percentage in the page’s language, following the keys and the language',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ root: { lang: 'de-DE' } }),
          props: { panels: BOUNDED },
        });
        const resizer = handle(mounted, 'files');
        // German puts a no-break space before the sign.
        expect(resizer.getAttribute('aria-valuetext')).toBe('25\u00a0%');
        resizer.focus();
        await keyboard.press('ArrowRight');
        expect(values(resizer)[0]).toBe('26');
        expect(resizer.getAttribute('aria-valuetext')).toBe('26\u00a0%');

        mounted.part().setAttribute('lang', 'en-US');
        await expect
          .poll(() => resizer.getAttribute('aria-valuetext'))
          .toBe('26%');
      },
      PHASE_39,
    );

    scenario(
      "vertical: the panels stack, and the handle is a slider that doesn't say it is vertical",
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true }),
          props: { panels: BOUNDED, orientation: 'vertical' },
        });
        const resizer = handle(mounted, 'files');
        expect(resizer.getAttribute('role')).toBe('slider');
        // For VoiceOver's "more" (#530).
        expect(resizer.hasAttribute('aria-orientation')).toBe(false);
        expect(getComputedStyle(mounted.part()).flexDirection).toBe('column');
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
      PHASE_52,
    );

    scenario(
      'right to left: the handle says it is vertical, and follows a page that changes its direction',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: BOUNDED },
        });
        const resizer = handle(mounted, 'files');
        for (const [dir, orientation] of [
          // For VoiceOver's "more", which is Up then (#530).
          ['rtl', 'vertical'],
          ['ltr', 'horizontal'],
        ] as const) {
          mounted.container.dir = dir;
          await expect
            .poll(() => resizer.getAttribute('aria-orientation'))
            .toBe(orientation);
          expect(resizer.getAttribute('data-orientation')).toBe('horizontal');
        }
      },
      PHASE_55,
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
        const resizer = handle(mounted, 'files');
        expect(root.style.display).toBe('inline-flex');
        expect(getComputedStyle(root).flexDirection).toBe('row');
        expect(files.style.minWidth).toBe('40px');
        expect(files.style.minHeight).toBe('0px');
        expect(grow(files)).toBe(50);
        expect(editor.style.flex).toBe('1 1 0px');
        expect(editor.style.minWidth).toBe('0px');
        expect(resizer.style.touchAction).toBe('pan-y');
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
      'the consumer’s inline values stay as the props change',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter({
            root: { style: 'display: inline-flex' },
            panel: { files: { style: 'flex: 0 0 120px' } },
            handle: { files: { style: 'touch-action: pan-y' } },
          }),
          props: { panels: TWO },
        });
        // Twice: a framework may lose one only at a second render.
        for (const isDisabled of [true, false, true]) {
          await mounted.setProps({ isDisabled });
          const files = panel(mounted, 'files');
          expect(files.style.flex).toBe('0 0 120px');
          expect(files.getBoundingClientRect().width).toBe(120);
          expect(files.style.minWidth).toBe('0px');
          expect(grow(panel(mounted, 'editor'))).toBe(50);
          expect(mounted.part().style.display).toBe('inline-flex');
          expect(getComputedStyle(mounted.part()).flexDirection).toBe('row');
          expect(handle(mounted, 'files').style.touchAction).toBe('pan-y');
        }
      },
      PHASE_65,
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
        const resizer = handle(mounted, 'files');
        resizer.focus();
        const keys = watchKeys(mounted);
        try {
          await keyboard.press('ArrowRight');
          expectLayout(mounted.state().layout, { files: 51, editor: 49 });
          expect(values(resizer)[0]).toBe('51');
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
      'vertical: Down and Up move the handle, and Right and Left too, by its value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true }),
          props: { panels: TWO, orientation: 'vertical' },
        });
        handle(mounted, 'files').focus();
        const keys = watchKeys(mounted);
        try {
          await keyboard.press('ArrowDown');
          expectLayout(mounted.state().layout, { files: 51, editor: 49 });
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expectLayout(mounted.state().layout, { files: 49, editor: 51 });
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          expectLayout(mounted.state().layout, { files: 51, editor: 49 });
          await keyboard.press('ArrowLeft');
          expectLayout(mounted.state().layout, { files: 50, editor: 50 });
          expect(keys.prevented).toEqual({
            ArrowDown: true,
            ArrowUp: true,
            ArrowRight: true,
            ArrowLeft: true,
          });
        } finally {
          keys.stop();
        }
        await keyboard.down('Shift');
        await keyboard.press('ArrowRight');
        await keyboard.up('Shift');
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
      },
      PHASE_52,
    );

    scenario(
      'vertical, right to left: Left grows the panel before; Down and Up stay',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ isVertical: true, root: { dir: 'rtl' } }),
          props: { panels: TWO, orientation: 'vertical' },
        });
        handle(mounted, 'files').focus();
        await keyboard.press('ArrowLeft');
        expectLayout(mounted.state().layout, { files: 51, editor: 49 });
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowRight');
        expectLayout(mounted.state().layout, { files: 49, editor: 51 });
        await keyboard.press('ArrowDown');
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
      },
      PHASE_52,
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
      'right to left: Up and Down move the handle too, by its value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: splitter({ root: { dir: 'rtl' } }),
          props: { panels: TWO },
        });
        handle(mounted, 'files').focus();
        const keys = watchKeys(mounted);
        try {
          await keyboard.press('ArrowUp');
          expectLayout(mounted.state().layout, { files: 51, editor: 49 });
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          expectLayout(mounted.state().layout, { files: 49, editor: 51 });
          expect(keys.prevented).toEqual({ ArrowUp: true, ArrowDown: true });
        } finally {
          keys.stop();
        }
        await shifted(keyboard, 'ArrowUp');
        expectLayout(mounted.state().layout, { files: 59, editor: 41 });
      },
      PHASE_55,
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
        const resizer = handle(mounted, 'files');
        resizer.focus();
        await keyboard.press('Home');
        expectLayout(mounted.state().layout, { files: 10, editor: 90 });
        expect(values(resizer)).toEqual(['10', '10', '60']);
        await keyboard.press('End');
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(resizer)).toEqual(['60', '10', '60']);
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
        const resizer = handle(mounted, 'files');
        resizer.focus();
        await keyboard.press('Home');
        expectLayout(mounted.state().layout, { files: 0, editor: 100 });
        expect(panel(mounted, 'files').hasAttribute('data-collapsed')).toBe(
          true,
        );
        expect(values(resizer)).toEqual(['0', '0', '100']);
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
        const resizer = handle(mounted, 'files');
        await pointer.down(resizer);
        await pointer.move(mark(mounted, 241));
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(values(resizer)[0]).toBe('60');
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
      'a drag of a controlled layout commits what it reached at its end, then its last layout',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 281] }),
          props: { panels: TWO, layout: { files: 50, editor: 50 } },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 241));
        await mounted.setProps({ layout: { files: 60, editor: 40 } });
        await pointer.move(mark(mounted, 281));
        await pointer.up();
        // An owner with a limit of its own stays here.
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        await mounted.setProps({ layout: { files: 70, editor: 30 } });
        expectLayouts(commits(mounted), [
          { files: 60, editor: 40 },
          { files: 70, editor: 30 },
        ]);
      },
      PHASE_77,
    );

    scenario(
      'an action past a limit of the owner commits the layout the owner sets',
      async ({ mount }) => {
        const mounted = await mount({
          template: splitter(),
          props: { panels: COLLAPSIBLE, layout: { files: 50, editor: 50 } },
          events: EVENTS,
        });
        const isDone = mounted.call('collapse', 'files');
        // Right after, as an app that sets its state in the event.
        await mounted.setProps({ layout: { files: 20, editor: 80 } });
        await isDone;
        expectLayouts(changes(mounted), [{ files: 0, editor: 100 }]);
        expectLayouts(commits(mounted), [{ files: 20, editor: 80 }]);
      },
      PHASE_78,
    );

    scenario(
      'a drag whose layouts arrive one by one after its end commits the last',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241, 281] }),
          props: { panels: TWO, layout: { files: 50, editor: 50 } },
          events: EVENTS,
        });
        await pointer.down(handle(mounted, 'files'));
        await pointer.move(mark(mounted, 241));
        await pointer.move(mark(mounted, 281));
        await pointer.up();
        const steps = changes(mounted) as SplitterLayout[];
        expect(steps.length).toBeGreaterThan(1);
        for (const layout of steps) {
          expect(commits(mounted)).toEqual([]);
          await mounted.setProps({ layout });
        }
        expectLayouts(commits(mounted), [{ files: 70, editor: 30 }]);
      },
      PHASE_77,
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
        const resizer = handle(mounted, 'files');
        await pointer.click(resizer);
        expect(activeElement(mounted)).toBe(resizer);
        expect(resizer.hasAttribute('data-focused')).toBe(true);
        expect(resizer.hasAttribute('data-focus-visible')).toBe(false);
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
        const resizer = handle(mounted, 'files');
        await pointer.move(resizer);
        expect(resizer.hasAttribute('data-hovered')).toBe(true);
        await pointer.moveOutside(resizer);
        expect(resizer.hasAttribute('data-hovered')).toBe(false);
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
        const resizer = handle(mounted, 'files');
        expect(resizer.getAttribute('aria-disabled')).toBe('true');
        expect(resizer.hasAttribute('tabindex')).toBe(false);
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
        resizer.focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('Home');
        await pointer.down(resizer);
        await pointer.move(mark(mounted, 241));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);

        await mounted.setProps({ isDisabled: false });
        expect(resizer.getAttribute('tabindex')).toBe('0');
        expect(resizer.getAttribute('aria-disabled')).not.toBe('true');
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
        const resizer = handle(mounted, 'files');
        await pointer.move(resizer);
        await pointer.down(resizer);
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
      'reads a handle as a slider with its name, orientation, bounds, panel and size',
      async ({ mount, spoken }) => {
        await mount({ template: splitter(), props: { panels: BOUNDED } });
        expect(await spoken()).toContain(
          'slider, Files, orientated horizontally, max value 60, min value 10, 1 control, current value 25%',
        );
      },
      PHASE_39,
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
        const resizer = handle(mounted, 'files');
        await pointer.down(resizer);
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
        expect(editor.getAttribute('role')).toBe('slider');
        expect(editor.getAttribute('aria-disabled')).toBe('true');
        expect(editor.hasAttribute('tabindex')).toBe(false);
        expect(editor.hasAttribute('data-disabled')).toBe(true);
        expect(values(editor)).toEqual(['50', '30', '65']);
        expect(editor.getAttribute('aria-valuetext')).toBe('50%');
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
      PHASE_39,
    );

    scenario(
      'a disabled handle takes no press, drag, double-click or hover',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [241] }),
          props: { panels: COLLAPSIBLE, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        const resizer = handle(mounted, 'files');
        await pointer.move(resizer);
        expect(resizer.hasAttribute('data-hovered')).toBe(false);
        await pointer.down(resizer);
        expect(activeElement(mounted)).not.toBe(resizer);
        await pointer.move(mark(mounted, 241));
        expect(mounted.state().isDragging).toBe(false);
        expect(resizer.hasAttribute('data-dragging')).toBe(false);
        await pointer.up();
        await doubleClick(pointer, resizer);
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
        const resizer = handle(mounted, 'files');
        await pointer.down(resizer);
        await pointer.move(mark(mounted, 241));
        await mounted.setProps({ disabledHandleKeys: ['files'] });
        expect(mounted.state().isDragging).toBe(false);
        expect(resizer.hasAttribute('data-dragging')).toBe(false);
        expect(resizer.hasAttribute('data-disabled')).toBe(true);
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
          'slider, Files, orientated horizontally, max value 60, min value 10, 1 control, disabled, current value 25%',
        );
      },
      PHASE_39,
    );
  });

  group('hit area', () => {
    // A handle covers 200 to 202, so its 10 pixels go from 196 to 206.
    const BUTTON = {
      editor: [h('button', { id: 'content', class: 'sp-fill' }, 'Open')],
    };

    scenario(
      'a press beside a handle drags it as a press on it does, and clicks nothing under it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [205, 245], content: BUTTON }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const resizer = handle(mounted, 'files');
        const content = byId(mounted, 'content');
        const clicks = countClicks(content);
        await pointer.down(mark(mounted, 205));
        expect(activeElement(mounted)).toBe(resizer);
        expect(resizer.hasAttribute('data-focus-visible')).toBe(false);
        await pointer.move(mark(mounted, 245));
        expect(resizer.hasAttribute('data-dragging')).toBe(true);
        // Where it was pressed stays under the pointer: 40 pixels, 10%.
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        await pointer.up();
        expect(resizer.hasAttribute('data-dragging')).toBe(false);
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        expect(clicks()).toBe(0);
        // A later click is the content's own.
        await pointer.click(content);
        expect(clicks()).toBe(1);
      },
      PHASE_41,
    );

    scenario(
      'a press beside a handle that doesn’t move focuses it and clicks nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [197, 205], content: BUTTON }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const clicks = countClicks(byId(mounted, 'content'));
        for (const at of [205, 197]) {
          byId(mounted, 'content').focus();
          await pointer.click(mark(mounted, at));
          expect(activeElement(mounted), `${at}`).toBe(
            handle(mounted, 'files'),
          );
        }
        expect(clicks()).toBe(0);
        expect(mounted.events).toEqual([]);
      },
      PHASE_41,
    );

    scenario(
      'a press past the hit area is the content’s',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [209, 245], content: BUTTON }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const clicks = countClicks(byId(mounted, 'content'));
        await pointer.down(mark(mounted, 209));
        await pointer.move(mark(mounted, 245));
        expect(mounted.state().isDragging).toBe(false);
        await pointer.up();
        expect(activeElement(mounted)).not.toBe(handle(mounted, 'files'));
        expect(clicks()).toBe(1);
        expect(mounted.events).toEqual([]);
      },
      PHASE_41,
    );

    scenario(
      'a press the page prevented starts no drag, beside the handle or on it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [205, 245], content: BUTTON }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const resizer = handle(mounted, 'files');
        const prevent = (event: Event) => event.preventDefault();
        byId(mounted, 'content').addEventListener('pointerdown', prevent);
        resizer.addEventListener('pointerdown', prevent);
        for (const target of [mark(mounted, 205), resizer]) {
          await pointer.down(target);
          await pointer.move(mark(mounted, 245));
          expect(mounted.state().isDragging).toBe(false);
          await pointer.up();
        }
        expectLayout(mounted.state().layout, { files: 50, editor: 50 });
        expect(mounted.events).toEqual([]);
      },
      PHASE_41,
    );

    scenario(
      'what is laid over the splitter keeps its presses and its hover, even with its markup in a panel',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({
            marks: [245],
            content: {
              editor: [
                h('div', {
                  id: 'over',
                  popover: 'manual',
                  style:
                    'position: fixed; inset: auto; box-sizing: border-box;' +
                    ' width: 60px; height: 60px; margin: 0; padding: 0; border: 0',
                }),
              ],
            },
          }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const resizer = handle(mounted, 'files');
        const over = byId(mounted, 'over');
        const box = resizer.getBoundingClientRect();
        over.showPopover();
        over.style.left = `${box.left + 1 - 30}px`;
        over.style.top = `${box.top + 10}px`;
        const clicks = countClicks(over);
        await pointer.move(over);
        await pointer.down(over);
        expect(resizer.hasAttribute('data-hovered')).toBe(false);
        expect(activeElement(mounted)).not.toBe(resizer);
        await pointer.up();
        expect(clicks()).toBe(1);
        await pointer.down(over);
        await pointer.move(mark(mounted, 245));
        expect(mounted.state().isDragging).toBe(false);
        await pointer.up();
        expect(mounted.events).toEqual([]);
      },
      PHASE_41,
    );

    scenario(
      'of two handles that run the same way, only the nearer one drags',
      async ({ mount, pointer }) => {
        // Editor is 4 pixels wide: the handles cover 200 to 202 and 206 to
        // 208, and both reach 205.
        const mounted = await mount({
          template: splitter({
            keys: ['files', 'editor', 'preview'],
            marks: [205, 245],
          }),
          props: {
            panels: [{ key: 'files' }, { key: 'editor' }, { key: 'preview' }],
            defaultLayout: { files: 50, editor: 1, preview: 49 },
          },
          events: EVENTS,
        });
        await pointer.down(mark(mounted, 205));
        await pointer.move(mark(mounted, 245));
        expect(handle(mounted, 'editor').hasAttribute('data-dragging')).toBe(
          true,
        );
        expect(handle(mounted, 'files').hasAttribute('data-dragging')).toBe(
          false,
        );
        await pointer.up();
        expectLayouts(commits(mounted), [
          { files: 50, editor: 11, preview: 39 },
        ]);
        expect(activeElement(mounted)).toBe(handle(mounted, 'editor'));
      },
      PHASE_41,
    );

    scenario(
      'a disabled handle has no hit area: a press and a hover beside it are the content’s',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [205, 245], content: BUTTON }),
          props: { panels: TWO, disabledHandleKeys: ['files'] },
          events: EVENTS,
        });
        const clicks = countClicks(byId(mounted, 'content'));
        for (const props of [
          {},
          { disabledHandleKeys: [], isDisabled: true },
        ] as Partial<SplitterProps>[]) {
          await mounted.setProps(props);
          await pointer.move(mark(mounted, 205));
          await pointer.click(mark(mounted, 205));
          expect(handle(mounted, 'files').hasAttribute('data-hovered')).toBe(
            false,
          );
        }
        expect(clicks()).toBe(2);
        expect(mounted.events).toEqual([]);
        expect(mounted.state().isDragging).toBe(false);
      },
      PHASE_41,
    );

    scenario(
      'a touch takes 24 pixels, drags instead of scrolling what it landed on, and shows no cursor',
      async ({ mount, touch }) => {
        // A mouse at 211 is past the hit area; a touch isn't (191 to 213).
        const mounted = await mount({
          template: splitter({
            marks: [211, 251],
            panel: { editor: { style: 'overflow: auto' } },
            content: {
              editor: [h('div', { style: 'width: 2000px; height: 100px' })],
            },
          }),
          props: { panels: TWO },
          events: EVENTS,
        });
        const before = cursor(mounted.part());
        await touch.down(mark(mounted, 211));
        await touch.move(mark(mounted, 251));
        expect(handle(mounted, 'files').hasAttribute('data-dragging')).toBe(
          true,
        );
        expect(cursor(mounted.part())).toBe(before);
        await touch.up();
        expect(panel(mounted, 'editor').scrollLeft).toBe(0);
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);
        expect(handle(mounted, 'files').hasAttribute('data-hovered')).toBe(
          false,
        );
      },
      TOUCH_41,
    );

    scenario(
      'hovering and dragging from beside a handle render nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [205, 245] }),
          props: { panels: TWO },
        });
        const renders = mounted.renderCount();
        await pointer.move(mark(mounted, 205));
        await pointer.down(mark(mounted, 205));
        await pointer.move(mark(mounted, 245));
        await pointer.up();
        expectLayout(mounted.state().layout, { files: 60, editor: 40 });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE_41,
    );
  });

  group('the page’s cursor', () => {
    scenario(
      'a mouse within the hit area marks the handle data-hovered and shows its cursor on the whole page, under the consumer’s own',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [
            h('style', null, '.sp-link { cursor: pointer }'),
            ...splitter({
              marks: [205, 245],
              content: {
                files: [h('span', { id: 'link', class: 'sp-link' }, 'Link')],
              },
            }),
          ],
          props: { panels: TWO },
        });
        const resizer = handle(mounted, 'files');
        const page = mounted.container.ownerDocument.body;
        const before = cursor(page);
        await pointer.move(mark(mounted, 205));
        await expect
          .poll(() => resizer.hasAttribute('data-hovered'))
          .toBe(true);
        expect(cursor(page)).toBe('col-resize');
        expect(cursor(panel(mounted, 'editor'))).toBe('col-resize');
        expect(cursor(resizer)).toBe('col-resize');
        expect(cursor(byId(mounted, 'link'))).toBe('pointer');
        await pointer.move(mark(mounted, 245));
        await expect
          .poll(() => resizer.hasAttribute('data-hovered'))
          .toBe(false);
        expect(cursor(page)).toBe(before);
      },
      PHASE_41,
    );

    scenario(
      'at its smallest and its largest a handle’s cursor points the one way it can go',
      async ({ mount, pointer, keyboard }) => {
        for (const { isVertical = false, dir = 'ltr', cursors } of [
          { cursors: ['col-resize', 'e-resize', 'w-resize'] },
          { dir: 'rtl', cursors: ['col-resize', 'w-resize', 'e-resize'] },
          {
            isVertical: true,
            cursors: ['row-resize', 's-resize', 'n-resize'],
          },
        ]) {
          const mounted = await mount({
            template: splitter({ isVertical, root: { dir } }),
            props: {
              panels: BOUNDED,
              orientation: isVertical ? 'vertical' : 'horizontal',
            },
          });
          const resizer = handle(mounted, 'files');
          const page = mounted.container.ownerDocument.body;
          const shown: string[] = [];
          for (const key of [null, 'Home', 'End']) {
            await pointer.moveOutside(mounted.part());
            await expect
              .poll(() => resizer.hasAttribute('data-hovered'))
              .toBe(false);
            if (key) {
              resizer.focus();
              await keyboard.press(key);
            }
            await pointer.move(resizer);
            await expect
              .poll(() => resizer.hasAttribute('data-hovered'))
              .toBe(true);
            shown.push(cursor(page));
          }
          expect(shown).toEqual(cursors);
          await pointer.moveOutside(mounted.part());
        }
      },
      PHASE_41,
    );

    scenario(
      'the cursor stays on the page through a drag and goes with its release',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: splitter({ marks: [105, 145, 330] }),
          props: { panels: BOUNDED },
        });
        const page = mounted.container.ownerDocument.body;
        const before = cursor(page);
        await pointer.down(mark(mounted, 105));
        expect(cursor(page)).toBe('col-resize');
        await pointer.move(mark(mounted, 145));
        expect(cursor(page)).toBe('col-resize');
        // The panel stops at 60, 240 pixels, and the pointer goes on.
        await pointer.move(mark(mounted, 330));
        expect(cursor(page)).toBe('w-resize');
        await pointer.up();
        await expect.poll(() => cursor(page)).toBe(before);
        expect(handle(mounted, 'files').hasAttribute('data-hovered')).toBe(
          false,
        );
      },
      PHASE_41,
    );
  });

  group('handles that cross', () => {
    /**
     * Files beside a splitter of its own, Code above Terminal, 118 pixels of
     * panels: its handle covers 202 to 402 across and 59 to 61 down, and
     * meets the outer one, 200 to 202 across.
     */
    const crossing = (
      spots: readonly (readonly [number, number])[],
    ): TemplateNode[] =>
      splitter({
        spots,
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
                { part: 'root', class: 'sp-fill sp-v' },
                h('div', {
                  part: 'panel',
                  'data-key': 'code',
                  class: 'sp-panel',
                }),
                h('div', {
                  part: 'handle',
                  'data-key': 'code',
                  class: 'sp-handle',
                  'aria-label': 'Code',
                }),
                h('div', {
                  part: 'panel',
                  'data-key': 'terminal',
                  class: 'sp-panel',
                }),
              ),
            ),
          ],
        },
      });
    const sizes = (mounted: MountedSplitter) =>
      ['files', 'code'].map((key) =>
        Number(handle(mounted, key).getAttribute('aria-valuenow')),
      );

    scenario(
      'a press where two handles meet drags both, each along its own way, and focuses the nearer',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: crossing([
            [204, 60],
            [244, 72],
            [240, 74],
            [200, 60],
          ]),
          props: { panels: TWO },
          events: EVENTS,
        });
        const files = handle(mounted, 'files');
        const code = handle(mounted, 'code');
        const page = mounted.container.ownerDocument.body;
        const before = cursor(page);
        await pointer.move(spot(mounted, 204, 60));
        await expect.poll(() => cursor(page)).toBe('move');
        expect(files.hasAttribute('data-hovered')).toBe(true);
        expect(code.hasAttribute('data-hovered')).toBe(true);

        await pointer.down(spot(mounted, 204, 60));
        expect(activeElement(mounted)).toBe(code);
        await pointer.move(spot(mounted, 244, 72));
        expect(files.hasAttribute('data-dragging')).toBe(true);
        expect(code.hasAttribute('data-dragging')).toBe(true);
        expect(cursor(page)).toBe('move');
        // 40 of 400 pixels across, and 12 of 118 down.
        expect(sizes(mounted)).toEqual([60, 60]);
        await pointer.up();
        expect(files.hasAttribute('data-dragging')).toBe(false);
        expect(code.hasAttribute('data-dragging')).toBe(false);
        expect(sizes(mounted)).toEqual([60, 60]);
        expectLayouts(commits(mounted), [{ files: 60, editor: 40 }]);

        // Now on the outer handle, 240 to 242 across: it takes focus.
        await pointer.down(spot(mounted, 240, 74));
        expect(activeElement(mounted)).toBe(files);
        await pointer.move(spot(mounted, 200, 60));
        await pointer.up();
        expect(sizes(mounted)[0]).toBe(50);
        expect(sizes(mounted)[1]).toBeLessThan(50);
        await pointer.moveOutside(mounted.parts('root')[0]!);
        await expect.poll(() => cursor(page)).toBe(before);
      },
      PHASE_41,
    );

    scenario(
      'away from the crossing only one handle drags, and Escape puts both back where they met',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: crossing([
            [300, 60],
            [340, 72],
            [204, 72],
            [244, 84],
          ]),
          props: { panels: TWO },
          events: EVENTS,
        });
        await pointer.down(spot(mounted, 300, 60));
        await pointer.move(spot(mounted, 340, 72));
        await pointer.up();
        expect(sizes(mounted)).toEqual([50, 60]);
        expect(mounted.events).toEqual([]);

        await pointer.down(spot(mounted, 204, 72));
        await pointer.move(spot(mounted, 244, 84));
        expect(sizes(mounted)).toEqual([60, 70]);
        await keyboard.press('Escape');
        expect(sizes(mounted)).toEqual([50, 60]);
        await pointer.up();
        expect(commits(mounted)).toEqual([]);
      },
      PHASE_41,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the handle with its name and size, and an arrow moves it and reads the new size',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: { landed: /25% Files slider/, moved: /26%/ },
          nvda: { landed: /Files, slider, 25 percent/, moved: /26 percent/ },
        }[screenReader.name];
        const mounted = await mount({
          template: splitter({ isBetween: true }),
          // With bounds, so VoiceOver would read how far the size is between
          // them if it had no text (#478).
          props: { panels: BOUNDED },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.landed);
        // NVDA passes a slider the arrows without being asked (#480).
        await screenReader.press('ArrowRight');
        expect.soft(await screenReader.spoken()).toMatch(heard.moved);
        expect(values(handle(mounted, 'files'))[0]).toBe('26');
      },
      { ...PHASE_39, needs: ['screenReader'] },
    );
  });
});
