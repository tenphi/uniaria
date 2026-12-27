---
'@uniaria/core': patch
'@uniaria/elements': patch
---

🐑 A copy (`cloneNode()`) of a live `<uni-slider>` or `<uni-color-area>` that your page gives another value has that value. Before, it took over the first one's value, or a mix of both, and reported it as a change.
