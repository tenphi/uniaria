---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Pending actions for Button, MenuList and Menu:

- A Promise that `onPress` or `onAction` returns, or passes to `waitUntil()`, keeps the button or the menu item pending until it settles. On the custom elements, a `press` or `action` listener calls `event.waitUntil(promise)`. Button also takes `isPending` (attribute `pending`) for state you already hold.
- While pending it carries `aria-disabled="true"`, `aria-busy="true"` and `data-pending`, keeps focus and its place in the tab order, and refuses presses: a submit button doesn't submit its form again and a link doesn't navigate again. Screen readers hear "Loading" once it has been pending for a second; `pendingAnnouncement` (attribute `pending-announcement`) changes the text, `''` silences it. A rejected Promise ends pending without an unhandled rejection.
- A menu stays open while an item's action is pending, and closes by its usual rules once it resolves, unless it was closed meanwhile. A rejection keeps it open. The menu now reports `action` before it closes, not after.
- Button's state has `isPending`, and MenuList's and Menu's `pendingKeys`.
- `event<Detail>({ isAction: true })` declares an action event in your own definitions: its callback gets `(detail, { source, event, waitUntil })`, `ctx.emit()` returns the wait, and `createPending()` from `@uniaria/core/dom` keeps the component or one of its items pending. `popupResult()` marks a Promise that isn't a wait, as Dialog's `openForResult()` now does.
- `createPress` no longer prevents the click of a keyboard press that made its part disabled, so Space on a submit button submits once, and Space on a link button opens it once, when the press disables the button.
