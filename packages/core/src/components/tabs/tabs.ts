/**
 * Tabs, from the approved spec (`./spec.md`): a `role="tablist"` list whose
 * tabs, and the panels they show, are item parts keyed by the item's key,
 * as Listbox's options are. One tab is always shown: `value` while it names
 * an enabled tab, else the first enabled tab, else the first tab, derived on
 * every read and never reported (Resolved questions 4).
 *
 * Focus roves between the tabs. The tab stop is the shown tab while focus is
 * outside the list, and the focused tab while it is in it (Resolved
 * questions 8), so a value the consumer sets moves the tab stop only once
 * focus leaves. The arrows of the orientation, Home and End move focus,
 * wrapping and skipping disabled tabs, and in automatic activation select
 * the tab they reach; Enter and Space select the focused tab. A press
 * selects on release over the tab it started on (`createPlainItemPress`). This
 * is its own roving focus, not `createRovingFocus`, whose tab stop stays on
 * the item focused last; the list itself takes `tabindex="-1"`, as Listbox's
 * does, or Firefox makes a list that scrolls a tab stop of its own.
 *
 * A panel whose key is no item gets nothing, not even `hidden`, so panels
 * whose tabs a script adds later show until then (Panels). Item props are
 * cached per key, so every change a tab or panel shows is reported with
 * `ctx.invalidateItems()`: the watches below name the keys whose selection,
 * tab stop, focus, hover or press changed.
 *
 * A disabled `<fieldset>` around it disables it as `isDisabled` does (Field
 * spec, A disabled fieldset; owner, 2026-12-08, #362): every tab, with no
 * tab stop and no presses or keys, while the shown panel stays.
 *
 * Added on 2026-12-08 (owner, #362), catching up with UI SDK:
 *
 * - **The selection indicator** (Selection indicator): `dom/indicator.ts`
 *   measures the shown tab, or with `shouldIndicatorFollowHover` the tab
 *   under a mouse or pen while it is over the list, and the list carries
 *   the box as `--tabs-indicator-*` with `data-measured`. A change of the
 *   shown tab writes `data-activation-direction` on the root and the list
 *   in the same batch as the new box, so CSS that skips transitions while
 *   it is `none` places the first box without animating it.
 * - **Find in page** (Find in page): with `isFindable`, hidden panels of
 *   enabled tabs are `hidden="until-found"` where the browser has it,
 *   bound per panel element with `createFindable` from `dom/panel.ts`
 *   while `isFindable` is on; a match selects the tab, reporting
 *   `browser`.
 * - **Link tabs** (Links): an item with an `href` (`getHref`; `data-href`
 *   on the element) gets it on its tab, an `<a>`, unless disabled. A press
 *   selects and leaves the click to the browser. Enter selects as its key
 *   goes down and leaves its default to the browser, whose click for it no
 *   press takes: Chromium and WebKit send a virtual click, which the tab
 *   marks as the key's (`enterClickKey`), and Firefox one with `detail` 1.
 *   Space and, in automatic activation, the arrows select and open it
 *   through its own click (`openLink`), which a press ignores (`detail` 1,
 *   no pointer press). A link that opens elsewhere (`opensElsewhere`: a
 *   modifier, `download`, another `target`) is followed but never
 *   selected, by a press or a key, and an arrow only focuses it; a key
 *   that stays on the shown tab follows nothing again.
 */

import {
  arrowDirection,
  createListCollection,
  defaultAccessors,
} from '../../collections';
import type { ListCollection } from '../../collections';
import {
  changeOf,
  createFieldsetDisabled,
  createFocusWithin,
  createItemHover,
  isComposing,
  isDevelopmentMode,
  followItems,
  isRtl,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomItemPartProps, DomPartProps } from '../../dom';
