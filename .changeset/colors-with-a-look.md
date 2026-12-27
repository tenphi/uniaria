---
'@uniaria/styles': minor
---

🎨 **ColorPicker and its pieces have a default look:** `color-picker`, `color-area`, `color-slider`, `color-field`, `color-channel-field` and `color-swatch-group`, each as a stylesheet (`@uniaria/styles/css/color-picker.css`) and as a Tasty style object (`colorPickerStyles`).

- **A thumb shows on any color:** it has a white and a dark ring, and so does its focus ring.
- **A transparent color** lies over a checkerboard.
- **The chosen swatch** has a ring, so it is told by more than its color.
- **In forced colors** the areas, tracks and swatches keep their colors, and what is around them takes the system's.
