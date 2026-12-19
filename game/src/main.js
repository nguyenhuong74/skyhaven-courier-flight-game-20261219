// Skyhaven Courier — an original canvas flight game.
// You are the morning courier pilot of the Skyhaven valley: thread the glowing
// delivery rings in order over patchwork fields, a winding river, a coastal
// town and pine mountains, then bring the little red plane home to the runway.
// Everything is drawn and sounded in code: no assets, no network, no libraries.
//
// Controls
//   Arrow keys / A,D ....... roll (bank) left and right
//   Arrow Up/Down, W/S ..... pitch (Up/W climbs, Down/S descends)
//   Shift / Ctrl ........... throttle up / down        (also , and .)
//   Mouse .................. move to steer gently toward the pointer
//   Space .................. boost (burns fuel faster)
//   C ...................... camera: chase / cockpit
//   P pause   R restart   M mute   Enter start / next mission
//
// Screenshot staging: ?shot=start|play|ring|land&seed=1 renders a fixed scene.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = Math.abs(parseInt(params.get('seed') || '7', 10)) || 7;

let W = 1280, H = 800, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const deg = (r) => ((r * 180 / Math.PI) % 360 + 360) % 360;

// Deterministic hash noise so the valley is the same every visit.
function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7 + SEED * 17.13) * 43758.5453;
  return n - Math.floor(n);
}
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
              lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- the valley
// World: x east, z north, metres. Runway runs north-south at x=0, z in
// [-950, 950]. Sea to the west, a river winding down the middle, the town of
// Skyhaven east of the river, pine mountains rising in the east and north.
const RUNWAY = { halfWidth: 46, zMin: -950, zMax: 950 };
const TOWNS = [
  { x: 1350, z: 500, r: 620, name: 'Skyhaven' },
  { x: -650, z: 2450, r: 430, name: 'Millbrook' },
  { x: 2100, z: -1900, r: 500, name: 'Pineford' },
];
const coastX = (z) => -2100 + 420 * Math.sin(z / 1100) + 180 * Math.sin(z / 430 + 1.7);
const riverX = (z) => 520 * Math.sin(z / 1500 + 0.6) + 240 * Math.sin(z / 620);

function terrainHeight(x, z) {
  const cx = coastX(z);
  if (x < cx - 60) return 0;                                   // the sea
  let h = 14 + 46 * smoothNoise(x / 900, z / 900) + 16 * smoothNoise(x / 260, z / 260);
  const east = clamp((x - 2950) / 2600, 0, 1);                 // eastern range
  const north = clamp((z - 4100) / 2600, 0, 1);                // northern range
  const ridge = Math.max(east, north);
  h += ridge * ridge * (400 + 500 * smoothNoise(x / 700 + 9, z / 700));
  const shore = clamp((x - cx) / 320, 0, 1);
  h *= shore;
  const rd = Math.abs(x - riverX(z));
  if (rd < 220) h = lerp(4, h, clamp((rd - 70) / 150, 0, 1));  // river valley
  for (const t of TOWNS) {                                     // flatten towns
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r) h = lerp(26, h, clamp((d - t.r * 0.55) / (t.r * 0.45), 0, 1));
  }
  const ax = Math.abs(x);                                      // airfield plain
  if (ax < 700 && z > -1600 && z < 1600) {
    const f = clamp(Math.max((ax - 240) / 460, (Math.abs(z) - 1150) / 450), 0, 1);
    h = lerp(18, h, f);
  }
  return h;
}

const FIELD_COLORS = ['#7fae4c', '#93bb54', '#c9b458', '#6f9e46', '#a8bf5e', '#86a94f', '#b7a24e', '#5f9440'];
function groundColor(x, z, h) {
  const cx = coastX(z);
  if (x < cx - 40) return hash2(Math.floor(x / 300), Math.floor(z / 300)) > 0.5 ? '#2e6f9e' : '#3278a8';
  if (x < cx + 90) return '#e3d29b';                           // sand
  if (Math.abs(x - riverX(z)) < 78) return '#3d84b4';          // river
  if (Math.abs(x) < RUNWAY.halfWidth + 26 && z > RUNWAY.zMin - 60 && z < RUNWAY.zMax + 60) return '#8d9299';
  if (h > 620) return '#eef2f5';                               // snow caps
  if (h > 330) return '#8a8578';                               // bare rock
  if (h > 190) return '#4c7350';                               // pine slopes
  for (const t of TOWNS) if (Math.hypot(x - t.x, z - t.z) < t.r * 0.8) return '#b9ac93';
  const cell = 420;
  const fx = Math.floor(x / cell), fz = Math.floor(z / cell);
  const pick = FIELD_COLORS[Math.floor(hash2(fx, fz) * FIELD_COLORS.length) % FIELD_COLORS.length];
  return pick;
}

// Scenery, generated once: houses, pines, clouds, sailboats, a lighthouse.
const rng = mulberry(SEED * 1000 + 42);
const buildings = [], trees = [], clouds = [], boats = [];
for (const t of TOWNS) {
  for (let i = 0; i < 90; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * t.r * 0.78;
    const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
    if (Math.abs(x - riverX(z)) < 130) continue;
    buildings.push({ x, z, w: 34 + rng() * 46, d: 34 + rng() * 46, h: 26 + rng() * (rng() > 0.85 ? 130 : 52),
      wall: ['#e8dcc4', '#dfc9a8', '#e5e0d2', '#d9b48f', '#cfd8dc'][Math.floor(rng() * 5)],
      roof: ['#a24a38', '#7d4a3a', '#5d6d7e', '#96503c'][Math.floor(rng() * 4)] });
  }
}
for (let i = 0; i < 900; i++) {
  const x = -1900 + rng() * 6400, z = -4200 + rng() * 9000;
  if (x < coastX(z) + 140 || Math.abs(x - riverX(z)) < 110) continue;
  if (Math.abs(x) < 320 && Math.abs(z) < 1300) continue;
  if (TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r * 0.85)) continue;
  trees.push({ x, z, s: 0.8 + rng() * 0.9, pine: rng() > 0.35 });
}
for (let i = 0; i < 110; i++) {
  clouds.push({ x: -4200 + rng() * 9000, z: -5200 + rng() * 11000, y: 980 + rng() * 560, s: 95 + rng() * 175, drift: 2 + rng() * 4 });
}
for (let i = 0; i < 14; i++) {
  const z = -3800 + rng() * 7600;
  boats.push({ x: coastX(z) - 260 - rng() * 1300, z, a: rng() * TAU });
}
const LIGHTHOUSE = { x: coastX(1500) + 60, z: 1500 };

// ------------------------------------------------------------------ missions
// Each mission: rings to thread in order, then land. Wind pushes you sideways.
const MISSIONS = [
  { name: 'Morning Post', rings: 5, time: 240, wind: 0, fuel: 100,
    route: [[0, 1900, 330], [900, 1500, 380], [1500, 450, 330], [700, -500, 300], [0, -1500, 300]],
    brief: 'Five parcels over the fields and Skyhaven town. Then home to runway 36.' },
  { name: 'River Run', rings: 7, time: 270, wind: 4, fuel: 100,
    route: [[-500, 2100, 300], [-800, 900, 260], [-300, -300, 240], [600, -1300, 300],
            [1700, -1750, 380], [2100, -600, 460], [900, 800, 380]],
    brief: 'Follow the river south, swing by Pineford, mind the crosswind.' },
  { name: 'Mountain Mail', rings: 8, time: 300, wind: 7, fuel: 110,
    route: [[600, 2400, 520], [1900, 2600, 760], [2900, 1400, 900], [2600, -200, 820],
            [1500, -1600, 520], [200, -2300, 380], [-1200, -1200, 340], [-1500, 600, 360]],
    brief: 'High mail over the pine range and out to the lighthouse coast. Gusty up there.' },
];

