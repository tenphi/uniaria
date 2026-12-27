/** Menu's conformance suites against the React adapter. */

import { menu } from '@uniaria/core/menu';
import { popover } from '@uniaria/core/popover';

import { runComponent } from '../conformance-run';

runComponent(menu, [popover]);
