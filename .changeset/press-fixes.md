---
'@uniaria/core': patch
---

Press, focus and focus-within fixes, which every pressable component (Button and the components built on it, Listbox's options, Tabs) and focusable component shares:

- Components inside a shadow root work. A pointer or key press on a part there ended without `press`, focus within never started, a part already focused when it attached read as unfocused, and typing into a text field there showed its focus ring, since the document sees all of them as the shadow root's host.
- A click that a listener stops before it reaches the pressable part ends the press without `press`. It used to click the part again 80 ms later, which pressed anyway and repeated the native activation (a second form submission). When the element adapter never hears the click because an ancestor stops it, the part also stayed pressed, and keys and pointers did nothing on it from then on.
- Releasing the left mouse button while the right one is held presses, as on a native button. The part used to stay pressed until the next release, and keys did nothing on it meanwhile.
- `createItemPress` cancels a press whose item becomes disabled. The item used to stay pressed, and no other item could be pressed after it.
