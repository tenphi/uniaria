const card = document.getElementById('card');
const spring = createSpring(card, { response: 0.5, dampingRatio: 0.6 });
const speed = { x: createVelocityTracker(), y: createVelocityTracker() };
let place = 0;
let grip = null;

// Where the card rests: left, in the center or right.
const home = () => ({ x: place * card.parentElement.clientWidth * 0.3, y: 0 });

card.addEventListener('pointerdown', (event) => {
  card.setPointerCapture(event.pointerId);
  // Caught where it shows, also halfway.
  grip = {
    x: event.clientX - spring.value('x'),
    y: event.clientY - spring.value('y'),
  };
  spring.stop();
  speed.x.reset();
  speed.y.reset();
});

card.addEventListener('pointermove', (event) => {
  if (!grip) return;
  spring.set({ x: event.clientX - grip.x, y: event.clientY - grip.y });
  speed.x.add(event.timeStamp, event.clientX);
  speed.y.add(event.timeStamp, event.clientY);
});

// Let go, it goes on at the speed of the finger.
card.addEventListener('lostpointercapture', (event) => {
  grip = null;
  spring.to(home(), {
    velocity: {
      x: speed.x.velocity(event.timeStamp),
      y: speed.y.velocity(event.timeStamp),
    },
  });
});

// Press one while the card moves: it turns around at its speed.
for (const button of document.querySelectorAll('[data-place]')) {
  button.addEventListener('click', () => {
    place = Number(button.dataset.place);
    spring.to(home());
  });
}
