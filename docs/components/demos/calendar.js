const departure = document.getElementById('departure');
const daysOff = document.getElementById('days-off');
const stay = document.getElementById('stay');
const log = document.getElementById('log');

// Data, so a server can send it: a date, a span or days of the week.
departure.unavailableDates = [{ weekdays: [0, 6] }];

document.getElementById('today').addEventListener('click', () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  for (const calendar of [departure, daysOff, stay]) calendar.showDate(today);
});

document.addEventListener('valuechange', (event) => {
  const label = event.target.querySelector('[data-element="Label"]');
  const dates = [event.detail ?? []].flat();
  log.textContent = `${label.textContent}: ${dates.join(event.target === stay ? ' to ' : ', ') || 'nothing'}`;
});
