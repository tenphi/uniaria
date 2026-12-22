/**
 * `@uniaria/testing/browser` — runs conformance suites in Vitest browser
 * mode: `runConformance(adapter, suites, { phase })`, plus the real-input and
 * spoken-output helpers scenarios receive in their context, and
 * `checkPattern`, which checks any rendered widget against its WAI-ARIA
 * pattern. Needs the commands from `@uniaria/testing/commands` registered
 * in the browser project.
 */

export { checkPattern } from './pattern/check-pattern';
export type { Pattern } from './pattern/check-pattern';
export {
  isTouchSupported,
  keyboard,
  pointer,
  releaseInput,
  touch,
} from './conformance/input';
export { emulateMedia } from './media';
export type { MediaFeatures } from './media';
export { runConformance } from './conformance/run';
export type { RunExports, RunOptions } from './conformance/run';
export { spokenPhrases } from './conformance/spoken';
