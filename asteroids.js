/* Asteroids. Drop-in arcade for <div id="arcade">. */
(function () {
  'use strict';
  const root = document.getElementById('arcade');
  if (!root) return;

  // ---------- constants ----------
  const W = 400, H = 250, DT = 1 / 60, TAU = Math.PI * 2;
  const RM = window.KAS_CALM ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AUTO = /[?&]autoplay\b/.test(location.search); // test hook only
  const TOUCH = matchMedia('(any-pointer: coarse)').matches;
  const HI_KEY = 'kas_asteroids_hi';
  const INK = '#05060c';
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.random() * a.length | 0];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pad = n => String(n).padStart(6, '0');

  // rock palettes: body, shade, fleck, highlight
  const PAL = [
    ['#8a94a6', '#5a6476', '#6a7486', '#c8d0dc'],
    ['#9a8f86', '#655c55', '#7a7068', '#d2c8bf'],
    ['#7c88a0', '#4e5870', '#606c86', '#b8c4dc']
  ];

  // ---------- 3x5 pixel font (rows as octal digits) ----------
  const FONT = { ' ': '00000' };
  ('0:75557 1:26227 2:71747 3:71317 4:55711 5:74717 6:74757 7:71122 8:75757 9:75717 ' +
   'A:25755 B:65656 C:34443 D:65556 E:74647 F:74644 G:34553 H:55755 I:72227 J:11152 K:55655 ' +
   'L:44447 M:57755 N:65555 O:25552 P:65644 Q:25563 R:65655 S:34216 T:72222 U:55557 V:55552 ' +
   'W:55775 X:55255 Y:55222 Z:71247 +:02720 -:00700 .:00002 /:11244 &:25253 ?:71202 !:22202 ::02020 #:57575')
    .split(' ').forEach(p => { FONT[p[0]] = p.slice(2); });

  // ---------- sprites ----------
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // paint pixels, then add a 1px dark outline around everything opaque
  function sprite(w, h, paint) {
    const c = mkCanvas(w, h), x = c.getContext('2d');
    paint((X, Y, col) => { x.fillStyle = col; x.fillRect(X, Y, 1, 1); });
    const d = x.getImageData(0, 0, w, h), a = d.data, o = new Uint8ClampedArray(a);
    const op = (X, Y) => X >= 0 && Y >= 0 && X < w && Y < h && a[(Y * w + X) * 4 + 3] > 0;
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const k = (y * w + i) * 4;
      if (!a[k + 3] && (op(i - 1, y) || op(i + 1, y) || op(i, y - 1) || op(i, y + 1))) {
        o[k] = 5; o[k + 1] = 6; o[k + 2] = 12; o[k + 3] = 255;
      }
    }
    d.data.set(o); x.putImageData(d, 0, 0);
    return c;
  }
  // sprite from a per-pixel function of offset from centre
  const field = (s, f) => sprite(s, s, p => {
    const c = (s - 1) / 2;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const col = f(x - c, y - c, x, y); if (col) p(x, y, col); }
  });
  const fromRows = (rows, pal) => {
    const w = Math.max(...rows.map(r => r.length));
    return sprite(w + 2, rows.length + 2, p => rows.forEach((r, y) => [...r].forEach((ch, x) => pal[ch] && p(x + 1, y + 1, pal[ch]))));
  };

  // a rock: an irregular chunk in one palette
  function debris(s, pal) {
    const p1 = rand(0, TAU), p2 = rand(0, TAU), R = s / 2 - 2, hole = Math.random() < 0.5;
    return field(s, (dx, dy) => {
      const th = Math.atan2(dy, dx), r = Math.hypot(dx, dy);
      if (r > R * (0.85 + 0.15 * Math.sin(3 * th + p1) + 0.1 * Math.sin(5 * th + p2))) return null;
      if (hole && s > 10 && r < 1.3) return null;
      if (dx + dy < -R) return pal[3];
      if (dx + dy > 1.5) return pal[1];
      return Math.random() < 0.18 ? pal[2] : pal[0];
    });
  }

  const SPR = PAL.map(pal => ({ pal, tiers: [26, 14, 8].map(s => [0, 1, 2].map(() => debris(s, pal))) }));
  const SHIP = fromRows([
    'KK...........',
    'KWKK.........',
    'KCWWKK.......',
    '.KCCWWKK.....',
    '.KBCCCWWKK...',
    '..KBCCCCWWWWK',
    '.KBCCCWWKK...',
    '.KCCWWKK.....',
    'KCWWKK.......',
    'KWKK.........',
    'KK...........'
  ], { K: INK, W: '#ffffff', C: '#5ce1ff', B: '#1f7fa8' });
  const LIFE_ICON = (() => {
    const c = mkCanvas(13, 15), x = c.getContext('2d');
    x.translate(6.5, 7.5); x.rotate(-Math.PI / 2); x.drawImage(SHIP, -7, -6);
    return c.toDataURL();
  })();

  // ---------- DOM ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    for (const c of kids.flat()) if (c != null) e.append(c);
    return e;
  }

  const css = `
.ast-wrap{position:relative;width:100%;max-width:calc(70vh * 1.6);aspect-ratio:16/10;margin:0 auto;background:#05040f;border:2px solid #5b54a8;box-shadow:0 0 0 2px #05040f,0 0 24px rgba(126,232,255,.15);overflow:hidden;font-family:VT323,monospace;color:#d4e4ff;user-select:none;-webkit-user-select:none;box-sizing:border-box}
.ast-wrap *{box-sizing:border-box}
.ast-cv{position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:crisp-edges;image-rendering:pixelated}
.ast-hud{position:absolute;left:0;right:0;top:0;z-index:3;display:flex;flex-wrap:wrap;gap:.4em 1.4em;align-items:center;padding:7px 9px 14px;font:clamp(7px,1.05vw,11px)/1.4 "Press Start 2P",monospace;background:linear-gradient(rgba(4,5,13,.85),rgba(4,5,13,0));pointer-events:none}
.ast-hud b{color:#7ee8ff;font-weight:normal}
.ast-lives img{width:1.3em;height:1.5em;image-rendering:pixelated;vertical-align:middle;margin-right:2px}
.ast-snd{pointer-events:auto;margin-left:auto;font:inherit;color:#d4e4ff;background:#0d0b24;border:2px solid #5b54a8;padding:.35em .6em;cursor:pointer}
.ast-snd[aria-pressed=true]{color:#05040f;background:#7ee8ff}
.ast-snd:focus-visible,.ast-btn:focus-visible,.ast-wrap a:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}
.ast-ov{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.7em;text-align:center;padding:42px 6% 4%;background:rgba(4,5,13,.66);overflow:auto}
.ast-ov[hidden],.ast-touch[hidden]{display:none}
.ast-ov h2{margin:0;font:clamp(11px,2.3vw,22px)/1.5 "Press Start 2P",monospace;color:#7ee8ff;text-shadow:3px 3px 0 #0d0b24,0 0 14px rgba(126,232,255,.35)}
.ast-ov p{margin:0;max-width:44em;font-size:clamp(16px,2vw,23px);line-height:1.15}
.ast-keys{color:#9fb0d8}.ast-keys kbd{font:inherit;color:#ffd23f}
.ast-btn{font:clamp(9px,1.25vw,13px)/1.4 "Press Start 2P",monospace;color:#05040f;background:#7ee8ff;border:0;padding:.9em 1.4em;box-shadow:4px 4px 0 #5b54a8;cursor:pointer}
.ast-pulse{animation:ast-pulse 1.1s steps(2) infinite}
@keyframes ast-pulse{50%{background:#ffd23f;box-shadow:4px 4px 0 #8b5cf6}}
.ast-touch{position:absolute;left:0;right:0;bottom:8px;z-index:3;display:flex;justify-content:space-between;padding:0 8px;pointer-events:none}
.ast-touch div{display:flex;gap:8px}
.ast-touch button{pointer-events:auto;touch-action:none;width:clamp(44px,12vw,64px);height:clamp(44px,12vw,64px);font:20px/1 "Press Start 2P",monospace,sans-serif;color:#d4e4ff;background:rgba(10,14,31,.7);border:2px solid #5b54a8;border-radius:0;-webkit-tap-highlight-color:transparent}
.ast-touch button.ast-fire{font-size:10px}
.ast-touch button.on{background:#5b54a8;color:#05040f}
@media (prefers-reduced-motion:reduce){.ast-pulse{animation:none}}`;
  if (!document.getElementById('ast-style')) document.head.append(h('style', { id: 'ast-style' }, css));

  const cv = h('canvas', { class: 'ast-cv', role: 'img', 'aria-label': 'Asteroids game screen' });
  const ctx = cv.getContext('2d');
  const buf = mkCanvas(W, H), g = buf.getContext('2d');
  g.imageSmoothingEnabled = false;

  const hS = h('span'), hH = h('span'), hW = h('span'), hLives = h('span', { class: 'ast-lives', 'aria-label': 'lives' });
  const sndBtn = h('button', { type: 'button', class: 'ast-snd', 'aria-pressed': 'false', onclick: toggleSound }, 'SOUND: OFF');
  const hud = h('div', { class: 'ast-hud' }, hS, hH, hW, hLives, sndBtn);
  const ov = h('div', { class: 'ast-ov' });
  const tbtn = (label, k, aria, cls) => {
    const b = h('button', { type: 'button', 'aria-label': aria, class: cls || '' }, label);
    const on = e => { e.preventDefault(); keys[k] = true; b.classList.add('on'); if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (_) {} };
    const off = () => { keys[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, off));
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  };
  const keys = { l: false, r: false, t: false, f: false };
  const touchEl = h('div', { class: 'ast-touch' },
    h('div', null, tbtn('◀', 'l', 'rotate left'), tbtn('▶', 'r', 'rotate right')),
    h('div', null, tbtn('▲', 't', 'thrust'), tbtn('FIRE', 'f', 'fire', 'ast-fire')));
  touchEl.hidden = true;
  const wrap = h('div', { class: 'ast-wrap' }, cv, hud, ov, touchEl);
  root.append(wrap);

  // ---------- sound (off by default, generated) ----------
  let snd = false, ac = null, noiseBuf = null;
  function toggleSound() {
    snd = !snd;
    if (snd && !ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        ac = new AC();
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
    }
    if (ac && snd) ac.resume();
    sndBtn.textContent = 'SOUND: ' + (snd ? 'ON' : 'OFF');
    sndBtn.setAttribute('aria-pressed', String(snd));
    sndBtn.blur();
  }
  function beep(f, d, type, v, f2) {
    if (!snd || !ac) return;
    const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime;
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    gn.gain.setValueAtTime(v || 0.04, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(gn).connect(ac.destination);
    o.start(t); o.stop(t + d);
  }
  function hiss(d, v) {
    if (!snd || !ac) return;
    const s = ac.createBufferSource(), gn = ac.createGain(), t = ac.currentTime;
    s.buffer = noiseBuf;
    gn.gain.setValueAtTime(v, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(gn).connect(ac.destination);
    s.start(t); s.stop(t + d);
  }

  // ---------- game state ----------
  let state = 'start', active = false, onscreen = true, raf = 0, last = 0, acc = 0;
  let hi = 0;
  try { hi = +localStorage.getItem(HI_KEY) || 0; } catch (_) {}
  let score, lives, wave, rocks = [], bullets, parts = [], ship;
  let clearing, waveT, respawnT, respawnWait, overT, shakeT, thrustT, banner = { text: '', t: 0 };
  const stars = Array.from({ length: 70 }, () => ({
    x: rand(0, W), y: rand(0, H), z: pick([0.15, 0.35, 0.7]), c: pick(['#2a3458', '#4a5888', '#d4e4ff', '#8b5cf6', '#6a78a8'])
  }));

  function reset() {
    score = 0; lives = 3; wave = 0;
    rocks = []; bullets = []; parts = [];
    ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, alive: true, inv: 2, cd: 0, hy: 0, thrust: false, god: AUTO };
    clearing = false; waveT = 0; respawnT = 0; respawnWait = 0; overT = 0; shakeT = 0; thrustT = 0;
  }

  function makeRock(pi, tier, x, y) {
    const sp = [16, 30, 48][tier] * rand(0.7, 1.3) * (1 + 0.06 * Math.max(0, wave - 1)), a = rand(0, TAU), S = SPR[pi];
    return {
      pi, tier, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: rand(0, TAU), va: rand(-0.6, 0.6) * (tier + 1),
      r: [11, 6, 3][tier], img: pick(S.tiers[tier])
    };
  }

  function spawnWave(n) {
    wave = n; clearing = false;
    const cnt = Math.min(3 + n, 8);
    for (let i = 0; i < cnt; i++) {
      let x, y;
      do { x = rand(0, W); y = rand(0, H); } while (Math.hypot(x - ship.x, y - ship.y) < 80);
      rocks.push(makeRock(Math.random() * PAL.length | 0, 0, x, y));
    }
    say('WAVE ' + n, 1.4);
  }

  function say(text, t) { banner = { text, t }; }

  function boom(x, y, n, cols, spd) {
    n = Math.round(n * (RM ? 0.4 : 1));
    for (let i = 0; i < n && parts.length < 500; i++) {
      const a = rand(0, TAU), s = rand(0.2, 1) * (spd || 60);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: rand(0.3, 0.9), c: pick(cols) });
    }
  }

  function addScore(n) {
    const before = score;
    score += n;
    if (score > hi) hi = score;
    if (Math.floor(score / 10000) > Math.floor(before / 10000)) {
      lives++;
      say('EXTRA LIFE', 1.5);
      beep(660, 0.3, 'square', 0.05, 1320);
    }
  }

  // ---------- actions ----------
  function fire() {
    if (bullets.length >= 5) return;
    ship.cd = 0.22;
    bullets.push({ x: ship.x + Math.cos(ship.a) * 6, y: ship.y + Math.sin(ship.a) * 6, vx: ship.vx + Math.cos(ship.a) * 230, vy: ship.vy + Math.sin(ship.a) * 230, l: 0.85 });
    beep(880, 0.06, 'square', 0.03, 440);
  }

  function hyperspace() {
    if (!ship.alive || ship.hy > 0) return;
    boom(ship.x, ship.y, 12, ['#5ce1ff', '#ffffff'], 40);
    ship.x = rand(20, W - 20); ship.y = rand(20, H - 20); ship.vx = ship.vy = 0; ship.hy = 1;
    boom(ship.x, ship.y, 12, ['#5ce1ff', '#ffffff'], 40);
    beep(200, 0.25, 'sine', 0.05, 1200);
  }

  function die() {
    if (ship.god) return;
    ship.alive = false;
    boom(ship.x, ship.y, 40, ['#5ce1ff', '#ffffff', '#ffd23f', '#ff8a2a'], 80);
    hiss(0.6, 0.15);
    shakeT = 0.4;
    lives--;
    if (lives > 0) { respawnT = 1.5; respawnWait = 0; } else overT = 1.8;
  }

  function hitRock(j) {
    const r = rocks.splice(j, 1)[0], S = SPR[r.pi];
    addScore([20, 50, 100][r.tier]);
    boom(r.x, r.y, [26, 14, 8][r.tier], S.pal.concat('#ffffff'), [55, 70, 80][r.tier]);
    hiss([0.4, 0.25, 0.15][r.tier], 0.1);
    if (r.tier < 2) {
      const n = r.tier === 0 ? (Math.random() < 0.5 ? 2 : 3) : 2;
      for (let i = 0; i < n; i++) rocks.push(makeRock(r.pi, r.tier + 1, r.x + rand(-3, 3), r.y + rand(-3, 3)));
    }
  }

  function wrapObj(o, m) {
    if (o.x < -m) o.x += W + 2 * m; else if (o.x > W + m) o.x -= W + 2 * m;
    if (o.y < -m) o.y += H + 2 * m; else if (o.y > H + m) o.y -= H + 2 * m;
  }

  // test hook: aim at the nearest rock and shoot
  function autopilot() {
    keys.l = keys.r = keys.t = keys.f = false;
    let best = null, bd = 1e9;
    for (const r of rocks) { const d = dist(r, ship); if (d < bd) { bd = d; best = r; } }
    if (!best || !ship.alive) return;
    let da = Math.atan2(best.y - ship.y, best.x - ship.x) - ship.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (da < -0.08) keys.l = true; else if (da > 0.08) keys.r = true;
    keys.f = Math.abs(da) < 0.3;
  }

  // ---------- update ----------
  function update(dt) {
    if (AUTO) autopilot();
    for (const s of stars) {
      s.x = (s.x - (ship.vx * 0.08 + 3) * s.z * dt + W) % W;
      s.y = (s.y - ship.vy * 0.08 * s.z * dt + H) % H;
    }

    // ship
    if (ship.alive) {
      if (keys.l) ship.a -= 4.2 * dt;
      if (keys.r) ship.a += 4.2 * dt;
      ship.thrust = keys.t;
      if (keys.t) {
        ship.vx += Math.cos(ship.a) * 140 * dt; ship.vy += Math.sin(ship.a) * 140 * dt;
        if ((thrustT -= dt) <= 0) { thrustT = 0.12; hiss(0.1, 0.03); }
      }
      const drag = 1 - 0.6 * dt, sp = Math.hypot(ship.vx, ship.vy);
      ship.vx *= drag; ship.vy *= drag;
      if (sp > 160) { ship.vx *= 160 / sp; ship.vy *= 160 / sp; }
      ship.x += ship.vx * dt; ship.y += ship.vy * dt;
      wrapObj(ship, 5);
      ship.cd -= dt; ship.hy -= dt; ship.inv = Math.max(0, ship.inv - dt);
      if (keys.f && ship.cd <= 0) fire();
    } else if (respawnT > 0) {
      respawnT -= dt;
      if (respawnT <= 0) {
        respawnWait += dt;
        const safe = !rocks.some(r => Math.hypot(r.x - W / 2, r.y - H / 2) < 50);
        if (safe || respawnWait > 3) Object.assign(ship, { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, alive: true, inv: 2.5 });
        else respawnT = 0.001;
      }
    }

    // movers
    for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt; wrapObj(b, 1); }
    bullets = bullets.filter(b => b.l > 0);
    for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.va * dt; wrapObj(r, r.r); }
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98; p.l -= dt; }
    parts = parts.filter(p => p.l > 0);

    // collisions: bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      for (let j = rocks.length - 1; j >= 0; j--) {
        if (dist(b, rocks[j]) < rocks[j].r + 1) { bullets.splice(i, 1); hitRock(j); break; }
      }
    }
    // collisions: ship
    if (ship.alive && ship.inv <= 0 && rocks.some(r => dist(ship, r) < r.r + 4)) die();

    // waves, banners, game over
    if (!rocks.length && !clearing) { clearing = true; waveT = 2.2; say('WAVE ' + wave + ' CLEAR', 2); beep(440, 0.4, 'square', 0.04, 880); }
    if (clearing && (waveT -= dt) <= 0) spawnWave(wave + 1);
    banner.t -= dt;
    shakeT = Math.max(0, shakeT - dt);
    if (overT > 0 && (overT -= dt) <= 0) gameOver();
  }

  // ---------- render ----------
  function text(s, x, y, col, sc) {
    s = String(s).toUpperCase(); sc = sc || 1;
    for (const [dx, c] of [[sc, INK], [0, col]]) {
      g.fillStyle = c;
      for (let i = 0; i < s.length; i++) {
        const gl = FONT[s[i]] || FONT['?'];
        for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (+gl[r] & (4 >> k)) g.fillRect(x + dx + (i * 4 + k) * sc, y + dx + r * sc, sc, sc);
      }
    }
  }
  const textW = (s, sc) => (String(s).length * 4 - 1) * (sc || 1);

  function drawRot(img, x, y, a, flip) {
    g.save();
    g.translate(Math.round(x), Math.round(y));
    if (a) g.rotate(a);
    if (flip) g.scale(-1, 1);
    g.drawImage(img, -(img.width / 2 | 0), -(img.height / 2 | 0));
    g.restore();
  }

  function render() {
    g.fillStyle = '#05040f';
    g.fillRect(0, 0, W, H);
    g.save();
    if (shakeT > 0 && !RM) g.translate(Math.round(rand(-2, 2)), Math.round(rand(-2, 2)));
    for (const s of stars) { g.fillStyle = s.c; g.fillRect(s.x | 0, s.y | 0, s.z > 0.5 ? 2 : 1, s.z > 0.5 ? 2 : 1); }

    for (const r of rocks) drawRot(r.img, r.x, r.y, r.a);
    g.fillStyle = '#7ee8ff';
    for (const b of bullets) g.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);

    if (ship && ship.alive && (ship.inv <= 0 || (ship.inv * 10 | 0) % 2 === 0) && state !== 'start') {
      g.save();
      g.translate(Math.round(ship.x), Math.round(ship.y));
      g.rotate(ship.a);
      if (ship.thrust) {
        const len = 2 + (Math.random() * 4 | 0);
        g.fillStyle = '#ff8a2a'; g.fillRect(-7 - len, -1, len, 3);
        g.fillStyle = '#ffd23f'; g.fillRect(-7 - len + 1, 0, len, 1);
      }
      g.drawImage(SHIP, -7, -6);
      g.restore();
    }

    for (const p of parts) { g.fillStyle = p.c; const s = p.l > 0.5 ? 2 : 1; g.fillRect(p.x | 0, p.y | 0, s, s); }
    g.restore();

    if (banner.t > 0 && state !== 'start') text(banner.text, Math.round(W / 2 - textW(banner.text, 2) / 2), 96, '#ffd23f', 2);
    blit();
  }

  function blit() {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, cv.width, cv.height);
  }

  let hudKey = '';
  function updateHud() {
    const key = [score, hi, wave, lives, state].join('|');
    if (key === hudKey) return;
    hudKey = key;
    hS.replaceChildren('SCORE ', h('b', null, pad(score || 0)));
    hH.replaceChildren('HI ', h('b', null, pad(hi)));
    hW.replaceChildren('WAVE ', h('b', null, String(wave || 1)));
    hLives.replaceChildren(...Array.from({ length: Math.max(0, Math.min(lives == null ? 3 : lives, 8)) }, () => h('img', { src: LIFE_ICON, alt: '' })));
    hLives.setAttribute('aria-label', (lives == null ? 3 : lives) + ' lives');
  }

  // ---------- loop (runs only while playing and on screen) ----------
  // ponytail: headless virtual time barely ticks rAF, so the test hook steps on timers
  const nextFrame = AUTO ? f => setTimeout(() => f(performance.now()), 16) : f => requestAnimationFrame(f);
  function frame(now) {
    raf = 0;
    if (state !== 'play' || !onscreen || document.hidden) return;
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= DT && state === 'play') { update(DT); acc -= DT; }
    render();
    updateHud();
    if (state === 'play') raf = nextFrame(frame);
  }
  function loop() {
    if (raf) return;
    last = performance.now(); acc = 0;
    raf = nextFrame(frame);
  }

  // ---------- screens ----------
  function screen(...kids) { ov.replaceChildren(...kids.flat().filter(Boolean)); ov.hidden = false; }
  function showStart() {
    screen(
      h('h2', null, 'ASTEROIDS'),
      h('p', { class: 'ast-keys' }, h('kbd', null, '← →'), '/', h('kbd', null, 'A D'), ' rotate · ', h('kbd', null, '↑'), '/', h('kbd', null, 'W'), ' thrust · ',
        h('kbd', null, 'SPACE'), ' fire · ', h('kbd', null, 'SHIFT'), ' hyperspace · ', h('kbd', null, 'P'), '/', h('kbd', null, 'ESC'), ' pause'),
      TOUCH ? h('p', { class: 'ast-keys' }, 'Touch: ', h('kbd', null, '◀ ▶'), ' rotate · ', h('kbd', null, '▲'), ' thrust · ', h('kbd', null, 'FIRE'), ' shoot') : null,
      h('button', { type: 'button', class: 'ast-btn ast-pulse', onclick: start }, 'PRESS START / CLICK TO PLAY'));
  }
  function showPause() {
    const btn = h('button', { type: 'button', class: 'ast-btn', onclick: resume }, 'RESUME');
    screen(h('h2', null, 'PAUSED'), h('p', null, 'SCORE ' + score + ' · WAVE ' + wave), btn,
      h('p', { class: 'ast-keys' }, 'Press ', h('kbd', null, 'P'), ' or ', h('kbd', null, 'ESC'), ' to resume'));
  }
  function showOver() {
    const btn = h('button', { type: 'button', class: 'ast-btn', onclick: start }, 'PLAY AGAIN');
    const best = score > 0 && score >= hi;
    screen(h('h2', null, 'GAME OVER'), h('p', null, 'SCORE ' + score + ' · HI ' + hi + (best ? ' · NEW HIGH SCORE!' : '')),
      btn);
    btn.focus({ preventScroll: true });
  }
  ov.addEventListener('click', e => { if (state === 'start' && e.target === ov) start(); });

  function saveHi() { try { localStorage.setItem(HI_KEY, String(hi)); } catch (_) {} }
  function clearKeys() { for (const k in keys) keys[k] = false; touchEl.querySelectorAll('.on').forEach(b => b.classList.remove('on')); }

  function start() {
    active = true;
    reset();
    state = 'play';
    ov.hidden = true;
    touchEl.hidden = !TOUCH;
    if (wrap.contains(document.activeElement)) document.activeElement.blur();
    spawnWave(1);
    loop();
  }
  function pause() {
    if (state !== 'play') return;
    state = 'pause';
    clearKeys(); saveHi();
    touchEl.hidden = true;
    showPause(); render(); updateHud();
  }
  function resume() {
    if (state !== 'pause') return;
    state = 'play'; active = true;
    ov.hidden = true;
    touchEl.hidden = !TOUCH;
    if (wrap.contains(document.activeElement)) document.activeElement.blur();
    loop();
  }
  function gameOver() {
    state = 'over';
    clearKeys(); saveHi();
    touchEl.hidden = true;
    render(); updateHud(); showOver();
  }

  // ---------- input ----------
  const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 't', KeyW: 't', Space: 'f', ShiftLeft: 'h', ShiftRight: 'h' };
  addEventListener('keydown', e => {
    if (!active) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'play') { e.preventDefault(); pause(); } else if (state === 'pause') { e.preventDefault(); resume(); }
      return;
    }
    const k = KEYMAP[e.code];
    if (state !== 'play' || !k) return;
    e.preventDefault();
    if (k === 'h') hyperspace(); else keys[k] = true;
  });
  addEventListener('keyup', e => {
    const k = KEYMAP[e.code];
    if (!k) return;
    if (k !== 'h') keys[k] = false;
    if (active && state === 'play') e.preventDefault();
  });
  document.addEventListener('pointerdown', e => {
    if (wrap.contains(e.target)) { active = true; return; }
    active = false;
    pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('blur', () => { clearKeys(); pause(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { onscreen = es[es.length - 1].isIntersecting; if (!onscreen) pause(); }).observe(wrap);
  }

  // keep the backing store an integer multiple of the logical size
  function resize() {
    const k = Math.max(1, Math.ceil((wrap.clientWidth || W) * (window.devicePixelRatio || 1) / W));
    if (cv.width !== W * k) { cv.width = W * k; cv.height = H * k; }
    blit();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(wrap);
  else addEventListener('resize', resize);

  // ---------- boot: static attract frame behind the start screen ----------
  reset();
  rocks = Array.from({ length: 6 }, (_, i) => {
    const a = i / 6 * TAU + 0.4;
    return makeRock(i % PAL.length, 0, W / 2 + Math.cos(a) * 160, H / 2 + Math.sin(a) * 92);
  });
  render(); resize(); updateHud(); showStart();

  if (AUTO) {
    start();
    window.__ast = { get state() { return state; }, get score() { return score; }, sprites: { SHIP, SPR } };
  }
})();
