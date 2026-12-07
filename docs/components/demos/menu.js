const log = document.getElementById('log');
const view = document.getElementById('view');

// Each group has its own selection mode, which markup can't say: Sort by
// is radios, Show is checkboxes, and one value holds both.
view.items = [
  {
    key: 'sort',
    selectionMode: 'single',
    items: [
      { key: 'name', textValue: 'Name' },
      { key: 'date', textValue: 'Date modified' },
    ],
  },
  {
    key: 'show',
    selectionMode: 'multiple',
    items: [
      { key: 'hidden', textValue: 'Hidden files' },
      { key: 'extensions', textValue: 'File extensions' },
    ],
  },
];
view.defaultValue = ['name', 'extensions'];

document.addEventListener('action', (event) => {
  log.textContent = `action: ${event.detail}`;
});
view.addEventListener('valuechange', (event) => {
  log.textContent = `valuechange: ${event.detail.join(', ')}`;
});
// In long press mode, a press runs the button's own action.
document.getElementById('save').addEventListener('press', () => {
  log.textContent = 'press: Save';
});
// The link item's address is a fragment, so following it stays here.
window.addEventListener('hashchange', () => {
  log.textContent = `Followed ${location.hash}`;
});
