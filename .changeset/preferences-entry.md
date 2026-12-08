---
'@uniaria/core': minor
---

New entry `@uniaria/core/preferences`: `createLocalStorage`, `createSessionStorage` and `createCookieStorage` keep text under keys between visits, safe on the server and where storage is blocked, and in step across tabs. `createPreference` keeps a typed value in one, with a default, parsing, validation and subscribers. `createColorScheme` keeps a choice of light, dark or the system's, follows `prefers-color-scheme`, and writes the scheme on `<html>` as an attribute, a class or `color-scheme`, with an inline script that does so before the first paint. `createPointerKind` tells a finger from a mouse, and whether it can hover.