import { markRecoverable, wasLeft } from '../../dom/focus-recovery';
import {
  createIndicator,
  directionBetween,
  indicatorStyle,
} from '../../dom/indicator';
import type { ActivationDirection } from '../../dom/indicator';
import { followFocusedItem } from '../../dom/item-focus';
import { isAnchorLink, openLink, opensElsewhere } from '../../dom/link';
import { createFindable } from '../../dom/panel';
import { createPlainItemPress } from '../../dom/press';
import type { AgentItem, ChangeOptions, ItemPartProps } from '../../runtime';
import { bindable, defineBehavior, itemId, prop } from '../../runtime';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

type Orientation = 'horizontal' | 'vertical';
type KeyboardActivation = 'automatic' | 'manual';

// Tabs have no typeahead (Keyboard), so no text accessor: an item read from
// the markup carries its tab's text, which names it for agents.
const textValueOf = (item: unknown): string =>
  typeof item === 'object' && item !== null
    ? defaultAccessors.getTextValue(item)
    : '';
const noChildren = (): undefined => undefined;

/** A link tab's address: the item's `href` (Links). */
const defaultGetHref = (item: never): string | undefined => {
  const href: unknown =
    typeof item === 'object' && item !== null
      ? (item as { href?: unknown }).href
      : undefined;
  return typeof href === 'string' ? href : undefined;
};

/** A tab's text, whitespace collapsed, or its `aria-label`. */
const tabText = (element: HTMLElement | null): string =>
  element?.getAttribute('aria-label') ||
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * Runs `check` once the page has loaded and the parts the markup holds
 * have attached, in development: for warnings about markup.
 */
function checkOnceLoaded(
  ctx: { readonly env: { readonly document?: unknown } },
  check: () => void,
): () => void {
  const doc = (ctx.env.document ?? globalThis.document) as Document | undefined;
  if (doc?.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', check, { once: true });
    return () => doc.removeEventListener('DOMContentLoaded', check);
  }
  const timer = setTimeout(check);
  return () => clearTimeout(timer);
}

