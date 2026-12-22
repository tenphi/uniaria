/** Disclosure's conformance suites against the Vue adapter. */

import { disclosure } from '@uniaria/core/disclosure';
import { toggleSwitch } from '@uniaria/core/switch';

import { runComponent } from '../conformance-run';

runComponent(disclosure, [toggleSwitch]);
