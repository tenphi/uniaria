const list = document.querySelector('.list');
const items = () => [...list.children];

// The page only moves its own markup. The element slides what moved.
document.getElementById('shuffle').addEventListener('click', () => {
  list.append(...items().sort(() => Math.random() - 0.5));
});

document.getElementById('sort').addEventListener('click', () => {
  list.append(...items().sort((a, b) => a.dataset.key - b.dataset.key));
});

document.getElementById('remove').addEventListener('click', () => {
  items()[0]?.remove();
});
