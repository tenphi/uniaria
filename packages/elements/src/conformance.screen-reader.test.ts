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
import './dialog';
import './disclosure';
import './disclosure-group';
import './field';
import './fieldset';
import './form';
import './listbox';
import './menu';
import './menu-list';
import './number-field';
import './popover';
import './radio';
import './radio-group';
import './select';
import './slider';
import './splitter';
import './switch';
import './tabs';
import './tag-field';
import './tag-group';
import './text-field';
import './toast-region';
import './toggle-button';
import './toolbar';
import './tooltip';
import './tree';
import { elementsAdapter } from './conformance-adapter';
import { REACHED } from './conformance-run';

runConformance(elementsAdapter, suites, {
  phase: REACHED,
  screenReader: true,
  exports: { createToastQueue },
});
