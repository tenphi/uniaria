---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/react': minor
---

Popover takes over native popover markup, so a page can ship popovers that work without JavaScript and load UniAria later:

- The root's `popover` is `manual` while UniAria runs, whatever the markup says, and goes back to the markup's value when `<uni-popover>` disconnects. Development builds no longer warn about it.
- A button whose `popovertarget` names the root acts through the open state instead of toggling the popover behind it: `toggle` opens and closes it (reason `'trigger'`), `show` only opens it, `hide` closes it (reason `'close'`). Controlled, it only reports `openChange`; `isDisabled` keeps it from opening the popover. Focus returns to the button that opened it, and a non-modal popover follows it in the Tab order.
- A root already open when the element is defined stays open, reports `openChange(true)` and keeps focus where it is.
- A script's `showPopover()` is asked of the open state; a script's `hidePopover()` closes it with reason `'browser'`, and a controlled popover the consumer keeps open is shown again.
- React maps `popovertarget` and `popovertargetaction` part attributes to `popoverTarget` and `popoverTargetAction`.
