---
description: 'State without re-renders, the store, part props and part markers'
paths:
  [
    '/packages/core/src/runtime/**',
    '/packages/core/src/dom/**',
    '/packages/core/src/components/**',
    '/packages/react/src/**',
    '/packages/vue/src/**',
    '/packages/elements/src/**',
  ]
---

# State and parts

## No re-renders for internal state

- Adapters render each part once with its current part props (correct server
  HTML and first paint) plus a `ref`. After mount, the DOM binder in `dom/`,
  shared by every adapter, subscribes to the store, re-runs `connect()` after
  each flush and writes only the changed attributes to the part elements. No
  framework render happens.
- State reaches React only on demand: `useBehaviorState(instance, selector,
isEqual?)` reads one selected value through `useSyncExternalStore` and
  re-renders only when it changes (`Object.is` by default). Per-component
  sugar looks like `useButtonState(button, (s) => s.isPressed)`. Never
  subscribe a component to the whole store. Vue's `useBehaviorState`
  returns a ref that triggers only when the selected value changes.
- Controlled props still arrive through normal renders (`setProps()`, then
  `sync()`).
- Handlers are passed as stable wrappers (same identity on every render) that
  call the handler from the latest `connect()`.
- The binder owns state attributes (ARIA state, `data-state` and other state
  attributes). Consumers don't pass them; adapters warn in development if
  they do. A part's `id` is the exception (DOM, lifecycle and SSR).
- When an element stops being a part (another element takes the part, or
  none: a nested element defined later, a renamed `data-element`, an
  unmount), the binder removes the attributes and styles it wrote there that
  still hold what it wrote, unless another part bound to the element writes
  them too. It never removes what it didn't write: the consumer's markers
  (`data-uni`, `data-uni-part`, `data-element`, `data-key`), the consumer's
  id, and
  what React or Vue rendered from the part props.
- Every render reads current state, so a parent re-render writes the values
  the binder already set.
- Changing the rendered tree by state (other content, lazy mounting) needs a
  selector. Overlays use the top layer and stay mounted, so opening one
  renders nothing.

## Store

- One store per instance (`createStore` in `runtime/store.ts`). The snapshot
  is a version counter. There is no fine-grained tracking.
- `setProps()` is silent: it stores props and never notifies, because
  notifying during a React render triggers React's update-while-rendering
  warning. Adapters call `service.sync()` afterwards (React: layout effect
  after commit; Vue: after the patch; elements: `attributeChangedCallback`), which runs watchers for
  whatever props changed.
- Every handler returned by `connect()` runs inside `store.batch()`, so one
  action notifies once.
- `ctx.watch(read, cb)` compares with `Object.is` after each flush.
  `ctx.watchItems(read, keys?)` has items written again the same way, and
  also for what changed while the instance was stopped.
  `ctx.memo(deps, compute)` caches by explicit dependencies.