// --------------------------------------------------------------------- state
const S = {
  mode: 'title',            // title | flying | paused | crashed | landed | complete
  mission: 0, score: 0, totalScore: 0,
  x: 0, z: -2600, alt: 420, heading: 0, pitch: 0, roll: 0,
  speed: 62, throttle: 0.62, fuel: 100, hull: 100,
  ring: 0, timeLeft: 240, elapsed: 0, camera: 'chase',
  message: '', messageT: 0, shake: 0, prop: 0, grounded: false,
  best: Number(localStorage.getItem('skyhaven-best') || 0),
  shotFrozen: false,
};
let particles = [], floaters = [];
const keys = new Set();
let mouse = { x: 0, y: 0, active: false, lastMove: -9 };
let simTime = 0;

function mission() { return MISSIONS[S.mission]; }
function rings() { return mission().route.map(r => ({ x: r[0], z: r[1], y: r[2], r: 92 })); }

function resetFlight(keepScore) {
  const m = mission();
  S.x = 0; S.z = -2650; S.alt = 430; S.heading = 0.06; S.pitch = 0; S.roll = 0;
  S.speed = 64; S.throttle = 0.62; S.fuel = m.fuel; S.hull = 100;
  S.ring = 0; S.timeLeft = m.time; S.elapsed = 0; S.grounded = false; S.shake = 0;
  if (!keepScore) S.score = 0;
  particles = []; floaters = [];
  say(m.name + ' — ring 1 of ' + m.rings + '. ' + m.brief);
}
function say(text) { statusEl.textContent = text; }
function banner(text, secs) { S.message = text; S.messageT = secs || 2.6; say(text); }

// --------------------------------------------------------------------- audio
// Engine hum, wind rush and ring chimes, all synthesised. Starts on the first
// key press or click, as browsers require a gesture.
const Audio2 = {
  ctx: null, muted: false, engine: null, wind: null, master: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const osc = this.ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 82;
      const sub = this.ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 41;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.0;
      osc.connect(lp); sub.connect(lp); lp.connect(this.engineGain); this.engineGain.connect(this.master);
      osc.start(); sub.start(); this.engine = osc; this.sub = sub;
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.0;
      noise.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
      noise.start();
    } catch (e) { /* sound is optional */ }
  },
  update() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = (S.mode === 'flying' && !this.muted) ? 1 : 0;
    this.engine.frequency.setTargetAtTime(58 + S.throttle * 96 + (keys.has(' ') ? 22 : 0), t, 0.08);
    this.sub.frequency.setTargetAtTime(29 + S.throttle * 48, t, 0.08);
    this.engineGain.gain.setTargetAtTime(on * (0.028 + S.throttle * 0.05), t, 0.12);
    this.windGain.gain.setTargetAtTime(on * clamp((S.speed - 30) / 900, 0, 0.085), t, 0.15);
  },
  tone(freq, dur, type, vol, when) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (when || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  chime() { this.tone(880, 0.35, 'sine', 0.18); this.tone(1318, 0.5, 'sine', 0.15, 0.09); },
  thud() { this.tone(64, 0.5, 'triangle', 0.3); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.17, i * 0.13)); },
};

// --------------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  Audio2.ensure();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  if (k === 'Enter') {
    if (S.mode === 'title') { resetFlight(false); S.mode = 'flying'; }
    else if (S.mode === 'landed') nextMission();
    else if (S.mode === 'crashed' || S.mode === 'complete') { S.mission = 0; S.totalScore = 0; resetFlight(false); S.mode = 'flying'; }
  }
  if (k === 'p' || k === 'Escape') {
    if (S.mode === 'flying') { S.mode = 'paused'; say('Paused. Press P to fly on.'); }
    else if (S.mode === 'paused') S.mode = 'flying';
  }
  if (k === 'r' && S.mode !== 'title') { resetFlight(false); S.mode = 'flying'; }
  if (k === 'c') { S.camera = S.camera === 'chase' ? 'cockpit' : 'chase'; banner(S.camera === 'chase' ? 'Chase camera' : 'Cockpit camera', 1.2); }
  if (k === 'm') { Audio2.muted = !Audio2.muted; banner(Audio2.muted ? 'Sound off' : 'Sound on', 1.2); }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
canvas.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / W) * 2 - 1; mouse.y = (e.clientY / H) * 2 - 1;
  mouse.active = true; mouse.lastMove = simTime;
});
canvas.addEventListener('pointerdown', () => {
  Audio2.ensure();
  if (S.mode === 'title') { resetFlight(false); S.mode = 'flying'; }
  else if (S.mode === 'landed') nextMission();
  else if (S.mode === 'crashed' || S.mode === 'complete') { S.mission = 0; S.totalScore = 0; resetFlight(false); S.mode = 'flying'; }
});

function nextMission() {
  S.totalScore += S.score;
  if (S.mission >= MISSIONS.length - 1) {
    S.mode = 'complete';
    if (S.totalScore > S.best) { S.best = S.totalScore; localStorage.setItem('skyhaven-best', String(S.best)); }
    say('All deliveries done. Total score ' + S.totalScore + '.');
    return;
  }
  S.mission++; resetFlight(false); S.mode = 'flying';
}

