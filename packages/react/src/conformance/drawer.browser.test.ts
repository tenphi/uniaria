/** Drawer's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { drawer } from '@uniaria/core/drawer';

import { runComponent } from '../conformance-run';

runComponent(drawer, [button]);
