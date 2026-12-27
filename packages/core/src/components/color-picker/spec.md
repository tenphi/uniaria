# ColorPicker spec

Status: approved by the coordinating session, delegated by @tenphi on 2026-12-24

## Summary

A person picks a color: on an area, with sliders, as text, or from swatches. The color is a string such as `#7a4dbf`.

The main idea: **small components that share one color.** An area, a slider, a text field and a group of swatches each work alone. Inside a ColorPicker they all edit its color. So an app renders the ones it wants, in its own layout, and bundles no others.

- **WAI-ARIA pattern:** none for a color. The pieces follow the [slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/), the [radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) and the [dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- **Builds on:** Field, Popover, Button, Slider, TextInput, NumberInput, RadioGroup's radios, and `createArea` (`@uniaria/core/dom`).
- **Links:** `form` and `tooltip` for the picker, and `picker` for its pieces.
- **Custom elements:** yes, one per component.

### What the native input doesn't do

`<input type="color">` is enough for a settings page nobody designs. It isn't Baseline. These are missing:

| Missing                                         | Here                              |
| ----------------------------------------------- | --------------------------------- |
| No color: it always has one, black at first     | [No color](#no-color)             |
| Transparency: its `alpha` attribute is Safari's | [Alpha](#alpha)                   |
| Any format but hex                              | [Formats](#formats)               |
| Your swatches, your layout, your look           | [The components](#the-components) |
| The same picker in every browser                | all of it                         |

### Not part of it

- **Gradients.** An app builds one from several colors.
- **A hue as a number,** such as UI Kit's HueSlider from 0 to 359. That is a Slider with `getValueText`, as its spec says.
- **CMYK, Lab and named inks.** They need color profiles.
- **Choosing accessible pairs.** The docs show how to compute the contrast of two colors.

### Later

- **Other axes on the area,** such as OKLCH's. The colors that exist there aren't a rectangle.
- **A color wheel.** React Aria has one; UI Kit and Zag don't.
- **"No color" as a swatch.**
- **A list of spaces** to read several notations of your own.
- **A typed notation that stays,** as with UI Kit's `formatMode`.

### How the facts are marked

- **Read:** in the published code of React Aria 3.54, Zag 1.49 and Cube UI Kit 0.244, in UI SDK's repository (c6507be), and in `web-features`.
- **Measured:** in Chromium or in a prototype of the math, on 2026-12-25. Each measured case becomes a scenario or a test.
- **Heard:** with VoiceOver and NVDA in a [probe](https://github.com/tenphi/uniaria/actions/runs/51975971727) of plain HTML, on 2026-12-26. UniAria's own components are heard in the scenarios for real screen readers.

## The components

| Component             | Element                     | Level     | What it is                                                                   | Built from                                |
| --------------------- | --------------------------- | --------- | ---------------------------------------------------------------------------- | ----------------------------------------- |
| **ColorPicker**       | `<uni-color-picker>`        | a field   | Holds the color for all the others, with a button and a popover if you want. | Field, Popover, Button                    |
| **ColorArea**         | `<uni-color-area>`          | a control | Saturation and brightness at once.                                           | `createArea`                              |
| **ColorSlider**       | `<uni-color-slider>`        | a control | One channel: hue, alpha, red, …                                              | Slider                                    |
| **ColorField**        | `<uni-color-field>`         | a field   | The whole color as text.                                                     | Field, TextInput                          |
| **ColorChannelField** | `<uni-color-channel-field>` | a field   | One channel as a number.                                                     | Field and NumberInput, as NumberField     |
| **ColorSwatchGroup**  | `<uni-color-swatch-group>`  | a field   | Fixed colors to choose from.                                                 | Field, and RadioGroup's radios, as Rating |

- **ColorArea and ColorSlider submit nothing** and take no `name`. For a form, put them in a picker without a trigger.
- **There is no component for a plain swatch.** It is a `<span>` with a background, and [`colorName()`](#the-module-for-colors) gives its name. The docs show it.

### How a piece finds its picker

Through an inherited link, as a field finds its Form: `colorPickerLink` in `color-picker/link.ts` (`{ name: 'picker', isInherited: true }`).

- **By itself:** the nearest picker around it, also from inside the popover.
- **Elsewhere on the page:** the prop `picker` in React and Vue takes an instance. On an element, the attribute `picker="accent"` takes an id.
- **None on purpose:** `picker={null}` in React and Vue. On an element, an empty attribute.
- **Not `ctx.owner()`,** which imports the owner's definition. A lone hue slider would bundle Popover and Button: 33.9 kB in place of 18.4 (measured). Each piece has a size limit from step 1 on.

### What a piece takes from its picker

|                                                                     | In a picker                                                                                                                               | Alone                   |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `value`, `defaultValue`, `name`                                     | Not used. A warning in development.                                                                                                       | Its own.                |
| `valueChange`, `valueCommit`                                        | The picker reports them.                                                                                                                  | Its own.                |
| `isDisabled`, `isReadOnly`                                          | On if either has it.                                                                                                                      | Its own.                |
| `hasAlpha`, `getColorName`, `locale`, `channelLabels`, `emptyLabel` | The picker's.                                                                                                                             | Its own.                |
| `format`                                                            | The picker's. A ColorField may have its own for the text it shows, and it reads that one too. The value is still written in the picker's. | Its own.                |
| `aria-invalid`, `aria-required`, the error                          | Go to the picker's ColorFields, since neither a group nor a button takes them.                                                            | Field's, on the fields. |
| Agent bridge                                                        | Not listed: the picker is.                                                                                                                | Listed.                 |

Every piece has `hasPicker` in its public state.

**Props of a lone piece,** beside those of its own section: `value` (`string | null`, bindable, `valueChange`), `format`, `hasAlpha`, `locale`, `channelLabels`, `emptyLabel`, `getColorName`, `isDisabled`, `isReadOnly`, and the event `valueCommit`. The three fields have Field's too.

## ColorPicker

### Anatomy

| Part                          | Element               | Attributes UniAria owns                                                                                                            | Notes                                                                                                |
| ----------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`    | Field's control: `role="group"`, `aria-labelledby`, `aria-describedby`                                                             | Named by the label. Without a trigger it is described by the description and the error, as Rating's. |
| label                         | `span` by default     | Field's                                                                                                                            | A press on it goes to the trigger, inline to the first control.                                      |
| trigger                       | `button`              | Button's, `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`, `aria-label`, `aria-labelledby` (on iOS), `aria-describedby` | Optional. [The trigger](#the-trigger)                                                                |
| value                         | any; usually `span`   | **element-owned content:** the color as text, or `emptyLabel`                                                                      | Optional. Written without a render.                                                                  |
| popover, arrow, close         | as Popover's          | Popover's: `role="dialog"`, named by the label                                                                                     | Optional.                                                                                            |
| eyeDropper                    | `button`              | Button's, `aria-label`, `hidden` where the browser has none                                                                        | Optional. [The eye dropper](#the-eye-dropper)                                                        |
| clear                         | `button`              | Button's, `aria-label`, `hidden` while empty, disabled or read-only                                                                | Optional. [Clearing](#clearing)                                                                      |
| hiddenInput                   | `input type="hidden"` | `name`, `disabled`, `form`; the `value` property                                                                                   | As DateField's.                                                                                      |
| description, error, errorText | any                   | Field's                                                                                                                            | Optional.                                                                                            |

**Without `trigger` and `popover`** the picker is inline: the pieces stand in the root.

```html
<uni-color-picker name="accent" default-value="#7a4dbf">
  <div data-uni="color-picker">
    <span data-element="Label">Accent color</span>
    <button data-element="Trigger" type="button">
      <span data-element="Value"></span>
    </button>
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

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`, `isReadOnly`, Popover's four as in DatePicker, and:

| Prop                | Type                                | Default                          | Bindable | Change event  | Notes                                                                                                    |
| ------------------- | ----------------------------------- | -------------------------------- | -------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| value               | `string \| null`                    | `null`                           | yes      | `valueChange` | Any text of [Reading](#reading).                                                                         |
| isOpen              | `boolean`                           | `false`                          | yes      | `openChange`  |                                                                                                          |
| format              | `ColorFormat`                       | `'hex'`                          | no       | —             | What the value is written in: [Formats](#formats), or [a space of your own](#a-color-space-of-your-own). |
| hasAlpha            | `boolean`                           | `false`                          | no       | —             | [Alpha](#alpha)                                                                                          |
| shouldCloseOnSelect | `boolean`                           | `false`                          | no       | —             | A swatch closes the popover.                                                                             |
| locale              | `string`                            | the page's                       | no       | —             | For the numbers, and for `getColorName`.                                                                 |
| buttonLabel         | `string`                            | `'Choose color'`                 | no       | —             | The trigger's name. The color follows it.                                                                |
| requiredDescription | `string`                            | `'Required'`                     | no       | —             | As FileField's.                                                                                          |
| emptyLabel          | `string`                            | `'No color'`                     | no       | —             |                                                                                                          |
| channelLabels       | `Partial<Record<string, string>>`   | English                          | no       | —             | `{ hue: 'Farbton' }`. Property only.                                                                     |
| eyeDropperLabel     | `string`                            | `'Pick a color from the screen'` | no       | —             |                                                                                                          |
| clearLabel          | `string`                            | `'Clear'`                        | no       | —             |                                                                                                          |
| getColorName        | `(color: Color, details) => string` | English                          | no       | —             | [Names](#names-of-colors). Property only.                                                                |

**Actions:** `open()`, `close()`, `clear()` and `pickFromScreen()`, which returns a promise of whether a color was picked.

### Public state

`value`, `isOpen`, `isExiting`, `isEmpty`, `hasEyeDropper`, and Field's.

The pieces cost time to mount: about 4 ms for each picker in a table of them (measured). So the docs render them only while the popover shows, from `isOpen` and `isExiting`.

### The trigger

- **Its name** is `buttonLabel` and the color: "Choose color, dark vibrant purple". Without a color it is `buttonLabel` alone, as DatePicker's. A trigger with a visible text of its own passes that text as `buttonLabel`.
- **Its description** has the description, the shown error and "Required", since a button takes neither `aria-required` nor `aria-invalid`. The group around it has none then: VoiceOver would say it twice, and NVDA doesn't read a group's (heard).
- **On iOS,** which reads no groups, `aria-labelledby` adds the label.
- **Focus after a failed submit** goes to the trigger, inline to the first control.

### Clearing

- **`clear` stays in the Tab order,** as FileField's, since no key does the same.
- **Focus** then goes to the trigger. From inside the popover it goes to the popover, inline to the first control beside `clear`. Where `clear` is the only one, focus is left to the page.
- **"No color" is announced,** once the value took it, as Rating does.

### Closing from a swatch

With `shouldCloseOnSelect`, a press, Space or Enter on a swatch closes the popover, also on the chosen one. `openChange` then has the reason `option`, as DatePicker's. Arrow keys select and never close. A browser sends no change for Space on a checked radio, so the group handles both keys itself.

## ColorArea

The horizontal axis is saturation, the vertical one brightness (HSB, as in design tools).

| Part           | Element              | Attributes UniAria owns                                                             |
| -------------- | -------------------- | ----------------------------------------------------------------------------------- |
| root           | any; usually `div`   | `role="group"`, state attributes                                                    |
| thumb          | any; usually `div`   | `createArea`'s                                                                      |
| xInput, yInput | `input type="range"` | `createArea`'s, `aria-label` (`areaLabel`), `aria-roledescription`, `aria-readonly` |

| Prop                | Type     | Default       |
| ------------------- | -------- | ------------- |
| areaLabel           | `string` | `'Color'`     |
| areaRoleDescription | `string` | `'2D slider'` |

- **Public state:** `value`, `isDragging`, `isDisabled`, `isReadOnly`, `hasPicker`.
- **Pointer:** a press moves the thumb there and a drag follows. Escape puts the color back.
- **The group has no name.** With one, both readers say "Color" twice (heard).
- **Two native ranges,** so a phone's screen reader can set each axis. Tab stops once.
- **From right to left** the horizontal axis swaps, as the sliders do.

## ColorSlider

Its parts are Slider's, with one thumb: `root`, `label`, `output`, `track`, `fill`, `thumb` and `input`.

| Prop        | Type                                               | Default                        | Notes                                                                  |
| ----------- | -------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------- |
| channel     | `string`                                           | `'hue'`                        | [Channels](#channels). It sets the range, the step and the value text. |
| space       | `'hsb' \| 'hsl' \| 'rgb' \| 'oklch' \| ColorSpace` | the first that has the channel | It counts for the hue too: OKLCH's is another one than HSB's.          |
| orientation | as Slider's                                        | `'horizontal'`                 |                                                                        |

- **Public state:** Slider's, with the color as `value`, and `channelValue` and `hasPicker`.
- **Its name** is the channel's ("Hue") unless you render a label.
- **`output`** shows the number alone ("264°"), or `emptyLabel`. The color's name is only in `aria-valuetext`, so ColorSlider writes its output itself.
- **`--color-stops`** on the track is a list of colors along it, for a gradient. A channel that isn't even on the screen, such as an OKLCH one, gets enough of them to look right.

## ColorField

The whole color as text. Its parts are TextField's without `clear`, whose Escape empties the field, and `hiddenInput` for one that stands alone.

- **Props:** TextField's without its value, and those of a lone piece.
- **Public state:** Field's, `value`, `text` and `hasPicker`.
- **It takes the color** on Enter and when focus leaves, not while a person types: `#7a4` on the way to `#7a4dbf` is a color too.
- **A text that nobody changed is never read.** Passing through reports nothing, even if the field's `format` holds less than the color.
- **A text that is no color** goes back to the last color. **An empty one** is `null`.
- **Enter on a text that is no color** only puts the last color back, and submits nothing. A
  person sees it before the form is sent. A submit button and a submit by code send the
  last color as usual.
- **`spellcheck="false"`** is on the input: `#7a4dbf` is no typo.
- **The input has `dir="ltr"`,** also in a right-to-left page.
- **Keys:** [Keyboard](#keyboard).

## ColorChannelField

One channel as a number. Its parts are NumberField's, and `hiddenInput` for one that stands alone.
It is built from Field and NumberInput, as NumberField is, and not from NumberField, which
binds its number to the form: the form would get 200 and not the color.

- **Props:** `channel` and `space` as ColorSlider's, and NumberField's without its value, range, step and format, which the channel sets.
- **Public state:** Field's, the color as `value`, `channelValue` and `hasPicker`.
- **Without a color** it is empty. A number typed there changes that channel of `#ff0000`.
  An arrow key or a stepper starts at the channel's lowest or highest number, as in
  NumberField.
- **Emptied,** it is no color, `null`, as a ColorField.
- **It is a component of its own,** and not a prop of ColorField: a definition composes its input once, and the two inputs don't fit on one element. Typing `#7a4dbf` into both left `74` (measured).

## ColorSwatchGroup

A field of radios, always horizontal as Rating.

| Part    | Element              | Attributes UniAria owns            | Notes                                                |
| ------- | -------------------- | ---------------------------------- | ---------------------------------------------------- |
| Field's |                      |                                    | The root is the `radiogroup`.                        |
| swatch  | any; usually `span`  | state attributes, `--swatch-color` | An item part. Its key is its color, as you write it. |
| input   | `input type="radio"` | Radio's, `aria-label`, `value`     | An item part, inside its swatch, with the same key.  |

| Prop           | Type                | Default                    | Notes                                                                                     |
| -------------- | ------------------- | -------------------------- | ----------------------------------------------------------------------------------------- |
| items          | `readonly Item[]`   | `[]`                       | An element reads its swatches from the markup while unset: `data-key`, `data-text-value`. |
| getKey         | `(item) => string`  | `item.key`                 | The color.                                                                                |
| getTextValue   | `(item) => string`  | `item.textValue`           | Its name, such as "Brand".                                                                |
| isItemDisabled | `(item) => boolean` | `item.isDisabled === true` | As Listbox's.                                                                             |
| disabledKeys   | `readonly string[]` | `[]`                       |                                                                                           |

- **Public state:** Field's, `value`, `selectedKey` and `hasPicker`.
- **A radio's name** is the item's text, else the color's name. A text of your own is better: the docs say so.
- **Colors are compared as colors:** `rgb(122 77 191)` selects the swatch `#7a4dbf`. What is reported then is written in `format`.
- **A value that matches no swatch** selects none, and stays.
- **Two swatches of the same color** are a mistake: a warning in development. Only the first one is ever selected.

## No color

`null` is no color. So are `''` and a text that is no color, the second with one warning in development.

- **The pieces stand at `#ff0000`,** with `data-empty`, and say `emptyLabel`. A ColorChannelField is empty.
- **The first press or key takes a color from there,** also when the thumb stays where it is: a press on red gives red.
- **Escape during a drag,** and a window that loses focus, give back `null`.

## The color

### Channels

| Space     | Channels, from their lowest to their highest value, and the step           |
| --------- | -------------------------------------------------------------------------- |
| `'hsb'`   | `hue` 0 to 360° by 1, `saturation` and `brightness` 0 to 100% by 1         |
| `'hsl'`   | `hue` 0 to 360° by 1, `saturation` and `lightness` 0 to 100% by 1          |
| `'rgb'`   | `red`, `green` and `blue` 0 to 255 by 1                                    |
| `'oklch'` | `lightness` 0 to 100% by 1, `chroma` from 0 by 0.001, `hue` 0 to 360° by 1 |
| any       | `alpha` 0 to 100% by 1                                                     |

- **Without `space`,** a channel takes the first of these that has it. So `lightness` is HSL's and `chroma` is OKLCH's. For HSL sliders, write `space="hsl"` on each: without it, `saturation` is HSB's.
- **A channel that isn't in its space:** a warning in development, and the piece is disabled.
- **HSB, HSL and RGB are always sRGB's.** A wider color is [mapped](#wide-gamut) first and then read, so the numbers stay in their range.
- **Chroma ends** where colors stop fitting, or at the chroma that was set when that is more and still fits, since there is a gap near blue. Here a color fits when red, green and blue are outside by at most half a step of 255. Without that, pure blue read from its own text would end at 0.265 instead of 0.313 (measured). The end is at least one step above 0.

### Formats

| `format`       | Written as                                 | Holds more than sRGB |
| -------------- | ------------------------------------------ | -------------------- |
| `'hex'`        | `#7a4dbf`, `#7a4dbf80` with alpha          | no                   |
| `'rgb'`        | `rgb(122 77 191)`, `rgb(122 77 191 / 0.5)` | no                   |
| `'hsl'`        | `hsl(263.7 47.1% 52.5%)`                   | no                   |
| `'oklch'`      | `oklch(52.76% 0.17204 298.52)`             | yes                  |
| `'display-p3'` | `color(display-p3 0.4532 0.3098 0.7241)`   | yes                  |

- **The digits bring every hex color back:** 1 decimal for HSL; 2, 5 and 2 for OKLCH; 4 for Display P3. All 16.7 million were tried (measured), and a test does it again. Whole numbers don't: `hsl(264 47% 53%)` is `#7c4fbf`, and 89% of all colors change so.
- **A gray has the hue 0,** 360 is written as 0, and there is no `-0`. Alpha has up to 3 decimals and is left out at 1.
- **A value of yours stays as you wrote it** until a person changes the color. Nothing is reported on mount, so a form isn't dirty. Changing `format` reports nothing either. From the first change on, the value is written in `format`.
- **Set `format` to what you store.** If the owner rounds an `'oklch'` value to hex, a small step gives back the old value, and the thumb never moves.
- **`oklch()` and `color()`** are Baseline widely available since November 2025.

### Reading

Every place that takes a color reads the same, whatever `format` is:

- **Read:** hex with 3, 4, 6 or 8 digits, with or without `#`; `rgb()`, `rgba()`, `hsl()` and `hsla()` with spaces or commas; `oklch()`; `color(srgb …)` and `color(display-p3 …)`. Also percentages, `none` and angle units.
- **Not read:** names (`red`), `var()`, `calc()`, `color-mix()`, relative colors, `hwb()`, `lab()` and `lch()`.
- **A text of [your own space](#a-color-space-of-your-own)** too, when it is the `format`.

### The same color

Two colors are the same when red, green, blue and alpha each differ by less than 0.75 of a step of 255. Red, green and blue are sRGB's and not cut off, so wider colors differ too. `isSameColor()` and the swatches use this rule, and the picker to match a value that arrives and to find the channels a color doesn't have. Without `hasAlpha`, alpha doesn't count.

### What a string can't hold

Gray has no hue, and black has no saturation either. Dark colors have few steps: at brightness 5%, 79 of 100 saturation steps give the same hex (measured). If the picker kept only the string, thumbs would jump or look dead.

**The picker keeps the channels as they were set,** for each space in use. A piece alone does
the same with the same code, which therefore imports no component. All that follows holds
for it too.

**Steps:**

- **A step that gives the text the value has in `format`** moves the thumb and reports
  nothing. So `#0D0C0D` and `rgb(13 12 13)` count as `#0d0c0d`.
- **It is reported all the same,** by Escape too, when the last color asked for is another
  one and has no answer yet. Else that color would win. TextInput does it with `hasPending`.
- **Going back to the value that is there,** while an owner still owes another one, is reported
  as `valueChange`, and commits nothing: that value is saved already.
- **A step counts from the last color asked for,** so with a late owner a saturation set
  right after a hue keeps the hue. Once focus leaves, it counts from the value again. Then a
  color that was refused isn't asked for a second time. A press or a drag sets the channel
  it is about, and takes the others from the same place.
- **Moving a channel never changes another one of the same space.** HSB and HSL share one
  hue. The channels of other spaces follow the color as it is before it's rounded to a text.
- **Chroma's thumb does move** when its end moves: its number is kept, and comes back when
  there is room again.

**Drags:**

- **Escape during a drag,** or a window that loses focus, gives back the value as it was:
  text, channels, and `null` too.
- **With a change still unanswered,** Escape goes back to the color asked for last, not to the one
  that shows: the person took back the drag, and not the step before it (decided by the
  coordinating session, delegated by @tenphi on 2026-12-24).
- **A drag let go on the text it began with** (in `format`) gives back that text as it was
  written. The thumb stays where it was let go, so on a gray a person can choose the hue
  first.
- **Only a thumb that never leaves its step gives back the exact value.** A hue of 263.7 comes
  back from a drag as 264, since a slider rests on its steps once a person moved it.
- `valueCommit` fires for neither.

**An owner that holds the value answers later,** or refuses. So the colors asked for wait in
order, as in DateInput and TextInput:

- **A value that arrives** takes the channels of the oldest one with the same text, else of
  the oldest one with the same color. That one and those before it are dropped.
- **Else, a value that has the same text in `format` as the one before it** is only written
  in another way, and changes no channel.
- **Any other value** empties the list.
- **The same text twice in a row** is one entry, with the newer channels.
- **The list holds 100 at most.** The oldest goes first.

**Digits typed into a ColorChannelField** stay as the answer to an earlier color comes, whichever
piece asked for it (#712). They go when the owner sets another color, and when the field gets
another channel or space. A form's reset is
asked for like any other color, so what is typed right after it stays too (#716).

**Any other color starts anew, except for the channels it doesn't have:** a gray keeps the
hue that was there, black the hue and the saturation. The picker finds out by itself: a
channel that can move by half its range (where there is room), 180° for a hue, without
changing the color isn't there. So a color space needs no way to say so.

Without this, a refused change on a gray moves the hue to 0, and with a late owner a drag
through gray turns purple into red for good (measured).

### Alpha

- **Without `hasAlpha`,** colors are opaque. The alpha of a pasted text is dropped, as UI Kit does. A value with alpha is shown opaque, and stays as written until a person changes it.
- **With it,** `format` writes the alpha when it is less than 1.
- **`channel="alpha"` without `hasAlpha`:** a warning in development, and the piece is
  disabled, as for a channel that isn't in its space.

### Wide gamut

A color outside sRGB needs a `format` that can hold one. So the gamut follows `format`: Display P3 for `'oklch'` and `'display-p3'`, sRGB for the others.

- **A color that doesn't fit is mapped as CSS Color 4 does it:** it loses chroma until cutting off the rest can't be seen (0.02 in OKLab), and is then cut off.
- **Not chroma alone:** `oklch(45.2% 0.313 264.05)` is pure blue but for its last digits, and would become `#0031e5` (measured). With the rule above it is `#0000ff`.
- **Not cutting off alone,** which shifts the hue.

### A color space of your own

A design system may think in other axes than ours: UI Kit has OKHSL and OKHST. So `space` and `format` take an object as well as a name, from step 1 on:

```ts
/** What `space` takes: axes to move along. */
interface ColorSpace {
  readonly name: string;
  readonly channels: readonly ColorChannel[];
  /** To red, green and blue, 0 to 1 in sRGB. Outside of it for a wider gamut. */
  toRgb(channels: readonly number[]): readonly [number, number, number];
  fromRgb(rgb: readonly [number, number, number]): readonly number[];
}

/** What `format` takes: one that has a text too. */
interface ColorTextSpace extends ColorSpace {
  /** The colors its text can hold; `'srgb'` by default. */
  readonly gamut?: ColorGamut;
  /** Reads its own text, or returns `null`. */
  parse(
    text: string,
  ): { readonly channels: readonly number[]; readonly alpha: number } | null;
  format(channels: readonly number[], alpha: number): string;
}

type ColorGamut = 'srgb' | 'display-p3';

interface ColorChannel {
  /** What `channel` names: `'tone'`. */
  readonly key: string;
  /** What a screen reader says: "Tone". `channelLabels` replaces it. */
  readonly label: string;
  readonly min: number;
  /** A number, or one that depends on the others, as chroma's does. */
  readonly max:
    number | ((channels: readonly number[], gamut: ColorGamut) => number);
  readonly step: number;
  readonly formatOptions?: Intl.NumberFormatOptions;
}
```

UI Kit's tone, with Glaze's functions:

```tsx
const okhst: ColorTextSpace = {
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

- **Red, green and blue** are what every space meets in. A design system's math has that already, as Glaze's does.
- **Make the object once,** outside the component, as with `createBaseStyle()`.
- **In a custom element** an object goes in as a property. A name works as an attribute too: `format="oklch"`.
- **Our own `oklch`** is written against the type in a test before the type is published.

### The module for colors

`@uniaria/core/colors`, written here, since no dependency is approved for it. It has no DOM, as `@uniaria/core/dates`. The module is 3.0 kB, and 3.5 kB with the [kept channels](#what-a-string-cant-hold) (measured).

```ts
interface Color {
  /** 0 to 1 in sRGB, and outside of it for a wider gamut. */
  readonly rgb: readonly [number, number, number];
  readonly alpha: number;
}

type ColorFormat =
  'hex' | 'rgb' | 'hsl' | 'oklch' | 'display-p3' | ColorTextSpace;

parseColor(text: string, format?: ColorFormat): Color | null;
formatColor(color: Color | string, format: ColorFormat): string;
isSameColor(one: Color | string, other: Color | string): boolean;
colorName(color: Color | string): string; // "dark vibrant purple"
contrastRatio(one: Color | string, other: Color | string): number; // WCAG 2
```

## The eye dropper

`EyeDropper` exists only in Chromium on a computer, and isn't Baseline. So:

- **The button is hidden** where there is none, and in the server's HTML. `hasEyeDropper` tells the app.
- **The color it returns is opaque sRGB.** It replaces the whole color, alpha too.
- **The page hears nothing meanwhile,** neither the press that picks nor Escape. So the picker does
  nothing to stay open. Tried on a plain popover in Chromium with a window, with input from the
  operating system (2026-12-26). The picker's own tests use a stand-in.
- **Escape while picking** changes nothing. The popover stays open, for Escape and for the press on the page.
- **Focus** goes back to the button.
- **Disabling the picker,** or making it read-only, ends a pick that is open, and nothing changes.

## Names of colors

A person who can't see the color hears its name with its numbers, as in React Aria: "264°, purple". The name comes from OKLCH: a hue out of about ten, with "light", "dark", "pale" or "vibrant".

- **The default is English.** `getColorName(color, details)` replaces it. `details` has `hue`, `lightness` and `chroma` in OKLCH, `alpha`, `locale` and `isHueOnly`.
- **`isHueOnly`** is for the hue slider, which says only "purple", also while the color is gray.
- **It is on** the trigger, the area, the sliders except alpha, and swatches without a text of yours.
- **At alpha 0** `colorName()` is "transparent", and so are the trigger and a swatch. The
  area and the sliders name the color without its alpha, or a person who chooses a hue there
  would hear "transparent" at each step: `details.alpha` is 1 for them.
- **It costs about 0.5 kB** (a prototype), most of it the way to OKLCH.

## Events

`valueChange` comes with each step. Save on `valueCommit`: it comes once, when a change is done, and only if the value has another text in `format` than at the start. The rule for [the same color](#the-same-color) isn't used here, since one OKLCH step can be less.

It compares with **the last value that was committed,** or the one the app held as nothing waited
for its answer. So Save gets each color that shows in the end, and none twice in a row.

**An app that answers late** (#671; decided by the coordinating session, delegated by @tenphi on
2026-12-24). The rule is Slider's, and so is the code (`dom/asked.ts`):

1. **At its end** a gesture commits the value it has reached, if that isn't the one committed last.
2. **Once the app sets the last value asked for,** that one is committed, unless it was already.
3. **Nothing more** when the app sets another value first, or never answers.
4. **After a form's reset** the next change is committed, also one back to the color committed last,
   since the app may have stored the reset's color (#716).

A late app can get two commits, and the last is the right one. Three examples:

- **An app that stays at a color halfway:** a drag goes to C, and the app follows only to B. B is
  committed.
- **B asked for, then A again before the answer:** neither is committed. The app never heard to
  save B.
- **B asked for and given back, then A:** both are committed, in that order.

| What a person does                                                                | `valueCommit`                                                      | Reason                                                           |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Drags on an area, or a slider's thumb                                             | on release                                                         | `drag`                                                           |
| Presses an area or a track                                                        | on release                                                         | `press`, on a track also for the drag that follows, as in Slider |
| Holds a key on an area, a slider or a channel field, or a channel field's stepper | once, when it is let go                                            | `step`                                                           |
| Turns the wheel on a channel field                                                | with each step                                                     | `step`                                                           |
| Drags a channel field's scrub area                                                | on release                                                         | `scrub`                                                          |
| Swipes with a phone's screen reader                                               | with the change                                                    | `input`                                                          |
| Types a color or a number                                                         | on Enter, or when focus leaves                                     | `commit`                                                         |
| Presses a swatch; moves to one with the arrows                                    | with the change                                                    | `press`; `navigation`                                            |
| Uses the eye dropper                                                              | with the change                                                    | `option`                                                         |
| Clears, also an agent                                                             | with the change                                                    | `clear`                                                          |
| An action, also `clear()`, or an agent that sets a color                          | with the change                                                    | `action`                                                         |
| Escape during a drag                                                              | never, but for a color that was still on its way as the drag began |                                                                  |
| A reset, or a value from outside                                                  | never                                                              |                                                                  |

`change-details.md` gets a row for each component.

## Keyboard

| Key                              | Where                             | Behavior                                                                                                               |
| -------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Enter, Space                     | trigger                           | Opens the popover.                                                                                                     |
| Escape                           | popover                           | Closes it and keeps the color. During a drag it puts the color back first.                                             |
| Arrow Left, Arrow Right          | area                              | Saturation by 1%. With Shift by 10%.                                                                                   |
| Arrow Up, Arrow Down             | area                              | Brightness, the same.                                                                                                  |
| Page Up, Page Down               | area                              | Brightness by 10%.                                                                                                     |
| Home, End                        | area                              | Saturation to its ends.                                                                                                |
| Arrow keys, Page keys, Home, End | a slider                          | Slider's.                                                                                                              |
| Arrow keys                       | swatches                          | The next swatch, and selects it, as in RadioGroup.                                                                     |
| Space, Enter                     | a swatch                          | Selects it, and closes with `shouldCloseOnSelect`.                                                                     |
| Enter                            | a ColorField, a ColorChannelField | Takes the color. Outside the picker's popover it then submits the form: the picker's, or its own when it stands alone. |
| Escape                           | a text that was changed           | Puts the color's text back, and is used up. The next one closes.                                                       |

- **In a picker, the picker submits,** since `form=""` keeps the browser from it. It clicks the submit button of its form. Without one it submits only a form that has no other text field, as DateField.
- **Enter submits nothing** inside the popover, and on any slider, area or swatch. Chromium submits a form from a native range and from a radio.
- **Escape in a ColorChannelField** does the same as in a ColorField, unlike NumberField's.
- **Every other way to close** takes the text that was typed.

## Focus

- **Opening** moves focus to the popover itself, as Popover does. `data-autofocus` moves it elsewhere. A ColorSwatchGroup that has it puts it on its chosen radio, else on the first one, since Popover skips an element that takes no focus.
- **Closing** gives it back to the trigger.

## Forms

- **The hidden input submits** the string, and an empty text for `null`, as DateField's.
- **In a picker, every native input of a piece has `form=""` and `autocomplete="off"`.** So no form submits, resets or restores it. **The ranges of an area and a slider have both alone too:** without `form=""`, Enter on one submits the form in Chromium. The radios of a swatch group keep a generated `name`, which makes them one group.
- **After Back** the picker has its default.
- **A submit by code** takes what is typed: through a UniAria Form's `settle`, and on a plain form's `submit`, as DateField (#631).
- **A piece alone:** ColorField and ColorChannelField submit their `value` through a hidden input: the color, not the channel's number. A swatch's radio has the color in `format` as its `value`.
- **A UniAria Form checks** a picker, a ColorField and a ColorChannelField when focus leaves them (`blur`), as DatePicker. The picker's root and popover count as one. It checks a ColorSwatchGroup that stands alone on `change`, as RadioGroup.
- **A reset and a disabled fieldset** work as in DateField.

## Styling tokens

| Token                                            | On                               | Meaning                                             |
| ------------------------------------------------ | -------------------------------- | --------------------------------------------------- |
| `--color-value`                                  | a picker's root and popover      | The color, with alpha. Not written without a color. |
| `--color-opaque`                                 | a picker's root and popover      | The same without alpha, for the alpha track.        |
| `--color-hue`                                    | a ColorArea                      | The full color of the hue, for its gradient.        |
| `--color-stops`                                  | a ColorSlider's track            | Colors along the track.                             |
| `--thumb-color`                                  | the thumb of an area or a slider | Its own color.                                      |
| `--swatch-color`                                 | a swatch                         | Its own color.                                      |
| `--area-x`, `--area-y`                           | a ColorArea and its thumb        | `createArea`'s.                                     |
| `--slider-position`                              | a ColorSlider's thumb            | Slider's.                                           |
| `data-empty`                                     | every part                       | No color.                                           |
| `data-open`, `data-dragging`, `data-selected`, … |                                  | Popover's, Slider's, Radio's and Field's.           |

- **They are always CSS colors:** `rgb()`, or `color(display-p3 …)` where the format holds more. The gradients of HSB, HSL and RGB are always `rgb()`: a browser blends other notations differently, and the area would show colors it doesn't pick.
- **A drag renders nothing:** the variables are written to the elements.
- **From right to left** your gradient runs `to left`.
- **Forced colors** drop gradients and backgrounds. What shows a color needs `forced-color-adjust: none`, and inside it system colors have to be written out, such as the thumb's ring. The default styles do it, and the docs say it.
- **A swatch and a thumb** need 24 pixels.

## What a screen reader should say

From React Aria's texts. VoiceOver and NVDA say all of them, in an order of their own (heard):

| Step              | Text                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| The trigger       | "Choose color, dark vibrant purple", button, collapsed, opens dialog, "Accent color", group, and then its description |
| Tab to the area   | "Color", 2D slider, "Saturation 60%, Brightness 75%, dark vibrant purple"                                             |
| Arrow Right on it | "Saturation 61%, dark vibrant purple"                                                                                 |
| Arrow Up then     | "Brightness 76%, dark vibrant purple", with "Color", 2D slider again, since focus goes to the other range             |
| The hue slider    | "Hue", slider, "264°, purple"                                                                                         |
| A swatch          | "Brand", radio button, not checked, 1 of 6                                                                            |
| `clear`           | "No color"                                                                                                            |

### What was heard

In the [probe](https://github.com/tenphi/uniaria/actions/runs/51975971727) of plain HTML, on 2026-12-26. Hear a text again before you change it.

| Step                                      | VoiceOver                                                                                                   | NVDA                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Tab to the area, its group without a name | "Saturation 60%, Brightness 75%, dark vibrant purple Color 2d slider"                                       | "Color, 2D slider, Saturation 60 percent, Brightness 75 percent, dark vibrant purple"                               |
| The same, the group named "Color"         | … "Color 2d slider Color group"                                                                             | "Color, grouping. Color, 2D slider, …"                                                                              |
| Arrow Right                               | "Saturation 61%, dark vibrant purple"                                                                       | "Saturation 61 percent, dark vibrant purple"                                                                        |
| Arrow Up then                             | "Brightness 76%, dark vibrant purple Color 2d slider"                                                       | "Color, 2D slider, Brightness 76 percent, dark vibrant purple"                                                      |
| Tab to the hue slider                     | "264°, blue purple Hue slider"                                                                              | "Hue, slider, 264 degrees, blue purple"                                                                             |
| Tab to a swatch                           | "Brand selected radio button, 1 of 3 Brand colors radio group"                                              | "Brand colors, grouping. Brand, radio button, checked, 1 of 3"                                                      |
| Tab to the trigger                        | "Choose color, dark vibrant purple For buttons and links dialog pop up collapsed button Accent color group" | "Accent color, grouping, Choose color, dark vibrant purple, button, collapsed, opens dialog, For buttons and links" |
| The same, the group described too         | … "Accent color For buttons and links group"                                                                | The same as without                                                                                                 |
| Enter                                     | "Accent color dialog Color group"                                                                           | "Accent color, dialog. Color, grouping, Color, 2D slider, …"                                                        |

## The rest

- **Read-only:** the popover opens, as DatePicker's, and shows the color. Nothing changes it. The ranges have `aria-readonly`.
- **Server HTML:** the variables, the names and the thumbs' places are in the part props.
- **Idle cost:** none.
- **Agent bridge:** kind `color-picker`. State: `value`, `open`. Actions: `setValue`, `clear`, `setOpen`. `setValue` takes what [Reading](#reading) takes, and fails for a text that is no color. A lone piece has a kind of its own, with `value` and `setValue`.

## Build steps

Each step is a pull request with the scenarios, and one with the components.

0. **What the pieces need,** a pull request of its own:
   - **Slider:** `getValueText`, as Rating and Progress have, for `aria-valuetext` and the output. Escape puts back the exact value (#640).
   - **Slider and `createArea`:** a change back to the value they hold, by Escape too, is reported while an earlier one waits for its answer (#646).
   - **`createArea`:** `isReadOnly` with `aria-readonly`. Its inputs follow a reset and Back, and a key changes only its own axis (#641). A swipe counts as a key for the text.
1. **The color itself.**
   - **First a probe with VoiceOver and NVDA** on plain HTML, done on 2026-12-26. [What a screen reader should say](#what-a-screen-reader-should-say) has its results.
   - `@uniaria/core/colors`: writing hex, RGB and HSL, [reading](#reading) everything, the mapping, and `ColorSpace`.
   - ColorSlider, ColorArea, and ColorPicker with its popover, inline, alpha and in a form. A size limit for each.
   - UI Kit's sliders in its own spaces are possible then.
2. **Text and choices.**
   - First a probe of the eye dropper in Chromium with a popover open: what closes it, and where focus is after Escape. A headless browser may have none, so a test stands in.
   - ColorField, ColorSwatchGroup, `clear` and the eye dropper, and ColorChannelField last. UI Kit's ColorInput and ColorSwatchGroup are possible then.
3. **More than sRGB:** the formats `'oklch'` and `'display-p3'`, and OKLCH's channels.

## Deviations from the WAI-ARIA pattern

- **The area** has no pattern. It has two native ranges and the role description "2D slider", as React Aria.
- **Enter selects a swatch.** The radio pattern has only Space.

## Compared

| Topic               | UniAria                           | React Aria                 | Zag                   | Cube UI Kit                                          | UI SDK                                                    |
| ------------------- | --------------------------------- | -------------------------- | --------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| Pieces              | six components that share a color | seven, that share a picker | one, with all parts   | ColorInput, ColorPicker, ColorSwatchGroup, HueSlider | one, with all parts                                       |
| Value               | a string                          | a `Color` object           | a `Color` object      | a string                                             | a string                                                  |
| No color            | `null`                            | `null` in ColorField only  | no                    | `null`                                               | no, black at first                                        |
| Area                | yes                               | yes                        | yes                   | no: three sliders                                    | yes, any two channels, also OKLCH's (painted on a canvas) |
| Alpha               | a choice                          | in its `Color` object      | in its `Color` object | dropped                                              | a channel you may render                                  |
| Spaces              | HSB, HSL, RGB, OKLCH, your own    | HSB, HSL, RGB              | HSB, HSL, RGB         | OKHST, OKLCH, RGB                                    | HSB, HSL, RGB, OKLCH                                      |
| Wide gamut          | step 3                            | no                         | no                    | no                                                   | yes: sRGB, Display P3 or no limit                         |
| Names of colors     | yes                               | yes, translated            | no                    | the color as text                                    | swatches only, English                                    |
| Eye dropper         | yes                               | the app's                  | yes                   | no                                                   | yes, disabled where the browser has none                  |
| Typing takes effect | on Enter and blur                 | on Enter and blur          | not checked           | with each valid text                                 | on Enter and blur                                         |

`createArea` was adapted from UI SDK's area. The mapping is written from the text of CSS Color 4.

**What UI Kit still needs:** its OKHSL and OKHST, which it adds as [a space of its own](#a-color-space-of-your-own), and `formatMode`, which is for [later](#later).

## Resolved questions

Decided by the coordinating session, delegated by @tenphi on 2026-12-24, all as recommended (✅):

1. **One component or several?**
   - ✅ (a) Several that share a color, as React Aria.
   - (b) One ColorPicker with all the parts, as Zag.
   - Why (a): UI Kit has three sliders and no area, and a toolbar has only swatches. With (b) each of them bundles everything.
2. **What is the value?**
   - ✅ (a) A string, written in `format`, or `null`.
   - (b) A `Color` object.
   - Why (a): it goes into CSS, a form and JSON as it is, and UI Kit has it. The price is [what a string can't hold](#what-a-string-cant-hold), which the picker keeps.
3. **When does typing change the color?**
   - ✅ (a) On Enter and when focus leaves.
   - (b) With each key that makes a valid color.
   - Why (a): with (b), `#7a4` on the way to `#7a4dbf` flashes green.
4. **Is an inline picker a component of its own,** as Calendar is to DatePicker?
   - ✅ (a) No: ColorPicker without `trigger` and `popover`.
   - (b) ColorPanel.
   - Why (a): Calendar is a control with its own keys. An inline picker is only the color its pieces share.
5. **OKHSL and OKHST for UI Kit?**
   - ✅ (a) Not here. UI Kit brings Glaze's math as [a space of its own](#a-color-space-of-your-own), from step 1.
   - (b) Build them in.
   - (c) Approve Glaze as a dependency of `@uniaria/core`.
   - Why (a): only UI Kit asks for them, and everybody would bundle (b) or (c).
6. **Names of colors in English only?**
   - ✅ (a) Yes, with `getColorName` for another language.
   - (b) React Aria's translations into about 30 languages.
   - Why (a): it is what Rating does, and (b) is a large table.
7. **`hasAlpha` off by default?**
   - ✅ (a) Yes.
   - (b) On.
   - Why (a): most apps store six digits. An alpha that nobody expects breaks them, and a missing one is seen at once.
8. **In which order?**
   - ✅ (a) As in [Build steps](#build-steps).
   - (b) Text and swatches first, since UI Kit's users type and paste colors.
   - Why (a): ColorField alone is a TextField with a check. The area and the sliders prove the shared color, which is the hard part.

After the probe, by the session that builds it, on 2026-12-26:

9. **What do the readers change?**
   - The area's group loses its name, and with a trigger only the trigger is described.
   - **A swatch stays a "radio button".** Both readers also say "color swatch" if told to, but not "radio button" then, the word that tells how to use it.
   - **"2D slider" stays.** Both say it.