// ------------------------------------------------------------------- physics
function update(dt) {
  simTime += dt;
  for (const c of clouds) { c.x += c.drift * dt; if (c.x > 5200) c.x = -4200; }
  if (S.messageT > 0) S.messageT -= dt;
  particles = particles.filter(p => (p.life -= dt) > 0);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= (p.grav || 0) * dt; }
  floaters = floaters.filter(f => (f.life -= dt) > 0);
  for (const f of floaters) f.y += 26 * dt;
  if (S.mode !== 'flying') { Audio2.update(); return; }

  const m = mission();
  S.elapsed += dt; S.timeLeft -= dt;
  if (S.timeLeft <= 0) { crash('Out of time — the parcels went cold.'); return; }

  // Controls: keys first, mouse blends in when it has moved recently.
  let rollIn = 0, pitchIn = 0;
  if (keys.has('ArrowLeft') || keys.has('a')) rollIn -= 1;
  if (keys.has('ArrowRight') || keys.has('d')) rollIn += 1;
  if (keys.has('ArrowUp') || keys.has('w')) pitchIn += 1;
  if (keys.has('ArrowDown') || keys.has('s')) pitchIn -= 1;
  if (mouse.active && simTime - mouse.lastMove < 4 && rollIn === 0 && pitchIn === 0) {
    rollIn = clamp(mouse.x * 1.6, -1, 1);
    pitchIn = clamp(-mouse.y * 1.4, -1, 1);
    if (Math.abs(rollIn) < 0.08) rollIn = 0;
    if (Math.abs(pitchIn) < 0.08) pitchIn = 0;
  }
  if (keys.has('Shift') || keys.has('.')) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (keys.has('Control') || keys.has(',')) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
  const boost = keys.has(' ') && S.fuel > 0;

  const targetRoll = rollIn * 1.05;
  S.roll += (targetRoll - S.roll) * Math.min(1, dt * 3.4);
  const targetPitch = pitchIn * 0.52;
  S.pitch += (targetPitch - S.pitch) * Math.min(1, dt * 2.6);
  S.heading = wrapAngle(S.heading + Math.sin(S.roll) * dt * clamp(S.speed / 46, 0.5, 1.5) * 0.62);

  // Speed seeks throttle, bleeds in a climb, builds in a dive.
  const cruise = 26 + S.throttle * 88 + (boost ? 26 : 0);
  S.speed += ((cruise - Math.sin(S.pitch) * 34) - S.speed) * Math.min(1, dt * 0.55);
  S.speed = clamp(S.speed, 8, 148);
  const stalled = S.speed < 34;
  let climb = Math.sin(S.pitch) * S.speed * 0.92;
  if (stalled) climb -= (34 - S.speed) * 1.15;                 // nose drops, lift fades
  S.alt += climb * dt;
  S.alt = Math.min(S.alt, 2400);

  const windX = m.wind * Math.sin(simTime / 7 + S.z / 900);    // gusting crosswind
  S.x += (Math.sin(S.heading) * S.speed + windX) * dt;
  S.z += Math.cos(S.heading) * S.speed * dt;
  S.x = clamp(S.x, -5200, 5600); S.z = clamp(S.z, -5600, 6200);
  S.prop += dt * (6 + S.throttle * 46);
  S.fuel = Math.max(0, S.fuel - dt * (0.32 + S.throttle * 0.75 + (boost ? 1.7 : 0)));
  if (S.fuel <= 0) S.throttle = Math.max(0, S.throttle - dt * 0.4);

  // Contrails from the wingtips when pulling hard or boosting.
  if ((Math.abs(S.roll) > 0.45 || boost) && Math.random() < 0.75) {
    const rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
    for (const side of [-1, 1]) particles.push({
      x: S.x + rx * 11 * side, y: S.alt - 1, z: S.z + rz * 11 * side,
      vx: -Math.sin(S.heading) * 6, vy: -1.5, vz: -Math.cos(S.heading) * 6,
      life: 1.6, max: 1.6, size: 5, color: '255,255,255' });
  }

  // Rings, in order. Threading the hoop scores; a near miss still counts if
  // you pass through its disc.
  const list = rings();
  if (S.ring < list.length) {
    const r = list[S.ring];
    const d = Math.hypot(S.x - r.x, S.alt - r.y, S.z - r.z);
    if (d < r.r * 0.92) {
      const centred = d < r.r * 0.38;
      const pts = centred ? 300 : 180;
      S.score += pts; S.ring++;
      burst(r.x, r.y, r.z, centred ? '255,214,90' : '140,230,255');
      floaters.push({ text: '+' + pts + (centred ? '  DEAD CENTRE' : ''), life: 1.6, y: 0 });
      Audio2.chime();
      if (S.ring >= list.length) banner('All parcels delivered — land on runway 36 (heading north).', 4);
      else banner('Ring ' + S.ring + ' of ' + list.length + ' — next ring ahead.', 2.2);
    }
  }

  // Ground contact: a landing, a bounce, or a crash.
  const ground = terrainHeight(S.x, S.z);
  const onRunway = Math.abs(S.x) < RUNWAY.halfWidth && S.z > RUNWAY.zMin && S.z < RUNWAY.zMax;
  const floorY = onRunway ? 18 : ground;
  if (S.alt <= floorY + 4) {
    const aligned = Math.abs(wrapAngle(S.heading)) < 0.42 || Math.abs(wrapAngle(S.heading - Math.PI)) < 0.42;
    const gentle = climb > -13 && S.speed < 86 && Math.abs(S.roll) < 0.5;
    if (onRunway && aligned && gentle && S.ring >= list.length) { land(); return; }
    if (onRunway && aligned && gentle) {
      S.alt = floorY + 26; S.pitch = 0.18; S.hull -= 8; S.shake = 0.5; Audio2.thud();
      banner('Touch-and-go! Deliver every ring before you land for good.', 3);
    } else if (S.alt < floorY - 6 || climb < -22 || S.speed > 120) {
      crash(onRunway ? 'You hit the runway far too hard.' : 'You flew into the ' + (S.x < coastX(S.z) ? 'sea.' : 'hillside.'));
      return;
    } else {
      S.alt = floorY + 30; S.pitch = 0.22; S.hull -= 16; S.shake = 0.8; Audio2.thud();
      banner('Scraped the ground — hull ' + Math.max(0, Math.round(S.hull)) + '%. Climb!', 2.6);
      if (S.hull <= 0) { crash('The airframe gave up after one scrape too many.'); return; }
    }
  }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 1.6);
  Audio2.update();
  say('Flying ' + m.name + '. Altitude ' + Math.round(S.alt * 3.28) + ' feet, speed ' +
      Math.round(S.speed * 1.94) + ' knots, heading ' + Math.round(deg(S.heading)) +
      ' degrees, ring ' + Math.min(S.ring + 1, list.length) + ' of ' + list.length + ', score ' + S.score + '.');
}

function burst(x, y, z, color) {
  for (let i = 0; i < 46; i++) {
    const a = rng() * TAU, b = (rng() - 0.5) * Math.PI, sp = 14 + rng() * 42;
    particles.push({ x, y, z, vx: Math.cos(a) * Math.cos(b) * sp, vy: Math.sin(b) * sp,
      vz: Math.sin(a) * Math.cos(b) * sp, life: 0.9 + rng() * 0.7, max: 1.6, size: 4 + rng() * 5, color });
  }
}
function crash(reason) {
  S.mode = 'crashed'; S.shake = 1;
  burst(S.x, S.alt, S.z, '255,140,60'); burst(S.x, S.alt, S.z, '90,90,90');
  Audio2.thud(); say('Crashed. ' + reason + ' Score ' + S.score + '. Press Enter to fly again.');
}
function land() {
  const timeBonus = Math.round(S.timeLeft) * 4;
  const hullBonus = Math.round(S.hull) * 3;
  const fuelBonus = Math.round(S.fuel) * 2;
  S.score += 500 + timeBonus + hullBonus + fuelBonus;
  S.landBreakdown = { timeBonus, hullBonus, fuelBonus };
  S.mode = 'landed'; Audio2.fanfare();
  say('Landed safely. Mission score ' + S.score + '. Press Enter for the next mission.');
}

// ---------------------------------------------------------------- projection
// Camera sits at the aircraft; the drawn plane is an overlay in chase view.
// Screen points rotate with bank so the world tilts around you.
let cam = { sin: 0, cos: 1, cx: 0, cy: 0, f: 900 };
function setupCamera() {
  cam.sin = Math.sin(S.heading); cam.cos = Math.cos(S.heading);
  cam.cx = W / 2; cam.cy = H * 0.44 + S.pitch * H * 0.55;
  cam.f = H * 1.12;
  if (S.shake > 0) { cam.cx += (Math.random() - 0.5) * 22 * S.shake; cam.cy += (Math.random() - 0.5) * 18 * S.shake; }
}
function project(x, y, z) {
  const dx = x - S.x, dz = z - S.z;
  const fwd = dx * cam.sin + dz * cam.cos;
  const right = dx * cam.cos - dz * cam.sin;
  if (fwd < 6) return null;
  let sx = cam.cx + (right / fwd) * cam.f;
  let sy = cam.cy - ((y - S.alt) / fwd) * cam.f;
  const cr = Math.cos(-S.roll * 0.82), sr = Math.sin(-S.roll * 0.82);
  const ox = sx - W / 2, oy = sy - H / 2;
  sx = W / 2 + ox * cr - oy * sr; sy = H / 2 + ox * sr + oy * cr;
  return { x: sx, y: sy, fwd, scale: cam.f / fwd };
}
function poly(points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

// ------------------------------------------------------------------ rendering
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const horizonY = clamp(cam.cy, -H * 0.4, H * 1.2);
  g.addColorStop(0, '#2a6db4'); g.addColorStop(0.42, '#6db3e8');
  g.addColorStop(clamp(horizonY / H, 0.05, 0.95), '#cfe9f7');
  g.addColorStop(1, '#e8f3e2');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun, fixed to the south-east so it sweeps as you turn.
  const sun = project(S.x + Math.sin(2.35) * 9000, S.alt + 2600, S.z + Math.cos(2.35) * 9000);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    glow.addColorStop(0, 'rgba(255,244,190,0.95)'); glow.addColorStop(0.18, 'rgba(255,230,150,0.55)');
    glow.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sun.x, sun.y, 190, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff6cf'; ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, TAU); ctx.fill();
  }
  // Distant birds, two little chevrons drifting.
  ctx.strokeStyle = 'rgba(30,50,70,0.65)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = ((simTime * 14 + i * 260) % (W + 300)) - 150;
    const by = H * 0.16 + i * 26 + Math.sin(simTime * 2 + i) * 6;
    const flap = Math.sin(simTime * 7 + i * 1.7) * 5;
    ctx.beginPath(); ctx.moveTo(bx - 11, by + flap); ctx.lineTo(bx, by); ctx.lineTo(bx + 11, by + flap); ctx.stroke();
  }
}

