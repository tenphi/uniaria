/**
 * Every conformance suite against the custom-elements adapter, up to the
 * roadmap phase it has reached.
 */

import { suites, tabsConformance } from '@uniaria/conformance';
import { runConformance } from '@uniaria/testing/browser';

import { elementsAdapter } from './conformance-adapter';

// Tabs (phase 9) runs ahead of the inline popover (phase 8), which isn't
// built yet: the other suites stay at phase 7 until it is, and then this is
// one run at phase 9.
runConformance(
  elementsAdapter,
  suites.filter((suite) => suite !== tabsConformance),
  { phase: 7 },
);
runConformance(elementsAdapter, [tabsConformance], { phase: 9 });
