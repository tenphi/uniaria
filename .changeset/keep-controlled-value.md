---
'@uniaria/core': minor
'@uniaria/elements': patch
---

Setting a custom element's bindable property back to `undefined` (`el.value = undefined`) keeps the value it shows, the last one you set, as its uncontrolled value, rather than going back to the value it had before you took control (#266). `createInstance` takes the new `shouldKeepControlledValue` option for it; React and Vue keep the old behavior.
