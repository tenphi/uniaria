/**
 * `registerTools()` (agent bridge spec, Entry points): hands an agent's
 * three tools to the browser's own agent through WebMCP,
 * `document.modelContext.registerTool`, where the browser has it, and does
 * nothing where it doesn't. WebMCP isn't Baseline, so this is the
 * feature-detected fallback the root AGENTS.md asks for.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/agent.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import { isDevelopment, warn } from '../dom/dev';
import { allowing } from './bridge';
import type { Agent } from './bridge';
import { messageOf } from './text';
import { agentTools } from './tools';
import type { AgentQuery, AgentStep, Allow } from './types';

interface ModelContext {
  registerTool(tool: object, options: object): Promise<void>;
}

/**
 * Registers an agent's tools with the browser's agent through WebMCP, and
 * returns a function that unregisters them. The browser's agent isn't one
 * you wrote, so `allow` is required: it decides each step that agent asks
 * for, after the agent's own `allow`. A step with `confirm` is one the page
 * marked for a person, and `true` answers for them.
 */
export function registerTools(
  agent: Agent,
  { allow }: { readonly allow: Allow },
): () => void {
  if (typeof allow !== 'function') {
    throw new Error('registerTools needs an `allow` that decides each step.');
  }
  const context = (globalThis as { document?: { modelContext?: ModelContext } })
    .document?.modelContext;
  const controller = new AbortController();
  const calls = allowing.get(agent);
  for (const tool of agentTools) {
    context
      ?.registerTool(
        {
          ...tool,
          // Labels and text come from the page, which can hold what users
          // wrote, and `act` can press any button, like one that deletes.
          annotations: {
            readOnlyHint: tool.name === 'snapshot',
            untrustedContentHint: true,
            consequentialHint: tool.name === 'act',
          },
          // A call that throws reaches the browser's agent as an error with
          // no message, so it's answered in the shape a failed call has.
          execute: async (input: unknown, call?: { signal?: AbortSignal }) => {
            try {
              if (tool.name === 'snapshot') return agent.snapshot();
              if (tool.name === 'act') {
                return await calls!.act(
                  input as { steps: AgentStep[] },
                  allow,
                  call?.signal,
                );
              }
              return await calls!.query(
                input as AgentQuery,
                allow,
                call?.signal,
              );
            } catch (thrown) {
              const message = messageOf(thrown);
              return tool.name === 'act'
                ? { ok: false, error: { step: 0, message } }
                : { error: message };
            }
          },
        },
        { signal: controller.signal },
      )
      .catch((error: { name?: string }) => {
        // A permissions policy that turns WebMCP off, or an unregister
        // before the browser finished, isn't a mistake. A tool name already
        // taken, like from a second call, is.
        if (
          isDevelopment() &&
          error?.name !== 'NotAllowedError' &&
          error?.name !== 'AbortError'
        ) {
          warn(`registerTools couldn't register ${tool.name}.`);
        }
      });
  }
  return () => controller.abort();
}
