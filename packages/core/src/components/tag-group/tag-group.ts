/**
 * TagGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="grid"` list whose tags are `row` item parts, one per item of
 * `items`, each with one `gridcell` that may hold a remove button
 * (Resolved questions 1 and 2). While empty, the list is a `group` with a
 * tab stop, described by the empty part (Resolved questions 8).
 *
 * - Focus roves between the tags (`createRovingFocus`): all four arrows in
 *   reading order, wrapping with `shouldFocusWrap`, Home, End and
 *   typeahead (`allowsTypeahead`). Disabled tags take focus too, unless the
 *   whole group is disabled (Resolved questions 9). Recovery moves focus
 *   off a tag whose item left `items`, to `getFocusFallback()` once no
 *   enabled tag is left (TagField's input).
 * - A press, Enter or Space selects or toggles a selectable tag
 *   (`createSelection`, `allowsEmptySelection`), then reports `action`.
 * - Delete, Backspace and a press on `tagRemove` only ask (`remove`): the
 *   consumer takes the item out of `items`. Once it has, TagGroup announces
 *   the removal politely; the request is forgotten at that change either
 *   way, so a refusal says nothing (Removal, Resolved questions 6).
 * - A press on `tagRemove` doesn't press its tag (`createItemPress`'s
 *   `part`, nested presses) and leaves focus where it is.
 * - A removable tag is described by `removeDescription` only while the
 *   last input was a keyboard, or a screen reader without touch
 *   (`createDescription`'s `isKeyboardOnly`).
 *
 * Item props are cached per key, so every change a tag shows is reported
 * with `ctx.invalidateItems()`.
 *
 * A disabled `<fieldset>` around it disables it as `isDisabled` does (Field
 * spec, A disabled fieldset; owner, 2026-12-08, #362): its Field follows
 * the set, and the list and every tag read their disabled state from it.
 */

import { createListCollection, createSelection } from '../../collections';
import type { ListCollection } from '../../collections';
import {
  announce,
  changeOf,
  createDescription,
  createFocusWithin,
  createItemPress,
  createRovingFocus,
  holdsFocusable,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomPartProps, PressEvent } from '../../dom';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { collectionItems, listValue, toKeys } from '../agent';
import { labelControl, labellingProps } from '../field/labelling';
import { keysOf } from '../listbox/keys';

export type TagGroupSelectionMode = 'none' | 'single' | 'multiple';

/** The item shape the accessors read by default. */
interface DefaultItem {
  readonly key?: string;
  readonly textValue?: string;
  readonly isDisabled?: boolean;
}

const defaultGetKey = (item: never): string =>
  String((item as DefaultItem).key);
const defaultGetTextValue = (item: never): string =>
  (item as DefaultItem).textValue ?? '';
const defaultIsItemDisabled = (item: never): boolean =>
  (item as DefaultItem).isDisabled === true;
const defaultRemoveAnnouncement = (labels: readonly string[]): string =>
  `Removed ${labels.join(', ')}`;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** Keys present in one list and not the other. */
function difference(
  a: readonly string[],
  b: readonly string[],
): readonly string[] {
  const inA = new Set(a);
  const inB = new Set(b);
  return [
    ...a.filter((key) => !inB.has(key)),
    ...b.filter((key) => !inA.has(key)),
  ];
}

/** Whether a key event carries Ctrl, Alt or Meta. */
const hasCommandKey = (keyEvent: KeyboardEvent) =>
  keyEvent.ctrlKey || keyEvent.altKey || keyEvent.metaKey;

