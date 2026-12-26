const log = document.getElementById('log');
const field = document.querySelector('uni-color-field');
const swatch = document.querySelector('.swatch');

const show = (color) =>
  color
    ? swatch.style.setProperty('--swatch', color)
    : swatch.style.removeProperty('--swatch');
show(field.getAttribute('default-value'));

field.addEventListener('valuecommit', (event) => {
  show(event.detail);
  log.textContent = `${event.detail} (${event.reason}, ${event.source})`;
});
