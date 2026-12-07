---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
'@uniaria/testing': minor
---

New Toolbar component (`@uniaria/core/toolbar`, `useToolbar` in `@uniaria/react/toolbar` and `@uniaria/vue/toolbar`, `<uni-toolbar>` in `@uniaria/elements/toolbar`, and its default layout in `@uniaria/styles`), after the WAI-ARIA toolbar: controls of any kind in one tab stop, with the arrow keys, Home and End between them, wrapping by default (`shouldFocusWrap`). It manages focus from its root and writes nothing on the controls: Tab leaves from its end, focus coming back by keyboard returns to the control focused last, text fields keep the keys that move their caret, and focus moves on when the focused control goes away. A toolbar inside another becomes a group of it, through the inherited `toolbar` link. The `focus()` action moves focus into it, as Tab does. The agent bridge lists it as `toolbar`, with its buttons and `press`. `checkPattern` now requires a toolbar's name, checks that its separators run across it, and accepts a toolbar whose controls stay in the tab order when Tab leaves it from either end. An instance that provides an inherited link it also takes no longer answers its own request.
