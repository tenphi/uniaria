// In your app: import { getFileKey } from '@uniaria/core/file-field';
const field = document.getElementById('attachments');
const list = field.querySelector('[data-element="List"]');

/** A row with the file's name and a button that removes it. */
function createRow({ key, file }) {
  const row = document.createElement('li');
  row.dataset.element = 'Item';
  row.dataset.key = key;
  row.textContent = file.name;
  const remove = document.createElement('button');
  remove.dataset.element = 'Remove';
  remove.dataset.key = key;
  remove.textContent = '×';
  row.append(remove);
  return row;
}

// Rows of files that stay are kept in place: taking a focused button out of
// the page would blur it.
function renderRows(items) {
  const keys = new Set(items.map(({ key }) => key));
  for (const row of [...list.children]) {
    if (!keys.has(row.dataset.key)) row.remove();
  }
  const shown = new Set([...list.children].map((row) => row.dataset.key));
  for (const item of items) {
    if (!shown.has(item.key)) list.append(createRow(item));
  }
}

field.addEventListener('fileschange', ({ detail }) => renderRows(detail));
// Files that were chosen before this script ran.
renderRows(field.value.map((file) => ({ key: getFileKey(file), file })));
