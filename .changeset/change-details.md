---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Every change callback gets the change's details as its second argument: `onOpenChange(isOpen, details)`. `details.reason` says what asked for it (`press`, `input`, `option`, `trigger`, `escape`, `outside`, `reset`, `action` and more), `details.source` who (`keyboard`, `mouse`, `touch`, `pen`, `virtual`, `programmatic` or `agent`), `details.event` the DOM event, and `details.cancel()` vetoes it: an uncontrolled value goes back before anything renders, and so does an element the browser had changed. On custom elements, change events are cancelable and carry `reason` and `source`; `preventDefault()` cancels. `Bindable.set(value, change)` takes the change from `changeOf()` in `@uniaria/core/dom` and returns whether the value took.
