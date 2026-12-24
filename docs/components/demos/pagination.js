// In your app: import { paginationRange } from '@uniaria/core/collections';
// and import { announce } from '@uniaria/core/dom';
const PAGE_COUNT = 10;
const pages = document.getElementById('pages');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
let page = 4;

function entry(item) {
  if (typeof item !== 'number') {
    const gap = document.createElement('span');
    gap.setAttribute('aria-hidden', 'true');
    gap.textContent = '…';
    return gap;
  }
  const host = document.createElement('uni-button');
  host.innerHTML = `<button type="button" data-uni="button" aria-label="Page ${item}">${item}</button>`;
  host.addEventListener('press', () => goTo(item));
  return host;
}

// Keeps the element of every entry that stays, so focus stays too.
const shown = new Map();
function render() {
  const items = paginationRange({ page, pageCount: PAGE_COUNT });
  for (const [item, element] of shown) {
    if (items.includes(item)) continue;
    element.remove();
    shown.delete(item);
  }
  items.forEach((item, index) => {
    if (!shown.has(item)) shown.set(item, entry(item));
    const element = shown.get(item);
    if (pages.children[index] !== element) {
      pages.insertBefore(element, pages.children[index] ?? null);
    }
    const button = element.querySelector('button');
    if (item === page) button.setAttribute('aria-current', 'page');
    else button?.removeAttribute('aria-current');
  });
  previous.isDisabled = page === 1;
  next.isDisabled = page === PAGE_COUNT;
  document.getElementById('rows').innerHTML = [1, 2, 3]
    .map((row) => `<li>Result ${(page - 1) * 3 + row}</li>`)
    .join('');
}

function goTo(target) {
  if (target === page) return;
  page = target;
  render();
  // Nothing else says it: focus stays where it is.
  announce(`Page ${page} of ${PAGE_COUNT}`, { politeness: 'polite' });
}

previous.addEventListener('press', () => goTo(page - 1));
next.addEventListener('press', () => goTo(page + 1));
render();
