import { lightTitle } from './logo3d.js';

// Move the *live* heading. The empty twin keeps layout (including a scrollable
// setup on short screens) and gives the exact landing rectangle after resize.
export function stageTitle(card, menu, { animate, stop, finish, reduced, freeze }) {
  const slot = card.querySelector('.splash-title');
  const heading = menu.querySelector('.menu h1');
  const place = heading?.cloneNode(false);
  if (heading) {
    heading.replaceWith(place);
    slot.append(heading);
  }
  const shade = card.querySelector('.splash-shade');
  const flash = card.querySelector('.splash-flash');
  const releaseLight = !reduced && heading ? lightTitle(heading, freeze) : null;
  let observer;

  function land() {
    animate(shade, { opacity: [1, 0] }, 460);
    animate(menu, { opacity: [0, 1] }, 390, 70);
    const flight = animate(slot, [], 460, 0, 'cubic-bezier(.65,0,.19,1)');
    function aim() {
      if (!place) return;
      const { x, y, width, height } = place.getBoundingClientRect();
      const dx = x + width / 2 - card.clientWidth / 2;
      const dy = y + height / 2 - card.clientHeight / 2;
      const scale = `scale(${width / slot.offsetWidth}, ${height / slot.offsetHeight})`;
      flight.effect.setKeyframes([
        { transform: 'none', filter: getComputedStyle(slot).filter },
        { transform: `translate(${dx}px, ${dy}px) ${scale}`, filter: 'drop-shadow(0 0 0 transparent)' },
      ]);
    }
    if (place) {
      observer = new ResizeObserver(aim);
      observer.observe(card);
      observer.observe(place);
      aim();
    }
    flight.onfinish = finish;
  }

  shade.style.opacity = '1';
  if (freeze) {
    slot.style.opacity = '1';
  } else if (reduced) {
    animate(card.querySelector('.splash-field'), { opacity: [1, 0] }, 300);
    animate(shade, { opacity: [0, 1] }, 300);
    animate(slot, { opacity: [0, 1] }, 300);
    animate(menu, { opacity: [0, 1] }, 350, 1100);
    animate(shade, { opacity: [1, 0] }, 350, 1100, 'linear', 'forwards');
    animate(slot, { opacity: [1, 0] }, 175, 1100, 'ease-in', 'forwards').onfinish = () => {
      place?.replaceWith(heading);
      if (heading) animate(heading, { opacity: [0, 1] }, 175).onfinish = finish;
      else finish();
    };
  } else {
    flash.style.opacity = '1';
    animate(flash, { transform: ['scale(1.6) translateY(22%)', 'scale(1.15) translateY(-6%)'] }, 340, 0, 'ease-out');
    const slam = animate(slot, [
      { opacity: 0, transform: 'scale(2.35) rotate(-4deg)' },
      { opacity: 1, transform: 'scale(.96)', offset: .77 },
      { opacity: 1, transform: 'none' },
    ], 235, 55, 'cubic-bezier(.23,.8,.32,1)');
    slam.onfinish = () => {
      // Stop outside the controller's update, with the flash still opaque.
      stop();
      animate(flash, { opacity: [1, 0] }, 210, 60);
      animate(slot, { opacity: [1, 1] }, 1010).onfinish = land;
    };
  }
  return () => {
    observer?.disconnect();
    releaseLight?.();
    if (place?.isConnected) place.replaceWith(heading);
    flash.style.opacity = shade.style.opacity = slot.style.opacity = '';
  };
}
