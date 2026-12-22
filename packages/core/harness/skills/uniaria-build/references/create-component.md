# Build a component UniAria doesn't ship

A component is one behavior definition, `defineBehavior()` from `@uniaria/core`, which every adapter renders: `useBehavior(definition, props)` in React and Vue, `defineElement(definition)` for a custom element. Read `guide/custom-components.md` first; it builds a disclosure step by step and composes the shipped controls. UniAria ships Disclosure itself (build-interface.md): the disclosure on this page only shows how a definition is made, so check the shipped components before you write one.

## 1. Plan it before any code

- **The pattern.** Find the WAI-ARIA Authoring Practices pattern (`https://www.w3.org/WAI/ARIA/apg/patterns/`) and follow its roles, states and keys. `checkPattern` checks it later (testing.md).
- **The parts.** One element each: `root` around the others, plus `trigger`, `panel`, `list`… Parts rendered outside the root, like an overlay's trigger, go in `outsideParts`; parts repeated per item go in `itemParts`.
- **The props.** `prop(default)` for plain values, `bindable(default)` for a value the user changes (it gets `default<Name>` and `on<Name>Change`), `event<Detail>()` under `events` for what it reports.
- **Build on what ships.** A text input, a list, a button inside your component: compose them with `ctx.use(textInput, …)`, `ctx.use(listbox, …)`, `ctx.use(button, …)` rather than writing them again (`guide/custom-components.md#build-on-the-controls`).

## 2. Write the definition

```ts
import { bindable, defineBehavior, prop } from '@uniaria/core';
import { changeOf, createPress } from '@uniaria/core/dom';
import type { DomPartProps } from '@uniaria/core/dom';

const flag = (isOn: boolean) => (isOn ? '' : undefined);

export const disclosure = defineBehavior({
  name: 'disclosure',
  parts: ['root', 'trigger', 'panel'],
  props: { isExpanded: bindable(false), isDisabled: prop(false) },
  setup(ctx) {
    const { isExpanded, isDisabled } = ctx.props;
    const toggle = (change = changeOf('action')) =>
      isExpanded.set(!isExpanded.get(), change);
    const press = createPress(ctx, {
      part: 'trigger',
      isDisabled,
      onPress: (event) => toggle(changeOf('press', event)),
    });
    return { toggle, handlers: press.handlers, isPressed: press.isPressed };
  },
  expose: ({ props }) => ({ isExpanded: props.isExpanded.get() }),
  connect({ props, ids, api }) {
    const isExpanded = props.isExpanded.get();
    const trigger: DomPartProps = {
      attrs: {
        id: ids.trigger,
        'aria-expanded': String(isExpanded),
        'aria-controls': ids.panel,
        'data-pressed': flag(api.isPressed()),
        'data-expanded': flag(isExpanded),
      },
      on: api.handlers,
    };
    const panel: DomPartProps = {
      attrs: {
        id: ids.panel,
        hidden: flag(!isExpanded),
        'data-expanded': flag(isExpanded),
      },
    };
    return {
      root: { attrs: { 'data-expanded': flag(isExpanded) } },
      trigger,
      panel,
    };
  },
});
```

- `setup(ctx)` runs once, on the server too: never touch the DOM there. It returns the definition's internal API.
- `expose()` is the public state selectors read. Keep it small, and leave it out when there is none.
- `connect()` returns each part's attributes and handlers from current state. It runs after every change and UniAria writes only what differs: keep it pure and cheap. ARIA values are strings, a boolean attribute that is on is `''`, `undefined` removes one.
- Write `id: ids.<part>` on every part another part points at (`aria-controls`, `aria-labelledby`). A reference to an id nothing carries names nothing.
- Pass `changeOf(reason, event)` from `@uniaria/core/dom` to every `set()`, so change callbacks get their details.
- Write only the attributes the component owns. Content, classes and `type` stay the consumer's.

## 3. The behaviors to build on

From `@uniaria/core/dom`: `createPress` (one press for mouse, touch, keyboard and screen readers), `createFocus` with focus-visible, `createHover`, `createFocusWithin`, `createRovingFocus` (one tab stop and arrow keys across items), `createItemPress` and `createItemHover` (press and hover for every item of a list, below), `partEffect` for anything that needs a part's element, `mergeHandlers` to combine handlers on one part and `mergePartProps` to combine whole part props, and `createPreview` for options people try before they choose one (a theme, a font). From `@uniaria/core/collections`: `createSelection` and `arrowDirection`. Their pages are `api/dom.md` and `api/collections.md`.

- Never read a prop once and keep it: call the reader where you need the value.
- Never call `stopPropagation()`: nested overlays and composed parts rely on events reaching them.
- An overlay of your own builds on Popover or Dialog (`ctx.use(popover, …)`): never a portal of your own.

