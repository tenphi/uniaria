const log = document.getElementById('log');

document.getElementById('filters').addEventListener('valuechange', (event) => {
  log.textContent = `Status: ${event.detail.join(', ') || 'any'}`;
});

// TagGroup only asks: the page removes the tag, and the element reads its
// tags from the markup again.
const fruit = document.getElementById('fruit');
fruit.addEventListener('remove', (event) => {
  for (const key of event.detail) {
    fruit
      .querySelector(`[data-element="Tag"][data-key="${CSS.escape(key)}"]`)
      ?.remove();
  }
  log.textContent = `Removed: ${event.detail.join(', ')}`;
});
