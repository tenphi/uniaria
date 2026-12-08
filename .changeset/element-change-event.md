---
'@uniaria/elements': minor
---

A custom element's change and commit events carry the DOM event behind the change as `event.event`, as `details.event` in React and Vue. A menu around a tree reads from it which row its context menu was asked on, including after an iOS long press or Control+Enter on a Mac, which fire no `contextmenu`.
