---
'@uniaria/core': patch
---

In Safari, scrolling with the keyboard no longer counts as using the pointer. Safari tells a mouse that rests over the page that it moved whenever the page scrolls, so focus moved by a script right after could show no focus ring. The same goes for the one move that Safari reports soon after a page has loaded.
