const upload = document.getElementById('upload');
const log = document.getElementById('log');
let timer;

document.getElementById('start').addEventListener('click', () => {
  clearInterval(timer);
  log.textContent = '';
  // The amount is unknown until the first answer.
  upload.setValue(null);
  let percent = -10;
  timer = setInterval(() => {
    percent = Math.min(100, percent + 2);
    if (percent >= 0) upload.setValue(percent);
    if (percent < 100) return;
    clearInterval(timer);
    // The bar says nothing: what ended is yours to say.
    log.textContent = 'Report.pdf uploaded';
  }, 80);
});
