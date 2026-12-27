---
title: DOM layer
description: '@uniaria/core/dom: interactions, focus, layers, positioning and settings.'
---

`@uniaria/core/dom` is the browser half of the core. It holds:

- [Settings](#settings) a page sets once, such as how popovers and tooltips
  are positioned.
- The building blocks of definitions: [interactions](#interactions) (press,
  hover, focus), [focus management](#focus), [layers and
  dismissal](#layers-and-dismissal), [presence](#presence),
  [positioning](#positioning), the [live announcer](#live-announcer) and the
  [part helpers](#parts-and-effects) that tie them to a definition.
- Helpers for your own code, such as [keyboard shortcuts](#keyboard-shortcuts)
  and what a phone's keyboard leaves of the screen
  ([mobile screens](#mobile-screens)).
- The [pieces both adapters share](#for-adapter-authors): the binder that
  writes part props to elements, part discovery and owner lookup.

```ts
import { configure, createPress, partEffect } from '@uniaria/core/dom';
```

Nothing here touches `document` or `window` when the module loads, so it
imports on a server. Page-wide state is kept on the window under
`Symbol.for('@uniaria/…')` keys, so several copies of UniAria on one page
share it.

## Settings

Settings apply to the whole page and to every copy of UniAria on it.

```ts
configure(settings: Partial<Settings>): void
getSettings(): Settings
```

`configure` changes the settings it is given and keeps the rest;
`getSettings` returns them all. Call `configure` once, before your app
renders: components read the settings when they place a part, so a change
applies from the next time a popover or tooltip opens.

| Setting       | Type                | Default    | Description                                      |
| ------------- | ------------------- | ---------- | ------------------------------------------------ |
| `positioning` | `'script' \| 'css'` | `'script'` | Who places floating parts: UniAria, or your CSS. |

### Positioning modes

Popovers, tooltips and the lists of Select and Combobox float next to an
anchor. Both modes follow
[CSS Anchor Positioning](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_anchor_positioning):
a `position-area` that puts the part on one side of its anchor, and a
`position-try-fallbacks` list for when it doesn't fit.

- **`'script'`**, the default, works in every browser. UniAria places the
  part itself from the component's `positionArea` and
  `positionTryFallbacks` props, by the rules browsers apply to those CSS
  properties: `position: fixed` with `top` and `left`, checked every frame
  while the part is open. It tries the base area, then each fallback, keeps
  the last one that fit while it still fits, and shifts the part into the
  viewport. Gaps are the part's margins, which are yours: the margin facing
  the anchor is the gap, and the others keep the part off the viewport's
  edges.
- **`'css'`** hands placement to your CSS. UniAria only adds a generated
  name to the anchor's `anchor-name` list (inline, after the names your CSS
  gives it), sets `position-anchor` on the part, and reads back the side the
  browser chose. The `positionArea` and
  `positionTryFallbacks` props are ignored. In a browser without anchor
  positioning, parts stay where your CSS puts them; in development UniAria
  warns once.

```ts
import { configure } from '@uniaria/core/dom';

configure({ positioning: 'css' });
```

```css
[data-uni='popover'] {
  inset: auto;
  position-area: bottom span-right;
  position-try-fallbacks: flip-block, flip-inline;
  margin: 4px 0;
}
```

`inset: auto` undoes the browser's own popover styles, which center it.
The default is planned to become CSS mode once anchor positioning is
[Baseline](https://web.dev/baseline) widely available.

In both modes UniAria writes three custom properties on the floating part, in
pixels: `--anchor-width` (the anchor's width), and `--available-width` and
`--available-height` (the most room the part has in any of its positions,
so a `max-height` built on them never rules out a fallback). They are in the
part's own pixels, so they still match on screen under a CSS `zoom`. Both also place
an arrow part along the edge, pointing at the anchor's center, which CSS
anchor positioning can't do. When the part closes, UniAria puts back the
inline styles it changed. See [Overlays](../guide/overlays.md) and
[Popover](../components/popover.mdx) for the consumer's side.

## Writing definitions

Everything below takes the `setup()` context as its first argument (the
`InteractionContext`, which any [setup context](./core.md#setup-context)
satisfies) and follows the instance's lifecycle: state lives in
`ctx.state()`, listeners are added while the instance is started and removed
when it stops, and nothing runs on the server.

A typical definition creates its interactions in `setup()`, returns their
readers and handlers, and spreads them onto parts in `connect()`:

```ts
import {
  createFocus,
  createHover,
  createPress,
  mergeHandlers,
} from '@uniaria/core/dom';
import type { DomPartProps } from '@uniaria/core/dom';

setup(ctx) {
  const press = createPress(ctx, {
    part: 'root',
    isDisabled: ctx.props.isDisabled,
    onPress: (event) => ctx.emit('press', event),
  });
  const hover = createHover(ctx, { part: 'root', isDisabled: ctx.props.isDisabled });
  const focus = createFocus(ctx, 'root');
  return {
    isPressed: press.isPressed,
    isHovered: hover.isHovered,
    isFocusVisible: focus.isFocusVisible,
    handlers: mergeHandlers(press.handlers, hover.handlers, focus.handlers),
  };
},
connect({ api }) {
  const root: DomPartProps = {
    attrs: {
      'data-pressed': api.isPressed() ? '' : undefined,
      'data-hovered': api.isHovered() ? '' : undefined,
      'data-focus-visible': api.isFocusVisible() ? '' : undefined,
    },
    on: api.handlers,
  };
  return { root };
},
```

Several interactions on one part combine with `mergeHandlers`: spreading two
handler objects would drop one of two `keydown` handlers. When they return
whole part props, as roving focus's `rootProps()` does, `mergePartProps`
puts them together with the part's own:

```ts
connect: ({ api }) => ({
  root: mergePartProps(api.roving.rootProps(), { attrs: { role: 'listbox' } }),
}),
```

### Parts and effects

| Export                                      | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DomPartProps`                              | [Part props](./core.md#part-props) with DOM-typed handlers: `on.keydown` receives a `KeyboardEvent`. Assignable to the runtime's `PartProps`.                                                                                                                                                                                                                                                                                                                           |
| `DomHandlers`                               | Handlers by DOM event name, each typed with its event.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `DomItemPartProps`, `DomItemHandlers`       | The same for an [item part](#items): each handler gets the item's key as its second argument. `DomKeyedPartProps` also names its item, as an interaction's `itemProps(key)` does.                                                                                                                                                                                                                                                                                       |
| `partElement(ctx, part)`                    | The element rendered for a part, as an `HTMLElement`, or `null`.                                                                                                                                                                                                                                                                                                                                                                                                        |
| `partEffect(ctx, part, effect, isActive?)`  | Runs `effect(element)` while the instance is started, the part has an element and `isActive()` holds, and again (after the previous cleanup) whenever the element changes. Use it for anything that needs a part's element. It runs once the store has flushed (`ctx.afterFlush`), after the binder has written the change.                                                                                                                                             |
| `elementEffect(ctx, read, effect)`          | The same for any element `read()` returns, such as another component's part.                                                                                                                                                                                                                                                                                                                                                                                            |
| `mergeHandlers(...maps)`                    | Combines handler maps: for each event, every handler runs, in argument order.                                                                                                                                                                                                                                                                                                                                                                                           |
| `createBaseStyle(styles)`                   | A part's `baseStyle`: constant inline styles under the consumer's own. Make it once, outside the definition, with `var()` for a value that changes.                                                                                                                                                                                                                                                                                                                     |
| `mergePartProps(...parts)`                  | Combines part props for one part: `attrs`, `style` and `properties` as spreading them in argument order would, later values winning, the last `baseStyle`, and `on` through `mergeHandlers`, so every handler runs, in argument order. Unlike React's `mergeProps`, it merges part props, not React props, and runs handlers first to last. Any argument may leave out `attrs`.                                                                                         |
| `followItems(ctx, read)`                    | Writes an item again whenever `read()` starts or stops returning its key, or a list of keys with it. See [Items](#items).                                                                                                                                                                                                                                                                                                                                               |
| `followForm(control, listeners, controls?)` | Hears `reset`, `submit` and `formdata` of whichever form a control has as they come, also one that renders later or that its `form` attribute names later, and one that moves to another root with the control. `reset` as `onFormReset` has it, the other two before the page's listeners. For a group, `controls()` gives its controls, and it hears the forms they have; without any, the form around the group. Returns the cleanup: return it from a `partEffect`. |
| `onFormReset(target, handler, options?)`    | Calls `handler(event)` for each form `reset` heard on `target` that no listener cancels, once the event has been through every listener: as it reaches the end of its path, before the browser resets the form's controls, or in the next task when a listener stopped it on the way. `target` is the form, or a node above it with `capture: true`; `accepts(event)` picks the resets to handle as they're heard. Returns the cleanup: return it from a `partEffect`.  |
| `InteractionContext`                        | The part of the setup context interactions use: `state`, `effect`, `watch`, `element`, `batch`, `afterFlush`.                                                                                                                                                                                                                                                                                                                                                           |

A custom element connects before the parser adds its children, so its parts
often arrive after the instance starts. `partEffect` covers that; an
`effect()` that reads the element once doesn't. An element effect runs after
the binder has written the change, so an overlay it shows is already
`data-entering`; to read what the markup had before the binder writes over
it, read in a `watch()` or an `effect()`. Listeners you add to the document
yourself run outside part handlers, so wrap their work in `ctx.batch()`.

Give a part its constant inline styles with `createBaseStyle()`, and only
those the behavior can't work without. They lie under the consumer's own, so an
inline style of theirs wins. A value that changes goes into a variable, and the
variable into `style`:

```ts
const PANEL = createBaseStyle({
  flex: 'var(--panel-flex)',
  'min-width': '0px',
});

// In connect():
panel: {
  attrs: {},
  style: { '--panel-flex': `${size} 1 0px` },
  baseStyle: PANEL,
},
```

What an element lacks of them is put back with the next change of the part, and
after a render of React or Vue: when your page replaces the whole `style`, or
sets one of them and clears it again.

**One limit:** a shorthand with a `var()` and one longhand of it, both inline
on such a part, can lose a side:

| Your inline style                                           | What is lost                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `flex: var(--mine)`, then `flex-basis: 90px`                | On a part with a `flex` of its own, `flex-grow` and `flex-shrink`, once the element stops being the part |
| `margin-inline: var(--mine)`, then `margin-inline-end: 3px` | The start side, on a part with a `margin` of its own                                                     |

A browser doesn't tell what such a shorthand said, so nothing can write it
again. Give all of it in the shorthand (`margin-inline: var(--mine) 3px`), or
use longhands only.

An element that stops being the part may keep a base style it was rendered
with, and an inline one beats your page's stylesheet: take it off if you use
the element for something else.

A form control goes back to its default on its form's `reset` unless a
listener cancels it, and one may do so anywhere on the event's path: on the
form, on an ancestor, or at a framework's root, where React hears `onReset`.
A listener on the form that reads `defaultPrevented` runs before those, so
handle the reset with `followForm`, or with `onFormReset` where you know the form,
instead.

### Items

A list, a grid or a row of chips is **one** component, and its rows are its
[item parts](./core.md#item-parts): one instance does the work of all of
them. Interactions for items are made once in `setup()`, whatever the number
of items, and say which item by its key:

| One part            | Every item                                    | Says                                        |
| ------------------- | --------------------------------------------- | ------------------------------------------- |
| `createPress`       | [`createItemPress`](#createitempress)         | `pressedKey()`, `holdingKey()`, `heldKey()` |
| `createHover`       | [`createItemHover`](#createitemhover)         | `hoveredKey()`                              |
| `createContextMenu` | [`createItemContextMenu`](#createcontextmenu) | The key, in its callback                    |
| `createFocus`       | [`createRovingFocus`](#createrovingfocus)     | `focusedKey()`, `tabStop()`                 |

A grid of color tokens to copy, with arrow keys, press, long press, hover and
a "Copied" message:

```ts
import {
  createItemHover,
  createItemPress,
  createRovingFocus,
  followItems,
  mergePartProps,
} from '@uniaria/core/dom';

itemParts: ['token'],
setup(ctx) {
  const roving = createRovingFocus(ctx, { part: 'token', items: ctx.props.tokens });
  const press = createItemPress(ctx, {
    part: 'token',
    onPress: (key) => copy(key),
    onLongPress: (key) => copyValue(key),
  });
  const hover = createItemHover(ctx, { part: 'token', presses: [press] });

  // State of your own, by key.
  const copied = ctx.state<string | null>(null);
  followItems(ctx, copied.get);

  return { roving, press, hover, copied: copied.get };
},
connectItem: ({ api }, _part, key) =>
  mergePartProps(
    api.roving.itemProps(key),
    api.press.itemProps(key),
    api.hover.itemProps(key),
    { attrs: { 'data-copied': api.copied() === key ? '' : undefined } },
  ),
```

- **`itemProps(key)`** gives an item's handlers and state attributes. The
  interaction writes an item again by itself when its state changes: moving
  hover rewrites two items, not the list.
- **`followItems(ctx, read)`** does the same for state of your own. `read()`
  returns a key, `null` or a list of keys. For state that isn't a key, use
  [`ctx.watchItems()`](./core.md#item-parts).
- **Order.** Handlers run in the order you merge them, and a press leaves
  alone a key that one before it prevented. Put roving focus first, so a
  Space typed into its typeahead doesn't press.
- **Handlers of your own** get the key as their second argument:
  `keydown: (event, key) => …`. Make them once in `setup()` and return the
  same ones for every item. A closure made in `connectItem()` works too, but
  is made again each time the item is written.
- **On a part without a key.** `itemProps(key)` names its item, so it also
  works on the root of a component that is an item of its
  [owner](./core.md#owners-and-links).

**Items, or a component for each?** Take items by default. They cost far
less: a grid of 48 tokens takes over a third less script to start, and 40%
less memory, than one component per token. Take a component per item, with an
owner, only when consumers place each one in the markup themselves and give
it props of its own, as with Radio.

### Development warnings

`warn(message)` logs `[uniaria] message` with `console.warn` in development
only. `isDevelopmentMode` says whether development checks run: it reads
`process.env.NODE_ENV` once, which bundlers replace, and on a page with no
bundler and no `process` it is `false`, so warnings stay off.
`isDevelopment()` returns the same value.

Put a check that costs code behind the constant, not the function, so a
production build can drop it:

```ts
import { isDevelopmentMode, warn } from '@uniaria/core/dom';

if (isDevelopmentMode && !label) warn('spice-level: give it a label.');
```

A bundler that resolves the `production` condition, as Vite and webpack do
in a production build, gets a version of this module whose
`isDevelopmentMode` is the literal `false`: it removes every branch behind
it, UniAria's own checks and their messages included, and every `warn()`
call. Other bundlers keep the checks and skip them at run time, as before.
The module is `#dev` in `@uniaria/core`'s package.json `imports`; a page
that loads UniAria's files through an import map, with no bundler, maps
`#dev` too, to `dist/dom/dev.production.js` or `dist/dom/dev.js`.

## Interactions

**Asking for a change.** The interactions that change a value
(`createReorder`, `createTransfer`, `createTreeReorder`, `createMove`,
`createResize`, `createSpans`, `createViewport`, `createConnect`,
`createArea`, `createCellRange`, `createInputHistory` and `createPreview`) ask
for it through a callback that gets the change's details: pass them on to
your bindable's `set()`. A change is
refused only when those details are cancelled, by you with
`change.cancel()` or by the bindable's owner cancelling the details it got.
Then the interaction puts its draft back and says so. A controlled value
that arrives on the owner's next render isn't a refusal, so the callback's
return value is ignored.

### createPress

```ts
createPress(ctx, options: PressOptions): Press
```

One `press` for mouse, pen, touch, keyboard and screen-reader activation,
after React Aria's `usePress`. It is what Button, the triggers of overlays and
NumberField's steppers use.

| Option                         | Description                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------- |
| `part`                         | The pressable part.                                                             |
| `isDisabled()`                 | No presses while it returns `true`; becoming disabled cancels one.              |
| `shouldPreventFocusOnPress?()` | A pointer press leaves focus where it was.                                      |
| `onPressStart?(event)`         | A press begins.                                                                 |
| `onPressEnd?(event)`           | A press ends, whether or not it activates.                                      |
| `onPress?(event)`              | The part activates.                                                             |
| `onLongPress?(event)`          | A press is held: see Long press below.                                          |
| `longPressDelay?`              | Milliseconds before a held press is a long press; 500.                          |
| `onLongPressStart?(event)`     | The wait for a long press started (with `onLongPress`): show a hold affordance. |
| `onLongPressEnd?(event)`       | The wait ended: the long press fired, or the press ended or moved away first.   |
| `longPressPointerTypes?`       | What long presses: `mouse`, `pen` and `touch` by default; add `keyboard`.       |
| `longPressDescription?()`      | Tells assistive technology a long press is there: see Long press below.         |

It returns `{ isPressed(), isHolding(), isHeld(), handlers, descriptionId() }`:
whether a press is active with the pointer over the part, whether it is
waiting for a long press, whether a long press fired and is still held, the
handlers for the part, and the id of the long press description for its
`aria-describedby`.

- **Order.** `pressstart`, `pressend`, `press` on activation; `pressstart`
  and `pressend` only for a cancelled press (the pointer leaves, a scroll
  takes over the touch, a drag starts).
- **Keys.** Enter and Space press a button-like part, links take only Enter,
  and text fields neither. Where the browser's own activation does something
  UniAria can't (submitting a form, following a link), the keyboard events
  are left alone. A native control inside the part (a link, a button, an
  `<input>`, a `<select>`, a `<textarea>`, a `<summary>`, editable content)
  keeps its own Enter and Space: the part neither prevents them nor presses,
  and the click the control's activation causes presses nothing either. A
  click with no pointer behind it whose target is such a control (a screen
  reader, `element.click()`, a `<label>`'s) belongs to the control too. A
  pointer press on it still presses the part.
- **Links.** On an `<a href>` part, Enter keeps its default whatever the
  part's role, so the browser follows the link, modifiers included. A role
  that makes Space press it too (`role="button"`, a menu item) opens it as
  Space comes up, through the anchor's own click (`openLink`, below), since
  browsers follow a link on Enter alone. Space on a plain link presses
  nothing, as natively.
- **Pointers.** A pointer press focuses the part unless
  `shouldPreventFocusOnPress()`: a mouse or pen as it goes down, a touch as
  it is released over the part, as iOS focuses natively, so a touch that
  turns into a scroll or is cancelled leaves a focused text field alone. It
  activates on the click that follows the
  release, and turns off text selection during a touch press. A click that a
  listener stops before it reaches the part ends the press without `press`;
  a release that causes no click at all (iOS and Android after a long touch)
  clicks the part. A click with no pointer behind it (a screen reader,
  `element.click()`) presses with `pointerType: 'virtual'`.
  `isVirtualClick(event)` tells them apart.
- **Disabled.** While `isDisabled()` returns `true`, no press starts, and
  the part's Enter, Space and click defaults are prevented, so a submit
  button or a link does nothing. The click a keyboard press that just ran
  causes (Space on a submit button, a link Space opens) still belongs to
  that press, even when the press made the part disabled, as going pending
  does.
- **Nesting.** Only the innermost pressable handles a press inside nested
  pressable parts.
- **Style.** It sets `touch-action: pan-x pan-y pinch-zoom` inline on the
  part, unless the element has an inline `touch-action` already, and removes
  it when the instance stops.
- **Long press.** With `onLongPress`, a mouse, pen or touch press held over
  the part for `longPressDelay` ends without `press`: `pressstart`,
  `pressend`, then `longpress`. The click its release causes is prevented,
  so a link doesn't follow, and a touch or a pen opens no context menu
  while held. Text stays unselectable until the release, and the part gets
  `-webkit-touch-callout: none` (unless it has an inline value), so iOS
  shows no callout. When it fires, the part takes focus, even with
  `shouldPreventFocusOnPress`, since what it opens moves focus from there.
  Leaving the part or moving more than 10 px stops the wait, and coming
  back onto the part starts it again. `onLongPressStart` and
  `onLongPressEnd` bracket each wait: `longpressend` comes before
  `pressend`. Pass `longPressPointerTypes: ['touch']` for a menu that opens
  on a long touch only, so a slow mouse click still presses. A screen reader
  never long presses, and a key only when you ask (Hold to confirm below),
  so offer the same action another way (a menu item, a shortcut) and
  describe it.
- **Hold to confirm.** Add `keyboard` to `longPressPointerTypes` and
  holding Space or Enter long presses too, for a button a keyboard user must
  hold as well, such as a delete that asks for a hold. It never holds from a
  key on a link or a submit button (a `<button>` without `type="button"`),
  since the browser acts on the keydown. After the long press, the key's
  repeats and its keyup do nothing, and focus leaving the part gives the
  hold up. `isHolding()` and `isHeld()` give the hold its state attributes,
  and `longPressDelay` its fill's duration:

  ```ts
  setup(ctx) {
    return createPress(ctx, {
      part: 'root',
      isDisabled: () => false,
      longPressDelay: 1000,
      longPressPointerTypes: ['mouse', 'pen', 'touch', 'keyboard'],
      onLongPress: () => deleteProject(),
    });
  },
  connect: ({ api }) => ({
    root: {
      attrs: {
        'data-holding': api.isHolding() ? '' : undefined,
        'data-held': api.isHeld() ? '' : undefined,
      },
      style: { '--hold-delay': '1000ms' },
      on: api.handlers,
    },
  }),
  ```

  CSS can then fill the button over `var(--hold-delay)` while it is
  `[data-holding]`.

- **Long press description.** `longPressDescription: () => 'Long press for
more options'` puts that text in a hidden element (see
  [createDescription](#createdescription)) and `descriptionId()` names it
  while long press is enabled, so a screen reader reads it with the part.
  Join it with the part's other descriptions:
  `'aria-describedby': [api.descriptionId(), ids.hint].filter(Boolean).join(' ') || undefined`.
  It is left off while the last input was a keyboard, since "long press"
  means nothing there, as React Aria's preview trigger does, unless keys
  hold too.

`PressEvent` carries `type` (`'pressstart'`, `'pressend'`, `'press'`,
`'longpressstart'`, `'longpressend'` or `'longpress'`), `pointerType` (`'mouse'`, `'pen'`, `'touch'`,
`'keyboard'` or `'virtual'`), `target` (the part), the modifier keys,
`key` for keyboard presses, and `x` and `y` relative to the part (its
center when there are no coordinates).

### createItemPress

```ts
createItemPress(ctx, options: ItemPressOptions & ItemLongPressOptions): ItemPress
```

`createPress` for the [items](#items) of a collection: Space and Enter, long
press and all, one press at a time across them.

| Option                                                 | Description                                                                             |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `part`                                                 | The item part pressed.                                                                  |
| `element?(key)`                                        | An item's element, when it isn't `part`'s.                                              |
| `isDisabled?(key)`                                     | Whether an item is disabled. One that becomes disabled while pressed cancels its press. |
| `shouldPreventFocusOnPress?()`                         | As `createPress`'s.                                                                     |
| `onPress?(key, event)`, `onPressStart?`, `onPressEnd?` | As `createPress`'s, with the item's key first.                                          |
| `onLongPress?(key, event)`, `onLongPressStart?`, …     | The same for a long press, with `longPressDelay` and `longPressPointerTypes`.           |

| Returned         | Description                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pressedKey()`   | The item pressed while the pointer is over it, or `null`.                                                                                                |
| `holdingKey()`   | The item waiting for its long press, or `null`.                                                                                                          |
| `heldKey()`      | The item a long press fired on, until its release, or `null`.                                                                                            |
| `activeKey()`    | The item the press started on while it lasts, the pointer over it or not. Not state: read it in a handler, as a menu does to keep hover off other items. |
| `itemProps(key)` | The item's handlers, and `data-pressed`, `data-holding` and `data-held` while they apply.                                                                |
| `handlers`       | The handlers alone, the same for every item.                                                                                                             |

- **Keys another handler took.** A `keydown` already prevented doesn't press.
- **Controls inside an item**, such as a row's button, keep their own keys
  and clicks. An item inside another item presses only itself.
- **The description** of a long press is one for all items:
  [`createDescription`](#createdescription).

### openLink

```ts
openLink(link: Element, modifiers?: LinkModifiers): void
```

Opens an `<a href>` as a click on it would, for a key other than Enter that
your component lets activate a link (Space on a link item, say): browsers
follow a link on Enter alone, so leave Enter's default alone and call this
for the others. Pass the key event as `modifiers` (`metaKey`, `ctrlKey`,
`altKey`, `shiftKey`), so a modifier opens a new tab or window as it would.
It dispatches a `click` on the link (`detail` 1, so not a virtual click):
the link's own `target`, `download` and `rel` apply, and a click listener's
`preventDefault()`, such as a client router's, keeps it from opening. Safari
on a Mac ignores a synthetic click's modifiers, so there, with a modifier
held, the link gets the `keydown` WebKit opens a link on, as React Aria's
`openLink` does. Ignore the click in your own press handling.

### createPending

```ts
createPending(ctx, options: PendingOptions): Pending
```

Keeps a component, or one of its items, pending while an
[action event](./core.md#event)'s wait runs, as Button and MenuList do.

| Option            | Description                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `part`            | The part whose document the announcement goes to: the root.                                                       |
| `announcement?()` | What screen readers hear once something has been pending for a second; `'Loading'` by default, `''` says nothing. |
| `isPending?()`    | The consumer's `isPending`: the whole component is pending while it returns `true`.                               |

| Method              | Description                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `track(wait, key?)` | Keeps `key`, or the whole component without one, pending until `wait` settles. Resolves with whether it resolved; `undefined` without a wait. |
| `isPending(key?)`   | Whether the item `key` is pending, or without a key the whole component.                                                                      |
| `keys()`            | The keys pending now, in the order they started: the same array until they change, for a `pendingKeys` state.                                 |
| `isAnyPending()`    | Whether anything is pending.                                                                                                                  |

```ts
setup(ctx) {
  const pending = createPending(ctx, {
    part: 'root',
    isPending: ctx.props.isPending,
    announcement: ctx.props.pendingAnnouncement,
  });
  const press = createPress(ctx, {
    part: 'root',
    isDisabled: () => ctx.props.isDisabled() || pending.isPending(),
    onPress: (detail) =>
      void pending.track(ctx.emit('press', detail, changeOf('press', detail))),
  });
  return { ...press, isPending: () => pending.isPending() };
},
```

- **Refusing** is yours: treat what is pending as disabled for running,
  and write `aria-disabled="true"`, `aria-busy="true"` and `data-pending` on
  it, keeping its focus.
- **A rejection** ends pending, resolves `track()` with `false` and warns in
  development with the reason; it never surfaces as an unhandled rejection.
  It keeps no error state: the callback that returned the Promise holds it.
- **Announcement.** Once anything has been pending for 1000 ms, the live
  announcer says `announcement()` politely, once, since screen readers don't
  read a change to `aria-busy`. Settling first, or the instance stopping,
  cancels it; nothing is said on settle.

### createDescription

```ts
createDescription(ctx, options: DescriptionOptions): Description
```

A hidden description for a part, after React Aria's `useDescription`: text
the part's `aria-describedby` names and nobody sees, such as "Long press to
open the menu". `createPress` uses it for `longPressDescription`.

| Option                    | Description                                       |
| ------------------------- | ------------------------------------------------- |
| `part`                    | The part the description is for.                  |
| `text()`                  | The text; `undefined` or `''` for none.           |
| `isHiddenFromKeyboard?()` | Leave it off while the last input was a keyboard. |

It returns `{ id() }`: the id for the part's `aria-describedby`, or
`undefined`.

- **Shared.** Parts with the same text in one document share one element,
  removed with the last of them, as React Aria shares them.
- **Outside your markup.** The element goes at the end of the body, or of
  the shadow root the part is in, since an id reference doesn't cross a
  shadow boundary. It is `hidden`; a description reference still reads it.
- **Started only.** There is no id on the server or before the instance
  starts, so server HTML has no reference to a missing element.

`createTextDescriptions(ctx, options)` holds one for each of several texts
at once, for item parts that each name one, as a menu item names its
shortcut's spoken form ("Command C") while the shortcut itself is hidden.
Its options are `part`, the part whose root node holds the elements, and
`texts()`, every text the items need now; it returns `{ id(text) }`, the id
for an item's `aria-describedby`, or `undefined` until the element is
there. Items with the same text share one element, and a text no longer
listed loses its element.

### createContextMenu

```ts
createContextMenu(ctx, options: ContextMenuOptions): ContextMenu
```

One callback for every way a person asks for a part's context menu, after
React Aria's `useContextMenu`. Open your menu from it, at `x` and `y`.

| Option                 | Description                                            |
| ---------------------- | ------------------------------------------------------ |
| `part`                 | The part whose context menu it is.                     |
| `isDisabled?()`        | While it returns `true`, the browser's own menu opens. |
| `onContextMenu(event)` | The person asked for the menu.                         |

It returns `{ handlers }` for the part; merge them with the part's other
handlers (`mergeHandlers(menu.handlers, press.handlers)`).

- **Every way.** A right click, Control+click on a Mac, Shift+F10 and the
  Menu key, a long press on Android and VoiceOver's Control+Option+Shift+M
  all fire `contextmenu`, whose default it prevents, so the browser's menu
  doesn't open too. Control+Enter on a Mac counts even in the Safari and
  Chrome versions that send no `contextmenu` for it, unless a handler
  prevented the key first, such as a message field that sends on
  Control+Enter.
- **iOS.** iOS never fires `contextmenu`, so a touch held for 500 ms within
  10 px opens it there. The menu then owns the gesture: a `pointercancel`
  ends the presses in and around the part at once, and the click the
  release causes is consumed, so `createPress` and `createItemPress` don't
  press, and `isConsumedClick(event)` tells your own click handler to skip it
  too. No hold starts in a text field, which keeps its own long press, or
  on a `pointerdown` another handler prevented, such as a resize handle.
- **Where.** `ContextMenuEvent` has `target`, `pointerType` (`'mouse'`,
  `'pen'`, `'touch'` or `'keyboard'`) and `x` and `y` from the part's top left
  corner: where the pointer was, or for a key the center of the element
  focused inside the part, such as a row, else the part's own center. Its
  `event` is the DOM event that asked, so `event.target` tells which row.
- **Nesting.** A `contextmenu` a nested element already prevented is left to
  it, so the innermost menu opens.

`createItemContextMenu(ctx, options)` is the same for the [items](#items) of
a collection: `part` is their item part, `element?(key)` finds an item's
element when it isn't that part's, `isDisabled?(key)` and
`onContextMenu(key, event)` get the key first, and it returns
`{ handlers }`, the same for every item.

Keyboard users without a Menu key need another way to the same actions, such
as a button that opens the menu.

### createRepeatPress

```ts
createRepeatPress(ctx, options: RepeatPressOptions): RepeatPress
```

Press and hold that repeats, as NumberField's steppers do and as a scroll
button or a carousel's arrows might, after React Aria's `useSpinButton`.

| Option                 | Description                                                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onStep(event, count)` | Takes one step and returns whether it did; `false` stops repeating, as at a bound. `count` is the step's number in this hold, from 1, so a long hold can take bigger steps. |
| `delay?`               | Milliseconds a held press waits before it repeats; 400.                                                                                                                     |
| `touchDelay?`          | The same for a touch; 600.                                                                                                                                                  |
| `interval?`            | Milliseconds between repeats; 60.                                                                                                                                           |

It returns press callbacks, `onPressStart`, `onPressEnd` and `onPress`, to
pass to `createPress` or to a composed Button, plus `isHeld()` and
`handlers` to merge into each pressable part (`mergeHandlers()`).

- **Mouse, pen, keys and screen readers.** A press steps at once, then
  after `delay` once every `interval` while it is held. Holding Space or
  Enter repeats too.
- **Touch.** A touch steps nothing at once, so a scroll that starts on the
  button doesn't step. It repeats after `touchDelay`, and a tap that never
  repeated steps once on release.
- **Several buttons.** One repeat press can serve them all, one held at a
  time: pressing another stops the first. `onStep` tells them apart by
  `event.target`.
- **Context menu.** `handlers` prevents it while a press is held, which a
  long touch would open.
- **Stopping.** Besides the release, the window losing focus, Escape, or a
  mouse moving with no button down (a release the page missed) stops the
  repeat, so it never runs away. A touch stopped this way steps nothing
  when it lifts.
- **Speeding up.** `count` grows while the press is held:
  `onStep: (event, count) => step(count > 20 ? 10 : 1)` takes steps of ten
  after about a second and a half.
- **At a bound.** A repeat that stops at a bound keeps the press held. Keep
  the button enabled until it is released, as NumberField does: disabling
  it would end the press and bring back the context menu under a finger.

```ts
// A carousel's arrows. `scrollBy()` moves one slide and returns false at an end.
const repeat = createRepeatPress(ctx, {
  onStep: (event) =>
    scrollBy(event.target === partElement(ctx, 'next') ? 1 : -1),
});
const arrow = (part: 'previous' | 'next') =>
  createPress(ctx, {
    part,
    isDisabled: () => false,
    onPressStart: repeat.onPressStart,
    onPressEnd: repeat.onPressEnd,
    onPress: repeat.onPress,
  });
const previous = arrow('previous');
const next = arrow('next');
// In connect(), on each arrow:
// on: mergeHandlers(api.next.handlers, api.repeat.handlers)
```

### createDrag

```ts
createDrag(ctx, options: DragOptions): Drag
```

A part that follows the pointer pressing it until it lifts, and moves a step
for each arrow key: a splitter, a column resizer, a slider's thumb, an item
dragged to a new place. After React Aria's `useMove`.

| Option                    | Description                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `part`                    | The part that is dragged.                                                                                                          |
| `element?()`              | The element that is dragged, in place of `part`, for one that changes, like the item a press landed on. It gets no `touch-action`. |
| `isDisabled?()`           | No drag starts, and one in progress is canceled.                                                                                   |
| `threshold?`              | Pixels the pointer moves, along either axis, before the drag starts; 0.                                                            |
| `shouldCancelOnEscape?()` | Escape cancels a pointer drag; `false`.                                                                                            |
| `shouldLockPointer?()`    | A mouse drag asks for pointer lock once it starts, where the browser has it, and releases it when it ends; `false`.                |
| `allowsKeyboard?()`       | The arrow keys move one step each; `true`.                                                                                         |
| `pointerTypes?`           | The pointers that drag: `mouse`, `touch` and `pen` by default. Without touch, the part gets no `touch-action`, so a touch scrolls. |
| `shouldStart?(event)`     | Whether a press may start a drag. A press it refuses is left alone: its default, and focus.                                        |
| `shouldFocus?()`          | Whether the press focuses the part, when it can take focus; `true`.                                                                |
| `onDragStart?(detail)`    | The drag starts. Returning `false` lets the press go, for a drag that can't start.                                                 |
| `onDrag?(detail)`         | The part moved.                                                                                                                    |
| `onDragEnd?(detail)`      | The drag ended; `detail.isCanceled` when it didn't finish, and `detail.cause` says what ended it.                                  |

Each `detail` has the `type` (`dragstart`, `drag` or `dragend`), the
`pointerType` (`mouse`, `touch`, `pen` or `keyboard`), the `target` part,
`deltaX` and `deltaY` since the last report, `offsetX` and `offsetY` since
the press, the pointer's `x` and `y` in client coordinates (the part's
center for a key; while the pointer is locked, where it was locked),
`isPointerLocked`, `isCanceled`, on `dragend` the `cause`, the modifier
keys, and the `event` behind it, to pass to `changeOf()`: the key's
`keydown` for a `dragend` Escape caused. It returns
`isDragging()`, `handlers` to merge into the part's props
(`mergeHandlers()`), and `cancel()`.

- **Pointer.** The main mouse button, or one touch or pen, starts it. The
  press's default is prevented, so the browser neither selects text nor
  starts its own drag; focus still moves to the part when it can take focus.
  The part captures the pointer, at the press or once `threshold` is
  passed, so the drag goes on outside the part and the window.
- **The click after.** A drag that moved 3 pixels or more prevents the
  click its release causes, so it never follows a link or toggles what it
  ends on, also when Escape, the window losing focus or `cancel()` ended it
  before the release. A
  press that barely moves clicks as usual.
- **Keys.** Each arrow is a drag of its own: `dragstart`, one `drag` with a
  delta of 1 or -1 along its axis, and `dragend`. Scale it to your step;
  Shift for a bigger step is yours to read from the detail. Arrows are
  physical: Left is -1 in either reading direction.
- **Measure from the start.** Keep the value the drag started from and add
  `offsetX` or `offsetY` to it, rather than adding each delta, so rounding
  doesn't add up and a drag past a bound comes back where the pointer is.
- **Canceled.** Escape (with `shouldCancelOnEscape`), `pointercancel`,
  the window losing focus, `cancel()`, disabling the part and stopping the
  instance end a drag with `isCanceled`. A mouse moving with no button down
  ends it as finished.
- **Why it ended.** `cause` on `dragend` names it, so you can treat cancels
  apart, as Slider and Splitter do: Escape and the window losing focus put
  the value back, while the browser's `pointercancel` (a touch that turns
  into a scroll, a system gesture), a new press and a stop keep what the
  drag reached.

  | `cause`         | What ended the drag                                                                                       |
  | --------------- | --------------------------------------------------------------------------------------------------------- |
  | `release`       | It finished: the pointer lifted, a mouse moved with no button down, or an arrow key's step. Not canceled. |
  | `pointercancel` | The browser canceled the pointer.                                                                         |
  | `press`         | A new press of the same kind: the page missed the release.                                                |
  | `escape`        | Escape, with `shouldCancelOnEscape`.                                                                      |
  | `blur`          | The window lost focus.                                                                                    |
  | `cancel`        | `cancel()`.                                                                                               |
  | `disabled`      | `isDisabled()` turned true.                                                                               |
  | `stop`          | The instance stopped.                                                                                     |

- **Touch.** The part gets `touch-action: none` inline, unless it has an
  inline value of its own, so a touch drags instead of scrolling the page.
- **Pointer lock.** With `shouldLockPointer()`, a mouse drag asks for
  pointer lock once it starts, where `supportsPointerLock()` finds it (not
  in Safari on iOS), so it can go on past the screen's edge. The browser
  hides the pointer and keeps it still: the offsets go on by `movementX`
  and `movementY`, and `isPointerLocked` is true. A refused lock leaves the
  drag following the pointer, and a lock that ends mid-drag goes on from
  where the offsets were. Touch and pen never lock, and a lock the drag
  didn't ask for is left alone. NumberField's scrub area uses it.

```ts
// A splitter between two panes, as a WAI-ARIA window splitter. `size` is a
// bindable in the props schema.
setup(ctx) {
  const { size } = ctx.props;
  let start = 0;
  const resize = (value: number, event: Event) =>
    size.set(Math.min(600, Math.max(100, value)), changeOf('input', event));
  const drag = createDrag(ctx, {
    part: 'separator',
    shouldCancelOnEscape: () => true,
    onDragStart: () => {
      start = size.get();
    },
    onDrag: (detail) =>
      resize(
        detail.pointerType === 'keyboard'
          ? size.get() + detail.deltaX * (detail.shiftKey ? 50 : 10)
          : start + detail.offsetX,
        detail.event,
      ),
    onDragEnd: (detail) => {
      if (detail.isCanceled) resize(start, detail.event);
    },
  });
  return { drag };
},
// In connect(), on the separator:
// attrs: { role: 'separator', 'aria-orientation': 'vertical', tabindex: '0',
//   'aria-valuenow': String(props.size.get()), 'aria-valuemin': '100',
//   'aria-valuemax': '600' },
// on: api.drag.handlers
```

To reorder items, use [`createReorder`](#createreorder), which is built on
it.

### createFileDrop

```ts
createFileDrop(ctx, options: FileDropOptions): FileDrop
```

Takes files that are dropped on a part from outside the page: a tree's folder, a
canvas, an editor. [FileField](../components/file-field.mdx) is built on it, so try
that first for a form.

| Option             | Type                                  | Default   | What it does                                                                                                                  |
| ------------------ | ------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `part`             | `string \| () => HTMLElement \| null` | —         | The part files are dropped on, or its element.                                                                                |
| `onDrop(details)`  |                                       | —         | Files were dropped: `{ files, folders, target, event }`. A folder can't be read as a file, so check `folders`.                |
| `accept()`         | `string`                              | —         | As an `<input>`'s. Only for `isRejecting()`: check the files in `onDrop`.                                                     |
| `maxFiles()`       | `number`                              | —         | How many there is room for. Only for `isRejecting()`.                                                                         |
| `scope()`          | `'field' \| 'page'`                   | `'field'` | `'page'` takes files anywhere on the page, except where a smaller area is.                                                    |
| `isDisabled()`     | `boolean`                             | `false`   | Takes nothing. An area around it may.                                                                                         |
| `getTarget(event)` | `string \| null`                      | —         | The place inside the part, such as a row's key. `null` is a place that takes nothing.                                         |
| `input()`          | `HTMLElement \| null`                 | —         | The native file input the drop is for. The browser then gives it no files by itself. Any other file input keeps its own drop. |

It returns:

| Member               | What it is                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| `handlers`           | For the part.                                                                                     |
| `isDropTarget()`     | Files are where they would be taken.                                                              |
| `isRejecting()`      | Some of them surely won't be. A drag tells only the number of files and their types, if anything. |
| `isFileDragActive()` | Files are over the page, wherever.                                                                |
| `target()`           | The place they are over, from `getTarget`.                                                        |

- **The innermost area that can take files gets them,** across React, Vue and custom
  elements.
- **While there is an area,** a file dropped beside it does nothing, where the browser
  would open it.
- **It isn't [`createDrag`](#createdrag):** that one follows a pointer in the page.
- **A drop is a shortcut for a mouse.** Offer the same files another way.

```ts
const drop = createFileDrop(ctx, {
  part: 'root',
  getTarget: (event) => folderKeyAt(event.target as Element),
  onDrop: ({ files, target }) => upload(files, target),
});
followItems(ctx, drop.target);
// In connect(): on: api.drop.handlers
// In connectItem(): 'data-drop-target': api.drop.target() === key ? '' : undefined
```

`readPastedFiles(event)` gives the files of a `paste` event, such as a screenshot. In a
text entry it gives none where the clipboard has text with a picture of itself, such as
cells.

### createReorder

```ts
createReorder(ctx, options: ReorderOptions): Reorder
```

A list, a row or a grid whose items the user puts in a new order, with the
keyboard or by dragging them: a to-do list, a playlist, a board's cards.
While an item moves, it moves through a draft order you render; the drop
asks for the new order once, with the change reason `drag`. After UI SDK's
`createReorder`.

| Option                    | Description                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                    | The item part.                                                                                                                                                             |
| `handle?`                 | A part inside each item to drag it by, rather than the whole item. A handle drags with touch too.                                                                          |
| `keys()`                  | The order now, by key.                                                                                                                                                     |
| `onReorder(keys, change)` | An item dropped somewhere new: set this order. Pass `change` on to the bindable's `set()`; cancelling it puts the item back.                                               |
| `axis?()`                 | `vertical` (default), `horizontal`, or `grid` for rows that wrap.                                                                                                          |
| `isReversed?()`           | Whether the items show in the reverse of their order, as with `flex-direction: column-reverse` or `row-reverse`, so the pointer and the arrows follow the screen; `false`. |
| `group?(key)`             | The keys that move with `key`, like the selection; `key` alone by default.                                                                                                 |
| `isDisabled?(key)`        | An item that can't be picked up. It still moves aside for others.                                                                                                          |
| `grabKeys?()`             | The keys that pick an item up: `['Enter', ' ']` by default. Pass `['Enter']` where Space selects. Enter and Space drop it, whichever keys picked it up.                    |
| `allowsAltArrows?()`      | Alt with an arrow, Home or End moves the focused item at once; `false`.                                                                                                    |
| `label?(key)`             | The name screen readers hear for an item; its text by default.                                                                                                             |
| `message?(message)`       | What screen readers hear for each step, in your language; `reorderMessage`, in English, by default. `''` says nothing.                                                     |
| `autoScroll?`             | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off.                                    |
| `hasPreview?()`           | Whether a pointer drags a copy of the item above the page ([`bindDragPreview`](#binddragpreview)) while the item shows where it would drop; `false`.                       |

It returns:

| Member                      | Description                                                                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order()`                   | The order to render: the draft while an item moves, else `keys()`.                                                                                             |
| `isMoving(key)`             | The item is picked up, by itself or with its group.                                                                                                            |
| `isDragging(key)`           | A pointer drags the item.                                                                                                                                      |
| `itemProps(key, handlers?)` | Each item's props: `data-moving`, `data-dragging` and its handlers. Pass the item's other handlers in (see below).                                             |
| `handleProps(key)`          | A handle's props.                                                                                                                                              |
| `grab(key)`                 | Picks an item up, as Enter does.                                                                                                                               |
| `moveTo(index)`             | Moves the picked-up items to `index` among the others.                                                                                                         |
| `drop(event?)`              | Drops them where they are.                                                                                                                                     |
| `cancel()`                  | Puts them back.                                                                                                                                                |
| `move(key, index, change?)` | Moves an item at once, like a "Move to top" menu item, and returns `false` when nothing changes or the change is cancelled. The reason is `action` by default. |

- **Keyboard.** Enter or Space picks the focused item up; `grabKeys`
  changes which. The arrows, Home and End move it, Enter or Space drops
  it, whichever keys picked it up, and Escape puts it back. Tab, or focus
  going anywhere else, puts it back too. While an item is up, every other
  key stays with it, so your roving focus doesn't move focus away;
  shortcuts with Ctrl, Command or Alt pass. A key pressed in a control
  inside the item, such as a text field, is left to it.
- **Direction.** Left and Right swap in a list that runs right to left.
  The direction is the list's, read from the items' parent element, so an
  item with a `dir` of its own doesn't swap them.
- **Grids.** With `axis: 'grid'`, Left and Right move an item one place and
  Up and Down a row. Items in a row may differ in height: a row reaches
  from its highest item to its lowest.
- **Lists laid out in reverse.** With `isReversed`, for a list you show in
  reverse with `flex-direction: column-reverse` or `row-reverse`, the
  pointer and the arrows follow the screen: Up in a `column-reverse` list
  moves the item to a later place, which shows higher. Home and End still
  go to the first and last place. In a grid, each row runs the other way,
  and the rows still run top to bottom. Nothing reads it from your styles,
  which would mean reading them on every pointer move, so pass it whenever
  you reverse the list.
- **Pointer.** A mouse or pen press that moves 3 pixels drags the item, and
  the click after is prevented. Touch drags only from a `handle`, which
  gets `touch-action: none`, since a finger on an item scrolls the list. A
  press in a text field is left to it. Escape lets go. While a pointer
  drags, the arrows, Home, End, Page Up, Page Down, Enter, Space and the
  grab keys are prevented and don't reach the item's other handlers, so
  your roving focus and selection don't act under the drag.
- **Following the pointer.** The dragged item gets `--drag-x` and
  `--drag-y`: how far to translate it to stay under the pointer while the
  list reorders around it. Use them in your styles, such as
  `[data-dragging] { translate: var(--drag-x) var(--drag-y); }`.
- **Scrolling.** Held near a scroller's edge, a drag scrolls it, the
  faster the closer, and the item moves on to the rows that come into
  view, staying under the pointer.
- **A preview.** With `hasPreview`, a copy of the item follows the pointer
  above the page, with `data-drag-preview`, while the item itself stays in
  the list where it would drop: a list that scrolls neither clips it nor
  grows under it. A group's copy gets `data-drag-count` and
  `--drag-count`, to show how many move.
- **Groups.** With `group`, the items moving with the picked-up item gather
  into one block where it is, and move together.
- **Focus.** A framework that moves a node to reorder it drops its focus to
  the page. Focus goes back after the render, after a key, a pointer drop
  or `move()`: to the handle or the button in the item that had it, else
  to the item.
- **Screen readers** hear each step: "Picked up Milk, position 2 of 5.",
  "Milk, position 3 of 5.", "Dropped Milk at position 3 of 5.". Pass
  `message` to say it in your language.
- **Items that change** while one moves: once it has moved, it stays after
  the same item; until then, it follows the item. If the item itself goes,
  the move ends, and a pointer drag of it with its copy.
- **The change** comes once, at the drop, and only when the order changed.
  Its source says how: `keyboard`, or the pointer's type.

`itemProps(key, handlers)` takes the item's other handlers (its press, its
roving focus) and returns them merged with its own. Use what it returns in
their place: a key the reorder takes, like the Enter that drops an item or
an arrow while a pointer drags, doesn't reach them, and a drag ends a
press without pressing, as the browser's own drag does.

```ts
// A sortable list whose order is a bindable in the props schema.
setup(ctx) {
  const { order } = ctx.props;
  const roving = createRovingFocus(ctx, { /* … */ });
  const reorder = createReorder(ctx, {
    item: 'item',
    keys: () => order.get(),
    onReorder: (keys, change) => order.set([...keys], change),
  });
  return { roving, reorder };
},
// Render api.reorder.order() rather than the order prop. In connectItem():
// const roving = api.roving.itemProps(key);
// const { attrs, on } = api.reorder.itemProps(key, roving.on);
// return { attrs: { ...roving.attrs, ...attrs, role: 'option' }, on };
```

To move items between lists, use [`createTransfer`](#createtransfer); to
reorder and nest a tree, [`createTreeReorder`](#createtreereorder).
Not built yet: virtualized lists, since a drag measures the items that are
rendered. Keep a menu item or a button that calls `move()` too, for users
who can't drag or don't know the keys.

### createTransfer

```ts
createTransfer(ctx, options: TransferOptions): Transfer
```

Moving items between lists, with the keyboard or by dragging them: cards
across a board's columns, files between folders, people between teams. It
is [`createReorder`](#createreorder) across lists: the moving items and
every list's order live in a draft you render, and the drop asks for the
new lists once, with the change reason `drag`. After UI SDK's
`createTransfer`.

| Option                            | Description                                                                                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                            | The item part.                                                                                                                                                                                       |
| `list`                            | The list part, an item part keyed by the list's key.                                                                                                                                                 |
| `handle?`                         | A part inside each item to drag it by. A handle drags with touch too.                                                                                                                                |
| `lists()`                         | Every list now: `{ [list]: keys }`.                                                                                                                                                                  |
| `onTransfer(lists, change, move)` | Items dropped somewhere new: set these lists. Pass `change` on to the bindable's `set()`; cancelling it puts the items back. `move` says what went where (below).                                    |
| `order?()`                        | The lists in the order the arrows across go through them; the order of `lists()`.                                                                                                                    |
| `axis?()`                         | `vertical` (default): items top to bottom, the lists side by side. `horizontal`: items left to right, the lists stacked.                                                                             |
| `isReversed?()`                   | Whether the items show in the reverse of their order in each list, as with `flex-direction: column-reverse` or `row-reverse`, so the pointer and the arrows along a list follow the screen; `false`. |
| `accepts?(key, list)`             | Whether a list takes an item, like a column at its limit; every list does.                                                                                                                           |
| `group?(key)`                     | The keys that move with `key`, like the selection; `key` alone by default.                                                                                                                           |
| `isDisabled?(key)`                | An item that can't be picked up.                                                                                                                                                                     |
| `grabKeys?()`                     | The keys that pick an item up: `['Enter', ' ']` by default. Enter and Space drop it, whichever keys picked it up.                                                                                    |
| `label?(key)`                     | The name screen readers hear for an item; its text by default.                                                                                                                                       |
| `listLabel?(list)`                | The name screen readers hear for a list; its key by default.                                                                                                                                         |
| `message?(message)`               | What screen readers hear for each step; `transferMessage`, in English, by default. `''` says nothing.                                                                                                |
| `autoScroll?`                     | How a drag scrolls near a scroller's edge ([`createAutoScroll`](#createautoscroll)); `false` turns it off.                                                                                           |

`move` is `{ key, from, to, index, moved }`: the picked-up item, the list
it started in and the one it went to, its place there, and every item that
moved with the list it came from.

It returns:

| Member                            | Description                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------- |
| `lists()`                         | The lists to render: the draft while an item moves, else `lists()`.                             |
| `isMoving(key)`                   | The item is picked up, by itself or with its group.                                             |
| `isDragging(key)`                 | A pointer drags the item.                                                                       |
| `targetList()`                    | The list the picked-up item is in now, or `null`.                                               |
| `itemProps(key, handlers?)`       | Each item's props: `data-moving`, `data-dragging` and its handlers. Pass its other handlers in. |
| `handleProps(key)`                | A handle's props.                                                                               |
| `listProps(list)`                 | A list's props: `data-drop-target` while the picked-up item is in it.                           |
| `grab(key)`                       | Picks an item up, as Enter does.                                                                |
| `moveTo(list, index)`             | Moves the picked-up items to `index` in `list`.                                                 |
| `drop(event?)`                    | Drops them where they are.                                                                      |
| `cancel()`                        | Puts them back.                                                                                 |
| `move(key, list, index, change?)` | Moves an item at once, like a "Move to Done" menu item. The reason is `action` by default.      |

- **Keyboard.** Enter or Space picks the focused item up; `grabKeys`
  changes which. The arrows along its list move it there, Home and End to
  the list's ends, and the arrows across move it to the next list that
  takes it, at the same place. Enter or Space drops it, whichever keys
  picked it up, Escape puts it back, and Tab or focus going anywhere else
  puts it back too. Left and Right swap in a list that runs right to left:
  the list's direction counts, not one an item has of its own.
- **Lists laid out in reverse.** With `isReversed`, for lists you show in
  reverse with `flex-direction: column-reverse` or `row-reverse`, the
  pointer and the arrows along a list follow the screen, as in
  [`createReorder`](#createreorder). The arrows across still go to the
  next list in `order()`.
- **Pointer.** A mouse or pen press that moves 3 pixels drags the item, and
  the click after is prevented. Touch drags only from a `handle`. A copy of
  the item follows the pointer above the page
  ([`bindDragPreview`](#binddragpreview)), with `data-drag-preview`, while
  the item itself shows where it would drop. The list under the pointer
  takes it, else the nearest one. Near a scroller's edge it scrolls.
  Escape lets go. While a pointer drags, the keys that would move focus,
  select or press are kept from the item, as in `createReorder`.
- **Lists that refuse.** A list `accepts()` turns down is skipped, as is
  one that doesn't take every item of a group.
- **Focus.** An item that had focus keeps it in its new list, once your
  framework rendered it there, on the handle or the button in it that had
  it, else on the item.
- **Screen readers** hear each step: "Picked up Write docs, To do, position
  2 of 5.", "Write docs, Doing, position 1 of 3.", "Dropped Write docs in
  Doing, position 1 of 3.".
- **Items that change** while one moves: once it has moved, it stays after
  the same item. If the item goes, or the list it moved to, the move ends,
  and a pointer drag of it with its copy.

```ts
// A board whose columns are a bindable in the props schema.
setup(ctx) {
  const { columns } = ctx.props;
  const transfer = createTransfer(ctx, {
    item: 'card',
    list: 'column',
    lists: () => columns.get(),
    onTransfer: (lists, change) => columns.set(lists, change),
    listLabel: (list) => names[list],
  });
  return { transfer };
},
// Render api.transfer.lists() rather than the columns prop. In connectItem():
// part === 'column'
//   ? api.transfer.listProps(key)
//   : api.transfer.itemProps(key, roving.on);
```

Keep a menu with a "Move to" item too, which calls `move()`, for users who
can't drag or don't know the keys.

### createTreeReorder

```ts
createTreeReorder(ctx, options: TreeReorderOptions): TreeReorder
```

Reordering and nesting a tree, with the keyboard or by dragging: an
outline, a sidebar of pages, folders of files. It is
[`createReorder`](#createreorder) for a tree: the rows live in a draft you
render while one moves, and the drop asks for the new rows once, with the
change reason `drag`. After UI SDK's `createTreeReorder`.

The tree is a flat list of rows in reading order, each with its level from
1, like a [tree collection](./collections.md#trees)'s `nodes`: `{ key,
level }`. An item and the rows under it are one block, and move together.
Render the rows flat, each indented by its level, and leave out the rows
inside a collapsed item, or render them `hidden`: only rows with an element
that isn't `hidden` take part.

| Option                              | Description                                                                                                                                                                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                              | The row part.                                                                                                                                                                                                                          |
| `handle?`                           | A part inside each row to drag it by. A handle drags with touch too.                                                                                                                                                                   |
| `rows()`                            | The rows now: `{ key, level }[]` in reading order.                                                                                                                                                                                     |
| `onTreeReorder(rows, change, move)` | A row dropped somewhere new: set these rows. Pass `change` on to the bindable's `set()`; cancelling it puts the row back. `move` is below.                                                                                             |
| `indent?()`                         | How far a drag goes sideways for each level, in pixels; 24.                                                                                                                                                                            |
| `maxLevel?()`                       | The deepest level a row may reach; no limit by default.                                                                                                                                                                                |
| `accepts?(key, parent)`             | Whether `parent` takes `key` as a child (`null`: the top level), like a folder that holds files while a file holds nothing. A row goes only where its parent takes it, at the nearest level that does; every row takes any by default. |
| `isDisabled?(key)`                  | A row that can't be picked up. It still moves aside for others.                                                                                                                                                                        |
| `grabKeys?()`                       | The keys that pick a row up: `['Enter', ' ']` by default. Enter and Space drop it, whichever keys picked it up.                                                                                                                        |
| `label?(key)`                       | The name screen readers hear for a row; its text by default. Pass it when a row's element holds others.                                                                                                                                |
| `message?(message)`                 | What screen readers hear for each step; `treeReorderMessage`, in English, by default. `''` says nothing.                                                                                                                               |
| `autoScroll?`                       | How a drag scrolls near a scroller's edge ([`createAutoScroll`](#createautoscroll)); `false` turns it off.                                                                                                                             |
| `hasPreview?()`                     | A pointer drags a copy of the row above the page ([`bindDragPreview`](#binddragpreview)) while the row shows where it would drop.                                                                                                      |

`move` is `{ key, parent, index }`: the picked-up item, its new parent
(`null` at the top level) and its place among the parent's children, from 0.

It returns:

| Member                              | Description                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `rows()`                            | The rows to render: the draft while a row moves, else `rows()`.                                                                 |
| `isMoving(key)`                     | The row is picked up, by itself or under the item that is.                                                                      |
| `isDragging(key)`                   | A pointer drags the row.                                                                                                        |
| `itemProps(key, handlers?)`         | Each row's props: `data-moving`, `data-dragging` and its handlers. Pass its other handlers in.                                  |
| `handleProps(key)`                  | A handle's props.                                                                                                               |
| `grab(key)`                         | Picks a row up, as Enter does.                                                                                                  |
| `place(slot, level)`                | Moves the picked-up block to `slot` among the other rows on screen, at the level nearest `level` that fits.                     |
| `drop(event?)`                      | Drops it where it is.                                                                                                           |
| `cancel()`                          | Puts it back.                                                                                                                   |
| `move(key, before, level, change?)` | Moves an item at once before the row `before` (`null`: the end), like an "Indent" menu item. The reason is `action` by default. |

- **Keyboard.** Enter or Space picks the focused row up with everything
  under it; `grabKeys` changes which. Up and Down move it between the rows
  on screen, skipping a place where it can't go. Right takes it in a
  level, under the row above, and Left out a level. Home and End move it
  to the first and last place it fits. Enter or Space drops it, whichever
  keys picked it up, Escape puts it back, and Tab or focus going anywhere
  else puts it back too.
- **Direction.** Left and Right, and a drag sideways, swap in a tree that
  runs right to left. The direction is the tree's, read from the rows'
  parent element, so a row with a `dir` of its own doesn't swap them.
- **Levels on the way.** Up and Down aim for the level the row started at,
  or the one Left and Right last gave it, so passing through a deeper
  branch doesn't keep it there.
- **Pointer.** A mouse or pen press that moves 3 pixels drags the row, and
  the click after is prevented. Touch drags only from a `handle`. Up and
  down it goes between the rows on screen, and every `indent()` sideways
  is a level. The row gets `--drag-x` and `--drag-y` as in `createReorder`
  (a tree usually applies only `--drag-y`, since its indent shows the
  level), or with `hasPreview()` a copy follows the pointer. Near a
  scroller's edge the tree scrolls. Escape lets go. While a pointer drags,
  the keys that would move focus, select or press are kept from the row,
  as in `createReorder`.
- **No adoption.** A row never takes another item's children: where the
  row below is deeper, it goes in as deep, as that row's sibling. With
  `maxLevel()`, the deepest row under it stays within the limit too, and
  with `accepts()` it goes only into the items that take it.
- **Collapsed items.** A row moves past a collapsed item together with the
  rows hidden inside it. The keys never move a row into a collapsed item,
  one whose rows are all left out, since it would leave the screen and
  take focus with it: Right on the row below one does nothing, and Up and
  Down go past it at the nearest level outside. An item with no rows under
  it can't be told from an open one, so show the row the keys move into
  it: open an item as it gains its first row. A pointer can still drop a
  row into a collapsed item.
- **Focus** goes back to the row after a render moved it, as in
  `createReorder`: to the handle or the button in it that had it, else to
  the row.
- **Screen readers** hear each step: "Picked up Notes, level 2 in Work,
  position 1 of 3.", "Notes, level 1, position 2 of 4.", "Dropped Notes at
  level 1, position 2 of 4.".
- **Rows that change** while one moves keep it under the same parent,
  after the same sibling. If the row goes, the move ends, and a pointer
  drag of it with its copy.

```ts
// An outline whose rows are a bindable in the props schema.
setup(ctx) {
  const { rows } = ctx.props;
  const tree = createTreeReorder(ctx, {
    item: 'row',
    rows: () => rows.get(),
    onTreeReorder: (next, change) => rows.set(next, change),
    maxLevel: () => 4,
  });
  return { tree };
},
// Render api.tree.rows(), each indented by its level. In connectItem():
// row → api.tree.itemProps(key, roving.on)
```

Keep "Indent", "Outdent", "Move up" and "Move down" menu items too, which
call `move()`, for users who can't drag or don't know the keys.

### createMove

```ts
createMove(ctx, options: MoveOptions): Move
```

Items the user moves in two dimensions, by dragging them or with Alt and
the arrows: cards on a board, nodes on a canvas, windows on a desktop. A
drag moves its items through a draft offset written straight to the
elements, so it renders nothing; the drop asks for every new position
once. After UI SDK's `createMove`.

| Option                           | Description                                                                                                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                           | The item part.                                                                                                                                                             |
| `handle?`                        | A part inside each item to drag it by, rather than the whole item.                                                                                                         |
| `positions()`                    | Every item's position now, by key: `{ x, y }` in your units, usually CSS pixels.                                                                                           |
| `onMove(positions, change)`      | Items moved: set these positions. Pass `change` on to the bindable's `set()`; cancelling it refuses them.                                                                  |
| `group?(key)`                    | The keys that move with `key`, like the selection; `key` alone by default. Disabled items stay, and so do keys `positions()` lacks.                                        |
| `isDisabled?(key)`               | An item the user can't move.                                                                                                                                               |
| `step?()`                        | The grid a drop or a nudge lands on, and how far Alt with an arrow moves; 1, and 0 counts as 1.                                                                            |
| `largeStep?()`                   | How far Alt with Shift and an arrow moves; ten steps.                                                                                                                      |
| `scale?()`                       | Screen pixels per unit of position, like a canvas's zoom, so a drag keeps up with the pointer; 1.                                                                          |
| `bounds?(key)`                   | The box an item stays inside: `{ minX, minY, maxX, maxY }`, like the board's size less the card's.                                                                         |
| `snap?(offset, { keys, event })` | Pulls a drag onto something near, like another item's edge: return the `{ dx, dy }` to use and the `guides` to draw. `event` is the pointer move, to read a held key from. |
| `onDraftChange?(draft)`          | Hears the draft as a drag starts, on every step, and `null` as it ends: for something outside to follow it, like another person's screen.                                  |
| `label?(key)`                    | The name screen readers hear for an item; its text by default.                                                                                                             |
| `message?(message)`              | What screen readers hear after a move, in your language; `moveMessage`, in English, by default. `''` says nothing.                                                         |
| `autoScroll?`                    | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off.                                    |

It returns:

| Member                          | Description                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `draft()`                       | What a pointer drags now: `{ keys, dx, dy, guides? }`, or `null`.                                                                         |
| `isDragging(key)`               | A pointer drags the item, by itself or with its group.                                                                                    |
| `itemProps(key, handlers?)`     | Each item's props: `data-dragging`, `--move-x` and `--move-y` while it's dragged, and its handlers. Pass the item's other handlers in.    |
| `handleProps(key)`              | A handle's props.                                                                                                                         |
| `moveBy(keys, dx, dy, change?)` | Moves items by an offset at once, and returns `false` when nothing changes or the change is cancelled. The reason is `action` by default. |
| `moveTo(key, point, change?)`   | Moves one item to a point at once.                                                                                                        |
| `cancel()`                      | Ends a drag and puts its items back.                                                                                                      |

- **Pointer.** A press that moves 3 pixels drags the item, or its group,
  and the click after is prevented. A press in a text field, or one a
  control inside the item took, is left to it. Escape puts the items back.
- **Following the pointer.** The dragged items get `--move-x` and
  `--move-y`, the draft offset in your units. Use them in your styles:
  `[data-dragging] { translate: var(--move-x) var(--move-y); }`.
- **Scrolling.** Held near a scroller's edge, a drag scrolls it, and the
  draft offset grows by how far the content around the pressed item went,
  so the items stay under the pointer.
- **Landing.** A drop or a nudge lands on the `step()` grid, inside
  `bounds()`. The draft and a nudge stay inside the bounds for the whole
  group, so nothing jumps as it drops and a group at a bound keeps its
  gaps. `moveBy()` and `moveTo()` land where they ask, each item inside its
  bounds.
- **Keyboard.** Alt with an arrow nudges the focused item's group a step,
  with Shift a large step; the plain arrows stay with your roving focus.
  Arrows are physical, as positions are. Alt with Left is also Back in
  browsers off Apple platforms.
- **Touch.** Items, or their handles, get `touch-action: none` inline
  unless they have an inline value, so a finger drags instead of
  scrolling.
- **The change** comes once per drop, with the reason `drag`, or per
  nudge, with `step`, and only when a position changed. Screen readers
  hear where the items went: "Card A moved to 120, 40.", "3 items moved to
  120, 40.".

```ts
// A board whose card positions are a bindable in the props schema.
setup(ctx) {
  const { positions } = ctx.props;
  const move = createMove(ctx, {
    item: 'card',
    positions: () => positions.get(),
    onMove: (next, change) => positions.set(next, change),
    step: () => 8,
    bounds: () => ({ minX: 0, minY: 0, maxX: 760, maxY: 560 }),
  });
  return { move };
},
// In connectItem(), with the card placed at its position in your styles:
// return api.move.itemProps(key, roving.on);
```

Boxes that also resize are [`createResize`](#createresize). Not built yet: a floating preview.

### createResize

```ts
createResize(ctx, options: ResizeOptions): Resize
```

Boxes the user resizes by handles on their edges and corners, and moves by
dragging them: a crop on an image, a window on a desktop, a widget on a
dashboard. A drag changes a draft box written straight to the element, so
it renders nothing; the drop asks for the boxes once. After UI SDK's
`createResize`.

| Option                               | Description                                                                                                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                               | The box part, an item part.                                                                                                                                      |
| `handle`                             | The handle part, an item part keyed by `handleKey()`.                                                                                                            |
| `handleKey?(key, handle)`            | A handle's key among the handle part's items; `` `${key}:${handle}` ``.                                                                                          |
| `boxes()`                            | Every box now, by key: `{ x, y, width, height }` in your units, usually CSS pixels.                                                                              |
| `onResize(boxes, change)`            | Boxes changed: set these. Pass `change` on to the bindable's `set()`; cancelling it refuses them.                                                                |
| `isDisabled?(key)`                   | A box the user can't resize or move. Code still can.                                                                                                             |
| `allowsMove?(key)`                   | Whether a press on the box, or Alt with an arrow, moves it; `true`.                                                                                              |
| `min?(key)`, `max?(key)`             | The smallest and largest `{ width, height }`; 1 by 1 at least.                                                                                                   |
| `bounds?(key)`                       | The area a box stays inside: `{ left, top, right, bottom }`, like the image under a crop.                                                                        |
| `aspect?(key)`                       | Width over height to keep, like `16 / 9`. Without one, Shift on a corner keeps the ratio the box started with.                                                   |
| `step?()`                            | The grid a drop or a key lands on, and how far an arrow moves; 1.                                                                                                |
| `largeStep?()`                       | How far Shift with an arrow, or a Page key, moves; ten steps.                                                                                                    |
| `scale?()`                           | Screen pixels per unit, like a canvas's zoom, so an edge keeps up with the pointer; 1.                                                                           |
| `snap?(box, { key, handle, event })` | Pulls a drag onto something near, like another box's edge: return the box to use and the `guides` to draw. `event` is the pointer move, to read a held key from. |
| `onDraftChange?(draft)`              | Hears the draft as a drag starts, on every step, and `null` as it ends: for something outside to follow it.                                                      |
| `label?(key)`                        | The name screen readers hear for a box; its `aria-label` or text by default.                                                                                     |
| `message?(message)`                  | What screen readers hear after a move, a drawn box or a call from code, in your language; `resizeMessage`, in English, by default. `''` says nothing.            |
| `valueText?(box, key)`               | A handle's value text, in your language; `"240 by 160"` by default.                                                                                              |
| `roleDescription?()`                 | A handle's `aria-roledescription`; `'resize handle'`.                                                                                                            |
| `autoScroll?`                        | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off.                          |

It returns:

| Member                                   | Description                                                                                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft()`                                | What a pointer drags now: `{ key, handle, box, guides? }`, or `null`.                                                                                 |
| `box(key)`                               | The box as it shows now: the draft while a pointer drags it, else its own. For a size label that follows the drag.                                    |
| `isDragging(key)`                        | A pointer drags the box, by a handle or to move it.                                                                                                   |
| `itemProps(key, handlers?)`              | A box's props: its placement, `data-dragging` with the handle a pointer drags (`move` for the box), and its handlers. Pass its other handlers in.     |
| `handleProps(key, handle)`               | A handle's props: `data-handle`, `data-dragging` while it drags, and for an edge or a corner the slider's role and values.                            |
| `resizeTo(key, box, change?)`            | Sets a box at once, inside the limits, and returns `false` when nothing changes or the change is cancelled. The reason is `action` by default.        |
| `resizeBy(key, handle, dx, dy, change?)` | Moves a handle's edges by an offset at once, inside the limits, as a key does but off the grid.                                                       |
| `draw(event, key, at, element)`          | Draws a new box under `key` from a press on empty space: call it from the surface's `pointerdown`, with the press `at` in your units and the surface. |
| `cancel()`                               | Ends a drag and puts its box back.                                                                                                                    |

Handles are `n`, `e`, `s`, `w`, `ne`, `nw`, `se` and `sw` by compass point,
and `move` for a grip that moves the box. Use as many as the design needs: a
window might have all eight, a dashboard widget only `se`.

- **Placing the box.** Each box gets `--resize-x`, `--resize-y`,
  `--resize-width` and `--resize-height` in pixels, from its box or, while
  it's dragged, from the draft. One rule places every box:
  `.box { position: absolute; left: var(--resize-x); top: var(--resize-y); width: var(--resize-width); height: var(--resize-height); }`.
- **Pointer.** A press on a handle that moves 3 pixels drags its edges, and
  one on the box moves it. Shift on a corner keeps the ratio. A press in a
  text field, or one a control inside the box took, is left to it. Escape
  puts the box back, and a box `boxes()` no longer has at the drop, like
  one another person deleted, stays gone. A drag ends a press you passed to
  `itemProps()` without pressing, as the browser's own drag does.
- **Keyboard.** Arrows on a focused handle move its edges a step, with
  Shift a large step; an edge handle answers along its own axis. On `s`,
  ArrowRight and ArrowLeft make the box larger and smaller too, and on `w`
  ArrowUp and ArrowDown do (see Screen readers). On an edge
  handle, Home and End take the box to its smallest and largest size, and
  Page Up and Page Down move the edge a large step: up and down for `n` and
  `s`, growing and shrinking for `e` and `w`. Alt with an arrow on the box
  moves it, as on [`createMove`](#createmove)'s items. Arrows are physical,
  as positions are.
- **Landing.** A drop or a key puts the edges it moved on the `step()` grid,
  then inside `min()`, `max()`, `bounds()` and `aspect()`. `resizeTo()` and
  `resizeBy()` land where they ask, inside the limits. With `aspect()`,
  `resizeTo()` keeps the size that changed more and makes the other fit
  the ratio, as a corner drag does.
- **Screen readers.** Edge and corner handles are sliders, so a screen
  reader passes the arrows on: the value is the width (the height for `n`
  and `s`), its text the size. Render each as an empty element with an
  `aria-label`, like "Bottom right corner", not a `<button>`, which can't be
  a slider. The value follows the saved box, not the draft, so a drag is
  heard once. `aria-orientation` isn't always the way an edge moves: `s` has
  none, and `w` says it is vertical. Safari turns VoiceOver's "more" into
  ArrowUp for a vertical slider and into ArrowRight for any other, which
  would make the box smaller there. A move, a drawn box and a call from code are announced: "Mail
  moved to 120, 40.", "Mail resized to 240 by 160.".
- **Touch.** Handles, and boxes that move, get `touch-action: none` inline
  unless they have an inline value. `resizeCursors` lists the cursor that
  suits each handle, for your styles.
- **Drawing.** `draw()` pulls a corner out of the press once the pointer
  moves 3 pixels, Shift keeps it square, and the drop asks for the new box
  with the reason `drag`. It leaves a press a box or a handle took, or one
  that was prevented, so the surface can call it for every press. Near a
  scroller's edge it scrolls, the surface itself included, and the box
  grows with the content. Until then it's only the draft: render it from
  `draft()`. Drawing needs a pointer, so offer another way to add a box,
  like a button that calls `resizeTo()` with a new key.
- **The change** comes once per drop, with the reason `drag`, or per key,
  with `step`, and only when a box changed.
- **The math alone.** `resizeBox(from, handle, dx, dy, limits?)` returns
  the box a handle makes when its edges move by `dx` and `dy`, inside
  `{ bounds, min, max, aspect }`, as a drag makes it, off the grid; `move`
  moves the whole box inside the bounds.

```ts
// A dashboard whose widget boxes are a bindable in the props schema.
setup(ctx) {
  const { boxes } = ctx.props;
  const resize = createResize(ctx, {
    item: 'widget',
    handle: 'handle',
    boxes: () => boxes.get(),
    onResize: (next, change) => boxes.set(next, change),
    step: () => 8,
    min: () => ({ width: 96, height: 64 }),
    bounds: () => ({ left: 0, top: 0, right: 960, bottom: 640 }),
  });
  return { resize };
},
// In connectItem(): handles are keyed `${key}:${handle}`.
// if (part === 'widget') return api.resize.itemProps(key);
// const [box, handle] = key.split(':');
// return api.resize.handleProps(box, handle);
```

### createSpans

```ts
createSpans(ctx, options: SpansOptions): Spans
```

Spans on tracks the user draws, moves and resizes: events in a week
calendar's days, bars in a Gantt chart's rows, clips on a video editor's
layers. A span is `{ id, track, start, end }`, in the tracks' own units,
like minutes from midnight. A drag changes a draft the definition renders
as it goes, since a span can move to another track; the drop asks for the
spans once. After UI SDK's `createSpans`, on the [span math](./collections.md#spans).

| Option                                  | Description                                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `track`                                 | The track part, an item part keyed by track.                                                                                                                                         |
| `item`                                  | The span part, an item part keyed by span id.                                                                                                                                        |
| `edge?`                                 | A part inside a span to resize it by, keyed by `edgeKey()`.                                                                                                                          |
| `edgeKey?(id, edge)`                    | An edge's key among the edge part's items; `` `${id}:${edge}` ``, where `edge` is `start` or `end`.                                                                                  |
| `spans()`                               | Every span now.                                                                                                                                                                      |
| `onSpansChange(spans, change, details)` | Spans changed: set these. Pass `change` on to the bindable's `set()`; cancelling it refuses them. `details` is `{ id, action }`: the span, and `draw`, `move`, `resize` or `delete`. |
| `min?()`, `max?()`                      | Where tracks start and end, in their units; 0 and 100.                                                                                                                               |
| `step?()`                               | What every start and end lands on, and how far an arrow moves; 1.                                                                                                                    |
| `minSize?()`, `maxSize?()`              | The shortest and longest a span can be; the step, and never less, and the whole track.                                                                                               |
| `axis?()`                               | The way tracks run: `y` down, like a calendar's days, or `x` across, like a Gantt chart's rows; `y`.                                                                                 |
| `tracks?()`                             | The tracks in the order the arrows across go through; the rendered tracks in document order.                                                                                         |
| `allowsOverlap?()`                      | Whether spans on one track may overlap; `true`.                                                                                                                                      |
| `allowsDelete?()`                       | Whether Delete and Backspace delete a span; `true`.                                                                                                                                  |
| `create?(span)`                         | Makes the span a press on an empty stretch draws: return it with a new `id` and anything else it needs, like a title, or `null` for none. Without it, nothing draws.                 |
| `size?()`                               | How long a span a click on a track makes; without it, a click makes none.                                                                                                            |
| `isDisabled?(span)`                     | A span the user can't change. Code still can.                                                                                                                                        |
| `label?(span)`                          | What screen readers call a span, like "Standup, Tuesday 9:00 to 9:30"; its track and range by default.                                                                               |
| `message?(message)`                     | What screen readers hear after a change, in your language; `spansMessage`, in English, by default. `''` says nothing.                                                                |
| `autoScroll?`                           | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off.                                              |

It returns:

| Member                         | Description                                                                                                                                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spans()`                      | The spans to render: the draft's while a pointer drags, else the value. Render from it, so a span shows where the drag puts it.                                                                                                   |
| `spansOn(track)`               | One track's spans, from `spans()`.                                                                                                                                                                                                |
| `draft()`                      | What a pointer is doing now: `{ id, action, edge?, spans }`, or `null`.                                                                                                                                                           |
| `action(id)`                   | What a pointer is doing to a span: `draw`, `move` or `resize`, if anything.                                                                                                                                                       |
| `trackProps(track, handlers?)` | A track's props: `data-drop-target` while a moving span is over it, and its handlers.                                                                                                                                             |
| `itemProps(id, handlers?)`     | A span's props: its placement, `data-dragging`, `data-resizing` or `data-drawing` while a pointer does that, `data-disabled`, and its handlers. Pass its other handlers in.                                                       |
| `edgeProps(id, edge)`          | An edge's props: `data-edge`, and `data-resizing` while it drags.                                                                                                                                                                 |
| `valueAt(track, x, y)`         | The value under a point on a track, on the grid: for a line that follows the pointer, or a "New event at 9:30" menu.                                                                                                              |
| `update(id, patch, change?)`   | Changes a span at once, on the grid and inside the limits, and returns `false` when nothing changes or the change is cancelled: a new `start` or `end` resizes it, both or a `track` moves it. The reason is `action` by default. |
| `remove(id, change?)`          | Deletes a span at once.                                                                                                                                                                                                           |
| `cancel()`                     | Ends a drag and puts the spans back.                                                                                                                                                                                              |

- **Placing spans.** Each span gets `--span-start` and `--span-size`,
  fractions of its track, and `--span-lane` and `--span-lanes`, which put
  spans that overlap side by side. One rule places every span in a
  calendar's day:
  `.event { position: absolute; top: calc(var(--span-start) * 100%); height: calc(var(--span-size) * 100%); left: calc(var(--span-lane) / var(--span-lanes) * 100%); width: calc(100% / var(--span-lanes)); }`.
  For tracks that run across, swap the sides.
- **Pointer.** A press on a span that moves 3 pixels moves it, along its
  track and to the track under the pointer; one on an edge resizes it; one
  on an empty stretch of a track draws a new span (`create()`). A click on
  a track makes one `size()` long. A press in a text field, or one a
  control inside the span took, is left to it. Escape puts the spans back.
- **Keyboard.** On a focused span, the arrows along its track move it a
  step, with Shift they move its end, and the arrows across move it to the
  next track. Delete and Backspace delete it. The arrows across follow the
  reading direction, and so do those along tracks that run across.
- **Landing.** Every start and end lands on the `step()` grid, inside
  `min()` and `max()`, and every size within `minSize()` and `maxSize()`.
  With `allowsOverlap()` false, a drag stops where the span would overlap
  another, and a key or a call that would does nothing.
- **Spans that change** while one is dragged keep it where the drag put it;
  if it goes, or would now overlap one, the drag ends.
- **Focus.** Make spans focusable, as buttons or with `tabindex="0"`. A
  span a key moved to another track keeps focus once your framework
  renders it there.
- **Screen readers.** Each change is announced with the span's `label()`:
  "Standup, Tuesday 9:00 to 9:30.", "Added Lunch, Monday 12:00 to 13:00.",
  "Deleted Lunch, Monday 12:00 to 13:00.".
- **Touch.** Edges get `touch-action: none` inline unless they have an
  inline value. Spans keep touch scrolling, so a finger can still scroll a
  timeline full of them; drawing and moving need a mouse or a pen there.
- **The change** comes once per drop, with the reason `drag`, per click
  that makes a span, with `press`, per key, with `step`, and per delete,
  with `clear`, and only when a span changed. Drawing needs a pointer, so
  offer another way to add a span, like a button that sets the spans with
  a new one.

```ts
// A week calendar whose events are a bindable in the props schema, in
// minutes from midnight.
setup(ctx) {
  const { events } = ctx.props;
  const spans = createSpans(ctx, {
    track: 'day',
    item: 'event',
    edge: 'edge',
    spans: () => events.get(),
    onSpansChange: (next, change) => events.set(next, change),
    min: () => 0,
    max: () => 24 * 60,
    step: () => 15,
    create: (span) => ({ ...span, id: crypto.randomUUID(), title: 'New event' }),
    label: (event) => `${event.title}, ${event.track}`,
  });
  return { spans };
},
// Render the events from api.spans.spansOn(day) with a selector. In
// connectItem(): edges are keyed `${id}:${edge}`.
// if (part === 'day') return api.spans.trackProps(key);
// if (part === 'event') return api.spans.itemProps(key);
// const [id, edge] = key.split(':');
// return api.spans.edgeProps(id, edge);
```

### createViewport

```ts
createViewport(ctx, options: ViewportOptions): Viewport
```

A viewport onto a canvas larger than the screen: a node editor, a
whiteboard, a floor plan. It pans and zooms one world part, which holds
every item, with a single transform, so items keep plain positions in
canvas units however far the view goes. The view is a bindable like any
value, written straight to the world, so panning renders nothing. After UI
SDK's `createViewport`.

| Option                       | Description                                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `surface`                    | The part that clips the canvas and takes the gestures.                                                                                                         |
| `world`                      | The part inside it that holds every item.                                                                                                                      |
| `view()`                     | The view now: `{ x, y, zoom }`, the canvas origin's offset from the surface's top left in CSS pixels, and its scale. `undefined` is `{ x: 0, y: 0, zoom: 1 }`. |
| `onViewChange(view, change)` | The view changed: set it. Pass `change` on to the bindable's `set()`; cancelling it refuses it.                                                                |
| `minZoom?()`, `maxZoom?()`   | The smallest and largest zoom; 0.1 and 4.                                                                                                                      |
| `shouldPan?(event)`          | Whether a press pans: on the surface or the world themselves by default, the empty space between items. A press an item took never pans.                       |
| `panStep?()`                 | How far an arrow pans the focused surface, in screen pixels; 40.                                                                                               |
| `revealsFocus?()`            | Whether keyboard focus on an item off screen pans to it, and a scroll the browser gives the surface does; `true`.                                              |
| `message?(zoom)`             | What screen readers hear after a zoom key, in your language; `viewportMessage`, in English ("Zoom 150%"), by default. `''` says nothing.                       |

It returns:

| Member                               | Description                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `view()`                             | The view now.                                                                                                                                    |
| `toCanvas(clientX, clientY)`         | A point on screen, like a pointer's, in canvas units: where a new node goes, or where a drop lands.                                              |
| `toScreen(point)`                    | A canvas point on screen, in client pixels: where to open a menu for a node.                                                                     |
| `rectOf(element)`                    | Where an element is on the canvas, like a port inside a node, from its box on screen.                                                            |
| `visible()`                          | The part of the canvas on the surface now: `{ left, top, right, bottom }`, for rendering only what shows.                                        |
| `isPanning()`                        | A pointer pans or pinches now.                                                                                                                   |
| `setView(view, change?)`             | Moves to a view, its zoom within bounds, and returns `false` when nothing changes or the change is cancelled. The reason is `action` by default. |
| `panBy(dx, dy, change?)`             | Pans by screen pixels.                                                                                                                           |
| `zoomTo(zoom, at?, change?)`         | Zooms to a scale, keeping the canvas point under the screen point `at` still; the surface's middle by default.                                   |
| `zoomBy(factor, at?, change?)`       | Zooms by a factor, like `1.25` in and `0.8` out.                                                                                                 |
| `fit(rect, { padding?, maxZoom? }?)` | Shows a canvas box whole, in the middle of the room `padding` leaves (32 px), zooming in no further than `maxZoom` (1): "Zoom to fit".           |
| `reveal(rect, { padding? }?)`        | Pans the least that brings a canvas box into view, with `padding` (24 px) around it.                                                             |
| `surfaceProps(handlers?)`            | The surface's props: `data-panning` while it pans or Space is held, for a grab cursor, and its handlers.                                         |
| `worldProps()`                       | The world's props: its `transform`, `transform-origin` and `--canvas-zoom`.                                                                      |
| `cancel()`                           | Ends a pan or a pinch where it is.                                                                                                               |

`padding` is one number for every side, or one per side, like
`{ bottom: 64 }` above a toolbar.

- **Markup.** The surface clips: give it `position: relative` and
  `overflow: hidden`, and `tabindex="0"` for the keys. The world sits at its
  top left (`position: absolute; left: 0; top: 0`) and holds the items, each
  placed in canvas units. `--canvas-zoom` is the scale, for a border that
  stays 1 px: `border-width: calc(1px / var(--canvas-zoom))`.
- **Wheel.** The wheel and a trackpad's two-finger scroll pan, Shift with a
  wheel pans across, and Ctrl or ⌘ with the wheel zooms at the pointer, as
  a trackpad pinch does, which browsers send as Ctrl with the wheel. A
  wheel over a box inside that can still scroll that way scrolls it, and
  the canvas pans once it reaches its end.
- **Pointer.** A press on empty space that moves 3 pixels pans, and the
  click after is prevented, so a click on the surface is a press that
  stayed put. A second finger pinches about the fingers' middle. The middle
  button, or a press while Space is held, pans from anywhere, on an item
  too: the press is prevented before the items hear it, so
  [`createMove`](#createmove), [`createResize`](#createresize) and
  [`createSpans`](#createspans) leave it. Space counts while focus is on
  nothing it presses or types into.
- **Keyboard.** `+` and `-` zoom at the middle and `0` goes back to 100%,
  and screen readers hear the zoom asked for. The arrows pan while the surface
  itself has focus, five times as far with Shift. Keys typed into a field,
  and keys with Ctrl or ⌘ (the browser's own zoom), are left alone.
- **Focus.** Keyboard focus that moves to an item off screen pans the least
  to show it. Focus a press moves stays put, so an item pressed at the edge
  doesn't slide out from under the pointer. A scroll the browser gives the
  surface, as focus and `scrollIntoView()` do even with `overflow: hidden`,
  turns into a pan once it ends, so nothing jumps and a smooth scroll runs
  its course. With `revealsFocus()` false, it only goes back, so focus
  pans nothing.
- **Touch.** The surface gets `touch-action: none` inline unless it has an
  inline value, so fingers pan and pinch the canvas, not the page.
- **The change** comes on every step of a pan, with the reason `drag`
  (a pinch too), per wheel turn and per scroll the browser gave, with
  `scroll`, per key, with `step`, and per reveal, with `focus`, and only
  when the view changed.
- **With the other interactions.** Pass the zoom to
  [`createMove`](#createmove)'s and [`createResize`](#createresize)'s
  `scale()`, so a dragged node keeps up with the pointer, and turn presses
  into canvas points with `toCanvas()`.

```ts
// A node editor whose view is a bindable in the props schema.
setup(ctx) {
  const { view, positions } = ctx.props;
  const viewport = createViewport(ctx, {
    surface: 'surface',
    world: 'world',
    view: () => view.get(),
    onViewChange: (next, change) => view.set(next, change),
    minZoom: () => 0.25,
    maxZoom: () => 2,
  });
  const move = createMove(ctx, {
    item: 'node',
    positions: () => positions.get(),
    onMove: (next, change) => positions.set(next, change),
    scale: () => viewport.view().zoom,
  });
  return { viewport, move };
},
connect: ({ api }) => ({
  surface: api.viewport.surfaceProps(),
  world: api.viewport.worldProps(),
}),
```

### createConnect

```ts
createConnect(ctx, options: ConnectOptions): Connect
```

Connections the user draws from one port to another: wiring nodes in an
editor, linking cards on a board, joining steps of a flow. A pointer drags
a loose line out of a port, and its end snaps onto the nearest port that
can take it; letting go there connects. The keyboard starts at a port, the
arrows go through the ports that can take it, and Enter connects. After UI
SDK's `createConnect`.

| Option                        | Description                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `port`                        | The port part, an item part keyed by port.                                                                                                       |
| `onConnect(from, to, change)` | Make the connection, like adding an edge to a bindable, passing `change` on to its `set()`. Cancelling it says the connection didn't go through. |
| `canConnect?(from, to)`       | Whether `from` can connect to `to`: an output to another node's input, once. Any other port by default.                                          |
| `point?(clientX, clientY)`    | A point on screen in your units, like [`createViewport`](#createviewport)'s `toCanvas`; client pixels by default.                                |
| `radius?()`                   | How near, in screen pixels, the pointer comes to a port to snap onto it; 28.                                                                     |
| `label?(port)`                | What screen readers call a port, like "Resize, output"; its `aria-label`, text or key by default.                                                |
| `message?(message)`           | What screen readers hear at each step, in your language; `connectMessage`, in English, by default. `''` says nothing.                            |
| `onDraftChange?(draft)`       | Hears the draft on every change, and `null` as it ends: to draw the loose line straight into an SVG path, with no render.                        |

It returns:

| Member                       | Description                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `draft()`                    | The connection being drawn: `{ from, to, x, y, isKeyboard }`, where `to` is the port it would land on and `x`, `y` its loose end, or `null`.                             |
| `isActive()`                 | A connection is being drawn.                                                                                                                                             |
| `role(port)`                 | A port's part in it: `source`, `target`, `candidate`, or `undefined`.                                                                                                    |
| `start(from)`                | Starts a connection from a port with the keyboard, and returns whether it started: some port has to take it.                                                             |
| `target(to)`                 | Points the connection at a port, or at none (`null`).                                                                                                                    |
| `commit(change?)`            | Makes the connection the draft points at, and ends it. The reason is `action` by default.                                                                                |
| `cancel()`                   | Lets go of the connection without making it.                                                                                                                             |
| `keydown(event)`             | While the keyboard draws a connection, takes the arrows, Enter, Space, Escape and Tab. Call it from the focused element's `keydown`; it returns whether it took the key. |
| `portProps(port, handlers?)` | A port's props: `data-connect` and its handlers.                                                                                                                         |

- **Pointer.** A press on a port that moves drags a loose line out of it.
  Within `radius()` of a port that can take it, the loose end snaps onto
  that port; letting go there connects, with the reason `drag`. Letting go
  elsewhere, or Escape, draws nothing, and so does letting go once either
  port has left the page, like one deleted with its node. The press is
  prevented, so a node's own drag ([`createMove`](#createmove)) leaves it.
- **Keyboard.** Ports are small dots, often `aria-hidden`, so the keyboard
  works from the node that has focus: give it a key that calls `start()`,
  like C for "connect", and pass its keys to `keydown()` first. The arrows
  go to the nearest port that can take the connection that way, Enter or
  Space connects, with the reason `option`, and Escape or Tab lets go.
  A port that left the page since is passed over: Enter connects nothing
  to it, and the arrows go on from the start. Focus stays on the node. A
  press anywhere lets go too.
- **Screen readers** hear every keyboard step: "Connecting from A out.
  Arrows choose a port, Enter connects, Escape cancels.", "To B in.",
  "Connected A out to B in.", "Canceled.". A pointer's connection is
  announced once it's made.
- **Styling ports.** While a connection is drawn, each port carries
  `data-connect`: `source` where it starts, `target` where it would land,
  and `candidate` on every other port that can take it, so styles show
  where it can go.
- **Drawing the line.** Draw it from the `from` port to the draft's `x`
  and `y`, in `point()`'s units. Render it from `draft()` with a selector,
  or write it in `onDraftChange()` to skip the render.
- **Touch.** Ports get `touch-action: none` inline unless they have an
  inline value, so a finger draws instead of scrolling.

```ts
// A flow whose edges are a bindable in the props schema, on a canvas.
setup(ctx) {
  const { edges } = ctx.props;
  const viewport = createViewport(ctx, { /* … */ });
  const connect = createConnect(ctx, {
    port: 'port',
    canConnect: (from, to) =>
      from.endsWith(':out') &&
      to.endsWith(':in') &&
      !edges.get().some((edge) => edge.from === from && edge.to === to),
    onConnect: (from, to, change) =>
      edges.set([...edges.get(), { from, to }], change),
    point: viewport.toCanvas,
  });
  return {
    viewport,
    connect,
    // On each node's keydown: C starts from its output.
    nodeKeydown(event: KeyboardEvent, node: string) {
      if (connect.keydown(event)) return;
      if (event.key === 'c' && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        connect.start(`${node}:out`);
      }
    },
  };
},
// In connectItem():
// if (part === 'port') return api.connect.portProps(key);
// if (part === 'node') return { attrs: {}, on: { keydown: (event) => api.nodeKeydown(event, key) } };
```

### createArea

```ts
createArea(ctx, options: AreaOptions): Area
```

A value in two dimensions picked on a surface: a color's saturation and
brightness, a crop's focal point, an XY pad. A press moves the thumb under
the pointer and a drag follows; the arrow keys step each axis. After UI
SDK's `createArea`, with React Aria's `useColorArea` for what screen
readers get.

Its parts are the area, a thumb inside it, and two
`<input type="range">`, one per axis, inside the thumb. The inputs take
focus and the keys, and screen readers read them; they lie invisibly over
the thumb.

| Option                        | Description                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `area`                        | The surface part a press picks a point on.                                                                                                                                                                                                                                                                                                                                |
| `xInput`, `yInput`            | The range input parts for the x and the y axis.                                                                                                                                                                                                                                                                                                                           |
| `value()`                     | The value now: `{ x, y }`.                                                                                                                                                                                                                                                                                                                                                |
| `onChange(value, change)`     | Set this value. A press and a drag put both axes on their steps; a key or a swipe only its own, and the other stays exactly as it was. Inputs that a person moved before the page's scripts started come as one change with the reason `input` and no event, also where both moved. Pass `change` on to the bindable's `set()`; cancelling it refuses it.                 |
| `onCommit?(value, change)`    | The value a press, a drag, held keys or a swipe ended on, when it changed, as Slider's `valueCommit`.                                                                                                                                                                                                                                                                     |
| `onStart?(change)`            | A press or a held key begins, before its first change, also when it then changes nothing. A swipe has no start and no end.                                                                                                                                                                                                                                                |
| `onEnd?(change, isTakenBack)` | It ended, once for each start: let go, or cut short by the browser canceling the pointer, by disabling or by a stop. `isTakenBack` after Escape or a window that lost focus: the value is yours to put back. With `onEnd`, `onChange` comes for every request, also one that leaves both numbers as they are, for a value that is more than two numbers, such as a color. |
| `x?()`, `y?()`                | Each axis's `{ min, max, step, label }`: 0, 1, 0.01, and `X` or `Y`. x runs with the reading direction, y bottom to top.                                                                                                                                                                                                                                                  |
| `valueText?(value, axis)`     | What screen readers hear for one axis, like "Saturation 40%"; the axis's label and percentage by default.                                                                                                                                                                                                                                                                 |
| `roleDescription?()`          | What screen readers call the inputs; "2D slider" by default.                                                                                                                                                                                                                                                                                                              |
| `isDisabled?()`               | The value can't change. A drag in progress ends.                                                                                                                                                                                                                                                                                                                          |
| `isReadOnly?()`               | The same, but the inputs take focus and are read, with `aria-readonly`.                                                                                                                                                                                                                                                                                                   |

It returns:

| Member                | Description                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `areaProps()`         | The area's props: `role="group"`, `data-dragging`, `data-disabled`, `data-readonly`, `--area-x`, `--area-y` and its press handlers.      |
| `thumbProps()`        | The thumb's props: `data-dragging`, `data-disabled`, `data-readonly`, `--area-x` and `--area-y`.                                         |
| `inputProps(axis)`    | An input's props: its range, value, value text and keys.                                                                                 |
| `isDragging()`        | A pointer or held keys are changing the value.                                                                                           |
| `fractions()`         | Where the value sits, from 0 to 1 on each axis, y from the bottom: for a gradient.                                                       |
| `set(value, change?)` | Sets the value at once, snapped, and returns `false` when nothing changes or the change is cancelled. The reason is `action` by default. |

- **Position.** `--area-x` is the thumb's place from the inline start and
  `--area-y` from the top, as percentages: position the thumb with
  `inset-inline-start: var(--area-x); top: var(--area-y)`.
- **Pointer.** A press on the area moves the thumb under it (the reason is
  `press`) and focuses an input; a drag follows (`drag`); Escape and the
  window losing focus put the value back exactly as it was, even one off
  the step grid, without a commit. The browser canceling the pointer (a
  touch that turns into a scroll, a system gesture) and stopping the
  instance mid-press end it as a release would, committing what it
  reached. The area gets
  `touch-action: none`, so a finger drags rather than scrolls.
- **Keyboard.** The arrows step an axis, Shift ten steps; Page Up and Page
  Down step y by a tenth of its range; Home and End take x to its ends. The
  other axis stays exactly where it is.
  Left and Right swap right to left. The reason is `step`.
- **Screen readers.** Only the input last used is a Tab stop, and the other
  is hidden, so one "2D slider" is listed; each says its own axis, then the
  other ("Saturation 40%, Brightness 70%"). Up and Down move focus to the
  y input, so its value is the one read, and after a key or a swipe both
  inputs show, each saying only its own axis. On iOS and Android both stay reachable,
  and a swipe up or down on one sets it (`input`) and commits it at once,
  or for a controlled value once you pass the new value back.
- **While you haven't answered a change,** it still counts for a second: moving one axis
  leaves the other where it was asked to go, and Escape goes back to it. So a value
  you refuse in silence can be asked for again in that second: cancel the change to refuse
  it at once. With `onEnd` the value is yours, and none of this applies.
- **In a form** its inputs show the value again after a reset, and the browser
  puts nothing back in them after Back. Resetting the value is yours.
- **Labels** are yours: put `aria-label` or `aria-labelledby` on the area
  and on each input.

```ts
// A saturation and brightness picker, the color a bindable.
setup(ctx) {
  const { color } = ctx.props;
  const area = createArea(ctx, {
    area: 'area',
    xInput: 'saturation',
    yInput: 'brightness',
    value: () => ({ x: color.get().s, y: color.get().b }),
    onChange: ({ x, y }, change) =>
      color.set({ ...color.get(), s: x, b: y }, change),
    x: () => ({ min: 0, max: 100, step: 1, label: 'Saturation' }),
    y: () => ({ min: 0, max: 100, step: 1, label: 'Brightness' }),
  });
  return { area };
},
connect: ({ api }) => ({
  area: api.area.areaProps(),
  thumb: api.area.thumbProps(),
  saturation: api.area.inputProps('x'),
  brightness: api.area.inputProps('y'),
}),
```

### createSwipeActions

```ts
createSwipeActions(ctx, options: SwipeActionsOptions): SwipeActions
```

Buttons behind a list's rows, as mail apps have: archive and delete in an
inbox, clear on a notification. People swipe a row aside with a finger,
mouse or pen to show them, or keep going to run one at once; the arrow keys
open them from the keyboard. After UI SDK's `createSwipeActions`.

Each row holds the `content` that moves, and the actions under it on one
side or both. The `start` actions sit at the row's start (the left in
English) and show when the row swipes toward its end; the `end` actions
the other way.

| Option                           | Description                                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `row`                            | The row part: what a press swipes and the keys go to.                                                                                                                                                                                                        |
| `content`                        | The part inside each row that moves aside.                                                                                                                                                                                                                   |
| `startActions?`, `endActions?`   | The parts holding a row's actions at its start and its end, under the content.                                                                                                                                                                               |
| `isDisabled?(key)`               | A row that can't be swiped or opened. One disabled during a swipe closes as the pointer lets go.                                                                                                                                                             |
| `onFullSwipe?(key, side, event)` | Runs a side's action when a swipe goes past `fullSwipe()`, like archiving. Return `false` to refuse: the row settles instead.                                                                                                                                |
| `fullSwipe?()`                   | How far across the row a full swipe goes, as a share of its width; 0.6.                                                                                                                                                                                      |
| `spring?(content)`               | Makes the spring that settles a row, as `(content) => createSpring(content, { response: 0.35, dampingRatio: 0.85 })` from [`@uniaria/core/motion`](./motion.md#createspring): the row goes on at the speed it was let go with, and can be caught on its way. |
| `onOpenChange?(open, change)`    | Hears the open row change, `{ key, side }` or `null`, with why: `drag`, `navigation`, `escape`, `outside`, `press`, `action`.                                                                                                                                |

It returns:

| Member                             | Description                                                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `open()`                           | The open row, `{ key, side }`, or `null`.                                                                              |
| `draft()`                          | The row a pointer swipes: `{ key, x, side, isFull }`, or `null`.                                                       |
| `offset(key)`                      | How far a row has moved, in pixels, positive to the right.                                                             |
| `rowProps(key, handlers?)`         | A row's handlers. Pass its other handlers in, so a key or a tap the row takes doesn't reach them.                      |
| `contentProps(key)`                | `--swipe-x`, `data-swipe` (the side that shows), `data-swiping` while a pointer moves it, and `data-full`.             |
| `actionsProps(key, side)`          | `data-side`, and `inert` until that side opens, so Tab and screen readers skip buttons nobody sees.                    |
| `show(key, side, { shouldFocus })` | Opens a row's side, closing any other row. Returns `false` for a disabled row or a side without actions.               |
| `close({ shouldFocus })`           | Closes the open row. Returns `false` when none was open. With `shouldFocus`, focus goes back to the row, as on Escape. |
| `cancel()`                         | Ends a swipe and puts the row back.                                                                                    |

- **Swiping.** A press that moves 8 pixels across, more than up or down,
  swipes the row; one that moves up or down first stays a scroll. Rows get
  `touch-action: pan-y` inline unless they have an inline value, so a
  finger swipes across while the list scrolls. The click after a swipe is
  prevented, and a swipe ends a press you passed to `rowProps()` without
  pressing, as the browser's own drag does.
- **Settling.** A release past half the actions' width leaves them open; a
  quick flick opens or closes them whichever way it went. Past its actions
  a row resists, or with `onFullSwipe` moves on toward a full swipe, and
  the content gets `data-full` while letting go would run it. Escape puts
  the row back as it was.
- **One row at a time.** Opening a row closes the one before. A press
  outside the open row closes it, and so does a tap on its content: that
  tap's click reaches no handler you passed to `rowProps()`.
- **Keyboard.** Left and Right open the actions on the side the row would
  swipe toward and focus the first; then they move between the actions,
  and the arrow toward the content, from the action beside it, closes
  them. Escape closes them and puts focus back on the row. Arrows swap in
  a right-to-left row, and a key with a modifier, or toward a side with no
  actions, passes on: Up and Down stay yours, for roving focus.
- **Code.** When an action removes a row, call `close()` too, so `open()`
  doesn't name a row that's gone.

```ts
setup(ctx) {
  const swipe = createSwipeActions(ctx, {
    row: 'row',
    content: 'content',
    startActions: 'archive',
    endActions: 'delete',
    onFullSwipe: (key, side) => {
      ctx.emit(side === 'start' ? 'archive' : 'remove', key);
    },
  });
  return { swipe };
},
// In connectItem():
// row → api.swipe.rowProps(key, roving.on)
// content → api.swipe.contentProps(key)
// archive → api.swipe.actionsProps(key, 'start')
// delete → api.swipe.actionsProps(key, 'end')
```

```css
[data-element='Row'] {
  position: relative;
  overflow: hidden;
}
[data-element='Content'] {
  position: relative;
  z-index: 1;
  background: Canvas;
  translate: var(--swipe-x, 0px);
  transition: translate 0.2s;
}
[data-element='Content'][data-swiping] {
  transition: none;
}
[data-element='Archive'],
[data-element='Delete'] {
  position: absolute;
  inset-block: 0;
  display: flex;
}
[data-element='Archive'] {
  inset-inline-start: 0;
}
[data-element='Delete'] {
  inset-inline-end: 0;
}
```

With `spring`, leave the `transition` out: the spring moves `translate`, and
hands it back to `--swipe-x` once the row is there. Without one, the
transition settles the row from standstill.

Give every swipe another way in: the arrow keys reach the actions, and a
menu or a button on the row can run them too.

### createLasso

```ts
createLasso(ctx, options: LassoOptions): Lasso
```

Drawing a rectangle on empty space selects every item it touches, as on a
desktop or a design canvas. It is built on [`createDrag`](#createdrag).

| Option                  | Description                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `surface`               | The part the rectangle is drawn on. Give it a position, such as `relative`.                                                             |
| `item`                  | The item part the rectangle selects.                                                                                                    |
| `keys()`                | The keys of the rendered items.                                                                                                         |
| `selectedKeys()`        | The selection now, which Shift adds to.                                                                                                 |
| `onSelect(keys, event)` | The pointer lifted: select these keys.                                                                                                  |
| `isSelectable?(key)`    | An item the rectangle can select; every item by default.                                                                                |
| `isDisabled?()`         | No rectangle starts, and one being drawn lets go.                                                                                       |
| `shouldStart?(event)`   | Whether a press may start one; by default, a press on the surface itself.                                                               |
| `message?(count)`       | What screen readers hear when it selects, such as "3 items selected"; nothing by default.                                               |
| `autoScroll?`           | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off. |

It returns `isDrawing()`, `rect()` (in the surface's content coordinates),
`isTouched(key)`, `style()` for the rectangle's part, `handlers` for the
surface (`mergeHandlers()`), and `cancel()`.

- **Start.** A mouse or pen press on empty space that moves 3 pixels.
  Touch is left out, so a finger still scrolls the surface.
- **Adding.** Shift, or Command on Apple platforms and Ctrl elsewhere, adds
  to the selection the rectangle started with. Otherwise it replaces it.
- **While drawing,** `isTouched(key)` says which items it would select, so
  you mark them (`data-lasso`, say), and `style()` places and sizes the
  rectangle's part, hidden while none is drawn. The surface may scroll
  while drawing: items stay where they are, and the rectangle follows.
  Held near the edge of the surface, or of the page, the rectangle scrolls
  it and grows with it.
- **End.** The selection changes once, when the pointer lifts, and the
  click after is prevented. Escape lets go without selecting.
- **Items that go away.** A key the rectangle touched stays touched, and
  reaches `onSelect`, even when its item is removed while drawing: a
  removed item can't be told apart from a row a virtual list stopped
  rendering. When items can go away mid-drag, keep only your items' keys in
  `onSelect`.

```ts
setup(ctx) {
  const lasso = createLasso(ctx, {
    surface: 'board',
    item: 'card',
    keys: () => ctx.props.items.get().map((item) => item.id),
    selectedKeys: () => ctx.props.selectedKeys.get(),
    onSelect: (keys, event) =>
      ctx.props.selectedKeys.set(keys, changeOf('option', event)),
  });
  return { lasso };
},
// In connect(): the board gets on: api.lasso.handlers, the rectangle's part
// style: api.lasso.style(), and each card in connectItem()
// attrs: { 'data-lasso': api.lasso.isTouched(key) ? '' : undefined }.
```

A rectangle is a pointer's shortcut: keep a keyboard way to select several
items, such as Shift with the arrow keys.

### createCellRange

```ts
createCellRange(ctx, options: CellRangeOptions): CellRangeSelection
```

Selecting a rectangle of cells in a grid, as a spreadsheet does. It works
beside the [roving focus](#createrovingfocus) that keeps the active cell,
and reads the grid as [`gridMove`](./collections.md#grids) does. The math
is the [cell range helpers](./collections.md#cell-ranges).

| Option                    | Description                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `item`                    | The cell part.                                                                                                                          |
| `layout()`                | The grid's `keys`, row by row, and its `columns`.                                                                                       |
| `active()`                | The active cell, which keeps focus: the roving focus's `tabStop()`.                                                                     |
| `value()`                 | The range now, `{ anchor, end }`, or `null` for the active cell alone.                                                                  |
| `onChange(value, change)` | Asks for a new range. Pass `change` on to the bindable's `set()`; cancelling it refuses it.                                             |
| `isDisabled?()`           | No range changes, and a paint in progress stops.                                                                                        |
| `reveal?(key)`            | Shows a cell the keyboard grew the range to; scrolls it into view by default.                                                           |
| `message?(range)`         | What screen readers hear after the keyboard changes the range; `cellRangeMessage`, in English, by default.                              |
| `autoScroll?`             | How a drag scrolls near a scroller's edge: [`createAutoScroll`](#createautoscroll)'s `edge`, `speed` and `inset`. `false` turns it off. |

It returns `range()` (the [`CellRange`](./collections.md#cell-ranges), or
`null`), `includes(key)`, `isPainting()`, `rootProps()` for the grid's
`aria-multiselectable`, `cellProps(key, handlers?)`, `select(value,
change?)`, `selectAll()`, `selectRows(from, to?)` and `selectColumns(from,
to?)` (counted from 0), and `text(read)`.

- **Keyboard.** Shift with an arrow grows the range from the active cell
  one cell, and with Ctrl or Command to the grid's edge. Shift with Home or
  End reaches the row's ends, and with Ctrl or Command the grid's corners.
  Shift+Space takes the range's rows, Ctrl+Space its columns, and Ctrl+A
  or Command+A every cell. Escape goes back to the active cell. Focus stays
  on the active cell, as in a spreadsheet, and Left and Right swap right to
  left.
- **Moving.** A key your roving focus handles, such as an arrow alone,
  moves the active cell and drops the range.
- **Pointer.** A mouse or pen press drops the range, and dragging from it
  paints a range to the cell under the pointer. Shift with a press
  stretches the range from the active cell, which keeps focus. Touch only
  focuses, so a finger scrolls the grid. Held near the grid's edge, a
  paint scrolls it and reaches the cells that come into view.
- **Cells** get `aria-selected`, `data-selected` and `data-range-edge`
  (`"top left"` and so on), to outline the range with
  `[data-range-edge~="top"]`. Only the cells whose state changed are
  written again.
- **Screen readers** hear a range the keyboard changed, such as "2 rows by
  3 columns selected", since they read only the active cell.
- **The change** reports the reason `navigation` for a key, `press` for a
  press, `drag` for a paint and `action` for a call from code.
- **Copying.** `text(read)` reads the range, or the active cell, as
  spreadsheets copy cells: tabs between cells and newlines between rows.

`cellProps(key, handlers)` takes the cell's other handlers (its roving
focus, its press) and returns them merged with its own. Use what it returns
in their place: a key the range takes doesn't reach them, and a paint ends
a press without pressing.

```ts
// A sheet whose range is a bindable in the props schema.
setup(ctx) {
  const layout = () => ({ keys: ctx.props.cells.get(), columns: 5 });
  const roving = createRovingFocus(ctx, {
    collection,
    element,
    move: (key, event) => gridMove(layout(), key, event),
  });
  const range = createCellRange(ctx, {
    item: 'cell',
    layout,
    active: () => roving.tabStop(),
    value: () => ctx.props.range.get(),
    onChange: (value, change) => ctx.props.range.set(value, change),
  });
  return { roving, range };
},
// The grid's root gets api.range.rootProps(), and a `copy` handler:
// event.clipboardData.setData('text/plain', api.range.text(textOf));
// event.preventDefault();
// In connectItem():
// const roving = api.roving.itemProps(key);
// const { attrs, on } = api.range.cellProps(key, roving.on);
// return { attrs: { ...roving.attrs, ...attrs, role: 'gridcell' }, on };
```

A short last row is part of every cell, whole rows and whole columns: their
range runs from the top right corner to the bottom left one, so Shift with
an arrow then moves the bottom left corner.

Not built yet: ranges over rows that aren't rendered: the layout is the rendered grid.

### createAutoScroll

```ts
createAutoScroll(options?: AutoScrollOptions): AutoScroll
```

Scrolling while a pointer drags near an edge, so a drag reaches what's out
of view: a row past the bottom of a long list, a column off the side of a
board. `createReorder`, `createMove`, `createLasso` and `createCellRange`
use it (their `autoScroll` option); call it yourself for a drag of your
own. After UI SDK's `createAutoScroll`.

| Option               | Description                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `edge?`              | How far in from an edge scrolling starts, in px; 48.                                                                                                                           |
| `speed?`             | The fastest it scrolls, in px a frame, with the pointer at the edge; 18.                                                                                                       |
| `inset?(scroller)`   | How much of a scroller other content covers, like a sticky header: a number, or `{ top, right, bottom, left }`. The edge starts past it.                                       |
| `document?`          | The document the pointer is in; the global one by default.                                                                                                                     |
| `ignore?()`          | An element under the pointer to look past, like a dragged copy.                                                                                                                |
| `onScroll?(details)` | Runs after each frame that scrolled, and after any other scroll around the pointer, with `scrolled`: how far each scroller went since the drag began, as `{ scroller, x, y }`. |

It returns `update(x, y)`, which you call with the pointer's viewport
position on every move, and `stop()`, as the drag ends.

- **Edges.** Within `edge` of a scroller's edge it scrolls, the faster the
  closer. A band is never wider than a third of its scroller, so a short
  list keeps a calm middle.
- **Which scroller.** The one under the pointer, the innermost first, each
  axis on its own, then the page, up and down only. One that can't go
  further hands over to the next one out.
- **Past the edge.** A pointer that leaves a scroller past its edge, in
  line with it (above a list, outside the window), keeps scrolling it at
  full speed.
- **Holding still.** It scrolls every frame while the pointer rests near
  an edge. `scrolledAround(element, scrolled)` sums how far the scrollers
  around an element went, to move a dragged item along with its content.
- **Any scroll.** A scroll it didn't do, of the page or of an element that
  was under the pointer at the first `update()` (the wheel, the keyboard, a
  script), runs `onScroll` the same way, so content that moves under a
  pointer at rest is followed whoever scrolled it.
- **The end stays put.** A scroller goes no further than the end it had
  when the drag began scrolling it. A dragged item translated to stay under
  the pointer adds to the scroll area as the content scrolls, which would
  otherwise push the end away every frame. Content a scroller gains during
  a drag, such as more rows loaded at the bottom, is reached by the next
  drag.

```ts
// A drag of your own: scroll near the edges, and find the target again
// under a pointer that rests while the content moves.
const scroll = createAutoScroll({
  document: element.ownerDocument,
  onScroll: () => ctx.batch(() => retarget(last.x, last.y)),
});
// On each pointer move: scroll.update(event.clientX, event.clientY).
// As the drag ends: scroll.stop().
```

### bindDragPreview

```ts
bindDragPreview(element, from: { x, y }): DragPreview
```

A copy of a dragged element that follows the pointer above everything
else, for a drag of your own. `createReorder` uses it with `hasPreview`.
The element stays in the page, where it would land, so your framework
keeps rendering it. After UI SDK's `bindDragPreview`.

It returns `element` (the copy, for styles a drag sets as it goes),
`move(x, y)` with the pointer's viewport position, which moves the copy as
far as the pointer went from `from`, and `remove()`.

- **The copy** sits in the top layer where the browser has the Popover
  API, else fixed at the highest `z-index`. It starts at the element's
  place and size, and keeps the styles it would lose away from its
  ancestors: font, color, wrapping, a list item's marker, padding, border
  and background. Style it with `[data-drag-preview]`, such as a shadow.
- **Nothing reacts to it.** It is hidden from screen readers and from hit
  testing, has no ids, and leaves radio groups, named `<details>` and the
  forms its fields name with a `form` attribute.
  UniAria elements inside it, like a `<uni-checkbox>` in a row, become
  plain elements with the same attributes and children, so no copy joins
  a group or a form. Other custom elements, like another library's icon,
  stay as they are and render in the copy as they do in the page.
- **Shadow roots.** A copy of an element in a shadow root goes into that
  root, so its styles still apply.

```ts
const preview = bindDragPreview(element, {
  x: event.clientX,
  y: event.clientY,
});
// On each pointer move: preview.move(event.clientX, event.clientY).
// As the drag ends: preview.remove().
```

### createHover

```ts
createHover(ctx, { part, isDisabled() }): Hover
```

Returns `{ isHovered(), handlers, handlersFor(part) }`. `part` is a part's
name, or a function naming the hoverable part now, as Button's frame while
one is rendered and its root otherwise; `handlersFor(part)` gives each part
it may name handlers that act only while it names that one, to bind on
every render (React binds only the events present at the first). Hover
starts for mouse and pen only
(touch has no hover), ignores the mouse events iOS emulates after a tap and
never starts while disabled. It ends on `pointerleave`, when the part
becomes disabled or the instance stops, and when the pointer is over
something outside the part without a `pointerleave` first (a part removed or
shrunk under it). A touch, on the part or elsewhere, ends it too while the mouse
still rests there, until that mouse moves on.

### createItemHover

```ts
createItemHover(ctx, options: ItemHoverOptions): ItemHover
```

`createHover` for the [items](#items) of a collection, one item at a time.

| Option             | Description                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `part`             | The item part hovered.                                                                                                      |
| `element?(key)`    | An item's element, when it isn't `part`'s.                                                                                  |
| `isDisabled?(key)` | Whether an item takes no hover. One that becomes disabled loses it.                                                         |
| `presses?`         | Presses that keep hover off the other items while they last, such as `[press]`: a pointer held on one item hovers no other. |

It returns `hoveredKey()`, `itemProps(key)` (the handlers and
`data-hovered`) and `handlers`. `canHover(key, event)` says whether a pointer
event may hover an item, and `setHovered(key)` hovers one, or none with
`null`, for a list with rules of its own, such as a menu's
[safe area](#createsafearea).

A touch elsewhere ends the hover of an item that a mouse rests on. The mouse's next
move on the item hovers it again.

### createSafeArea

```ts
createSafeArea(options?: { restTimeout?: number }): SafeArea
```

The safe area a pointer crosses on its way from a trigger to the popup it
opened, as from a submenu's item to the submenu, after UI SDK's. While the
pointer moves inside the triangle from where it left the trigger to the
popup's near edge, and keeps getting closer to that edge, the items it
crosses should take no hover, until it rests for `restTimeout` (300 ms). It
changes no `pointer-events`.

| Method                       | Description                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start(point, popup, axis?)` | Starts it as the pointer leaves the trigger, at `point` (`{ x, y }`, its last place there). `axis` is `'x'` for a popup beside the trigger, `'y'` for one above or below. |
| `contains(point, onRest)`    | Whether to hold back a hover at `point`. Each one held back restarts the rest; `onRest` runs if the pointer stays put, and ends the area.                                 |
| `stop()`, `isActive()`       | Ends it; whether it is started and not ended by a rest.                                                                                                                   |

Ask `contains()` before an item takes a hover, and take it in `onRest`. Menu
starts the area on `pointerleave` from its open submenu's item.

### createFocus

```ts
createFocus(ctx, part, options?: { isTextInput?(): boolean, onChange?(isFocused, hasStopped) }): Focus
```

Returns `{ isFocused(), isFocusVisible(), handlers }` for focus on the part
itself (not its descendants). Focus is visible when the last input was a
keyboard or assistive technology; a key pressed after a click makes it
visible, except typing in a text field. `isTextInput()` marks a part that is
a text field without looking like one.

`onChange` is called as focus comes in or leaves, as that of
[`createFocusWithin()`](#createfocuswithin): also once the component has
stopped, because its element was moved or removed with focus.

```ts
createFocus(ctx, 'input', {
  onChange: (isFocused) => ctx.emit('focusChange', isFocused),
});
```

### createPressFocus

```ts
createPressFocus(ctx, part): { handlers }
```

Focuses a native control, such as a checkbox or a radio, when a pointer
press ends on it or on a `label` that activates it: Safari and Firefox on
macOS don't focus a clicked checkbox on their own. Put the handlers on the
control and on every part around it that a press can reach it through. Keys,
scripts and screen readers move no focus, nor does a press on a link or a
button inside the label, or a press on the control whose `mousedown` the
page prevented, and focus from a pointer isn't visible. Pressables need
none: `createPress` focuses what it presses.

### createFocusWithin

```ts
createFocusWithin(ctx, { part, isDisabled?(), onChange?(isFocusWithin, hasStopped) }): FocusWithin
```

Returns `{ isFocusWithin(), isFocusVisible() }`: true while the part or
anything inside it has focus, unchanged while focus moves inside. It listens
on the part element itself, so it has no handlers to spread, and it sees
focus on descendants that are parts of their own.

`onChange` is called as focus comes in or leaves. A `ctx.watch()` of `isFocusWithin()`
hears that only while the component runs. `onChange` also hears that focus left with the
component, because its element was moved or removed: it's called with `false` once the
component has stopped: `hasStopped` is true then, so report it and do nothing else. It
isn't called where the element still has focus as the component stops, as when React
unmounts it. A component that a handler of its own event unmounts at once (`flushSync`)
is asked once that event is over, when focus has left.

```ts
createFocusWithin(ctx, {
  part: 'root',
  onChange: (isFocusWithin) => ctx.emit('focusChange', isFocusWithin),
});
```

### createRovingFocus

```ts
createRovingFocus(ctx, options: RovingFocusOptions): RovingFocus
```

Roving focus for a composite of items, such as a toolbar or a tab list: one
item is in the Tab order, and the arrow keys, Home and End move focus
between the items, as the WAI-ARIA Authoring Practices' roving tabindex
describes. The items are data, rendered as item parts: spread
`itemProps(key)` into `connectItem()`, and `rootProps()` into the root's
part props.

Name the item part and read the items:

```ts
import { createRovingFocus, mergePartProps } from '@uniaria/core/dom';

setup: (ctx) => ({
  roving: createRovingFocus(ctx, { part: 'item', items: ctx.props.items }),
}),
connect: ({ api }) => ({
  root: mergePartProps(api.roving.rootProps(), { attrs: { role: 'menubar' } }),
}),
connectItem: ({ api }, _part, key) =>
  mergePartProps(api.roving.itemProps(key), { attrs: { role: 'menuitem' } }),
```

`items` are read with the default accessors, so each is a
[`DefaultItem`](./collections.md#accessors), `{ key, textValue?,
isDisabled? }`; the collection is built again only when the array changes.
`part` finds each item's element in that item part, and the root in the
`root` part. For items of another shape, or elements found another way, pass
a `collection` and an `element` of your own, the long form. Only with `part`
does the list also notice an item that had focus before its element was the
item's, such as a row that hydrates after its list:

```ts
const collection = ctx.memo(
  () => [ctx.props.files()] as const,
  (files) => createListCollection(files, { getKey: (file) => file.path }),
);
const roving = createRovingFocus(ctx, {
  collection,
  element: (key) => ctx.itemElement('row', key) as HTMLElement | null,
  root: () => partElement(ctx, 'root'),
});
```

Each pair takes exactly one: `items` or `collection`, `part` or `element`.

| Option                       | Description                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items()`                    | The items, each a `DefaultItem`, such as `ctx.props.items`. Disabled ones are skipped, unless `isFocusableWhenDisabled()`.                                                                                                                                                                                                         |
| `collection()`               | The items as a [list collection](./collections.md#list-collections), in place of `items`, for accessors of your own.                                                                                                                                                                                                               |
| `part`                       | The item part: each item's element is that part's for its key, and `root()` defaults to the `root` part's element.                                                                                                                                                                                                                 |
| `element(key)`               | An item's element, in place of `part`: `ctx.itemElement('item', key)`.                                                                                                                                                                                                                                                             |
| `root()`                     | The composite's element: the arrows follow its reading direction (right to left, Left and Right swap; without it, the focused item's), typeahead its language, and recovery focuses it when no item is left. With `part`, the `root` part's.                                                                                       |
| `axis()`                     | `horizontal` (default), `vertical` or `both`.                                                                                                                                                                                                                                                                                      |
| `isWrapping()`               | Moving past an end wraps to the other.                                                                                                                                                                                                                                                                                             |
| `initialKey()`               | Where Tab enters before any item had focus, such as a tab list's selected tab; else the first enabled item.                                                                                                                                                                                                                        |
| `isFocusableWhenDisabled()`  | Disabled items stay in the arrow order and can take focus, as the APG suggests for a toolbar or a menu. An enabled item still takes the tab stop first.                                                                                                                                                                            |
| `move(key, event)`           | Replaces the arrows, Home and End: the item a key moves focus to, such as the row below in a grid. `null` leaves the key alone. Keys whose modifiers the page keeps never reach it. A key the collection lacks yet waits for it to render (see below).                                                                             |
| `allowsTypeahead()`          | Typing moves focus to the first item whose text starts with what was typed, from the focused one on, as in a list, a tree or a menu. Off by default: a toolbar has none.                                                                                                                                                           |
| `allowsPageKeys()`           | Page Up and Page Down move focus by the visible height of `root()` (its width on the horizontal axis), as in a list or a tree; to the first or last item when the root doesn't scroll. A `move` that leaves them alone gets them too.                                                                                              |
| `layout()`                   | Where the items sit in a virtualized list, rendered or not: `span(key)` (`{ start, size }` along the axis), `view`, `content` and `scrollTo(key)`. The page keys measure by it, and focus moving to an item scrolls to it by `scrollTo` rather than its element, before it renders. `undefined` measures the elements in `root()`. |
| `hasItemControls()`          | Items hold controls of their own, such as a row's buttons: Left and Right move focus through them, Tab leaves past them (see below).                                                                                                                                                                                               |
| `onEnter(key)`               | An item takes focus, before `focusedKey()` says so. Also for one that had focus before the list started (`autofocus`), which hears no `focusin`: put what your list does on an item's focus here and not in a `focusin` handler.                                                                                                   |
| `isNested(active, key)`      | Whether focus on `active`, inside the item, is another component's, such as a submenu's in its item: then the item doesn't have it.                                                                                                                                                                                                |
| `onMove(key, event, intent)` | After a key, typeahead included, moved focus: a tab list selects the tab there. `intent` is what the modifiers ask (see below).                                                                                                                                                                                                    |
| `fallback(lost)`             | Where focus goes when the focused item leaves, instead of the next or the previous item (see [createFocusRecovery](#createfocusrecovery)); `null` lets it fall, `undefined` keeps the rule.                                                                                                                                        |

It returns `tabStop()`, `focusedKey()`, `focus(key)`, `setTabStop(key)`,
`itemProps(key)`
(the item's `tabindex` and its `focusin`, `focusout` and `keydown`
handlers), `rootProps()` and `isSearching(timeStamp)`. Merge `rootProps()`
into the root's part props with `mergePartProps`: it gives the root `tabindex="-1"`, so Firefox
doesn't make a list that scrolls a Tab stop of its own, and `"0"` while no
item can take focus, so an empty list can still be reached; focus landing
on the root itself moves on to the tab stop. `isSearching(timeStamp)` says
whether a typeahead query is in progress, so Space types a space: an item's
own Space handler that runs first leaves the key alone. `setTabStop(key)`
makes an item the tab stop without focusing it, so focus landing on the
root goes there next, as when a menu opens on its last item; `null`
forgets the item focused last. A new tab stop rewrites only the two items it changes. When the
focused item is removed or disabled, focus moves to the next item that can
take it, else the previous one, instead of falling to the page. When the
item focused last goes while focus is elsewhere, the tab stop moves to its
neighbour the same way, rather than back to the first item. Focus moves
without the browser's own scroll, which centers the item in Chromium, then
scrolls the item just into view. A key an IME composition owns moves
nothing, and neither does a key typed in a text field, in an item or as
one: it moves the field's caret, selects its text or types. With `isFocusableWhenDisabled`, give disabled items `aria-disabled` rather than
the `disabled` attribute, which takes them out of focus. See
[Custom components](../guide/custom-components.md#a-composite-of-items) for a
toolbar built on it.

#### Modifiers

Shift and Ctrl (Alt on Apple devices) with an arrow, Home or End move focus
as the plain key does, as in React Aria's collections. `onMove` gets what
they ask, so a list that selects can follow along:

```ts
onMove: (key, event, { isExtending, isFocusOnly }) => {
  if (isExtending) extendSelectionTo(key, event);
  else if (!isFocusOnly) selectOnly(key, event);
  // Ctrl alone (Alt on a Mac): focus moved, the selection stays.
},
```

Typing reports neither, even with Shift for a capital letter. Combinations
the page keeps move nothing: Alt off Apple devices, where Alt with Left is
Back, Command with an arrow on a Mac, Ctrl with an arrow there, and Ctrl
with Page Up or Page Down, which switches browser tabs.
`navigationIntentOf(event)` reads the same from any key event, the device
from its window ([`navigationIntent`](./collections.md#modifiers) is the
DOM-free rule). A `move` built on `gridMove` or `treeKeyAction` passes
`isApple: isApple(window)`, so Alt moves focus alone on a Mac there too.

#### Controls inside items

A row of a file list can hold buttons of its own, such as Edit and Delete.
With `hasItemControls()`, they follow React Aria's grid list:

- **Left and Right** move focus through the focusable elements inside the
  focused item, then on to the next item along the axis. Where nothing lies
  that way, they go around inside the item: Right from its last button
  comes back to the row, Left from the row goes to its last button. Right
  to left, they swap.
- **Tab and Shift+Tab** leave the composite instead of stopping at every
  button. Focus jumps to its last or first tabbable element, and the
  browser's own Tab goes on from there, so a focus scope around it still
  sees the key.
- **Focus coming in** from outside onto a button, by the keyboard (Shift+Tab
  onto the last row's Delete), moves to the tab stop. A click keeps focus on
  the button it pressed and makes its row the tab stop. Focus that comes
  back to a button in the tab stop's row, as a menu gives it back when it
  closes, stays there.
- **A control keeps a key it takes:** one whose own handler prevents it
  (a menu button that opens on Down), and native range and radio inputs,
  whose arrows change their value. Up and Down from a button move to the
  next row otherwise.

```ts
const roving = createRovingFocus(ctx, {
  items: ctx.props.rows,
  part: 'row',
  axis: () => 'vertical',
  hasItemControls: () => true,
});
```

#### Items that render later

An item that isn't rendered yet can still take focus: a virtualized row, or
next month's day in a calendar. `focus(key)` on an item with no element, or
one that can't take focus yet, such as a disabled one, remembers it: it
becomes the tab stop once it is an item, and takes focus as soon as its
element attaches and it can take focus. A `move`
that names a key the collection lacks does the same and still calls
`onMove(key, event)`, so the definition can show the page that has it.
Focus follows only if nothing else took it meanwhile, and the wait ends
after `PENDING_MS` (one second); an item that never rendered gives the tab
stop back.

```ts
const roving = createRovingFocus(ctx, {
  collection: days, // this month's days
  element,
  // Down from the last week names a day of next month.
  move: (key, event) => (event.key === 'ArrowDown' ? addDays(key, 7) : null),
  onMove: (key, event) => {
    if (days().get(key)) return;
    ctx.props.month.set(monthOf(key), changeOf('navigation', event));
  },
});
```

#### Grids and places on screen

`move` turns roving focus into grid focus. `gridMove()` from
`@uniaria/core/collections` moves by row and column, and `spatialMove()`
moves to the nearest item on screen:

```ts
import { gridMove } from '@uniaria/core/collections';
import {
  createRovingFocus,
  isApple,
  isRtl,
  partElement,
  spatialMove,
} from '@uniaria/core/dom';

// A grid of 7 columns, such as a month's days.
const roving = createRovingFocus(ctx, {
  collection,
  element,
  move: (key, event) =>
    gridMove(
      {
        keys: collection().keys,
        columns: 7,
        isDisabled: (day) => !collection().isEnabled(day),
      },
      key,
      event,
      // Right on the last day of a week goes on to the next week.
      {
        isRtl: isRtl(partElement(ctx, 'root')),
        shouldWrapRows: true,
        isApple: isApple(event.view ?? window),
      },
    ),
});

// Cards whose rows wrap at different widths.
const cards = createRovingFocus(ctx, {
  collection,
  element,
  move: spatialMove({
    keys: () => collection().keys.filter((key) => collection().isEnabled(key)),
    element,
  }),
});
```

`spatialMove({ keys(), element(key), rect? })` measures each item with
`getBoundingClientRect()` (or your `rect(element, key)`) and sends an arrow to
the nearest one that way. Its arrows are physical, so Left goes left in
either reading direction; Home and End go to the first and last key. Both
keep an arrow at an edge from scrolling the page, and both move with Shift
and Ctrl (Alt on Apple devices) as with the plain key (see
[Modifiers](#modifiers)). A grid needs
`role="grid"` on its root, `role="row"` on each row and `role="gridcell"` on
each cell; cards that aren't a table can stay a list.

### createFocusRecovery

```ts
createFocusRecovery(ctx, options: FocusRecoveryOptions): FocusRecovery
```

Keeps focus in a composite of items when the item that has it goes: a chip
deleted, a tab closed, an option disabled. Focus moves to the next item of
the old order that can take it, else the previous one, else `container()`,
without scrolling, as Listbox's does. When disabled items can take focus
(`isItemFocusable`), an enabled one is preferred. `createRovingFocus` runs it already;
use it on its own for items that move focus another way.

It follows the data: after a change to `collection()` leaves the focused
item out, or unable to take focus, it moves focus a microtask later, once
the element is gone. It only moves focus that is lost (on the page's body,
or still on the item, in a shadow root too): focus that went elsewhere
meanwhile, such as into a dialog the removal opened, stays there. A person who
leaves the item with Tab or a click gets where they go, also if your app removes
the item as it hears of it.

| Option                 | Description                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `collection()`         | The items.                                                                                                                                                                                  |
| `element(key)`         | An item's element.                                                                                                                                                                          |
| `isItemFocusable(key)` | Whether an item can take focus now; enabled items by default.                                                                                                                               |
| `container()`          | Where focus goes when no item can take it, such as the list itself.                                                                                                                         |
| `fallback(lost)`       | Replaces the rule: the element to focus instead, `null` to let focus fall, or `undefined` to keep the rule for this item. `lost` holds the item's `key`, its old `index` and its `element`. |

It returns `heldKey()`, the item that has focus, and `itemProps(key)`: the
`focusin` and `focusout` handlers that track it. Merge them into each item's
part props with `mergePartProps()`.

### createInlineEdit

```ts
createInlineEdit(ctx, options: InlineEditOptions): InlineEdit
```

A value edited where it shows: a tab's title, a file's name in a list, a
table's cell. The value shows in a part of yours; while editing, you render
a text field part in its place, and this interaction fills it, focuses it
and ends editing.

| Option                    | Description                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `input`                   | The text field part (`<input>` or `<textarea>`), rendered only while editing.               |
| `value(key)`              | The text a key shows now. The field starts with it.                                         |
| `onCommit(text, details)` | Saves changed text. Return `false` to keep editing, as for text that isn't valid.           |
| `onCancel?(details)`      | Editing ended without saving.                                                               |
| `isDisabled?(key)`        | A key that can't be edited; one being edited stops, unsaved.                                |
| `startOn?()`              | What a pointer starts editing with: `'dblclick'` (the default), `'click'` or `'none'`.      |
| `shouldStartOnType?()`    | A printable key on the value starts editing with that character, as a spreadsheet; `false`. |
| `shouldCommitOnBlur?()`   | Focus leaving the field saves; `true`. Otherwise it puts the text back.                     |
| `shouldTrim?()`           | Trim the text before saving; `true`.                                                        |
| `allowsEmpty?()`          | Empty text saves; `false`, so empty text cancels.                                           |

A single value needs no key; a list edits one key at a time. `details` has
the `key` (`''` for a single value), the `reason` (`enter`, `blur`,
`escape`, `empty` or `action`) and the `event`, for `changeOf()`.

It returns `editingKey()` (the key being edited, or `null`),
`isEditing(key?)`, the actions `start(key?, { text?, event? })`,
`commit()` and `cancel()`, `displayHandlers(key?)` for the part that shows
a key's value, and `inputHandlers` for the field. Merge both with
`mergeHandlers()`.

- **Start.** Enter or F2 on the value starts editing with the text
  selected, and so does a double click (`startOn`). With
  `shouldStartOnType`, a printable key replaces the text with that
  character and puts the caret after it. Keys with Ctrl, Meta or Alt, an
  input method's keys and keys already handled are left alone.
- **End.** Enter saves; Shift+Enter in a `<textarea>` is a new line. Escape
  puts the text back. Focus leaving saves, and focus stays where it went.
  Unchanged text ends without calling `onCommit`, and focus lost while
  `onCommit` runs (your callback rendered without the field) saves nothing
  more.
- **Another key.** `start(key)` while another key is being edited saves
  that one first, or ends it if its text is empty, then starts; it returns
  `false` only when `onCommit` refused the save. A field that stays
  rendered from one key to the next, such as one editor that moves between
  cells, is filled again for the new key.
- **Focus back.** After Enter, Escape, `commit()` or `cancel()`, focus goes
  back to the element that had it when editing started, else to the nearest
  focusable element around the field (the row or the cell), but only when
  focus was lost with the field: if your callback moved it, it stays.
- **Started from a menu.** `start()` called with no event, such as by a
  menu's "Rename" item, keeps the field focused for half a second while the
  menu closes and gives focus back to its trigger.
- **The window losing focus** doesn't save: the field keeps focus.

```ts
// A list whose items can be renamed: F2 or a double click on an item.
setup(ctx) {
  const { items } = ctx.props;
  const edit = createInlineEdit(ctx, {
    input: 'nameInput',
    value: (key) => items.get().find((item) => item.id === key)?.name ?? '',
    onCommit: (text, { key, event }) =>
      items.set(
        items.get().map((item) => (item.id === key ? { ...item, name: text } : item)),
        changeOf('commit', event),
      ),
  });
  return { edit };
},
// The item that is being edited renders the field instead of its name.
expose: ({ api }) => ({ editingKey: api.edit.editingKey() }),
// In connect(): the item part gets on: api.edit.displayHandlers(key), and
// the field gets attrs: { 'aria-label': 'Name' }, on: api.edit.inputHandlers.
```

Give the field an accessible name, and tell people how to start editing
where the value shows, such as with `aria-describedby` pointing at "Press
F2 to rename". Inside a list or a grid built on
[`createRovingFocus`](#createrovingfocus), arrow keys typed in the field
also reach the item's handler: ignore them there while editing.

### createInputHistory

```ts
createInputHistory<T>(options: InputHistoryOptions<T>): InputHistory
```

Brings back earlier values with the arrow keys, as a terminal or a chat box
does. ArrowUp brings back the previous value, ArrowDown the next one, and
ArrowDown past the newest brings back what was being typed.

| Option                        | Description                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entries()`                   | The earlier values, oldest first, such as the messages sent.                                                                                                                |
| `read()`                      | The value the field shows now.                                                                                                                                              |
| `write(value, change)`        | Shows a value, as if typed. Pass `change` on to your bindable's `set()`. Its reason is `navigation` and its event the key press.                                            |
| `isAtEdge?(direction, event)` | Whether the caret can't go further `'up'` or `'down'`, so the arrow reaches the earlier values. By default, anywhere in a text input; the first and last row of a textarea. |
| `getEntryKey?(entry)`         | A key for each value, like a message's id. With it, entries made again from the same messages keep the place and the edits.                                                 |

It returns `keydown(event)`, which handles ArrowUp and ArrowDown and
returns whether it brought back a value, and `reset()`, which starts again
from the newest value and forgets the edits. Hand `keydown` every key the
field gets, not only the arrows (below).

- **Where the keys go.** In a text input, both arrows reach the earlier
  values. In a textarea, they move between lines first: a value comes back
  only from the first row going up and the last going down, counting the
  rows a long line wraps onto, and never while text is selected.
- **Left alone:** keys with a modifier, an input method's keys, keys
  already handled, a read-only field, a field whose popup is open
  (`aria-expanded="true"`, or `data-open` on a textarea), and number,
  email and password inputs.
- **Edits stay.** A value brought back can be edited, and the edit stays
  while the arrows move on, until `entries()` changes, as after a message
  is sent, or until `reset()`.
- **The caret** goes to the end of the value brought back.
- **Refusing.** Cancel `change` to refuse a value: the place stays and the
  key is left to the field. A controlled value that arrives on your next
  render isn't a refusal. If your render keeps the old value instead, the
  next key the field gets notices it, and the place goes back, so the
  arrows still find the edits and the draft where they were.

```ts
// A message box: ArrowUp brings back what was sent, Enter sends.
setup(ctx) {
  const history = createInputHistory({
    entries: () => ctx.props.sent(),
    read: () => ctx.props.value.get(),
    write: (text, change) => ctx.props.value.set(text, change),
  });
  return { history };
},
// In connect(): the field gets
// on: { keydown: (event) => {
//   if (api.history.keydown(event)) return;
//   if (event.key === 'Enter' && !event.shiftKey && !isComposing(event)) send();
// } }
```

Entries are compared one by one, with `Object.is`, so a new array of the
same texts changes nothing. Objects made again on every read, such as
`messages.map((message) => ({ text: message.text, files: message.files }))`,
are new each time: give them `getEntryKey`, or every key press starts over
from the newest. It renders
nothing and needs no setup context, so a component of your own can use it
outside a definition: pass `event.nativeEvent` from React.

### createAutoResize

```ts
createAutoResize(ctx, options: AutoResizeOptions): void
```

Grows a `<textarea>` part with its text, as
[TextField's `shouldAutoResize`](../components/text-field.mdx#growing-with-its-text)
does. Any other element is left alone.

| Option        | Description                                                                          |
| ------------- | ------------------------------------------------------------------------------------ |
| `part`        | The part that may be a `<textarea>`.                                                 |
| `isEnabled()` | Whether it grows now, such as a prop. Turning it off removes what it wrote.          |
| `text()`      | The text the textarea shows. Where it measures, it measures again when this changes. |

Where [`supportsFieldSizing()`](#platform-and-support-checks) holds, it sets
`field-sizing: content` inline. Elsewhere it measures a hidden copy of the
textarea at the end of the body, laid out with its typography and width, and
sets its inline `height`, again when the text or the textarea's width
changes, and once the page's fonts are ready. CSS `min-height` and
`max-height` bound both. An inline `field-sizing` or `height` already on the
textarea wins, and a height written later by anything else, such as the
resize handle, stops the measuring until `isEnabled()` turns off and on,
which measures over it. `field-sizing` sizes the width too, so give the
textarea one.

### createPreview

```ts
createPreview(ctx, options: PreviewOptions): Preview
```

Lets people try an option before they choose it: a font on a note, a theme
on the page, a filter on a photo. Pointing at an option shows it, choosing
keeps it, and moving away puts the page back. After UI SDK's
`createPreview`.

The preview is state of its own beside your value: the option being tried,
or `null` most of the time. Wherever the page reads the value, read
`previewKey() ?? value` instead. The value changes once, when someone
chooses.

| Option                          | Description                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `item`                          | The item part whose items are the options.                                                                                   |
| `group?`                        | The part around the options: focus moving anywhere inside it keeps the preview. Without it, moving between the options does. |
| `value?()`                      | The chosen option's key now. It previews as nothing, since trying it changes nothing.                                        |
| `onChoose(key, change)`         | Chooses an option. Pass `change` on to your value's bindable `set()`.                                                        |
| `preview?()`                    | The option previewed now, for a preview you keep yourself, such as in a bindable. Without it, the preview keeps its own.     |
| `onPreviewChange?(key, change)` | Hears the preview change, to `key` or `null`, with why: `hover`, `drag`, `navigation`, `escape`, `blur`, `option`, `action`. |
| `isDisabled?(key)`              | An option that can't be previewed or chosen.                                                                                 |
| `shouldPreviewOnHover?()`       | A mouse or a pen over an option previews it; `true`.                                                                         |
| `slidePointerTypes?`            | The pointers that press and slide: `['mouse', 'touch', 'pen']`.                                                              |
| `label?(key)`                   | An option's name for screen readers; its key by default.                                                                     |
| `message?(label)`               | What screen readers hear when the keyboard previews one: "Previewing Serif. Enter to keep it." by default.                   |

It returns:

| Member                  | Description                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `previewKey()`          | The option previewed now, or `null`.                                                                                   |
| `isSliding()`           | Whether a press slides across the options now.                                                                         |
| `itemProps(key)`        | An option's `data-previewing` while it shows, and its pointer, click, key and focus handlers.                          |
| `show(key, change?)`    | Previews an option. The chosen option, a disabled one and `null` end the preview. Returns whether the preview changed. |
| `clear(change?)`        | Ends the preview. Returns whether there was one.                                                                       |
| `choose(key?, change?)` | Chooses `key`, or the option previewed now, and ends the preview. Returns whether the choice stands.                   |

- **Hover.** A mouse or a pen over an option previews it, and leaving the
  options puts the page back. Moving from one option to the next shows the
  next one without going back in between.
- **Press and slide.** A press on an option previews it and follows the
  pointer across the others, each in turn, like a scrub. Letting go on an
  option chooses it; letting go away from them all puts the page back. The
  click that release causes is prevented and marked consumed
  ([`isConsumedClick`](#createcontextmenu)), so a press of yours on the
  option skips it.
- **Touch.** Options get `touch-action: none` inline, unless they have an
  inline value of their own, so a finger slides instead of scrolling the
  page. In a long list that scrolls, leave `'touch'` out of
  `slidePointerTypes`: a finger then scrolls, and a tap chooses.
- **Keyboard.** The arrows are yours. Where your roving focus moves, call
  `show(key, changeOf('navigation', event))`: screen readers hear the
  option's name and how to keep it. Enter or Space chooses what shows, else
  the focused option. Escape puts the page back; with nothing previewed, it
  is left for what's around, like a popup.
- **Ending.** Escape, the window losing focus and the browser taking the
  pointer (a scroll) end a slide and put the page back. So does focus
  leaving the options (or `group`), except while a press slides and when
  the window loses focus. Stopping the instance puts the page back too.
- **Refusing.** `change.cancel()` in `onPreviewChange` refuses a preview,
  and in `onChoose` a choice. The preview ends after a choice either way.

```ts
import {
  changeOf,
  createPreview,
  createRovingFocus,
  mergePartProps,
} from '@uniaria/core/dom';

setup(ctx) {
  // fonts: prop([]), value: bindable<string | null>(null)
  const { fonts, value } = ctx.props;
  const preview = createPreview(ctx, {
    item: 'font',
    value: () => value.get(),
    onChoose: (key, change) => value.set(key, change),
    label: (key) => fonts().find((font) => font.key === key)?.textValue ?? key,
  });
  const roving = createRovingFocus(ctx, {
    part: 'font',
    items: fonts,
    axis: () => 'vertical',
    onMove: (key, event) => preview.show(key, changeOf('navigation', event)),
  });
  return { preview, roving };
},
// The page shows `preview ?? value`.
expose: ({ api, props }) => ({
  preview: api.preview.previewKey(),
  value: props.value.get(),
}),
connectItem: ({ api, props }, _part, key) =>
  // Roving focus first, so a Space it takes while typing ahead doesn't choose.
  mergePartProps(api.roving.itemProps(key), api.preview.itemProps(key), {
    attrs: {
      role: 'option',
      'aria-selected': String(props.value.get() === key),
    },
  }),
```

```css
[data-element='Font'][data-previewing] {
  outline: 2px dashed;
}
```

To try options that are values for the page's controls, such as a preset
of a settings form, show each one with
[`createStagedPreview`](./history.md#createstagedpreview).

### Input modality

Focus-visible state comes from one tracker per window that records whether
the user last used a keyboard, a pointer or assistive technology (`virtual`).

| Export                                   | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `modalityTracker(view)`                  | The window's tracker: `get()` (`'keyboard'`, `'pointer'`, `'virtual'` or `null` before any input), `set(modality)`, `isFocusVisible()` (the last input wasn't a pointer; before any input, whether the browser shows focus), `isEmulatingMouse()`, `lastKeyTime()` (when the page last handled a key, on `performance.now()`'s clock), `isFocusFromOutside(element)` (the element took the latest focus as the window got it back, with no input on the page: a Tab inside a frame or the browser's controls, a screen reader leaving a frame, or the browser restoring focus), `subscribe(listener)`. |
| `modalityTrackerFor(element)`            | The tracker of the element's window, or `null`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `isFocusVisibleKey(event, isTextInput?)` | Whether a key event should make focus visible: typing in a text field doesn't, except Tab and Escape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `changeOf(reason, event?, element?)`     | The options to pass `Bindable.set()`: the reason, the DOM event, and the source worked out from it (see [State](../guide/state.md#why-a-value-changed)).                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `sourceOf(event?, element?)`             | The source alone: the event's pointer type or keyboard, a screen reader's click, else the tracker's last input, else `'programmatic'`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

The tracker starts with the first interaction that asks for it and never
stops. Like React Aria, it wraps `HTMLElement.prototype.focus` once per
window, so a script's `focus()` call isn't taken for a screen reader moving
focus. It wraps the dialog and popover methods that move focus too
(`showModal()`, `close()`, `showPopover()`, `hidePopover()` and the rest), so
a dialog closed with the mouse doesn't return focus with a visible ring. The
wrappers are never removed.

## Focus

### Focusable elements

| Export                            | Description                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `isFocusable(element)`            | Natively focusable or `[tabindex]`, not disabled, not `hidden`, not inside `inert`, and rendered and visible.                        |
| `isTabbable(element)`             | Focusable without `tabindex="-1"`. Of a radio group, only the checked radio, or the first when none is.                              |
| `holdsFocusable(element)`         | Whether the element is or holds something that could take focus, shown or not, for development checks on hidden content.             |
| `firstFocusable(root, options?)`  | The first focusable element inside `root`, or `null`.                                                                                |
| `lastFocusable(root, options?)`   | The last one.                                                                                                                        |
| `focusableWalker(root, options?)` | A `TreeWalker` over the focusable elements in document order, starting at `options.from` when given (it never enters `from` itself). |

Options: `isTabbable` (only what Tab reaches) and `accept(element)` (a further
filter).

### createFocusScope

```ts
createFocusScope(ctx, options: FocusScopeOptions): void
```

Runs a focus scope on a part while `isActive()` holds, after React Aria's
`FocusScope`. Dialog and Popover use it.

| Option                  | Description                                                                                                                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`                  | The part that holds the scope.                                                                                                                                                                                                                                                                       |
| `isActive()`            | The scope is live, as while an overlay is open.                                                                                                                                                                                                                                                      |
| `shouldContain?()`      | Tab and Shift+Tab cycle inside, and focus that moves out or is lost to the body comes back.                                                                                                                                                                                                          |
| `isClosing?()`          | The scope ends soon, as while its popover fades out. A scope around it that contains focus then leaves focus lost inside to it, and doesn't pull it back.                                                                                                                                            |
| `shouldRestoreFocus?()` | When the scope ends with focus inside, focus returns to the element that had it when the scope started. Tab out of a scope that doesn't contain goes on as if the scope sat right after that element, wherever it sits in the DOM: Tab to what follows the element, Shift+Tab to the element itself. |
| `shouldAutoFocus?()`    | Focuses the first tabbable element when the scope starts, unless focus is already inside.                                                                                                                                                                                                            |

Scopes nest by when they start, not only by where they sit in the DOM: a
scope that starts while another is active is its child, and only the
innermost active scope contains. Focus may move into a region bound with
`bindPersistentLayer` without being pulled back.

### restoreFocus

`restoreFocus(element, options?)` focuses `element` and marks the call as
focus restoration, which `isRestoringFocus(element)` reports while `focus()`
runs. A tooltip doesn't open for focus that an overlay gives back to its
trigger as it closes.

### keepFocus

```ts
keepFocus(target: () => HTMLElement | null | undefined): () => void
```

Keeps focus on an element while the page moves it. When a script moves or
removes a focused element, focus falls to the page's body, and only React
puts it back. This happens when an app sorts a list again, when a keyed diff
moves a row, and when a framework renders an item anew under the same key.
Call `keepFocus` while focus is on the element, before or after the change.

```ts
import { keepFocus } from '@uniaria/core/dom';

row.addEventListener('keydown', (event) => {
  if (!event.altKey || event.key !== 'ArrowUp') return;
  event.preventDefault();
  // Read each time: the row may be a new element after the render.
  keepFocus(() => list.querySelector(`[data-key="${key}"]`));
  moveUp(key); // Renders the new order, now or once the server answers.
});
```

- It puts focus back on the element `target()` returns: a microtask later,
  a task later, and after every later change in the element's tree. It
  stops when the person acts again (presses a pointer or a key), when focus
  goes to another element, or after 10 seconds. The function it returns
  stops it sooner.
- It only moves focus that is lost: on the body, on an element that left
  the page, on a disabled or inert element, or on an element around the
  target. Focus anywhere else stays where it is. If focus is on neither the
  element nor lost when you call it, it does nothing.
- It focuses without scrolling, then scrolls the element into view as little
  as needed. The focus counts as restored (`isRestoringFocus`), so a tooltip
  doesn't open for it.

`createReorder`, `createTransfer`, `createTreeReorder` and `createSpans`
use it for the item they move.

## Layers and dismissal

### createLayer

```ts
createLayer(ctx, options: LayerOptions): Layer
```

Puts a part on the window's stack of dismissable layers while `isOpen()`
holds. A layer never closes itself: it calls `onDismiss(reason)` and the
component sets its own open state.

| Option                                  | Description                                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `part`                                  | The layer's part, such as a popover's root.                                                                     |
| `isOpen()`                              | The layer is on the stack.                                                                                      |
| `isDismissable?()`                      | A press outside closes it.                                                                                      |
| `isKeyboardDismissDisabled?()`          | Escape leaves it open.                                                                                          |
| `shouldCloseOnBlur?(next)`              | Focus moving outside, to `next`, closes it.                                                                     |
| `shouldCloseOnInteractOutside?(target)` | Whether a press outside on `target` may close it.                                                               |
| `isModal?()`                            | A press outside closes it only when it is on top, and never reaches the layers below.                           |
| `isWaiting?()`                          | It is open and not shown, as UniAria's own overlays are while they wait under a later one. Escape passes it by. |
| `shouldBlockOutsidePress?(target)`      | Whether a press outside on `target` that closes it reaches nothing else.                                        |
| `source?()`                             | The element that opened it, such as a trigger. A layer below that holds it closes this one along with itself.   |
| `onDismiss(reason)`                     | `'escape'`, `'outside'`, `'blur'` or `'parent'`.                                                                |

- **Escape** with focus inside, without a modifier, closes the top layer
  only; holding it down closes one. It is read after every listener on
  its path, so a widget inside that handles Escape itself (a combobox
  closing its list) prevents its default, and an Escape whose default was
  prevented closes nothing.
- **A press outside** closes every layer it is outside of, top down, stopping
  at a layer that holds it or a modal one. The press still reaches what it
  hit, so one click outside both closes a popover and acts, unless a layer
  it closes blocks it.
- **A blocked press** reaches nothing else, as if an underlay caught it. Its
  events stop at the window, before any other listener, and their defaults
  are prevented where they would move focus, select text, open a menu or a
  native `<select>`, follow a link or toggle a control. Any button closes the
  layers then. Hover, the wheel and a touch that scrolls are left alone, and
  a press inside a layer below that closes a blocking one above is blocked
  too: a layer that lets presses in its parent through returns `false` for
  them, as a submenu would.
- **Closing a layer** closes the layers above it that it holds or that were
  opened from inside it, with reason `'parent'`.

It returns `{ isClosingPress(), forgetOrder() }`. A layer keeps its place among
the others when its component stops while open and starts again;
`forgetOrder()` gives that up, for one that closed meanwhile. `isClosingPress()`: a press that started outside will close
this layer when it completes. `isTopLayer(element)` tells whether an element
is the topmost open layer in its window.

### bindPersistentLayer

```ts
bindPersistentLayer(element: Element): () => void
```

Keeps a region live above every layer, such as a toast region. Bind it once
the region is in the page, and call the function it returns when the region
goes away.

```ts
import { bindPersistentLayer } from '@uniaria/core/dom';

const region = document.querySelector<HTMLElement>('#toasts')!;
region.popover = 'manual';
region.showPopover();
const unbind = bindPersistentLayer(region);
```

While it is bound:

- **A press inside it** closes no popover, menu or dialog, and is never
  blocked. A layer inside the region, or opened from a button in it, still
  closes for a press elsewhere in the region, and so does a submenu opened
  from that layer.
- **Focus** may move into it. A popover that closes on blur stays open, and
  a modal popover doesn't pull focus back. Escape inside it closes nothing.
- **`hideOutside`** leaves it exposed, also when you bind it while a modal
  popover is open.
- **Shown as a manual popover** (`popover="manual"`), it is shown again
  above each popover a layer opens, and above one already open when you bind
  it. The top layer stacks in the order things were shown, so a popover
  opened later would cover it otherwise. A popover opened from inside the
  region, or from a popover opened from it, stays above it. A popover that
  opens inside a shadow root doesn't raise it.

`isInPersistentLayer(node)` tells whether a node is inside a bound region,
for your own outside-press or shortcut handling.

A modal `<dialog>` still wins. The browser makes everything outside an open
modal dialog inert, in whatever order things were shown, and no script can
lift that. So while one is open, a region outside it can't be pressed,
focused or read, and it isn't shown again above the dialog or above a popover
inside it. Put what must stay live during a modal dialog inside the dialog,
as `hostAnnouncer` does for the live announcer.

### interactOutside

```ts
interactOutside(element, { onStart?, onInteract? }): () => void
```

Listens for presses outside `element` and returns the function that stops.
`onStart` hears the primary-button `pointerdown` outside, `onInteract` the
`click` that completes it. Keyboard and focus never count, and neither does
a press whose target was removed from the document, or a press inside a
region bound with `bindPersistentLayer` that doesn't hold `element`. Nothing
is stopped: the outside element still gets its events. A press on a modal
`<dialog>`'s backdrop counts as outside the dialog.

### hideOutside

```ts
hideOutside(targets: Element[], options?): () => void
```

Hides everything under the root except `targets`, their ancestors and their
contents from assistive technology, with `aria-hidden`, and keeps hiding what
is added outside them until you call the function it returns. A modal
popover uses it; a modal `<dialog>` doesn't need it, since the browser makes
the outside inert.

| Option           | Description                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `root`           | Nothing outside it is hidden. Defaults to the targets' `<body>`.                         |
| `shouldUseInert` | Uses `inert` instead, which also takes the outside out of the tab order and hit-testing. |

Calls nest and can be reverted in any order, an element someone else hid
stays theirs, and the live announcer and regions bound with
`bindPersistentLayer` stay exposed. `keepVisible(element)`
keeps an element added later exposed to the newest call, as a non-modal
popover opened from inside a modal needs. Shadow roots aren't supported yet.

### Scroll lock

`lockScroll(document)` locks the page's scrolling and returns the release;
`createScrollLock(ctx, { part, isActive() })` locks the part's document while
`isActive()` holds, as a modal dialog does.

It sets `overflow: hidden` on `<html>`, and keeps the page from shifting when
a classic scrollbar disappears. On iOS, which scrolls the page anyway, it also
prevents touches that would scroll the page, contains overscroll, and stops
`focus()` from scrolling the page: the element is scrolled smoothly into view
within its own scrollers instead, at once when the reader prefers reduced
motion. Locks are counted per window: the page
unlocks when the last one is released, in any order, and the inline styles
that were there come back exactly.

## Presence

```ts
createPresence(ctx, { part, isOpen(), shouldSkipExit?() }): Presence
```

An overlay's enter and exit phases. It returns `{ isShown(), isEntering(),
isExiting() }`:

- Opening shows the part at once and marks the first two frames as
  entering, so CSS can transition from them.
- Closing keeps it shown, marked as exiting, until the finite animations on
  the part and its subtree (`::backdrop` included) finish, read with
  `getAnimations()`. Inside the part only those the close started count, so
  a progress bar already running there isn't waited for, and neither is an
  infinite one. Durations are your CSS's; with no animation, it hides in
  the next frame.
- Reopening while exiting cancels the exit. `shouldSkipExit()`, read as it
  closes, hides it at once.

Components turn these into `data-entering` and `data-exiting` style hooks;
see each overlay's page.

### createPanel

```ts
createPanel(ctx, options: PanelOptions): Panel
```

A panel that opens and closes in place, such as a disclosure's or an
accordion's panel, or a tree's group. It is `createPresence` plus find in
page and size variables. Spread `panelProps()` into the panel part's props:
it holds `hidden`, `aria-hidden` and the size variables. `aria-hidden` is
set from the moment the panel closes, so content still collapsing isn't
read.

| Option               | Description                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `part`               | The panel part.                                                                            |
| `isOpen()`           | Whether the panel is open.                                                                 |
| `isFindable?()`      | A closed panel stays findable by find in page, where the browser can.                      |
| `onReveal?(event)`   | Find in page matched text in the closed panel: open it, with `changeOf('browser', event)`. |
| `shouldSkipExit?()`  | Read as it closes: `true` hides it at once.                                                |
| `shouldSkipEnter?()` | Read as it opens: `true` opens it at its full size at once, as a panel that starts open.   |

It returns `isShown()`, `isEntering()` and `isExiting()`, as
`createPresence` does, and `panelProps()`.

- **Find in page.** With `isFindable()`, a closed panel is
  `hidden="until-found"`: the browser's find reaches its text, and a match
  calls `onReveal`. While `isFindable()` is off, the panel listens for no
  `beforematch`, so nothing calls `onReveal`. Browsers without it (Safari,
  for now) get plain `hidden`; `supportsHiddenUntilFound(view)` tells them
  apart. If the
  opening is refused, as a controlled value may, `hidden` goes back. A
  panel that a match opens doesn't animate, since the browser scrolls to
  the match at once. Only a match in the panel itself opens it: one in a
  panel nested inside bubbles past. A match or a fragment link inside
  closed panels nested in each other opens every one of them, innermost
  first: after the browser's own `beforematch`, the panel leaves `hidden`
  for the browser to remove, which it needs to go on to the next panel
  out. `hidden="until-found"` hides the
  content but keeps the panel's box, so put padding and borders on an
  element inside it.
- **Size variables.** `--panel-height` and `--panel-width` are `0px` while
  closed, the measured size while opening or closing, and `auto` once open,
  so CSS can animate the height:

  ```css
  [data-element='Panel'] {
    height: var(--panel-height);
    overflow: hidden;
    transition: height 200ms;
  }
  ```

  Opening measures the content once the panel shows. Closing starts from
  the height the panel has now, so a panel closed while opening goes back
  from where it is. The panel hides once its animations finish. A panel
  opened or closed while its instance was stopped, such as a custom
  element opened before it is on the page, starts at `auto` or `0px`.

```ts
const panel = createPanel(ctx, {
  part: 'panel',
  isOpen: isExpanded.get,
  isFindable: () => true,
  onReveal: (event) => isExpanded.set(true, changeOf('browser', event)),
});
// In connect(), with the panel's own attributes:
const props = api.panel.panelProps();
const panelPart = {
  ...props,
  attrs: { ...props.attrs, id: ids.panel, 'data-state': state },
};
```

## Scrolling

### createStickToBottom

```ts
createStickToBottom(ctx, options: StickToBottomOptions): StickToBottom
```

A scroller whose content grows at its end, such as a chat transcript
streaming a reply, a build log or a terminal, follows the end while the
reader is there and lets go once they scroll up, so they can read.

| Option                   | Description                                                      |
| ------------------------ | ---------------------------------------------------------------- |
| `part`                   | The part that scrolls.                                           |
| `threshold?()`           | How close to the end, in pixels, still counts as the bottom; 24. |
| `shouldFollowInitially?` | Whether it starts at the end, following; `true`.                 |

It returns three readers, `isFollowing()`, `isAtBottom()` and
`hasUnseen()` (content arrived below while not following; it clears at the
bottom), and three actions: `scrollToBottom({ behavior? })` follows again,
`release()` lets go as if the reader scrolled up, and
`keepDistanceFromEnd()` is described below. A `smooth` scroll to the bottom
lands at once when the reader prefers reduced motion (the page's window
matches `(prefers-reduced-motion: reduce)` at the call).

- **Following.** While it follows, any growth scrolls to the end: new rows,
  a row that grows as a reply streams in, the scroller getting smaller.
- **Letting go.** A wheel going up, or ArrowUp, Page Up or Home (not in a
  text field, and not already handled), lets go at once; so does any other
  scroll up away from the end, such as the scrollbar's. A touch lets go once
  the finger has clearly moved up the content, 8 pixels down the screen and
  more than across, so a slow drag lets go even while content grows every
  frame; while it keeps going that way, staying near the end doesn't follow
  again. A wheel, key or touch that scrolls a scroller inside instead, such
  as a code block in a message, doesn't. Scrolling back to the end, by the
  scrollbar too, follows again.
- **Keeping the place.** While it doesn't follow, the row nearest the top
  of the view whose top edge is in view keeps its place as rows go in or
  grow above it, so older messages loaded above don't move what the reader
  is on. Browsers' own scroll anchoring isn't in every browser, so the
  scroll is corrected in script, and the scroller gets
  `overflow-anchor: none` inline unless it has an inline value of its own.
  Rows are the scroller's children, or the children of its only child (a
  scroll area's content).
- **Content it can't track.** Call `keepDistanceFromEnd()` right before
  adding content that isn't rows, such as one block that grows at its top:
  the next growth keeps the same distance from the end.

```ts
setup(ctx) {
  const log = createStickToBottom(ctx, { part: 'scroller' });
  // A "Jump to latest" button's press. The button hides once the end is in
  // view, so focus moves to the transcript first instead of falling to the
  // page.
  const jumpToLatest = () => {
    partElement(ctx, 'scroller')?.focus();
    log.scrollToBottom({ behavior: 'smooth' });
  };
  return { log, jumpToLatest };
},
// The button shows while it doesn't follow.
expose: ({ api }) => ({
  isFollowing: api.log.isFollowing(),
  hasUnseen: api.log.hasUnseen(),
}),
```

Give the scroller `tabindex="0"` so a keyboard can scroll it, and the
transcript `role="log"` so screen readers announce what arrives,
or announce it yourself with the [live announcer](#live-announcer), only
while focus is in the chat's prompt, as React Spectrum's chat does.

### bindScrollPicker

```ts
bindScrollPicker(scroller, options?: ScrollPickerOptions): () => void
```

A wheel picker, like the hour and minute drums of a time picker: a listbox
that scrolls, whose option at the center is its value. People scroll, flick
or drag the wheel, or use the keyboard, and what stops in the middle is
selected. `scroller` is the element that scrolls: the listbox, or a box
around it. It returns a cleanup. After UI SDK's `bindScrollPicker`.

| Option                                 | Description                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `orientation?`                         | `'vertical'` or `'horizontal'`; the listbox's `aria-orientation`, else vertical.                                         |
| `onSelect?(index, { element, event })` | The picker brought another enabled option to the center: select it. `index` counts every option, disabled ones included. |

- **Scrolling selects.** The mouse wheel, a flick on a touch screen, the
  scrollbar and a drag with the mouse select the option at the center as it
  passes. Once the list stops, it settles on the nearest enabled option. A
  flick coasts on, and the release of a drag presses nothing.
- **Selecting scrolls.** When the list selects an option itself, from a
  click or your code, the wheel glides there and selects nothing on the
  way.
- **Keys select.** A Listbox's arrows, Home, End, page keys and typeahead
  move focus; the picker selects the option focus moves to and centers it.
  Tab into the list goes on to the selected option. Focus from a pointer or
  a screen reader selects nothing.
- **Page Up and Page Down** go a page of options in a list that doesn't
  handle them itself.
- **One selection.** The list stays a listbox with one selected option, so
  screen readers and forms see an ordinary list.
- **A disabled or read-only list** (`aria-disabled`, `aria-readonly`)
  selects nothing: it settles back on its value, and a drag doesn't move
  it.
- **Reduced motion.** The wheel jumps instead of gliding.

Bind it to a [Listbox](../components/listbox.mdx) whose value you control,
and set the value in `onSelect`:

```js
import { bindScrollPicker } from '@uniaria/core/dom';
import '@uniaria/elements/listbox';

const hours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const wheel = document.querySelector('#hour');
wheel.value = ['9'];
wheel.addEventListener('valuechange', (event) => {
  wheel.value = event.detail;
});
const unbind = bindScrollPicker(wheel.querySelector('[data-element="List"]'), {
  onSelect: (index) => (wheel.value = [hours[index]]),
});
```

In React and Vue, bind it once the list is in the page, with the list part's
element from `instance.element('list')`:

```tsx
const [hour, setHour] = useState('9');
const wheel = useListbox({
  items: hours.map((key) => ({ key, textValue: key })),
  value: [hour],
  onValueChange: ([key]) => key && setHour(key),
});
useEffect(
  () =>
    bindScrollPicker(wheel.instance.element('list') as HTMLElement, {
      onSelect: (index) => setHour(hours[index]!),
    }),
  [wheel.instance],
);
```

In Vue, call it in `onMounted()` and the cleanup in `onBeforeUnmount()`.

Give the list a height, `scroll-snap-type`, and room at both ends for the
first and last options to reach the center: half its height minus half an
option's. Give each option `scroll-snap-align: center`:

```css
[data-element='List'] {
  box-sizing: border-box;
  height: 180px;
  padding-block: 72px;
  overflow-y: auto;
  scroll-snap-type: y mandatory;
}
[data-element='Option'] {
  height: 36px;
  scroll-snap-align: center;
}
```

Snapping is the browser's own, so the list snaps before your script loads.
Options can be any size: the picker measures them, and again when they or
the list resize. With `scroll-padding`, such as under a sticky header, the
center is the middle of what it leaves, as for snapping.

Each option gets `--picker-offset`, its distance from the center in
options: `0` at the center, `1` for the next, `-2` two before. It is
fractional while the wheel moves, so CSS can draw a wheel:

```css
[data-element='Option'] {
  transform: perspective(400px) rotateX(calc(var(--picker-offset, 0) * -24deg));
  opacity: calc(
    1 - max(var(--picker-offset, 0), -1 * var(--picker-offset, 0)) / 4
  );
}
```

The `0` fallback covers the server's HTML, before the picker binds. Keep
the perspective in each option's own `transform`: a `perspective` on the
list draws options far from the center out of place. The cleanup removes
`--picker-offset`.

For a wheel that runs across, like a strip of page numbers, set the
Listbox's `orientation` to `horizontal`, snap along `x` and leave half the
list's width free at both ends. In right-to-left text it runs from the
right.

Every option must be in the page: the picker doesn't work with a
[virtualized](#createvirtualizer) list.

### createVirtualizer

```ts
createVirtualizer(ctx, options: VirtualizerOptions): VirtualizerHandle
```

Renders only the rows of a long list that are in or near the scrolled
view, so thousands of rows cost a few dozen elements: a server log, a
table's rows, a strip of days. Listbox, Select, Autocomplete and Combobox
virtualize through it with their `virtualizer` prop; a definition of your
own calls it directly. The engine comes from `@uniaria/core/virtual`, so only lists that
virtualize load it.

| Option                      | Description                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `virtualizer()`             | The engine, `virtualizer` from `@uniaria/core/virtual`. Without one every key renders and no style is written.                                                    |
| `scroller`                  | The part that scrolls. Its CSS gives it a height and `overflow: auto`.                                                                                            |
| `list?`                     | The part the rows sit in, when something comes before it inside the scroller, such as a sticky header: `scrollTo` shows a row below it, and its size is followed. |
| `items`                     | The item part, or parts, that are rows.                                                                                                                           |
| `keys()`                    | Every row's key, in order: the same array until they change (derive it with `ctx.memo`).                                                                          |
| `itemSize?()`               | A row's size in px along the list's axis, or one per key: exact, or an estimate with `shouldMeasureItems`.                                                        |
| `shouldMeasureItems?()`     | Measure each rendered row. Without `itemSize` every row is measured, estimated at 32.                                                                             |
| `overscan?()`               | Rows rendered past each edge of the view; 10.                                                                                                                     |
| `isHorizontal?()`           | The list runs across, not down.                                                                                                                                   |
| `keep?()`                   | Keys that stay rendered wherever the view is: the focused row, the one `aria-activedescendant` names, a row being pressed.                                        |
| `initialItemCount?()`       | Rows rendered before the scroller has a size: on the server, or in a popover that hasn't opened; 20.                                                              |
| `onEnd?()`, `endThreshold?` | Called once per row count when the rows in view come within `endThreshold` rows (10) of the last: load the next page.                                             |
| `name?`                     | Your definition's name, for development warnings.                                                                                                                 |

It returns `renderedKeys()`, the keys to render in list order (a new array
only when they change), the styles to spread into each part (`scrollerStyle()`,
`listStyle()`, `itemStyle(key)`, and `spanStyle(first, last)` for a box around
several rows, such as a group), `position(key)` and `setSize()` for
`aria-posinset` and `aria-setsize`, and `scrollTo(key, { align })`, which
brings any row into view, rendered or not: to the nearest edge (`auto`), or
with its `start`, `center` or `end` at the view's. `range()`, `startOf(key)`,
`endOf(key)`, `total()` and `viewSize()` read the geometry, such as for Page
Up and Page Down.

- **Positions are UniAria's.** Each row is absolutely positioned at its
  start with `translate` and logical insets, written through the binder:
  scrolling within the rendered rows or a row changing size renders
  nothing, and only a change of `renderedKeys` reaches your framework.
  Width is yours: `inset-inline-end: 0` or `inline-size: 100%` on rows.
  Gaps belong in the sizes, since absolutely positioned rows ignore margins.
- **Measured rows** are observed while rendered, rows rendered before the
  engine was set included, and sizes stay with their keys, so sorting or
  filtering doesn't measure again. When a row above the view changes size,
  the view keeps its place, at the end of the list too. Turned to an exact
  `itemSize`, the measured sizes are dropped.
- **The scroll offset stays** when the engine starts again (an instance
  stopped and started, a virtualizer set while the list is scrolled).
- **Right to left**, a horizontal list starts at the right, and `scrollTo`
  scrolls it the right way.

```ts
import { createVirtualizer } from '@uniaria/core/dom';
import type { Virtualizer } from '@uniaria/core/dom';

const log = defineBehavior({
  name: 'log',
  parts: ['scroller', 'list'],
  itemParts: ['entry'],
  props: {
    entries: prop<readonly Entry[]>([], { attribute: false }),
    virtualizer: prop<Virtualizer | undefined>(undefined, { attribute: false }),
  },
  setup(ctx) {
    // One array until the entries change.
    const keys = ctx.memo(
      () => [ctx.props.entries()] as const,
      (entries) => entries.map((entry) => entry.id),
    );
    return createVirtualizer(ctx, {
      virtualizer: ctx.props.virtualizer,
      scroller: 'scroller',
      list: 'list',
      items: 'entry',
      keys,
      itemSize: () => 28,
    });
  },
  expose: ({ api }) => ({ renderedKeys: api.renderedKeys() }),
  connect: ({ api }) => ({
    scroller: { attrs: { tabindex: '0' }, style: api.scrollerStyle() },
    list: { attrs: { role: 'list' }, style: api.listStyle() },
  }),
  connectItem: ({ api }, _part, key) => ({
    attrs: {
      role: 'listitem',
      'aria-posinset': api.position(key)?.toString(),
      'aria-setsize': api.setSize()?.toString(),
    },
    style: api.itemStyle(key),
  }),
});
```

Render the `renderedKeys` state, keyed by each key, inside the list part,
and pass `virtualizer` from `@uniaria/core/virtual` as the prop. Find in
page reaches only the rendered rows.

## Positioning

```ts
createPosition(ctx, options: PositionOptions): Position
```

Places a floating part against an anchor while `isActive()` holds, in the
page's [positioning mode](#positioning-modes).

| Option                   | Description                                                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`                   | The floating part.                                                                                                                                                          |
| `arrowPart?`             | A part to point at the anchor's center.                                                                                                                                     |
| `isActive()`             | The part is shown.                                                                                                                                                          |
| `anchor()`               | The element to place against, or a point in the viewport (`AnchorPoint`, `{ x, y }`), which is placed by script in both modes. Return a new object when the point moves.    |
| `positionArea()`         | A CSS `position-area` (`PositionArea`): a side, optionally with `center`, `span-all` or a span (`'top span-right'`). Corners aren't supported, since an arrow needs a side. |
| `positionTryFallbacks()` | A CSS `position-try-fallbacks`: try tactics (`flip-block`, `flip-inline`, `flip-start`) and areas, or `none`.                                                               |

An explicit `center` (`'top center'`) differs between the modes. Script
mode lets the part spread past the anchor's sides, as `span-all` does, so a
part wider than its anchor still fits on that side. CSS anchor positioning
counts only the anchor's own width for `center`, so the same part goes to
a fallback there. For a part wider than its anchor, `span-all` fits in both.

It returns `{ side() }`: the side the part landed on after fallbacks
(`'top'`, `'bottom'`, `'left'` or `'right'`), `undefined` while inactive. In
script mode UniAria owns the part's `position` and inset properties; in both
modes `position-anchor`, the custom properties and the arrow's `left` or
`top`. In development it warns once about an invalid area or fallback.

`isInView(element)` tells whether any of an element shows inside the viewport
and every scrolling box around it, across shadow roots and through the slot
it shows in, and `watchLeavingView(ctx, read, onLeave)`
calls `onLeave` once the element `read()` returns, after being seen, is
scrolled out of view. Popover and Tooltip close that way when their anchor
scrolls away.

## Live announcer

Messages for screen-reader users that nothing on the page shows, such as a
result count or the value a stepper reached.

| Export                                   | Description                                                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `announce(message, options?)`            | Reads `message`: text, or `{ 'aria-labelledby': id }` to read an element, which may stay hidden. Does nothing on the server.     |
| `clearAnnouncer(politeness?, document?)` | Drops the messages still in a region and those waiting, so the next one is the only one read. Both regions by default.           |
| `destroyAnnouncer(document?)`            | Removes the container; the next message creates it again.                                                                        |
| `prepareAnnouncer(document?)`            | Creates the container now, for messages that come later. Does nothing when it is there, or on the server.                        |
| `hostAnnouncer(element)`                 | Moves the container into `element`, a modal dialog the rest of the page is inert under, until the returned function releases it. |

| `announce` option | Default        | Description                                                   |
| ----------------- | -------------- | ------------------------------------------------------------- |
| `politeness`      | `'assertive'`  | `'assertive'` interrupts the screen reader; `'polite'` waits. |
| `timeout`         | `7000`         | How long the message stays in its region, in milliseconds.    |
| `document`        | the global one | The document to announce in.                                  |

The container is one visually hidden element per document, prepended to
`<body>` on the first message and marked `data-uni-live-announcer`. It holds
an assertive and a polite `role="log"` region, which stay between messages so
screen readers keep tracking them. Repeating a message announces it again.
Messages sent within 100 ms of the container's insertion wait and go in
together, in order, because Safari ignores a region that new. On a page that
has just opened, a screen reader can still miss a message sent with a container
that new. When your component may announce something that early, call
`prepareAnnouncer()` as it connects, as
[ToastRegion](../components/toast-region.mdx) does.

## Keyboard shortcuts

Write a shortcut once, as a string like `"mod+s"`, and use it four ways:

```ts
import {
  ariaKeyshortcuts,
  formatShortcut,
  matchesShortcut,
  shortcutLabel,
} from '@uniaria/core/dom';

button.setAttribute('aria-keyshortcuts', ariaKeyshortcuts('mod+s'));
// A hint beside the item: glyphs for the eye, names for a screen reader.
glyphs.textContent = formatShortcut('mod+s'); // "⌘S" on a Mac, "Ctrl+S" elsewhere
glyphs.setAttribute('aria-hidden', 'true');
spoken.textContent = shortcutLabel('mod+s'); // "Command S", visually hidden
document.addEventListener('keydown', (event) => {
  if (matchesShortcut(event, 'mod+s', { allowsInTextField: 'modifier' })) {
    event.preventDefault();
    save();
  }
});
```

| Export                                       | Description                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `matchesShortcut(event, shortcut, options?)` | Whether a key press matches the shortcut, with exactly its modifiers. A letter or digit whose layout types another character (Option+N on a Mac, a Cyrillic layout) matches by its physical key, unless AltGr typed it off Apple platforms (German AltGr+E is "€", never `ctrl+alt+e`). A symbol matches whether or not the layout needs Shift for it (`"?"`). |
| `formatShortcut(shortcut, options?)`         | The text to show next to an item: Apple's symbols in Apple's order on Apple platforms (`"⇧⌘N"` for `"mod+shift+n"`), short names in Microsoft's order elsewhere (`"Ctrl+Shift+N"`, `meta` as `"Win"`). It sits in a left-to-right isolate, so a right-to-left layout keeps its order.                                                                          |
| `shortcutLabel(shortcut, options?)`          | What a screen reader should say for it: the keys' names in the order shown, `"Shift Command N"` on Apple platforms and `"Control Shift N"` elsewhere. A screen reader reads `"⌘"` as a symbol's name, so hide the glyphs (`aria-hidden="true"`) and put this beside them, visually hidden.                                                                     |
| `ariaKeyshortcuts(shortcut, options?)`       | The `aria-keyshortcuts` value: `"Meta+Shift+N"` on Apple platforms, `"Control+Shift+N"` elsewhere.                                                                                                                                                                                                                                                             |
| `isTextEntry(target)`                        | Whether a key press aimed at `target` types text: a text input, a textarea, a select or editable content. Pass `event.composedPath()[0]`, which reaches into shadow roots.                                                                                                                                                                                     |

| Option              | For                               | Description                                                                                                                                                                                                                                                           |
| ------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isApple`           | all                               | Whether `mod` is Command and the text uses Apple's symbols and names. By default, from the event's window, else the page's.                                                                                                                                           |
| `allowsRepeat`      | `matchesShortcut`                 | Match a key held down and repeating, such as an arrow that keeps moving something. By default only its first press.                                                                                                                                                   |
| `allowsInTextField` | `matchesShortcut`                 | `true` (default) matches while the user types in a text field; `'modifier'` only shortcuts with Command, Control or Alt, as a document-level shortcut wants, so typing "k" in a search box doesn't run "k"; `false` never.                                            |
| `shouldShowAll`     | `formatShortcut`, `shortcutLabel` | Every shortcut of several, joined by `or`, rather than the first.                                                                                                                                                                                                     |
| `or`                | `formatShortcut`, `shortcutLabel` | The word between shortcuts: `"or"` by default.                                                                                                                                                                                                                        |
| `names`             | `shortcutLabel`                   | Key names in the page's language, by `ShortcutKeyName`: `command`, `control`, `option`, `shift`, `windows`, `alt`, `return`, `enter`, `escape`, `space`, `tab`, `backspace`, `delete`, `up`, `down`, `left`, `right`, `home`, `end`, `pageUp`, `pageDown` and `plus`. |

- **Keys.** `mod` is Command on Apple platforms and Control elsewhere. The
  other modifiers are `shift`, `alt` (or `option`), `ctrl` and `meta` (or
  `cmd`, `win`). Named keys include `enter`, `esc`, `tab`, `space`,
  `backspace`, `delete`, `up`, `down`, `left`, `right`, `home`, `end`,
  `pageup`, `pagedown` and `plus` (the Plus key, since `+` joins keys); any
  other key is its `event.key` (`f2`, `?`). A shortcut with no key, like
  `"mod+shift"` or `"mod++"`, warns in development and matches nothing.
- **Several shortcuts** for one action go in one string, apart by a space:
  `"mod+shift+z mod+y"` matches either, `ariaKeyshortcuts()` lists both,
  and `formatShortcut()` and `shortcutLabel()` show the first, or all with
  `shouldShowAll`.
- **Held keys and IME.** A key held down and repeating matches only its
  first press, unless you pass `{ allowsRepeat: true }` (an arrow that
  keeps moving something). A key an IME composition owns never matches.
- **The platform** comes from the event's window, else the page's. On the
  server there is none, so text rendered there assumes another platform:
  pass `{ isApple }` where server and client must render the same text.
- **Markup.** Put each shortcut in a `<kbd>`, with the glyphs hidden and
  the spoken label beside them:
  `<kbd><span aria-hidden="true">⌘S</span><span class="visually-hidden">Command S</span></kbd>`.
  The text needs no `dir="ltr"`, since its isolate keeps it in order in a
  `<kbd>`, a tooltip or a `title` alike. An item can name the `<kbd>` in its
  `aria-describedby`, as React Aria's menu item does with its shortcut:
  the screen reader then says "Command S", not the glyphs.

### registerShortcut

```ts
registerShortcut(keys: ShortcutKeys, handler: (event: KeyboardEvent) => void, options?: RegisterShortcutOptions): () => void
```

The page's shortcuts in one registry, with one key listener, for your app
and your components alike. It returns the function that removes the
shortcut.

```ts
import { registerShortcut, setShortcutScope } from '@uniaria/core/dom';

const stop = registerShortcut('mod+k', openSearch, {
  description: 'Search',
});
// A sequence: G, then I within a second.
registerShortcut(['g', 'i'], openInbox, { description: 'Go to the inbox' });
// Only while the editor's scope is on, and only for keys pressed inside it.
registerShortcut('mod+b', toggleBold, { scope: 'editor', within: editor });
setShortcutScope('editor', true);
```

| Option                 | Description                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scope`                | A named scope, like `'editor'`: the shortcut runs only while `setShortcutScope(scope, true)` holds. Scopes start off.                                |
| `within`               | An element, or a function that returns one: the shortcut runs only for keys pressed inside it, where focus is.                                       |
| `isEnabled()`          | Read on every press: the shortcut runs only while it returns `true`.                                                                                 |
| `allowsInTextField`    | `'modifier'` (default): while the user types in a text field, only keys with Command, Control or Alt run. `true` runs every key there, `false` none. |
| `allowsRepeat`         | Runs again while the keys are held down. By default once a press, with the repeats' default still prevented.                                         |
| `event`                | `'keydown'` (default), or `'keyup'` to run when the keys are released.                                                                               |
| `shouldPreventDefault` | Prevents the key's default, like the browser's Save; `true`.                                                                                         |
| `description`          | What it does, for a help screen.                                                                                                                     |
| `document`             | The document whose keys it listens to: by default `within`'s, else the page's. For an iframe.                                                        |

- **Keys** are `matchesShortcut()`'s: `"mod+k"`, with several for one
  action apart by a space. An array is a sequence, each key within a
  second of the last, like `['g', 'i']`. Modifier keys between the steps
  don't count, so `['g', '?']` works with Shift.
- **Left alone:** keys another listener handled (their default
  prevented) and an input method's keys. Focus inside a closed shadow
  root counts as a text field, since the field in it can't be seen.
- **Held keys** run a shortcut once a press, unless `allowsRepeat`, but
  its default stays prevented for every repeat, so holding Command+S
  doesn't open the browser's Save.
- **One runs.** When several shortcuts match a press, the one within the
  innermost element runs, then the longest sequence, then the newest. A
  key that starts a sequence still runs a shortcut of its own. Development
  builds warn when the same keys are registered twice in one place.
- **Layers.** Escape closes an open popover or dialog before it reaches a
  shortcut. A modal dialog pauses every shortcut except those `within` an
  element inside it, so give a dialog's shortcuts its element. A UniAria
  dialog pauses nothing once it closes, while its exit animation still
  plays. A modal dialog in a closed shadow root pauses them when it is a UniAria
  Dialog, which the page can see.
- **Release.** With `event: 'keyup'`, the press's default is prevented, and
  the handler runs when the key or one of its modifiers is released, with
  the `keyup` event. macOS sends no `keyup` for a key pressed with Command,
  so releasing Command runs it there.
- **On the server** it registers nothing.

In a definition, register a shortcut in `ctx.effect()`, which runs only
while the instance is started and calls the cleanup when it stops. Run its
work in `ctx.batch()`, since only part handlers are batched for you:

```ts
setup(ctx) {
  const open = () => ctx.batch(() => ctx.props.isOpen.set(true));
  ctx.effect(() => registerShortcut('mod+k', open, { description: 'Search' }));
  return { open };
},
```

In React, register it in an effect: `useEffect(() => registerShortcut('mod+k', open), [open])`.
In Vue, call it in `onMounted()` and its cleanup in `onBeforeUnmount()`.

| Export                                        | Description                                                                                                                                                                             |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setShortcutScope(scope, isActive, options?)` | Turns a named scope on or off.                                                                                                                                                          |
| `isShortcutScopeActive(scope, options?)`      | Whether a named scope is on.                                                                                                                                                            |
| `listShortcuts(options?)`                     | Every registered shortcut, oldest first, for a help screen: `keys`, `hint` (`"⌘K"` or `"Ctrl+K"`), `ariaKeyshortcuts` (empty for a sequence), `description`, `scope` and `isAvailable`. |

`isAvailable` says whether a shortcut could run now: its scope is on,
`isEnabled()` holds, its element is in the page and no modal dialog pauses
it. A shortcut `within` an element also needs focus inside it.
`listShortcuts({ isApple })` sets the hints' platform, where a server and a
client must render the same text.

## Language and direction

The language and reading direction an element is in, read the way the
components read them, so your code agrees with theirs.

| Export                              | Description                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localeOf(element)`                 | The element's language: its nearest `lang` attribute, else the browser's (`navigator.language`), as a canonical BCP 47 tag; `undefined` when neither is a valid tag. Inside a shadow root, the host's `lang` counts. NumberField formats and Autocomplete filters in it unless `locale` is set, and Listbox's and Select's typeahead match in it. |
| `isRtl(element)`                    | Whether the element is laid out right to left: its computed `direction`, so `dir` on any ancestor and CSS both count. `false` without an element. Arrow keys swap Left and Right by it.                                                                                                                                                           |
| `watchLanguage(document, callback)` | Calls `callback` after a `lang` attribute in the document changes, or the browser's language does, until the returned function runs. One observer per document serves every caller. NumberField and Autocomplete follow the page with it.                                                                                                         |

Read them when you need them, not once at start: `lang` and `dir` can change
after the page loads, as in an app that switches language without
reloading. To match text as Autocomplete does, pass the locale to
`searchCollator()` from `@uniaria/core/collections`
([Text matching](./collections.md#text-matching)).

## Mobile screens

Phones' browsers shrink only the visual viewport when the on-screen keyboard
opens, so a bar fixed to the bottom of the page, or a centered panel, ends
up under the keyboard. These helpers measure what the screen leaves for
the page, so your CSS can place things by it.

```ts
import {
  avoidKeyboard,
  inputHints,
  isSmallTouchScreen,
  trackViewport,
} from '@uniaria/core/dom';
```

### trackViewport

```ts
trackViewport(element: HTMLElement, { onChange?(viewport) }?): () => void
```

Writes the viewport on `element` as CSS variables, in pixels, until the
returned cleanup runs, which removes them:

| Written on the element     | What it holds                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `--keyboard-inset`         | How much of the page's bottom the keyboard covers. Less while iOS scrolls the page to keep a field in view; 0 where the page resizes. |
| `--visual-viewport-width`  | The width on screen, without a classic scrollbar.                                                                                     |
| `--visual-viewport-height` | The height on screen, above the keyboard.                                                                                             |
| `--visual-viewport-top`    | How far the screen is scrolled down the page, as iOS does to keep a field in view.                                                    |
| `data-keyboard`            | Present while the keyboard is open.                                                                                                   |

```css
.sheet {
  position: fixed;
  bottom: var(--keyboard-inset, 0px);
  max-height: calc(100dvh - var(--keyboard-inset, 0px) - 2rem);
}
/* Only with a keyboard: zooming in makes this height smaller too. */
.sheet[data-keyboard] {
  max-height: calc(var(--visual-viewport-height) - 2rem);
}
```

`onChange` hears every change, and once at the start, with a
`ViewportState`: `keyboardHeight` (0 without a keyboard), `keyboardInset`,
`width`, `height`, `offsetTop`, `offsetLeft`, the pinch-zoom `scale`, and
`safeArea`, the insets around a notch or a home indicator (all 0 unless the
page's viewport meta sets `viewport-fit=cover`).

- **The keyboard** is how much less of the screen the page gets while a
  field has focus than before it. Pinch-zoom doesn't count, and focus moving
  from one field to the next keeps the keyboard open.
- **Only on a touch screen.** A keyboard is reported (`keyboardHeight`
  above 0, `data-keyboard`) only while the primary pointer is coarse
  (`(pointer: coarse)`): on a desktop, resizing the window or docking the
  developer tools while a field has focus shrinks the page just as a
  keyboard would. Android with `interactive-widget=resizes-content` shows
  its keyboard the same way, by resizing the page, so there a device whose
  primary pointer is a mouse or a trackpad reports no keyboard either. The
  variables still follow the viewport.
- **As focus leaves the fields**, the inset drops to 0 at once, as the
  keyboard starts to close, rather than when iOS reports it closed.
- Every helper on the page shares one set of listeners per window.
- A page that asks the browser to lay the keyboard over it
  (`interactive-widget=overlays-content` on Android) changes no viewport, so
  the keyboard can't be measured there.

### avoidKeyboard

```ts
avoidKeyboard(element: HTMLElement): () => void
```

Keeps an element above the keyboard, like a chat composer or a toolbar at
the bottom of the screen: while the keyboard is open (measured as for
`trackViewport`, so only under a coarse pointer), it lifts the element
by as much of it as the keyboard covers, through its `translate`, and sets
`data-keyboard` on it. The element's own translate stays, percentages too,
so a toolbar centered with `translate: -50%` stays centered. A transition
on `translate` is fine: the element's own translate is read where a running
transition ends, so binding it again while the keyboard is open (an effect
that runs again) lifts it again. An element below the page stays put, and
scrolling the page or a container around it measures it again. The cleanup
puts the element's own `translate` back.

### isSmallTouchScreen

`isSmallTouchScreen(view?)` says whether the screen is a phone's: at most
640px wide, with a coarse pointer. Where a popup could show as a bottom
sheet, this is when it should. It answers `false` without a window, as on a
server, so read it once the page runs.

### inputHints

```ts
inputHints(kind: InputHintKind, { enter? }?): InputHints
```

The attributes that suit a kind of field: which keys a phone shows, what
its Return key says, what autofill offers, and whether to add capitals,
corrections and spelling marks. Spread them on an `<input>` or a
`<textarea>`; your own attributes after them win. `enter` replaces what the
Return key says, like `'next'` for a field with more after it.

```tsx
<input {...ui.parts.input} {...inputHints('email', { enter: 'next' })} />
```

The names are spelled as React spells them (`inputMode`, `autoComplete`).
HTML reads attribute names in any case, and Vue sets them as attributes,
so they work as they are in every framework.

| Kind                                           | Sets                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `search`                                       | Search keys and a Search key, no autofill, no capitals, corrections or spelling marks. |
| `email`, `url`                                 | Email or URL keys, their autofill, no capitals, corrections or spelling marks.         |
| `tel`                                          | Phone keys and phone autofill.                                                         |
| `one-time-code`                                | Number keys and the one-time code a message brings, nothing changed as typed.          |
| `numeric`, `decimal`                           | Number keys, with a decimal separator for `decimal`, no autofill.                      |
| `name`                                         | Name autofill and a capital for each word, no corrections or spelling marks.           |
| `username`, `current-password`, `new-password` | Their autofill, nothing changed as typed.                                              |
| `postal-code`                                  | Postal code autofill and capitals, no corrections or spelling marks.                   |
| `message`                                      | A Send key, no autofill, capitals at sentences, corrections and spelling marks.        |

## Platform and support checks

| Export                                                                                                | Description                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isMac(view)`, `isIOS(view)`, `isIPhone(view)`, `isAndroid(view)`, `isApple(view)`, `isWindows(view)` | Platform checks, from `navigator.platform` (and the user agent for Android). iPadOS counts as iOS. `isApple` is macOS or iOS, where Command takes Control's place in shortcuts.                                                                                        |
| `supportsPopover(view)`                                                                               | The Popover API.                                                                                                                                                                                                                                                       |
| `supportsAnchorPositioning(view)`                                                                     | CSS anchor positioning on a popover.                                                                                                                                                                                                                                   |
| `supportsHiddenUntilFound(view)`                                                                      | `hidden="until-found"`, which find in page can open. [`createPanel`](#createpanel) falls back to plain `hidden` without it.                                                                                                                                            |
| `supportsFieldSizing(view)`                                                                           | CSS `field-sizing: content`. [`createAutoResize`](#createautoresize) measures a hidden copy without it.                                                                                                                                                                |
| `supportsPointerLock(view)`                                                                           | Pointer lock (`requestPointerLock`). [`createDrag`](#createdrag) with `shouldLockPointer` drags unlocked without it.                                                                                                                                                   |
| `isComposing(event)`                                                                                  | An IME composition owns the key, including Safari's commit keydown after `compositionend`.                                                                                                                                                                             |
| `isTruncated(element)`                                                                                | The element cuts its text off: it clips what overflows it, and its content is wider than its box, measured to a fraction of a pixel, or it wraps and is taller by more than a pixel (a line clamp). Never an element that isn't rendered. An overflow tooltip asks it. |

For tests, a window property under `Symbol.for('@uniaria/fallbacks/v1')`
forces a fallback in a browser that has the feature:
`{ popover: false }`, `{ anchorPositioning: false }`,
`{ hiddenUntilFound: false }`, `{ fieldSizing: false }` or
`{ pointerLock: false }`. Components read it when they start; a drag that
locks the pointer reads it as it starts.

## For adapter authors

The adapters share these, so none of them diffs attributes or searches the
DOM itself. You need them only to write another adapter; see
[Testing](./testing.md) for the contract it must pass.

| Export                                              | Description                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createBinder(instance)`                            | Writes an instance's part props to its elements. `attach(part, element)` and `attachItem(part, key, element)` register elements, `start()` subscribes and writes (call it after the instance's `start()`, in one `instance.batch()`), `stop()` unsubscribes and gives up its claim on the part elements, `apply()` writes the current part props again, `itemOf(element)` finds an item's part and key. |
| `createHostBinder(instance, host)`                  | `createBinder()` for a custom element: it also delegates the listeners of the element's parts from its root node.                                                                                                                                                                                                                                                                                       |
| `queryParts(host, definition)`                      | The first element for each part of a definition (its `name`, `parts` and `outsideParts`) inside a host, by its marker (the root's `data-uni`, an outside part's `data-uni-part`, any other part's `data-element`), skipping those inside another UniAria host or another host of the same tag.                                                                                                          |
| `queryItemParts(host, parts, onSkip?)`              | Every element of each item part, by part and `data-key`. Elements without a key, or with a repeated one, are skipped and reported to `onSkip`.                                                                                                                                                                                                                                                          |
| `observeParts(host, callback)`                      | Calls `callback` when parts may have been added, removed or renamed (a change of `data-uni`, `data-uni-part`, `data-element`, `data-key` or an item's text; never of `class`); returns the stop function.                                                                                                                                                                                               |
| `UNI_HOST`                                          | The symbol a custom-element class sets to `true` to count as a UniAria host, so hosts around it leave its parts alone.                                                                                                                                                                                                                                                                                  |
| `provideOwner(instance, element)`                   | Answers owner and link requests for `instance` that reach `element`: from inside it, or naming it by id. Returns the cleanup, which releases every child it answered.                                                                                                                                                                                                                                   |
| `provideOnParts(instance)`                          | Provides `instance` on each of its part elements, as `provideOwner()` does, and follows them: call `update()` after handing the binder new elements, so a root rendered after mount or swapped for another answers too, and `stop()` to end. React and Vue use it; a custom element provides on its host and its root.                                                                                  |
| `noteServed()`                                      | For the adapter of a framework that, as it hydrates, writes the client's default to a checkbox or a radio and leaves `checked` as the server's, as React does. Call it before that, for each component that hydrates: it notes what the server ticked on the page, once for all of them.                                                                                                                |
| `requestOwner(element, wanted, onChange, ownerId?)` | Keeps `onChange` told of the owner of `wanted` (a definition, or a link key) for `element`: the element with id `ownerId` when given, else the nearest providing ancestor (for a link, the nearest UniAria host). Waits for an owner that connects later.                                                                                                                                               |

The binder writes only what differs from the element: an attribute set to the
same value, or a live property that already matches, is left alone, so a
framework that renders the same values never fights it. A part keeps an `id`
its element carries: the binder reads it as the element attaches and when it
changes, hands it to the instance (`adoptId`), and writes an id only where
there is none; item parts always take the ids made from their key. When an
element stops being a part, the binder removes the attributes and styles it
wrote there, unless another started part bound to the element writes them
too; what it never wrote (your markers, your id, what React or Vue
rendered) stays. React and Vue attach their own listeners; the
custom-element adapter's binder (`createHostBinder()`) delegates them from the document or
shadow root, in the bubble phase for events that bubble and the capture
phase for those that don't, never on the host.
