/**
 * The agent bridge (`@uniaria/core/agent`, agent bridge spec): an AI agent
 * reads and drives the UniAria components on a page through their own
 * definitions, in one call per task, with UI SDK's protocol, so an agent
 * written for UI SDK drives a UniAria page unchanged. Opt-in: a page that
 * doesn't import it pays only for the registry the binder keeps.
 */

export { createAgent } from './bridge';
export type { Agent, AgentOptions } from './bridge';
export { elementOf, observe } from './observe';
export type { ObserveOptions } from './observe';
export { registerTools } from './register';
export { agentTools } from './tools';
export type { AgentTool } from './tools';
export type {
  ActResult,
  ActStep,
  AgentAction,
  AgentChange,
  AgentComponent,
  AgentQuery,
  AgentStep,
  Allow,
  ObservedChange,
} from './types';
