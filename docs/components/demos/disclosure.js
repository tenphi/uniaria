const log = document.getElementById('log');

// The group reports which sections are open; a disclosure on its own, its
// own state.
document.addEventListener('valuechange', (event) => {
  log.textContent = `${event.target.id}: ${event.detail.join(', ') || 'none'} (${event.reason}, ${event.source})`;
});
document.addEventListener('expandedchange', (event) => {
  if (event.target.id !== 'advanced') return;
  log.textContent = `advanced: ${event.detail ? 'expanded' : 'collapsed'} (${event.reason}, ${event.source})`;
});
