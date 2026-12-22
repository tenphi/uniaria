/** CheckboxGroup's conformance suites against the React adapter. */

import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';

import { runComponent } from '../conformance-run';

runComponent(checkboxGroup, [checkbox]);
