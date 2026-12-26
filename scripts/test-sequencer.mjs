/**
 * The order Vitest runs test files in: the longest first, so that none
 * starts late and runs on alone. Vitest's own order puts the biggest files
 * first when it has no recorded times, as in CI and in a fresh checkout, and
 * a conformance file, the slowest kind, is a few lines.
 *
 * With `TEST_SHARD_PLAN`, `--shard` takes the shard's files from the plan
 * `test-shards.mjs` wrote rather than by a hash of their paths: those of the
 * job's browser number `TEST_RUN`.
 */

import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';

import { BaseSequencer } from 'vitest/node';

import { guessTime } from './test-shards.mjs';

const browserOf = (spec) =>
  /^browser \((\w+)\)$/.exec(spec.project.name)?.[1] ?? spec.project.name;

export class PlannedSequencer extends BaseSequencer {
  #plan = process.env.TEST_SHARD_PLAN
    ? JSON.parse(readFileSync(process.env.TEST_SHARD_PLAN, 'utf8'))
    : undefined;

  #file(spec) {
    return relative(this.ctx.config.root, spec.moduleId).split(sep).join('/');
  }

  #time(spec) {
    const file = this.#file(spec);
    return (
      this.#plan?.times[browserOf(spec)]?.[file] ??
      this.ctx.cache.getFileTestResults(`${spec.project.name}:${file}`)
        ?.duration ??
      guessTime(file)
    );
  }

  async shard(specs) {
    if (!this.#plan) return super.shard(specs);
    const { index, count } = this.ctx.config.shard;
    const files = new Set(specs.map((spec) => this.#file(spec)));
    // Vitest looks for test files by its own patterns: a file the plan
    // doesn't know would run in no job, and pass unseen.
    const known = new Set(this.#plan.files);
    const strays = [
      ...[...files].filter((file) => !known.has(file)),
      ...[...known].filter((file) => !files.has(file)),
    ];
    if (strays.length > 0) {
      throw new Error(
        `The shard plan and Vitest disagree on the test files: ${strays.join(', ')}. TEST_FILE in scripts/test-shards.mjs must match the browser project's \`include\`.`,
      );
    }
    return specs.filter((spec) =>
      this.#plan.shards
        .find(
          (shard) =>
            shard.browser === browserOf(spec) &&
            shard.shard === `${index}/${count}`,
        )
        ?.runs[Number(process.env.TEST_RUN ?? 0)]?.includes(this.#file(spec)),
    );
  }

  async sort(specs) {
    // Vitest's order between projects, and ours inside each.
    const projects = new Map();
    for (const spec of await super.sort(specs)) {
      const own = projects.get(spec.project.name) ?? [];
      own.push(spec);
      projects.set(spec.project.name, own);
    }
    return [...projects.values()].flatMap((own) =>
      own.sort((a, b) => this.#time(b) - this.#time(a)),
    );
  }
}
