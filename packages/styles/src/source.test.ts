/**
 * What the source may use (spec: Source of truth, Web platform baseline,
 * Specificity and overrides), checked on the style objects and the CSS
 * built from them.
 */

import type { Styles } from '@tenphi/tasty';
import { partElement } from '@uniaria/core';
import { autocomplete } from '@uniaria/core/autocomplete';
import { button } from '@uniaria/core/button';
import { calendar } from '@uniaria/core/calendar';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { combobox } from '@uniaria/core/combobox';
import { dateField } from '@uniaria/core/date-field';
import { timeField } from '@uniaria/core/time-field';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';
import { drawer } from '@uniaria/core/drawer';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { field } from '@uniaria/core/field';
import { fieldset } from '@uniaria/core/fieldset';
import { listbox } from '@uniaria/core/listbox';
import { numberField } from '@uniaria/core/number-field';
import { fileField } from '@uniaria/core/file-field';
import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';
import { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { colorArea } from '@uniaria/core/color-area';
import { colorChannelField } from '@uniaria/core/color-channel-field';
import { colorField } from '@uniaria/core/color-field';
import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';
import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';
import { rating } from '@uniaria/core/rating';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { progress } from '@uniaria/core/progress';
import { meter } from '@uniaria/core/meter';
import { splitter } from '@uniaria/core/splitter';
import { toggleSwitch } from '@uniaria/core/switch';
import { menu } from '@uniaria/core/menu';
import { commandList } from '@uniaria/core/command-list';
import { commandPalette } from '@uniaria/core/command-palette';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagField } from '@uniaria/core/tag-field';
import { tagGroup } from '@uniaria/core/tag-group';
import { textField } from '@uniaria/core/text-field';
import { toastRegion } from '@uniaria/core/toast-region';
import { toggleButton } from '@uniaria/core/toggle-button';
import { toolbar } from '@uniaria/core/toolbar';
import { tree } from '@uniaria/core/tree';
import { tooltip } from '@uniaria/core/tooltip';
import { describe, expect, test } from 'vitest';

import { buildCss, componentsCss } from './build';
import { COMPONENT_NAMES, COMPONENTS } from './components';
import type { ComponentName, ComponentStyles } from './components';
import { STATES } from './tokens';

const DEFINITIONS: Record<
  ComponentName,
  {
    readonly parts: readonly string[];
    readonly itemParts?: readonly string[];
  }
> = {
  button,
  'toggle-button': toggleButton,
  checkbox,
  switch: toggleSwitch,
  radio,
  'checkbox-group': checkboxGroup,
  'radio-group': radioGroup,
  'color-area': colorArea,
  'color-channel-field': colorChannelField,
  'color-field': colorField,
  'color-picker': colorPicker,
  'color-slider': colorSlider,
  'color-swatch-group': colorSwatchGroup,
  rating,
  field,
  fieldset,
  'text-field': textField,
  'number-field': numberField,
  'file-field': fileField,
  'one-time-code-field': oneTimeCodeField,
  listbox,
  select,
  autocomplete,
  combobox,
  dialog,
  drawer,
  popover,
  tooltip,
  tabs,
  slider,
  progress,
  meter,
  splitter,
  toolbar,
  disclosure,
  'disclosure-group': disclosureGroup,
  'menu-list': menuList,
  'command-list': commandList,
  'command-palette': commandPalette,
  menu,
  'tag-group': tagGroup,
  'tag-field': tagField,
  tree,
  'toast-region': toastRegion,
  calendar,
  'date-field': dateField,
  'time-field': timeField,
  'date-picker': datePicker,
};

/** Elements of the consumer's own that the styles expect, by component. */
const OWN_ELEMENTS: Partial<Record<ComponentName, readonly string[]>> = {
  // The thumb inside the track (spec: Components).
  switch: ['Thumb'],
};

/** The state attributes UniAria writes, in Tasty's names. */
const UNIARIA_STATES = new Set([
  'keyboard',
  'selected',
  'hovered',
  'pressed',
  'focused',
  'focus-visible',
  'focus-within',
  'disabled',
  'readonly',
  'invalid',
  'required',
  'indeterminate',
  'complete',
  // Where a code field's caret is (OneTimeCodeField spec).
  'caret',
  'filled',
  'open',
  'entering',
  'exiting',
  'swiping',
  'swipe',
  'stacked',
  'placement',
  // Drawer's.
  'side',
  'dragging',
  'drag-disabled',
  'orientation',
  'placeholder',
  'empty',
  'virtualized',
  'instant',
  'dragging',
  'expanded',
  // A toast's kind, and the newest one (ToastRegion spec).
  'type',
  'front',
  // A tree's rows (Tree spec).
  'branch',
  'checkable',
  'current',
  'loading',
  // A calendar's days (Calendar spec).
  'today',
  'unavailable',
  'adjacent',
  'in-range',
  'file-drag',
  'drop-target',
  'drop-rejecting',
  'range-start',
  'range-end',
  // A date picker with two dates (DatePicker spec).
  'range',
]);

