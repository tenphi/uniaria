import { describe, expect, it } from 'vitest';

/**
 * The adapter must import in Node without a DOM: element classes extend
 * `HTMLElement`, so they are created inside `defineElement()`, never at module
 * scope (design decision 7).
 */
const entries = {
  '@uniaria/elements': () => import('./index'),
  '@uniaria/elements/button': () => import('./button'),
  '@uniaria/elements/toggle-button': () => import('./toggle-button'),
  '@uniaria/elements/field': () => import('./field'),
  '@uniaria/elements/fieldset': () => import('./fieldset'),
  '@uniaria/elements/text-field': () => import('./text-field'),
  '@uniaria/elements/checkbox': () => import('./checkbox'),
  '@uniaria/elements/checkbox-group': () => import('./checkbox-group'),
  '@uniaria/elements/switch': () => import('./switch'),
  '@uniaria/elements/radio': () => import('./radio'),
  '@uniaria/elements/radio-group': () => import('./radio-group'),
  '@uniaria/elements/color-area': () => import('./color-area'),
  '@uniaria/elements/color-channel-field': () =>
    import('./color-channel-field'),
  '@uniaria/elements/color-field': () => import('./color-field'),
  '@uniaria/elements/color-picker': () => import('./color-picker'),
  '@uniaria/elements/color-slider': () => import('./color-slider'),
  '@uniaria/elements/color-swatch-group': () => import('./color-swatch-group'),
  '@uniaria/elements/rating': () => import('./rating'),
  '@uniaria/elements/dialog': () => import('./dialog'),
  '@uniaria/elements/drawer': () => import('./drawer'),
  '@uniaria/elements/popover': () => import('./popover'),
  '@uniaria/elements/tooltip': () => import('./tooltip'),
  '@uniaria/elements/number-field': () => import('./number-field'),
  '@uniaria/elements/one-time-code-field': () =>
    import('./one-time-code-field'),
  '@uniaria/elements/listbox': () => import('./listbox'),
  '@uniaria/elements/select': () => import('./select'),
  '@uniaria/elements/autocomplete': () => import('./autocomplete'),
  '@uniaria/elements/combobox': () => import('./combobox'),
  '@uniaria/elements/form': () => import('./form'),
  '@uniaria/elements/tabs': () => import('./tabs'),
  '@uniaria/elements/disclosure': () => import('./disclosure'),
  '@uniaria/elements/disclosure-group': () => import('./disclosure-group'),
  '@uniaria/elements/slider': () => import('./slider'),
  '@uniaria/elements/splitter': () => import('./splitter'),
  '@uniaria/elements/toolbar': () => import('./toolbar'),
  '@uniaria/elements/menu-list': () => import('./menu-list'),
  '@uniaria/elements/tag-group': () => import('./tag-group'),
  '@uniaria/elements/toast-region': () => import('./toast-region'),
  '@uniaria/elements/file-field': () => import('./file-field'),
  '@uniaria/elements/progress': () => import('./progress'),
  '@uniaria/elements/meter': () => import('./meter'),
  '@uniaria/elements/calendar': () => import('./calendar'),
  '@uniaria/elements/date-field': () => import('./date-field'),
  '@uniaria/elements/time-field': () => import('./time-field'),
  '@uniaria/elements/date-picker': () => import('./date-picker'),
  '@uniaria/elements/tag-field': () => import('./tag-field'),
  '@uniaria/elements/menu': () => import('./menu'),
  '@uniaria/elements/command-list': () => import('./command-list'),
  '@uniaria/elements/command-palette': () => import('./command-palette'),
  '@uniaria/elements/tree': () => import('./tree'),
};

describe('SSR safety', () => {
  it('runs without a DOM', () => {
    expect(typeof HTMLElement).toBe('undefined');
  });

  it.each(Object.entries(entries))('imports %s', async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });

  it('registers nothing where there are no custom elements', async () => {
    const { UniButton } = await import('./button');
    expect(UniButton).toBeUndefined();
    const { UniToggleButton } = await import('./toggle-button');
    expect(UniToggleButton).toBeUndefined();
    const { UniField } = await import('./field');
    expect(UniField).toBeUndefined();
    const { UniFieldset } = await import('./fieldset');
    expect(UniFieldset).toBeUndefined();
    const { UniTextField } = await import('./text-field');
    expect(UniTextField).toBeUndefined();
    const { UniCheckbox } = await import('./checkbox');
    expect(UniCheckbox).toBeUndefined();
    const { UniCheckboxGroup } = await import('./checkbox-group');
    expect(UniCheckboxGroup).toBeUndefined();
    const { UniSwitch } = await import('./switch');
    expect(UniSwitch).toBeUndefined();
    const { UniRadio } = await import('./radio');
    expect(UniRadio).toBeUndefined();
    const { UniRadioGroup } = await import('./radio-group');
    expect(UniRadioGroup).toBeUndefined();
    const { UniDialog } = await import('./dialog');
    expect(UniDialog).toBeUndefined();
    const { UniPopover } = await import('./popover');
    expect(UniPopover).toBeUndefined();
    const { UniTooltip } = await import('./tooltip');
    expect(UniTooltip).toBeUndefined();
    const { UniNumberField } = await import('./number-field');
    expect(UniNumberField).toBeUndefined();
    const { UniListbox } = await import('./listbox');
    expect(UniListbox).toBeUndefined();
    const { UniSelect } = await import('./select');
    expect(UniSelect).toBeUndefined();
    const { UniAutocomplete } = await import('./autocomplete');
    expect(UniAutocomplete).toBeUndefined();
    const { UniCombobox } = await import('./combobox');
    expect(UniCombobox).toBeUndefined();
    const { UniForm } = await import('./form');
    expect(UniForm).toBeUndefined();
    const { UniTabs } = await import('./tabs');
    expect(UniTabs).toBeUndefined();
    const { UniDisclosure } = await import('./disclosure');
    expect(UniDisclosure).toBeUndefined();
    const { UniDisclosureGroup } = await import('./disclosure-group');
    expect(UniDisclosureGroup).toBeUndefined();
    const { UniSlider } = await import('./slider');
    expect(UniSlider).toBeUndefined();
    const { UniSplitter } = await import('./splitter');
    expect(UniSplitter).toBeUndefined();
    const { UniToolbar } = await import('./toolbar');
    expect(UniToolbar).toBeUndefined();
    const { UniMenuList } = await import('./menu-list');
    expect(UniMenuList).toBeUndefined();
    const { UniMenu } = await import('./menu');
    expect(UniMenu).toBeUndefined();
    const { UniTagGroup } = await import('./tag-group');
    expect(UniTagGroup).toBeUndefined();
    const { UniTagField } = await import('./tag-field');
    expect(UniTagField).toBeUndefined();
    const { UniTree } = await import('./tree');
    expect(UniTree).toBeUndefined();
  });
});
