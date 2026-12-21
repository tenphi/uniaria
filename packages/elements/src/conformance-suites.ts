/**
 * Every conformance suite against the custom-elements adapter, up to the
 * roadmap phase it has reached, in four shards that
 * `conformance-<n>.browser.test.ts` run, so a browser runs them in parallel.
 */

import {
  autocompleteConformance,
  comboboxConformance,
  comboboxItemsConformance,
  popoverConformance,
  popoverItemsConformance,
  popoverNativeConformance,
  selectConformance,
  selectItemsConformance,
  sliderConformance,
  splitterConformance,
  suites,
  tabsConformance,
  tagFieldFormConformance,
  tooltipConformance,
} from '@uniaria/conformance';
import { runConformance } from '@uniaria/testing/browser';

import { elementsAdapter } from './conformance-adapter';

// The phase each suite runs at. Tabs (phase 9), the filter state in
// Autocomplete's and Combobox's public state (phase 10), the Combobox
// wrapper (phase 11, #192), loading (phase 12, #126), Slider and Splitter
// (phase 11), and a press outside a modal popup that only closes it, with
// the popovers' presentation role (phase 13, owner, 2026-12-07), the fuzzy
// filter in Autocomplete and Combobox (phase 24, owner, 2026-12-08, #362),
// Slider with any number of thumbs (phase 29, #362), and Splitter's saved
// layouts and disabled handles (phase 30, #362), and native popover markup
// with Popover's whole public state (phase 35, #448) run ahead of the
// others, which run at phase 8, the inline popover. A phase per suite lets work on different suites raise its
// own without the others. One run per suite keeps the roadmap order: a scenario
// can leave the browser in a state the next suite would notice (Firefox's
// validation bubble after Select's required submit, #189).
const phases = new Map<(typeof suites)[number], number>([
  [autocompleteConformance, 24],
  [comboboxConformance, 24],
  [comboboxItemsConformance, 11],
  [popoverConformance, 35],
  [popoverItemsConformance, 13],
  [popoverNativeConformance, 35],
  [selectConformance, 13],
  [selectItemsConformance, 13],
  [splitterConformance, 30],
  [tabsConformance, 32],
  [sliderConformance, 29],
  // Tooltip's default delay of 500ms (phase 14, #259).
  [tooltipConformance, 14],
  // TagField in a Form (phase 26), with TagField's own suite.
  [tagFieldFormConformance, 26],
]);
// Or by the component, for one whose every suite runs at one phase, so
// this file doesn't import a suite to name it: Disclosure (phase 15),
// DisclosureGroup (phase 15), with the group that keeps one expanded (phase
// 24), Toolbar (phase 16), MenuList (phase 17), Menu,
// with its context menus (phase 18), submenus (phase 19) and press, drag and
// release into a submenu (phase 22), Tree (phase 20) with its virtualization
// (phase 22) and reordering (phase 23), TagGroup (phase 21), CheckboxGroup
// with its parent checkbox (phase 24), TextField with its catch-up with UI
// SDK (phase 24) and TagField (phase 26) with its suggestions (phase 34,
// #362). Pending actions (phase 25, #362)
// raise Button, MenuList and Menu, Fieldset with a disabled fieldset
// (phase 27, #362) Field and Fieldset, the other controls in a disabled
// fieldset (phase 28, #362) Fieldset again, and NumberField's scrub area
// (phase 28, #362) NumberField.
const componentPhases = new Map<string, number>([
  ['button', 25],
  ['field', 27],
  ['fieldset', 28],
  ['disclosure', 15],
  ['disclosure-group', 24],
  ['toolbar', 16],
  ['menu-list', 25],
  ['menu', 25],
  ['tree', 23],
  ['tag-group', 21],
  ['checkbox-group', 24],
  ['text-field', 24],
  ['tag-field', 34],
  ['number-field', 28],
]);

// A file is what Vitest runs in parallel, and every suite in one file took
// over five minutes in Chromium. Each of the first three shards holds the
// slow components it names (Combobox alone takes about 100 seconds), and the
// fourth holds the rest, new components included, for about as long. Move a
// component out of the fourth when its file outgrows Combobox's.
const shards: readonly (readonly string[])[] = [
  ['combobox'],
  ['tooltip', 'menu'],
  ['popover', 'tree', 'select', 'autocomplete', 'form'],
];

/** Runs the suites of one shard, 1 to 4, in roadmap order. */
export function runConformanceShard(shard: number): void {
  for (const suite of suites) {
    const named = shards.findIndex((components) =>
      components.includes(suite.component),
    );
    if ((named === -1 ? shards.length : named) + 1 !== shard) continue;
    const phase =
      phases.get(suite) ?? componentPhases.get(suite.component) ?? 8;
    runConformance(elementsAdapter, [suite], { phase });
  }
}
