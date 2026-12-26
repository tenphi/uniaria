// @ts-check
// Bundle sizes of the published entry points, measured from `dist` (run
// `pnpm size`, which builds first). Each JavaScript check bundles and
// minifies an import the way an app would, with rolldown, which also sets
// `process.env.NODE_ENV` to production, leaves the framework out, and reports
// the result brotlied. Like Vite and webpack in a production build, it
// resolves the `production` condition, so `#dev` in `@uniaria/core` is the
// module without development checks (#446); `SIZE_DEVELOPMENT=1` measures
// without it.
//
// CI checks the entries that have a limit (`pnpm size:check`, on a build):
// `.size-limits.json` holds them, and `scripts/size-limits.mjs` says how far
// above the size each is set. React's entries stand for each component, since
// Vue and the elements run the same definitions.

import { readFileSync } from 'node:fs';

/**
 * The limit of each entry that has its own, in kB.
 * @type {Record<string, number>}
 */
const LIMITS = JSON.parse(
  readFileSync(new URL('.size-limits.json', import.meta.url), 'utf8'),
);

/**
 * An entry that imports every component grows with each one added, so its
 * limit does too: this many kB for each. Adding a component raises nothing.
 */
const PER_COMPONENT = { react: 4, vue: 4, elements: 4.2, styles: 0.9 };

/** Each component's `@uniaria/core` subpath and the definition it exports. */
const COMPONENTS = {
  button: 'button',
  'toggle-button': 'toggleButton',
  field: 'field',
  fieldset: 'fieldset',
  'text-field': 'textField',
  'number-field': 'numberField',
  'file-field': 'fileField',
  'one-time-code-field': 'oneTimeCodeField',
  checkbox: 'checkbox',
  'checkbox-group': 'checkboxGroup',
  switch: 'toggleSwitch',
  radio: 'radio',
  'radio-group': 'radioGroup',
  'color-area': 'colorArea',
  'color-channel-field': 'colorChannelField',
  'color-field': 'colorField',
  'color-picker': 'colorPicker',
  'color-slider': 'colorSlider',
  'color-swatch-group': 'colorSwatchGroup',
  rating: 'rating',
  dialog: 'dialog',
  drawer: 'drawer',
  popover: 'popover',
  tooltip: 'tooltip',
  listbox: 'listbox',
  select: 'select',
  autocomplete: 'autocomplete',
  combobox: 'combobox',
  form: 'form',
  tabs: 'tabs',
  disclosure: 'disclosure',
  'disclosure-group': 'disclosureGroup',
  slider: 'slider',
  splitter: 'splitter',
  toolbar: 'toolbar',
  'menu-list': 'menuList',
  menu: 'menu',
  'command-list': 'commandList',
  'command-palette': 'commandPalette',
  'tag-group': 'tagGroup',
  'toast-region': 'toastRegion',
  progress: 'progress',
  meter: 'meter',
  calendar: 'calendar',
  'date-field': 'dateField',
  'time-field': 'timeField',
  'date-picker': 'datePicker',
  'tag-field': 'tagField',
  tree: 'tree',
};

/**
 * Every definition an adapter renders: the components, and the controls
 * that have no element or styles of their own (composition spec).
 */
const DEFINITIONS = {
  ...COMPONENTS,
  'text-input': 'textInput',
  'number-input': 'numberInput',
  'date-input': 'dateInput',
  'time-input': 'timeInput',
};

const ADAPTERS = {
  react: { ignore: ['react', 'react-dom'] },
  vue: { ignore: ['vue'] },
};

/**
 * @param {string} adapter
 * @param {string} subpath
 */
const named = (adapter, subpath) => `packages/${adapter}/dist/${subpath}.js`;

/** @param {string} subpath The named hook: `useToggleButton`. */
const hook = (subpath) =>
  `use${subpath.replace(/(?:^|-)(\w)/g, (_, letter) => letter.toUpperCase())}`;

/** @typedef {import('size-limit').Check} Check */

/** @param {number} size */
const kB = (size) => `${Number(size.toFixed(1))} kB`;

