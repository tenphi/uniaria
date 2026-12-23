import { defineConfig } from 'tsdown';

// Every entry here needs a matching `exports` entry in package.json and a line
// in src/ssr-safety.test.ts: one per component, for its named hooks.
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    button: 'src/button.ts',
    'toggle-button': 'src/toggle-button.ts',
    field: 'src/field.ts',
    fieldset: 'src/fieldset.ts',
    'text-input': 'src/text-input.ts',
    'text-field': 'src/text-field.ts',
    'number-input': 'src/number-input.ts',
    'number-field': 'src/number-field.ts',
    checkbox: 'src/checkbox.ts',
    'checkbox-group': 'src/checkbox-group.ts',
    switch: 'src/switch.ts',
    radio: 'src/radio.ts',
    'radio-group': 'src/radio-group.ts',
    dialog: 'src/dialog.ts',
    popover: 'src/popover.ts',
    tooltip: 'src/tooltip.ts',
    listbox: 'src/listbox.ts',
    select: 'src/select.ts',
    autocomplete: 'src/autocomplete.ts',
    combobox: 'src/combobox.ts',
    form: 'src/form.ts',
    tabs: 'src/tabs.ts',
    disclosure: 'src/disclosure.ts',
    'disclosure-group': 'src/disclosure-group.ts',
    'async-options': 'src/async-options.ts',
    motion: 'src/motion.ts',
    slider: 'src/slider.ts',
    splitter: 'src/splitter.ts',
    toolbar: 'src/toolbar.ts',
    'menu-list': 'src/menu-list.ts',
    'tag-group': 'src/tag-group.ts',
    'toast-region': 'src/toast-region.ts',
    calendar: 'src/calendar.ts',
    'date-input': 'src/date-input.ts',
    'date-field': 'src/date-field.ts',
    'time-input': 'src/time-input.ts',
    'time-field': 'src/time-field.ts',
    'date-picker': 'src/date-picker.ts',
    'tag-field': 'src/tag-field.ts',
    menu: 'src/menu.ts',
    tree: 'src/tree.ts',
  },
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  clean: true,
  // Hooks and a context, so client-only: the directive lets a React Server
  // Component import from here and render `OwnerProvider`. A banner, as
  // Rolldown recommends; it warns about a directive in the source.
  outputOptions: {
    banner: "'use client';",
    // JSDoc stays in the declarations, where editors read it.
    comments: { jsdoc: false, legal: true, annotation: true },
  },
});
