---
'@uniaria/core': patch
---

Reduced motion, drag endings and keys on controls inside a pressable:

- `createStickToBottom`: `scrollToBottom({ behavior: 'smooth' })` scrolls at once when the reader prefers reduced motion (the page's window matches `(prefers-reduced-motion: reduce)` at the call). So does scroll lock's scroll into view on iOS, the other smooth scroll UniAria starts.
- Slider and `createArea`: the window losing focus during a drag puts the value back where the press found it, as Escape does, with no commit, even before the pointer moved. A drag the browser cancels (`pointercancel`, from a touch that turns into a scroll or a system gesture) still commits what it reached. Splitter already put the layout back on both.
- `createDrag`: `dragend` says what ended the drag in a new `cause` field: `release`, `pointercancel`, `press`, `escape`, `blur`, `cancel`, `disabled` or `stop`. `isCanceled` is unchanged.
- Splitter: unmounting or stopping it during a drag commits the layout the drag reached (`layoutCommit`), as Slider and `createArea` do. It used to commit nothing, though `layoutChange` had already reported that layout.
- `createPress` and Button: a native control inside the pressable part (a link, a button, a checkbox or other input, a `<select>`, a `<textarea>`, a `<summary>`, editable content) keeps its own Enter and Space. The part no longer prevents them or presses, so the link follows, the checkbox toggles and a text field types its space; the click the control's own activation causes presses nothing either. A pointer press on the control still presses the part.
