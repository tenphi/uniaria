---
'@uniaria/core': patch
---

Fix interaction bugs in `@uniaria/core/dom`. `createInlineEdit` fills
an input that stays from one key to the next with the new key's text
instead of saving the old text under the new key, starts the next key when
the one being edited ends empty, and calls `onCommit` once when it renders
without the input. `createStickToBottom` follows again when the scrollbar
comes back to the end, and keeps following when a wheel or key scrolls a
scroller inside a row. `createContextMenu` no longer opens on a Mac's
Control+Enter that a handler prevented. `avoidKeyboard` lifts the element
again when bound again while a transition takes it back down.
