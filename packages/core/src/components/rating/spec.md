# Rating spec

Status: approved by @tenphi on 2026-12-24

## Summary

A person gives one to five stars, or halves. The same component shows an average,
such as 4.2.

- **WAI-ARIA pattern:** [radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/),
  as in the APG's
  [rating example](https://www.w3.org/WAI/ARIA/apg/patterns/radio/examples/radio-rating/).
- **Builds on:** Field, and RadioGroup's selection and keys.
- **Owner:** none.
- **Custom element:** yes, `<uni-rating>`, hosting consumer markup.
- **Level:** a field, with a form value.
- **The name** has no "Field", as RadioGroup, Slider and Select have none: it is
  named after its widget.

### What RadioGroup doesn't do

RadioGroup and CSS alone already light whole stars and their preview under the mouse
(probed in Chromium). These are missing:

| Missing                              | Here                              |
| ------------------------------------ | --------------------------------- |
| Taking the rating back: radios can't | [Taking it back](#taking-it-back) |
| Half stars                           | `step: 0.5`                       |
| An average between two stars         | [Read-only](#read-only)           |
| Names: "3 stars", in any language    | `getValueText`                    |
| A number as the value                | `value: 3.5`                      |

### Radios, not a slider

The APG has an example of each. Both readers read half steps well in both
([run 1](https://github.com/tenphi/uniaria/actions/runs/51630235096)):

| Arrow Right from 3 | VoiceOver                                | NVDA                                      |
| ------------------ | ---------------------------------------- | ----------------------------------------- |
| **Radios**         | 3.5 stars selected radio button, 7 of 10 | 3.5 stars, radio button, checked, 7 of 10 |
| A slider           | 3.5 stars                                | 3.5 stars                                 |

Radios win because "not rated" is a real state of theirs. A slider always has a
value and would submit 0. Whole and half stars then work the same way.

### Not part of it

- **Dragging a finger over the stars.** A tap picks one.
- **Steps other than 1 and 0.5.**
- **A label for each rating** ("Good") beside the stars. The app shows it from the
  public state.

## Anatomy

| Part                          | Element              | Attributes UniAria owns                                                                         | Notes                                                                                                                                                                                            |
| ----------------------------- | -------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| root                          | any; usually `div`   | RadioGroup's; `role="img"` and its name when [read-only](#read-only)                            | Around the others.                                                                                                                                                                               |
| label                         | `span` by default    | Field's                                                                                         |                                                                                                                                                                                                  |
| star                          | any; usually `span`  | `--rating-fill`, state attributes                                                               | An item part. Its key is its number, from `"1"`. UniAria writes `position: relative` and `isolation: isolate` inline, which yield to yours. One above `maxValue` is hidden, and so is its radio. |
| input                         | `input type="radio"` | Radio's, `aria-label`; the inline styles that lay it invisibly over its star or its half        | An item part inside its star. Its key is its value: `"3"`, or `"2.5"` and `"3"`.                                                                                                                 |
| clear                         | `button`             | Button's; `aria-label` (`clearLabel`), `tabindex="-1"`, `hidden` when there is nothing to clear | Optional, as DatePicker's.                                                                                                                                                                       |
| description, error, errorText | any                  | Field's                                                                                         | Optional.                                                                                                                                                                                        |

`ratingValues(star, step)` gives the keys of a star's inputs: `ratingValues(3, 0.5)`
is `[2.5, 3]`.

## Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`, and:

| Prop         | Type                         | Default    | Bindable | Change event  | Notes                                          |
| ------------ | ---------------------------- | ---------- | -------- | ------------- | ---------------------------------------------- |
| value        | `number \| null`             | `null`     | yes      | `valueChange` | `null` is not rated.                           |
| maxValue     | `number`                     | `5`        | no       | —             | How many stars.                                |
| step         | `1 \| 0.5`                   | `1`        | no       | —             |                                                |
| isReadOnly   | `boolean`                    | `false`    | no       | —             | [Read-only](#read-only). Attribute `readonly`. |
| getValueText | `(value, details) => string` | English    | no       | —             | [The texts](#the-texts). Property only.        |
| locale       | `string`                     | the page's | no       | —             | As Slider's.                                   |
| clearLabel   | `string`                     | `'Clear'`  | no       | —             | As DatePicker's.                               |

## The texts

One function names a star, the average and "not rated":

```ts
getValueText(value: number | null, details: {
  formatted: string; // "4.2", or "4,2" in German
  maxValue: number;
  isReadOnly: boolean;
}): string
```

By default "1 star", "3.5 stars", "4.2 out of 5 stars" when read-only, and "No
rating" for `null`. For another language, pick the plural with `Intl.PluralRules`:
the docs show it.

## Selection

- **A press on a star or its half,** Space and the arrow keys select, as in
  RadioGroup.
- **The form gets** `3.5`, and nothing when not rated.
- **A value between two radios,** such as 4.2, counts as the nearest one, 4, as
  Slider's value does between two steps. So one star is always selected when there is a
  value: the stars show 4, Tab goes to the fourth, Arrow Right to the fifth, the browser
  submits `4`, and a required rating is filled. It isn't reported as a change. Only a
  [read-only](#read-only) rating shows 4.2.
- **A Form keeps the value it was given:** its `values` say 4.2 until the person picks a
  star, as with Slider. Round it before you pass it if your submit handler minds.
- **A star `checked` in the markup** of `<uni-rating>` is the default, as in RadioGroup: for
  a reset and for a Form too, without a change. `default-value` wins. A star that somebody
  picked before the page's scripts ran is a change.
- **Halfway** goes up: 3.5 with whole stars is 4. A value above `maxValue` is
  `maxValue`. A positive one below the first radio is the first, and 0 or less is not
  rated.

### Taking it back

- **The `clear` button** empties the rating. Focus goes to the stars.
- **Backspace and Delete** on a star do the same, when the `clear` part is there.
- **Pressing the chosen star again** changes nothing.
- **A screen reader hears "No rating",** announced by the component. By itself NVDA
  says only "not checked", and VoiceOver repeats the star's name (run 1). Also when the
  owner takes the change later: the request lasts until the value next changes.
- **Tab then leaves** from the star in focus: while nothing is rated, only that star has
  the tab stop.
- A cleared required rating is invalid, as an empty RadioGroup.

### Read-only

A rating that only shows a value is **one image** with a name: "Average 4.2 out of 5
stars".

- It takes no focus and has no keys. It submits nothing.
- The name is the label and the text. The inputs are hidden and disabled if you
  render them. You can leave them out.
- An `aria-label` of the page on the root is replaced, and comes back when the rating can
  be changed again. One that the page changes or
  removes once the rating has been read-only may go unnoticed: the docs name a rating with
  its label.
- With radios, VoiceOver stops seven times on the way through it. With an image, once
  (run 1).
- **A disabled rating** is different: it keeps its radios, disabled, as RadioGroup.

## The preview

The stars fill up to the one under the mouse.

- **`previewValue`** is public state: a number, or `null`. Reading it renders the
  component as the mouse moves. Reading nothing renders nothing.
- **`--rating-fill`** and the state attributes follow the preview, so CSS needs no
  state.
- **From one star to the next** it changes once, with no end in between. A tap elsewhere
  ends it.
- **No preview** for a touch, for the keyboard, or while disabled or read-only.

## Public state

RadioGroup's with `value` as a number, `previewValue` and `valueText`.

## Styling tokens

RadioGroup's on every part, and:

| Token                                | On         | Meaning                                                                   |
| ------------------------------------ | ---------- | ------------------------------------------------------------------------- |
| `--rating-fill`                      | a star     | How much of it is lit, 0 to 1: `0.5`, or `0.2` for the fifth star of 4.2. |
| `data-filled`                        | a star     | It is lit in full.                                                        |
| `data-previewing`                    | every part | The stars show the preview, not the value.                                |
| `data-empty`                         | every part | Not rated.                                                                |
| `data-focused`, `data-focus-visible` | a star     | The focus is on one of its inputs.                                        |

## Keyboard

RadioGroup's:

| Key                     | Behavior                                                           |
| ----------------------- | ------------------------------------------------------------------ |
| Tab                     | Goes to the chosen star, or to the first one. Then leaves.         |
| Arrow Right, Arrow Down | The next star or half, and selects it. From the last to the first. |
| Arrow Left, Arrow Up    | The previous one.                                                  |
| Right to left           | Arrow Left and Arrow Right swap, as in a horizontal RadioGroup.    |
| Space                   | Selects the star in focus.                                         |
| Backspace, Delete       | [Take the rating back](#taking-it-back).                           |

## Pointer and touch

A half star is half as wide a target. For a target of 24 pixels, a star with halves
needs 48. The docs say so.

## Expected spoken output

Heard on the component, in React and as a custom element, with the description "How was
it?" ([run](https://github.com/tenphi/uniaria/actions/runs/51814189720)):

| Step                 | VoiceOver                                                   | NVDA                                                                     |
| -------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| Tab, not rated       | 1 star radio button, 1 of 5 Quality How was it? radio group | Quality, grouping, How was it? 1 star, radio button, not checked, 1 of 5 |
| Arrow Right          | 2 stars selected radio button, 2 of 5                       | 2 stars, radio button, checked, 2 of 5                                   |
| Backspace on 2 stars | 2 stars radio button, 2 of 5. No rating                     | No rating. not checked                                                   |
| An average           | Quality 4.2 out of 5 stars How was it? image                | graphic, Quality 4.2 out of 5 stars                                      |

Half stars were heard on plain HTML only (run 1), in the table at the top. The average is
named with `aria-label` and the label's id.

## The rest

- **Server HTML:** the fill of each star, the layout of the radios over their stars, and
  the text of a read-only rating as its `aria-label`. The layout is in the part props,
  under your own inline styles (decided by the coordinating session, delegated by
  @tenphi on 2026-12-24). It is constant, and the step comes in through two variables on
  the radio, `--rating-input-width` and `--rating-input-start`. The second half of a star
  has its place from `margin-inline-start`, so a `left` or an `inset` of yours moves both
  halves and never lays one over the other (decided by the coordinating session,
  delegated by @tenphi on 2026-12-25). Custom elements have only the page's markup until they are
  defined: the default styles lay the radios there, and the docs give a snippet. The reference to the label (`aria-labelledby`) comes once the page is
  interactive, as Field's. On a page without JavaScript, write the whole name yourself:
  `aria-label="Average 4.2 out of 5 stars"` on the root.
- **A star picked before the scripts run,** or put back by the browser after Back, counts
  as picked: it is asked for once, in its turn among the page's fields (#595).
- **Idle cost:** none.
- **Agent bridge:** kind `rating`. State: `value`, `max`. Actions: `setValue`, and
  `clear` with the `clear` part. None when read-only. `setValue` takes a number, also as
  text, or `null`. For a value that no star has it fails, and says which ones there are.
- **Default styles:** stars drawn in CSS and cut at `--rating-fill`. In forced colors
  a lit star and an empty one differ by their fill and their border.

## Deviations from the WAI-ARIA pattern

- **Backspace and Delete** empty the group. The pattern has no key for that. The clear
  button stands among the radios, and Tab skips it.
- **A read-only rating is an image,** not a radio group.

## Changes outside this spec

- **RadioGroup, internal only:** the code that Rating shares moves into a file of its
  own if composing RadioGroup isn't enough. Nothing it does changes. The size check
  shows what it costs those who use only RadioGroup.

## Build steps

One step, in two pull requests: the scenarios, then the component with its docs and
styles. It depends on none of the other small components, and comes last.

## Compared

| Topic              | UniAria                     | UI SDK                    | Zag                             |
| ------------------ | --------------------------- | ------------------------- | ------------------------------- |
| Half stars         | two radios per star         | two radios per star       | one radio per star, by position |
| Taking it back     | a button, Backspace, Delete | an option: press it again | by script                       |
| Read-only          | an image                    | an image                  | radios                          |
| From last to first | yes, as the APG             | an option                 | no                              |
| Preview            | no render                   | public state              | public state                    |

React Aria and Cube UI Kit have none.

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **Is Rating a component?**
   - ✅ (a) A small component.
   - (b) A docs page: RadioGroup with CSS.
   - Why (a): (b) covers whole stars and the preview, but not half stars, taking the
     rating back, or an average.
2. **How does a person take a rating back?**
   - ✅ (a) An optional `clear` button, and Backspace or Delete.
   - (b) Pressing the chosen star again, as UI SDK's option.
   - Why (a): the button can be seen, and TextField and DatePicker have the same.
     Nobody is told that (b) works, and a double click clears the rating.
3. **What is a read-only rating?**
   - ✅ (a) One image with a name. It takes no focus and submits nothing.
   - (b) Read-only radios, focusable and submitted, as RadioGroup's.
   - Why (a): it is read in one stop, and radios can't show 4.2. But it differs from
     our other read-only fields, which submit their value.
