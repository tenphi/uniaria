/*
 * Portions adapted from UI SDK
 * (packages/core/src/components/toast/toast-timers.ts):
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
 * The toasts' time (ToastRegion spec, Showing toasts): one timer per toast
 * that counts down now. A pause keeps the time left on the toast's record,
 * so it goes on where it stopped, also in another region. An update makes a
 * new record, so its time starts again.
 */

import type { ToastRecord } from './queue';

export interface Countdowns {
  /** Counts down exactly these; every other one stops where it is. */
  run(records: readonly ToastRecord[]): void;
}

export function createCountdowns(
  onEnd: (record: ToastRecord) => void,
): Countdowns {
  const running = new Map<
    ToastRecord,
    { readonly since: number; readonly timer: ReturnType<typeof setTimeout> }
  >();
  return {
    run(records) {
      const now = performance.now();
      for (const [record, { since, timer }] of running) {
        if (records.includes(record)) continue;
        clearTimeout(timer);
        running.delete(record);
        record.timeLeft = Math.max(0, record.timeLeft - (now - since));
      }
      for (const record of records) {
        if (running.has(record) || record.timeLeft === Infinity) continue;
        const timer = setTimeout(() => {
          running.delete(record);
          record.timeLeft = 0;
          onEnd(record);
        }, record.timeLeft);
        running.set(record, { since: now, timer });
      }
    },
  };
}
