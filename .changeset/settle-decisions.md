---
'@uniaria/core': patch
---

Reduced motion, drag endings and keys on controls inside a pressable:

- `createStickToBottom`: `scrollToBottom({ behavior: 'smooth' })` scrolls at once when the reader prefers reduced motion (the page's window matches `(prefers-reduced-motion: reduce)` at the call). So does scroll lock's scroll into view on iOS, the other smooth scroll UniAria starts.
- Slider and `createArea`: the window losing focus during a drag puts the value back where the press found it, as Escape does, with no commit, even before the pointer moved. A drag the browser cancels (`pointercancel`, from a touch that turns into a scroll or a system gesture) still commits what it reached.
- Splitter now ends drags as Slider and `createArea` do: Escape and the window losing focus put the layout back, while a drag the browser cancels (`pointercancel`) commits the layout it reached (`layoutCommit`) instead of putting it back.
- `createDrag`: `dragend` says what ended the drag in a new `cause` field: `release`, `pointercancel`, `press`, `escape`, `blur`, `cancel`, `disabled` or `stop`. `isCanceled` is unchanged.
- Slider and Splitter: unmounting or stopping one commits what a drag, a held key or (Slider) a track press not yet released reached, as `createArea` does. Splitter used to commit nothing for a drag or a held key, though `layoutChange` had already reported the layout. A Slider stopped while a track press waited kept listening and committed on the release that came after; it now lets the press go.
- `createPress` and Button: a native control inside the pressable part (a link, a button, a checkbox or other input, a `<select>`, a `<textarea>`, a `<summary>`, editable content) keeps its own Enter and Space. The part no longer prevents them or presses, so the link follows, the checkbox toggles and a text field types its space; the click the control's own activation causes presses nothing either, nor does a click with no pointer behind it (a screen reader, `element.click()`) on the control. A pointer press on the control still presses the part.
