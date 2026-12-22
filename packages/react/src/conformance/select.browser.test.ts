/** Select's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { select } from '@uniaria/core/select';

import { runComponent } from '../conformance-run';

runComponent(select, [button]);
