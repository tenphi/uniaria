---
'@uniaria/core': minor
---

Dialog has a new `openForResult()` action: it opens the dialog as `open()` does and returns a promise that settles when the dialog closes, with its `reason` and `returnValue`, so code can `await` a confirmation. `close(returnValue)` takes the value the promise settles with, which also becomes the native dialog's `returnValue`. The reason is the user's (`escape`, `outside`, `close`, `submit`, `browser`), `action` for `close()`, `refused` when `onOpenChange` cancelled the open, or `unmount`.
