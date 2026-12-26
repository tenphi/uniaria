---
title: Colors
description: '@uniaria/core/colors: read, write, compare and name colors, and get the contrast of two.'
---

`@uniaria/core/colors` works with colors as CSS text, such as `#7a4dbf`. It has no
DOM, so it runs on a server too.

```ts
import {
  colorName,
  contrastRatio,
  formatColor,
  isSameColor,
  parseColor,
} from '@uniaria/core/colors';
```

| Function                     | Returns                                                                                                                             |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `parseColor(text, format?)`  | A `Color`, or `null` for a text that is none. With a [space of your own](#a-space-of-your-own) as `format`, it reads that text too. |
| `formatColor(color, format)` | The color as `'hex'`, `'rgb'`, `'hsl'` or in a space of your own. Empty for a text that is no color.                                |
| `isSameColor(one, other)`    | Whether two are the same, however they are written: `#7a4dbf` and `rgb(122 77 191)`.                                                |
| `colorName(color, options?)` | Its name in English: "dark vibrant purple". With `isHueOnly`, "purple".                                                             |
| `contrastRatio(one, other)`  | WCAG 2's contrast, from 1 to 21. Alpha doesn't count. `NaN` for a text that is no color.                                            |

Each takes a `Color` or a text. A `Color` is `{ rgb, alpha }`, with red, green and blue
from 0 to 1 in sRGB. They are outside of that for a color sRGB can't show.

## What is read

- **Hex** with 3, 4, 6 or 8 digits, with or without `#`.
- **`rgb()`, `rgba()`, `hsl()` and `hsla()`,** with spaces or commas.
- **`oklch()`, `color(srgb …)` and `color(display-p3 …)`.**
- **Percentages, `none` and angle units** in them.

Not read: names such as `red`, `var()`, `calc()`, `color-mix()`, relative colors, `hwb()`,
`lab()` and `lch()`.

## What is written

- **Every hex color comes back** from each format. That takes one decimal in HSL:
  `hsl(263.7 47.1% 52.5%)`.
- **Alpha** is left out when it is 1.
- **A color that doesn't fit** loses chroma, as CSS Color 4 says, so its lightness and
  hue stay about the same.

## Name a swatch

A color alone says nothing to a person who can't see it. A name of your own is best.
Without one:

```html
<span
  role="img"
  aria-label="dark vibrant purple"
  style="background: #7a4dbf"
></span>
```

```ts
swatch.ariaLabel = colorName(color);
```

## A space of your own

`formatColor()` writes, and `parseColor()` reads, any space that says how to get to red,
green and blue and back:

```ts
import type { ColorTextSpace } from '@uniaria/core/colors';

const gray: ColorTextSpace = {
  name: 'gray',
  channels: [{ key: 'light', label: 'Light', min: 0, max: 100, step: 1 }],
  toRgb: ([light = 0]) => [light / 100, light / 100, light / 100],
  fromRgb: ([red, green, blue]) => [((red + green + blue) / 3) * 100],
  parse(text) {
    const light = /^gray\((\d+)\)$/.exec(text)?.[1];
    return light ? { channels: [Number(light)], alpha: 1 } : null;
  },
  format: ([light = 0]) => `gray(${Math.round(light)})`,
};

formatColor('#808080', gray); // "gray(50)"
```

- **`gamut: 'display-p3'`** says that its text holds more than sRGB. Without it, a color
  is mapped to sRGB first.
- **`max`** may be a function of the other channels, as OKLCH's chroma needs.
- **`ColorSpace`** is the same without `parse` and `format`.
