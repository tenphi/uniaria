const editor = document.getElementById('editor');
const toggle = document.getElementById('toggle');
const log = document.getElementById('log');

const percent = (layout) =>
  Object.entries(layout)
    .map(([key, size]) => `${key} ${Math.round(size)}%`)
    .join(', ');

document.addEventListener('layoutcommit', (event) => {
  log.textContent = `${event.target.id}: ${percent(event.detail)} (${event.reason}, ${event.source})`;
});

// The button follows whether the file tree is collapsed. The inner
// splitter's events bubble through this one, so check where they come from.
editor.addEventListener('layoutchange', (event) => {
  if (event.target !== editor) return;
  toggle.textContent = event.detail.files === 0 ? 'Show files' : 'Hide files';
});
toggle.addEventListener('click', () => {
  if (editor.layout.files === 0) editor.expand('files');
  else editor.collapse('files');
});
