---
description: 'How a component finds its owner or a linked component: contexts, ids and request events'
paths:
  [
    '/packages/core/src/runtime/**',
    '/packages/core/src/dom/owner*',
    '/packages/core/src/dom/link*',
    '/packages/react/src/owner*',
    '/packages/vue/src/owner*',
    '/packages/elements/src/**',
  ]
---

# Owners and links

## Composition between instances

- A child instance (a radio, a field's control) resolves its owner (the radio
  group, the field) in this order:
  1. **Explicit link** for parts that sit apart: an id-reference attribute on
     elements, like HTML's `for` (`<uni-radio group="plan">`), resolved in
     the instance's root node; the instance itself in an `owner` prop in
     React and Vue.
  2. **React instance context.** `OwnerProvider` provides an instance (or
     the handle `useBehavior` returned) through a context that holds only
     the stable instance, so first render and SSR know the owner. React
     context crosses portals. In Vue every `useBehavior` provides its
     instance (`provide()`) and a child injects the nearest during setup,
     which crosses `<Teleport>` (Vue adapter spec).
  3. **Nearest DOM ancestor.** The child dispatches a bubbling request event
     on connect, following the Context Community Protocol's shape
     (`references/community-protocols/proposals/context.md`). An owner that
     connects later announces itself and waiting children ask again.
- React contexts and Vue's provides carry instances, never state. A context value that changes
  is a bug.
- State flows between stores: `ctx.owner(def)` returns the owner's actions
  and exposed state and subscribes the child's binder to the owner's store.
  It is `undefined` until the owner is resolved; resolving it triggers a
  flush. `ctx.link(key, select)` follows only what `select` returns from
  the linked instance's `api` (`Object.is`), so a field re-runs for its own
  name in a form, not for every keystroke in it (the Form spec).
- Request events are `composed` (owner decision, 2026-10-19): a child in a
  wrapper's shadow root finds the owner its wrapper sits in. Lookup by id
  stays in the child's root node.
- Collections stay data. Owner links are for composed components, not for
  collection items.
- Lookup code lives in `dom/`; the DOM-free runtime only sees `ctx.owner()`
  and `ctx.link()`.
- A link (Tooltip spec, Resolved questions 2) names a small key (`LinkKey`)
  instead of a definition, so the linking component doesn't bundle the one
  it links to: a definition takes it in `links`, the one answering lists it
  in `provides`, and `ctx.link(key)` reads it as `ctx.owner()` does. It comes
  from the prop of the key's name in React and Vue (`tooltip`), else on elements from
  the attribute of that name (an id) or the UniAria host the element sits in
  directly, never through another host. A key may name another attribute
  (`attribute: 'option-tooltip'`) and come only from it (`isAttributeOnly`),
  so a component with two keys for one kind (a Select's `tooltip` and
  `optionTooltip`) inside one host takes the host for the first only (owner,
  2026-10-22, the items spec). A composed definition reads only the links
  its composer passes on through `ctx.use()` (Behavior lives in
  definitions).
- An inherited key (`isInherited: true`; owner, 2026-10-24, the Form spec)
  resolves as an owner does, from the nearest provider across other UniAria
  hosts: `OwnerProvider` and Vue's provides answer it, and on elements the
  request event goes past the host, with a nearer provider that connects
  later taking over. Form's `form` link is one, so a field inside a group
  finds its form. A link prop takes an instance or a handle, and `null`
  means no link (an empty attribute on elements). Elements provide on their
  root part too, so an id finds `<form id="signup">` inside `<uni-form>`;
  ids are read with `getAttribute('id')` and the form's own methods are
  called from `HTMLFormElement.prototype`, since a control named `id`,
  `submit` or `elements` shadows a form's property.
- Tests cover each path: nested, consumer portal (React) or `<Teleport>`
  (Vue), another branch, a React or Vue child inside a custom-element owner,
  and an owner that connects late.
