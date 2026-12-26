# OneTimeCodeField spec

Status: approved by @tenphi on 2026-12-24

## Summary

A field for a short code from a message or an app: "Enter the 6 digits we sent you".
A person sees one box, a slot, for each character. Underneath is **one native
input**, so typing, pasting, autofill and password managers work as in any text
field.

- **WAI-ARIA pattern:** none. A native text field needs none.
- **Builds on:** Field and TextInput with `ctx.use()`. Its hints are those `inputHints()`
  gives for a one-time code, written by the field itself so that yours win.
- **Owner:** none.
- **Custom element:** yes, `<uni-one-time-code-field>`, hosting consumer markup.
- **Level:** a field, with a form value.

### Why one input

What screen readers say while a person types 4, 8 and 2
([run 1](https://github.com/tenphi/uniaria/actions/runs/51630235096)):

| Markup        | NVDA                                                                          | VoiceOver                                               |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| **One input** | 4. 8. 2                                                                       | 4. 8, 48. 2, 482                                        |
| Six inputs    | 4, Digit 2 of 6, edit, blank. 8, Digit 3 of 6, edit, blank. 2, Digit 4 of 6 … | Digit 2 of 6 edit text, 4. Digit 3 of 6 edit text, 8. … |

Phones fill one input from a message
([web.dev](https://web.dev/articles/sms-otp-form)). Reports about six inputs
disagree with each other. UI SDK and `input-otp` use one input too. Base UI, Radix
and Zag use one for each character.

### What goes wrong by hand

Probed in Chromium:

- `maxlength="6"` cuts a pasted "482-915" to "482-91".
- `type="number"` loses the leading zero, and is empty after an "e".
- In a right-to-left page the slots run backwards.
- In forced colors the hidden text of the input shows over the slots.
- A check in `beforeinput` misses text from an input method: it can't be cancelled.

### No OneTimeCodeInput

TextInput, NumberInput and DateInput exist without a label because other components
are built from them. Nothing is built from a code input. For a code without a
visible label, leave the `label` part out and use `labelledBy`.

### Not part of it

- **Reading the message by script** (the WebOTP API). Only Chromium has it. The docs
  show it with `value`.
- **Making room for a password manager's button** over the last slot. Later, if
  somebody needs it.
- **Sending a new code,** and its countdown. The app's.

## Anatomy

| Part                          | Element             | Attributes UniAria owns                                                                                                                                                           | Notes                                                                                                                        |
| ----------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`  | state attributes                                                                                                                                                                  | Around the others.                                                                                                           |
| label                         | `label`             | Field's                                                                                                                                                                           |                                                                                                                              |
| wrapper                       | any; usually `div`  | `dir="ltr"` (unless it has one), `position: relative` inline, state attributes                                                                                                    | The box around the input and the slots.                                                                                      |
| input                         | `input`             | Field's and TextInput's, `autocomplete="one-time-code"`, `inputmode`, `autocapitalize`, `autocorrect`, `spellcheck`, and the inline styles of [Hiding the text](#hiding-the-text) | Lies over the slots. Your own `autocomplete` or `inputmode`, written after the spread, wins. It is read as the field mounts. |
| slot                          | any; usually `span` | `aria-hidden="true"`, state attributes; **element-owned content**: its character                                                                                                  | An item part. Its key is its index, from `"0"`. Render `length` of them.                                                     |
| description, error, errorText | any                 | Field's                                                                                                                                                                           | Optional.                                                                                                                    |

A separator between slots is your own markup, with `aria-hidden="true"`.

## Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`,
`isReadOnly`, and:

| Prop                   | Type                                   | Default    | Bindable | Change event  | Notes                                                                                |
| ---------------------- | -------------------------------------- | ---------- | -------- | ------------- | ------------------------------------------------------------------------------------ |
| value                  | `string`                               | `''`       | yes      | `valueChange` | What is typed so far, without spaces and dashes: `"482"`.                            |
| length                 | `number`                               | `6`        | no       | —             | How many characters the code has.                                                    |
| characters             | `'digits' \| 'alphanumeric' \| RegExp` | `'digits'` | no       | —             | Which ones it takes. A `RegExp` is tested on each character, and is a property only. |
| shouldSubmitOnComplete | `boolean`                              | `false`    | no       | —             | [Submitting by itself](#submitting-by-itself). Attribute `submit-on-complete`.       |

`inputmode` is `numeric` for digits, else `text`.

Decided by the coordinating session, delegated by @tenphi on 2026-12-24:

- **A value from props** is read as a pasted code is: without spaces and dashes, only
  characters the field takes, at most `length` of them. It is shown and in the public
  state so, with no event.
- **A letter keeps its case.** A `RegExp` that takes capitals only refuses an "a"
  without a word, so the docs show `/[0-9a-f]/i`.
- **A slot past `length`** stays empty. A missing one is told in development.
- **`characters` changed later** is not a promise. Mount a second field instead.

There is no prop for a hidden code: give the input `type="password"`, and the slots
show "•". The slots follow a `type` that changes later, as with a "Show code" button
(decided by the coordinating session, as above). Both readers then keep the digits to themselves. That is for a PIN: whether a
phone still offers a code from a message there is not tested.

## Events

| Event           | Detail    | When                                                                                |
| --------------- | --------- | ----------------------------------------------------------------------------------- |
| `valueChange`   | `string`  | The code changed. `details.cancel()` refuses it, as in TextField.                   |
| `valueComplete` | `string`  | A person filled the code ([When the code is complete](#when-the-code-is-complete)). |
| `focusChange`   | `boolean` | TextField's.                                                                        |

## Typing and pasting

- **A typed character** that `characters` doesn't take changes nothing.
- **Pasted text loses its spaces and dashes.** "482-915" is `482915`.
- **A message with one code in it gives that code:** "Your code is 482-915." is `482915`.
  Only for `digits`, and only where the text has exactly one number: `length` digits, in
  one piece or in groups of equal size with one space or dash between them. The same number
  twice is one, as in WebOTP's "Your code is 482915. @example.com #482915".
- **Text of several words that is longer than the code** is refused, whatever characters
  the field takes: "1 800 555 0199", or "Your code is AB12CD" for letters. One word is cut:
  "41720399" is `417203`.
- **Pasted text with anything else is refused whole.** Taking only the digits of "Order
  12 3456" or "Code 2 of 3: 482915" would give a wrong code.
- **A space or a dash alone** changes nothing, and what was selected stays selected.
- **Characters nobody sees** (`U+200E` and the like) are dropped from a paste.
- **Digits of another script** become plain ones: "٤٨٢" is `482`.
- **A whole code** pasted or filled in replaces everything, wherever the caret is.
- **A character is inserted** while there is room, and **replaces the next one** once
  the code is full. At the end of a full code it does nothing.
- **An input method** keeps its text until it is done, and the code is cleaned then. Until
  then the slots may show cut text.
- **Undo** doesn't go back over an edit that the field had to clean, since a script wrote
  the text.
- **Text put in without a `beforeinput`,** as scripts and password managers do, counts as
  put in whole if the field then holds a whole code with the caret at its end.

The message, the several words, the space and what nobody sees were decided by the coordinating session,
delegated by @tenphi on 2026-12-24.

All of it works from the `input` event, with `beforeinput` for what was selected before.
So it needs no `keydown`, which Android's keyboards don't send in a usable way.

## The caret

The caret stays the browser's, and the slots show where it is.

- **A press on a slot** selects its character, so typing replaces it. On an empty slot
  the caret goes after the last character. A press between the slots takes the nearest
  one.
- **A double click** selects the whole code. Two quick presses on two slots stay two.
- **Arrows, Home, End, Backspace and Delete** work as in any text field.
- **Tab into the field** selects the whole code, as the browser does. Where the browser
  puts a caret back instead, as WebKit can, the field selects it. Typing
  replaces it.

- **`data-caret`** says on which side of a slot the caret is, `before` or `after` its
  character. Nothing has it while characters are selected.

The press and `data-caret` were decided by the coordinating session, delegated by
@tenphi on 2026-12-24. Before, a press put a caret in front of the character,
and a slot with a character had no way to show it.

`input-otp` and UI SDK select the character under the caret after every key instead. NVDA then adds
to every key: "5, selected", "1, selected", "9, selected" (run 1). With a plain
caret it says "5", "1".

## When the code is complete

`valueComplete` is reported when a person's edit **fills the last empty slot**,
**replaces the whole code at once** (a paste, autofill), or ends **a code typed over a
full one, from the first slot to the last**. After `valueChange`.

| What happens                                       | Reported?                                                                                                                                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One digit corrected in a full code                 | No. A second one may be wrong too.                                                                                                                                                                   |
| A code typed over a full one, from the first slot  | Yes, once, with the last digit. A digit equal to the old one counts too. Backspace over the last digits only moves the count back, and any other edit starts it again, as does a value from the app. |
| A digit deleted, and one typed in its place        | Yes, the code is full again.                                                                                                                                                                         |
| Another code pasted over a full one                | Yes.                                                                                                                                                                                                 |
| The same code pasted again                         | No, nothing changed.                                                                                                                                                                                 |
| A value from props, a form's `setValue()` or reset | No.                                                                                                                                                                                                  |
| A code typed before the page was interactive       | No. In React and Vue `valueChange` is, except in a Form, which takes the code as its value. A custom element takes it as its default.                                                                |
| An agent's `setValue`                              | Yes, but the form isn't submitted by itself.                                                                                                                                                         |
| A change the app cancelled                         | No.                                                                                                                                                                                                  |
| A change the owner of `value` answers later        | Yes, at once, with what was typed.                                                                                                                                                                   |

A code typed over a full one was decided by the coordinating session, delegated by @tenphi
on 2026-12-24: after a wrong code, people press the first slot and type.

## Submitting by itself

With `shouldSubmitOnComplete`, a complete code submits the field's form, as Enter
does. It comes after `valueComplete`.

- **Outside a form** it does nothing.
- **It clicks the form's first submit button,** as Enter does, so the button's own
  handlers run. While that is disabled, nothing is sent, nor when the click is prevented,
  as a pending Button does. The code then doesn't count as sent.
- **The form's checks run,** as for any submit. A field that is still invalid
  because of the last code submits the new one.
- **The same code is never sent twice by itself,** whatever was sent in between, until the
  form is reset. A code counts as sent once the form's `submit` event came with it, whoever
  submitted: not where the button or the browser's own validation stopped it. A submit that
  the checks of UniAria's Form refuse counts. To try again, press Enter or the button.
- **While the form is submitting,** it sends nothing, and the code doesn't count as sent.
- **Enter right after it does nothing** for one second, while the code is the same.
  People press Enter out of habit, and a code works only once. A Form ignores that
  submit only while the first one runs; a plain `<form>` never does.

## Errors

- **A code that isn't full** is invalid in a Form: "Use at least 6 characters", from
  the form's messages.
- **A wrong code stays,** as in any field. To clear it, set `value` to `''` first and
  the error after: a change checks the field again, and that replaces the error.
  `focusInvalid()` brings focus back from a submit button.
- **The next digit** checks again too, so the error is then "Use at least 6
  characters", until the code is full.
- Both readers say the error in both cases, and then the next digit.

## Hiding the text

The input lies over the slots, and nothing it draws may show. This works without the
default styles.

| What the browser draws                                                           | What hides it                                                                    |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Text, caret, selection, an input method's mark, the color of an autofilled field | `mask-image`, a gradient that is transparent all over                            |
| The same in forced colors, which replace most colors                             | the mask: it isn't a color                                                       |
| Text and caret in a browser without `mask-image`                                 | transparent `color`, `-webkit-text-fill-color` and `caret-color`, under the mask |

- **All of it is inline and constant,** under an inline style of yours. Once the
  field is live, three variables cover the text (`--one-time-code-ink`, `-mask`
  and `-outline`), and until then the browser draws it. There is no stylesheet. The first build had one, with a transition that held autofill's color
  back, and a script that wrote the filled code again. The mask replaced all three
  (decided by the coordinating session, delegated by @tenphi on 2026-12-24).
- **Measured in Chromium** with a field the browser really filled, before and after the
  scripts, also on a page with a loud `::selection` and no transitions: a screenshot of
  the field had one color. A browser test checks the same with selected text in every
  engine.
- **`font-size: 16px`,** since iOS zooms into a smaller field.
- **No `opacity: 0`:** iOS then offers no paste menu.

**Not measured:** Safari's and Firefox's autofill colors, and anything on iOS. No source
says that a mask costs the paste menu there, and none says that it doesn't. The two iOS
lines come from the source code of `input-otp` and UI SDK.

## Public state

TextField's, and `isComplete`. The slots need no state: UniAria writes each
character into its slot, so typing renders nothing.

## Styling tokens

TextField's on every part, and:

| Token           | On         | Meaning                                                                     |
| --------------- | ---------- | --------------------------------------------------------------------------- |
| `data-complete` | every part | Every slot is filled.                                                       |
| `data-filled`   | a slot     | It has a character.                                                         |
| `data-focused`  | a slot     | Typing goes here. The last one, when full.                                  |
| `data-caret`    | a slot     | `before` or `after`: where the caret is. Not while characters are selected. |
| `data-selected` | a slot     | It is in the selection.                                                     |

## Expected spoken output

Heard on the component, in React and as a custom element
([run](https://github.com/tenphi/uniaria/actions/runs/51684816629)):

| Step                            | VoiceOver                                         | NVDA                                                  |
| ------------------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| Tab into the field              | Security code 6 digits from the message edit text | Security code, edit, 6 digits from the message, blank |
| 4, then 8                       | 4. 8, 48                                          | 4. 8                                                  |
| Arrow Left                      | 8                                                 | 8                                                     |
| The last digit, of a wrong code | 5. That code is wrong.                            | 5. That code is wrong.                                |

NVDA says the description again before the error. With `type="password"`, heard on plain
HTML (run 1): "secure text field" and nothing for a digit (VoiceOver), "protected" and
"star" (NVDA).

**Not tested:** iOS, Android, Safari, and real password managers. What this spec says
about them comes from the sources it names, and from UI SDK's code.

## The rest

- **After Back** the field starts from its default again (#647; decided by the
  coordinating session, delegated by @tenphi on 2026-12-26): a code is spent once it is
  sent, and every browser puts it back, since the input can't have `autocomplete="off"`.
  - Dropped is what the input holds as the field starts, where the page was loaded by
    Back and its values are still on their way, or nobody has typed in it yet; and
    what the browser puts there after the start.
  - Nothing is reported, completed or submitted for it. A default and a controlled
    value stay.
  - A code typed on such a page before the scripts run can be lost: accepted. The other
    way round, typing in another field before a late script keeps the old code.
  - A code that the page's own script writes into the input before the start can't be
    told from one put back, and is dropped too.
  - A page from the back/forward cache keeps the code, as it keeps everything.
  - `autocomplete="off"` as the page is left helps only in Chromium: in Firefox and
    WebKit it comes too late (measured on CI, #648).
- **A custom element's default** is its markup's `value`, and not the text its input
  holds as it upgrades (#647). A code typed before that is a change, reported once as
  `valuechange`, as in React and Vue. A read-only or disabled field drops it.
- **Server HTML:** the input lies over empty slots and shows its own text; the slots
  take it over once the page is interactive. In React and Vue the HTML has the layout,
  with `color: inherit`, and the hints (`autocomplete`, `inputmode`, `dir` and the like).
  What hides the text, the caret and the outline comes once live. Decided by the
  coordinating session, delegated by @tenphi on 2026-12-24: anyone's own CSS gets the
  final layout from the start, and a phone offers the code before the scripts run.
- **Custom elements** have only the page's markup until they are defined: the default
  styles lay the input over the slots, the docs give the same as a snippet, and their
  markup has `autocomplete="one-time-code"` and `inputmode="numeric"`.
- **Idle cost:** none. It follows the selection only while focused.
- **Agent bridge:** kind `otp-input`, UI SDK's name. Actions: `setValue` and `clear`.
  `setValue` with a text the field would refuse from a paste fails. The bridge hides why, as
  for every secret field.
  An agent can fill in the code, but never sees it: the bridge already hides every
  one-time code.
- **Default styles:** boxes for the slots, narrower where the page is, and a caret that
  stands still.

## Deviations from the WAI-ARIA pattern

None: there is no pattern.

## Changes outside this spec

- **None in TextInput or Field.** The field answers TextInput as an owner of its
  value does, which NumberField does already. If building it shows a need, it comes
  back here first.

## Build steps

One step, in two pull requests: the scenarios, then the component with its docs and
styles. It depends on none of the other small components.

## Compared

| Topic                                | UniAria       | UI SDK              | `input-otp`         | Base UI             |
| ------------------------------------ | ------------- | ------------------- | ------------------- | ------------------- |
| Inputs                               | one           | one                 | one                 | one per character   |
| Caret                                | the browser's | selects a character | selects a character | selects a character |
| "482-915" pasted                     | works         | works               | with a function     | works               |
| Complete after a correction in place | no            | yes                 | no                  | no                  |
| Submits by itself                    | opt-in        | no                  | no                  | opt-in              |
| Renders while typing                 | none          | yes                 | yes                 | yes                 |

Cube UI Kit has none.

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **What is it called?**
   - ✅ (a) `OneTimeCodeField`, `<uni-one-time-code-field>`.
   - (b) `CodeField`.
   - (c) `OTPField`, as Base UI.
   - Why (a): it is HTML's own name (`autocomplete="one-time-code"`). (b) is
     shorter, but can be taken for a field for source code. (c) is an abbreviation
     that only developers know.
2. **Can a full code submit its form by itself?**
   - ✅ (a) Yes, with a prop that is off by default.
   - (b) No. The app does it in `onValueComplete`.
   - Why (a): people ask for it, and by hand it also submits after a reset, or
     twice. Off by default, because a page that acts while you type surprises people.