export const tabs = defineBehavior({
  name: 'tabs',
  parts: ['root', 'label', 'list'],
  itemParts: ['tab', 'panel'],
  props: {
    // The element reads them from its tab parts while the consumer sets
    // none (Resolved questions 5), with a link's `data-href`, since UniAria
    // writes `href` itself (Links).
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'tab',
          fields: { 'data-href': { field: 'href', type: 'text' } },
        },
      },
    }),
    getKey: prop<(item: never) => string>(defaultAccessors.getKey, {
      attribute: false,
    }),
    isItemDisabled: prop<(item: never) => boolean>(
      defaultAccessors.isDisabled,
      { attribute: false },
    ),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    value: bindable<string | null>(null, { type: 'string' }),
    keyboardActivation: prop<KeyboardActivation>('automatic'),
    orientation: prop<Orientation>('horizontal'),
    isDisabled: prop(false),
    // The list's id where it has none of its own; item ids follow it.
    listId: prop<string | undefined>(undefined, {
      type: 'string',
      idOf: 'list',
    }),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    getHref: prop<(item: never) => string | undefined>(defaultGetHref, {
      attribute: false,
    }),
    isFindable: prop(false),
    shouldIndicatorFollowHover: prop(false),
  },
  setup(ctx) {
    const { props } = ctx;
    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(
      ctx,
      () => partElement(ctx, 'root') ?? partElement(ctx, 'list'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const focusWithin = createFocusWithin(ctx, {
      part: 'list',
      isDisabled,
    });

    // Built once per items; the accessors are read with them, as Listbox's.
    const collection = ctx.memo(
      () => [props.items(), props.disabledKeys()] as const,
      (items, disabledKeys): ListCollection<unknown> => {
        const list = createListCollection<unknown>(
          items,
          {
            getKey: props.getKey() as (item: unknown) => string,
            getTextValue: textValueOf,
            isDisabled: props.isItemDisabled() as (item: unknown) => boolean,
            getChildren: noChildren,
          },
          disabledKeys,
        );
        if (isDevelopmentMode && list.duplicates.length > 0) {
          warn(
            `tabs: keys ${list.duplicates.map((key) => `"${key}"`).join(', ')} ` +
              'appear more than once; only the first of each is a tab.',
          );
        }
        return list;
      },
    );
    const isEnabled = (key: string) =>
      !isDisabled() && collection().isEnabled(key);

    // The tab shown (Selection): the value while it names an enabled tab,
    // else the first enabled tab, else the first tab.
    const selectedKey = ctx.memo(
      () => [collection(), props.value.get()] as const,
      (list, value): string | null =>
        value !== null && list.isEnabled(value)
          ? value
          : (list.first() ?? list.options[0]?.key ?? null),
    );

    /** The tab with DOM focus. */
    const focusedKey = ctx.state<string | null>(null);
    // The tab a mouse or pen last entered, held while the pointer stays over
    // the list (Selection indicator).
    const indicatorHoverKey = ctx.state<string | null>(null);

    /** A link tab's address, or `undefined` (Links). */
    const hrefOf = (key: string): string | undefined => {
      const option = collection().get(key);
      if (!option) return undefined;
      const href = (props.getHref() as (item: unknown) => string | undefined)(
        option.item,
      );
      return href || undefined;
    };

    // The focused tab while focus is in the list, else the shown tab; none
    // while no tab can take focus (Focus).
    const tabStop = (): string | null => {
      if (isDisabled()) return null;
      const list = collection();
      const focused = focusedKey.get();
      if (focused !== null && list.isEnabled(focused)) return focused;
      const shown = selectedKey();
      return shown !== null && list.isEnabled(shown) ? shown : null;
    };

    // Item ids are made from the list's id, whoever gave it.
    const base = () => ctx.ids.list;
    const tabElement = (key: string) =>
      ctx.itemElement('tab', key) as HTMLElement | null;
    const isRendered = (part: 'tab' | 'panel', key: string) =>
      ctx.itemElement(part, key) !== null;

    // The label names the list while it is rendered.
    const hasLabel = ctx.state(false);
    partEffect(ctx, 'label', () => {
      hasLabel.set(true);
      return () => hasLabel.set(false);
    });

    /** Selects a tab, unless it is shown already or can't be selected. */
    const select = (key: string, change: ChangeOptions): boolean => {
      if (key === selectedKey()) return true;
      if (!isEnabled(key)) return false;
      return props.value.set(key, change);
    };

    // The link tab whose Enter is down: the browser's click for the key
    // follows the link, and the key has selected already (Links).
    let enterClickKey: string | null = null;

    const press = createPlainItemPress(ctx, {
      part: 'tab',
      isDisabled: (key) => !isEnabled(key),
      onPress: (key, pressEvent) => {
        // Chromium and WebKit send Enter's click as a virtual one: the key
        // has selected, and a controlled value would be asked again.
        if (enterClickKey === key && pressEvent.pointerType === 'virtual') {
          enterClickKey = null;
          return;
        }
        // A link opened elsewhere leaves this page, and the tab, as it is
        // (Links).
        const element = tabElement(key);
        if (element && opensElsewhere(pressEvent, element)) return;
        select(key, changeOf('option', pressEvent));
      },
    });

    // The indicator measures the shown tab, or the hovered one while it
    // follows hover (Selection indicator).
    const indicatedKey = (): string | null => {
      const hovered = props.shouldIndicatorFollowHover()
        ? indicatorHoverKey.get()
        : null;
      return hovered !== null && isEnabled(hovered) ? hovered : selectedKey();
    };
    const indicator = createIndicator(ctx, {
      part: 'list',
      itemPart: 'tab',
      target: () => {
        const key = indicatedKey();
        return key === null ? null : tabElement(key);
      },
    });
    const direction = ctx.state<ActivationDirection>('none');
    const measureAfterFlush = () =>
      ctx.afterFlush(() => ctx.batch(indicator.measure));
    // The direction goes with the new box, in one batch (Selection
    // indicator), once the binder has written the change.
    ctx.watch(selectedKey, (key, previous) => {
      ctx.afterFlush(() =>
        ctx.batch(() => {
          direction.set(
            directionBetween(
              previous === null ? null : tabElement(previous),
              key === null ? null : tabElement(key),
              props.orientation(),
            ),
          );
          indicator.measure();
        }),
      );
    });
    ctx.watch(indicatedKey, measureAfterFlush);
    ctx.watch(collection, measureAfterFlush);
    ctx.watch(props.orientation, measureAfterFlush);

    // Find in page (Find in page): each panel bound as it attaches.
    const findable = createFindable(ctx);
    const panelHidden = (key: string): string | undefined =>
      findable.hidden(
        ctx.itemElement('panel', key) as Element | null,
        selectedKey() === key,
        props.isFindable() && isEnabled(key),
      );
    // Bound only while `isFindable` is on: a panel otherwise gets no
    // observer and no `beforematch` listener.
    const panels = new Map<string, HTMLElement>();
    const unbinds = new Map<string, () => void>();
    const bindPanel = (key: string, element: HTMLElement) => {
      unbinds.get(key)?.();
      unbinds.set(
        key,
        findable.bind(element, {
          // A panel with no tab is left alone (Panels).
          hidden: () => (collection().get(key) ? panelHidden(key) : undefined),
          onReveal: (event) => {
            select(key, changeOf('browser', event));
          },
        }),
      );
    };
    const unbindPanel = (key: string) => {
      unbinds.get(key)?.();
      unbinds.delete(key);
    };
    ctx.itemEffect('panel', (key, element) => {
      panels.set(key, element as HTMLElement);
      if (props.isFindable()) bindPanel(key, element as HTMLElement);
      return () => {
        panels.delete(key);
        unbindPanel(key);
      };
    });
    ctx.watch(props.isFindable, (isOn) => {
      for (const [key, element] of panels) {
        if (isOn) bindPanel(key, element);
        else unbindPanel(key);
      }
    });

    // Each change a tab or panel shows names its keys (see the module notes).
    followItems(ctx, selectedKey);
    followItems(ctx, tabStop);
    /** The tab that had focus last, which may have left the page. */
    let heldTab: HTMLElement | null = null;
    /** A tab took focus. */
    const enterTab = (active: EventTarget | null, key: string) => {
      const element = tabElement(key);
      if (!element || active !== element) return;
      focusedKey.set(key);
      // Focus moves to the tab now shown once it leaves (Focus).
      heldTab = element;
      markRecoverable(element);
    };
    const noteLeft = followFocusedItem(ctx, focusedKey, {
      part: 'tab',
      keys: () => collection().keys,
      element: tabElement,
      canFocus: (key) => collection().isEnabled(key),
      root: () => partElement(ctx, 'list'),
      enter: enterTab,
    });
    followItems(ctx, () =>
      focusWithin.isFocusVisible() ? focusedKey.get() : null,
    );
    // Every tab follows it, from a prop or a fieldset.
    ctx.watchItems(isDisabled);
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) indicatorHoverKey.set(null);
    });
    // Every panel's `hidden` follows them: support, known once a panel
    // attaches, and the panel the browser is revealing.
    ctx.watchItems(findable.canFind);
    ctx.watchItems(findable.revealingPanel);

    /**
     * Moves focus to a tab after a key, and scrolls it into view for a list
     * that scrolls (Keyboard). Returns whether the tab is there to take it.
     */
    const moveTo = (key: string): boolean => {
      const element = tabElement(key);
      if (!element) return false;
      element.focus({ preventScroll: true });
      ctx.afterFlush(() => {
        tabElement(key)?.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
        });
      });
      return true;
    };

    /** Keys on a focused tab (Keyboard). */
    const onTabKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (!isEnabled(key)) return;
      // Alt+ArrowLeft is Back on Windows: modified keys stay the browser's.
      if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
      if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
        const element = tabElement(key);
        if (element && isAnchorLink(element)) {
          // Enter keeps its default: the browser follows the link with a
          // click of its own, whose shape differs between engines, so the
          // key selects rather than the click (Links).
          // A link opened elsewhere (Shift, `download`, another `target`)
          // selects nothing, as a click on it doesn't.
          const isSelecting = !opensElsewhere(keyEvent, element);
          if (keyEvent.key === 'Enter') {
            if (keyEvent.repeat) return;
            enterClickKey = key;
            if (isSelecting) select(key, changeOf('option', keyEvent));
            return;
          }
          // Browsers follow a link on Enter alone: Space opens it through
          // its click, which a press ignores.
          keyEvent.preventDefault();
          if (keyEvent.repeat) return;
          if (isSelecting) select(key, changeOf('option', keyEvent));
          openLink(element, keyEvent);
          return;
        }
        // Manual activation selects here; automatic already has. Prevented
        // either way, so a button's own click doesn't press it again.
        keyEvent.preventDefault();
        if (!keyEvent.repeat) select(key, changeOf('option', keyEvent));
        return;
      }
      const list = collection();
      const isVertical = props.orientation() === 'vertical';
      // Right to left, the horizontal arrows swap: read from the list's
      // direction when the key is pressed.
      const element = partElement(ctx, 'list') ?? tabElement(key);
      const direction = arrowDirection(keyEvent.key, {
        axis: isVertical ? 'vertical' : 'horizontal',
        isRtl: !isVertical && isRtl(element),
      });
      let target: string | null;
      if (direction !== null) {
        target =
          direction > 0 ? list.next(key, true) : list.previous(key, true);
      } else if (keyEvent.key === 'Home') {
        target = list.first();
      } else if (keyEvent.key === 'End') {
        target = list.last();
      } else {
        return;
      }
      keyEvent.preventDefault();
      if (target === null || !moveTo(target)) return;
      if (props.keyboardActivation() === 'automatic') {
        // A key that stays on the tab (Home on the first, an arrow with one
        // tab enabled) neither selects nor follows its link again; nor does
        // a link that opens elsewhere, which focus only reaches (Links).
        const element = tabElement(target);
        if (target === key) return;
        if (element && isAnchorLink(element)) {
          if (opensElsewhere({}, element)) return;
          select(target, changeOf('navigation', keyEvent));
          // A link tab follows its link, so a router sees the navigation.
          openLink(element);
          return;
        }
        select(target, changeOf('navigation', keyEvent));
      }
    };

    const hover = createItemHover(ctx, {
      part: 'tab',
      isDisabled: (key) => !isEnabled(key),
    });

    const tabHandlers = mergeHandlers(
      {
        mousedown(mouseEvent, key) {
          // A disabled tab keeps focus where it was rather than dropping
          // it to the body.
          if (!isEnabled(key)) mouseEvent.preventDefault();
        },
        focusin: (focusEvent, key) => enterTab(focusEvent.target, key),
        focusout(focusEvent, key) {
          const element = tabElement(key);
          if (focusEvent.target !== element) return;
          noteLeft(key);
          if (focusedKey.get() === key) focusedKey.set(null);
          // Chromium reports a focused tab's removal as focus leaving for
          // nowhere while the tab is still connected, so the watchers
          // below find no focused tab: once the removal is done, focus
          // moves to the tab now shown (Focus).
          if (focusEvent.relatedTarget !== null || !element) return;
          element.ownerDocument.defaultView?.setTimeout(() => {
            if (!element.isConnected) ctx.afterFlush(() => focusShown(element));
          });
        },
        keydown: (keyEvent, key) => onTabKeyDown(key, keyEvent),
        // Enter's click comes before its key goes up, if at all: Firefox's
        // is no press, and a listener can prevent it.
        keyup(keyEvent) {
          if (keyEvent.key === 'Enter') enterClickKey = null;
        },
        pointerenter(pointerEvent, key) {
          if (hover.canHover(key, pointerEvent)) indicatorHoverKey.set(key);
        },
      },
      hover.handlers,
      press.handlers,
    );

    /**
     * Focus on the list itself, from a click beside the tabs or a script,
     * goes on to the tab stop, as Listbox's does.
     */
    const onListFocusIn = (focusEvent: FocusEvent) => {
      if (focusEvent.target !== partElement(ctx, 'list')) return;
      const key = tabStop();
      if (key !== null) tabElement(key)?.focus({ preventScroll: true });
    };

    /**
     * The pointer left the list: the indicator goes back to the shown tab.
     * Only the list's own leave reaches it (React passes the `pointerout`
     * its `onPointerLeave` comes from, whose target is the tab left).
     */
    const onListPointerLeave = () => {
      indicatorHoverKey.set(null);
    };

    /**
     * Moves focus to the tab now shown, unless focus went elsewhere, or a person
     * is about to send it there (#726).
     */
    const focusShown = (from: HTMLElement | null) => {
      if (wasLeft(from)) return;
      const shown = selectedKey();
      const element = shown === null ? null : tabElement(shown);
      if (!element) return;
      const doc = element.ownerDocument;
      const active = doc.activeElement;
      if (active !== from && active !== doc.body && active !== null) return;
      element.focus({ preventScroll: true });
    };

    // The focused tab went away or became disabled: focus moves to the tab
    // now shown (Focus), once the binder has written its tab stop.
    ctx.watch(collection, (next) => {
      const key = focusedKey.get();
      if (key === null || next.isEnabled(key)) return;
      // Now: a new tab may take focus until then.
      const from = heldTab;
      focusedKey.set(null);
      ctx.afterFlush(() => focusShown(from));
    });
    // Its element went away while its item stayed: no focusout comes.
    ctx.itemEffect('tab', (key) => () => {
      if (focusedKey.get() !== key) return;
      const from = heldTab;
      queueMicrotask(() => {
        if (focusedKey.get() !== key || tabElement(key) !== null) return;
        ctx.batch(() => focusedKey.set(null));
        ctx.afterFlush(() => focusShown(from));
      });
    });
    // A row that unmounts under a resting pointer gets no pointerleave.
    ctx.itemEffect('tab', (key) => () => {
      if (indicatorHoverKey.get() === key) indicatorHoverKey.set(null);
    });

    if (isDevelopmentMode) {
      // The list needs a name (Anatomy).
      ctx.effect(() =>
        checkOnceLoaded(ctx, () => {
          const list = partElement(ctx, 'list');
          if (
            !list ||
            list.hasAttribute('aria-label') ||
            list.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'tabs: the list has no name. Render a label part, or give it ' +
              'labelledBy or an aria-label.',
          );
        }),
      );
      // A panel whose key is no item is left alone (Panels).
      let hasWarned = false;
      ctx.itemEffect('panel', (key) =>
        checkOnceLoaded(ctx, () => {
          if (hasWarned || collection().get(key)) return;
          hasWarned = true;
          warn(
            `tabs: the panel "${key}" has no tab, so it is left alone and ` +
              'shown. Add an item with its key, or a tab part in the markup.',
          );
        }),
      );
    }

    return {
      isDisabled,
      collection,
      selectedKey,
      tabStop,
      focusedKey: () => focusedKey.get(),
      hoveredKey: hover.hoveredKey,
      pressedKey: press.pressedKey,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: () =>
        focusWithin.isFocusWithin() && focusWithin.isFocusVisible(),
      hasLabel: () => hasLabel.get(),
      base,
      isRendered,
      tabHandlers,
      listHandlers: {
        focusin: onListFocusIn,
        pointerleave: onListPointerLeave,
      },
      hrefOf,
      panelHidden,
      indicatorBox: indicator.box,
      direction: () => direction.get(),
      /** Selects a tab as a press does: the agent bridge's path. */
      select,
      /**
       * `type="button"` on a `<button>` without a type of its own (Anatomy),
       * so a tab inside a form doesn't submit it.
       */
      buttonType(key: string): string | undefined {
        const element = tabElement(key);
        if (element?.localName !== 'button') return undefined;
        const type = element.getAttribute('type');
        return type === null || type === 'button' ? 'button' : undefined;
      },
      /**
       * The tabs as agents see them: each one's key and its text, the
       * item's, else its tab's, as a screen reader reads it.
       */
      agentItems: (): AgentItem[] =>
        collection().options.map((option) => ({
          value: option.key,
          label:
            option.textValue || tabText(tabElement(option.key)) || option.key,
          isDisabled: option.isDisabled || isDisabled(),
        })),
    };
  },
  expose({ props, api }) {
    return {
      value: props.value.get(),
      selectedKey: api.selectedKey(),
      focusedKey: api.tabStop(),
      isDisabled: api.isDisabled(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
    };
  },
  connect({ props, ids, api }) {
    const orientation = props.orientation();
    // Every named part, so the box around the tabs and the label can be
    // styled by them.
    const state = {
      'data-orientation': orientation,
      'data-disabled': flag(api.isDisabled()),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const box = api.indicatorBox();
    const activationDirection = api.direction();
    const list: DomPartProps = {
      attrs: {
        id: ids.list,
        role: 'tablist',
        // Firefox makes a list that scrolls a tab stop of its own; the tabs
        // are the stop, as in Listbox.
        tabindex: '-1',
        'aria-orientation': orientation,
        'aria-labelledby': references(
          api.hasLabel() ? ids.label : undefined,
          props.labelledBy(),
        ),
        ...state,
        'data-measured': flag(box !== null),
        'data-activation-direction': activationDirection,
      },
      style: indicatorStyle('tabs-indicator', box),
      on: api.listHandlers,
    };
    return {
      root: {
        attrs: { ...state, 'data-activation-direction': activationDirection },
      },
      label: { attrs: { id: ids.label, ...state } },
      list,
    };
  },
  connectItem({ props, api }, part, key) {
    const item = api.collection().get(key);
    // No tab for it yet: left alone, so it shows (Panels).
    if (!item) return { attrs: {} };
    const base = api.base();
    const isShown = api.selectedKey() === key;
    const isListDisabled = api.isDisabled();
    const orientation = props.orientation();
    if (part === 'panel') {
      return {
        attrs: {
          id: itemId(base, 'panel', key),
          role: 'tabpanel',
          'aria-labelledby': api.isRendered('tab', key)
            ? itemId(base, 'tab', key)
            : undefined,
          // A screen-reader user reaches the start of its content by Tab
          // (Resolved questions 3).
          tabindex: isShown ? '0' : undefined,
          // `until-found` while findable (Find in page).
          hidden: api.panelHidden(key),
          'data-selected': flag(isShown),
          'data-disabled': flag(isListDisabled),
          'data-orientation': orientation,
        },
      };
    }
    const isDisabled = isListDisabled || item.isDisabled;
    const isFocused = api.focusedKey() === key;
    const type = api.buttonType(key);
    const href = api.hrefOf(key);
    const tab: DomItemPartProps = {
      attrs: {
        id: itemId(base, 'tab', key),
        role: 'tab',
        // Left out, not `undefined`, which would take the consumer's away.
        ...(type === undefined ? {} : { type }),
        'aria-selected': String(isShown),
        'aria-controls': api.isRendered('panel', key)
          ? itemId(base, 'panel', key)
          : undefined,
        tabindex: api.tabStop() === key ? '0' : '-1',
        // Never `disabled`: the tab stays in the tree for browse mode.
        'aria-disabled': isDisabled ? 'true' : undefined,
        // Only a link tab's: a disabled link has none, so nothing follows
        // it (Links).
        ...(href === undefined ? {} : { href: isDisabled ? undefined : href }),
        'data-link': flag(href !== undefined),
        'data-selected': flag(isShown),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isFocusVisible()),
        'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
        'data-pressed': flag(api.pressedKey() === key),
        'data-disabled': flag(isDisabled),
        'data-orientation': orientation,
      },
      on: api.tabHandlers,
    };
    return tab as ItemPartProps;
  },
  // The agent bridge's tabs (agent bridge spec, Components): a closed list
  // of its tabs that hides what the others hold, so a step may choose one
  // to reach a component behind it (`reveals`).
  agent: {
    kind: 'tabs',
    state: { value: (state) => state.selectedKey },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [key]) =>
          key === null || key === undefined
            ? false
            : api.select(String(key), changeOf('action')),
      },
    },
    items: (api) => api.agentItems(),
    labelPart: 'list',
    isClosed: true,
    reveals: true,
  },
});
