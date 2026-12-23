---
'@uniaria/testing': patch
---

`releaseInput()`, which `runConformance()` also calls after each scenario, takes the mouse to the page's corner when a test moved it. What the next test renders in the same place is no longer hovered by a mouse nobody moved.
