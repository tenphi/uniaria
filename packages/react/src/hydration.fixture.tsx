/**
 * Knowing when a page a test hydrates is ready. React does it in a task of
 * its own, which a busy machine starts late, and in Strict Mode it stops
 * every component and starts it again a moment after the first start has
 * written the page. A key pressed in between is lost, so neither a fixed
 * wait nor what the page shows can tell. An effect can: it runs once every
 * component has started, and in Strict Mode once more.
 */

import { Fragment, StrictMode, useEffect } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { expect } from 'vitest';

let starts = 0;

function CountStarts() {
  useEffect(() => {
    starts += 1;
  }, []);
  return null;
}

/**
 * The app, for `renderToString()` and `hydrateRoot()` alike, with what
 * `hydrated()` counts. Strict Mode has to be the app's own root: React
 * starts twice only what is in it from there.
 */
export function countStarts(app: ReactElement): ReactElement {
  starts = 0;
  const isStrict = app.type === StrictMode;
  const Root = isStrict ? StrictMode : Fragment;
  return (
    <Root>
      {isStrict ? (app.props as { children: ReactNode }).children : app}
      <CountStarts />
    </Root>
  );
}

/** Waits until an app from `countStarts()` takes keys. */
export async function hydrated(app: ReactElement): Promise<void> {
  await expect
    .poll(() => starts, { timeout: 5000 })
    .toBe(app.type === StrictMode ? 2 : 1);
}
