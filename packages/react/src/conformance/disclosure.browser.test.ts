/** Disclosure's conformance suites against the React adapter. */

import { disclosure } from '@uniaria/core/disclosure';
import { toggleSwitch } from '@uniaria/core/switch';

import { runComponent } from '../conformance-run';

runComponent(disclosure, [toggleSwitch]);
