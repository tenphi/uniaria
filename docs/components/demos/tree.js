const log = document.getElementById('log');
const files = document.getElementById('files');

files.addEventListener('action', (event) => {
  log.textContent = `action: ${event.detail}`;
});
files.addEventListener('expandedkeyschange', (event) => {
  log.textContent = `open: ${event.detail.join(', ') || 'none'}`;
});
