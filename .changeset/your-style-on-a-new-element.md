---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
---

An item that gets another element keeps what belongs to it:

- **Your inline style on a Splitter panel** that comes with a new element stays. With a `key` that changes, `v-if` and `v-else`, or index keys and another order, UniAria wrote its own `flex` over yours.
- **A panel that its own component hides and shows again** after a resize has its current size.
- **Rows under index keys that change order** keep their inline styles: a Slider's thumbs and the handles of `createReorder`. The Tabs indicator goes on following the size of its tab.
