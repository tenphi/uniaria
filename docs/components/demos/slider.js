const log = document.getElementById('log');

// A property, not an attribute: the options are an object.
document.getElementById('price').formatOptions = {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
};

const show = (value) => (Array.isArray(value) ? value.join('–') : value);

document.addEventListener('valuechange', (event) => {
  log.textContent = `${event.target.id}: ${show(event.detail)} (${event.reason}, ${event.source})`;
});

document.addEventListener('valuecommit', () => {
  log.textContent += ', committed';
});
