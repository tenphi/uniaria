---
'@uniaria/core': patch
---

🧹 **A component that comes back to the page is clean, and works at once.** Vue's `<KeepAlive>` and React's `<Activity>` take a component out of the page and put it back, and so does code that moves an element to another place.

- An item that was hovered, pressed or focused as its list left still looked so when it came back, until the mouse or focus reached it again. Now the items that changed show their state afresh, and only those are written, so a long list comes back as fast as before.
- The same went for focus in DateField, TimeField, a list below its Autocomplete, a toast's button and a Splitter's handle. A few of them also pulled focus back as they returned. An open Combobox that focus left this way comes back closed.
- A custom element with items, such as `<uni-listbox>`, lost the first click after it was moved. Now that click counts.
- A field with `autofocus` in a Form never told its form that focus had left, so a check on blur didn't run.
- DateField, TimeField and DatePicker put their old date back over one that was set while they were out of the page, and the new one was lost. Now they show the new one.
- Two things a Form decides reached a field, but not its items: a read-only Form left the tags' remove buttons in a TagField, and an error it set gave Calendar's grid no `data-invalid`.
- A CommandList whose page changed while it was out of the page came back with the commands and the text of the page before.
