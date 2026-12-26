import { defineConfig } from 'tsdown';

// Every entry here needs a matching `exports` entry in package.json and a line
// in src/ssr-safety.test.ts, except `dom/dev` and `dom/dev.production`, which
// package.json `imports` maps `#dev` to.
export default defineConfig({
  // `virtual/index` bundles `@tanstack/virtual-core` (a pinned dev
  // dependency) with its development checks compiled out: its dist reads
  // `process.env.NODE_ENV`, which throws on a page with no bundler. Only its
  // files: UniAria's own warnings keep reading the consumer's NODE_ENV.
  //
  // `#dev` stays an import (package.json `imports`; #446), so the consumer's
  // bundler picks `dom/dev` or, with the `production` condition,
  // `dom/dev.production`, whose literal `false` drops every development
  // branch and warning.
  deps: {
    alwaysBundle: ['@tanstack/virtual-core'],
    neverBundle: ['#dev'],
  },
  plugins: [
    {
      name: 'virtual-core-production',
      transform(code, id) {
        if (!id.includes('@tanstack/virtual-core')) return null;
        // Same length, so the source map stays exact.
        return {
          code: code.replaceAll(
            'process.env.NODE_ENV',
            '"production"'.padEnd(20),
          ),
          map: null,
        };
      },
    },
  ],
  entry: {
    index: 'src/index.ts',
    'dom/index': 'src/dom/index.ts',
    'dom/dev': 'src/dom/dev.ts',
    'dom/dev.production': 'src/dom/dev.production.ts',
    'collections/index': 'src/collections/index.ts',
    'button/index': 'src/components/button/index.ts',
    'toggle-button/index': 'src/components/toggle-button/index.ts',
    'field/index': 'src/components/field/index.ts',
    'fieldset/index': 'src/components/fieldset/index.ts',
    'text-input/index': 'src/components/text-input/index.ts',
    'text-field/index': 'src/components/text-field/index.ts',
    'number-input/index': 'src/components/number-input/index.ts',
    'checkbox/index': 'src/components/checkbox/index.ts',
    'checkbox-group/index': 'src/components/checkbox-group/index.ts',
    'switch/index': 'src/components/switch/index.ts',
    'radio/index': 'src/components/radio/index.ts',
    'dialog/index': 'src/components/dialog/index.ts',
    'drawer/index': 'src/components/drawer/index.ts',
    'popover/index': 'src/components/popover/index.ts',
    'tooltip/index': 'src/components/tooltip/index.ts',
    'radio-group/index': 'src/components/radio-group/index.ts',
    'color-area/index': 'src/components/color-area/index.ts',
    'color-channel-field/index': 'src/components/color-channel-field/index.ts',
    'color-field/index': 'src/components/color-field/index.ts',
    'color-picker/index': 'src/components/color-picker/index.ts',
    'color-slider/index': 'src/components/color-slider/index.ts',
    'color-swatch-group/index': 'src/components/color-swatch-group/index.ts',
    'rating/index': 'src/components/rating/index.ts',
    'number-field/index': 'src/components/number-field/index.ts',
    'one-time-code-field/index': 'src/components/one-time-code-field/index.ts',
    'listbox/index': 'src/components/listbox/index.ts',
    'select/index': 'src/components/select/index.ts',
    'autocomplete/index': 'src/components/autocomplete/index.ts',
    'combobox/index': 'src/components/combobox/index.ts',
    'form/index': 'src/components/form/index.ts',
    'tabs/index': 'src/components/tabs/index.ts',
    'disclosure/index': 'src/components/disclosure/index.ts',
    'disclosure-group/index': 'src/components/disclosure-group/index.ts',
    'slider/index': 'src/components/slider/index.ts',
    'splitter/index': 'src/components/splitter/index.ts',
    'toolbar/index': 'src/components/toolbar/index.ts',
    'menu-list/index': 'src/components/menu-list/index.ts',
    'menu/index': 'src/components/menu/index.ts',
    'command-list/index': 'src/components/command-list/index.ts',
    'command-palette/index': 'src/components/command-palette/index.ts',
    'tag-group/index': 'src/components/tag-group/index.ts',
    'toast-region/index': 'src/components/toast-region/index.ts',
    'file-field/index': 'src/components/file-field/index.ts',
    'progress/index': 'src/components/progress/index.ts',
    'meter/index': 'src/components/meter/index.ts',
    'calendar/index': 'src/components/calendar/index.ts',
    'date-input/index': 'src/components/date-input/index.ts',
    'date-field/index': 'src/components/date-field/index.ts',
    'time-input/index': 'src/components/time-input/index.ts',
    'time-field/index': 'src/components/time-field/index.ts',
    'date-picker/index': 'src/components/date-picker/index.ts',
    'tag-field/index': 'src/components/tag-field/index.ts',
    'tree/index': 'src/components/tree/index.ts',
    'virtual/index': 'src/virtual/index.ts',
    'agent/index': 'src/agent/index.ts',
    'history/index': 'src/history/index.ts',
    'async-options/index': 'src/async-options/index.ts',
    'colors/index': 'src/colors/index.ts',
    'dates/index': 'src/dates/index.ts',
    'gesture/index': 'src/gesture/index.ts',
    'motion/index': 'src/motion/index.ts',
    'preferences/index': 'src/preferences/index.ts',
  },
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  clean: true,
});
