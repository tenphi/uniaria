---
'@uniaria/core': minor
---

`createPanel` in `@uniaria/core/dom`, for a panel that opens and closes in place, such as a disclosure's or an accordion's. With `isFindable`, a closed panel is `hidden="until-found"` where the browser supports it, so find in page reaches its text and a match opens it through `onReveal`; elsewhere it is plain `hidden`. `--panel-height` and `--panel-width` hold its measured size while it opens or closes, `auto` once open and `0px` while closed, so CSS can animate the height. `supportsHiddenUntilFound(view)` is exported too.
