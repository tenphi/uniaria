---
'@uniaria/core': patch
---

A keyboard shortcut from `registerShortcut()` runs again as soon as a UniAria dialog closes. It was paused until the dialog's exit animation ended, so Escape and then ⌘K in quick succession did nothing. A modal dialog that UniAria doesn't run still pauses the page's shortcuts for as long as it is open.
