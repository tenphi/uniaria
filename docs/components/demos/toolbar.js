const formatting = document.getElementById('formatting');
const note = document.getElementById('note');
const log = document.getElementById('log');

// Each toggle sets its style on the note.
formatting.addEventListener('selectedchange', (event) => {
  const { style } = event.target.querySelector('[data-style]').dataset;
  note.classList.toggle(style, event.detail);
});

// Where focus is in the toolbar, as the arrow keys move it.
formatting.addEventListener('focusin', (event) => {
  const name =
    event.target.getAttribute('aria-label') || event.target.textContent.trim();
  log.textContent = `Focus on ${name}.`;
});

// The pattern's shortcut from the editor to its toolbar.
note.addEventListener('keydown', (event) => {
  if (event.altKey && event.key === 'F10') {
    event.preventDefault();
    formatting.focus();
  }
});
