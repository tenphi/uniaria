// In your app: import { createToastQueue } from '@uniaria/core/toast-region';
const toasts = createToastQueue();
const log = document.getElementById('log');
const template = document.getElementById('toast');

function create(id) {
  const element = template.content.firstElementChild.cloneNode(true);
  for (const part of [element, ...element.children]) part.dataset.key = id;
  return element;
}

// Never moves or replaces a toast that stays: it keeps its focus.
function render(root, shown) {
  const elements = new Map(
    [...root.children].map((element) => [element.dataset.key, element]),
  );
  for (const [id, element] of elements) {
    if (!shown.some((toast) => toast.id === id)) element.remove();
  }
  shown.forEach((toast, index) => {
    const element = elements.get(toast.id) ?? create(toast.id);
    const [title, description, action] = element.children;
    title.textContent = toast.title;
    description.textContent = toast.description ?? '';
    description.hidden = !toast.description;
    action.textContent = toast.action?.label ?? '';
    action.hidden = !toast.action;
    if (root.children[index] !== element) {
      root.insertBefore(element, root.children[index]);
    }
  });
}

for (const region of document.querySelectorAll('uni-toast-region')) {
  const root = region.firstElementChild;
  region.addEventListener('toastschange', (event) => {
    render(root, event.detail);
  });
  region.addEventListener('dismiss', (event) => {
    log.textContent = `dismiss: ${event.detail.reason}`;
  });
  region.queue = toasts;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ACTIONS = {
  saved: () => toasts.add({ title: 'Saved', type: 'success' }),
  deleted: () =>
    toasts.add({
      title: 'Message deleted',
      action: { label: 'Undo', onAction: () => wait(1000) },
    }),
  async upload() {
    const id = toasts.add({ title: 'Uploading…', duration: null });
    await wait(2000);
    toasts.update(id, {
      title: 'Upload failed',
      description: 'The file is larger than 10 MB.',
      type: 'error',
      duration: 10_000,
    });
  },
};
for (const button of document.querySelectorAll('[data-toast]')) {
  button.addEventListener('press', ACTIONS[button.dataset.toast]);
}

document
  .getElementById('stacked')
  .addEventListener('selectedchange', ({ detail: isSelected }) => {
    for (const region of document.querySelectorAll('uni-toast-region')) {
      region.toggleAttribute('stacked', isSelected);
    }
  });