- `ctx.effect()` and `ctx.watch()` run only between `start()` and `stop()`,
  never on the server. `start()` and `stop()` are idempotent and restartable
  (React StrictMode mounts twice; Vue's `<KeepAlive>` stops and starts).

## Part props

`connect()` returns framework-neutral part props:

```ts
type PartProps = {
  attrs: Record<string, string | undefined>; // ARIA values as strings; undefined removes
  on?: Partial<Record<keyof HTMLElementEventMap, (event: Event) => void>>; // DOM event names
  style?: Record<string, string | undefined>; // what changes: CSS custom properties, layout a definition owns (virtual rows)
  baseStyle?: BaseStyle; // constant, under the consumer's inline style
  properties?: Record<string, string | number | boolean | undefined>; // live DOM properties
};
```

An item part's props (`ItemPartProps`) are the same, but each handler also gets
the item's key. Props that name a `key` give their handlers that one, on a part
without a key too: so an owner's `itemProps(key)` works on the root of a
component that is its item.

The DOM-free runtime types handlers as `(event: never) => void`, so it needs
no DOM types; definitions use `DomPartProps` from `dom/`, which types each
handler with its event.

- ARIA values are always strings: `'true'`/`'false'`, never booleans.
- Event names are DOM names: `click`, `keydown`, `focusin`, `focusout`,
  `input`. Use `focusin`/`focusout` for focus entering or leaving a subtree.
- Handlers read only native events. The React adapter passes
  `event.nativeEvent` and maps names (`focusin` → `onFocus`, `click` →
  `onClick`, `input` → `onInput`, `class` → `className`, `for` → `htmlFor`,
  `tabindex` → `tabIndex`). The Vue adapter passes the native event and keeps
  DOM names, events as `on` and the capitalized name (`onKeydown`,
  `onFocusin`).
- Styles go into two fields. **`style`** has what changes and is always ours: a
  custom property, a virtual row's `translate`. **`baseStyle`** has what never
  changes and lies under the consumer's inline style: one
  `createBaseStyle()` per part, with `var(--…)` for a value that changes, whose variable is in `style`
  (Splitter's `flex: var(--splitter-panel-flex)`). Never read an element to
  find out whose a value is: a guess from a value was wrong in every version
  (#589, #601). React and Vue render its `styles` before `style`, and the
  binder lays what an element lacks of it, in front of what it holds, on each
  write and after a framework's render (`layBases()`): a page or React may take
  a part of it away at any time. Register a variable that changes often with
  `createOwnProperty()`, or each write restyles all that is inside the part.
  Decided by the coordinating session, delegated by @tenphi on 2026-12-24.
- Every part carries its part markers (below) and its state attributes
  (`data-state`, `data-disabled`, …).
- A part with a focus, hover or press of its own (an option, a row) puts its
  own state attributes after the component's. Written the other way round, it
  shows the field's focus ring.
- What a render counts or announces reads a part with `partElement()`, not
  from a state its `partEffect()` sets. That state is one flush late, so a
  part there from the start is announced as a change.
- `properties` are live DOM properties no attribute holds once the user acts
  (an input's `value`, a checkbox's `checked` and `indeterminate`). The binder
  sets each only when it differs from the element; `undefined` leaves it
  alone. React renders `value` and `checked` once, from the first render, as
  `defaultValue` and `defaultChecked`, so React never controls the element
  and server HTML shows the starting value. A hidden input's value is its
  default, which React writes again with each update of the element, so its
  `defaultValue` reads the current value as React writes it (#659). Vue
  renders them once, for the same reason: `checked` as `^checked`, attribute
  only, and `value` as the default value (`.defaultValue`, and `value` on the
  server, so a `<textarea>` gets it as content).

## Part markers

Decided by the owner on 2026-10-19, so Tasty's sub-elements and plain CSS
target parts the same way in every adapter. They are attributes (owner,
2026-10-19), so React keeps them through any `className` and CSS tells a
nested root apart exactly (`runtime/define.ts`: `partMarker()`):

- **The root** (the part named `root`) carries `data-uni="<name>"`, the
  definition's name as in its element tag (`data-uni="checkbox"`), and no
  `data-element`. In Tasty, the root is the component itself.
- **A part outside the root**, one of the definition's `outsideParts` (an
  overlay's trigger and anchor), carries `data-uni-part="<name>-<part>"`
  with the part's name in kebab case (`data-uni-part="popover-trigger"`), so
  styles reach it without the root.
- **Every other part**, item parts included, carries `data-element` with the
  part's name capitalized (`trigger` → `Trigger`), which is how Tasty names
  a sub-element. Part names in code don't change (`parts.trigger`).
- Markers are attributes in the part props, so React and Vue bind them with
  the rest and warn when the markup replaces one. A custom element finds its parts
  by them, so the consumer's markup has them. Nothing writes `class`: it is
  the consumer's. There is no `data-scope` (dropped by the owner on
  2026-10-19).
- **The root is the outermost element** of a component, around every other
  part (owner, 2026-10-19), so a Tasty component or a `[data-uni="<name>"]`
  style reaches them all. An inner box is a `wrapper` part: TextField's and
  NumberField's box and the `label` area of Checkbox, Switch and Radio (the
  hovered area; without a wrapper, the root is). Groups keep their label,
  description and error inside the root. Overlays are the exception: the
  panel is the root, and the trigger and the anchor sit outside it. A
  button's `frame` and `extras` are the second (owner, 2026-10-22, the items
  spec): the frame goes around the root and the extras, which sit beside it,
  so Button's and ToggleButton's, and the triggers' of Popover and Dialog,
  are outside parts, marked `data-uni-part` and styled on their own. A
  virtualized tree's `scroller` is the third (owner, 2026-12-07, #343): the
  root is the tree and holds every row, so it is as long as all of them,
  and the box that scrolls goes around it as an outside part,
  `data-uni-part="tree-scroller"`.
- **Styles need the root** (owner, 2026-10-19). Most roots are optional, but
  nothing else ties a part to its component in CSS, so a root-less
  component gets no component styles. The testing helpers count a part no
  root is around as the component's.
- A composed definition's parts take the outer definition's markers:
  Select's panel is `data-element="Popover"`, ToggleButton's root is
  `data-uni="toggle-button"` only.
