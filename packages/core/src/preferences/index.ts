/**
 * `@uniaria/core/preferences` (owner, 2026-12-08, #362): what a page keeps
 * about the person using it, outside any component. Storages that keep
 * text under keys between visits, typed preferences saved in them, a light
 * or dark color scheme, and the pointer in use. Framework-free: React reads
 * any of them with `useSyncExternalStore`, Vue with a `shallowRef`.
 */

export {
  createCookieStorage,
  createLocalStorage,
  createSessionStorage,
} from './storage';
export type {
  CookieStorageOptions,
  StorageKind,
  ValueStorage,
} from './storage';
export { createPreference } from './preference';
export type { Preference, PreferenceOptions } from './preference';
export { createColorScheme } from './color-scheme';
export type {
  ColorScheme,
  ColorSchemeOptions,
  ColorSchemeState,
  ColorSchemeValue,
  ResolvedColorScheme,
} from './color-scheme';
export { createPointerKind } from './pointer-kind';
export type {
  PointerKind,
  PointerKindOptions,
  PointerKindState,
  PointerPrecision,
  PointerType,
} from './pointer-kind';
