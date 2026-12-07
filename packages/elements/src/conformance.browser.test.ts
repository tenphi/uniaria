/**
 * Every conformance suite against the custom-elements adapter, up to the
 * roadmap phase it has reached.
 */

import {
  autocompleteConformance,
  comboboxConformance,
  comboboxItemsConformance,
  sliderConformance,
  splitterConformance,
  suites,
  tabsConformance,
  tooltipConformance,
} from '@uniaria/conformance';
import { runConformance } from '@uniaria/testing/browser';

import { elementsAdapter } from './conformance-adapter';

// The phase each suite runs at. Tabs (phase 9), the filter state in
// Autocomplete's and Combobox's public state (phase 10), the Combobox
// wrapper (phase 11, #192), loading (phase 12, #126), Slider and Splitter (phase 11)
// run ahead of the inline popover (phase 8), which isn't built yet: the
// other suites stay at phase 7 until it is. A phase per
// suite lets work on different suites raise its own without the others.
// One run per suite keeps the roadmap order: a scenario can leave the
// browser in a state the next suite would notice (Firefox's validation
// bubble after Select's required submit, #189).
const phases = new Map<(typeof suites)[number], number>([
  [autocompleteConformance, 12],
  [comboboxConformance, 12],
  [comboboxItemsConformance, 11],
  [splitterConformance, 11],
  [tabsConformance, 9],
  [sliderConformance, 11],
  // Tooltip's default delay of 500ms (phase 14, #259).
  [tooltipConformance, 14],
]);
for (const suite of suites) {
  runConformance(elementsAdapter, [suite], { phase: phases.get(suite) ?? 7 });
}
