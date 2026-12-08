---
title: Preferences
description: '@uniaria/core/preferences: storages that keep values between visits, typed preferences, a light or dark color scheme, and the pointer in use.'
---

`@uniaria/core/preferences` keeps what a page knows about the person using
it, outside any component:

- **Storages** keep text under keys between visits: in localStorage,
  sessionStorage or cookies. They never throw where storage is blocked, and
  a write reaches every tab that listens.
- **`createPreference`** keeps one typed value in a storage, like a
  sidebar's width or a table's density, with a default, parsing and
  validation, and subscribers.
- **`createColorScheme`** keeps a choice of light, dark or the system's,
  follows `prefers-color-scheme`, and puts the scheme on `<html>` before
  the first paint.
- **`createPointerKind`** tells a finger from a mouse, and whether it can
  hover.

Each one is framework-free, with `get()` and `subscribe()`, so every part
of a page reads the same value. It is an entry of its own, so a page that
never imports it doesn't load it.

```ts
import {
  createColorScheme,
  createCookieStorage,
  createLocalStorage,
  createPointerKind,
  createPreference,
  createSessionStorage,
} from '@uniaria/core/preferences';
```

Create each one once, in a module of its own, so the whole app shares it.
On a server, create the ones that read a cookie for each request instead
(see [Server rendering](#server-rendering)).

## Storages

| Storage                  | Keeps values                                     | The server reads them |
| ------------------------ | ------------------------------------------------ | --------------------- |
| `createLocalStorage()`   | Until removed, in every tab of the site          | No                    |
| `createSessionStorage()` | While the tab is open, in that tab only          | No                    |
| `createCookieStorage()`  | Until the cookie expires, sent with each request | Yes                   |

A storage keeps text under keys:

```ts
const storage = createLocalStorage();

storage.set('sidebar-width', '320'); // true
storage.get('sidebar-width'); // '320'
storage.remove('sidebar-width'); // true
const stop = storage.subscribe('sidebar-width', (text) => console.log(text));
```

- **`get(key)`** returns the text saved under `key`, or `null`.
- **`set(key, text)`** and **`remove(key)`** return whether the write went
  through.
- **`subscribe(key, listener)`** calls `listener` with the new text, or
  `null`, when another storage of the same kind writes `key` on this page,
  or another tab does. It returns the function that stops it.
- **`isAvailable()`** says whether a write can go through now.

### When storage is blocked

Storage can be missing or refuse writes: on the server, in a sandboxed
frame, in private browsing, when it's full, or when cookies are off. A
storage never throws then. `get()` returns `null`, and `set()` and
`remove()` return `false`. A cookie storage reads the cookie back after
each write, so it also returns `false` for a cookie the browser dropped
(too large, or `secure` on plain HTTP).

### Other tabs

A write reaches every storage of the same kind and key on the page, even
from another copy of UniAria. Other tabs hear localStorage writes through
the browser's `storage` event. Cookie writes reach other tabs where the
browser has `cookieStore`; elsewhere a tab sees them on its next read.
sessionStorage belongs to one tab, so other tabs never see it.

### Cookies

`createCookieStorage(options)` keeps each key in a cookie of its own, with
the key and the text URL-encoded.

| Option     | Type                          | Default         | What it does                                                |
| ---------- | ----------------------------- | --------------- | ----------------------------------------------------------- |
| `cookie`   | `string \| null`              | none            | On the server: the request's `Cookie` header, to read from. |
| `maxAge`   | `number`                      | `31536000`      | How long a cookie lasts, in seconds. A year by default.     |
| `path`     | `string`                      | `'/'`           | The paths that send the cookie.                             |
| `domain`   | `string`                      | The page's host | The domain that sends the cookie.                           |
| `sameSite` | `'strict' \| 'lax' \| 'none'` | `'lax'`         | Whether requests from other sites send it.                  |
| `isSecure` | `boolean`                     | On HTTPS pages  | Whether only HTTPS requests send it.                        |

A cookie is the storage to use when the server has to render the saved
value, since every request sends it. Keep its text short: browsers drop
cookies over about 4 KB.

### Your own storage

Anything with `get`, `set` and `remove` is a storage, typed
`ValueStorage`. Add `subscribe` to hear other writers, `isAvailable`, and
`isServerReadable: true` when the server reads it too.

## createPreference

```ts
createPreference<Value>(options: PreferenceOptions<Value>): Preference<Value>
```

A preference is one value kept in a storage. It saves as JSON by default:

```ts
const sidebarWidth = createPreference({
  key: 'sidebar-width',
  defaultValue: 280,
  storage: createLocalStorage(),
  isValid: (value) => typeof value === 'number' && value >= 200,
});

sidebarWidth.get(); // 280, or what was saved
sidebarWidth.set(320); // true: saved, and every subscriber hears it
sidebarWidth.reset(); // back to 280, and nothing saved
```

| Option         | Type                          | Default          | What it does                                                                                   |
| -------------- | ----------------------------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| `key`          | `string`                      | Required         | The key the value is saved under.                                                              |
| `defaultValue` | `Value`                       | Required         | The value while nothing valid is saved.                                                        |
| `storage`      | `ValueStorage \| null`        | none             | Where the value is kept. Without one, it lasts until the page reloads.                         |
| `parse`        | `(text: string) => unknown`   | `JSON.parse`     | Turns saved text into a value. A throw counts as nothing saved.                                |
| `serialize`    | `(value: Value) => string`    | `JSON.stringify` | Turns a value into text to save.                                                               |
| `isValid`      | `(value: unknown) => boolean` | Every value      | Whether a value is one the preference takes. A saved value that isn't reads as `defaultValue`. |

- **`get()`** returns the value: the saved one, or `defaultValue`. It
  returns the same value until it changes, so frameworks can compare it.
- **`set(value)`** changes the value and saves it. It returns whether the
  value changed: `false` for the value it already has, or one `isValid`
  refuses. When the storage refuses the write, the value still changes for
  this page, and is lost on reload.
- **`reset()`** removes the saved value, so the preference is
  `defaultValue` again.
- **`subscribe(listener)`** calls `listener` with the value after every
  change, from this page or another tab, and returns the function that
  stops it.
- **`getServerValue()`** is what the server renders: the saved value when
  the storage is a cookie, else `defaultValue`. Hydrate from it (see
  [Read it in a component](#read-it-in-a-component)).

A value people pick from a list is a preference with `isValid`. Pass
`parse` and `serialize` to save plain text instead of JSON, for a server or
another script that reads it:

```ts
const density = createPreference({
  key: 'density',
  defaultValue: 'cozy',
  storage: createCookieStorage(),
  isValid: (value) => value === 'cozy' || value === 'compact',
  parse: (text) => text,
  serialize: (value) => value,
});
```

## createColorScheme

```ts
createColorScheme(options?: ColorSchemeOptions): ColorScheme
```

A color scheme keeps what people chose, `'system'`, `'light'` or `'dark'`,
and follows the browser's `prefers-color-scheme` while the choice is
`'system'`. It puts the scheme that shows on `<html>` in the ways you pick:
an attribute, a class, and the `color-scheme` property.

```ts
const colorScheme = createColorScheme({
  storage: createLocalStorage(),
  attribute: 'data-color-scheme',
  shouldSetColorScheme: true,
});

colorScheme.apply(); // once, in the browser
colorScheme.set('dark');
```

```css
:root[data-color-scheme='dark'] {
  --background: #111;
  --text: #eee;
}
```

| Option                 | Type                                | Default          | What it does                                                                                       |
| ---------------------- | ----------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| `storage`              | `ValueStorage \| null`              | none             | Where the choice is kept, as plain text.                                                           |
| `key`                  | `string`                            | `'color-scheme'` | The key the choice is saved under.                                                                 |
| `defaultValue`         | `'system' \| 'light' \| 'dark'`     | `'system'`       | The choice while none is saved.                                                                    |
| `attribute`            | `string`                            | none             | The attribute on `<html>` that gets `light` or `dark`.                                             |
| `classNames`           | `{ light?: string; dark?: string }` | none             | A class on `<html>` for each scheme, like Tailwind's `{ dark: 'dark' }`.                           |
| `shouldSetColorScheme` | `boolean`                           | `false`          | Set `<html>`'s `color-scheme`, so form controls, scrollbars and `light-dark()` follow the scheme.  |
| `initialSystem`        | `'light' \| 'dark' \| null`         | `null`           | What the server takes the browser to prefer, like a `Sec-CH-Prefers-Color-Scheme` header's answer. |
| `view`                 | `Window`                            | The page's       | The window to read and write, like a frame's.                                                      |

`get()` returns the state, the same object until something changes:

| Field      | Type                            | What it holds                                                       |
| ---------- | ------------------------------- | ------------------------------------------------------------------- |
| `value`    | `'system' \| 'light' \| 'dark'` | What people chose.                                                  |
| `system`   | `'light' \| 'dark' \| null`     | What the browser prefers. `null` on the server, where nobody knows. |
| `resolved` | `'light' \| 'dark' \| null`     | What shows: `value`, or `system` while the choice is `'system'`.    |

- **`set(value)`** changes the choice and saves it, and returns whether it
  changed.
- **`subscribe(listener)`** calls `listener` with the state after every
  change, to the choice or the browser's preference.
- **`apply()`** writes the scheme that shows on `<html>` now and after
  every change, and returns the function that stops it. It leaves `<html>`
  as it is when it stops.
- **`script()`** returns the inline script that does what `apply()` does
  before the first paint (see below).
- **`getServerValue()`** is what the server renders: the choice a cookie
  keeps, with `initialSystem` as the browser's preference.

A theme switch flips what shows, and goes back to following the system
when that's the scheme the system uses:

```ts
function toggle() {
  const { resolved, system } = colorScheme.get();
  const next = resolved === 'dark' ? 'light' : 'dark';
  colorScheme.set(next === system ? 'system' : next);
}
```

With [UniAria's default styles](../guide/theming.mdx#schemes), pass
`attribute: 'data-uni-scheme'`: the palette follows it.

### No flash on load

A page that applies the scheme from a script that loads with the app
paints in the default scheme first. Render `script()` in `<head>`, before
the stylesheets. It reads the saved choice and the browser's preference as
the page loads and writes `<html>` the way `apply()` does:

```html
<head>
  <script>
    /* colorScheme.script() */
  </script>
  <link rel="stylesheet" href="/app.css" />
</head>
```

It reads the storages from `createLocalStorage`, `createSessionStorage` and
`createCookieStorage`, and leaves `<html>` alone if anything fails. Add your
Content Security Policy's nonce to the `<script>` if it asks for one. Call
`apply()` once the app runs, so `<html>` follows later changes.

## createPointerKind

```ts
createPointerKind(options?: PointerKindOptions): PointerKind
```

A pointer kind says whether people use a finger or a mouse, and whether it
can hover, for behavior like opening details on a tap where nothing
hovers. It reads the `pointer` and `hover` media features, which describe
the device, and the last pointer people pressed with, so a laptop with a
touch screen follows the hand in use.

```ts
const pointerKind = createPointerKind();

pointerKind.subscribe(({ canHover }) => {
  details.dataset.opensOn = canHover ? 'hover' : 'press';
});
```

| Field         | Type                                   | What it holds                                                                                                   |
| ------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `pointerType` | `'mouse' \| 'touch' \| 'pen' \| null`  | The last pointer people pressed with, or before one, a guess from the main pointer: `touch` when it's coarse.   |
| `canHover`    | `boolean \| null`                      | Whether that pointer can hover: a mouse can and a finger can't. Before a press, and for a pen, `hover` decides. |
| `pointer`     | `'fine' \| 'coarse' \| 'none' \| null` | The main pointer's precision, `(pointer: …)`: `coarse` on a phone.                                              |
| `anyPointer`  | `'fine' \| 'coarse' \| 'none' \| null` | The most precise pointer attached, `(any-pointer: …)`: `fine` for a tablet with a trackpad.                     |
| `hover`       | `'hover' \| 'none' \| null`            | Whether the main pointer can hover, `(hover: …)`.                                                               |
| `anyHover`    | `'hover' \| 'none' \| null`            | Whether any pointer attached can hover, `(any-hover: …)`.                                                       |

`null` means unknown: everything is `null` on the server. The last press
counts only while something subscribes.

| Option    | Type                        | What it does                                                                      |
| --------- | --------------------------- | --------------------------------------------------------------------------------- |
| `initial` | `Partial<PointerKindState>` | What the server renders, like a guess from the request. The rest follows from it. |
| `view`    | `Window`                    | The window to read, like a frame's. The page's by default.                        |

Style with the media queries instead, `@media (hover: hover)`: they are
right from the first paint. For whether a popup should show as a bottom
sheet, use `isSmallTouchScreen()` from
[`@uniaria/core/dom`](./dom.md).

## Read it in a component

A preference, a color scheme and a pointer kind each have `get()`,
`subscribe()` and `getServerValue()`, so one pattern reads any of them.

In React, `useSyncExternalStore` takes the three functions:

```tsx
import { useSyncExternalStore } from 'react';

const { resolved } = useSyncExternalStore(
  colorScheme.subscribe,
  colorScheme.get,
  colorScheme.getServerValue,
);
```

In Vue, start from the server's value and catch up once mounted, so
hydration matches:

```ts
import { onMounted, onUnmounted, shallowRef } from 'vue';

const scheme = shallowRef(colorScheme.getServerValue());
let stop = () => {};
onMounted(() => {
  scheme.value = colorScheme.get();
  stop = colorScheme.subscribe((state) => (scheme.value = state));
});
onUnmounted(() => stop());
```

On a page without a framework, read `get()` and `subscribe()`.

## Server rendering

The server can read cookies, but not localStorage or sessionStorage. Pick
by what depends on the value:

| What depends on it            | Do this                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The color scheme              | Render `script()` in `<head>`. It is right before the first paint, from any storage.                                  |
| Styles, from an attribute     | Keep the value in a cookie and render the attribute on the server. From localStorage, it comes after the first paint. |
| Content the server renders    | Keep the value in a cookie, and create the storage per request with the `Cookie` header.                              |
| Content that may change later | Render from `getServerValue()`, and let the component catch up after hydration (see above).                           |

For a cookie, create the storage and what uses it for each request, never
in a module, so visitors don't share a value:

```tsx
// In the request handler.
const colorScheme = createColorScheme({
  storage: createCookieStorage({ cookie: request.headers.get('cookie') }),
  attribute: 'data-color-scheme',
});
const { resolved } = colorScheme.getServerValue();

// `resolved` is null while the choice is 'system': the script resolves it.
<html data-color-scheme={resolved ?? undefined} suppressHydrationWarning>
  <head>
    <script dangerouslySetInnerHTML={{ __html: colorScheme.script() }} />
  </head>
  …
</html>;
```

The script writes `<html>` before your framework hydrates it, so tell the
framework the attributes may differ: `suppressHydrationWarning` on
`<html>` in React, `data-allow-mismatch="attribute"` in Vue. In the
browser, the same code reads `document.cookie`, so both sides agree.

## Types

`ValueStorage`, `StorageKind`, `CookieStorageOptions`, `Preference<Value>`,
`PreferenceOptions<Value>`, `ColorScheme`, `ColorSchemeOptions`,
`ColorSchemeState`, `ColorSchemeValue`, `ResolvedColorScheme`,
`PointerKind`, `PointerKindOptions`, `PointerKindState`, `PointerPrecision`
and `PointerType`.
