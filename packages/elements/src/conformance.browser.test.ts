/**
 * Every conformance suite against the custom-elements adapter, up to the
 * roadmap phase it has reached.
 */

import {
  autocompleteConformance,
  comboboxConformance,
  suites,
  tabsConformance,
} from '@uniaria/conformance';
import { runConformance } from '@uniaria/testing/browser';

import { elementsAdapter } from './conformance-adapter';

// Tabs (phase 9) and the filter state in Autocomplete's and Combobox's
// public state (phase 10) run ahead of the inline popover (phase 8), which
// isn't built yet: the other suites stay at phase 7 until it is, and then
// this is one run at phase 10. One run per suite keeps the roadmap order:
// a scenario can leave the browser in a state the next suite would notice
// (Firefox's validation bubble after Select's required submit, #189).
const ahead: readonly (typeof suites)[number][] = [
  autocompleteConformance,
  comboboxConformance,
  tabsConformance,
];
for (const suite of suites) {
  runConformance(elementsAdapter, [suite], {
    phase: ahead.includes(suite) ? 10 : 7,
  });
}
