const log = document.getElementById('log');

document.addEventListener('press', (event) => {
  // The pressed button's name: its aria-label, its label part or its text.
  const root = event.target.querySelector('[data-uni="button"]');
  const label = root.querySelector('[data-element="Label"]') ?? root;
  const name = root.getAttribute('aria-label') ?? label.textContent.trim();
  log.textContent = `${name}: press, ${event.detail.pointerType}`;
  // Upload stays pending for two seconds, as while a request runs, and
  // refuses presses until then.
  if (event.target.id === 'upload') {
    log.textContent += ', pending for two seconds';
    event.waitUntil(
      new Promise((resolve) => setTimeout(resolve, 2000)).then(() => {
        log.textContent = 'Upload: done';
      }),
    );
  }
});
