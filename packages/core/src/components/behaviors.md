# Public behaviors spec

Status: approved by @tenphi on 2026-12-03 (blanket approval for issues #86
to #92)

## Summary

UniAria composes whole controls with `ctx.use()`, which is right for
fields. A component that isn't a field (a toolbar, a tab list, a row of
chips, a toggle group) needs the layer below: the arrow keys, a roving tab
stop and a selection model. UniAria had all three, tested in every engine
and adapter, but written inside Listbox and RadioGroup. This makes them
public building blocks, as UI SDK builds its components from behaviors
(`references/ui-sdk/packages/core/src/foundation/`). Tracked in #92.

## API

| Export                      | Entry                       | What it does                                                                                                                                                        |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createSelection(options)`  | `@uniaria/core/collections` | Single and multiple selection over a list collection: toggle, Shift ranges from an anchor, select-all. Owns no value: reads `value()`, asks `setValue()`. DOM-free. |
| `arrowDirection(key, opts)` | `@uniaria/core/collections` | `1`, `-1` or `null` for an arrow on a `vertical`, `horizontal` or `both` axis, Left and Right swapped right to left. DOM-free.                                      |
| `createRovingFocus(ctx, o)` | `@uniaria/core/dom`         | One item in the Tab order; arrows, Home, End and wrapping move DOM focus between enabled items; `initialKey()` and `onMove()` for tab lists.                        |

### Shorter definitions (owner, 2026-12-07)

Additive, so a definition of your own takes a few lines:

- `createListCollection(items, accessors?, disabledKeys?)` and
  `createTreeCollection`: every accessor is optional. The defaults read
  `DefaultItem` (`key`, `textValue`, `isDisabled === true`, `items` for a
  section's or a branch's children), Listbox's, now exported from
  `@uniaria/core/collections` with `defaultAccessors`, which Listbox,
  Autocomplete, MenuList and Tabs use. Items without a `key` need `getKey`.
- `createRovingFocus` takes `part`, the item part, in place of `element`
  (`root` then defaults to the `root` part's element), and `items()`, read
  with the default accessors and memoized on the array, in place of
  `collection`. Exactly one of each pair.
- `mergePartProps(...parts)` in `@uniaria/core/dom` merges part props:
  `attrs`, `style` and `properties` as a spread, the last `baseStyle`, `on` through
  `mergeHandlers`, so `rootProps()` and the root's own role meet.
- `expose` is optional in `defineBehavior`: without it the state is an empty
  object, `NoState`.

## What changes inside

- **Listbox** runs on `createSelection` (its press, range and select-all
  code moves there unchanged) and on `arrowDirection` for its arrows.
- **RadioGroup** uses `arrowDirection` (`both`, right to left only when
  horizontal) instead of its own key map.
- Listbox keeps its own focus movement: it pins targets for virtualized
  rows and has a virtual-focus mode, which a generic roving focus doesn't.

Behavior doesn't change; the existing conformance scenarios and browser
tests guard it.

## Not included

- Drag and drop, resizing, grid focus and tree navigation. They come when a
  component needs them.
- Tabs itself, whose spec is approved separately; it can build on
  `createRovingFocus`.
