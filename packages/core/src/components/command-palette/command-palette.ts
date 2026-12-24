/**
 * CommandPalette, from the approved spec (`./spec.md`): CommandList in a
 * Dialog, with a button and a keyboard shortcut that open it.
 *
 * - The field takes focus as it opens: it carries `data-autofocus`, which
 *   Dialog reads, so a close button before it doesn't.
 * - The shortcut is registered twice, since a modal dialog pauses the page's
 *   shortcuts, its own too: for the page, and inside the dialog, where it
 *   closes it. A held one toggles once. Opened by it, focus goes back to
 *   where it was, else to the trigger.
 * - A command that ran closes it, once what its action waits for resolves,
 *   if it stayed open since (Menu spec, Pending actions). While it is
 *   closing, nothing runs, so a double click runs a command once.
 * - It starts over once it is closed and its exit is over (Opening and
 *   closing), so nobody sees the list change while it fades.
 * - The list is a menu only from a moment after it shows until it is hidden
 *   (Read as commands): Chromium reports a hidden menu that shows as a menu
 *   that opened, and NVDA then often leaves out the search field (#536).
 */

import {
  ariaKeyshortcuts,
  changeOf,
  partElement,
  registerShortcut,
} from '../../dom';
import type { ActionDetails, ChangeDetails } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { collectionItems, toKeys } from '../agent';
import { createDescendantHold } from '../autocomplete/search';
import { commandList, commandProps } from '../command-list/command-list';
import { dialog } from '../dialog/dialog';
import type { DialogDismissEvent } from '../dialog/dialog';
import { renderedKeysChange } from '../listbox/virtual-list';
import type { RenderedKeys } from '../listbox/virtual-list';
import { passProps } from '../pass-props';

/**
 * How long after the palette shows its list becomes a menu. A browser sends
 * accessibility changes in batches, and in one batch with the list showing
 * the role would count as a menu that opened: two frames were too few on a
 * slow page, 100 ms never were.
 */
