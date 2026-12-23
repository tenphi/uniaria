/** Dialog's conformance suites against the React adapter. */

import { calendar } from '@uniaria/core/calendar';
import { dialog } from '@uniaria/core/dialog';

import { runComponent } from '../conformance-run';

runComponent(dialog, [calendar]);
