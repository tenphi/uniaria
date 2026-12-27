const log = document.getElementById('log');

document.addEventListener('valuechange', (event) => {
  log.textContent = `${event.detail} (${event.reason}, ${event.source})`;
});

document.addEventListener('valuecommit', () => {
  log.textContent += ', committed';
});
