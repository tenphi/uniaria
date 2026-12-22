/** Popover's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { dialog } from '@uniaria/core/dialog';
import { popover } from '@uniaria/core/popover';

import { runComponent } from '../conformance-run';

runComponent(popover, [button, dialog]);
