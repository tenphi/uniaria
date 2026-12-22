/**
 * A Vitest reporter that writes how long each browser test file took, by
 * browser, to `TEST_TIMES`: `{ chromium: { 'packages/…': 1234 } }`, in
 * milliseconds. CI's next run plans its shards with them
 * (`test-shards.mjs`).
 */

import { writeFileSync } from 'node:fs';

export default class TestTimesReporter {
  onTestRunEnd(modules) {
    if (!process.env.TEST_TIMES) return;
    const times = {};
    for (const module of modules) {
      const browser = /^browser \((\w+)\)$/.exec(module.project.name)?.[1];
      if (!browser) continue;
      (times[browser] ??= {})[module.relativeModuleId] = Math.round(
        module.diagnostic().duration,
      );
    }
    writeFileSync(process.env.TEST_TIMES, JSON.stringify(times));
  }
}
