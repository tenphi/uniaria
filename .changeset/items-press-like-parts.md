---
'@uniaria/core': minor
---

Items of a list, a grid or a row of chips now press, long press and hover like single parts, all from one component. A grid of 48 tokens built this way takes over a third less script to start, and 40% less memory, than one component per token.

- **`createItemPress`** has Space and Enter and long press (`onLongPress`), and returns `itemProps(key)` with `data-pressed`, `data-holding` and `data-held`.
- **`createItemHover`** is new: `createHover` for items.
- **`followItems(ctx, read)`** is new: it writes an item again when state of yours starts or stops naming its key.
- **Item handlers get the item's key** as their second argument, so one set serves every item. An `itemProps(key)` works on a part without a key too, such as the root of a component that is an item of its owner.

**Breaking:** `createItemPress` and `createItemContextMenu` need the item `part`, and return one `handlers` for every item in place of `handlers(key)`. Merge `itemProps(key)` into `connectItem()`, or pass `handlers` as they are.
