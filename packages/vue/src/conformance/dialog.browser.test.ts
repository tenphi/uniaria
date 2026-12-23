/** Dialog's conformance suites against the Vue adapter. */

import { calendar } from '@uniaria/core/calendar';
import { dialog } from '@uniaria/core/dialog';

import { runComponent } from '../conformance-run';

runComponent(dialog, [calendar]);
