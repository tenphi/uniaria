---
'@uniaria/core': minor
'@uniaria/react': patch
'@uniaria/vue': patch
---

Your inline style on a Splitter's part stays through every render in React. UniAria leaves a property to you once you set it inline, and React then cleared yours with it at the next render: a panel with `flex: 0 0 120px` became 0 px wide.

A definition of your own can do the same: put the properties it leaves to the consumer in the part's new `yieldedStyle`, with the values their element was rendered with. React and Vue keep rendering them, under the consumer's.
