# Build a component UniAria doesn't ship

A component is one behavior definition, `defineBehavior()` from `@uniaria/core`, which every adapter renders: `useBehavior(definition, props)` in React and Vue, `defineElement(definition)` for a custom element. Read `guide/custom-components.md` first; it builds a disclosure step by step and composes the shipped controls.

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
- `expose()` is the public state selectors read. Keep it small.
- `connect()` returns each part's attributes and handlers from current state. It runs after every change and UniAria writes only what differs: keep it pure and cheap. ARIA values are strings, a boolean attribute that is on is `''`, `undefined` removes one.
- Write `id: ids.<part>` on every part another part points at (`aria-controls`, `aria-labelledby`). A reference to an id nothing carries names nothing.
- Pass `changeOf(reason, event)` from `@uniaria/core/dom` to every `set()`, so change callbacks get their details.
- Write only the attributes the component owns. Content, classes and `type` stay the consumer's.

## 3. The behaviors to build on

From `@uniaria/core/dom`: `createPress` (one press for mouse, touch, keyboard and screen readers), `createFocus` with focus-visible, `createHover`, `createFocusWithin`, `createRovingFocus` (one tab stop and arrow keys across items), `partEffect` for anything that needs a part's element, `mergeHandlers` to combine interactions on one part. From `@uniaria/core/collections`: `createSelection` and `arrowDirection`. Their pages are `api/dom.md` and `api/collections.md`.

- Never read a prop once and keep it: call the reader where you need the value.
- Never call `stopPropagation()`: nested overlays and composed parts rely on events reaching them.
- An overlay of your own builds on Popover or Dialog (`ctx.use(popover, …)`): never a portal of your own.

## 4. Render it

```tsx
import { useBehavior } from '@uniaria/react';

const shipping = useBehavior(disclosure, { defaultExpanded: false });
<div {...shipping.parts.root}>
  <button {...shipping.parts.trigger}>Shipping</button>
  <div {...shipping.parts.panel}>Ships in two days.</div>
</div>;
```

Vue: `useBehavior(disclosure, () => ({ … }))` from `@uniaria/vue`, with `v-bind`. Elements: `defineElement(disclosure, { prefix: 'acme' })` from `@uniaria/elements` registers `<acme-disclosure>`, whose markup marks the root `data-uni="disclosure"` and the parts `data-element="Trigger"`, `data-element="Panel"`. Read state with `useBehaviorState(handle, selector)`.

## 5. Make it agent-ready and test it

Give it an `agent` field after `connect()` (agent-ready.md), then test it with real input and `checkPattern(root, 'disclosure')` (testing.md).
