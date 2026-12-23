const log = document.getElementById('log');

for (const picker of document.querySelectorAll('uni-date-picker')) {
  picker.addEventListener('valuechange', (event) => {
    log.textContent = `${picker.id}: ${event.detail ?? 'none'}`;
  });
}
