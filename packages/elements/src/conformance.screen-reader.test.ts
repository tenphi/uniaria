/**
 * The conformance scenarios that need a real screen reader, against the
 * custom-elements adapter: VoiceOver or NVDA, nightly (vitest.config.ts,
 * `screen-readers`).
 */

import { suites } from '@uniaria/conformance';
import { createToastQueue } from '@uniaria/core/toast-region';
import { runConformance } from '@uniaria/testing/browser';

import './autocomplete';
import './button';
import './calendar';
import './checkbox';
import './checkbox-group';
import './combobox';
import './command-list';
import './command-palette';
import './date-field';
import './date-picker';
import './dialog';
import './disclosure';
import './disclosure-group';
import './drawer';
import './field';
import './fieldset';
import './form';
import './listbox';
import './menu';
import './menu-list';
import './number-field';
import './file-field';
import './one-time-code-field';
import './popover';
import './radio';
import './radio-group';
import './color-area';
import './color-channel-field';
import './color-field';
import './color-picker';
import './color-slider';
import './color-swatch-group';
import './rating';
import './select';
import './slider';
import './progress';
import './meter';
import './splitter';
import './switch';
import './tabs';
import './tag-field';
import './tag-group';
import './text-field';
import './time-field';
import './toast-region';
import './toggle-button';
import './toolbar';
import './tooltip';
import './tree';
import { elementsAdapter } from './conformance-adapter';
import { phaseOf } from './conformance-run';

for (const suite of suites) {
  runConformance(elementsAdapter, [suite], {
    phase: phaseOf(suite),
    screenReader: true,
    exports: { createToastQueue },
  });
}