function drawTerrain() {
  // A camera-space grid of ground quads, far rows first. Cell size grows with
  // distance so the patchwork stays readable without thousands of polygons.
  const rows = [];
  let dist = 40;
  while (dist < 7600) { rows.push(dist); dist += dist < 700 ? 95 : dist < 2400 ? 210 : 460; }
  const halfCols = 17;
  for (let ri = rows.length - 1; ri >= 0; ri--) {
    const d0 = rows[ri], d1 = ri + 1 < rows.length ? rows[ri + 1] : d0 + 520;
    const step = Math.max(95, d0 * 0.24);
    for (let ci = -halfCols; ci < halfCols; ci++) {
      const r0 = ci * step, r1 = (ci + 1) * step;
      const corners = [[r0, d0], [r1, d0], [r1, d1], [r0, d1]].map(([r, d]) => {
        const wx = S.x + cam.sin * d + cam.cos * r;
        const wz = S.z + cam.cos * d - cam.sin * r;
        return { wx, wz, p: project(wx, terrainHeight(wx, wz), wz) };
      });
      if (corners.some(c => !c.p)) continue;
      const mx = (corners[0].wx + corners[2].wx) / 2, mz = (corners[0].wz + corners[2].wz) / 2;
      const mh = terrainHeight(mx, mz);
      let color = groundColor(mx, mz, mh);
      // Gentle distance haze so far fields melt into the horizon.
      poly(corners.map(c => c.p), color);
      if (d0 > 2600) {
        ctx.fillStyle = 'rgba(205,232,246,' + clamp((d0 - 2600) / 7000, 0, 0.62).toFixed(3) + ')';
        poly(corners.map(c => c.p), ctx.fillStyle);
      }
      // Hedgerows between near fields.
      if (d0 < 1500 && mh < 190 && mx > coastX(mz) + 120) {
        ctx.strokeStyle = 'rgba(46,84,40,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(corners[0].p.x, corners[0].p.y); ctx.lineTo(corners[1].p.x, corners[1].p.y); ctx.stroke();
      }
    }
  }
}

function drawRunway() {
  const hw = RUNWAY.halfWidth;
  const quad = (x0, z0, x1, z1, y, color) => {
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => project(x, y, z));
    if (pts.some(p => !p)) return;
    poly(pts, color);
  };
  quad(-hw - 16, RUNWAY.zMin - 40, hw + 16, RUNWAY.zMax + 40, 17.4, '#6d7a5e');   // apron grass edge
  quad(-hw, RUNWAY.zMin, hw, RUNWAY.zMax, 18, '#3c4148');                       // asphalt
  quad(-hw, RUNWAY.zMin, -hw + 5, RUNWAY.zMax, 18.3, '#e8e8e8');                // edge lines
  quad(hw - 5, RUNWAY.zMin, hw, RUNWAY.zMax, 18.3, '#e8e8e8');
  for (let z = RUNWAY.zMin + 90; z < RUNWAY.zMax - 60; z += 150) {
    quad(-3.4, z, 3.4, z + 74, 18.4, '#f5f2df');                                // centreline dashes
  }
  for (const endZ of [RUNWAY.zMin + 26, RUNWAY.zMax - 96]) {                    // threshold piano keys
    for (let i = -3; i <= 3; i++) quad(i * 12 - 3.6, endZ, i * 12 + 3.6, endZ + 70, 18.4, '#f5f2df');
  }
  // Edge lights, amber, glowing in sequence toward you.
  for (let z = RUNWAY.zMin; z <= RUNWAY.zMax; z += 190) {
    for (const x of [-hw - 12, hw + 12]) {
      const p = project(x, 22, z); if (!p) continue;
      const pulse = 0.55 + 0.45 * Math.sin(simTime * 4 - z / 190);
      ctx.fillStyle = 'rgba(255,190,70,' + (0.35 + pulse * 0.6).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.6, 1.4, 6), 0, TAU); ctx.fill();
    }
  }
  // Windswept hangar + control tower beside the strip.
  drawBox(150, RUNWAY.zMin + 330, 120, 90, 42, '#b8c4c9', '#7d4a3a');
  drawBox(-170, RUNWAY.zMin + 560, 44, 44, 120, '#e5e0d2', '#3c5a78');
  const cab = project(-170, 146, RUNWAY.zMin + 560);
  if (cab) { ctx.fillStyle = '#bfe6ff'; const s = clamp(cab.scale * 26, 2, 30); ctx.fillRect(cab.x - s, cab.y - s * 0.5, s * 2, s); }
}

function drawBox(x, z, w, d, h, wall, roof) {
  const base = terrainHeight(x, z);
  const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const top = c.map(([ox, oz]) => project(x + ox, base + h, z + oz));
  const bot = c.map(([ox, oz]) => project(x + ox, base, z + oz));
  if (top.some(p => !p) || bot.some(p => !p)) return;
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(((n >> 16) & 255) * f, 0, 255), g = clamp(((n >> 8) & 255) * f, 0, 255), b = clamp((n & 255) * f, 0, 255);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly([bot[i], bot[j], top[j], top[i]], shade(wall, i % 2 ? 0.82 : 1.0));
  }
  poly(top, roof);
  // Lit windows on the nearest face.
  const mid = project(x, base + h * 0.55, z);
  if (mid && mid.fwd < 1500) {
    ctx.fillStyle = 'rgba(255,224,140,0.9)';
    const s = clamp(mid.scale * 3.4, 0.8, 5);
    for (let i = -1; i <= 1; i++) ctx.fillRect(mid.x + i * s * 3 - s / 2, mid.y - s / 2, s, s * 1.3);
  }
}

