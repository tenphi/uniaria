---
'@uniaria/testing': patch
---

`pointer.click()` and `touch.tap()` now send the press and the release back to back, in one Playwright command, through the new `uniPointerClick` and `uniTouchTap` in `uniCommands`, as Playwright's own `mouse.click()` and `touchscreen.tap()` do. The release used to wait for the page to hear back from the press and for the runner to send the next command, so on a loaded machine a click could last longer than a held NumberField stepper waits before it repeats (400ms), and step twice. `pointer.down()` and `pointer.up()` are unchanged, for scenarios that hold a button.
