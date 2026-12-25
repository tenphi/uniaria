---
'@uniaria/core': patch
---

Dialog, Drawer and Popover: Tab visits what comes through a `<slot>` and the controls inside a nested shadow root, and focus there stays. Tab from an open Menu or Select, or out of a non-modal Popover, also goes on into and out of a shadow root.
