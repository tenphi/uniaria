/** CommandPalette's conformance suites against the React adapter. */

import { commandPalette } from '@uniaria/core/command-palette';
import { dialog } from '@uniaria/core/dialog';

import { runComponent } from '../conformance-run';

runComponent(commandPalette, [dialog]);
