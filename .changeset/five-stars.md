---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
'@uniaria/testing': minor
---

⭐ **Rating** is stars to rate with, whole or in halves. The same component shows an average, such as 4.2.

- **Radios underneath,** so the arrow keys, Tab and screen readers work as in a RadioGroup, and "not rated" is a state of its own.
- **Taking it back:** a `clear` button, Backspace or Delete.
- **The preview under the mouse** fills the stars from CSS alone (`--rating-fill`), and renders nothing.
- **Read-only** is one image with a name: "Average 4.2 out of 5 stars".

Use `useRating` in React and Vue, or `<uni-rating>`. `ratingValues(star, step)` from `@uniaria/core/rating` gives the keys of a star's radios. The default look is `@uniaria/styles/css/rating.css` or `ratingStyles`.

`checkPattern()` takes a rating as a `radio-group`: a button among the radios is fine if Tab skips it.
