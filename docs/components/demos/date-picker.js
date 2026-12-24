const log = document.getElementById('log');

// `@uniaria/core/dates` has the math for others, such as the last 7 days.
document.getElementById('trip').presets = [
  { key: 'month', value: (today) => [`${today.slice(0, 7)}-01`, today] },
  { key: 'year', value: (today) => [`${today.slice(0, 4)}-01-01`, today] },
];

for (const picker of document.querySelectorAll('uni-date-picker')) {
  picker.addEventListener('valuechange', (event) => {
    log.textContent = `${picker.id}: ${[event.detail].flat().join(' – ') || 'none'}`;
  });
}