/** @type {Check[]} */
const adapters = Object.entries(ADAPTERS).flatMap(([name, { ignore }]) => {
  const adapter = `packages/${name}/dist/index.js`;
  /** @type {Check[]} */
  const checks = [
    {
      name: `@uniaria/${name}`,
      path: adapter,
      import: { [adapter]: '{ useBehavior, useBehaviorState }' },
      ignore,
    },
  ];
  // Each component through its named hooks (`@uniaria/react/button`:
  // `useButton`), which import its definition, as the docs show.
  for (const subpath of Object.keys(DEFINITIONS)) {
    checks.push({
      name: `@uniaria/${name}/${subpath}`,
      path: named(name, subpath),
      import: { [named(name, subpath)]: `{ ${hook(subpath)} }` },
      ignore,
    });
  }
  checks.push({
    name: `@uniaria/${name}, every component`,
    path: Object.keys(DEFINITIONS).map((subpath) => named(name, subpath)),
    import: Object.fromEntries(
      Object.keys(DEFINITIONS).map((subpath) => [
        named(name, subpath),
        `{ ${hook(subpath)} }`,
      ]),
    ),
    ignore,
    limit: kB(
      PER_COMPONENT[/** @type {'react' | 'vue'} */ (name)] *
        Object.keys(DEFINITIONS).length,
    ),
  });
  return checks;
});

/** @param {string} subpath */
const element = (subpath) => `packages/elements/dist/${subpath}.js`;

/** @param {string} subpath The registering entry's export, `UniToggleButton`. */
const elementClass = (subpath) =>
  `Uni${subpath.replace(/(?:^|-)(\w)/g, (_, letter) => letter.toUpperCase())}`;

/** @type {Check[]} */
const elements = [
  {
    name: '@uniaria/elements',
    path: 'packages/elements/dist/index.js',
    import: { 'packages/elements/dist/index.js': '{ defineElement }' },
  },
  ...Object.keys(COMPONENTS).map((subpath) => ({
    name: `@uniaria/elements/${subpath}`,
    path: element(subpath),
    import: { [element(subpath)]: `{ ${elementClass(subpath)} }` },
  })),
  {
    // One entry importing them all, so it bundles as one file, as above.
    name: '@uniaria/elements, every component',
    path: Object.keys(COMPONENTS).map(element),
    import: Object.fromEntries(
      Object.keys(COMPONENTS).map((subpath) => [
        element(subpath),
        `{ ${elementClass(subpath)} }`,
      ]),
    ),
    limit: kB(PER_COMPONENT.elements * Object.keys(COMPONENTS).length),
  },
];

/** Components `@uniaria/styles` has no file for yet. */
const UNSTYLED = new Set([
  'form',
  'color-area',
  'color-channel-field',
  'color-field',
  'color-picker',
  'color-slider',
  'color-swatch-group',
]);

/**
 * The prebuilt CSS as shipped (not minified), brotlied.
 * @type {Check[]}
 */
const styles = [
  ...['index', 'layered', 'tokens', 'positioning'],
  ...Object.keys(COMPONENTS).filter((subpath) => !UNSTYLED.has(subpath)),
].map((file) => ({
  name: `@uniaria/styles/css/${file}.css`,
  path: `packages/styles/dist/css/${file}.css`,
  rolldown: false,
  ...(file === 'index' && {
    limit: kB(PER_COMPONENT.styles * Object.keys(COMPONENTS).length),
  }),
}));

/**
 * The agent bridge, which a page imports only to hand its components to an
 * agent (agent bridge spec), and the history built on it (#112).
 * @type {Check[]}
 */
const agent = [
  {
    name: '@uniaria/core/agent',
    path: 'packages/core/dist/agent/index.js',
    import: {
      'packages/core/dist/agent/index.js':
        '{ createAgent, registerTools, agentTools }',
    },
  },
  {
    name: '@uniaria/core/history',
    path: 'packages/core/dist/history/index.js',
    import: {
      'packages/core/dist/history/index.js':
        '{ createHistory, stageChanges, createUndoStack }',
    },
  },
];

/**
 * Options loaded for what the user types (#126), and the adapters' hooks
 * around them.
 * @type {Check[]}
 */
