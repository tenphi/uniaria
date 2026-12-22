---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
'@uniaria/testing': minor
---

🍞 **ToastRegion** shows short messages from a queue your app creates, so any code can show one: `const toasts = createToastQueue()`, then `toasts.add({ title: 'Saved' })`.

- **Timers:** a toast shows for 5 seconds, and one with an action until it is dismissed. Time stands still while the pointer or keyboard focus is in the region, the window has lost focus or the page is hidden.
- **Buttons:** an action such as Undo runs, then closes its toast. Return a Promise and the toast waits for it, with the button pending.
- **Accessibility:** each toast is announced once, without moving focus. F8 goes to the newest one and back, and Escape closes the one with focus.
- **Over dialogs:** put a region in each modal dialog, on the same queue, and the toasts move to where they can be read and pressed.
- **Only what changed:** a component that renders the toasts renders once when one comes or goes, and never for hover, focus or a pause.

Use `useToastRegion` in React and Vue, or `<uni-toast-region>`. The default look is `@uniaria/styles/css/toast-region.css` or `toastRegionStyles`, and `checkPattern(element, 'toast-region')` checks a region you build yourself.
