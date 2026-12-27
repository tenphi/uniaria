import { describe, expect, it } from 'vitest';

/**
 * The adapter must import in Node without a DOM (design decision 7), and so
 * must each component's entry of named hooks.
 */
const entries = {
  '@uniaria/react': () => import('./index'),
  '@uniaria/react/button': () => import('./button'),
  '@uniaria/react/toggle-button': () => import('./toggle-button'),
  '@uniaria/react/field': () => import('./field'),
  '@uniaria/react/fieldset': () => import('./fieldset'),
  '@uniaria/react/text-input': () => import('./text-input'),
  '@uniaria/react/number-input': () => import('./number-input'),
  '@uniaria/react/text-field': () => import('./text-field'),
  '@uniaria/react/number-field': () => import('./number-field'),
  '@uniaria/react/one-time-code-field': () => import('./one-time-code-field'),
  '@uniaria/react/checkbox': () => import('./checkbox'),
  '@uniaria/react/checkbox-group': () => import('./checkbox-group'),
  '@uniaria/react/switch': () => import('./switch'),
  '@uniaria/react/radio': () => import('./radio'),
  '@uniaria/react/radio-group': () => import('./radio-group'),
  '@uniaria/react/color-area': () => import('./color-area'),
  '@uniaria/react/color-channel-field': () => import('./color-channel-field'),
  '@uniaria/react/color-field': () => import('./color-field'),
  '@uniaria/react/color-picker': () => import('./color-picker'),
  '@uniaria/react/color-slider': () => import('./color-slider'),
  '@uniaria/react/color-swatch-group': () => import('./color-swatch-group'),
  '@uniaria/react/rating': () => import('./rating'),
  '@uniaria/react/dialog': () => import('./dialog'),
  '@uniaria/react/drawer': () => import('./drawer'),
  '@uniaria/react/popover': () => import('./popover'),
  '@uniaria/react/tooltip': () => import('./tooltip'),
  '@uniaria/react/listbox': () => import('./listbox'),
  '@uniaria/react/select': () => import('./select'),
  '@uniaria/react/autocomplete': () => import('./autocomplete'),
  '@uniaria/react/combobox': () => import('./combobox'),
  '@uniaria/react/form': () => import('./form'),
  '@uniaria/react/tabs': () => import('./tabs'),
  '@uniaria/react/disclosure': () => import('./disclosure'),
  '@uniaria/react/disclosure-group': () => import('./disclosure-group'),
  '@uniaria/react/async-options': () => import('./async-options'),
  '@uniaria/react/motion': () => import('./motion'),
  '@uniaria/react/slider': () => import('./slider'),
  '@uniaria/react/splitter': () => import('./splitter'),
  '@uniaria/react/toolbar': () => import('./toolbar'),
  '@uniaria/react/menu-list': () => import('./menu-list'),
  '@uniaria/react/tag-group': () => import('./tag-group'),
  '@uniaria/react/toast-region': () => import('./toast-region'),
  '@uniaria/react/file-field': () => import('./file-field'),
  '@uniaria/react/progress': () => import('./progress'),
  '@uniaria/react/meter': () => import('./meter'),
  '@uniaria/react/calendar': () => import('./calendar'),
  '@uniaria/react/date-input': () => import('./date-input'),
  '@uniaria/react/date-field': () => import('./date-field'),
  '@uniaria/react/time-input': () => import('./time-input'),
  '@uniaria/react/time-field': () => import('./time-field'),
  '@uniaria/react/date-picker': () => import('./date-picker'),
  '@uniaria/react/tag-field': () => import('./tag-field'),
  '@uniaria/react/menu': () => import('./menu'),
  '@uniaria/react/command-list': () => import('./command-list'),
  '@uniaria/react/command-palette': () => import('./command-palette'),
  '@uniaria/react/tree': () => import('./tree'),
};

describe('SSR safety', () => {
  it('runs without a DOM', () => {
    expect(typeof document).toBe('undefined');
  });

  it.each(Object.entries(entries))('imports %s', async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });
});
