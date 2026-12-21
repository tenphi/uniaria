/**
 * Development checks, as `#dev` resolves with the `production` condition
 * (package.json `imports`; #446): off, as literals a bundler folds, so it
 * drops every development branch and `warn()` call. `./dev` is the module
 * everywhere else, with the same exports.
 */

/** Whether development checks run: never in a production build. */
export const isDevelopmentMode = false;

/** The same as `isDevelopmentMode`, as a function. */
export function isDevelopment(): boolean {
  return false;
}

/** Logs nothing: development warnings are off in a production build. */
export function warn(_message: string): void {
  // Nothing to log: a bundler removes the calls along with their messages.
}
