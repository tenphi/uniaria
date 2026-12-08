const username = document.getElementById('username');
const bio = document.getElementById('bio');
const message = document.getElementById('message');
const count = bio.querySelector('[data-element="Description"]');
const log = document.getElementById('log');
const isValid = (value) => /^\w*$/.test(value);

// Refuse spaces as they're typed: the text and the caret go back.
username.addEventListener('valuechange', (event) => {
  if (/\s/.test(event.detail)) event.preventDefault();
});

// Check on blur, as many forms do; once invalid, check on every change.
username.addEventListener('focuschange', (event) => {
  log.textContent = `focuschange: ${event.detail}`;
  if (!event.detail) {
    username.toggleAttribute(
      'invalid',
      !isValid(username.instance.getState().value),
    );
  }
});
username.addEventListener('valuechange', (event) => {
  const refused = event.defaultPrevented ? ', refused' : '';
  log.textContent = `valuechange: "${event.detail}" (${event.reason}${refused})`;
  if (username.hasAttribute('invalid') && isValid(event.detail)) {
    username.removeAttribute('invalid');
  }
});

bio.addEventListener('valuechange', (event) => {
  count.textContent = `${event.detail.length} of 160 characters`;
});

// Outside a form, the shortcut reports the text.
message.addEventListener('valuesubmit', (event) => {
  log.textContent = `valuesubmit: "${event.detail}"`;
});