function drawScenery() {
  const items = [];
  for (const b of buildings) {
    const d = Math.hypot(b.x - S.x, b.z - S.z);
    if (d < 3400) items.push({ d, kind: 'b', o: b });
  }
  for (const t of trees) {
    const d = Math.hypot(t.x - S.x, t.z - S.z);
    if (d < 2600) items.push({ d, kind: 't', o: t });
  }
  for (const b of boats) {
    const d = Math.hypot(b.x - S.x, b.z - S.z);
    if (d < 4200) items.push({ d, kind: 'boat', o: b });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    const o = it.o;
    if (it.kind === 'b') { drawBox(o.x, o.z, o.w, o.d, o.h, o.wall, o.roof); continue; }
    if (it.kind === 'boat') {
      const p = project(o.x, 2, o.z); if (!p) continue;
      const s = clamp(p.scale * 30, 2, 44);
      ctx.fillStyle = '#f4f1e6';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.5); ctx.lineTo(p.x + s * 0.75, p.y); ctx.lineTo(p.x - s * 0.15, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a4a38'; ctx.fillRect(p.x - s * 0.8, p.y, s * 1.6, s * 0.22);
      continue;
    }
    const base = terrainHeight(o.x, o.z);
    const p = project(o.x, base, o.z); if (!p) continue;
    const s = clamp(p.scale * 26 * o.s, 1.5, 90);
    ctx.fillStyle = '#5d4630'; ctx.fillRect(p.x - s * 0.05, p.y - s * 0.35, s * 0.1, s * 0.35);
    if (o.pine) {
      ctx.fillStyle = '#2f5d3a';
      for (let i = 0; i < 3; i++) {
        const wdt = s * (0.62 - i * 0.15), y0 = p.y - s * (0.3 + i * 0.34);
        ctx.beginPath(); ctx.moveTo(p.x - wdt / 2, y0); ctx.lineTo(p.x + wdt / 2, y0); ctx.lineTo(p.x, y0 - s * 0.52); ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle = '#4e7d3c';
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.72, s * 0.42, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5d9047';
      ctx.beginPath(); ctx.arc(p.x - s * 0.2, p.y - s * 0.9, s * 0.28, 0, TAU); ctx.fill();
    }
  }
  // Lighthouse on the point, beam sweeping.
  const lh = LIGHTHOUSE, lb = terrainHeight(lh.x, lh.z);
  const lp = project(lh.x, lb, lh.z);
  if (lp && lp.fwd < 5200) {
    const s = clamp(lp.scale * 10, 2, 60);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#c23b2e' : '#f2ede0';
      ctx.fillRect(lp.x - s * (0.85 - i * 0.09), lp.y - s * (i + 1) * 2.1, s * (1.7 - i * 0.18), s * 2.1);
    }
    const top = project(lh.x, lb + 92, lh.z);
    if (top) {
      ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(top.x, top.y, s * 0.55, 0, TAU); ctx.fill();
      const beamA = simTime * 0.7;
      ctx.fillStyle = 'rgba(255,240,170,0.16)';
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + Math.cos(beamA) * s * 26, top.y + Math.sin(beamA) * s * 7 - s * 2);
      ctx.lineTo(top.x + Math.cos(beamA) * s * 26, top.y + Math.sin(beamA) * s * 7 + s * 2);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawClouds(behind) {
  for (const c of clouds) {
    const p = project(c.x, c.y, c.z);
    if (!p || p.fwd > 9000) continue;
    if (behind !== (c.y > S.alt + 60)) continue;
    const s = clamp(p.scale * c.s, 6, 250);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [ox, oy, r] of [[-0.55, 0.08, 0.52], [0, -0.12, 0.72], [0.55, 0.06, 0.5], [0.18, 0.16, 0.55]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * s, p.y + oy * s, r * s, r * s * 0.42, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,214,235,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.2, s * 0.78, s * 0.2, 0, 0, TAU); ctx.fill();
  }
}

function drawRings() {
  const list = rings();
  list.forEach((r, i) => {
    if (i < S.ring) return;
    const p = project(r.x, r.y, r.z);
    if (!p) return;
    const active = i === S.ring;
    const radius = clamp(p.scale * r.r, 4, 900);
    const pulse = active ? 1 + Math.sin(simTime * 4.2) * 0.045 : 1;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(-S.roll * 0.82);
    // Support struts of light down to the ground, so rings read as gates.
    if (active && p.fwd < 2600) {
      const g = project(r.x, terrainHeight(r.x, r.z), r.z);
      if (g) {
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,214,90,0.30)'; ctx.lineWidth = 3; ctx.setLineDash([8, 10]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y + radius * 0.9); ctx.lineTo(g.x, g.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-S.roll * 0.82);
      }
    }
    ctx.strokeStyle = active ? 'rgba(255,196,40,0.30)' : 'rgba(140,210,255,0.22)';
    ctx.lineWidth = clamp(radius * 0.30, 3, 46);
    ctx.beginPath(); ctx.arc(0, 0, radius * pulse, 0, TAU); ctx.stroke();
    ctx.strokeStyle = active ? '#ffc428' : 'rgba(150,216,255,0.85)';
    ctx.lineWidth = clamp(radius * 0.13, 2, 22);
    ctx.beginPath(); ctx.arc(0, 0, radius * pulse, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = clamp(radius * 0.035, 1, 6);
    ctx.beginPath(); ctx.arc(0, 0, radius * pulse * 0.93, 0, TAU); ctx.stroke();
    // Rotating chevrons on the active ring point the way through.
    if (active) {
      ctx.fillStyle = '#fff3c4';
      for (let k = 0; k < 4; k++) {
        const a = simTime * 1.4 + k * Math.PI / 2;
        const cxp = Math.cos(a) * radius * pulse, cyp = Math.sin(a) * radius * pulse;
        ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(a + Math.PI / 2);
        const cs = clamp(radius * 0.14, 3, 26);
        ctx.beginPath(); ctx.moveTo(-cs, -cs * 0.6); ctx.lineTo(cs, -cs * 0.6); ctx.lineTo(0, cs * 0.8); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      if (p.fwd > 140) {
        ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + clamp(radius * 0.34, 13, 44) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), 0, 0);
      }
    }
    ctx.restore();
  });
}

function drawParticles() {
  for (const p of particles) {
    const pr = project(p.x, p.y, p.z);
    if (!pr) continue;
    const a = clamp(p.life / p.max, 0, 1) * 0.75;
    ctx.fillStyle = 'rgba(' + p.color + ',' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(pr.x, pr.y, clamp(pr.scale * p.size, 1, 42), 0, TAU); ctx.fill();
  }
}

// --------------------------------------------------------------- the aircraft
// Drawn from behind and slightly above: cream fuselage, red wings, spinning
// prop blur, lit nav lights, a mail sack strapped behind the canopy.
function drawAircraft() {
  const cx = W / 2, cy = H * 0.60 + Math.sin(simTime * 2.1) * 3 - S.pitch * H * 0.06;
  const u = Math.min(W, H) / 100;                       // plane unit
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(S.roll * 0.92);
  const squash = 1 - Math.abs(S.pitch) * 0.35;
  ctx.scale(1, squash);

  // Soft shadow blob is skipped in chase view; instead, engine glow + exhaust.
  const glow = ctx.createRadialGradient(0, 1.2 * u, 2, 0, 1.2 * u, 9 * u);
  glow.addColorStop(0, 'rgba(255,180,80,' + (0.16 + S.throttle * 0.22).toFixed(2) + ')');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 1.2 * u, 9 * u, 0, TAU); ctx.fill();

  // Main wing (behind fuselage), red with cream tips and aileron lines.
  const wingY = 1.4 * u, halfSpan = 17.5 * u;
  const wingGrad = ctx.createLinearGradient(-halfSpan, 0, halfSpan, 0);
  wingGrad.addColorStop(0, '#a52a20'); wingGrad.addColorStop(0.5, '#d63a2a'); wingGrad.addColorStop(1, '#a52a20');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-halfSpan, wingY + 1.5 * u);
  ctx.quadraticCurveTo(-halfSpan * 0.55, wingY - 1.7 * u, 0, wingY - 1.9 * u);
  ctx.quadraticCurveTo(halfSpan * 0.55, wingY - 1.7 * u, halfSpan, wingY + 1.5 * u);
  ctx.quadraticCurveTo(halfSpan * 0.6, wingY + 3.4 * u, 0, wingY + 3.6 * u);
  ctx.quadraticCurveTo(-halfSpan * 0.6, wingY + 3.4 * u, -halfSpan, wingY + 1.5 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6ead2';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * halfSpan * 0.93, wingY + 1.35 * u, 1.9 * u, 1.05 * u, s * 0.12, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,16,10,0.55)'; ctx.lineWidth = 1.4;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 6.5 * u, wingY + 2.9 * u); ctx.lineTo(s * 13.5 * u, wingY + 2.2 * u); ctx.stroke();
  }
  // Roundels.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#f6ead2'; ctx.beginPath(); ctx.arc(s * 11.5 * u, wingY + 0.7 * u, 1.75 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a6db4'; ctx.beginPath(); ctx.arc(s * 11.5 * u, wingY + 0.7 * u, 1.15 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffc428'; ctx.beginPath(); ctx.arc(s * 11.5 * u, wingY + 0.7 * u, 0.5 * u, 0, TAU); ctx.fill();
  }
  // Nav lights: red left, green right, strobing white tail.
  const strobe = (simTime % 1.1) < 0.07;
  ctx.fillStyle = '#ff4b3e'; ctx.beginPath(); ctx.arc(-halfSpan, wingY + 1.5 * u, 0.55 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3eff7a'; ctx.beginPath(); ctx.arc(halfSpan, wingY + 1.5 * u, 0.55 * u, 0, TAU); ctx.fill();
  if (strobe) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(0, 8.6 * u, 0.7 * u, 0, TAU); ctx.fill(); }

  // Tailplane and fin.
  ctx.fillStyle = '#c23327';
  ctx.beginPath();
  ctx.moveTo(-6.4 * u, 7.6 * u); ctx.quadraticCurveTo(0, 6.4 * u, 6.4 * u, 7.6 * u);
  ctx.quadraticCurveTo(0, 9.2 * u, -6.4 * u, 7.6 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d63a2a';
  ctx.beginPath();
  ctx.moveTo(-0.55 * u, 8.8 * u); ctx.lineTo(-0.35 * u, 3.4 * u);
  ctx.quadraticCurveTo(0, 2.2 * u, 0.55 * u, 3.6 * u); ctx.lineTo(0.75 * u, 8.8 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffc428';
  ctx.beginPath(); ctx.arc(0, 5.4 * u, 0.62 * u, 0, TAU); ctx.fill();

  // Fuselage: tapered body with a red cheatline.
  const body = ctx.createLinearGradient(-3 * u, 0, 3 * u, 0);
  body.addColorStop(0, '#d9c9a6'); body.addColorStop(0.38, '#f8efdb'); body.addColorStop(0.62, '#f3e5c8'); body.addColorStop(1, '#cbb28a');
  ctx.fillStyle = '#f3e5c8';
  ctx.beginPath();
  ctx.moveTo(0, -7.6 * u);
  ctx.bezierCurveTo(2.5 * u, -7.2 * u, 3.1 * u, -3.4 * u, 2.7 * u, 0.6 * u);
  ctx.bezierCurveTo(2.2 * u, 4.6 * u, 1.2 * u, 7.6 * u, 0, 9.0 * u);
  ctx.bezierCurveTo(-1.2 * u, 7.6 * u, -2.2 * u, 4.6 * u, -2.7 * u, 0.6 * u);
  ctx.bezierCurveTo(-3.1 * u, -3.4 * u, -2.5 * u, -7.2 * u, 0, -7.6 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d63a2a';
  ctx.beginPath();
  ctx.moveTo(-2.72 * u, 0.4 * u); ctx.quadraticCurveTo(0, 1.5 * u, 2.72 * u, 0.4 * u);
  ctx.quadraticCurveTo(0, 2.3 * u, -2.72 * u, 0.4 * u); ctx.closePath(); ctx.fill();

  // Mail sack behind the canopy.
  ctx.fillStyle = '#b08954';
  ctx.beginPath(); ctx.ellipse(0, 3.9 * u, 1.55 * u, 1.9 * u, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7d5c33'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-1.4 * u, 3.2 * u); ctx.lineTo(1.4 * u, 3.2 * u); ctx.stroke();
  ctx.fillStyle = '#f8efdb'; ctx.fillRect(-0.85 * u, 3.9 * u, 1.7 * u, 1.05 * u);
  ctx.strokeStyle = '#a52a20'; ctx.lineWidth = 1.2; ctx.strokeRect(-0.85 * u, 3.9 * u, 1.7 * u, 1.05 * u);

  // Canopy glass with sky reflection and the pilot's helmet.
  const glass = ctx.createLinearGradient(0, -5.4 * u, 0, -0.6 * u);
  glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(0.55, '#5d9ec9'); glass.addColorStop(1, '#2c5f86');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -2.9 * u, 1.85 * u, 2.7 * u, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8b48a'; ctx.beginPath(); ctx.arc(0, -2.5 * u, 0.95 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7d4a2e'; ctx.beginPath(); ctx.arc(0, -2.95 * u, 1.0 * u, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-0.7 * u, -4.1 * u, 0.5 * u, 1.15 * u, 0.35, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, -2.9 * u, 1.85 * u, 2.7 * u, 0, 0, TAU); ctx.stroke();

  // Nose cowling, spinner and the blurred propeller disc ahead of the wing.
  ctx.fillStyle = '#c23327';
  ctx.beginPath(); ctx.ellipse(0, -6.9 * u, 2.15 * u, 1.55 * u, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(30,34,40,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -7.5 * u, 7.6 * u, 1.5 * u, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,40,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -7.5 * u, 7.6 * u, 1.5 * u, 0, 0, TAU); ctx.stroke();
  const pa = S.prop;
  ctx.strokeStyle = 'rgba(24,26,30,0.75)'; ctx.lineWidth = 0.85 * u; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * 7.3 * u, -7.5 * u + Math.sin(pa) * 1.35 * u);
  ctx.lineTo(-Math.cos(pa) * 7.3 * u, -7.5 * u - Math.sin(pa) * 1.35 * u);
  ctx.stroke();
  ctx.fillStyle = '#f6ead2'; ctx.beginPath(); ctx.arc(0, -7.5 * u, 0.72 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d63a2a'; ctx.beginPath(); ctx.arc(0, -7.5 * u, 0.4 * u, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawCockpit() {
  // Instrument panel across the bottom, glareshield, canopy frame pillars.
  const panelY = H * 0.76;
  ctx.fillStyle = '#232a33';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e3742';
  ctx.beginPath();
  ctx.moveTo(0, panelY + 30); ctx.quadraticCurveTo(W / 2, panelY - 30, W, panelY + 30);
  ctx.lineTo(W, panelY + 52); ctx.quadraticCurveTo(W / 2, panelY - 6, 0, panelY + 52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#161c23'; ctx.lineWidth = Math.max(10, W * 0.012);
  ctx.beginPath(); ctx.moveTo(W * 0.03, H); ctx.quadraticCurveTo(W * 0.10, H * 0.34, W * 0.30, -20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.97, H); ctx.quadraticCurveTo(W * 0.90, H * 0.34, W * 0.70, -20); ctx.stroke();

  const gauge = (x, y, r, label, frac, color) => {
    ctx.fillStyle = '#10151c'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#9fb4c4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(220,238,250,0.8)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
      ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8); ctx.stroke();
    ctx.fillStyle = '#dcebfa'; ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText(label, x, y + r * 0.52);
  };
  const gy = H * 0.90, gr = Math.min(58, H * 0.072);
  gauge(W * 0.30, gy, gr, 'KNOTS', S.speed / 150, '#ffc428');
  gauge(W * 0.415, gy, gr, 'ALT x100', (S.alt * 3.28 / 100 % 10) / 10, '#7ee2a8');
  gauge(W * 0.585, gy, gr, 'RPM', S.throttle, '#ff8a5c');
  gauge(W * 0.70, gy, gr, 'FUEL', S.fuel / 110, '#6fd3ff');
  // Centre artificial horizon in the panel.
  drawHorizon(W / 2, gy, gr * 1.08);
  // Yoke.
  ctx.strokeStyle = '#141a21'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2, H + 6); ctx.lineTo(W / 2, H * 0.965); ctx.stroke();
  ctx.save(); ctx.translate(W / 2, H * 0.965); ctx.rotate(S.roll * 0.8);
  ctx.beginPath(); ctx.moveTo(-W * 0.055, 0); ctx.quadraticCurveTo(0, -16, W * 0.055, 0); ctx.stroke();
  ctx.restore();
}

function drawHorizon(x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-S.roll);
  const pitchOff = S.pitch * r * 1.5;
  ctx.fillStyle = '#4d9fd8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOff, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(-r * 1.6, pitchOff, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchOff); ctx.lineTo(r * 1.6, pitchOff); ctx.stroke();
  for (const d of [-0.45, 0.45]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.3, pitchOff + d * r); ctx.lineTo(r * 0.3, pitchOff + d * r); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#9fb4c4'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffc428'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
}

// ------------------------------------------------------------------------ HUD
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,22,36,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,240,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function hudText(text, x, y, size, color, align, weight) {
  ctx.fillStyle = color || '#eaf5ff';
  ctx.font = (weight || 700) + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawHUD() {
  const m = mission(), list = rings();
  const altFt = Math.round(S.alt * 3.28), knots = Math.round(S.speed * 1.94), hdg = Math.round(deg(S.heading)) % 360;

  // Compass tape across the top.
  panel(W / 2 - 230, 14, 460, 46);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 224, 17, 448, 40, 9); ctx.clip();
  for (let d = -90; d <= 90; d += 5) {
    const val = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    const x = W / 2 + (wrapAngle((val - hdg) * Math.PI / 180) * 180 / Math.PI) * 4.6;
    if (x < W / 2 - 220 || x > W / 2 + 220) continue;
    if (val % 45 === 0) hudText(names[val], x, 33, 17, val === 0 ? '#ffc428' : '#eaf5ff', 'center', 800);
    else { ctx.fillStyle = 'rgba(220,240,255,0.75)'; ctx.fillRect(x - 1, 44, 2, 9); }
  }
  ctx.restore();
  ctx.fillStyle = '#ffc428';
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, 62); ctx.lineTo(W / 2 + 8, 62); ctx.lineTo(W / 2, 72); ctx.closePath(); ctx.fill();
  hudText(String(hdg).padStart(3, '0') + '°', W / 2, 86, 17, '#ffffff', 'center', 800);

  // Altitude tape (left) and speed tape (right).
  const tape = (x, value, step, label, unit, color) => {
    panel(x, H * 0.30, 92, H * 0.40);
    ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, H * 0.30 + 3, 86, H * 0.40 - 6, 9); ctx.clip();
    const cy = H * 0.50, base = Math.round(value / step) * step;
    for (let i = -5; i <= 5; i++) {
      const v = base + i * step, y = cy - (v - value) / step * 34;
      hudText(String(v), x + 46, y, 15, 'rgba(220,240,255,0.8)', 'center', 600);
      ctx.fillStyle = 'rgba(220,240,255,0.5)'; ctx.fillRect(x + 8, y, 12, 2); ctx.fillRect(x + 72, y, 12, 2);
    }
    ctx.restore();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(x + 6, cy - 17, 80, 34, 8); ctx.fill();
    hudText(String(Math.round(value)), x + 46, cy + 1, 20, '#10233a', 'center', 900);
    hudText(label, x + 46, H * 0.30 - 16, 13, '#cfe9ff', 'center', 800);
    hudText(unit, x + 46, H * 0.70 + 16, 12, '#9fc6e8', 'center', 600);
  };
  tape(18, altFt, 200, 'ALTITUDE', 'feet', '#7ee2a8');
  tape(W - 110, knots, 20, 'AIRSPEED', 'knots', '#ffc428');

  // Mission card, top-left: score, rings, clock.
  panel(18, 14, 252, 130);
  hudText(m.name.toUpperCase(), 34, 38, 15, '#ffc428', 'left', 900);
  hudText('Score  ' + S.score, 34, 64, 19, '#ffffff', 'left', 800);
  const mins = Math.max(0, Math.floor(S.timeLeft / 60)), secs = Math.max(0, Math.floor(S.timeLeft % 60));
  hudText('Rings  ' + S.ring + ' / ' + list.length + '     ' + mins + ':' + String(secs).padStart(2, '0'),
    34, 92, 16, S.timeLeft < 30 ? '#ff8a7a' : '#cfe9ff', 'left', 700);
  for (let i = 0; i < list.length; i++) {
    ctx.strokeStyle = i < S.ring ? '#7ee2a8' : i === S.ring ? '#ffc428' : 'rgba(180,215,245,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(44 + i * 27, 128, 9, 0, TAU); ctx.stroke();
    if (i < S.ring) { ctx.fillStyle = '#7ee2a8'; ctx.beginPath(); ctx.arc(44 + i * 27, 128, 4, 0, TAU); ctx.fill(); }
  }

  // Throttle / fuel / hull, bottom-left.
  panel(18, H - 132, 236, 114);
  const bar = (y, label, frac, color) => {
    hudText(label, 34, y, 13, '#cfe9ff', 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(104, y - 8, 132, 16, 8); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(104, y - 8, Math.max(10, 132 * clamp(frac, 0, 1)), 16, 8); ctx.fill();
  };
  bar(H - 106, 'THROTTLE', S.throttle, '#ff8a5c');
  bar(H - 74, 'FUEL', S.fuel / 110, S.fuel < 22 ? '#ff6b5c' : '#6fd3ff');
  bar(H - 42, 'HULL', S.hull / 100, S.hull < 35 ? '#ff6b5c' : '#7ee2a8');

  // Artificial horizon + vertical speed, bottom centre (chase view).
  if (S.camera === 'chase') {
    drawHorizon(W / 2, H - 98, 50);
    const vs = Math.round(Math.sin(S.pitch) * S.speed * 0.92 * 197);
    hudText((vs >= 0 ? '+' : '') + vs + ' ft/min', W / 2, H - 36, 13, '#cfe9ff', 'center', 700);
  }

  drawMinimap();
  drawGuide(list);

  // Warnings.
  const ground = terrainHeight(S.x, S.z);
  let warn = '';
  if (S.speed < 34 && S.mode === 'flying') warn = 'STALL — nose down, add throttle';
  else if (S.alt - ground < 90 && S.mode === 'flying' && !(Math.abs(S.x) < 200 && Math.abs(S.z) < 1400)) warn = 'TERRAIN — climb';
  else if (S.fuel < 18 && S.mode === 'flying') warn = 'LOW FUEL — head home';
  if (warn && Math.floor(simTime * 2.4) % 2 === 0) {
    panel(W / 2 - 190, 104, 380, 42);
    hudText(warn, W / 2, 126, 18, '#ffb3a3', 'center', 900);
  }
  if (S.messageT > 0 && S.message) {
    ctx.font = '700 20px system-ui, sans-serif';
    const wdt = Math.min(W - 60, ctx.measureText(S.message).width + 44);
    panel(W / 2 - wdt / 2, H * 0.155, wdt, 46);
    hudText(S.message, W / 2, H * 0.155 + 24, 20, '#fff3c4', 'center', 700);
  }
  for (const f of floaters) {
    hudText(f.text, W / 2, H * 0.36 - f.y, 30, 'rgba(255,227,140,' + clamp(f.life, 0, 1).toFixed(2) + ')', 'center', 900);
  }
  hudText('Arrows/WASD fly · Shift/Ctrl throttle · Space boost · C camera · P pause · R restart · M mute',
    W / 2, H - 14, 12.5, 'rgba(220,240,255,0.55)', 'center', 600);
}

function drawMinimap() {
  const size = 168, x0 = W - size - 18, y0 = H - size - 18;
  panel(x0, y0, size, size);
  const map = (wx, wz) => [x0 + size / 2 + wx / 5600 * size / 2, y0 + size / 2 - wz / 5600 * size / 2];
  ctx.save(); ctx.beginPath(); ctx.roundRect(x0 + 3, y0 + 3, size - 6, size - 6, 10); ctx.clip();
  ctx.fillStyle = '#3d84b4'; ctx.fillRect(x0, y0, size, size);
  ctx.fillStyle = '#79a854';
  ctx.beginPath();
  for (let z = 5600; z >= -5600; z -= 400) { const [px, py] = map(coastX(z), z); z === 5600 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
  ctx.lineTo(x0 + size, y0 + size); ctx.lineTo(x0 + size, y0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#57a6d8'; ctx.lineWidth = 3; ctx.beginPath();
  for (let z = 5600; z >= -5600; z -= 400) { const [px, py] = map(riverX(z), z); z === 5600 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
  ctx.stroke();
  for (const t of TOWNS) { const [px, py] = map(t.x, t.z); ctx.fillStyle = '#e8dcc4'; ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill(); }
  const [rx, ry0] = map(0, RUNWAY.zMax), [, ry1] = map(0, RUNWAY.zMin);
  ctx.fillStyle = '#2c3138'; ctx.fillRect(rx - 3, ry0, 6, ry1 - ry0);
  rings().forEach((r, i) => {
    const [px, py] = map(r.x, r.z);
    ctx.strokeStyle = i < S.ring ? '#7ee2a8' : i === S.ring ? '#ffc428' : 'rgba(200,230,255,0.8)';
    ctx.lineWidth = i === S.ring ? 3 : 2;
    ctx.beginPath(); ctx.arc(px, py, i === S.ring ? 7 + Math.sin(simTime * 4) * 1.6 : 5, 0, TAU); ctx.stroke();
  });
  const [px, py] = map(S.x, S.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(S.heading);
  ctx.fillStyle = '#ff5a47';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  hudText('SKYHAVEN VALLEY', x0 + size / 2, y0 - 12, 11, '#9fc6e8', 'center', 800);
}

function drawGuide(list) {
  // Edge arrow + distance to the next ring (or the runway once delivered).
  const target = S.ring < list.length ? list[S.ring] : { x: 0, y: 120, z: -1500 };
  const p = project(target.x, target.y, target.z);
  const dist = Math.round(Math.hypot(S.x - target.x, S.z - target.z));
  const label = (S.ring < list.length ? 'RING ' + (S.ring + 1) : 'RUNWAY') + '  ' + dist + ' m';
  if (p && p.x > 90 && p.x < W - 90 && p.y > 90 && p.y < H - 90) {
    hudText(label, p.x, p.y - clamp(p.scale * 92, 26, 150) - 20, 15, '#fff3c4', 'center', 900);
    return;
  }
  const bearing = Math.atan2(target.x - S.x, target.z - S.z);
  const rel = wrapAngle(bearing - S.heading);
  const ax = W / 2 + Math.sin(rel) * Math.min(W, H) * 0.36;
  const ay = H / 2 - Math.cos(rel) * Math.min(W, H) * 0.30;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
  ctx.fillStyle = '#ffc428';
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12); ctx.closePath(); ctx.fill();
  ctx.restore();
  hudText(label, ax, ay + 34, 15, '#fff3c4', 'center', 900);
}

// -------------------------------------------------------------------- screens
function bigPanel(title, lines, accent) {
  ctx.fillStyle = 'rgba(8,18,32,0.55)'; ctx.fillRect(0, 0, W, H);
  const wdt = Math.min(720, W - 48), hgt = 120 + lines.length * 34;
  const x = W / 2 - wdt / 2, y = H / 2 - hgt / 2;
  panel(x, y, wdt, hgt);
  hudText(title, W / 2, y + 52, 42, accent || '#ffc428', 'center', 900);
  lines.forEach((line, i) => hudText(line, W / 2, y + 104 + i * 34, 19, '#eaf5ff', 'center', 600));
}
function drawScreens() {
  if (S.mode === 'title') {
    const wdt = Math.min(780, W - 48);
    panel(W / 2 - wdt / 2, H * 0.10, wdt, 300);
    hudText('SKYHAVEN COURIER', W / 2, H * 0.10 + 58, 52, '#ffc428', 'center', 900);
    hudText('Thread the delivery rings over the valley, then land on runway 36.', W / 2, H * 0.10 + 104, 20, '#eaf5ff', 'center', 600);
    hudText('3 missions · fields, river, coastal town and pine mountains', W / 2, H * 0.10 + 136, 17, '#bcdcf5', 'center', 600);
    hudText('Arrows / WASD — pitch and roll      Mouse — steer', W / 2, H * 0.10 + 182, 18, '#ffffff', 'center', 700);
    hudText('Shift / Ctrl — throttle      Space — boost      C — chase / cockpit', W / 2, H * 0.10 + 214, 18, '#ffffff', 'center', 700);
    hudText('P pause · R restart · M mute' + (S.best ? '      Best total: ' + S.best : ''), W / 2, H * 0.10 + 246, 16, '#bcdcf5', 'center', 600);
    if (Math.floor(simTime * 1.6) % 2 === 0 || SHOT) hudText('Press ENTER or click to take off', W / 2, H * 0.10 + 282, 21, '#7ee2a8', 'center', 900);
  } else if (S.mode === 'paused') {
    bigPanel('PAUSED', ['Press P to fly on, R to restart the mission.'], '#bcdcf5');
  } else if (S.mode === 'crashed') {
    bigPanel('DOWN IN THE VALLEY', [
      'Score ' + S.score + ' on ' + mission().name + '.',
      'The mail sack survived. The plane is mostly a suggestion now.',
      'Press ENTER to fly the route again.',
    ], '#ff8a7a');
  } else if (S.mode === 'landed') {
    const b = S.landBreakdown || { timeBonus: 0, hullBonus: 0, fuelBonus: 0 };
    bigPanel('DELIVERED — ' + mission().name.toUpperCase(), [
      'Landing 500 · time bonus ' + b.timeBonus + ' · hull ' + b.hullBonus + ' · fuel ' + b.fuelBonus,
      'Mission score ' + S.score,
      S.mission >= MISSIONS.length - 1 ? 'Press ENTER for your final total.' : 'Press ENTER for the next mission.',
    ], '#7ee2a8');
  } else if (S.mode === 'complete') {
    bigPanel('ALL MAIL DELIVERED', [
      'Total score ' + S.totalScore + (S.best ? '   ·   best ' + S.best : ''),
      'Skyhaven, Millbrook and Pineford send their thanks.',
      'Press ENTER to fly the whole route again.',
    ], '#7ee2a8');
  }
}

function draw() {
  setupCamera();
  drawSky();
  drawClouds(true);
  drawTerrain();
  drawRunway();
  drawScenery();
  drawRings();
  drawParticles();
  drawClouds(false);
  if (S.mode !== 'crashed') {
    if (S.camera === 'chase') drawAircraft(); else drawCockpit();
  }
  if (S.mode !== 'title') drawHUD();
  drawScreens();
  // Gentle vignette for a finished, photographic feel.
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(6,16,30,0.30)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------- screenshot staging
function stageShot(name) {
  S.shotFrozen = true;
  resetFlight(false);
  if (name === 'start') {
    S.mode = 'title'; S.x = -420; S.z = -1750; S.alt = 470; S.heading = 0.30; S.roll = 0.34; S.pitch = 0.05;
    S.speed = 78; S.throttle = 0.7; S.ring = 0; S.score = 0;
    say('Skyhaven Courier title screen over the valley.');
  } else if (name === 'play') {
    S.mode = 'flying'; S.x = 330; S.z = 980; S.alt = 372; S.heading = 0.78; S.roll = 0.46; S.pitch = 0.06;
    S.speed = 84; S.throttle = 0.74; S.ring = 1; S.score = 300; S.fuel = 86;
    S.message = 'Ring 1 of 5 — next ring ahead.'; S.messageT = 99;
    say('Banking over Skyhaven town toward ring 2.');
  } else if (name === 'ring') {
    S.mode = 'flying'; S.x = -60; S.z = 1420; S.alt = 338; S.heading = 0.10; S.roll = -0.30; S.pitch = 0.02;
    S.speed = 88; S.throttle = 0.78; S.ring = 0; S.score = 0; S.fuel = 92;
    burst(0, 330, 1900, '255,214,90');
    S.message = 'Thread the golden ring.'; S.messageT = 99;
    say('Approaching the first golden delivery ring.');
  } else if (name === 'land') {
    S.mode = 'flying'; S.x = 26; S.z = -1980; S.alt = 168; S.heading = 0.015; S.roll = 0.07; S.pitch = -0.10;
    S.speed = 52; S.throttle = 0.34; S.ring = 5; S.score = 1440; S.fuel = 58; S.timeLeft = 96;
    S.message = 'All parcels delivered — land on runway 36 (heading north).'; S.messageT = 99;
    say('On final approach to runway 36.');
  }
  simTime = 12.4;
  for (let i = 0; i < 26; i++) {
    const back = i * 26;
    particles.push({ x: S.x - Math.sin(S.heading) * back + (i % 2 ? 11 : -11) * Math.cos(S.heading),
      y: S.alt - i * 0.7, z: S.z - Math.cos(S.heading) * back - (i % 2 ? 11 : -11) * Math.sin(S.heading),
      vx: 0, vy: 0, vz: 0, life: 1.4, max: 1.6, size: 4 + i * 0.35, color: '255,255,255' });
  }
}

// ----------------------------------------------------------------------- loop
resetFlight(false);
S.mode = 'title';
S.x = -420; S.z = -1750; S.alt = 470; S.heading = 0.30; S.roll = 0.30;
if (SHOT) stageShot(SHOT);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!S.shotFrozen) {
    if (S.mode === 'title') {           // slow scenic orbit behind the title
      simTime += dt;
      S.heading += dt * 0.045; S.roll = Math.sin(simTime * 0.4) * 0.3;
      S.x += Math.sin(S.heading) * 34 * dt; S.z += Math.cos(S.heading) * 34 * dt;
      S.prop += dt * 30;
      if (Math.hypot(S.x, S.z - 400) > 2600) { S.x = -420; S.z = -1750; S.heading = 0.3; }
      particles = particles.filter(p => (p.life -= dt) > 0);
    } else {
      update(dt);
    }
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