### A list of items with arrow keys

For a composite pattern UniAria doesn't ship, such as a menubar: one Tab stop, and the arrows, Home and End move focus between the items. Items are data, rendered as an item part.

```ts
import { defineBehavior, prop } from '@uniaria/core';
import type { DefaultItem } from '@uniaria/core/collections';
import { createRovingFocus, mergePartProps } from '@uniaria/core/dom';

export const menubar = defineBehavior({
  name: 'menubar',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    items: prop<readonly DefaultItem[]>([], {
      attribute: false,
      adopt: { items: { item: 'item' } },
    }),
  },
  setup: (ctx) => ({
    roving: createRovingFocus(ctx, { part: 'item', items: ctx.props.items }),
  }),
  connect: ({ api }) => ({
    root: mergePartProps(api.roving.rootProps(), {
      attrs: { role: 'menubar' },
    }),
  }),
  connectItem: ({ api }, _part, key) =>
    mergePartProps(api.roving.itemProps(key), { attrs: { role: 'menuitem' } }),
});
```

- Each item is `{ key, textValue?, isDisabled? }` (`DefaultItem`); disabled ones are skipped. `part: 'item'` finds the items' elements and the root's. Items of another shape: `createListCollection(items, { getKey: (item) => item.id })`, passed as `collection`.
- Give the root `rootProps()` and each item `itemProps(key)`, merged with the pattern's roles by `mergePartProps`. Never spread two part props into one object: one `keydown` would drop the other.
- `adopt` lets the custom element read the items from its markup, inside the element, on a root of its own (never the host itself):

  ```html
  <acme-menubar>
    <div data-uni="menubar" aria-label="Application">
      <div data-element="Item" data-key="file">File</div>
      <div data-element="Item" data-key="edit">Edit</div>
    </div>
  </acme-menubar>
  ```

  Each item gives `{ key: 'file', textValue: 'File' }`. In React and Vue, pass `items`.

- The name is the consumer's: `aria-label` on the root in their markup, not a prop.
- Press, long press and hover on the items, one instance for all of them. Merge roving focus's props first, so its typeahead takes a Space before the press:

  ```ts
  setup(ctx) {
    const roving = createRovingFocus(ctx, { part: 'item', items: ctx.props.items });
    const press = createItemPress(ctx, {
      part: 'item',
      onPress: (key, event) => ctx.emit('pick', key),
      onLongPress: (key) => copy(key), // Leave it out for no long press.
    });
    const hover = createItemHover(ctx, { part: 'item', presses: [press] });
    const copied = ctx.state<string | null>(null); // Your own state, by key.
    followItems(ctx, copied.get); // Writes the items it changes again.
    return { roving, press, hover, copied: copied.get };
  },
  connectItem: ({ api }, _part, key) =>
    mergePartProps(
      api.roving.itemProps(key),
      api.press.itemProps(key), // data-pressed, data-holding, data-held
      api.hover.itemProps(key), // data-hovered
      { attrs: { 'data-copied': flag(api.copied() === key) } },
    ),
  ```

- A handler of your own on an item gets its key: `keydown: (event, key) => …`. Make it once in `setup()`, not in `connectItem()`.
- Don't make each item a component of its own with an `owner`: a hundred instances start slower and take more memory than one. Do it only when consumers place each item themselves and give it props, as with Radio (`api/dom.md#items`).
- Options: `axis: () => 'vertical'`, `isWrapping: () => true`, `allowsTypeahead: () => true` (matches `textValue`), `isFocusableWhenDisabled: () => true`, `onMove(key, event)` to select with focus, `move(key, event)` for a grid (`api/dom.md#createrovingfocus`).

## 4. Render it

```tsx
import { useBehavior } from '@uniaria/react';

const shipping = useBehavior(disclosure, { defaultExpanded: false });
<div {...shipping.parts.root}>
  <button {...shipping.parts.trigger}>Shipping</button>
  <div {...shipping.parts.panel}>Ships in two days.</div>
</div>;
```

Vue: `useBehavior(disclosure, () => ({ … }))` from `@uniaria/vue`, with `v-bind`. Elements: `defineElement(disclosure, { prefix: 'acme' })` from `@uniaria/elements` registers `<acme-disclosure>`. The markup inside it marks the root `data-uni="disclosure"`, an element of its own inside the host, and the parts `data-element="Trigger"`, `data-element="Panel"`. Read state with `useBehaviorState(handle, selector)`.

## 5. Make it agent-ready and test it

Give it an `agent` field after `connect()` (agent-ready.md), then test it with real input and `checkPattern(root, 'disclosure')` (testing.md).
