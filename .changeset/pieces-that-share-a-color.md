---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
---

🎨 **ColorPicker, ColorArea and ColorSlider** pick a color from the pieces you choose, in your own layout.

- **One color.** An area and any number of sliders inside a ColorPicker share its value, a string such as `#7a4dbf`, or `null`. Each works alone too.
- **Any channel.** Hue, saturation, brightness, lightness, red, green, blue and alpha, or a color space of your own.
- **Nothing gets lost.** A gray keeps its hue, and black its saturation, so no thumb jumps.
- **In the page or in a popover.** Add a trigger, and its name tells the color.
- **Two buttons if you want them:** one takes the color away, and one picks a color from the screen, where the browser can.
- **Drags render nothing.** The colors for your gradients and thumbs are CSS variables: `--color-stops`, `--color-hue` and `--thumb-color`.
- **Names for people who can't see it:** a screen reader says "264°, purple".

`createArea` has `onStart` and `onEnd`, for a value that is more than two numbers.
