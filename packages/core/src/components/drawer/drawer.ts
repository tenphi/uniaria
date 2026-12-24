/**
 * Drawer, from the approved spec (`./spec.md`), steps 1 and 2: a Dialog that comes
 * from an edge of the screen and that a finger or a mouse drags. Dialog is the
 * dialog: focus, Escape, the backdrop, the inert page, the scroll lock and the
 * closing phase, which waits for the spring that moves the drawer out of sight.
 * The sheet (`./sheet.ts`) is what moves. With `side: 'none'` there is no
 * sheet, and the drawer is Dialog and nothing more.
 *
 * With one size the handle is only a bar to drag, so it is hidden from
 * assistive technology: ARIA allows no name on an element without a role. With
 * two or more it is a slider that goes from one snap point to the next.
 */

import {
  changeOf,
  createFocus,
  isDevelopmentMode,
  localeOf,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
  watchLanguage,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import type { SpringOptions } from '../../motion';
import type { ChangeDetails, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { dialog } from '../dialog/dialog';
import type { DialogDismissReason } from '../dialog/dialog';
import { passProps } from '../pass-props';
import { tooltipLink } from '../tooltip/link';
import { createSheet } from './sheet';
import type { SheetSide, SnapReason } from './sheet';

/** The edge a drawer comes from; `none` makes it a plain dialog. */
export type DrawerSide = SheetSide;

/**
 * A size a drawer rests at: a share of the screen, a length, or `'full'`, its
 * own size.
 */
export type SnapPoint = 'full' | `${number}%` | `${number}px` | `${number}rem`;

/** Why the user closed the drawer: Dialog's reasons, and `drag`, a swipe. */
export type DrawerDismissReason = DialogDismissReason | 'drag';

export interface DrawerDismissEvent {
  readonly reason: DrawerDismissReason;
  /** The submitter's `value` for `'submit'`, else `''`. */
  readonly returnValue: string;
}

/** UI SDK's spring, fitted to recordings of iOS sheets. */
const SPRING: SpringOptions = { response: 0.34, dampingRatio: 1 };

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const drawer = defineBehavior({
  name: 'drawer',
  parts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
    'root',
    'handle',
    'title',
    'description',
    'close',
  ],
  outsideParts: [
    'trigger',
    'triggerLabel',
    'triggerDescription',
    'triggerFrame',
    'triggerExtras',
  ],
  links: [tooltipLink],
  actions: ['open', 'openForResult', 'close'],
  props: {
    isOpen: bindable(false),
    isDismissable: prop(true),
    isKeyboardDismissDisabled: prop(false),
    role: prop<'dialog' | 'alertdialog'>('dialog', {
      attribute: false,
      adopt: { part: 'root', attribute: 'role' },
    }),
    isDisabled: prop(false),
    shouldRestoreFocus: prop(true),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
    side: prop<DrawerSide>('bottom'),
    // A string is the attribute's: `snap-points="50% full"`.
    snapPoints: prop<readonly SnapPoint[] | string>(['full'], {
      type: 'string',
    }),
    // `null` is the first in the list.
    snapPoint: bindable<SnapPoint | null>(null, { type: 'string' }),
    getSnapPointText: prop<
      ((snapPoint: SnapPoint, percent: number) => string) | undefined
    >(undefined, { attribute: false }),
    // `null` is a value: the drawer doesn't move by itself.
    spring: prop<SpringOptions | null>(SPRING, {
      attribute: false,
      nullAttribute: 'none',
    }),
    isDragDisabled: prop(false),
  },
  events: {
    dismiss: event<DrawerDismissEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const isOpen = props.isOpen;
    const inner = ctx.use(
      dialog,
      passProps(
        props,
        [
          'isDismissable',
          'isKeyboardDismissDisabled',
          'role',
          'isDisabled',
          'shouldRestoreFocus',
          'labelledBy',
          'describedBy',
        ],
        {
          get isOpen() {
            return isOpen.get();
          },
          onOpenChange: (isNowOpen: boolean, details: ChangeDetails) => {
            isOpen.set(isNowOpen, details);
          },
          onDismiss: (detail: DrawerDismissEvent) =>
            ctx.emit('dismiss', detail),
        },
      ),
      { links: [tooltipLink] },
    );
    const { api } = inner;

    const snapPoints = ctx.memo(
      () => [props.snapPoints()] as const,
      (list): readonly SnapPoint[] => {
        const all = (
          typeof list === 'string' ? list.split(/\s+/).filter(Boolean) : list
        ) as readonly SnapPoint[];
        return all.length > 0 ? all : ['full'];
      },
    );
    /** Nobody chose one since it opened. */
    const isAtStart = ctx.state(true);
    /** The one asked for, by its owner or in the drawer; `null` for none. */
    const chosen = () =>
      isAtStart.get() &&
      !props.snapPoint.isControlled() &&
      props.snapPoint.getDefault() === undefined
        ? null
        : props.snapPoint.get();
    /** The one it rests at; the first for `null` and one not in the list. */
    const snapPoint = (): SnapPoint => {
      const all = snapPoints();
      const point = chosen();
      return point !== null && all.includes(point) ? point : all[0]!;
    };
    if (isDevelopmentMode) {
      const check = () => {
        const point = chosen();
        if (point && !snapPoints().includes(point)) {
          warn(
            `drawer: snapPoint "${point}" isn't in snapPoints ` +
              `(${snapPoints().join(', ')}), so the first one counts.`,
          );
        }
      };
      ctx.effect(check);
      ctx.watch(() => `${chosen()} ${snapPoints().join(' ')}`, check);
    }
    /** Asks for `point`; `false` when the change was cancelled. */
    const snapTo = (
      point: SnapPoint,
      reason: SnapReason | 'action' | 'reset',
      domEvent?: Event,
    ): boolean => {
      let isCanceled = false;
      const change = {
        ...changeOf(reason, domEvent, partElement(ctx, 'handle')),
        cancel: () => {
          isCanceled = true;
        },
      };
      ctx.batch(() => {
        if (props.snapPoint.set(point, change)) {
          isAtStart.set(reason === 'reset');
        }
      });
      return !isCanceled;
    };
    // Closed and out of sight, it starts over.
    ctx.watch(api.isShown, (isShown) => {
      if (isShown) return;
      ctx.afterFlush(() => {
        if (api.isShown()) return;
        const first = snapPoints()[0]!;
        const start = props.snapPoint.getDefault() ?? first;
        if (snapPoint() !== start) snapTo(start, 'reset');
      });
    });
    const sheet = createSheet(ctx, {
      part: 'root',
      handle: 'handle',
      isShown: api.isShown,
      isOpen: () => isOpen.get(),
      side: props.side,
      spring: props.spring,
      isDragDisabled: props.isDragDisabled,
      isDismissable: props.isDismissable,
      onDismiss: api.dismissByDrag,
      snapPoints,
      snapPoint,
      onSnap: (point, reason, domEvent) =>
        snapTo(point as SnapPoint, reason, domEvent),
    });

    const handleFocus = createFocus(ctx, 'handle');

    // The language a size is read in, once the handle is a slider.
    const language = ctx.state('en-US');
    partEffect(
      ctx,
      'root',
      (root) => {
        const read = () => language.set(localeOf(root) ?? 'en-US');
        read();
        return watchLanguage(root.ownerDocument, () => ctx.batch(read));
      },
      () => sheet.slider() !== null,
    );
    const percent = ctx.memo(
      () => [language.get()] as const,
      (locale) => new Intl.NumberFormat(locale, { style: 'percent' }),
    );
    const snapPointText = (share: number) =>
      props.getSnapPointText()?.(snapPoint(), share) ??
      percent().format(share / 100);

    return {
      inner,
      sheet,
      handleFocus,
      snapPoint,
      snapPointText,
      setSnapPoint: (point: string) =>
        snapPoints().includes(point as SnapPoint) &&
        snapTo(point as SnapPoint, 'action'),
      open: api.open,
      openForResult: api.openForResult,
      close: api.close,
    };
  },
  expose({ api }) {
    return {
      ...api.inner.state(),
      snapPoint: api.snapPoint(),
      isDragging: api.sheet.isDragging(),
    };
  },
  connect({ props, api }) {
    const side = props.side();
    const state = {
      'data-side': side === 'none' ? undefined : side,
      'data-snap-point': side === 'none' ? undefined : api.snapPoint(),
      'data-dragging': flag(api.sheet.isDragging()),
      'data-drag-disabled': flag(props.isDragDisabled()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const parts = api.inner.connect();
    const open = parts.title.attrs;
    const root: DomPartProps = parts.root;
    const slider = api.sheet.slider();
    const isUpright = side === 'bottom' || side === 'top';
    return {
      ...parts,
      trigger: withState(parts.trigger),
      triggerFrame: withState(parts.triggerFrame),
      triggerExtras: withState(parts.triggerExtras),
      root: {
        ...withState(root),
        on: mergeHandlers(root.on ?? {}, api.sheet.handlers),
      },
      handle: {
        attrs: {
          'aria-hidden': slider ? undefined : 'true',
          role: slider ? 'slider' : undefined,
          tabindex: slider ? '0' : undefined,
          // None at the top: VoiceOver's "more" is then Right, which makes
          // it larger, and not Up, which makes it smaller. Most that move
          // sideways say vertical, for the other way round (#530).
          'aria-orientation':
            !slider || side === 'top'
              ? undefined
              : isUpright || slider.hasUpAndDown
                ? 'vertical'
                : 'horizontal',
          'aria-valuemin': slider?.min.toString(),
          'aria-valuemax': slider?.max.toString(),
          'aria-valuenow': slider?.now.toString(),
          'aria-valuetext': slider ? api.snapPointText(slider.now) : undefined,
          'data-open': open['data-open'],
          'data-entering': open['data-entering'],
          'data-exiting': open['data-exiting'],
          'data-focus-visible': flag(api.handleFocus.isFocusVisible()),
          ...state,
        },
        on: mergeHandlers(api.sheet.handleHandlers, api.handleFocus.handlers),
      },
      title: withState(parts.title),
      description: withState(parts.description),
      close: withState(parts.close),
    };
  },
  agent: {
    kind: 'drawer',
    state: {
      open: (state) => state.isOpen,
      snapPoint: (state) => state.snapPoint,
    },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
      setSnapPoint: {
        args: ['text'],
        run: (api, [point]) => api.setSnapPoint(String(point)),
        isShown: (api) => api.sheet.slider() !== null,
      },
    },
  },
});
