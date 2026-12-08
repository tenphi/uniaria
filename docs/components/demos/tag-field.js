const log = document.getElementById('log');

/** One tag's elements, each with the tag's key. */
function renderTag(tag) {
  const part = (name, tagName = 'div') => {
    const element = document.createElement(tagName);
    element.dataset.element = name;
    element.dataset.key = tag.key;
    return element;
  };
  const row = part('Tag');
  const cell = part('TagCell');
  const label = part('TagLabel', 'span');
  label.textContent = tag.textValue;
  const remove = part('TagRemove', 'button');
  remove.textContent = '×';
  cell.append(label, remove);
  row.append(cell);
  return row;
}

// The field never creates a tag: the page renders one per value. Rows that
// stay are kept, since taking a focused row out of the page would blur it.
function renderTags(field, tags) {
  const list = field.querySelector('[data-element="TagList"]');
  const keys = new Set(tags.map((tag) => tag.key));
  for (const row of [...list.children]) {
    if (!keys.has(row.dataset.key)) row.remove();
  }
  for (const tag of tags) {
    const selector = `[data-element="Tag"][data-key="${CSS.escape(tag.key)}"]`;
    if (!list.querySelector(selector)) list.append(renderTag(tag));
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const recipients = document.getElementById('recipients');
recipients.normalizeTag = (text) => text.toLowerCase();
recipients.validateTag = (value) =>
  EMAIL.test(value) || 'Enter an email address';

const labels = document.getElementById('labels');

for (const field of [recipients, labels]) {
  field.addEventListener('tagschange', (event) =>
    renderTags(field, event.detail),
  );
  field.addEventListener('valuechange', (event) => {
    log.textContent = `${field.id}: ${event.detail.join(', ') || 'none'}`;
  });
}

recipients.defaultValue = ['ana@example.com'];
labels.defaultValue = ['triage', 'docs'];
for (const field of [recipients, labels]) {
  renderTags(field, field.instance.getState().tags);
}
