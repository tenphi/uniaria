const log = document.getElementById('log');

document.addEventListener('valuechange', (event) => {
  log.textContent = `${event.target.id}: ${event.detail} (${event.reason}, ${event.source})`;
});
