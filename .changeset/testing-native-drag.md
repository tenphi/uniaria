---
'@uniaria/testing': patch
---

`releaseInput()`, which the conformance runner calls after each scenario, now ends a native drag WebKit left open. A press that dragged selected text ended in WebKit with `dragend` and no `pointerup` or `pointercancel`, so WebKit still took the button for held, and the next scenario's press came as a `pointermove` with no `pointerdown`. Chromium and Firefox are unchanged.