/** Attributes the consumer writes, which the styles read. */
const CONSUMER_STATES = new Set(['variant']);

type StyleValue = Styles[string];

/** Every state key in a style object, sub-elements included. */
function stateKeys(styles: Styles): string[] {
  const keys: string[] = [];
  for (const [name, value] of Object.entries(styles) as [
    string,
    StyleValue,
  ][]) {
    if (typeof value !== 'object' || value === null) continue;
    if (/^[A-Z&]/.test(name)) keys.push(...stateKeys(value as Styles));
    else keys.push(...Object.keys(value).filter((key) => key !== ''));
  }
  return keys;
}

/** The rule preludes in a stylesheet, at-rules left out. */
function selectors(css: string): string[] {
  return [...css.matchAll(/(?:^|[{}])([^{}]*)(?=\{)/g)]
    .map((match) => (match[1] ?? '').trim())
    .filter((prelude) => prelude && !prelude.startsWith('@'));
}

/** A selector list's selectors: its commas outside any parentheses. */
function splitList(list: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const char of list) {
    if (char === '(') depth++;
    else if (char === ')') depth--;
    if (char === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}

/** How many parentheses are open at `end`. */
function depthAt(text: string, end: number): number {
  let depth = 0;
  for (let i = 0; i < end; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
  }
  return depth;
}

/** A selector without its `:where()` groups, which count for nothing. */
function withoutWhere(selector: string): string {
  let counted = '';
  for (let i = 0; i < selector.length;) {
    if (!selector.startsWith(':where(', i)) {
      counted += selector[i++];
      continue;
    }
    let depth = 0;
    for (i += ':where'.length; i < selector.length; i++) {
      if (selector[i] === '(') depth++;
      else if (selector[i] === ')' && --depth === 0) break;
    }
    i++;
  }
  return counted;
}

/** The end of the group a `(` at `start` opens. */
function groupEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return text.length;
}

/**
 * A state key without what tests the DOM rather than a state: structural
 * pseudo-classes, the reading direction (`:dir()`), `@parent()` and
 * attribute selectors.
 */
function withoutStructure(key: string): string {
  let rest = '';
  for (let i = 0; i < key.length;) {
    const match = /^(?::(?:has|is|not|where|dir)|@parent)\(/.exec(key.slice(i));
    if (match) {
      i = groupEnd(key, i + match[0].length - 1) + 1;
      continue;
    }
    rest += key[i++];
  }
  return rest.replaceAll(/\[[^\]]*\]/g, '');
}

type Specificity = [number, number, number];

const larger = (a: Specificity, b: Specificity): Specificity =>
  a[0] !== b[0]
    ? a[0] > b[0]
      ? a
      : b
    : a[1] !== b[1]
      ? a[1] > b[1]
        ? a
        : b
      : a[2] >= b[2]
        ? a
        : b;

/**
 * A selector's specificity, as [ids, classes, elements]: `:where()` counts
 * nothing, and `:is()`, `:not()` and `:has()` their largest argument.
 */
function specificity(selector: string): Specificity {
  let total: Specificity = [0, 0, 0];
  let counted = '';
  for (let i = 0; i < selector.length;) {
    const match = /^:(has|is|not|where)\(/.exec(selector.slice(i));
    if (!match) {
      counted += selector[i++];
      continue;
    }
    const open = i + match[0].length - 1;
    const end = groupEnd(selector, open);
    if (match[1] !== 'where') {
      const inner = splitList(selector.slice(open + 1, end))
        .map((argument) => specificity(argument.replace(/^[>~+]\s*/, '')))
        .reduce(larger, [0, 0, 0]);
      total = [total[0] + inner[0], total[1] + inner[1], total[2] + inner[2]];
    }
    i = end + 1;
  }
  const count = (pattern: RegExp) => counted.match(pattern)?.length ?? 0;
  return [
    total[0] + count(/#[\w-]+/g),
    total[1] +
      count(/\[[^\]]*\]/g) +
      count(/\.[a-z_][\w-]*/gi) +
      count(/(?<!:):[\w-]+/g),
    total[2] + count(/::[\w-]+/g),
  ];
}

describe.each(COMPONENT_NAMES)('%s', (name) => {
  const component: ComponentStyles = COMPONENTS[name];
  const { styles, outside = {} } = component;

  test('styles only the parts of its definition', () => {
    const elements = [
      ...[...DEFINITIONS[name].parts, ...(DEFINITIONS[name].itemParts ?? [])]
        .filter((part) => part !== 'root')
        .map(partElement),
      ...(OWN_ELEMENTS[name] ?? []),
    ];
    // Keys with a `$` that names no part reach the consumer's elements in
    // a part (the item grid's), so the CSS is what counts.
    for (const prelude of selectors(componentsCss([name]))) {
      for (const match of prelude.matchAll(/\[data-element="(\w+)"\]/g)) {
        // A part a state tests inside a pseudo-class is an alias's own.
        if (depthAt(prelude, match.index) === 0)
          expect(elements).toContain(match[1]);
      }
    }
  });

  test('reads only the states UniAria writes, data-variant and its aliases', () => {
    const objects = [styles, ...Object.values(outside)];
    for (const key of objects.flatMap(stateKeys)) {
      const terms = withoutStructure(key)
        .replaceAll('@own(', '(')
        .split(/[\s&|!^()]+/)
        .filter(Boolean);
      for (const term of terms) {
        if (term.startsWith('@')) {
          expect(Object.keys(STATES), key).toContain(term);
          continue;
        }
        const [state = ''] = term.split('=');
        expect(
          UNIARIA_STATES.has(state) || CONSUMER_STATES.has(state),
          `${term} in "${key}"`,
        ).toBe(true);
      }
    }
  });

  test('keeps every rule flat: a root (0,1,0), a part (0,2,0)', () => {
    for (const prelude of selectors(componentsCss([name]))) {
      for (const selector of splitList(prelude)) {
        const isPart = withoutWhere(selector).includes('[data-element=');
        const [ids, classes] = specificity(selector);
        expect([ids, classes], selector).toEqual([0, isPart ? 2 : 1]);
      }
    }
  });
});

describe('the built CSS', () => {
  const css = buildCss();

  test('has no syntax the web platform baseline rules out', () => {
    expect(css).not.toMatch(/@starting-style/);
    expect(css).not.toMatch(/light-dark\(/);
    // Relative color syntax, which `#token.N` alpha compiled to before Tasty 3.12.
    expect(css).not.toMatch(
      /\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)\(\s*from\b/,
    );
    expect(css).not.toMatch(/@property/);
    expect(css).not.toMatch(/allow-discrete/);
    expect(css).not.toMatch(/@keyframes/);
    expect(css).not.toMatch(/@scope/);
  });

  test('reads only the custom properties tokens.css, UniAria or a component defines', () => {
    const defined = new Set([
      ...[...css.matchAll(/(--[\w-]+):/g)].map((match) => match[1]),
      // A popover's room, which UniAria measures (Popover spec).
      '--anchor-width',
      '--available-width',
      '--available-height',
      // A slider's places, which UniAria writes (Slider spec).
      '--slider-start',
      '--slider-end',
      '--slider-position',
      // How full a bar is (Progress and Meter spec).
      '--progress-value',
      '--rating-fill',
      // A color and its places (ColorPicker spec, Styling tokens).
      '--color-value',
      '--color-hue',
      '--color-stops',
      '--thumb-color',
      '--swatch-color',
      '--area-x',
      '--area-y',
      '--meter-value',
      // A disclosure panel's height, which UniAria measures (Disclosure spec).
      '--panel-height',
      // How far a toast is swiped, which UniAria writes (ToastRegion spec).
      '--swipe-x',
      // How far a drawer is out, and how much of it is past the edge.
      '--drawer-progress',
      '--drawer-hidden-size',
      // How much a phone's keyboard covers (`trackViewport`).
      '--keyboard-inset',
      '--visual-viewport-height',
      '--swipe-y',
      // A toast's place in a stack, which UniAria measures (as above).
      '--toast-index',
      '--toast-offset',
      '--toast-height',
      '--toast-front-height',
      // A tree row's level, which UniAria writes (Tree spec).
      '--tree-level',
    ]);
    const used = new Set(
      [...componentsCss(COMPONENT_NAMES).matchAll(/var\((--[\w-]+)/g)].map(
        (match) => match[1],
      ),
    );
    for (const property of used) expect(defined).toContain(property);
  });

  test('keeps every part rule off the parts of a nested root', () => {
    for (const name of COMPONENT_NAMES) {
      const exclusion = `:where(:not([data-uni="${name}"] [data-uni]:not([data-uni="${name}"]) *))`;
      for (const prelude of selectors(componentsCss([name]))) {
        const parts = prelude.match(
          /\[data-element="[^"]+"\]:where\(:not\(\[data-uni=/g,
        );
        const bare = [
          ...prelude.matchAll(
            /\[data-element="[^"]+"\](?!:where\(:not\(\[data-uni=)/g,
          ),
        ]
          // A part a state tests inside a pseudo-class, such as `:has()`,
          // is left as it is.
          .filter((match) => depthAt(prelude, match.index) === 0);
        expect(bare, prelude).toEqual([]);
        if (parts) expect(prelude).toContain(exclusion);
      }
    }
  });
});
