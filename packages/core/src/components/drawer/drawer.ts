/**
 * Drawer, from the approved spec (`./spec.md`), step 1: a Dialog that comes
 * from an edge of the screen and that a finger or a mouse drags. Dialog is the
 * dialog: focus, Escape, the backdrop, the inert page, the scroll lock and the
 * closing phase, which waits for the spring that moves the drawer out of sight.
 * The sheet (`./sheet.ts`) is what moves. With `side: 'none'` there is no
 * sheet, and the drawer is Dialog and nothing more.
 *
 * With one size the handle is only a bar to drag, so it is hidden from
 * assistive technology: ARIA allows no name on an element without a role.
 */

import { mergeHandlers } from '../../dom';
import type { DomPartProps } from '../../dom';
import type { SpringOptions } from '../../motion';
import type { ChangeDetails, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { dialog } from '../dialog/dialog';
import type { DialogDismissReason } from '../dialog/dialog';
import { passProps } from '../pass-props';
import { tooltipLink } from '../tooltip/link';
import { createSheet } from './sheet';
import type { SheetSide } from './sheet';

/** The edge a drawer comes from; `none` makes it a plain dialog. */
export type DrawerSide = SheetSide;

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
    });
    return {
      inner,
      sheet,
      open: api.open,
      openForResult: api.openForResult,
      close: api.close,
    };
  },
  expose({ api }) {
    return { ...api.inner.state(), isDragging: api.sheet.isDragging() };
  },
  connect({ props, api }) {
    const side = props.side();
    const state = {
      'data-side': side === 'none' ? undefined : side,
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
          'aria-hidden': 'true',
          'data-open': open['data-open'],
          'data-entering': open['data-entering'],
          'data-exiting': open['data-exiting'],
          ...state,
        },
      },
      title: withState(parts.title),
      description: withState(parts.description),
      close: withState(parts.close),
    };
  },
  agent: {
    kind: 'drawer',
    state: { open: (state) => state.isOpen },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
