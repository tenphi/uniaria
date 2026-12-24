const log = document.getElementById('log');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

document.getElementById('commands').addEventListener('action', (event) => {
  log.textContent = `action: ${event.detail}`;
  if (event.detail !== 'publish') return;
  // The command is pending until this settles.
  event.waitUntil(
    wait(2000).then(() => {
      log.textContent = 'Published';
    }),
  );
});
