import * as THREE from 'three';

// Condensed block lettering, drawn upright on a 100-unit cap height.
// Additional contours cut the counters in R and 0.
const outlines = {
  C: [[58,35, 58,13, 46,0, 12,0, 0,12, 0,88, 12,100, 46,100, 58,88, 58,65, 38,65, 38,80, 35,83, 23,83, 20,80, 20,20, 23,17, 35,17, 38,20, 38,35]],
  R: [[0,0, 0,100, 48,100, 60,88, 60,52, 49,41, 63,0, 41,0, 29,38, 20,38, 20,0],
      [20,55, 37,55, 40,58, 40,80, 37,83, 20,83]],
  I: [[0,0, 0,100, 21,100, 21,0]],
  K: [[0,0, 0,100, 20,100, 20,60, 40,100, 62,100, 38,53, 63,0, 40,0, 23,36, 20,31, 20,0]],
  E: [[0,0, 0,100, 52,100, 52,82, 20,82, 20,60, 47,60, 47,43, 20,43, 20,18, 52,18, 52,0]],
  T: [[19,0, 19,82, 0,82, 0,100, 58,100, 58,82, 39,82, 39,0]],
  2: [[0,0, 0,30, 37,65, 37,80, 34,83, 23,83, 20,80, 20,66, 0,66, 0,88, 12,100, 45,100, 57,88, 57,58, 20,23, 20,18, 57,18, 57,0]],
  0: [[12,0, 0,12, 0,88, 12,100, 47,100, 59,88, 59,12, 47,0],
      [23,17, 36,17, 39,20, 39,80, 36,83, 23,83, 20,80, 20,20]],
  7: [[6,0, 36,82, 0,82, 0,100, 58,100, 58,84, 28,0]],
};

function contour(points, offset, italic = 0) {
  const path = new THREE.Shape();
  for (let i = 0; i < points.length; i += 2) {
    const y = points[i + 1];
    const x = offset + points[i] + y * italic;
    if (i) path.lineTo(x, y);
    else path.moveTo(x, y);
  }
  return path;
}

// A vertical studio reflection across the caps, bright bevels and dark returns.
// Encode the finish in the UVs so the entire word takes one draw call.
function relief(shapes, red, depth = 25) {
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth, bevelThickness: 2.2, bevelSize: 1.9, bevelSegments: 2,
  });
  const { position, normal, uv } = geo.attributes;
  const swatches = red
    ? ['#950721', '#f31833', '#ff4050', '#ff6a6c', '#ffe1ca', '#ff7f74', '#7e0820']
    : ['#93aecb', '#d7e8ff', '#f6fbff', '#ffffff', '#ffffff', '#d8eaff', '#506584'];
  const map = new THREE.DataTexture(new Uint8Array(swatches.flatMap(hex => [
    ...hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)), 255,
  ])), swatches.length, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  for (let i = 0; i < position.count; i++) {
    const nz = normal.getZ(i);
    const band = nz > .99 ? position.getY(i) * .03 : nz > .01 ? (nz > .65 ? 4 : 5) : 6;
    uv.setXY(i, (band + .5) / swatches.length, .5);
  }
  geo.translate(0, -50, -depth / 2);
  return new THREE.Mesh(geo, new THREE.MeshPhongMaterial({
    map, shininess: 38, specular: red ? 0x553339 : 0x888899,
  }));
}

function cricketBall() {
  const ball = new THREE.Group();
  // Subtle variation in the red leather, carried around with the seam.
  const grain = new Uint8Array(128 * 64 * 4);
  for (let i = 0; i < grain.length; i += 4) {
    const shade = 197 + Math.floor(Math.random() * 59);
    grain.set([shade, shade, shade, 255], i);
  }
  const map = new THREE.DataTexture(grain, 128, 64);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const leather = new THREE.MeshPhongMaterial({ map, color: 0xe71429, shininess: 24, specular: 0x89454a });
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(54, 40, 28), leather));
  const seam = new THREE.Group();
  seam.rotation.set(1.19, 0, .58, 'ZXY');
  ball.add(seam);
  seam.add(new THREE.Mesh(new THREE.TorusGeometry(54, 2.35, 8, 80),
    new THREE.MeshPhongMaterial({ color: 0x980c1e })));
  const thread = new THREE.MeshPhongMaterial({ color: 0xffedcc });
  const count = 38;
  const stitches = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.18, 3.6, 2, 5), thread, count * 2);
  const stitch = new THREE.Object3D();
  for (let i = 0; i < count * 2; i++) {
    const angle = i * Math.PI * 2 / count;
    const side = i < count ? 1 : -1;
    stitch.position.set(53.9 * Math.cos(angle), 53.9 * Math.sin(angle), side * 5);
    stitch.rotation.set(side * .29, 0, angle, 'ZXY');
    stitch.updateMatrix();
    stitches.setMatrixAt(i, stitch.matrix);
  }
  seam.add(stitches);
  return ball;
}