const asyncOptions = [
  {
    name: '@uniaria/core/async-options',
    path: 'packages/core/dist/async-options/index.js',
    import: {
      'packages/core/dist/async-options/index.js': '{ createAsyncOptions }',
    },
  },
  ...Object.entries(ADAPTERS).map(([name, { ignore }]) => ({
    name: `@uniaria/${name}/async-options`,
    path: named(name, 'async-options'),
    import: { [named(name, 'async-options')]: '{ useAsyncOptions }' },
    ignore,
  })),
];

/**
 * The math of throws, springs, stretches and directions (#123).
 * @type {Check[]}
 */
const gesture = [
  {
    name: '@uniaria/core/gesture',
    path: 'packages/core/dist/gesture/index.js',
    import: {
      'packages/core/dist/gesture/index.js':
        '{ createVelocityTracker, projectDistance, solveSpring, rubberBand, sectorOf }',
    },
  },
];

/**
 * Springs as CSS, for one element and for a list's items (motion spec).
 * @type {Check[]}
 */
const motion = [
  {
    name: '@uniaria/core/motion: springEasing',
    path: 'packages/core/dist/motion/index.js',
    import: { 'packages/core/dist/motion/index.js': '{ springEasing }' },
  },
  {
    name: '@uniaria/core/motion',
    path: 'packages/core/dist/motion/index.js',
    import: {
      'packages/core/dist/motion/index.js':
        '{ springEasing, createSpring, createLayoutMotion }',
    },
  },
  ...Object.entries(ADAPTERS).map(([name, { ignore }]) => ({
    name: `@uniaria/${name}/motion`,
    path: named(name, 'motion'),
    import: { [named(name, 'motion')]: '{ useSpring }' },
    ignore,
  })),
];

/**
 * Storages, preferences, the color scheme and the pointer kind (#362).
 * @type {Check[]}
 */
const preferences = [
  {
    name: '@uniaria/core/preferences',
    path: 'packages/core/dist/preferences/index.js',
    import: {
      'packages/core/dist/preferences/index.js':
        '{ createLocalStorage, createSessionStorage, createCookieStorage, createPreference, createColorScheme, createPointerKind }',
    },
  },
];

/**
 * The date math, for presets and an app's own code (DatePicker spec).
 * @type {Check[]}
 */
const dates = [
  {
    name: '@uniaria/core/dates',
    path: 'packages/core/dist/dates/index.js',
    import: {
      'packages/core/dist/dates/index.js':
        '{ addDays, addMonths, endOfMonth, isISODate, startOfMonth, startOfWeek }',
    },
  },
];

/**
 * Reading, writing and naming colors (ColorPicker spec).
 * @type {Check[]}
 */
const colors = [
  {
    name: '@uniaria/core/colors',
    path: 'packages/core/dist/colors/index.js',
    import: {
      'packages/core/dist/colors/index.js':
        '{ parseColor, formatColor, isSameColor, colorName, contrastRatio }',
    },
  },
];

/** The conditions a production build resolves, as Vite's are. */
const CONDITIONS = process.env.SIZE_DEVELOPMENT
  ? ['import', 'module', 'browser', 'default']
  : ['import', 'module', 'browser', 'production', 'default'];

/** @param {Check} check */
const production = (check) =>
  check.rolldown === false
    ? check
    : {
        ...check,
        /** @param {import('rolldown').InputOptions} config */
        modifyRolldownConfig: (config) => ({
          ...config,
          resolve: { ...config.resolve, conditionNames: CONDITIONS },
        }),
      };

/** @param {Check} check */
const limited = (check) =>
  LIMITS[check.name] === undefined
    ? check
    : { ...check, limit: kB(LIMITS[check.name]) };

/** Every definition's React entry: the ones that need a limit of their own. */
export const LIMITED = Object.keys(DEFINITIONS).map(
  (subpath) => `@uniaria/react/${subpath}`,
);

const checks = [
  ...adapters,
  ...elements,
  ...styles,
  ...agent,
  ...asyncOptions,
  ...gesture,
  ...motion,
  ...preferences,
  ...dates,
  ...colors,
]
  .map(limited)
  .map(production);

export default process.env.SIZE_LIMITED
  ? checks.filter((check) => check.limit !== undefined)
  : checks;
