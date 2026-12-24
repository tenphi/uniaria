const filters = document.getElementById('filters');
const log = document.getElementById('log');

document.getElementById('side').addEventListener('change', (event) => {
  filters.side = event.target.value;
});
filters.addEventListener('dismiss', (event) => {
  log.textContent = `dismiss: ${event.detail.reason}`;
});
