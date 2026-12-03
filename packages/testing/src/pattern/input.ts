/*
 * Portions adapted from UI SDK (packages/core/src/testing/input.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * The keys `checkPattern` presses, as a person presses them. UI SDK sends
 * synthetic events and imitates what the browser does for them; here every
 * key is real Playwright input through the same commands as `keyboard` from
 * `@uniaria/testing/browser`, so Tab, a native radio's arrows and a
 * button's Enter behave as in the browser itself. Key names are
 * Playwright's (`ArrowDown`, `Space`, `Home`, `a`), and `Shift+Tab` holds
 * Shift around Tab.
 */

import { keyboard } from '../conformance/input';

const frame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Waits for what a component schedules after an event: microtasks, a task
 * and two frames. Focus moving into a menu that opened on a key arrives this
 * way.
 */
export async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve));
  await frame();
  await frame();
}

/** Presses a key, with its modifiers held around it, then settles. */
export async function pressKey(name: string): Promise<void> {
  const modifiers = name.split('+');
  const key = modifiers.pop()!;
  for (const modifier of modifiers) await keyboard.down(modifier);
  try {
    await keyboard.press(key);
  } finally {
    for (const modifier of modifiers.reverse()) await keyboard.up(modifier);
  }
  await settle();
}
