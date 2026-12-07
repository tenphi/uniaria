const log = document.getElementById('log');

document.getElementById('edit').addEventListener('action', (event) => {
  log.textContent = `action: ${event.detail}`;
});
