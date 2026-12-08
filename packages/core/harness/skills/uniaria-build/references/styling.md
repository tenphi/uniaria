# Style it

UniAria ships no look. It writes **part markers** and **state attributes** on your elements and keeps them current, and your CSS binds to them. Read `guide/styling.md` for each component's full list, and the component's page for which attributes go on which part.

## The markers

- The root: `[data-uni="select"]`, the component's name.
- A part inside it: `[data-uni="select"] [data-element="Trigger"]`, its name capitalized.
- A part outside the root, like an overlay's trigger: `[data-uni-part="popover-trigger"]`.
- An item: `[data-element="Option"][data-key="apple"]`.

Style through these, never through ids (they're generated) or element structure. A component inside another has parts of its own: leave out what is under a nested `[data-uni]` when a selector could reach both.

## The state

| Attribute                                    | On while                                              |
| -------------------------------------------- | ----------------------------------------------------- |
| `data-hovered`                               | a mouse or pen is over it, never from touch           |
| `data-pressed`                               | a pointer or key presses it                           |
| `data-focus-visible`                         | it has focus from a keyboard or screen reader         |
| `data-focused`, `data-focus-within`          | it, or something in it, has focus                     |
| `data-selected`, `data-indeterminate`        | a checkbox, switch, radio, toggle or option is chosen |
| `data-open`, `data-entering`, `data-exiting` | an overlay is open, opening or closing                |
| `data-expanded`                              | a disclosure's panel shows                            |
| `data-disabled`, `data-readonly`             | it can't change                                       |
| `data-required`, `data-invalid`              | a field is required, or shows an error                |
| `data-placeholder`, `data-empty`             | a select has no value, a list has no options          |
| `data-placement="top"`                       | where a positioned overlay landed                     |

Every part of a component carries its state, so a label or an icon styles from it with no JavaScript. Draw focus rings on `data-focus-visible`, except on text fields, which show focus on `data-focused`. Prefer these to `:hover`, `:active` and `:focus-visible`: they behave the same on touch, keyboard and screen readers.

Overlays get `--anchor-width`, `--available-width` and `--available-height` on their root (a Select's or Combobox's `popover` part): `min-width: var(--anchor-width)`, `max-height: var(--available-height)`. Animate them in with `[data-entering]` or `@starting-style`, and out with `[data-exiting]`: UniAria waits for the animation before it hides them.

A Disclosure's panel gets `--panel-height` and `--panel-width`: `0px` closed, its measured size while it opens or closes, `auto` open. Give it `block-size: var(--panel-height); overflow: clip` and a `height` transition to animate it; the clip also keeps a closed panel's padding off screen, since find in page hides it with `content-visibility`, not `display: none`.

A Slider places nothing itself: it writes `--slider-position` on each thumb, and `--slider-start`, `--slider-end` and each thumb's `--slider-position-<index>` on its root, as percentages of the track. Give the track `position: relative`, the thumbs `position: absolute; inset-inline-start: var(--slider-position)`, and the fill `inset-inline-start: var(--slider-start); inset-inline-end: calc(100% - var(--slider-end))`.

## Plain CSS

```css
[data-uni='switch'] [data-element='Indicator'] {
  inline-size: 2.5rem;
  border-radius: 999px;
  background: GrayText;
}
[data-uni='switch'] [data-element='Indicator'][data-selected] {
  background: AccentColor;
}
[data-uni='switch'] [data-element='Indicator'][data-focus-visible] {
  outline: 2px solid AccentColor;
}
```

## Tasty

With [Tasty](https://tasty.style), the root is the Tasty component: spread `parts.root` on it. The other parts are sub-elements under capitalized keys, and states are the root's (`selected`, `open`), or the part's own with `@own(hovered)`. Follow the Tasty rules in your `AGENTS.md`, and take colors from the project's Glaze palette, never hex values.

```tsx
const CheckboxRoot = tasty({
  as: 'label',
  styles: {
    display: 'inline-flex',
    gap: '1x',
    Indicator: {
      fill: { '': '#surface', '@own(hovered)': '#hover', selected: '#accent' },
    },
  },
});
```

## Default styles

`@uniaria/styles` gives every component a neutral look written against the same markers: `@import '@uniaria/styles/css';` for all of it, `@uniaria/styles/css/layered` to put it in `@layer uniaria` under your own CSS, or one component's file after `tokens.css`. Read `guide/default-styles.md` and `guide/theming.md` before you change its colors or sizes.

## Color

Text needs 4.5:1 against what's behind it; control edges, focus rings and state fills 3:1, in every scheme the app has (light, dark, high contrast). A test in jsdom can't see color: check it in a real browser, or with the project's Glaze tools.

To let people pick light or dark, use `createColorScheme` from `@uniaria/core/preferences` (`api/preferences.md`): it remembers the choice, follows the system's while they pick none, and writes the scheme on `<html>` before the first paint. Don't hand-roll it with `localStorage` and `matchMedia`.
