#!/usr/bin/env node
/**
 * Evaluates the `uniaria-build` skill (#94): for each task in `tasks/`, an
 * agent (Claude Code, headless) builds it in `runs/<task>/` with only the
 * skill (`.claude/skills/uniaria-build/`) and the docs that `@uniaria/core`
 * ships (`.harnesspm/docs/uniaria/`, where harnesspm puts them), then the
 * task's judge test runs against what it wrote: tests and `checkPattern`.
 * Results go to `runs/results.json` and print as a table.
 *
 *   node run.mjs [--task <name>] [--model sonnet]
 *
 * Needs the Claude Code CLI, signed in, and costs a model run per task.
 */

import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const here = import.meta.dirname;
const core = path.resolve(here, '../../packages/core');
const { values: flags } = parseArgs({
  options: {
    task: { type: 'string' },
    model: { type: 'string', default: 'sonnet' },
  },
});

// The docs as the package ships them.
spawnSync('node', [path.join(core, 'scripts/agent-docs.mjs')], {
  stdio: 'inherit',
});

const tasks = flags.task ? [flags.task] : readdirSync(path.join(here, 'tasks'));
const results = [];
for (const task of tasks) {
  const dir = path.join(here, 'runs', task);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(
    path.join(core, 'harness/skills/uniaria-build'),
    path.join(dir, '.claude/skills/uniaria-build'),
    { recursive: true },
  );
  cpSync(path.join(core, 'docs'), path.join(dir, '.harnesspm/docs/uniaria'), {
    recursive: true,
  });
  const prompt = readFileSync(
    path.join(here, 'tasks', task, 'task.md'),
    'utf8',
  );
  const started = Date.now();
  // Only the project's settings, so the skill and the task are all the agent
  // has; file tools only, inside this folder.
  const agent = spawnSync(
    'claude',
    [
      '-p',
      `${prompt}\n\nWork only in the current folder. Write the files the task names there, and nothing outside it.`,
      '--model',
      flags.model,
      '--output-format',
      'json',
      '--setting-sources',
      'project',
      '--strict-mcp-config',
      '--allowedTools',
      'Read,Write,Edit,Glob,Grep,Skill',
      '--disallowedTools',
      'Bash,WebFetch,WebSearch',
    ],
    { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  let run;
  try {
    run = JSON.parse(agent.stdout);
  } catch {
    run = { is_error: true, result: agent.stdout || agent.stderr };
  }
  const report = path.join(dir, 'judge.json');
  spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--config',
      'vitest.config.ts',
      `tasks/${task}/`,
      '--reporter=json',
      `--outputFile=${report}`,
    ],
    { cwd: here, encoding: 'utf8' },
  );
  let judged = { numPassedTests: 0, numTotalTests: 0, testResults: [] };
  try {
    judged = JSON.parse(readFileSync(report, 'utf8'));
  } catch {
    // A file the judge can't import fails every test.
  }
  // What the agent wrote must typecheck too: the errors in its own files.
  const types = spawnSync(
    'pnpm',
    ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.json'],
    {
      cwd: here,
      encoding: 'utf8',
    },
  );
  const typeErrors = (types.stdout ?? '')
    .split('\n')
    .filter(
      (line) => line.startsWith(`runs/${task}/`) && line.includes('error TS'),
    );
  const failed = judged.testResults
    .flatMap((file) => file.assertionResults ?? [])
    .filter((test) => test.status !== 'passed')
    .map(
      (test) =>
        `${test.title}: ${(test.failureMessages ?? []).join(' ').split('\n')[0]}`,
    );
  results.push({
    task,
    passed: judged.numPassedTests,
    total: judged.numTotalTests || failed.length,
    failed,
    typeErrors,
    turns: run.num_turns ?? 0,
    seconds: Math.round((Date.now() - started) / 1000),
    cost: Math.round((run.total_cost_usd ?? 0) * 1000) / 1000,
    message: run.result ?? '',
  });
}

writeFileSync(
  path.join(here, 'runs', 'results.json'),
  `${JSON.stringify(results, null, 2)}\n`,
);
console.log('\nTask                Tests   Types  Turns  Time   Cost');
for (const result of results) {
  console.log(
    `${result.task.padEnd(19)} ${`${result.passed}/${result.total}`.padEnd(7)} ${(result.typeErrors.length ? `${result.typeErrors.length} err` : 'ok').padEnd(6)} ${String(result.turns).padEnd(6)} ${`${result.seconds} s`.padEnd(6)} $${result.cost}`,
  );
  for (const failure of [...result.failed, ...result.typeErrors]) {
    console.log(`  ✗ ${failure}`);
  }
}
