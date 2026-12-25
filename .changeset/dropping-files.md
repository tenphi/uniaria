---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📥 **FileField** takes files that are dropped or pasted too, with the same checks as chosen ones.

- **Where:** on the field, on a `dropZone` part of it, or anywhere on the page with `fileScope="page"`.
- **While files are dragged,** `data-file-drag`, `data-drop-target` and `data-drop-rejecting` tell your CSS. Nothing renders.
- **A file dropped beside the area does nothing.** The browser would open it, and leave a half-filled form.
- **Pasting a screenshot** works in a text field inside the root, as a chat has it. Text wins where the clipboard has both.
- **A folder** is refused with a message.

**New in `@uniaria/core/dom`:** `createFileDrop`, for a component of your own that takes files, such as a tree's folders, and `readPastedFiles`.

Changes have two new reasons, `drop` and `paste`.
