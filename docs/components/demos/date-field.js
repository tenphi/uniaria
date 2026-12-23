const form = document.getElementById('invoice');
const log = document.getElementById('log');

// Placeholders are a property only.
document.getElementById('sent').segmentPlaceholders = {
  day: 'TT',
  month: 'MM',
  year: 'JJJJ',
};

form.addEventListener('valuechange', (event) => {
  log.textContent = `valuechange on ${event.target.id}: ${event.detail} (${event.reason})`;
});

// The hidden inputs give the form ISO dates, whatever the segments show.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  log.textContent = `Submitted ${new URLSearchParams(new FormData(form))}`;
});
