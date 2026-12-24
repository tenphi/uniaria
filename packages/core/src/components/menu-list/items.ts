/**
 * What names and describes a menu's items (Menu spec, ARIA and state
 * attributes per state): their labels, descriptions and extras while
 * rendered, and their shortcuts' spoken form (Resolved questions 11).
 * MenuList and CommandList share it, so a command reads the same in both.
 */

import {
  ariaKeyshortcuts,
  createTextDescriptions,
  partElement,
  shortcutLabel,
} from '../../dom';
import type { DomItemPartProps, ItemInteractionContext } from '../../dom';
import { itemId } from '../../runtime';
import type { EventsSchema, PropsSchema, SetupContext } from '../../runtime';

type Context = ItemInteractionContext &
  Pick<SetupContext<string, PropsSchema, EventsSchema>, 'memo'>;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** The names and descriptions of the items in `list`, the menu's part. */
export function createItemNames(
  ctx: Context,
  list: string,
  shortcuts: () => ReadonlyMap<string, string>,
) {
  // The shortcuts' spoken labels, one hidden description each.
  const spoken = ctx.memo(
    // The first render and the server know no platform, so they name the
    // keys as other platforms do; once the list attaches, as this one does.
    () => [shortcuts(), !partElement(ctx, list)] as const,
    (all, isUnattached) => {
      const options = isUnattached ? { isApple: false } : {};
      return new Map(
        [...all].map(([key, shortcut]) => [
          key,
          {
            keys: ariaKeyshortcuts(shortcut, options),
            label: shortcutLabel(shortcut, options),
          },
        ]),
      );
    },
  );
  const descriptions = createTextDescriptions(ctx, {
    part: list,
    texts: () => [...spoken().values()].map(({ label }) => label),
  });
  ctx.watch(
    () =>
      [...spoken().values()]
        .map(({ label }) => descriptions.id(label) ?? '')
        .join(' '),
    () => ctx.invalidateItems(),
  );

  const isRendered = (part: string, key: string) =>
    ctx.itemElement(part, key) !== null;

  return {
    isRendered,
    /** An item's name, description and shortcut; `base` is the list's id. */
    attrs(base: string, key: string): DomItemPartProps['attrs'] {
      const shortcut = spoken().get(key);
      const extras = ctx.itemElement('itemExtras', key) as Element | null;
      return {
        'aria-labelledby': isRendered('itemLabel', key)
          ? itemId(base, 'itemLabel', key)
          : undefined,
        'aria-describedby': references(
          isRendered('itemDescription', key)
            ? itemId(base, 'itemDescription', key)
            : undefined,
          // Item extras describe their item while rendered, unless the
          // consumer hid them: a reference reads hidden content (accname,
          // step 2A).
          extras && extras.getAttribute('aria-hidden') !== 'true'
            ? itemId(base, 'itemExtras', key)
            : undefined,
          shortcut ? descriptions.id(shortcut.label) : undefined,
        ),
        'aria-keyshortcuts': shortcut?.keys || undefined,
      };
    },
    /**
     * The attributes of an item's inner parts, its group and the group's
     * label; `undefined` for the item itself.
     */
    partAttrs(
      base: string,
      part: string,
      key: string,
      isDisabled: boolean,
    ): DomItemPartProps['attrs'] | undefined {
      const common = { 'data-disabled': flag(isDisabled) };
      switch (part) {
        case 'itemLabel':
        case 'itemDescription':
        case 'itemExtras':
        case 'groupLabel':
          return {
            id: itemId(base, part, key),
            role: part === 'groupLabel' ? 'presentation' : undefined,
            ...common,
          };
        case 'itemShortcut':
          return {
            id: itemId(base, part, key),
            'aria-hidden': 'true',
            ...common,
          };
        case 'group':
          return {
            role: 'group',
            'aria-labelledby': isRendered('groupLabel', key)
              ? itemId(base, 'groupLabel', key)
              : undefined,
            ...common,
          };
      }
      return undefined;
    },
  };
}
