/*
 * Adapted from UI SDK (packages/core/src/foundation/forms/input-hints.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Input hints (issue #125): what a field offers as someone types, by kind
 * of field: a phone's keys and Return key, autofill, and capitals,
 * corrections and spelling marks. UI SDK's `inputHints`, with corrections
 * off in a search field, as Cube UI Kit's search inputs have them.
 *
 * The names are spelled as React spells them (`inputMode`, `autoComplete`),
 * because React wants them so and HTML reads attribute names in any case.
 * Vue sets each as an attribute, or as the property of the same name
 * (`inputMode`, `enterKeyHint`), so `spellCheck` and `autoCorrect` never
 * reach the boolean properties that would read `"false"` as true.
 */

/** What a phone labels the Return key, through `enterkeyhint`. */
export type EnterKeyHint =
  'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';

/** The kinds of field `inputHints` knows. */
export type InputHintKind =
  | 'search'
  | 'email'
  | 'tel'
  | 'url'
  | 'one-time-code'
  | 'numeric'
  | 'decimal'
  | 'name'
  | 'username'
  | 'current-password'
  | 'new-password'
  | 'postal-code'
  | 'message';

/** The attributes `inputHints` returns. */
export interface InputHints {
  inputMode?: 'search' | 'email' | 'tel' | 'url' | 'numeric' | 'decimal';
  enterKeyHint?: EnterKeyHint;
  autoComplete?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: 'on' | 'off';
  spellCheck?: 'true' | 'false';
}

export interface InputHintOptions {
  /** What the Return key says, like `'next'` for a field with more after it. Replaces the kind's own. */
  enter?: EnterKeyHint;
}

/** Typed exactly as meant, like an address or a code. */
const EXACT = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: 'false',
} as const;

const KINDS: Readonly<Record<InputHintKind, InputHints>> = {
  search: {
    inputMode: 'search',
    enterKeyHint: 'search',
    autoComplete: 'off',
    autoCapitalize: 'none',
    // A query is often a name that a correction would change (Cube UI Kit's
    // search inputs; UI SDK leaves corrections on).
    autoCorrect: 'off',
    spellCheck: 'false',
  },
  email: { inputMode: 'email', autoComplete: 'email', ...EXACT },
  tel: { inputMode: 'tel', autoComplete: 'tel' },
  url: { inputMode: 'url', autoComplete: 'url', ...EXACT },
  'one-time-code': {
    inputMode: 'numeric',
    autoComplete: 'one-time-code',
    ...EXACT,
  },
  numeric: { inputMode: 'numeric', autoComplete: 'off' },
  decimal: { inputMode: 'decimal', autoComplete: 'off' },
  name: {
    autoComplete: 'name',
    autoCapitalize: 'words',
    autoCorrect: 'off',
    spellCheck: 'false',
  },
  username: { autoComplete: 'username', ...EXACT },
  'current-password': { autoComplete: 'current-password', ...EXACT },
  'new-password': { autoComplete: 'new-password', ...EXACT },
  'postal-code': {
    autoComplete: 'postal-code',
    autoCapitalize: 'characters',
    autoCorrect: 'off',
    spellCheck: 'false',
  },
  message: {
    enterKeyHint: 'send',
    autoComplete: 'off',
    autoCapitalize: 'sentences',
    autoCorrect: 'on',
    spellCheck: 'true',
  },
};

/**
 * The attributes that suit a field of `kind`. Spread them on an `<input>`
 * or `<textarea>`; your own attributes after them win.
 */
export function inputHints(
  kind: InputHintKind,
  options: InputHintOptions = {},
): InputHints {
  const hints: InputHints = { ...KINDS[kind] };
  if (options.enter) hints.enterKeyHint = options.enter;
  return hints;
}
