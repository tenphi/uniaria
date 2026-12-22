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
import './checkbox';
import './checkbox-group';
import './combobox';
import './dialog';
import './listbox';
import './menu';
import './number-field';
import './popover';
import './radio';
import './radio-group';
import './select';
import './slider';
import './switch';
import './text-field';
import './toast-region';
import './toggle-button';
import './tooltip';
import './tree';
import { elementsAdapter } from './conformance-adapter';
import { REACHED } from './conformance-run';

runConformance(elementsAdapter, suites, {
  phase: REACHED,
  screenReader: true,
  exports: { createToastQueue },
});
