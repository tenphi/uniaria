const code = document.getElementById('code');
const log = document.getElementById('log');

document.getElementById('verify').addEventListener('submit', (event) => {
  event.preventDefault();
  const isRight = new FormData(event.target).get('code') === '482915';
  code.isInvalid = !isRight;
  log.textContent = isRight ? 'Welcome back' : '';
  // Start over: an uncontrolled value again, after it is emptied.
  if (!isRight) {
    code.value = '';
    code.value = undefined;
  }
});

code.addEventListener('valuechange', () => {
  code.isInvalid = false;
});