export const tagGroup = defineBehavior({
  name: 'tag-group',
  parts: ['root', 'label', 'list', 'description', 'error', 'empty'],
  itemParts: ['tag', 'tagCell', 'tagLabel', 'tagDescription', 'tagRemove'],
  props: {
    // The element reads them from its tags while the consumer sets none: a
    // tag's text from `data-text-value`, else its label, else the tag
    // without its remove button (Adapter surface).
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'tag',
          textPart: 'tagLabel',
          textExcludes: ['tagRemove'],
        },
      },
    }),
    getKey: prop<(item: never) => string>(defaultGetKey, {
      attribute: false,
    }),
    getTextValue: prop<(item: never) => string>(defaultGetTextValue, {
      attribute: false,
    }),
    isItemDisabled: prop<(item: never) => boolean>(defaultIsItemDisabled, {
      attribute: false,
    }),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    value: bindable<readonly string[]>([], { attribute: false }),
    selectionMode: prop<TagGroupSelectionMode>('none'),
    allowsEmptySelection: prop(true),
    allowsRemoving: prop(false),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    isInvalid: prop(false),
    shouldFocusWrap: prop(true),
    removeLabel: prop('Remove'),
    removeDescription: prop('Press Delete to remove tag.'),
    removeAnnouncement: prop<(labels: readonly string[]) => string>(
      defaultRemoveAnnouncement,
      { attribute: false },
    ),
    // Field's `controlId`: the list's id where it has none of its own.
    listId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'list',
    }),
    // A grid can't be labelled natively.
    ...labellingProps('span'),
    // For composers (TagField): typing on a tag can belong to an input, and
    // focus can fall back to it once no enabled tag is left.
    allowsTypeahead: prop(true, { attribute: false }),
    getFocusFallback: prop<(() => HTMLElement | null) | undefined>(undefined, {
      attribute: false,
    }),
  },
  events: {
    // A commit event: not removing the item is the refusal (Events).
    remove: event<readonly string[]>({ hasDetails: true }),
    action: event<string>(),
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, {
      control: 'list',
      // A tag group has no form value, so no error of a form's.
      parts: { errorText: null },
      controlId: props.listId,
      // ARIA 1.2 deprecates `aria-invalid` on a grid and doesn't support
      // `aria-required` there (Resolved questions 11).
      hasValidityAttributes: false,
    });
    // Its own `isDisabled`, or a disabled fieldset around it, which its
    // Field follows (Field spec, A disabled fieldset).
    const isDisabled = () => labelling.api.isDisabled();
    const focusWithin = createFocusWithin(ctx, {
      part: 'list',
      isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    // Built once per items; the accessors are read with them. A disabled
    // group disables every tag, so none takes focus or the tab stop.
    const collection = ctx.memo(
      () => [props.items(), props.disabledKeys(), isDisabled()] as const,
      (items, disabledKeys, isGroupDisabled): ListCollection<unknown> => {
        const isItemDisabled = props.isItemDisabled() as (
          item: unknown,
        ) => boolean;
        const list = createListCollection<unknown>(
          items,
          {
            getKey: props.getKey() as (item: unknown) => string,
            getTextValue: props.getTextValue() as (item: unknown) => string,
            isDisabled: isGroupDisabled ? () => true : isItemDisabled,
            // Tags are flat: no groups.
            getChildren: () => undefined,
          },
          disabledKeys,
        );
        if (isDevelopmentMode) {
          if (list.duplicates.length > 0) {
            warn(
              `tag-group: keys ${list.duplicates.map((key) => `"${key}"`).join(', ')} ` +
                'appear more than once; only the first of each is a tag.',
            );
          }
          const silent = list.options.filter((option) => !option.textValue);
          if (silent.length > 0) {
            warn(
              `tag-group: tags ${silent.map(({ key }) => `"${key}"`).join(', ')} ` +
                'have no textValue, so they have no name unless a tagLabel ' +
                'is rendered, and typeahead never finds them.',
            );
          }
        }
        return list;
      },
    );

    const isSelectable = () => props.selectionMode() !== 'none';
    const value = () => keysOf(props.value.get());
    const selected = ctx.memo(
      () => [value()] as const,
      (keys) => new Set(keys),
    );
    const isEnabled = (key: string) => collection().isEnabled(key);
    /** A tag the user can remove now (Props). */
    const canRemove = (key: string) =>
      props.allowsRemoving() && isEnabled(key) && !props.isReadOnly();
    const tagElement = (key: string) =>
      ctx.itemElement('tag', key) as HTMLElement | null;
    const listElement = () => partElement(ctx, 'list');

    const selection = createSelection<ChangeOptions>({
      collection,
      isMultiple: () => props.selectionMode() === 'multiple',
      value,
      setValue: (next, change) => {
        props.value.set(next, change);
      },
      isReadOnly: props.isReadOnly,
      isDisabled,
      allowsEmptySelection: props.allowsEmptySelection,
    });

    const roving = createRovingFocus(ctx, {
      collection,
      element: tagElement,
      root: listElement,
      // Tags wrap onto lines of any length, so Down is the next tag, as in
      // the APG's pill list (Keyboard).
      axis: () => 'both',
      isWrapping: props.shouldFocusWrap,
      isFocusableWhenDisabled: () => !isDisabled(),
      allowsTypeahead: props.allowsTypeahead,
      // A composer's element once no enabled tag is left (TagField's input),
      // else the rule: the next tag, else the previous, else the list.
      fallback() {
        const fallback = props.getFocusFallback();
        if (!fallback) return undefined;
        const hasEnabled = collection().options.some(
          (option) => !option.isDisabled,
        );
        return hasEnabled ? undefined : (fallback() ?? undefined);
      },
      // Before any focus, the first selected tag (Keyboard).
      initialKey() {
        if (!isSelectable()) return null;
        const chosen = selected();
        const list = collection();
        return (
          list.keys.find((key) => chosen.has(key) && list.isEnabled(key)) ??
          null
        );
      },
    });

    /**
     * A press, Enter or Space on a tag (Selection): selects or toggles it
     * when tags are selectable, then reports `action`. Refused for a
     * disabled tag and while read-only.
     */
    const activate = (key: string, change: ChangeOptions): boolean => {
      if (!isEnabled(key) || props.isReadOnly()) return false;
      if (isSelectable()) selection.toggle(key, change);
      ctx.emit('action', key);
      return true;
    };

    // The labels of the tags asked to be removed, until items next change
    // (Removal, Announcement).
    const pending = new Map<string, string>();
    const labelOf = (key: string) => collection().get(key)?.textValue || key;

    /**
     * Asks to remove tags (Removal): every one must be removable now. The
     * consumer removes the items; TagGroup only reports them.
     */
    const requestRemove = (
      keys: readonly string[],
      change: ChangeOptions,
    ): boolean => {
      if (keys.length === 0 || !keys.every(canRemove)) return false;
      for (const key of keys) pending.set(key, labelOf(key));
      ctx.emit('remove', [...keys], change);
      return true;
    };

    // At the next change of items, the keys asked for that are gone are
    // announced, politely, once focus recovery has moved focus (a microtask
    // after the change), so it comes after the tag that took focus is
    // read. The request is forgotten either way. A group that stops says
    // nothing more.
    const announcements = new Set<ReturnType<typeof setTimeout>>();
    ctx.effect(() => () => {
      for (const timer of announcements) clearTimeout(timer);
      announcements.clear();
    });
    ctx.watch(props.items, () => {
      if (pending.size === 0) return;
      const list = collection();
      const labels = [...pending]
        .filter(([key]) => list.get(key) === undefined)
        .map(([, label]) => label);
      pending.clear();
      if (labels.length === 0) return;
      const message = props.removeAnnouncement()(labels);
      const doc = listElement()?.ownerDocument;
      const timer = setTimeout(() => {
        announcements.delete(timer);
        announce(message, {
          politeness: 'polite',
          ...(doc ? { document: doc } : {}),
        });
      });
      announcements.add(timer);
    });

    /** Enter, Space, Delete and Backspace on a tag (Keyboard). */
    const onTagKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      // Only a key on the tag itself: one on its remove button or in a
      // text field inside it is that element's.
      const origin = keyEvent.composedPath?.()[0] ?? keyEvent.target;
      if (origin !== tagElement(key)) return;
      switch (keyEvent.key) {
        case 'Enter':
        case ' ': {
          // Space while a query is in progress joins it (typeahead).
          if (keyEvent.key === ' ' && roving.isSearching(keyEvent.timeStamp)) {
            return;
          }
          if (hasCommandKey(keyEvent)) return;
          keyEvent.preventDefault();
          if (keyEvent.repeat) return;
          activate(key, changeOf('option', keyEvent, tagElement(key)));
          return;
        }
        case 'Delete':
        case 'Backspace': {
          // A held key removes one tag, and the page keeps the others.
          if (!canRemove(key) || hasCommandKey(keyEvent)) return;
          keyEvent.preventDefault();
          if (keyEvent.repeat) return;
          requestRemove([key], changeOf('clear', keyEvent, tagElement(key)));
        }
      }
    };

    const press = createItemPress(ctx, {
      part: 'tag',
      element: tagElement,
      isDisabled: (key) => !isEnabled(key),
      onPress: (key, pressEvent: PressEvent) =>
        activate(key, changeOf('option', pressEvent, tagElement(key))),
    });
    const removeElement = (key: string) =>
      ctx.itemElement('tagRemove', key) as HTMLElement | null;
    const removePress = createItemPress(ctx, {
      part: 'tagRemove',
      element: removeElement,
      isDisabled: (key) => !canRemove(key),
      // Focus stays where it was: on a tag, or outside, such as in a
      // TagField's input (Focus).
      shouldPreventFocusOnPress: () => true,
      onPress: (key, pressEvent: PressEvent) =>
        requestRemove([key], changeOf('clear', pressEvent, removeElement(key))),
    });

    // Hover: a mouse or pen, never touch, never a disabled tag.
    const hoveredKey = ctx.state<string | null>(null);
    const hoveredRemove = ctx.state<string | null>(null);
    const isHovering = (pointerEvent: PointerEvent, element: Element | null) =>
      element !== null &&
      pointerEvent.pointerType !== 'touch' &&
      !(
        pointerEvent.pointerType === 'mouse' &&
        modalityTrackerFor(element)?.isEmulatingMouse()
      );
    const onTagHover = (key: string, pointerEvent: PointerEvent) => {
      if (!isEnabled(key) || !isHovering(pointerEvent, tagElement(key))) {
        return;
      }
      // A press that started on another tag holds the pointer until it
      // ends: what it crosses takes no hover.
      const pressing = press.activeKey() ?? removePress.activeKey();
      if (pressing !== null && pressing !== key) return;
      hoveredKey.set(key);
    };
    const onRemoveHover = (key: string, pointerEvent: PointerEvent) => {
      if (!canRemove(key) || !isHovering(pointerEvent, removeElement(key))) {
        return;
      }
      const pressing = press.activeKey() ?? removePress.activeKey();
      if (pressing !== null && pressing !== key) return;
      hoveredRemove.set(key);
    };
    ctx.itemEffect('tag', (key) => () => {
      // A tag that unmounts under a resting pointer gets no pointerleave.
      if (hoveredKey.get() === key) hoveredKey.set(null);
    });
    ctx.itemEffect('tagRemove', (key) => () => {
      if (hoveredRemove.get() === key) hoveredRemove.set(null);
    });
    // Every tag follows it, from a prop or a fieldset.
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) {
        hoveredKey.set(null);
        hoveredRemove.set(null);
      }
      ctx.invalidateItems();
    });

    const tagHandlers = (key: string): DomHandlers =>
      mergeHandlers(
        // Before the roving focus, which would take Space for typeahead.
        { keydown: (keyEvent) => onTagKeyDown(key, keyEvent) },
        roving.itemProps(key).on ?? {},
        press.handlers(key),
        {
          pointerenter: (pointerEvent) => onTagHover(key, pointerEvent),
          pointerleave() {
            if (hoveredKey.get() === key) hoveredKey.set(null);
          },
        },
      );
    const removeHandlers = (key: string): DomHandlers =>
      mergeHandlers(removePress.handlers(key), {
        pointerenter: (pointerEvent) => onRemoveHover(key, pointerEvent),
        pointerleave() {
          if (hoveredRemove.get() === key) hoveredRemove.set(null);
        },
      });

    // "Press Delete to remove tag.", one hidden element per root, named
    // only after a keyboard or by a screen reader without touch (Removal).
    const hint = createDescription(ctx, {
      part: 'list',
      text: () => (props.allowsRemoving() ? props.removeDescription() : ''),
      isKeyboardOnly: () => true,
    });

    // Each change a tag shows names its keys (see the module notes).
    const invalidate = (...keys: (string | null)[]) => {
      ctx.invalidateItems(keys.filter((key): key is string => key !== null));
    };
    const follow = (read: () => string | null) =>
      ctx.watch(read, (key, previous) => invalidate(key, previous));
    follow(roving.focusedKey);
    follow(hoveredKey.get);
    follow(hoveredRemove.get);
    follow(press.pressedKey);
    follow(removePress.pressedKey);
    ctx.watch(focusWithin.isFocusVisible, () =>
      invalidate(roving.focusedKey()),
    );
    ctx.watch(value, (next, previous) => {
      ctx.invalidateItems(difference(next, previous));
    });
    ctx.watch(hint.id, () => ctx.invalidateItems());

    // The empty part describes the list while it is empty, once rendered.
    const hasEmpty = ctx.state(false);
    partEffect(ctx, 'empty', () => {
      hasEmpty.set(true);
      return () => hasEmpty.set(false);
    });

    if (isDevelopmentMode) {
      let hasWarnedCell = false;
      let hasWarnedRemove = false;
      // A row holds cells (Resolved questions 2). The cell may attach after
      // its tag, so it is looked for a task later.
      ctx.itemEffect('tag', (key) => {
        const timer = setTimeout(() => {
          if (hasWarnedCell || ctx.itemElement('tagCell', key) !== null) {
            return;
          }
          if (tagElement(key) === null) return;
          hasWarnedCell = true;
          warn(
            `tag-group: tag "${key}" has no tagCell part. Put everything a ` +
              'tag shows in one tagCell: a row holds cells.',
          );
        });
        return () => clearTimeout(timer);
      });
      // The remove button is one stop (Anatomy).
      ctx.itemEffect('tagRemove', (key, element) => {
        if (hasWarnedRemove) return;
        const inside = Array.from((element as Element).children);
        if (!inside.some(holdsFocusable)) return;
        hasWarnedRemove = true;
        warn(
          `tag-group: the remove part of tag "${key}" holds a focusable ` +
            'element. Keep an icon or text there.',
        );
      });
      // The list needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const list = listElement();
          if (
            !list ||
            list.hasAttribute('aria-label') ||
            list.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'tag-group: the list has no name. Render a label part, or give ' +
              'it labelledBy or an aria-label.',
          );
        };
        const doc = (ctx.env.document ?? globalThis.document) as
          Document | undefined;
        if (doc?.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', check, { once: true });
          return () => doc.removeEventListener('DOMContentLoaded', check);
        }
        const timer = setTimeout(check);
        return () => clearTimeout(timer);
      });
    }

    return {
      field: labelling,
      isDisabled,
      collection,
      selected,
      roving,
      isEnabled,
      canRemove,
      isSelectable,
      allowsRemoving: props.allowsRemoving,
      allowsEmptySelection: props.allowsEmptySelection,
      hintId: hint.id,
      hoveredKey: () => hoveredKey.get(),
      hoveredRemove: () => hoveredRemove.get(),
      pressedKey: press.pressedKey,
      pressedRemove: removePress.pressedKey,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      hasEmpty: () => hasEmpty.get(),
      base: () => ctx.ids.list,
      tagHandlers,
      removeHandlers,
      listHandlers: () => roving.rootProps().on ?? {},
      isRendered: (part: string, key: string) =>
        ctx.itemElement(part, key) !== null,
      isButton: (key: string) => {
        const element = removeElement(key);
        return element === null || element.tagName === 'BUTTON';
      },
      /**
       * Sets the selection at once: the agent bridge's path. Refused while
       * tags aren't selectable, disabled or read-only, and emptying it while
       * `allowsEmptySelection` is off, as React Aria's `clearSelection`
       * keeps it.
       */
      setValue: (next: readonly string[], change: ChangeOptions): boolean =>
        !isSelectable() ||
        isDisabled() ||
        props.isReadOnly() ||
        (next.length === 0 &&
          value().length > 0 &&
          !props.allowsEmptySelection())
          ? false
          : props.value.set(next, change),
      /** Asks to remove tags as Delete does: the agent bridge's path. */
      remove: requestRemove,
      /** Selects or toggles a tag as a press does, then reports `action`. */
      activate,
    };
  },
  expose({ props, api }) {
    return {
      value: keysOf(props.value.get()),
      selectionMode: props.selectionMode(),
      focusedKey: api.roving.focusedKey() ?? api.roving.tabStop(),
      isEmpty: api.collection().options.length === 0,
      isDisabled: api.isDisabled(),
      isReadOnly: props.isReadOnly(),
      isInvalid: props.isInvalid(),
      isErrorShown: api.field.state().isErrorShown,
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
    };
  },
  connect({ props, ids, api }) {
    const { root, label, control, description, error } = api.field.connect();
    const isEmpty = api.collection().options.length === 0;
    const isDisabled = api.isDisabled();
    const isMultiple = props.selectionMode() === 'multiple';
    const state = {
      'data-readonly': flag(props.isReadOnly()),
      'data-multiple': flag(isMultiple),
      'data-empty': flag(isEmpty),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const isEmptyShown = isEmpty && api.hasEmpty();
    const list: DomPartProps = {
      attrs: {
        ...control.attrs,
        ...state,
        // A grid needs rows: while empty, a group (Resolved questions 8).
        role: isEmpty ? 'group' : 'grid',
        'aria-describedby': references(
          control.attrs['aria-describedby'],
          isEmptyShown ? ids.empty : undefined,
        ),
        // A group takes neither.
        'aria-multiselectable': isMultiple && !isEmpty ? 'true' : undefined,
        'aria-readonly': props.isReadOnly() && !isEmpty ? 'true' : undefined,
        'aria-disabled': isDisabled ? 'true' : undefined,
        // The tab stop while no tag can take focus (Focus).
        tabindex: !isDisabled && api.roving.tabStop() === null ? '0' : '-1',
      },
      on: mergeHandlers(control.on ?? {}, api.listHandlers()),
    };
    return {
      root: withState(root),
      // A grid can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ ...label, attrs: { ...label.attrs, for: undefined } }),
      list: list as PartProps,
      description: withState(description),
      error: withState(error),
      // Not one of Field's parts: it takes their state from the root.
      empty: {
        attrs: {
          id: ids.empty,
          hidden: flag(!isEmpty),
          ...state,
          'data-disabled': root.attrs['data-disabled'],
          'data-invalid': root.attrs['data-invalid'],
        },
      },
    };
  },
  connectItem({ props, api }, part, key) {
    const base = api.base();
    const common = {
      'data-disabled': flag(api.isDisabled()),
      'data-readonly': flag(props.isReadOnly()),
    };
    const labelId = api.isRendered('tagLabel', key)
      ? itemId(base, 'tagLabel', key)
      : undefined;
    switch (part) {
      case 'tagCell':
        return { attrs: { role: 'gridcell', ...common } };
      case 'tagLabel':
      case 'tagDescription':
        return { attrs: { id: itemId(base, part, key), ...common } };
      case 'tagRemove': {
        const id = itemId(base, 'tagRemove', key);
        const isButton = api.isButton(key);
        const removeProps: DomPartProps = {
          attrs: {
            type: isButton ? 'button' : undefined,
            role: isButton ? undefined : 'button',
            id,
            tabindex: '-1',
            'aria-label': props.removeLabel(),
            // "Remove Apple": its own name, then its tag's.
            'aria-labelledby': references(
              id,
              labelId ?? itemId(base, 'tag', key),
            ),
            hidden: flag(!api.canRemove(key)),
            'data-hovered': flag(api.hoveredRemove() === key),
            'data-pressed': flag(api.pressedRemove() === key),
            ...common,
          },
          on: api.removeHandlers(key),
        };
        return removeProps as PartProps;
      }
    }
    const option = api.collection().get(key);
    const isDisabled = !api.isEnabled(key);
    const isSelectable = api.isSelectable();
    const isSelected = isSelectable && api.selected().has(key);
    const isRemovable = api.canRemove(key);
    const isFocused = api.roving.focusedKey() === key;
    const tagProps: DomPartProps = {
      attrs: {
        role: 'row',
        id: itemId(base, 'tag', key),
        // A disabled group has no tab stop and no focusable tag.
        tabindex: api.isDisabled()
          ? undefined
          : api.roving.itemProps(key).attrs.tabindex,
        'aria-selected': isSelectable ? String(isSelected) : undefined,
        'aria-disabled': isDisabled && option ? 'true' : undefined,
        // Named by its text, not its content, which would take the remove
        // button's name in (Anatomy).
        'aria-label': labelId ? undefined : option?.textValue || undefined,
        'aria-labelledby': labelId,
        'aria-describedby': references(
          api.isRendered('tagDescription', key)
            ? itemId(base, 'tagDescription', key)
            : undefined,
          isRemovable ? api.hintId() : undefined,
        ),
        'data-selected': flag(isSelected),
        'data-removable': flag(isRemovable),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isFocusVisible()),
        'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
        'data-pressed': flag(api.pressedKey() === key),
        ...common,
        'data-disabled': flag(isDisabled && option !== undefined),
      },
      on: api.tagHandlers(key),
    };
    return tagProps as PartProps;
  },
  // The agent bridge's tag group (agent bridge spec, Components; Resolved
  // questions 13): its tags are its items, from its data; its value only
  // while tags are selectable.
  agent: {
    kind: 'tag-group',
    state: {
      value: (state, api) =>
        api.isSelectable()
          ? listValue(state.value, state.selectionMode === 'multiple')
          : undefined,
      multiple: (state, api) =>
        api.isSelectable() ? state.selectionMode === 'multiple' : undefined,
    },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [keys]) => api.setValue(toKeys(keys), changeOf('action')),
        isShown: (api) => api.isSelectable(),
      },
      // Never while the selection can't be empty.
      clear: {
        run: (api) => api.setValue([], changeOf('clear')),
        isShown: (api) => api.isSelectable() && api.allowsEmptySelection(),
      },
      remove: {
        args: ['items'],
        run: (api, [keys]) => api.remove(toKeys(keys), changeOf('action')),
        isShown: (api) => api.allowsRemoving(),
      },
    },
    items: (api) => collectionItems(api.collection()),
    isClosed: true,
  },
});
