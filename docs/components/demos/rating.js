const log = document.getElementById('log');

document.getElementById('quality').addEventListener('valuechange', (event) => {
  log.textContent =
    event.detail === null ? 'Not rated' : `You gave ${event.detail} of 5`;
});
