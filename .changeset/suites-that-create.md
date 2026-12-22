---
'@uniaria/testing': minor
---

Conformance scenarios can test a component that works with an object the app creates, such as a toast queue. `create('createToastQueue')` in a scenario calls the function you pass in `runConformance`'s `exports`, and `rows()` also renders from a component's `toasts`.
