/**
 * Development checks, as `#dev` resolves without the `production` condition
 * (package.json `imports`; #446). Bundlers replace `process.env.NODE_ENV`, as
 * React itself requires; where nothing replaces it and there is no
 * `process` (a plain `<script type="module">`), the read throws and
 * warnings stay off.
 *
 * A bundler that resolves the `production` condition (Vite and webpack in
 * production builds) loads `./dev.production` instead, whose
 * `isDevelopmentMode` is the literal `false`: the bundler folds every
 * `if (isDevelopmentMode)` branch away and drops the `warn()` calls. A
 * function call can't be folded, which is why checks read the constant.
 */

declare const process: { readonly env: { readonly NODE_ENV?: string } };

function readMode(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/** Whether development checks run: `NODE_ENV` isn't `production`. */
export const isDevelopmentMode: boolean = readMode();

/** The same as `isDevelopmentMode`, as a function. */
export function isDevelopment(): boolean {
  return isDevelopmentMode;
}

/** Logs a development warning with the `[uniaria] ` prefix. */
export function warn(message: string): void {
  if (isDevelopmentMode) console.warn(`[uniaria] ${message}`);
}
