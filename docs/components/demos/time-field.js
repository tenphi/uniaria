const form = document.getElementById('meeting');
const log = document.getElementById('log');

form.addEventListener('valuechange', (event) => {
  log.textContent = `valuechange on ${event.target.id}: ${event.detail} (${event.reason})`;
});

// The hidden inputs give the form 24 hours, whatever the segments show.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  log.textContent = `Submitted ${new URLSearchParams(new FormData(form))}`;
});
