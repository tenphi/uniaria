---
'@uniaria/testing': patch
---

`runConformance` blurs the focused element before it unmounts a scenario's components, as well as after. Firefox hides its form validation bubble only when the invalid control blurs, and removing a focused element fires no blur, so a bubble a scenario left open used to swallow pointer input in the scenarios after it.
