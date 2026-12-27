import { describe, expect, it } from 'vitest';

/**
 * Every public entry must import in Node without a DOM: nothing may touch
 * `document` or `window` at module scope (design decision 7). Add each new
 * entry from tsdown.config.ts here.
 */
const entries = {
  '@uniaria/core': () => import('./index'),
  '@uniaria/core/dom': () => import('./dom/index'),
  '@uniaria/core/collections': () => import('./collections/index'),
  '@uniaria/core/button': () => import('./components/button/index'),
  '@uniaria/core/toggle-button': () =>
    import('./components/toggle-button/index'),
  '@uniaria/core/field': () => import('./components/field/index'),
  '@uniaria/core/fieldset': () => import('./components/fieldset/index'),
  '@uniaria/core/text-input': () => import('./components/text-input/index'),
  '@uniaria/core/number-input': () => import('./components/number-input/index'),
  '@uniaria/core/text-field': () => import('./components/text-field/index'),
  '@uniaria/core/checkbox': () => import('./components/checkbox/index'),
  '@uniaria/core/checkbox-group': () =>
    import('./components/checkbox-group/index'),
  '@uniaria/core/switch': () => import('./components/switch/index'),
  '@uniaria/core/radio': () => import('./components/radio/index'),
  '@uniaria/core/radio-group': () => import('./components/radio-group/index'),
  '@uniaria/core/color-area': () => import('./components/color-area/index'),
  '@uniaria/core/color-channel-field': () =>
    import('./components/color-channel-field/index'),
  '@uniaria/core/color-field': () => import('./components/color-field/index'),
  '@uniaria/core/color-picker': () => import('./components/color-picker/index'),
  '@uniaria/core/color-slider': () => import('./components/color-slider/index'),
  '@uniaria/core/color-swatch-group': () =>
    import('./components/color-swatch-group/index'),
  '@uniaria/core/rating': () => import('./components/rating/index'),
  '@uniaria/core/dialog': () => import('./components/dialog/index'),
  '@uniaria/core/drawer': () => import('./components/drawer/index'),
  '@uniaria/core/popover': () => import('./components/popover/index'),
  '@uniaria/core/tooltip': () => import('./components/tooltip/index'),
  '@uniaria/core/number-field': () => import('./components/number-field/index'),
  '@uniaria/core/one-time-code-field': () =>
    import('./components/one-time-code-field/index'),
  '@uniaria/core/listbox': () => import('./components/listbox/index'),
  '@uniaria/core/select': () => import('./components/select/index'),
  '@uniaria/core/autocomplete': () => import('./components/autocomplete/index'),
  '@uniaria/core/combobox': () => import('./components/combobox/index'),
  '@uniaria/core/form': () => import('./components/form/index'),
  '@uniaria/core/tabs': () => import('./components/tabs/index'),
  '@uniaria/core/disclosure': () => import('./components/disclosure/index'),
  '@uniaria/core/disclosure-group': () =>
    import('./components/disclosure-group/index'),
  '@uniaria/core/slider': () => import('./components/slider/index'),
  '@uniaria/core/splitter': () => import('./components/splitter/index'),
  '@uniaria/core/toolbar': () => import('./components/toolbar/index'),
  '@uniaria/core/menu-list': () => import('./components/menu-list/index'),
  '@uniaria/core/menu': () => import('./components/menu/index'),
  '@uniaria/core/command-list': () => import('./components/command-list/index'),
  '@uniaria/core/command-palette': () =>
    import('./components/command-palette/index'),
  '@uniaria/core/tag-group': () => import('./components/tag-group/index'),
  '@uniaria/core/toast-region': () => import('./components/toast-region/index'),
  '@uniaria/core/file-field': () => import('./components/file-field/index'),
  '@uniaria/core/progress': () => import('./components/progress/index'),
  '@uniaria/core/meter': () => import('./components/meter/index'),
  '@uniaria/core/calendar': () => import('./components/calendar/index'),
  '@uniaria/core/date-input': () => import('./components/date-input/index'),
  '@uniaria/core/date-field': () => import('./components/date-field/index'),
  '@uniaria/core/time-input': () => import('./components/time-input/index'),
  '@uniaria/core/time-field': () => import('./components/time-field/index'),
  '@uniaria/core/date-picker': () => import('./components/date-picker/index'),
  '@uniaria/core/tag-field': () => import('./components/tag-field/index'),
  '@uniaria/core/tree': () => import('./components/tree/index'),
  '@uniaria/core/virtual': () => import('./virtual/index'),
  '@uniaria/core/agent': () => import('./agent/index'),
  '@uniaria/core/history': () => import('./history/index'),
  '@uniaria/core/async-options': () => import('./async-options/index'),
  '@uniaria/core/colors': () => import('./colors/index'),
  '@uniaria/core/dates': () => import('./dates/index'),
  '@uniaria/core/gesture': () => import('./gesture/index'),
  '@uniaria/core/motion': () => import('./motion/index'),
  '@uniaria/core/preferences': () => import('./preferences/index'),
};

describe('SSR safety', () => {
  it('runs without a DOM', () => {
    expect(typeof document).toBe('undefined');
  });

  it.each(Object.entries(entries))('imports %s', async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });
});