const MENU_DELAY = 100;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const commandPalette = defineBehavior({
  name: 'command-palette',
  parts: [
    'trigger',
    'root',
    'title',
    'description',
    'close',
    'label',
    'wrapper',
    'back',
    'input',
    'scroller',
    'list',
    'empty',
  ],
  // It sits outside the dialog (root AGENTS.md → Part markers).
  outsideParts: ['trigger'],
  itemParts: [
    'item',
    'itemLabel',
    'itemText',
    'itemDescription',
    'itemShortcut',
    'itemExtras',
    'group',
    'groupLabel',
    'page',
  ],
  props: {
    ...commandProps,
    // Dialog's.
    isOpen: bindable(false),
    isDismissable: prop(true),
    isKeyboardDismissDisabled: prop(false),
    shouldRestoreFocus: prop(true),
    // Its own.
    shortcut: prop<string | undefined>(undefined, { type: 'string' }),
    shouldCloseOnSelect: prop(true, { attribute: 'close-on-select' }),
  },
  // The only members of setup()'s result consumers may call (Actions).
  actions: ['open', 'close', 'openPage', 'back'],
  events: {
    action: event<string>({ isAction: true }),
    focusChange: event<boolean>(),
    renderedKeysChange,
    dismiss: event<DialogDismissEvent>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const { isOpen, inputValue, page } = props;

    const layer = ctx.use(
      dialog,
      passProps(
        props,
        [
          'isDisabled',
          'isDismissable',
          'isKeyboardDismissDisabled',
          'shouldRestoreFocus',
          'labelledBy',
        ],
        {
          get isOpen() {
            return isOpen.get();
          },
          onOpenChange: (next: boolean, details: ChangeDetails) =>
            isOpen.set(next, details),
          onDismiss: (detail: DialogDismissEvent) =>
            ctx.emit('dismiss', detail),
        },
      ),
      {
        parts: {
          triggerLabel: null,
          triggerDescription: null,
          triggerFrame: null,
          triggerExtras: null,
        },
      },
    );

    const list = ctx.use(
      commandList,
      passProps(
        props,
        [
          'items',
          'getKey',
          'getTextValue',
          'isItemDisabled',
          'getChildren',
          'disabledKeys',
          'getHref',
          'getShortcut',
          'getPageItems',
          'pageAnnouncement',
          'filter',
          'getKeywords',
          'locale',
          'isLoading',
          'loadingDelay',
          'optionCountAnnouncement',
          'pendingAnnouncement',
          'shouldFocusWrap',
          'isDisabled',
          'inputId',
          'listId',
          'virtualizer',
          'itemSize',
          'shouldMeasureItems',
          'overscan',
          'initialItemCount',
        ],
        {
          get inputValue() {
            return inputValue.get();
          },
          onInputChange: (next: string, details: ChangeDetails) =>
            inputValue.set(next, details),
          get page() {
            return page.get();
          },
          onPageChange: (next: string | null, details: ChangeDetails) =>
            page.set(next, details),
          // Without a label, the dialog's title names the field and the
          // list too (Anatomy).
          get labelledBy() {
            return (
              props.labelledBy() ??
              (!ctx.element('label') && layer.api.isRendered('title')
                ? ctx.ids.title
                : undefined)
            );
          },
          onAction: (key: string, details: ActionDetails) =>
            ctx.emit('action', key, details),
          onFocusChange: (isFocusWithin: boolean) =>
            ctx.emit('focusChange', isFocusWithin),
          onRenderedKeysChange: (detail: RenderedKeys) =>
            ctx.emit('renderedKeysChange', detail),
        },
      ),
      { parts: { root: null } },
    );
    list.api.pauseWhile(() => layer.api.isShown() && !isOpen.get());

    // Told of a command sooner, by an arrow key, it is a menu at once.
    const role = createDescendantHold(ctx, true);
    const follow = (isShown: boolean) =>
      role.hold(isShown ? MENU_DELAY : undefined);
    ctx.effect(() => {
      follow(layer.api.isShown());
      return () => role.hold();
    });
    ctx.watch(layer.api.isShown, follow);
    ctx.watch(
      () => list.api.toldKey() !== null,
      (isTold) => {
        if (isTold) role.release();
      },
    );

    // Closed and opened again, a wait from before closes nothing.
    let session = 0;
    ctx.watch(
      () => isOpen.get(),
      (isNowOpen) => {
        if (!isNowOpen) session++;
      },
    );
    list.api.onRun(({ key, event: runEvent, settled }) => {
      if (!isOpen.get() || !props.shouldCloseOnSelect()) return;
      const change = changeOf(
        'option',
        runEvent,
        ctx.itemElement('item', key) ?? partElement(ctx, 'list'),
      );
      if (!settled) {
        isOpen.set(false, change);
        return;
      }
      const opened = session;
      void settled.then((isResolved) => {
        if (!isResolved || session !== opened || !isOpen.get()) return;
        ctx.batch(() => isOpen.set(false, change));
      });
    });

    const startOver = () => {
      if (layer.api.isShown()) return;
      const change = changeOf('reset');
      const text = inputValue.getDefault() ?? '';
      list.api.forget(page.reset({ change }), text);
      if (!inputValue.isControlled()) {
        inputValue.reset({ change });
        return;
      }
      // The owner is asked. Its answer may come after the palette opened
      // again, so the default text shows at once, as typed text does.
      if (text !== list.api.text()) {
        list.api.editing.api.typeText(text, change);
      }
    };
    // Closed, and its exit is over: it starts over, once the dialog closed
    // and focus left the field, which drops a text its owner hasn't taken.
    ctx.watch(layer.api.isShown, (isShown) => {
      if (!isShown) ctx.afterFlush(() => ctx.batch(startOver));
    });

    const toggle = (keyEvent: KeyboardEvent) =>
      ctx.batch(() => {
        const change = changeOf('trigger', keyEvent);
        if (isOpen.get()) isOpen.set(false, change);
        else layer.api.openFromKey(change);
      });
    let unregister: (() => void)[] = [];
    const register = () => {
      for (const each of unregister) each();
      unregister = [];
      const keys = props.shortcut();
      if (!keys || props.isDisabled()) return;
      const root = () => partElement(ctx, 'root');
      const document = (root() ?? partElement(ctx, 'trigger'))?.ownerDocument;
      unregister = [
        registerShortcut(keys, toggle, { document }),
        registerShortcut(keys, toggle, { document, within: root }),
      ];
    };
    ctx.effect(() => {
      register();
      return () => {
        for (const each of unregister) each();
        unregister = [];
      };
    });
    ctx.watch(
      () =>
        [
          props.isDisabled() ? '' : props.shortcut(),
          // Parts may attach late, in another document than the page's.
          partElement(ctx, 'root') !== null,
        ].join(' '),
      register,
    );
    const keyshortcuts = ctx.memo(
      // The platform is known once the trigger attaches, as MenuList's.
      () => [props.shortcut(), !partElement(ctx, 'trigger')] as const,
      (keys, isUnattached) =>
        keys
          ? ariaKeyshortcuts(keys, isUnattached ? { isApple: false } : {})
          : undefined,
    );

    return {
      layer,
      list,
      keyshortcuts,
      isMenu: () => !role.isHeld(),
      open: () => layer.api.open(),
      close: () => layer.api.close(),
      openPage: list.api.openPage,
      back: list.api.back,
      /** An agent's: a command runs without opening the palette, a page does. */
      activate(key: string): boolean {
        const hasRun = list.api.activate(key);
        if (hasRun && list.api.pages.has(key)) layer.api.open();
        return hasRun;
      },
    };
  },
  expose({ api }) {
    const { isOpen, isExiting } = api.layer.state();
    return { ...api.list.state(), isOpen, isExiting };
  },
  connect({ api }) {
    const { trigger, root, title, description, close } = api.layer.connect();
    const { label, wrapper, back, input, scroller, list, empty } =
      api.list.connect();
    const state = api.list.state();
    return {
      trigger: {
        ...trigger,
        attrs: {
          ...trigger.attrs,
          'aria-keyshortcuts': api.keyshortcuts() || undefined,
        },
      },
      root: {
        ...root,
        attrs: {
          ...root.attrs,
          'data-disabled': flag(state.isDisabled),
          'data-empty': flag(state.isEmpty),
          'data-page': flag(state.page !== null),
          'data-loading': label.attrs['data-loading'],
        },
      },
      title,
      description,
      close,
      label,
      wrapper,
      back,
      // Dialog gives it focus on opening (Opening and closing).
      input: { ...input, attrs: { ...input.attrs, 'data-autofocus': '' } },
      scroller,
      list: {
        ...list,
        attrs: { ...list.attrs, role: api.isMenu() ? 'menu' : undefined },
      },
      empty,
    };
  },
  connectItem: ({ api }, part, key) => api.list.connectItem(part, key),
  // The agent bridge's command list (Agent bridge): a command runs without
  // opening the palette.
  agent: {
    kind: 'command-list',
    state: { open: (state) => state.isOpen, page: (state) => state.page },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
      activate: {
        args: ['item'],
        run: (api, [keys]) => api.activate(toKeys(keys)[0] ?? ''),
      },
    },
    items: (api) => collectionItems(api.list.api.collection()),
    isClosed: true,
  },
});
