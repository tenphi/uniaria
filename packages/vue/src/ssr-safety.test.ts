import { describe, expect, it } from 'vitest';

/**
 * The adapter must import in Node without a DOM (design decision 7), and so
 * must each component's entry of named hooks.
 */
const entries = {
  '@uniaria/vue': () => import('./index'),
  '@uniaria/vue/button': () => import('./button'),
  '@uniaria/vue/toggle-button': () => import('./toggle-button'),
  '@uniaria/vue/field': () => import('./field'),
  '@uniaria/vue/fieldset': () => import('./fieldset'),
  '@uniaria/vue/text-input': () => import('./text-input'),
  '@uniaria/vue/number-input': () => import('./number-input'),
  '@uniaria/vue/text-field': () => import('./text-field'),
  '@uniaria/vue/number-field': () => import('./number-field'),
  '@uniaria/vue/one-time-code-field': () => import('./one-time-code-field'),
  '@uniaria/vue/checkbox': () => import('./checkbox'),
  '@uniaria/vue/checkbox-group': () => import('./checkbox-group'),
  '@uniaria/vue/switch': () => import('./switch'),
  '@uniaria/vue/radio': () => import('./radio'),
  '@uniaria/vue/radio-group': () => import('./radio-group'),
  '@uniaria/vue/color-area': () => import('./color-area'),
  '@uniaria/vue/color-channel-field': () => import('./color-channel-field'),
  '@uniaria/vue/color-field': () => import('./color-field'),
  '@uniaria/vue/color-picker': () => import('./color-picker'),
  '@uniaria/vue/color-slider': () => import('./color-slider'),
  '@uniaria/vue/color-swatch-group': () => import('./color-swatch-group'),
  '@uniaria/vue/rating': () => import('./rating'),
  '@uniaria/vue/dialog': () => import('./dialog'),
  '@uniaria/vue/drawer': () => import('./drawer'),
  '@uniaria/vue/popover': () => import('./popover'),
  '@uniaria/vue/tooltip': () => import('./tooltip'),
  '@uniaria/vue/listbox': () => import('./listbox'),
  '@uniaria/vue/select': () => import('./select'),
  '@uniaria/vue/autocomplete': () => import('./autocomplete'),
  '@uniaria/vue/combobox': () => import('./combobox'),
  '@uniaria/vue/form': () => import('./form'),
  '@uniaria/vue/tabs': () => import('./tabs'),
  '@uniaria/vue/disclosure': () => import('./disclosure'),
  '@uniaria/vue/disclosure-group': () => import('./disclosure-group'),
  '@uniaria/vue/async-options': () => import('./async-options'),
  '@uniaria/vue/motion': () => import('./motion'),
  '@uniaria/vue/slider': () => import('./slider'),
  '@uniaria/vue/splitter': () => import('./splitter'),
  '@uniaria/vue/toolbar': () => import('./toolbar'),
  '@uniaria/vue/menu-list': () => import('./menu-list'),
  '@uniaria/vue/tag-group': () => import('./tag-group'),
  '@uniaria/vue/toast-region': () => import('./toast-region'),
  '@uniaria/vue/file-field': () => import('./file-field'),
  '@uniaria/vue/progress': () => import('./progress'),
  '@uniaria/vue/meter': () => import('./meter'),
  '@uniaria/vue/calendar': () => import('./calendar'),
  '@uniaria/vue/date-input': () => import('./date-input'),
  '@uniaria/vue/date-field': () => import('./date-field'),
  '@uniaria/vue/time-input': () => import('./time-input'),
  '@uniaria/vue/time-field': () => import('./time-field'),
  '@uniaria/vue/date-picker': () => import('./date-picker'),
  '@uniaria/vue/tag-field': () => import('./tag-field'),
  '@uniaria/vue/menu': () => import('./menu'),
  '@uniaria/vue/command-list': () => import('./command-list'),
  '@uniaria/vue/command-palette': () => import('./command-palette'),
  '@uniaria/vue/tree': () => import('./tree'),
};

describe('SSR safety', () => {
  it('runs without a DOM', () => {
    expect(typeof document).toBe('undefined');
  });

  it.each(Object.entries(entries))('imports %s', async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });
});
