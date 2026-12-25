# ColorPicker spec

Status: draft

## Summary

A person picks a color: on an area, with sliders, as text, or from swatches. The color
is a string such as `#7a4dbf`.

The main idea: **small components that share one color.** An area, a slider, a text field
and a group of swatches each work alone. Inside a ColorPicker they all edit its color. So
an app renders the ones it wants, in its own layout, and bundles no others.

- **WAI-ARIA pattern:** none for a color. The pieces follow the
  [slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/), the
  [radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) and the
  [dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- **Builds on:** Field, Popover, Button, Slider, TextInput, NumberField, RadioGroup's
  radios, and `createArea` (`@uniaria/core/dom`), which was built with this in mind.
- **Custom elements:** yes, one per component.

### What the native input doesn't do

`<input type="color">` is enough for a settings page nobody designs. It isn't Baseline.
These are missing:

| Missing                                         | Here                              |
| ----------------------------------------------- | --------------------------------- |
| No color: it always has one, black at first     | `value: null`                     |
| Transparency: its `alpha` attribute is Safari's | [Alpha](#alpha)                   |
| Any format but hex                              | [Formats](#formats)               |
| Your swatches, your layout, your look           | [The components](#the-components) |
| The same picker in every browser                | all of it                         |

### Not part of it

- **Gradients.** An app builds one from several colors.
- **A color wheel.** Later, if somebody asks. React Aria has one; UI Kit and Zag don't.
- **CMYK, Lab and named inks.** They need color profiles.
- **Choosing accessible pairs.** The docs show how to compute the contrast of two colors.

### How the facts are marked

- **Read:** in the published code of React Aria 3.54, Zag 1.49 and Cube UI Kit 0.244, and
  in `web-features`.
- **Measured:** only the size of the color math, in a prototype.
- **Nothing here was heard yet.** [Build steps](#build-steps) start with a probe.

## The components

| Component            | Element                    | Level     | What it is                                                                   | Built from                                |
| -------------------- | -------------------------- | --------- | ---------------------------------------------------------------------------- | ----------------------------------------- |
| **ColorPicker**      | `<uni-color-picker>`       | a field   | Holds the color for all the others, with a button and a popover if you want. | Field, Popover, Button                    |
| **ColorArea**        | `<uni-color-area>`         | a control | Saturation and brightness at once.                                           | `createArea`                              |
| **ColorSlider**      | `<uni-color-slider>`       | a control | One channel: hue, alpha, red, …                                              | Slider                                    |
| **ColorField**       | `<uni-color-field>`        | a field   | The color as text, or one channel as a number.                               | Field and TextInput, or NumberField       |
| **ColorSwatchGroup** | `<uni-color-swatch-group>` | a field   | Fixed colors to choose from.                                                 | Field, and RadioGroup's radios, as Rating |

- **Alone,** each has a `value` of its own, with `valueChange`, `valueCommit`, `format`,
  `hasAlpha` and `getColorName` as the picker's. A hue slider in a settings page needs no
  picker.
- **Inside a ColorPicker,** a piece finds it as a Radio finds its RadioGroup
  (`ctx.owner()`), and has no `value` of its own. In a popover too: it stays where it is
  in the DOM.
- **ColorField is a field of its own inside the picker as well,** with its label. The
  form gets only the picker's value.

There is no component for a plain swatch. It is a `<span>` with a background, and
[`colorName()`](#the-module-for-colors) gives its name. The docs show it.

## ColorPicker

### Anatomy

| Part                                       | Element               | Attributes UniAria owns                                                          | Notes                                            |
| ------------------------------------------ | --------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------ |
| root, label, description, error, errorText | as Field's            | Field's                                                                          |                                                  |
| trigger                                    | `button`              | Button's, Popover's trigger's, `aria-label`                                      | Optional. "Choose color, dark vibrant purple".   |
| popover, arrow, close                      | as Popover's          | Popover's: `role="dialog"`, named by the label                                   | Optional.                                        |
| eyeDropper                                 | `button`              | Button's, `aria-label`, `hidden` where the browser has none                      | Optional. [The eye dropper](#the-eye-dropper)    |
| clear                                      | `button`              | Button's, `aria-label`, `tabindex="-1"`, `hidden` when there is nothing to clear | Optional, as DatePicker's.                       |
| hiddenInput                                | `input type="hidden"` | `name`, `value`, `form`, `disabled`                                              | Written into your markup by you, as DateField's. |

**Without `trigger` and `popover`** the picker is inline: the pieces stand in the root.
Nothing else changes.

```html
<uni-color-picker name="accent" default-value="#7a4dbf">
  <div data-uni="color-picker">
    <span data-element="Label">Accent color</span>
    <button data-element="Trigger" type="button"></button>
    <div data-element="Popover">
      <uni-color-area>…</uni-color-area>
      <uni-color-slider channel="hue">…</uni-color-slider>
      <uni-color-field>…</uni-color-field>
    </div>
    <input data-element="HiddenInput" type="hidden" />
  </div>
</uni-color-picker>
```

### Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`, `isReadOnly`,
Popover's four as in DatePicker, and:

| Prop                | Type                         | Default                          | Bindable | Change event  | Notes                                                                                                    |
| ------------------- | ---------------------------- | -------------------------------- | -------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| value               | `string \| null`             | `null`                           | yes      | `valueChange` | Any text of [Formats](#formats). `null` is no color.                                                     |
| isOpen              | `boolean`                    | `false`                          | yes      | `openChange`  |                                                                                                          |
| format              | `ColorFormat`                | `'hex'`                          | no       | —             | What the value is written in: [Formats](#formats), or [a space of your own](#a-color-space-of-your-own). |
| hasAlpha            | `boolean`                    | `false`                          | no       | —             | [Alpha](#alpha)                                                                                          |
| shouldCloseOnSelect | `boolean`                    | `false`                          | no       | —             | A swatch closes the popover.                                                                             |
| buttonLabel         | `string`                     | `'Choose color'`                 | no       | —             | The trigger's name. The color follows it.                                                                |
| eyeDropperLabel     | `string`                     | `'Pick a color from the screen'` | no       | —             |                                                                                                          |
| clearLabel          | `string`                     | `'Clear'`                        | no       | —             |                                                                                                          |
| getColorName        | `(color, details) => string` | English                          | no       | —             | [Names](#names-of-colors). Property only.                                                                |

**Events:** `valueChange` for each step, and `valueCommit` once a drag, a held key, a
typed text, a swatch or the eye dropper is done, as Slider's. Save on `valueCommit`.

**Actions:** `open()`, `close()`, `clear()` and `pickFromScreen()`.

**Public state:** `value`, `isOpen`, `hasEyeDropper`, and Field's.

## ColorArea

The horizontal axis is saturation, the vertical one brightness (HSB, as in every design
tool). The hue comes from the picker, or from the area's own `value`.

| Part   | Element              | Attributes UniAria owns                                  |
| ------ | -------------------- | -------------------------------------------------------- |
| root   | any; usually `div`   | `role="group"`, `aria-label` ("Color"), state attributes |
| thumb  | any; usually `div`   | `createArea`'s                                           |
| xInput | `input type="range"` | `createArea`'s, `aria-roledescription` ("2D slider")     |
| yInput | `input type="range"` | the same                                                 |

- **Pointer:** a press moves the thumb there and a drag follows. Escape puts the color back.
- **Two native ranges,** so a phone's screen reader can set each axis. Tab stops once.
- **From right to left** the horizontal axis swaps, as the sliders do.

## ColorSlider

Slider with one more prop, `channel`: `'hue'`, `'alpha'`, `'red'`, `'green'`, `'blue'`,
`'saturation'`, `'lightness'`, `'brightness'`, `'chroma'`. The channel sets the range, the
step and the value text. Its parts are Slider's.

- **`space`** says which one `saturation` and `lightness` belong to: `'hsb'` (default),
  `'hsl'`, `'oklch'`, or [one of your own](#a-color-space-of-your-own).
- **Its name** is the channel's ("Hue") unless you render a label.
- **`--color-stops`** on the track is a list of colors along it, for a gradient. A channel
  that isn't even on the screen, such as an OKLCH one, gets enough of them to look right.
- **Chroma ends where the screen does:** `maxValue` is the most this lightness and hue can
  show in the [gamut](#wide-gamut), as UI Kit's does.

## ColorField

One text for the whole color, or a number for one channel (`channel="red"`), as React
Aria's ColorField.

- **It reads every format,** whatever `format` is: `#7a4dbf`, `7a4dbf`, `rgb(122 77 191)`,
  `rgb(122, 77, 191)`, `oklch(52.8% 0.172 298.5)`. A pasted color works.
- **It changes the color** on Enter and when focus leaves, not while a person types: half
  of a hex text is another color (`#7a4` of `#7a4dbf`).
- **A text that is no color** goes back to the last color, as NumberField's does.
- **An empty text** is `null`. In a required field it is invalid.
- **Named colors** (`red`) are not read, as in UI Kit and React Aria.
- **A channel** is a NumberField with the channel's range and unit. Arrow keys step it.

## ColorSwatchGroup

A field of radios, one for each color.

- **The key of a swatch is its color,** as you write it: `getItemProps('swatch', '#7a4dbf')`.
- **Colors are compared as colors:** a value of `rgb(122 77 191)` selects the swatch
  `#7a4dbf`. The value then reported is written in `format`.
- **Its name** is the color's, or the `aria-label` you give it ("Brand"). A name of your
  own is better: the docs say so.
- **Selecting one in a popover** doesn't close it. `shouldCloseOnSelect` on the picker does.
- **Two swatches of the same color** are a mistake: a warning in development. Only the
  first one is ever selected.

## The color

### Formats

| `format`       | Written as                           | Holds more than sRGB |
| -------------- | ------------------------------------ | -------------------- |
| `'hex'`        | `#7a4dbf`, `#7a4dbf80` with alpha    | no                   |
| `'rgb'`        | `rgb(122 77 191)`                    | no                   |
| `'hsl'`        | `hsl(264 47% 53%)`                   | no                   |
| `'oklch'`      | `oklch(52.8% 0.172 298.5)`           | yes                  |
| `'display-p3'` | `color(display-p3 0.453 0.31 0.724)` | yes                  |

- **A value of yours stays as you wrote it** until a person changes the color. Nothing is
  reported on mount, so a form isn't dirty. From the first change it is written in `format`.
- **`oklch()` and `color()`** are Baseline widely available since November 2025.

### What a string can't hold

Gray has no hue, and black has no saturation. If the picker kept only the string, a hue
slider would jump to red as soon as the area reaches gray.

- **The picker remembers** the hue and the saturation that were set last, as long as the
  color stays the one it reported. A color from outside starts anew.
- **Moving one channel never moves another one's thumb,** whatever rounding `format` does.

This is why the pieces share an instance and not a string, and why an inline picker is a
ColorPicker too.

### Alpha

Without `hasAlpha`, colors are opaque: the alpha of a pasted text is dropped, as UI Kit
does. With it, `format` writes the alpha when it is less than 1, and `channel="alpha"`
makes sense.

### Wide gamut

A color outside sRGB needs a `format` that can hold one. So the gamut follows `format`:
Display P3 for `'oklch'` and `'display-p3'`, sRGB for the others. There is no prop of its
own.

- **A color that doesn't fit** keeps its lightness and hue and loses chroma, instead of
  cutting off red, green or blue, which shifts the hue.
- **On a screen without P3** the browser shows the nearest color it can. The value is right.

### A color space of your own

A design system may think in other axes than ours: UI Kit has OKHSL and OKHST. So `format`
and `space` take an object as well as a name, from step 1 on:

```ts
interface ColorSpace {
  /** Names it, also in `getColorName`'s and an agent's texts. */
  readonly name: string;
  readonly channels: readonly ColorChannel[];
  /** To red, green and blue, 0 to 1 in sRGB. Outside of it for a wider gamut. */
  toRgb(channels: readonly number[]): readonly [number, number, number];
  fromRgb(rgb: readonly [number, number, number]): readonly number[];
  /** Reads its own text, or returns `null`. */
  parse(text: string): { channels: readonly number[]; alpha: number } | null;
  format(channels: readonly number[], alpha: number): string;
}

interface ColorChannel {
  /** What a ColorSlider's `channel` names: `'tone'`. */
  readonly key: string;
  /** What a screen reader says: "Tone". */
  readonly label: string;
  readonly min: number;
  /** A number, or one that depends on the others, as chroma's does. */
  readonly max: number | ((channels: readonly number[]) => number);
  readonly step: number;
  readonly formatOptions?: Intl.NumberFormatOptions;
}
```

UI Kit's tone, with Glaze's functions:

```tsx
const okhst: ColorSpace = {
  name: 'okhst',
  channels: [
    HUE,
    SATURATION,
    { key: 'tone', label: 'Tone', min: 0, max: 100, step: 1 },
  ],
  toRgb: ([h, s, t]) => {
    const color = okhstToOkhsl({ h, s: s / 100, t: t / 100 });
    return okhslToSrgb(color.h, color.s, color.l);
  },
  // fromRgb, parse and format the same way
};

<ColorPicker format={okhst}>
  <ColorSlider space={okhst} channel="tone" />
</ColorPicker>;
```

- **Red, green and blue** are what every space meets in. A design system's math has that
  already, as Glaze's does, and a picker for hex needs no other math.
- **Make the object once,** outside the component, as with `createBaseStyle()`.
- **ColorField reads its text too,** when it is the picker's `format`.
- **Our own** `hsb`, `hsl` and `oklch` have the same shape inside, so the type is proved by
  use. In a custom element, `format` and `space` take an object as a property.
- **[What a string can't hold](#what-a-string-cant-hold)** counts for it as well: a slider's
  channels are kept as they were set.

### The module for colors

`@uniaria/core/colors`, written here, since no dependency is approved for it. It has no
DOM, as `@uniaria/core/dates`. `ColorFormat` is
`'hex' | 'rgb' | 'hsl' | 'oklch' | 'display-p3' | ColorSpace`:

```ts
parseColor(text: string): Color | null;
formatColor(color: Color, format: ColorFormat): string;
isSameColor(one: string, other: string): boolean;
colorName(color: Color | string): string; // "dark vibrant purple"
contrastRatio(one: string, other: string): number; // WCAG 2
```

## The eye dropper

`EyeDropper` exists only in Chromium on a computer, and isn't Baseline. So:

- **The button is hidden** where there is none, and in the server's HTML. `hasEyeDropper`
  tells the app.
- **The color it returns is opaque sRGB.** It replaces the whole color, alpha too.
- **Escape while picking** changes nothing. The popover stays open, for Escape and for the
  press on the page.
- **Focus** goes back to the button.

## Names of colors

A person who can't see the color hears its name with its numbers, as in React Aria: "Hue
264°, purple". The name comes from OKLCH: a hue out of about ten, with "light", "dark",
"pale" or "vibrant".

- **The default is English.** `getColorName(color, { hue, lightness, chroma, locale })`
  replaces it, as Rating's `getValueText`. The docs show another language.
- **It costs about 0.5 kB,** next to 0.9 kB for hex, RGB and HSL (Brotli, a prototype). Most
  of it is the way to OKLCH, which step 3 needs too. ColorField doesn't need names, so it
  doesn't bundle them.
- **It is on:** the trigger, the area, the sliders except alpha, and swatches without a
  name of yours.

## Keyboard

| Key                              | Where        | Behavior                                                                   |
| -------------------------------- | ------------ | -------------------------------------------------------------------------- |
| Enter, Space                     | trigger      | Opens the popover.                                                         |
| Escape                           | popover      | Closes it and keeps the color. During a drag it puts the color back first. |
| Arrow Left, Arrow Right          | area         | Saturation by 1%. With Shift by 10%.                                       |
| Arrow Up, Arrow Down             | area         | Brightness, the same.                                                      |
| Page Up, Page Down               | area         | Brightness by 10%.                                                         |
| Home, End                        | area         | Saturation to its ends.                                                    |
| Arrow keys, Page keys, Home, End | a slider     | Slider's.                                                                  |
| Enter                            | the text     | Takes the color. In a popover it doesn't submit the form around it.        |
| Arrow keys                       | the swatches | The next swatch, and selects it, as in RadioGroup.                         |

## Focus

- **Opening** moves focus to the first control in the popover, as Popover does. With a
  mouse too, so Escape works.
- **Closing** gives it back to the trigger.

## Styling tokens

| Token                           | On                        | Meaning                                          |
| ------------------------------- | ------------------------- | ------------------------------------------------ |
| `--color-value`                 | every part of a picker    | The color, with alpha, for the trigger's swatch. |
| `--color-opaque`                | every part of a picker    | The same without alpha, for the alpha track.     |
| `--color-hue`                   | a ColorArea               | The full color of the hue, for its gradient.     |
| `--color-stops`                 | a ColorSlider's track     | Colors along the track.                          |
| `--color-value`                 | a thumb, a swatch         | Its own color.                                   |
| `--area-x`, `--area-y`          | a ColorArea and its thumb | `createArea`'s.                                  |
| `--slider-position`             | a ColorSlider's thumb     | Slider's.                                        |
| `data-empty`                    | every part of a picker    | No color.                                        |
| `data-open`, `data-dragging`, … |                           | Popover's, Slider's and Field's.                 |

- **A drag renders nothing:** the variables are written to the elements.
- **Forced colors:** a gradient is dropped there. The default styles set
  `forced-color-adjust: none` on the area, the tracks and the swatches, and the docs say
  that your CSS needs it too.

## What a screen reader should say

From React Aria's texts, to be heard before they become scenarios:

| Step              | Text                                                                    |
| ----------------- | ----------------------------------------------------------------------- |
| The trigger       | "Choose color, dark vibrant purple", button, collapsed, opens dialog    |
| Tab to the area   | "Saturation 60%, Brightness 75%, dark vibrant purple", 2D slider, Color |
| Arrow Right on it | "Saturation 61%, dark vibrant purple"                                   |
| The hue slider    | "Hue", slider, "264°, purple"                                           |
| A swatch          | "Brand", radio button, not checked, 1 of 6                              |

## The rest

- **Forms:** the hidden input submits the string, and nothing for `null`. Reset, a saved
  value, Back and a disabled fieldset work as in DateField.
- **Read-only:** the popover opens, as DatePicker's, and shows the color. Nothing changes it.
- **Server HTML:** the variables, the names and the thumbs' places are in the part props.
- **Idle cost:** none.
- **Agent bridge:** kind `color-picker`. State: `value`, `open`. Actions: `setValue`,
  `clear`, `setOpen`. `setValue` takes any format, and fails for a text that is no color.

## Changes outside this spec

Both are useful by themselves, and are [step 0](#build-steps):

- **`createArea`:** `isReadOnly`. It has only `isDisabled`.
- **Slider:** `getValueText`, as Rating and Progress have, for `aria-valuetext` and the
  output. It has only `formatOptions`. ColorSlider adds the color's name with it.

## Build steps

Each step is a pull request with the scenarios, and one with the component.

0. **The two changes outside,** in a small pull request.
1. **The color itself.**
   - **First a probe with VoiceOver and NVDA** on plain HTML: the area with its two ranges,
     a hue slider with a name in its value, and a swatch. What an area with two axes says is
     the largest unknown here, so its texts and roles are settled before any scenario.
   - `@uniaria/core/colors` for hex, RGB and HSL, with the type `ColorSpace`.
   - ColorSlider, ColorArea, and ColorPicker with its popover, inline, alpha and in a form.
   - UI Kit's HueSlider is possible then, and so are sliders for its own spaces.
2. **Text and choices.**
   - First a probe of the eye dropper in Chromium with a popover open: what closes it, and
     where focus is after Escape. A headless browser may have none, so a test stands in.
   - ColorField, ColorSwatchGroup, `clear` and the eye dropper. UI Kit's ColorInput and
     ColorSwatchGroup are possible then.
3. **More than sRGB:** `oklch` and `display-p3`, their channels, and mapping into the gamut.

## Deviations from the WAI-ARIA pattern

- **The area** has no pattern. It has two native ranges and the role description "2D
  slider", as React Aria.

## Compared

| Topic             | UniAria                             | React Aria                 | Zag                   | Cube UI Kit                                          |
| ----------------- | ----------------------------------- | -------------------------- | --------------------- | ---------------------------------------------------- |
| Pieces            | five components that share a picker | seven, that share a picker | one, with all parts   | ColorInput, ColorPicker, ColorSwatchGroup, HueSlider |
| Value             | a string                            | a `Color` object           | a `Color` object      | a string                                             |
| No color          | `null`                              | `null` in ColorField only  | no                    | `null`                                               |
| Area              | yes                                 | yes                        | yes                   | no: three sliders                                    |
| Alpha             | a choice                            | in its `Color` object      | in its `Color` object | dropped                                              |
| Spaces            | HSB, HSL, RGB, then OKLCH           | HSB, HSL, RGB              | HSB, HSL, RGB         | OKHST, OKLCH, RGB                                    |
| Wide gamut        | step 3                              | no                         | no                    | no                                                   |
| Names of colors   | yes                                 | yes, translated            | no                    | the color as text                                    |
| Eye dropper       | yes                                 | the app's                  | yes                   | no                                                   |
| Keeps hue on gray | yes                                 | in its `Color` object      | in its `Color` object | in its canonical color                               |

UI SDK's `createArea` is what ours was adapted from.

**What UI Kit still needs:** its OKHSL and OKHST, which it adds as
[a space of its own](#a-color-space-of-your-own).

## Open questions

None. The first answers, by the coordinating session, delegated by @tenphi on 2026-12-25,
are all as recommended (✅). They come from the summary, before the review of this text:

1. **One component or several?**
   - ✅ (a) Several that share a picker, as React Aria.
   - (b) One ColorPicker with all the parts, as Zag.
   - Why (a): UI Kit has three sliders and no area, a settings page has one hue slider, and
     a toolbar has only swatches. With (b) each of them bundles everything, and a list of
     sliders would be item parts, which can't compose Slider.
2. **What is the value?**
   - ✅ (a) A string, written in `format`.
   - (b) A `Color` object.
   - Why (a): it goes into CSS, a form and JSON as it is, and UI Kit has it. The price is
     [what a string can't hold](#what-a-string-cant-hold), which the picker remembers.
3. **When does typing change the color?**
   - ✅ (a) On Enter and when focus leaves.
   - (b) With each key that makes a valid color.
   - Why (a): `#7a4` on the way to `#7a4dbf` is a valid color, so (b) flashes green. React
     Aria does (a). UI Kit does (b).
4. **Is an inline picker a component of its own,** as Calendar is to DatePicker?
   - ✅ (a) No: ColorPicker without `trigger` and `popover`.
   - (b) ColorPanel.
   - Why (a): Calendar is a control with its own keys. An inline picker is only the color its
     pieces share.
5. **OKHSL and OKHST for UI Kit?**
   - ✅ (a) Not here. UI Kit brings Glaze's math as [a space of its
     own](#a-color-space-of-your-own), from step 1.
   - (b) Build them in.
   - (c) Approve Glaze as a dependency of `@uniaria/core`.
   - Why (a): only UI Kit asks for them, and everybody would bundle (b) or (c).
6. **Names of colors in English only?**
   - ✅ (a) Yes, with `getColorName` for another language.
   - (b) React Aria's translations into about 30 languages.
   - Why (a): it is what Rating and Slider do, and (b) is a large table.
7. **`hasAlpha` off by default?**
   - ✅ (a) Yes.
   - (b) On, as React Aria and Zag.
   - Why (a): most apps store six digits. An alpha that nobody expects breaks them, and a
     missing one is seen at once.
8. **In which order?**
   - ✅ (a) As in [Build steps](#build-steps).
   - (b) Text and swatches first, since UI Kit's users type and paste colors.
   - Why (a): ColorField alone is a TextField with a check, and the area and sliders prove
     the shared color, which is the hard part.
