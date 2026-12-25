const code = document.getElementById('code');
const log = document.getElementById('log');

document.getElementById('verify').addEventListener('submit', (event) => {
  event.preventDefault();
  const isRight = new FormData(event.target).get('code') === '482915';
  log.textContent = isRight ? 'Welcome back' : '';
  // Start over, before the error: a reset is a change, which clears it.
  if (!isRight) event.target.reset();
  code.isInvalid = !isRight;
});

code.addEventListener('valuechange', () => {
  code.isInvalid = false;
});
