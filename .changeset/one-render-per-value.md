---
'@uniaria/react': patch
---

`useBehaviorState` no longer renders a component again with the value it has just rendered. It used to when that render added items, such as the rows of a list: their elements told the component of a change before React had finished recording the first render.
