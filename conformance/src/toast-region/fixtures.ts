/**
 * What ToastRegion's suites share: the page with a region and a queue, and
 * how scenarios add a toast, find it and wait for it.
 */

import { h, partSelector, rows } from '@uniaria/testing';
import type {
  Mounted,
  RenderedToast,
  ScenarioContext,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { details } from '../menu/fixtures';
import type {
  ToastOptions,
  ToastQueue,
  ToastRegionProps,
  ToastRegionState,
} from './types';

export type MountedRegion = Mounted<ToastRegionProps, ToastRegionState>;
export type Context = ScenarioContext<ToastRegionProps, ToastRegionState>;

export const COMPONENT = 'toast-region';

export const EVENTS = ['toastsChange', 'dismiss'];

/**
 * The region sits at the bottom right, clear of the page's own content, and
 * its toasts stack in document order. `.sc-slow` toasts exit for a minute,
 * so a scenario ends the animation itself (`endExit()`).
 */
export const STYLE = h(
  'style',
  null,
  '.sc-toasts { position: fixed; inset: auto 0 0 auto; width: 220px; height: auto; margin: 0; padding: 0; border: 0; overflow: visible }' +
    ' .sc-toast { height: 40px; box-sizing: border-box; font: 12px/20px sans-serif }' +
    ' @keyframes sc-toast-fade { to { opacity: 0 } }' +
    ' .sc-slow [data-exiting] { animation: sc-toast-fade 60s linear forwards }',
);

export interface RegionOptions {
  readonly hasClose?: boolean;
  /** A text field in each toast. */
  readonly hasField?: boolean;
  /** The `style` of each toast. */
  readonly toastStyle?: string;
  /** Classes on the root besides its own. */
  readonly rootClass?: string;
  /** Called each time the toasts render. */
  readonly onRender?: () => void;
}

/** A region's root, rendering each toast with every part it needs. */
export function region({
  hasClose = true,
  hasField = false,
  toastStyle,
  rootClass = '',
  onRender = () => undefined,
}: RegionOptions = {}): TemplateNode {
  const part = (toast: RenderedToast, name: string) => ({
    part: name,
    'data-key': toast.id,
  });
  return h(
    'div',
    { part: 'root', class: `sc-toasts ${rootClass}`.trim() },
    rows(({ toasts }) => {
      onRender();
      return toasts.map((toast) =>
        h(
          'div',
          {
            ...part(toast, 'toast'),
            class: 'sc-toast',
            ...(toastStyle === undefined ? {} : { style: toastStyle }),
          },
          h('strong', part(toast, 'toastTitle'), String(toast.title)),
          ...(toast.description === undefined
            ? []
            : [
                h(
                  'span',
                  part(toast, 'toastDescription'),
                  String(toast.description),
                ),
              ]),
          ...(toast.action
            ? [
                h(
                  'button',
                  part(toast, 'toastAction'),
                  String(toast.action.label),
                ),
              ]
            : []),
          ...(hasField ? [h('input', { 'aria-label': 'Reply' })] : []),
          ...(hasClose ? [h('button', part(toast, 'toastClose'), '×')] : []),
        ),
      );
    }),
  );
}

/** The page: a text field, a paragraph and the region after them. */
export function page(options?: RegionOptions): TemplateNode[] {
  return [
    STYLE,
    h('input', { id: 'field', 'aria-label': 'Field' }),
    h('p', { id: 'page' }, 'Page'),
    region(options),
  ];
}

export interface Setup {
  readonly mounted: MountedRegion;
  readonly queue: ToastQueue;
}

/** Mounts the page with a queue of its own. */
export async function setUp(
  { mount, create }: Context,
  {
    template = page(),
    props = {},
  }: {
    readonly template?: readonly TemplateNode[];
    readonly props?: Partial<ToastRegionProps>;
  } = {},
): Promise<Setup> {
  const queue = create<ToastQueue>('createToastQueue');
  const mounted = await mount({
    template,
    props: { queue, ...props },
    events: EVENTS,
  });
  return { mounted, queue };
}

/** An item part's element for a toast, or `null`. */
export function find(
  mounted: MountedRegion,
  part: string,
  id: string,
): HTMLElement | null {
  return mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${id}"]`,
  );
}

/** An item part's element for a toast, once it renders. */
export async function rendered(
  mounted: MountedRegion,
  part: string,
  id: string,
): Promise<HTMLElement> {
  await expect
    .poll(() => find(mounted, part, id), { message: `${part} ${id}` })
    .toBeTruthy();
  return find(mounted, part, id)!;
}

/** Adds a toast and waits until it renders. */
export async function put(
  { mounted, queue }: Setup,
  toast: ToastOptions,
): Promise<{ readonly id: string; readonly element: HTMLElement }> {
  const id = queue.add(toast);
  return { id, element: await rendered(mounted, 'toast', id) };
}

/** The ids of the toasts in the page that aren't closing, in document order. */
export function shownIds(mounted: MountedRegion): string[] {
  return mounted
    .parts('toast')
    .filter((element) => !element.hasAttribute('data-exiting'))
    .map((element) => element.dataset.key!);
}

export const expectShown = (mounted: MountedRegion, ids: readonly string[]) =>
  expect.poll(() => shownIds(mounted)).toEqual(ids);

export const dismissals = (mounted: MountedRegion) =>
  details(mounted, 'dismiss');

/** Ends the exit animations running in `element`. */
export function endExit(element: Element): void {
  const animations = element.getAnimations({ subtree: true });
  expect(animations.length).toBeGreaterThan(0);
  for (const animation of animations) animation.finish();
}

/** Waits until an exit animation runs on `element`. */
export const exits = (element: Element) =>
  expect.poll(() => element.getAnimations().length).toBe(1);
