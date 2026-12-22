/** DisclosureGroup's conformance suites against the React adapter. */

import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';

import { runComponent } from '../conformance-run';

runComponent(disclosureGroup, [disclosure]);