function build(scene) {
  const title = new THREE.Group();
  scene.add(title);
  const ball = cricketBall();
  ball.position.set(107, 1, 10);
  title.add(ball);
  const fins = relief([
    [0,51, 86,68, 82,47], [24,24, 77,40, 85,26], [34,78, 91,97, 79,81],
  ].map(points => contour(points, 0)), true, 12);
  fins.position.z = -14;
  title.add(fins);
  let x = 174;
  for (const word of ['CRICKET', '2027']) {
    const shapes = [];
    for (const char of word) {
      const [outer, ...holes] = outlines[char];
      const shape = contour(outer, x, .17);
      shape.holes = holes.map(points => contour(points, x, .17));
      shapes.push(shape);
      x += Math.max(...outer.filter((_, i) => i % 2 === 0)) + 10;
    }
    const letters = relief(shapes, word === '2027');
    letters.scale.y = 1.15;
    title.add(letters);
    if (word === 'CRICKET') x += 16;
  }
  for (const child of title.children) child.position.x -= (x + 7) / 2;
  scene.add(new THREE.HemisphereLight(0xfffaff, 0x94b4ed, 1.48));
  const key = new THREE.DirectionalLight(0xfff6ee, 2.95);
  key.position.set(-4, 7, 8);
  const rim = new THREE.DirectionalLight(0xb4dbff, 2.4);
  rim.position.set(4, 2, -3);
  scene.add(key, rim);
  return { title, ball, width: x + 34 };
}

// The splash borrows the running menu renderer for a single light pass.
const openingLights = new WeakMap();
export function lightTitle(heading, freeze = false) {
  return openingLights.get(heading)?.(freeze);
}

export function mountLogo(heading) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500);
  camera.position.z = 750;
  let renderer, model, visible = false, failed = false, frame = 0;
  let start, last, dx = 0, dy = 0, aimX = 0, aimY = 0;
  let sweep, frozen = false;
  openingLights.set(heading, hold => {
    frozen = hold;
    const light = new THREE.SpotLight(0xfff3dc, 0, 0, .45, .94, 2);
    const begun = performance.now();
    scene.add(light, light.target);
    sweep = now => {
      const u = hold ? .69 : (now - begun - 320) / 770;
      const x = (u - .5) * 1190;
      light.position.set(x + 52, 75, 240 - x * .18);
      light.target.position.set(x, 0, -x * .18);
      light.intensity = u > 0 && u < 1 ? 470000 : 0;
    };
    return () => {
      light.removeFromParent();
      light.target.removeFromParent();
      light.dispose();
      sweep = null;
      frozen = false;
    };
  });

  function pointer(e) {
    aimX = e.clientX / innerWidth - .5;
    aimY = e.clientY / innerHeight - .5;
  }
  function draw(now) {
    frame = 0;
    if (!reduced.matches) frame = requestAnimationFrame(draw);
    if (now - last < 32) return;
    last = now;
    const t = frozen ? 2 : reduced.matches ? 0 : (now - start) / 1000;
    const enter = reduced.matches ? 0 : Math.max(0, 1 - t / .65) ** 3;
    dx += (aimX - dx) * .1;
    dy += (aimY - dy) * .1;
    if (frozen) dx = dy = 0;
    sweep?.(now);
    model.title.rotation.set(-.21 + .045 * Math.sin(t * 1.3) + dy * .16 - enter * .42,
      .18 + .065 * Math.sin(t * .94) + dx * .16 + enter * .4, 0, 'YXZ');
    model.title.scale.setScalar(1 - enter * .18);
    model.ball.rotation.set(.24 * Math.sin(t * .87), t * .72 - enter * 3, .16 * Math.sin(t * .8));
    renderer.render(scene, camera);
    heading.classList.add('rendered');
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener('pointermove', pointer);
  }
  function refresh() {
    stop();
    if (!visible || document.hidden || failed) return;
    const { clientWidth: w, clientHeight: h } = heading;
    if (!w || !h) return;
    if (!renderer) {
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        model = build(scene);
      } catch {
        failed = true;
        dispose();
        return;
      }
      const canvas = renderer.domElement;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.addEventListener('webglcontextlost', () => {
        stop();
        heading.classList.remove('rendered');
      });
      canvas.addEventListener('webglcontextrestored', refresh);
      heading.append(canvas);
    }
    if (renderer.getContext().isContextLost()) return;
    const scale = Math.max(model.width / w, 140 / h);
    camera.right = w * scale / 2;
    camera.top = h * scale / 2;
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(w, h, Math.min(devicePixelRatio, 2));
    dx = dy = aimX = aimY = 0;
    if (!reduced.matches) window.addEventListener('pointermove', pointer, { passive: true });
    last = -Infinity;
    draw(performance.now());
  }
  const observer = new ResizeObserver(refresh);
  function setVisible(on) {
    if (visible === on) return;
    visible = on;
    if (on) {
      start = performance.now();
      observer.observe(heading);
      reduced.addEventListener('change', refresh);
      document.addEventListener('visibilitychange', refresh);
    } else {
      observer.disconnect();
      reduced.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
      stop();
    }
  }
  function dispose() {
    openingLights.delete(heading);
    setVisible(false);
    scene.traverse(obj => {
      if (!obj.isMesh) return;
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
      if (obj.isInstancedMesh) obj.dispose();
    });
    renderer?.dispose();
    renderer?.domElement.remove();
    heading.classList.remove('rendered');
  }
  return { setVisible, dispose };
}
