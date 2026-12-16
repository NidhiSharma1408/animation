const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const heroes = document.querySelector('.heroes');
const score = document.getElementById('score');
const pauseButton = document.getElementById('pause');

const sprite = src => Object.assign(new Image(), { src });
const alive = sprite('images/virus.svg');
const dead = sprite('images/virus-dead.svg');

const VIRUS_COUNT = 14;
const rand = (min, max) => min + Math.random() * (max - min);

let width, height, dome;
let viruses = [];
let sparks = [];
let ripples = [];
let stopped = 0;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = performance.now();

function resize() {
  const dpr = window.devicePixelRatio || 1;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const box = heroes.getBoundingClientRect();
  dome = {
    x: box.left + box.width / 2,
    y: box.bottom - 8, // the top edge of the ground
    rx: Math.min(box.width * 0.6, width * 0.49),
    ry: box.height * 1.12,
  };
}

/** A new virus, entering from the left, right or top edge and heading for the dome. */
function spawn() {
  const r = rand(16, 36) * Math.min(1, Math.max(0.6, width / 900));
  const side = Math.floor(rand(0, 3));
  const x = side === 0 ? -r : side === 1 ? width + r : rand(0, width);
  const y = side === 2 ? -r : rand(0, height * 0.6);
  const angle = Math.atan2(dome.y - dome.ry / 2 - y, dome.x - x);
  const speed = rand(35, 90);
  return {
    x, y, r,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle: 0,
    spin: 0,
    phase: rand(0, Math.PI * 2),
    dead: false,
    life: 1,
  };
}

function kill(v) {
  v.dead = true;
  v.vx *= -0.4;
  v.vy = -140;
  v.spin = rand(-5, 5);
  score.value = `${++stopped} ${stopped === 1 ? 'virus' : 'viruses'} stopped`;

  for (let i = 0; i < 12; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(60, 220);
    sparks.push({ x: v.x, y: v.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1 });
  }
}

const touchesDome = v =>
  ((v.x - dome.x) / (dome.rx + v.r * 0.6)) ** 2 +
  ((v.y - dome.y) / (dome.ry + v.r * 0.6)) ** 2 < 1;

function update(dt, time) {
  for (const v of viruses) {
    if (v.dead) {
      v.angle += v.spin * dt;
      v.vy += 500 * dt;
      v.life -= dt * 0.7;
    } else {
      v.angle = Math.sin(time * 1.5 + v.phase) * 0.3; // wobble, face stays upright
    }
    v.x += v.vx * dt;
    v.y += v.vy * dt + (v.dead ? 0 : Math.sin(time * 2 + v.phase) * 0.4);

    if (!v.dead && touchesDome(v)) {
      ripples.push({ x: v.x, y: v.y, life: 1 });
      kill(v);
    }
  }

  // Replace any virus that has faded out or drifted away.
  viruses = viruses.map(v => {
    const gone = v.life <= 0 || v.x < -150 || v.x > width + 150 || v.y < -150 || v.y > height + 150;
    return gone ? spawn() : v;
  });

  for (const s of sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt * 2;
  }
  for (const ripple of ripples) ripple.life -= dt * 1.5;
  sparks = sparks.filter(s => s.life > 0);
  ripples = ripples.filter(r => r.life > 0);
}

function drawDome(time) {
  const glow = 0.55 + Math.sin(time * 2) * 0.15;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(dome.x, dome.y, dome.rx, dome.ry, 0, Math.PI, Math.PI * 2);
  const fill = ctx.createRadialGradient(dome.x, dome.y, 0, dome.x, dome.y, Math.max(dome.rx, dome.ry));
  fill.addColorStop(0.55, 'rgba(120, 210, 255, 0)');
  fill.addColorStop(1, 'rgba(120, 210, 255, 0.22)');
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = `rgba(170, 230, 255, ${glow})`;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#7fd8ff';
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();
}

function draw(time) {
  ctx.clearRect(0, 0, width, height);
  drawDome(time);

  for (const v of viruses) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, v.life);
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);
    ctx.drawImage(v.dead ? dead : alive, -v.r, -v.r, v.r * 2, v.r * 2);
    ctx.restore();
  }

  ctx.fillStyle = '#ffe27a';
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3 * s.life + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#dff5ff';
  ctx.lineWidth = 3;
  for (const r of ripples) {
    ctx.globalAlpha = Math.max(0, r.life);
    ctx.beginPath();
    ctx.arc(r.x, r.y, (1 - r.life) * 55 + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function frame(now) {
  // Cap the step so returning to a background tab doesn't teleport everything.
  const dt = paused ? 0 : Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt, now / 1000);
  draw(paused ? 0 : now / 1000);
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', event => {
  if (paused) return;
  const { left, top } = canvas.getBoundingClientRect();
  const x = event.clientX - left;
  const y = event.clientY - top;
  const hit = viruses.findLast(v => !v.dead && Math.hypot(v.x - x, v.y - y) < v.r + 8);
  if (hit) kill(hit);
});

const showPauseState = () => (pauseButton.textContent = paused ? 'Play' : 'Pause');
pauseButton.addEventListener('click', () => {
  paused = !paused;
  showPauseState();
});

// Wait for the images, so the dome is measured from the heroes' real size.
window.addEventListener('load', () => {
  resize();
  new ResizeObserver(resize).observe(heroes);
  window.addEventListener('resize', resize);

  // Scatter the first wave along their paths so the screen isn't empty at the start.
  viruses = Array.from({ length: VIRUS_COUNT }, () => {
    const v = spawn();
    const t = rand(0, 5);
    v.x += v.vx * t;
    v.y += v.vy * t;
    return touchesDome(v) ? spawn() : v;
  });

  showPauseState();
  requestAnimationFrame(frame);
});
