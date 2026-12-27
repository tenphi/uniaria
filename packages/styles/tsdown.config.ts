import { defineConfig } from 'tsdown';

import type { generate as Generate } from './src/generate';

// Every entry here but `generate` needs a matching `exports` entry in
// package.json.
export default defineConfig({
  entry: {
    index: 'src/index.ts',
    button: 'src/components/button.ts',
    'toggle-button': 'src/components/toggle-button.ts',
    checkbox: 'src/components/checkbox.ts',
    switch: 'src/components/switch.ts',
    radio: 'src/components/radio.ts',
    'checkbox-group': 'src/components/checkbox-group.ts',
    'radio-group': 'src/components/radio-group.ts',
    'color-area': 'src/components/color-area.ts',
    'color-channel-field': 'src/components/color-channel-field.ts',
    'color-field': 'src/components/color-field.ts',
    'color-picker': 'src/components/color-picker.ts',
    'color-slider': 'src/components/color-slider.ts',
    'color-swatch-group': 'src/components/color-swatch-group.ts',
    rating: 'src/components/rating.ts',
    field: 'src/components/field.ts',
    fieldset: 'src/components/fieldset.ts',
    'text-field': 'src/components/text-field.ts',
    'number-field': 'src/components/number-field.ts',
    'file-field': 'src/components/file-field.ts',
    'one-time-code-field': 'src/components/one-time-code-field.ts',
    listbox: 'src/components/listbox.ts',
    select: 'src/components/select.ts',
    autocomplete: 'src/components/autocomplete.ts',
    combobox: 'src/components/combobox.ts',
    dialog: 'src/components/dialog.ts',
    drawer: 'src/components/drawer.ts',
    popover: 'src/components/popover.ts',
    tooltip: 'src/components/tooltip.ts',
    tabs: 'src/components/tabs.ts',
    slider: 'src/components/slider.ts',
    progress: 'src/components/progress.ts',
    meter: 'src/components/meter.ts',
    splitter: 'src/components/splitter.ts',
    toolbar: 'src/components/toolbar.ts',
    disclosure: 'src/components/disclosure.ts',
    'disclosure-group': 'src/components/disclosure-group.ts',
    'menu-list': 'src/components/menu-list.ts',
    'command-list': 'src/components/command-list.ts',
    'command-palette': 'src/components/command-palette.ts',
    menu: 'src/components/menu.ts',
    'tag-group': 'src/components/tag-group.ts',
    'toast-region': 'src/components/toast-region.ts',
    calendar: 'src/components/calendar.ts',
    'date-field': 'src/components/date-field.ts',
    'time-field': 'src/components/time-field.ts',
    'date-picker': 'src/components/date-picker.ts',
    'tag-field': 'src/components/tag-field.ts',
    tree: 'src/components/tree.ts',
    build: 'src/build.ts',
    palette: 'src/palette/index.ts',
    tasty: 'src/plugin.ts',
    'tasty.config': 'tasty.config.ts',
    // Internal: the hook below runs it.
    generate: 'src/generate.ts',
  },
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  clean: true,
  // `build` and `generate` run in Node. The plugin's default palette is
  // the data the hook writes, not the source, which runs Glaze.
  deps: { neverBundle: [/^node:/, '#default-palette'] },
  hooks: {
    // The prebuilt CSS and the default palette's data, from the same
    // source (spec: Build). Built first:
    // Node loads this config, and can't import the sources' extensionless
    // paths.
    async 'build:done'() {
      // Not a literal: typechecking runs before the build too.
      const entry = './dist/generate.js';
      const { generate } = (await import(entry)) as {
        generate: typeof Generate;
      };
      generate('dist');
    },
  },
});
