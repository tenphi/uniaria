/**
 * Each agent's `act` with a guard (issue #112), keyed on the agent's own
 * `act` function, so it survives an object spread or a reactive proxy of
 * the agent, as in UI SDK's `guard.ts`. The guard runs once `allow` has
 * answered, just before a step changes anything: history's writes give way
 * to a change someone made while they waited. Internal: `createHistory`
 * reads it.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/guard.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import type { ActResult, AgentStep } from './types';

export const guardedActs = new WeakMap<
  object,
  (steps: AgentStep[], guard: () => boolean) => Promise<ActResult>
>();
