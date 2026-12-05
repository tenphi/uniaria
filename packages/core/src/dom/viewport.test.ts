import { describe, expect, it } from 'vitest';

import { inputHints } from './input-hints';
import { isSmallTouchScreen } from './viewport';

describe('isSmallTouchScreen', () => {
  const view = (matching: string) => ({
    matchMedia: (query: string) =>
      ({ matches: query === matching }) as MediaQueryList,
  });

  it('asks for a narrow screen with a coarse pointer', () => {
    expect(
      isSmallTouchScreen(view('(max-width: 640px) and (pointer: coarse)')),
    ).toBe(true);
    expect(isSmallTouchScreen(view('(pointer: coarse)'))).toBe(false);
  });

  it('says no without a window, as on the server', () => {
    expect(isSmallTouchScreen()).toBe(false);
    expect(isSmallTouchScreen(null)).toBe(false);
  });
});

describe('inputHints', () => {
  it('gives each kind of field its keys, autofill and corrections', () => {
    expect(inputHints('email')).toEqual({
      inputMode: 'email',
      autoComplete: 'email',
      autoCapitalize: 'none',
      autoCorrect: 'off',
      spellCheck: 'false',
    });
    expect(inputHints('one-time-code')).toMatchObject({
      inputMode: 'numeric',
      autoComplete: 'one-time-code',
    });
    expect(inputHints('message')).toMatchObject({
      enterKeyHint: 'send',
      autoCorrect: 'on',
      spellCheck: 'true',
    });
  });

  it('leaves a search query as typed', () => {
    expect(inputHints('search')).toEqual({
      inputMode: 'search',
      enterKeyHint: 'search',
      autoComplete: 'off',
      autoCapitalize: 'none',
      autoCorrect: 'off',
      spellCheck: 'false',
    });
  });

  it('lets the Return key say something else, and hands out copies', () => {
    expect(inputHints('search', { enter: 'go' }).enterKeyHint).toBe('go');
    const hints = inputHints('tel');
    hints.autoComplete = 'off';
    expect(inputHints('tel').autoComplete).toBe('tel');
  });
});
