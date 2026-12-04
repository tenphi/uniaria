// The page's demo bundle (`apps/docs/demo/home.ts`) exports the agent bridge.
const { createAgent } = window.UniAriaDemo;

// The task an agent would send: one act() call with five steps.
const steps = [
  { ref: 'Project name', action: 'setValue', args: ['Orbit'] },
  { ref: 'Region', action: 'setValue', args: ['Tokyo'] },
  { ref: 'Seats', action: 'setValue', args: [12] },
  { ref: 'Weekly digest', action: 'setChecked', args: [true] },
  { ref: 'Save', action: 'press' },
];

const form = document.getElementById('settings');
const saved = document.getElementById('saved');
const run = document.getElementById('run');
const log = document.getElementById('log');

document.getElementById('region').defaultValue = ['fra'];

const quote = (value) => JSON.stringify(value).replaceAll('"', "'");
const call = ({ action, args = [] }) =>
  `${action}(${args.map(quote).join(', ')})`;

document.getElementById('steps').textContent = [
  'await agent.act({',
  '  steps: [',
  ...steps.map(
    ({ ref, action, args }) =>
      `    { ref: ${quote(ref)}, action: ${quote(action)}${
        args ? `, args: [${args.map(quote).join(', ')}]` : ''
      } },`,
  ),
  '  ],',
  '});',
].join('\n');

const entry = (text, kind) => {
  const item = Object.assign(document.createElement('li'), {
    textContent: text,
  });
  if (kind) item.dataset.kind = kind;
  log.append(item);
};

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  saved.textContent = `Saved: ${Object.entries(data)
    .map(([name, value]) => `${name}=${value}`)
    .join(', ')}`;
});

// The bridge asks `allow` before every step, and before every tab it opens
// on the way. Here it only waits, so you can watch each change land.
let next = 0;
const agent = createAgent({
  allow: async (step) => {
    // The bridge passes the step resolved (an option's key for its label),
    // so the log shows the step as written, and a tab it opens as it is.
    const own = step.label === steps[next]?.ref ? steps[next++] : undefined;
    const text = `${step.label}: ${call(own ?? step)}`;
    // It looks behind a closed tab before it opens it for the step: one line.
    if (!own && log.lastElementChild?.textContent === text) return true;
    entry(text, own ? undefined : 'opened');
    await new Promise((resolve) => setTimeout(resolve, 650));
    return true;
  },
});
// Puts the card back between runs, without the pauses.
const reset = createAgent();

run.addEventListener('click', async () => {
  const button = run.closest('uni-button');
  button.isDisabled = true;
  log.replaceChildren();
  form.reset();
  saved.textContent = 'Not saved yet.';
  await reset.act({
    steps: [{ ref: 'Settings', action: 'setValue', args: ['General'] }],
  });
  const read = agent.snapshot().filter((c) => c.ref.startsWith('c'));
  entry(`snapshot(): ${read.length} components, as data`, 'note');
  next = 0;
  const result = await agent.act({ steps });
  entry(
    result.ok
      ? `ok: one call, ${steps.length} steps`
      : `failed at step ${result.error.step}: ${result.error.message}`,
    result.ok ? 'done' : 'failed',
  );
  button.isDisabled = false;
});
