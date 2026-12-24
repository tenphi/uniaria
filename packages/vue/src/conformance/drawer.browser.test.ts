/** Drawer's conformance suites against the Vue adapter. */

import { button } from '@uniaria/core/button';
import { drawer } from '@uniaria/core/drawer';

import { runComponent } from '../conformance-run';

runComponent(drawer, [button]);
