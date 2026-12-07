---
'@uniaria/core': minor
---

A press outside a modal popover, or a Select's list, now closes it and reaches nothing else: no handler on what it hit runs, focus stays and returns to the trigger, and no link, control, text selection or native `<select>` acts. Any mouse button closes it, and a right click no longer opens the browser's menu; a touch that scrolls still scrolls and closes nothing. The new `shouldBlockOutsidePress` prop on Popover and Select (`block-outside-press="false"` on the element, or a function of the target as a property) lets chosen presses close it and act, as before. Non-modal popovers, such as Combobox's list, still let a press outside act. The popovers of Select and Combobox get `role="presentation"`.
