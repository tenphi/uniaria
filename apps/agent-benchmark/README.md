# Agent benchmark screen

UI SDK's agent benchmark asks an agent to change a project's settings and counts what it took: tool calls, text read, time, tokens and cost (`references/ui-sdk/benchmarks/agent`). This app is the same settings screen built with UniAria's custom elements, so UI SDK's harness runs against it unchanged (agent bridge spec, Testing).

- The fields, labels and save come from UI SDK's `settings.ts`.
- A member's menu is a Popover of buttons, and the tabs are UniAria's Tabs. The Email and Slack sections are a small definition of the app's own (`src/places.ts`), since UniAria has no Accordion yet; like Tabs', its `agent` field says it reveals what it holds.
- With `?agent`, the page puts `createAgent()` on `window.__agent` and `agentTools` on `window.__agentTools`, as the harness expects.

## Run it

You need the Claude Code CLI, signed in, and Chromium for Playwright.

```sh
pnpm references ui-sdk
pnpm -C apps/agent-benchmark dev
node references/ui-sdk/benchmarks/agent/harness/bench.mjs --framework react --headless
```

The harness finds this page on port 5410 by its `agent-benchmark` meta tag and starts nothing of its own. It opens every row of its React table against this one screen: the three browser-tools rows measure UniAria's screen with browser tools, and the agent-tools row measures it with the bridge.

## Results

One run with Sonnet through Claude Code, on December 3, 2026, with the harness at UI SDK's `0bb3e62`, while the tabs were still the app's own definition. Every run was correct. All four rows are this screen; the harness names its rows after UI SDK's libraries.

| Tools   | Tool calls | Text read | Time | Tokens | Cost   |
| ------- | ---------- | --------- | ---- | ------ | ------ |
| Browser | 17         | 36.6k     | 22 s | 265.9k | $0.116 |
| Browser | 17         | 36.6k     | 24 s | 266.0k | $0.117 |
| Browser | 17         | 36.6k     | 29 s | 266.1k | $0.117 |
| Agent   | 2          | 4.6k      | 8 s  | 24.4k  | $0.021 |

With the bridge, the agent did the whole task in one `act` call, then `done`, as on UI SDK's own screen (2 calls, $0.021 in its README).
