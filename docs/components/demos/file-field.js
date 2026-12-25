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

// Keep the rows of the files that stay, so focus does too.
field.addEventListener('fileschange', ({ detail }) => {
  const rows = new Map([...list.children].map((row) => [row.dataset.key, row]));
  list.replaceChildren(
    ...detail.map((item) => rows.get(item.key) ?? createRow(item)),
  );
});
