// A spinning red ball in the browser tab. Browsers do not animate icon files reliably,
// so a few frames are drawn once and swapped in turn.
const FRAMES = 16, SIZE = 64;

function frame(k) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'), m = SIZE / 2, R = m - 2, spin = (k / FRAMES) * Math.PI; // the seam looks the same after half a turn
  const shade = g.createRadialGradient(m - 10, m - 12, 3, m, m, R);
  shade.addColorStop(0, '#ff7a70'); shade.addColorStop(0.35, '#e0242c'); shade.addColorStop(1, '#8e0c18');
  g.fillStyle = shade; g.beginPath(); g.arc(m, m, R, 0, 7); g.fill();
  // Seam: a raised band with a row of stitches either side, turning about a tilted axis.
  const line = (offset, width, colour, dash) => {
    g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.beginPath();
    let on = false;
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2, r = Math.sqrt(1 - offset * offset);
      const x0 = offset, y0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
      const x = x0 * Math.cos(spin) + z0 * Math.sin(spin), z = z0 * Math.cos(spin) - x0 * Math.sin(spin);
      const X = m + (x * 0.94 - y0 * 0.34) * R * 0.97, Y = m + (y0 * 0.94 + x * 0.34) * R * 0.97;
      if (z > 0) { on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; } else on = false;
    }
    g.stroke();
  };
  line(0, 4, '#fff3d6', []);
  line(0.2, 3, '#ffe3c0', [4, 4]); line(-0.2, 3, '#ffe3c0', [4, 4]);
  return c.toDataURL('image/png');
}

// `busy` says when to hold still, so the tab never costs a frame while a ball is in play.
export function spinFavicon(busy = () => false) {
  const link = document.querySelector('link[rel="icon"]');
  const frames = Array.from({ length: FRAMES }, (_, k) => frame(k));
  let k = 2;
  link.type = 'image/png'; link.href = frames[k];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => { if (!busy()) link.href = frames[(k = (k + 1) % FRAMES)]; }, 110);
}
