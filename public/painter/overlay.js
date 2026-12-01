// Overlay Meowcasso: pisica, șevaletul (schiță / graffiti / portret), coada, Wall of Fame, efecte și voce.
(() => {
  const params = new URLSearchParams(location.search);
  const PREVIEW = params.has('preview');
  if (PREVIEW) document.body.classList.add('preview');
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const cat = $('cat');
  const catWrap = $('catWrap');
  const board = $('board');
  const art = $('art');
  const actx = art.getContext('2d');
  const doodle = $('doodle');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const W = art.width; // 720

  function fit() {
    const s = Math.min(innerWidth / 1080, innerHeight / 1920);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  addEventListener('resize', fit);
  fit();

  // ── WebSocket ──
  let ws;
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=overlay`);
    ws.onmessage = (e) => { try { handle(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onclose = () => setTimeout(connect, 1500);
  }
  const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  connect();

  function handle(m) {
    switch (m.kind) {
      case 'state': return renderState(m);
      case 'wall': return renderWall(m.items || [], m.master || null);
      case 'paint': return startPaint(m.job, m.durationMs, m.elapsedMs || 0);
      case 'paintDone': return paintDone(m.jobId, m.skipped);
      case 'speak': return speak(m);
      case 'stop': return stopSpeech();
      case 'alert': return alertBanner(m);
      case 'join': return showJoin(m.person);
      case 'taps': return taps(m);
      case 'splash': return splash(m.person);
      case 'color': return colorPicked(m);
      case 'combo': return comboToast(m);
      case 'progress': return progressToast(m);
      default: return undefined;
    }
  }

  // ── Utilitare ──
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const hueOf = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const initial = (name) => esc((String(name || '?').trim()[0] || '?').toUpperCase());
  function avatarHtml(person, cls = '') {
    if (person?.avatar) return `<img class="${cls}" src="${esc(person.avatar)}" alt="" data-fb="${esc(person.name)}">`;
    return `<div class="ini ${cls}" style="background:hsl(${hueOf(person?.name)} 70% 55%)">${initial(person?.name)}</div>`;
  }
  // poză care nu se încarcă (a expirat) → cerc colorat cu inițiala
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img?.tagName !== 'IMG' || img.dataset.fb === undefined) return;
    const d = document.createElement('div');
    d.className = 'ini';
    d.style.background = `hsl(${hueOf(img.dataset.fb)} 70% 55%)`;
    d.textContent = (img.dataset.fb.trim()[0] || '?').toUpperCase();
    img.replaceWith(d);
  }, true);
  let paintHex = '#ff5fb7';
  let paintColor = 'rainbow';
  const RAINBOW = ['#ff3b4e', '#ff8a1f', '#ffd21f', '#2fd36a', '#2f7bff', '#9b4dff', '#ff5fb7'];
  const TIER_ICON = { sketch: '✏️', color: '🎨', premium: '👑', popart: '🌈' };
  const LOW = (t) => t === 'sketch' || t === 'color'; // sub premium: arătăm bara de progres
  const isTop = (t) => t === 'popart' || t === 'legend';
  const mainColor = () => (paintColor === 'rainbow' ? pick(RAINBOW) : paintHex);

  // ── Sunete (sintetizate, fără fișiere) ──
  let audioCtx = null;
  let analyser = null;
  function ensureAudio() {
    if (audioCtx) return audioCtx;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.connect(audioCtx.destination);
    } catch { audioCtx = null; }
    return audioCtx;
  }
  addEventListener('pointerdown', () => { ensureAudio(); audioCtx?.resume(); $('soundBtn').classList.add('hidden'); });
  $('soundBtn').onclick = () => { ensureAudio(); audioCtx?.resume(); $('soundBtn').classList.add('hidden'); };

  function noise(dur, { type = 'bandpass', freq = 2000, q = 1, gain = 0.15, attack = 0.01 } = {}) {
    const ac = ensureAudio();
    if (!ac || PREVIEW) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
  }
  function tone(freq, dur, { type = 'sine', gain = 0.12, at = 0, slide = 0 } = {}) {
    const ac = ensureAudio();
    if (!ac || PREVIEW) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    const t = ac.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const SFX = {
    swish: () => noise(0.25, { freq: rnd(1400, 2600), q: 0.8, gain: 0.05, attack: 0.08 }),
    spray: () => noise(0.7, { type: 'highpass', freq: 4000, gain: 0.07, attack: 0.05 }),
    pop: () => tone(rnd(600, 900), 0.12, { type: 'triangle', gain: 0.12, slide: 1.8 }),
    ding: () => { tone(1318, 0.5, { gain: 0.1 }); tone(1760, 0.6, { gain: 0.08, at: 0.08 }); },
    whoosh: () => noise(0.5, { freq: 900, q: 0.6, gain: 0.1, attack: 0.2 }),
    fanfare: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.18, { type: 'square', gain: 0.05, at: i * 0.13 })),
    legend: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, { type: 'sawtooth', gain: 0.035, at: i * 0.09 })); noise(1.2, { freq: 6000, gain: 0.05, attack: 0.3 }); },
    splash: () => { noise(0.9, { type: 'lowpass', freq: 700, gain: 0.25, attack: 0.01 }); tone(200, 0.4, { gain: 0.15, slide: 0.4 }); },
    upgrade: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.14, { type: 'triangle', gain: 0.1, at: i * 0.07 })),
  };

  // ── Starea generală ──
  let lastState = null;
  let wallItems = [];
  function renderState(s) {
    lastState = s;
    $('paintedToday').textContent = s.paintedToday ?? 0;
    $('bucketFill').style.width = `${Math.min(100, (s.bucket / s.goal) * 100)}%`;
    $('bucketTxt').textContent = `${s.bucket}/${s.goal}`;
    $('mColor').textContent = `${s.tiers.color}🪙`;
    $('mPremium').textContent = `${s.tiers.premium}🪙`;
    $('mPopart').textContent = `${s.tiers.popart}🪙`;
    if (s.color) setPaint(s.color, s.colorHex);
    renderQueue(s.queue || []);
    renderJar(s.session);
    if (s.current) $('stoolBar').innerHTML = LOW(s.current.job.tier) ? progressBar(s.current.progress) : '';
    renderFollower(s.latestFollower);
    // Overlay-ul a fost deschis în mijlocul unei picturi: continuăm de unde a rămas.
    if (s.current && s.current.job.id !== job?.id) startPaint(s.current.job, s.current.durationMs, s.current.elapsedMs);
    if (!s.current && job && !job.done) paintDone(job.id, true);
    // nume pe pereți (miniaturile vin separat)
    const ids = [...(s.wall || []).map((w) => w.id), s.master?.id].join(',');
    if (ids !== [...wallItems.map((w) => w.id), masterItem?.id].join(',')) {
      const byId = new Map([...wallItems, masterItem].filter(Boolean).map((w) => [w.id, w]));
      const keep = (w) => (w ? { ...w, thumb: byId.get(w.id)?.thumb || null } : null);
      renderWall((s.wall || []).map(keep), keep(s.master));
    }
  }

  function setPaint(color, hex) {
    paintColor = color;
    paintHex = hex === 'rainbow' || !hex ? '#ff5fb7' : hex;
    $('brushTip').setAttribute('fill', paintHex);
    $('paletteMix').setAttribute('fill', paintHex);
    document.documentElement.style.setProperty('--paint', paintHex);
  }

  // ── Coada (oamenii care așteaptă cu poza lor) ──
  const qEls = new Map();
  const MAX_VISIBLE = 6;
  const Q0 = 150; // primul loc e scăunelul de lângă șevalet
  function renderQueue(queue) {
    $('qCount').textContent = queue.length ? `· ${queue.length}` : '';
    const box = $('qPeople');
    const visible = queue.slice(0, MAX_VISIBLE);
    const keep = new Set(visible.map((j) => j.id));
    for (const [id, el] of qEls) {
      if (!keep.has(id)) {
        qEls.delete(id);
        el.classList.add('leaving', 'walk');
        setTimeout(() => el.remove(), 700);
      }
    }
    visible.forEach((j, i) => {
      let el = qEls.get(j.id);
      const left = Q0 + i * 128;
      if (!el) {
        el = document.createElement('div');
        el.style.left = '1100px';
        box.appendChild(el);
        qEls.set(j.id, el);
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.left = `${left}px`; }));
        walk(el);
      } else if (el.style.left !== `${left}px`) {
        el.style.left = `${left}px`;
        walk(el);
      }
      el.className = `qp t-${j.tier}${i === 0 ? ' first' : ''}${el.classList.contains('walk') ? ' walk' : ''}`;
      const icon = TIER_ICON[j.tier] || '✏️';
      const pr = LOW(j.tier) ? j.progress : null;
      const sig = `${j.person.avatar}|${j.person.name}|${j.tier}|${pr?.n}`;
      if (el.dataset.sig !== sig) {
        el.dataset.sig = sig;
        el.innerHTML = `<div class="hd">${avatarHtml(j.person)}</div><div class="tor">${j.free ? '🪣' : icon}</div><div class="lg"><i></i><i></i></div><div class="nm">${esc(j.person.name)}</div>${progressBar(pr)}`;
      }
    });
    let more = box.querySelector('.qp.more');
    if (queue.length > MAX_VISIBLE) {
      if (!more) {
        more = document.createElement('div');
        more.className = 'qp more';
        more.style.left = `${Q0 + MAX_VISIBLE * 128}px`;
        box.appendChild(more);
      }
      more.innerHTML = `<div class="hd">+${queue.length - MAX_VISIBLE}</div><div class="tor">⏳</div><div class="lg"><i></i><i></i></div><div class="nm">more</div>`;
    } else more?.remove();
  }
  function walk(el) {
    el.classList.add('walk');
    clearTimeout(el._walk);
    el._walk = setTimeout(() => el.classList.remove('walk'), 750);
  }

  // ── Borcanul cu gifturi + ultimul follower ──
  const GIFT_ICON = [[/rose/i, '🌹'], [/heart/i, '❤️'], [/do(ugh)?nut/i, '🍩'], [/ice ?cream/i, '🍦'], [/^gg$/i, '🎮'], [/tiktok/i, '🎵'],
    [/perfume/i, '🧴'], [/corgi|dog/i, '🐶'], [/money/i, '💸'], [/galaxy/i, '🌌'], [/lion/i, '🦁'], [/universe|planet/i, '🪐'],
    [/star/i, '⭐'], [/crown/i, '👑'], [/splash/i, '🎨'], [/sun/i, '🌞'], [/flower|bouquet/i, '💐'], [/cake/i, '🎂']];
  const giftIcon = (g) => (GIFT_ICON.find(([re]) => re.test(g)) || [null, '🎁'])[1];
  let jarSeen = -1;
  function renderJar(sess) {
    if (!sess) return;
    $('jarCoins').textContent = sess.coins.toLocaleString('en-US');
    const items = sess.jar || [];
    const box = $('jarItems');
    const total = sess.jarCount || 0;
    const fresh = jarSeen < 0 || total < jarSeen ? items.length : Math.min(items.length, total - jarSeen);
    if (jarSeen < 0 || total < jarSeen) box.innerHTML = '';
    items.slice(items.length - fresh).forEach((g) => {
      const sp = document.createElement('span');
      sp.textContent = giftIcon(g);
      sp.style.setProperty('--r', `${Math.round(rnd(-35, 35))}deg`);
      if (jarSeen >= 0) sp.className = 'new';
      box.appendChild(sp);
    });
    if (fresh && jarSeen >= 0) { $('jar').classList.remove('bump'); void $('jar').offsetWidth; $('jar').classList.add('bump'); }
    while (box.children.length > 90) box.firstChild.remove();
    jarSeen = total;
    const top = sess.top;
    $('jarTop').classList.toggle('hidden', !top);
    if (top) $('jarTop').innerHTML = `👑 ${avatarHtml(top.person)}<span>${esc(top.person.name)}</span> ${top.coins}`;
  }
  let followerId = null;
  function renderFollower(p) {
    $('follower').classList.toggle('hidden', !p);
    if (!p || p.id === followerId) return;
    followerId = p.id;
    $('followerAv').innerHTML = avatarHtml(p);
    $('followerName').textContent = p.name;
    $('follower').classList.remove('pop'); void $('follower').offsetWidth; $('follower').classList.add('pop');
  }

  // ── Wall of Fame (+ „Masterpiece of the day”, rama mare din mijloc) ──
  let masterItem = null;
  function frameHtml(w, cls) {
    return `<div class="wf ${cls}" data-id="${esc(w.id)}"><div class="fr">${w.thumb ? `<img src="${w.thumb}" alt="">` : '<canvas width="200" height="200"></canvas>'}</div><span class="nm">${esc(w.name)}</span></div>`;
  }
  function renderWall(items, master = masterItem) {
    wallItems = items.slice(0, 6);
    masterItem = master || null;
    const box = $('wallFrames');
    const slots = masterItem ? 4 : 6; // rama mare ocupă locul a două rame mici
    const small = [];
    for (let i = 0; i < slots; i += 1) {
      const w = wallItems[i];
      small.push(w ? frameHtml(w, isTop(w.tier) ? 'legend' : '') : '<div class="wf empty"><div class="fr">🖼️</div><span class="nm">&nbsp;</span></div>');
    }
    if (masterItem) small.splice(Math.floor(slots / 2), 0, frameHtml(masterItem, 'master legend'));
    box.innerHTML = small.join('');
    // Fără miniatură salvată: o pictăm repede din poza de profil.
    [...wallItems.slice(0, slots), masterItem].filter(Boolean).forEach((w) => {
      if (w.thumb) return;
      const c = box.querySelector(`.wf[data-id="${CSS.escape(w.id)}"] canvas`);
      if (c) quickPortrait(c, w).catch(() => {});
    });
  }

  // ── Pictura ──
  let job = null;
  let raf = 0;
  let idleTimer = 0;
  let idleLoop = 0;
  const brush = $('brush');

  let boardGen = 0; // crește la fiecare pânză nouă: sunetele vechi programate nu mai pornesc
  function clearBoard(mode) {
    boardGen += 1;
    cancelAnimationFrame(raf);
    clearTimeout(idleTimer);
    clearInterval(idleLoop);
    idleLoop = 0;
    actx.save();
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.clearRect(0, 0, W, W);
    actx.restore();
    doodle.innerHTML = '';
    board.className = `board mode-${mode}`;
    $('plate').classList.add('hidden');
    brush.classList.add('hidden');
  }

  function startPaint(j, durationMs, elapsedMs = 0) {
    stopIdle();
    job = { ...j, done: false, t0: performance.now() - elapsedMs, dur: durationMs };
    clearBoard(j.tier);
    setPaint(lastState?.color || paintColor, lastState?.colorHex || paintHex);
    $('sitter').classList.remove('hidden');
    $('sitterImg').src = j.person.avatar || `data:image/svg+xml,${encodeURIComponent(fallbackSvg(j.person.name))}`;
    $('sitterName').textContent = j.person.name;
    $('stool').classList.remove('hidden');
    $('stoolHead').innerHTML = avatarHtml(j.person);
    $('stoolName').textContent = j.person.name;
    $('stoolBar').innerHTML = LOW(j.tier) ? progressBar(lastState?.current?.progress) : '';
    cat.classList.add('painting');
    if (j.tier === 'popart' || j.tier === 'premium') {
      catWrap.classList.remove('hype');
      void catWrap.offsetWidth;
      catWrap.classList.add('hype');
      if (j.tier === 'popart') { SFX.legend(); confetti(60); } else SFX.upgrade();
    }
    const fn = { sketch: paintPencil, color: paintPortrait, premium: paintPortrait, popart: paintPopArt }[j.tier] || paintPencil;
    fn(job).catch((err) => console.error(err));
  }

  function paintDone(jobId, skipped) {
    if (!job || job.id !== jobId) return;
    job.done = true;
    cancelAnimationFrame(raf);
    cat.classList.remove('painting', 'spray');
    brush.classList.add('hidden');
    $('sitter').classList.add('hidden');
    setTimeout(() => { if (!job || job.done) $('stool').classList.add('hidden'); }, skipped ? 0 : 2500);
    if (skipped) { clearBoard('idle'); scheduleIdle(1500); return; }
    const j = job;
    if (j.finish) j.finish();
    board.classList.remove('flash');
    void board.offsetWidth;
    board.classList.add('flash');
    catWrap.classList.remove('proud');
    void catWrap.offsetWidth;
    catWrap.classList.add('proud');
    if (j.tier === 'premium' || j.tier === 'popart') {
      board.classList.add('framed');
      if (j.tier === 'popart') board.classList.add('legend');
      plate(j.tier === 'popart' ? `🏆 MASTERPIECE OF THE DAY · ${j.person.name}` : `Portrait of ${j.person.name}`);
      j.tier === 'popart' ? (SFX.legend(), confetti(120)) : (SFX.fanfare(), confetti(40));
      sendThumb(j);
    } else if (j.tier === 'color') {
      board.classList.add('framed', 'wood');
      plate(`${j.person.name} 🎨`);
      SFX.ding();
    } else {
      plate(j.free ? `free sketch · ${j.person.name}` : `${j.person.name} ✏️`, true);
      SFX.ding();
    }
    scheduleIdle(j.tier === 'sketch' ? 4500 : 7000);
  }

  function plate(text, soft = false) {
    const p = $('plate');
    p.textContent = text;
    p.className = `plate${soft ? ' soft' : ''}`;
  }

  function sendThumb(j) {
    if (PREVIEW) return;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 220;
      c.getContext('2d').drawImage(art, 0, 0, 220, 220);
      const url = c.toDataURL('image/jpeg', 0.82);
      send({ type: 'thumb', jobId: j.id, dataUrl: url });
      const w = wallItems.find((x) => x.id === j.id) || (masterItem?.id === j.id ? masterItem : null);
      if (w) { w.thumb = url; renderWall(wallItems, masterItem); }
    } catch (err) { console.warn('thumb', err); }
  }

  // progres (0..1) cu timp scurs real
  const progress = (j) => Math.min(1, (performance.now() - j.t0) / j.dur);
  const alive = (j) => Boolean(j) && job === j && !j.done;
  function moveBrush(x, y) { // x,y în coordonate 0..600 (viewBox)
    brush.classList.remove('hidden');
    brush.style.transform = `translate(${(x / 600) * 500}px, ${(y / 600) * 500}px)`;
  }

  // ---------- SCHIȚA (1 monedă): desenează giftul ----------
  const DOODLES = {
    rose: (c) => [
      { d: 'M300 330 C 292 400 308 450 300 530', stroke: '#2a8a3a', w: 12 },
      { d: 'M300 430 C 250 398 218 420 206 442 C 248 458 280 452 300 430 Z', fill: '#3cc25a' },
      { d: 'M302 470 C 352 440 382 455 394 470 C 356 492 324 490 302 470 Z', fill: '#3cc25a' },
      { d: 'M300 332 C 218 332 196 250 238 198 C 258 172 290 168 300 186 C 310 168 346 170 364 198 C 404 250 382 332 300 332 Z', fill: c || '#ff3b4e' },
      { d: 'M300 292 C 268 292 260 254 284 238 C 306 226 332 244 324 268 C 318 286 294 284 292 268 C 290 258 302 252 310 260', stroke: '#8f0f1f', w: 7 },
      { d: 'M242 214 C 258 252 280 268 300 272 M358 214 C 342 252 320 268 300 272', stroke: '#8f0f1f', w: 6 },
    ],
    heart: (c) => [
      { d: 'M300 500 C 118 380 118 196 228 188 C 270 185 295 214 300 240 C 305 214 330 185 372 188 C 482 196 482 380 300 500 Z', fill: c || '#ff3b6b' },
      { d: 'M200 250 C 205 225 225 215 245 222', stroke: '#fff', w: 14 },
    ],
    star: (c) => [{ d: starPath(300, 300, 200, 85, 5), fill: c || '#ffd21f' }, { d: 'M300 230 l0 0', stroke: '#fff', w: 20 }],
    crown: (c) => [
      { d: 'M170 420 L150 220 L240 320 L300 170 L360 320 L450 220 L430 420 Z', fill: c || '#f2b632' },
      { d: 'M165 420 H435 V470 H165 Z', fill: '#d99a1e' },
      { d: 'M150 220 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M300 170 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M450 220 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0', fill: '#ff3b4e' },
      { d: 'M230 445 m-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M300 445 m-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M370 445 m-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0', fill: '#2f7bff' },
    ],
    donut: (c) => [
      { d: 'M300 140 a160 160 0 1 0 0.1 0 Z M300 250 a50 50 0 1 1 -0.1 0 Z', fill: '#d9954a' },
      { d: 'M300 158 C 380 150 450 210 452 280 C 455 330 420 330 410 360 C 395 400 350 380 330 420 C 300 450 260 410 230 420 C 190 430 160 390 165 350 C 140 330 145 260 175 220 C 205 180 250 160 300 158 Z M300 250 a50 50 0 1 1 -0.1 0 Z', fill: c || '#ff7ac0' },
      { d: 'M230 220 l20 -12 M360 210 l14 18 M410 290 l-20 10 M200 320 l18 10 M300 390 l-6 22 M380 360 l18 -8 M260 190 l22 4', stroke: '#fff7a8', w: 10 },
    ],
    icecream: (c) => [
      { d: 'M220 300 L300 520 L380 300 Z', fill: '#e0a45a' },
      { d: 'M240 330 L330 450 M280 310 L355 400 M360 330 L270 450 M320 310 L245 400', stroke: '#b0742f', w: 5 },
      { d: 'M210 300 C 180 300 175 240 215 230 C 210 170 290 150 300 190 C 315 150 395 170 385 230 C 425 240 420 300 390 300 Z', fill: c || '#ffb3d1' },
      { d: 'M300 160 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0', fill: '#ff2a4a' },
      { d: 'M300 142 C 305 120 318 110 330 106', stroke: '#2a8a3a', w: 5 },
    ],
    note: (c) => [
      { d: 'M250 430 m-60 0 a60 46 -20 1 0 120 0 a60 46 -20 1 0 -120 0', fill: c || '#25f4ee' },
      { d: 'M300 420 V160 C 340 200 400 210 420 270', stroke: '#111', w: 22 },
      { d: 'M262 438 m-60 0 a60 46 -20 1 0 120 0 a60 46 -20 1 0 -120 0', fill: '#fe2c55', op: 0.75 },
    ],
    sun: (c) => [
      { d: 'M300 190 a110 110 0 1 0 0.1 0 Z', fill: c || '#ffd21f' },
      { d: rays(300, 300, 140, 210, 12), stroke: c || '#ff8a1f', w: 14 },
      { d: 'M262 290 l0 0 M338 290 l0 0', stroke: '#2b1a12', w: 22 },
      { d: 'M255 335 C 280 365 320 365 345 335', stroke: '#2b1a12', w: 9 },
    ],
    flower: (c) => [
      { d: 'M300 330 C 300 420 290 470 300 530', stroke: '#2a8a3a', w: 12 },
      ...[0, 60, 120, 180, 240, 300].map((a) => ({ d: petal(300, 250, a), fill: c || pick(RAINBOW) })),
      { d: 'M300 210 a40 40 0 1 0 0.1 0 Z', fill: '#ffd21f' },
    ],
    rainbow: () => [
      ...['#ff3b4e', '#ff8a1f', '#ffd21f', '#2fd36a', '#2f7bff', '#9b4dff'].map((col, i) => ({ d: `M${110 + i * 28} 420 A${190 - i * 28} ${190 - i * 28} 0 0 1 ${490 - i * 28} 420`, stroke: col, w: 26 })),
      { d: 'M80 430 C 80 390 140 380 150 410 C 170 380 220 400 210 435 Z M390 430 C 390 390 450 380 460 410 C 480 380 530 400 520 435 Z', fill: '#ffffff' },
    ],
    gg: (c) => [{ text: 'GG', size: 260, fill: c || '#2f7bff' }, { d: starPath(470, 180, 50, 22, 5), fill: '#ffd21f' }],
    splat: (c) => [{ d: blobPath(300, 290, 170, 14), fill: c || pick(RAINBOW) }, { d: starPath(300, 290, 90, 40, 5), fill: '#fff' }],
  };
  function svgEl(tag, attrs, parent = doodle) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, v);
    parent.appendChild(el);
    return el;
  }

  /** Desenează o listă de forme „de mână”: întâi conturul, apoi culoarea. */
  function drawShapes(shapes, parent, { start = 0, span = 3000, wobble = true } = {}) {
    const g = svgEl('g', { class: 'shapes' }, parent);
    const n = shapes.length;
    const gen = boardGen;
    shapes.forEach((s, i) => {
      const delay = start + (span * 0.65 * i) / n;
      const dur = Math.max(300, (span * 0.65) / n + 250);
      let el;
      if (s.text) {
        el = svgEl('text', { x: 300, y: 300 + s.size * 0.35, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': s.size,
          fill: s.fill, 'fill-opacity': 0, stroke: '#2b1a12', 'stroke-width': 8, 'stroke-dasharray': 1600, 'stroke-dashoffset': 1600, 'paint-order': 'stroke' }, g);
        el.textContent = s.text;
      } else {
        el = svgEl('path', { d: s.d, fill: s.fill || 'none', 'fill-opacity': 0, stroke: s.stroke || '#2b1a12', 'stroke-width': s.w || 7,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1, opacity: s.op ?? 1 }, g);
        if (wobble) el.setAttribute('transform', `rotate(${rnd(-1.5, 1.5)} 300 300)`);
      }
      el.style.transition = `stroke-dashoffset ${dur}ms ease-in-out ${delay}ms, fill-opacity 500ms ease ${start + span * 0.7 + i * 60}ms`;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.setAttribute('stroke-dashoffset', 0);
        if (s.fill) el.setAttribute('fill-opacity', 1);
      }));
      setTimeout(() => { if (gen === boardGen) SFX.swish(); }, delay);
    });
    return g;
  }

  // ---------- PORTRETELE: poza de profil (creion, color, premium, pop art) ----------
  function loadImage(src, timeout = 6000) {
    return new Promise((resolve, reject) => {
      if (!src) { reject(new Error('fără poză')); return; }
      const img = new Image();
      const t = setTimeout(() => reject(new Error('timeout')), timeout);
      img.onload = () => { clearTimeout(t); resolve(img); };
      img.onerror = () => { clearTimeout(t); reject(new Error('eroare')); };
      img.src = src;
    });
  }

  function fallbackSvg(name) {
    const h = hueOf(name);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><radialGradient id="a" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="hsl(${h} 90% 75%)"/><stop offset="1" stop-color="hsl(${(h + 60) % 360} 80% 45%)"/></radialGradient></defs><rect width="256" height="256" fill="url(#a)"/><circle cx="200" cy="60" r="50" fill="#fff" opacity=".25"/><text x="128" y="170" text-anchor="middle" font-family="Fredoka, Arial" font-weight="700" font-size="140" fill="#fff" stroke="#2b1a12" stroke-width="6" paint-order="stroke">${initial(name)}</text></svg>`;
  }

  async function sourceFor(person) {
    try { return await loadImage(person.avatar); } catch { /* fără poză sau a expirat */ }
    return loadImage(`data:image/svg+xml,${encodeURIComponent(fallbackSvg(person.name))}`);
  }

  function drawCover(ctx, img, size) {
    const s = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - s) / 2;
    const sy = ((img.naturalHeight || img.height) - s) / 2;
    ctx.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  }

  /** Construiește tușele de pensulă din poză: întâi pete mari, apoi mijlocii, apoi detalii pe contururi. */
  function buildStrokes(img, out, quality = 1) {
    const N = 160;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    drawCover(x, img, N);
    const d = x.getImageData(0, 0, N, N).data;
    const L = new Float32Array(N * N);
    let ar = 0; let ag = 0; let ab = 0;
    for (let i = 0; i < N * N; i += 1) {
      L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      ar += d[i * 4]; ag += d[i * 4 + 1]; ab += d[i * 4 + 2];
    }
    const avg = [ar / (N * N), ag / (N * N), ab / (N * N)];
    const sc = out / N;
    const grad = (px, py) => {
      const xi = Math.max(1, Math.min(N - 2, px | 0));
      const yi = Math.max(1, Math.min(N - 2, py | 0));
      const gx = L[yi * N + xi + 1] - L[yi * N + xi - 1];
      const gy = L[(yi + 1) * N + xi] - L[(yi - 1) * N + xi];
      return [gx, gy, Math.hypot(gx, gy)];
    };
    const color = (px, py, jitter) => {
      const i = ((py | 0) * N + (px | 0)) * 4;
      let r = d[i]; let g = d[i + 1]; let b = d[i + 2];
      // „cel mai frumos”: puțin mai multă saturație și lumină caldă
      const m = (r + g + b) / 3;
      r = m + (r - m) * 1.28 + 6; g = m + (g - m) * 1.28 + 3; b = m + (b - m) * 1.28;
      r += rnd(-jitter, jitter); g += rnd(-jitter, jitter); b += rnd(-jitter, jitter);
      const cl = (v) => Math.max(0, Math.min(255, v | 0));
      return `rgb(${cl(r)},${cl(g)},${cl(b)})`;
    };
    const layers = [
      { n: 240 * quality, w: [48, 78], len: [50, 110], a: 0.6, jitter: 14, edge: 0 },
      { n: 1000 * quality, w: [18, 28], len: [26, 52], a: 0.75, jitter: 10, edge: 0.3 },
      { n: 2300 * quality, w: [6, 10], len: [10, 22], a: 0.85, jitter: 6, edge: 0.8 },
    ];
    const strokes = [];
    for (const ly of layers) {
      for (let k = 0; k < ly.n; k += 1) {
        let px = rnd(0, N - 1); let py = rnd(0, N - 1); let g = grad(px, py);
        if (ly.edge && Math.random() < ly.edge) {
          for (let t = 0; t < 3; t += 1) { // căutăm un contur (ochi, gură, păr)
            const qx = rnd(0, N - 1); const qy = rnd(0, N - 1); const q = grad(qx, qy);
            if (q[2] > g[2]) { px = qx; py = qy; g = q; }
          }
        }
        const ang = g[2] > 8 ? Math.atan2(g[1], g[0]) + Math.PI / 2 : Math.sin(px * 0.05) + Math.cos(py * 0.04) + rnd(-0.3, 0.3);
        strokes.push({ x: px * sc, y: py * sc, a: ang, len: rnd(...ly.len) * (out / 720), w: rnd(...ly.w) * (out / 720), c: color(px, py, ly.jitter), al: ly.a, bend: rnd(-6, 6) });
      }
    }
    return { strokes, avg: `rgb(${avg.map((v) => v | 0).join(',')})` };
  }

  function drawStroke(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.globalAlpha = s.al;
    ctx.strokeStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s.len / 2, 0);
    ctx.quadraticCurveTo(0, s.bend, s.len / 2, 0);
    ctx.stroke();
    // urma perilor pensulei
    ctx.globalAlpha = s.al * 0.25;
    ctx.lineWidth = Math.max(1, s.w * 0.18);
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.beginPath();
    ctx.moveTo(-s.len / 2, s.w * 0.22);
    ctx.quadraticCurveTo(0, s.bend + s.w * 0.22, s.len / 2, s.w * 0.22);
    ctx.stroke();
    ctx.restore();
  }

  function canvasTexture(ctx, size) {
    ctx.save();
    ctx.globalAlpha = 0.06;
    for (let y = 0; y < size; y += 4) { ctx.fillStyle = y % 8 ? '#000' : '#fff'; ctx.fillRect(0, y, size, 1); }
    for (let x = 0; x < size; x += 4) { ctx.fillStyle = x % 8 ? '#000' : '#fff'; ctx.fillRect(x, 0, 1, size); }
    ctx.restore();
  }

  function finishTouches(ctx, img, size, glaze) {
    // glazura: poza reală, transparentă, peste tușe → se recunoaște omul, dar arată pictat
    ctx.save();
    ctx.globalAlpha = glaze;
    ctx.filter = 'saturate(1.25) contrast(1.06) brightness(1.04)';
    const s = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    ctx.drawImage(img, ((img.naturalWidth || img.width) - s) / 2, ((img.naturalHeight || img.height) - s) / 2, s, s, 0, 0, size, size);
    ctx.restore();
  }

  function vignette(ctx, size) {
    const g = ctx.createRadialGradient(size / 2, size * 0.45, size * 0.3, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, 'rgba(255,240,200,0)');
    g.addColorStop(1, 'rgba(60,30,10,.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  async function paintPortrait(j) {
    const img = await sourceFor(j.person);
    if (!alive(j)) return;
    const q = j.tier === 'color' ? 0.6 : 1; // color: mai puține tușe, mai repede; premium: toate detaliile
    let built;
    try { built = buildStrokes(img, W, q); } catch {
      built = buildStrokes(await loadImage(`data:image/svg+xml,${encodeURIComponent(fallbackSvg(j.person.name))}`), W, q);
    }
    const { strokes, avg } = built;
    const buffer = document.createElement('canvas');
    buffer.width = buffer.height = W;
    const bctx = buffer.getContext('2d');
    bctx.fillStyle = avg;
    bctx.fillRect(0, 0, W, W);
    canvasTexture(bctx, W);
    actx.drawImage(buffer, 0, 0);
    const strokeEnd = 0.8;
    const glazeEnd = 0.93;
    let drawn = 0;
    let lastSwish = 0;
    const loop = () => {
      if (!alive(j)) return;
      const p = progress(j);
      const ps = Math.min(1, p / strokeEnd);
      const target = Math.floor(strokes.length * (1 - (1 - ps) ** 1.6));
      while (drawn < target) drawStroke(bctx, strokes[drawn++]);
      if (p <= strokeEnd) {
        actx.drawImage(buffer, 0, 0);
        const s = strokes[Math.max(0, drawn - 1)];
        if (s) moveBrush((s.x / W) * 600, (s.y / W) * 600);
        if (performance.now() - lastSwish > 650) { lastSwish = performance.now(); SFX.swish(); }
      } else {
        brush.classList.add('hidden');
        const pg = Math.min(1, (p - strokeEnd) / (glazeEnd - strokeEnd));
        actx.drawImage(buffer, 0, 0);
        finishTouches(actx, img, W, 0.45 * pg);
        if (pg >= 1) { vignette(actx, W); return; }
      }
      raf = requestAnimationFrame(loop);
    };
    j.finish = () => { // dacă serverul termină mai devreme, completăm pictura instant
      while (drawn < strokes.length) drawStroke(bctx, strokes[drawn++]);
      actx.drawImage(buffer, 0, 0);
      finishTouches(actx, img, W, 0.45);
      vignette(actx, W);
    };
    loop();
  }

  /** Animație comună: desenează tușele pe un buffer, apoi „glazura” finală. */
  function animate(j, { buffer, strokes, draw, glaze, strokeEnd = 0.8, glazeEnd = 0.93, sfx = SFX.swish }) {
    const bctx = buffer.getContext('2d');
    let drawn = 0;
    let lastSfx = 0;
    const loop = () => {
      if (!alive(j)) return;
      const p = progress(j);
      const ps = Math.min(1, p / strokeEnd);
      const target = Math.floor(strokes.length * (1 - (1 - ps) ** 1.6));
      while (drawn < target) draw(bctx, strokes[drawn++]);
      actx.drawImage(buffer, 0, 0);
      if (p <= strokeEnd) {
        const st = strokes[Math.max(0, drawn - 1)];
        if (st) moveBrush((st.x / W) * 600, (st.y / W) * 600);
        if (performance.now() - lastSfx > 650) { lastSfx = performance.now(); sfx(); }
      } else {
        brush.classList.add('hidden');
        const pg = Math.min(1, (p - strokeEnd) / (glazeEnd - strokeEnd));
        glaze(actx, pg);
        if (pg >= 1) return;
      }
      raf = requestAnimationFrame(loop);
    };
    j.finish = () => {
      while (drawn < strokes.length) draw(bctx, strokes[drawn++]);
      actx.drawImage(buffer, 0, 0);
      glaze(actx, 1);
    };
    loop();
  }

  function luminance(img, N) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    drawCover(x, img, N);
    const d = x.getImageData(0, 0, N, N).data;
    const L = new Float32Array(N * N);
    for (let i = 0; i < N * N; i += 1) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return L;
  }

  // ✏️ 1 monedă: schiță în creion, alb-negru (hașuri pe zonele întunecate + contururi)
  function buildPencil(img, out) {
    const N = 160;
    const L = luminance(img, N);
    const sc = out / N;
    const at = (x, y) => L[Math.max(0, Math.min(N - 1, y | 0)) * N + Math.max(0, Math.min(N - 1, x | 0))];
    const strokes = [];
    const hatch = (n, angle, minDark, alpha) => {
      for (let k = 0; k < n; k += 1) {
        const x = rnd(0, N - 1); const y = rnd(0, N - 1);
        const dark = 1 - at(x, y) / 255;
        if (dark < minDark || Math.random() > dark ** 1.2) continue;
        strokes.push({ x: x * sc, y: y * sc, a: angle + rnd(-0.12, 0.12), len: rnd(14, 30) * (out / 720), w: rnd(1.2, 2.2) * (out / 720), al: alpha * (0.4 + dark), c: '#2a2a33' });
      }
    };
    hatch(4200, -Math.PI / 4, 0.18, 0.24);
    hatch(2400, Math.PI / 4, 0.55, 0.24);
    for (let k = 0; k < 2600; k += 1) { // contururi: ochi, gură, păr
      const x = rnd(1, N - 2); const y = rnd(1, N - 2);
      const gx = at(x + 1, y) - at(x - 1, y); const gy = at(x, y + 1) - at(x, y - 1);
      const g = Math.hypot(gx, gy);
      if (g < 22) continue;
      strokes.push({ x: x * sc, y: y * sc, a: Math.atan2(gy, gx) + Math.PI / 2, len: rnd(8, 16) * (out / 720), w: rnd(1.6, 2.8) * (out / 720), al: Math.min(0.85, g / 90), c: '#16161c' });
    }
    // în ordinea în care desenează un om: întâi contururile, apoi umbrele
    strokes.sort((a, b) => (b.c === '#16161c') - (a.c === '#16161c') || Math.random() - 0.5);
    return strokes;
  }
  function drawLine(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.globalAlpha = s.al;
    ctx.strokeStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s.len / 2, 0);
    ctx.lineTo(s.len / 2, 0);
    ctx.stroke();
    ctx.restore();
  }
  function paperTexture(ctx, size) {
    ctx.fillStyle = '#fbf8f0';
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    for (let i = 0; i < 1400; i += 1) {
      ctx.globalAlpha = rnd(0.02, 0.06);
      ctx.fillStyle = Math.random() < 0.5 ? '#c9b99a' : '#ffffff';
      ctx.fillRect(rnd(0, size), rnd(0, size), rnd(1, 3), rnd(1, 3));
    }
    ctx.restore();
  }
  function pencilGlaze(ctx, img, size, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = 'grayscale(1) contrast(1.35) brightness(1.12)';
    const s = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    ctx.drawImage(img, ((img.naturalWidth || img.width) - s) / 2, ((img.naturalHeight || img.height) - s) / 2, s, s, 0, 0, size, size);
    ctx.restore();
  }

  async function paintPencil(j) {
    const img = await sourceFor(j.person);
    if (!alive(j)) return;
    let strokes;
    try { strokes = buildPencil(img, W); } catch { strokes = buildPencil(await loadImage(`data:image/svg+xml,${encodeURIComponent(fallbackSvg(j.person.name))}`), W); }
    const buffer = document.createElement('canvas');
    buffer.width = buffer.height = W;
    paperTexture(buffer.getContext('2d'), W);
    actx.drawImage(buffer, 0, 0);
    animate(j, {
      buffer, strokes, draw: drawLine, strokeEnd: 0.78, glazeEnd: 0.9,
      sfx: () => noise(0.18, { type: 'highpass', freq: 5000, gain: 0.03, attack: 0.03 }),
      glaze: (ctx, pg) => {
        pencilGlaze(ctx, img, W, 0.42 * pg);
        if (pg >= 1) { // semnătura
          ctx.save();
          ctx.font = '34px "Permanent Marker", cursive';
          ctx.fillStyle = '#2a2a33';
          ctx.textAlign = 'right';
          ctx.fillText('~ Meowcasso', W - 24, 52);
          ctx.restore();
        }
      },
    });
  }

  // 🌈 299+: POP ART ×4 — poza de 4 ori, în culori neon diferite
  const POP = [
    ['#2b0b3f', '#ff4fa3', '#ffe14d'],
    ['#14213d', '#ff7a1a', '#7cf7ff'],
    ['#1b1b1b', '#9b4dff', '#b6ff5c'],
    ['#3a0ca3', '#1fd3a5', '#ff9de1'],
  ];
  function posterize(img, N, pal) {
    const L = luminance(img, N);
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d');
    const out = x.createImageData(N, N);
    const rgb = pal.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    for (let i = 0; i < N * N; i += 1) {
      const band = L[i] < 85 ? 0 : L[i] < 165 ? 1 : 2;
      const [r, g, b] = rgb[band];
      out.data[i * 4] = r; out.data[i * 4 + 1] = g; out.data[i * 4 + 2] = b; out.data[i * 4 + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    return c;
  }
  function halftone(ctx, x0, y0, size) {
    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#000';
    for (let y = y0 + 6; y < y0 + size; y += 12) {
      for (let x = x0 + ((y / 12) % 2 ? 6 : 0) + 6; x < x0 + size; x += 12) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  async function paintPopArt(j) {
    const img = await sourceFor(j.person);
    if (!alive(j)) return;
    const half = W / 2;
    const panels = POP.map((pal) => posterize(img, 180, pal));
    const strokes = [];
    panels.forEach((pc, k) => {
      const ox = (k % 2) * half; const oy = Math.floor(k / 2) * half;
      const b = buildStrokes(pc, half, 0.42);
      for (const st of b.strokes) { st.x += ox; st.y += oy; st.w *= 1.4; st.len *= 1.3; strokes.push(st); }
    });
    const buffer = document.createElement('canvas');
    buffer.width = buffer.height = W;
    const bctx = buffer.getContext('2d');
    POP.forEach((pal, k) => { bctx.fillStyle = pal[2]; bctx.fillRect((k % 2) * half, Math.floor(k / 2) * half, half, half); });
    actx.drawImage(buffer, 0, 0);
    animate(j, {
      buffer, strokes, draw: drawStroke, strokeEnd: 0.74, glazeEnd: 0.88,
      glaze: (ctx, pg) => {
        ctx.save();
        ctx.globalAlpha = 0.85 * pg;
        ctx.imageSmoothingEnabled = true;
        panels.forEach((pc, k) => ctx.drawImage(pc, (k % 2) * half, Math.floor(k / 2) * half, half, half));
        ctx.restore();
        if (pg >= 1) {
          panels.forEach((_, k) => halftone(ctx, (k % 2) * half, Math.floor(k / 2) * half, half));
          ctx.fillStyle = '#fff';
          ctx.fillRect(half - 5, 0, 10, W);
          ctx.fillRect(0, half - 5, W, 10);
        }
      },
    });
  }

  /** Portret rapid (fără animație) pentru ramele de pe perete. */
  async function quickPortrait(canvas, w) {
    const img = await sourceFor({ avatar: w.avatar, name: w.name });
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    let built;
    try { built = buildStrokes(img, size, 0.5); } catch { return; }
    ctx.fillStyle = built.avg;
    ctx.fillRect(0, 0, size, size);
    for (const s of built.strokes) drawStroke(ctx, s);
    finishTouches(ctx, img, size, 0.45);
    vignette(ctx, size);
  }

  // ---------- Pânza comunității (când nu e nimeni la coadă) ----------
  function scheduleIdle(ms) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(startIdle, ms);
  }
  function stopIdle() {
    clearTimeout(idleTimer);
    clearInterval(idleLoop);
    idleLoop = 0;
  }
  function startIdle() {
    if (job && !job.done) return;
    const once = () => {
      if (job && !job.done) { stopIdle(); return; }
      clearBoard('idle');
      const kinds = ['star', 'flower', 'heart', 'sun', 'rainbow', 'splat', 'crown', 'icecream', 'donut'];
      drawShapes(DOODLES[pick(kinds)](paintColor === 'rainbow' ? null : paintHex), svgEl('g', { transform: 'translate(0 -20)' }), { span: 7000 });
      plate('🎨 COMMUNITY CANVAS · type a color in chat', true);
      cat.classList.add('painting');
      setTimeout(() => { if (!job || job.done) cat.classList.remove('painting'); }, 6000);
    };
    once();
    idleLoop = setInterval(once, 15000);
  }
  scheduleIdle(1200);

  // ── Vorbirea ──
  let speakingId = null;
  let audioEl = null;
  let mouthSynth = false;
  let revealTimers = [];
  const bubble = $('bubble');
  function showBubble(text) {
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
    const words = text.split(/\s+/);
    $('bubbleText').innerHTML = words.map((w) => `<span class="w">${esc(w)}</span>`).join(' ');
    bubble.classList.remove('hidden');
    bubble.style.animation = 'none';
    void bubble.offsetWidth;
    bubble.style.animation = '';
  }
  function reveal(ms) {
    const spans = [...$('bubbleText').querySelectorAll('.w')];
    spans.forEach((s, i) => revealTimers.push(setTimeout(() => s.classList.add('on'), (ms * 0.9 * i) / spans.length)));
  }
  function speak(m) {
    stopSpeech(true);
    speakingId = m.id;
    showBubble(m.text);
    const est = Math.max(1800, (m.text.split(/\s+/).length / 2.6) * 1000);
    const done = () => finish(m.id, !PREVIEW);
    if (PREVIEW || m.muted) {
      mouthSynth = !m.muted;
      reveal(est);
      revealTimers.push(setTimeout(done, est));
      return;
    }
    if (m.audio) {
      ensureAudio();
      audioEl = new Audio(m.audio);
      if (audioCtx) {
        try { audioCtx.createMediaElementSource(audioEl).connect(analyser); } catch { /* */ }
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      }
      audioEl.onloadedmetadata = () => reveal((audioEl.duration || est / 1000) * 1000);
      audioEl.onended = done;
      audioEl.onerror = done;
      audioEl.play().catch(() => {
        $('soundBtn').classList.remove('hidden');
        mouthSynth = true;
        reveal(est);
        revealTimers.push(setTimeout(done, est));
      });
      return;
    }
    // fără voce de pe server: vocea browserului, în engleză
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(m.text);
      const vs = speechSynthesis.getVoices();
      u.voice = vs.find((v) => /en-US/i.test(v.lang) && /natural|online/i.test(v.name)) || vs.find((v) => /^en/i.test(v.lang)) || null;
      u.lang = 'en-US';
      u.pitch = 1.25;
      u.rate = 1.08;
      u.onstart = () => { mouthSynth = true; reveal(est); };
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
      revealTimers.push(setTimeout(done, est + 6000));
      return;
    }
    mouthSynth = true;
    reveal(est);
    revealTimers.push(setTimeout(done, est));
  }
  function finish(id, ack = true) {
    if (speakingId !== id) return;
    speakingId = null;
    mouthSynth = false;
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
    $('bubbleText').querySelectorAll('.w').forEach((s) => s.classList.add('on'));
    setTimeout(() => { if (!speakingId) bubble.classList.add('hidden'); }, 1400);
    if (ack) send({ type: 'done', id });
  }
  function stopSpeech(silent = false) {
    if (audioEl) { audioEl.onended = null; audioEl.onerror = null; audioEl.pause(); audioEl = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (!silent && speakingId) finish(speakingId, false);
    speakingId = null;
    mouthSynth = false;
  }

  // gura: din volumul vocii (sau sintetic, dacă nu avem audio)
  const mouth = $('mouthOpen');
  const buf = new Uint8Array(256);
  (function mouthLoop() {
    let lvl = 0;
    if (audioEl && analyser && !audioEl.paused) {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += (v - 128) ** 2;
      lvl = Math.min(1, Math.sqrt(sum / buf.length) / 30);
    } else if (mouthSynth) {
      lvl = 0.35 + 0.35 * Math.abs(Math.sin(performance.now() / 85));
    }
    mouth.style.transform = `scaleY(${lvl.toFixed(2)})`;
    cat.classList.toggle('talking', lvl > 0.08);
    requestAnimationFrame(mouthLoop);
  }());

  // ── Alerte ──
  const alertQueue = [];
  let alertBusy = false;
  function alertBanner(m) {
    alertQueue.push(m);
    if (alertQueue.length > 4) alertQueue.splice(0, alertQueue.length - 4);
    if (!alertBusy) nextAlert();
  }
  function nextAlert() {
    const m = alertQueue.shift();
    if (!m) { alertBusy = false; return; }
    alertBusy = true;
    const el = document.createElement('div');
    el.className = `alert ${m.type}`;
    el.style.animationDelay = '0s, 3.1s';
    el.innerHTML = `<div class="av">${avatarHtml(m.person)}</div><div class="tx"><span class="t1">${esc(m.text)}</span><span class="t2">${esc(m.person?.name || '')}</span></div><div class="ic">${esc(m.icon || '⭐')}</div>`;
    $('alerts').appendChild(el);
    if (m.type === 'upgrade') SFX.upgrade(); else if (m.type === 'gift') SFX.ding(); else SFX.whoosh();
    if (m.type === 'follow' || m.type === 'upgrade') confetti(30);
    setTimeout(() => { el.remove(); nextAlert(); }, 3600);
  }

  function showJoin(person) {
    const box = $('joins');
    while (box.children.length >= 1) box.firstChild.remove(); // una singură, ca să nu acopere coada
    const el = document.createElement('div');
    el.className = 'join';
    el.innerHTML = `${avatarHtml(person)}<span>👋 <b>${esc(person.name)}</b> walked in</span>`;
    box.appendChild(el);
    SFX.pop();
    setTimeout(() => el.remove(), 3800);
  }

  function toast(html) {
    const box = $('toasts');
    while (box.children.length >= 2) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = html;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
  function colorPicked(m) {
    setPaint(m.color, m.hex);
    const sw = m.hex === 'rainbow' ? 'background:conic-gradient(#ff3b4e,#ffd21f,#2fd36a,#2f7bff,#9b4dff,#ff3b4e)' : `background:${esc(m.hex)}`;
    toast(`<span class="sw" style="${sw}"></span>${esc(m.person?.name || '')} picked <b>${esc(String(m.color).toUpperCase())}</b>`);
    SFX.pop();
  }
  const comboSeen = new Map();
  // bara „15/30 → portret” (monedele adunate pe tot live-ul)
  function progressBar(pr) {
    if (!pr || !pr.goal) return '';
    const pct = Math.min(100, Math.round((pr.n / pr.goal) * 100));
    return `<div class="pb"><i style="width:${pct}%"></i><span>${pr.n}/${pr.goal} 👑</span></div>`;
  }
  function progressToast(m) {
    toast(`${avatarHtml(m.person)}<span>${esc(m.person?.name || '')}</span>${progressBar(m)}<span class="pt-lbl">→ portrait</span>`);
  }
  function comboToast(m) {
    const key = `${m.person?.id}|${m.gift}`;
    if (Date.now() - (comboSeen.get(key) || 0) < 700) return;
    comboSeen.set(key, Date.now());
    toast(`${esc(m.person?.name || '')} · ${esc(m.gift)} <b>×${Number(m.count) || 1}</b>`);
  }

  // ── Tap-tap: picături de vopsea + găleata ──
  function taps(m) {
    const n = Math.min(8, Math.ceil(m.count / 12));
    const box = $('drops');
    for (let i = 0; i < n; i += 1) {
      const d = document.createElement('div');
      d.className = 'drop';
      d.style.left = `${rnd(880, 1040)}px`;
      d.style.top = `${rnd(1250, 1420)}px`;
      d.style.background = paintColor === 'rainbow' ? pick(RAINBOW) : (Math.random() < 0.6 ? paintHex : pick(RAINBOW));
      d.style.setProperty('--dx', `${rnd(-160, 40)}px`);
      d.style.setProperty('--r', `${rnd(-90, 90)}deg`);
      d.style.animationDelay = `${i * 70}ms`;
      box.appendChild(d);
      setTimeout(() => d.remove(), 2600);
    }
    $('bucketFill').style.width = `${Math.min(100, (m.bucket / m.goal) * 100)}%`;
    $('bucketTxt').textContent = `${m.bucket}/${m.goal}`;
    document.querySelector('.bucket').classList.toggle('full', m.bucket / m.goal > 0.85);
  }

  function splash(person) {
    const box = $('splash');
    const blobs = [];
    for (let i = 0; i < 16; i += 1) {
      const x = rnd(60, 1020); const y = rnd(300, 1500); const r = rnd(80, 220);
      blobs.push(`<path class="blob" style="animation-delay:${i * 50}ms, ${3000 + i * 30}ms" d="${blobPath(x, y, r, 12)}" fill="${pick(RAINBOW)}" opacity=".92"/>`);
    }
    box.innerHTML = `<svg viewBox="0 0 1080 1920">${blobs.join('')}</svg><div class="sp-text"><b>SPLASH!</b>${person ? `<span>🏆 Tap champion: ${esc(person.name)}</span>` : ''}</div>`;
    SFX.splash();
    setTimeout(() => SFX.fanfare(), 400);
    confetti(80);
    setTimeout(() => { box.innerHTML = ''; }, 4200);
  }

  function confetti(n) {
    if (PREVIEW) n = Math.min(n, 15);
    for (let i = 0; i < n; i += 1) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = `${rnd(0, 1080)}px`;
      c.style.background = pick(RAINBOW);
      c.style.setProperty('--t', `${rnd(2.2, 4)}s`);
      c.style.setProperty('--dx', `${rnd(-200, 200)}px`);
      c.style.setProperty('--r', `${rnd(-720, 720)}deg`);
      c.style.animationDelay = `${rnd(0, 0.6)}s`;
      c.style.borderRadius = Math.random() < 0.5 ? '50%' : '3px';
      stage.appendChild(c);
      setTimeout(() => c.remove(), 5000);
    }
  }

  // ── Geometrie pentru desene ──
  function starPath(cx, cy, R, r, n) {
    let d = '';
    for (let i = 0; i < n * 2; i += 1) {
      const a = (Math.PI / n) * i - Math.PI / 2;
      const rr = i % 2 ? r : R;
      d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `;
    }
    return `${d}Z`;
  }
  function rays(cx, cy, r1, r2, n) {
    let d = '';
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n;
      d += `M${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)} L${(cx + Math.cos(a) * r2).toFixed(1)} ${(cy + Math.sin(a) * r2).toFixed(1)} `;
    }
    return d;
  }
  function petal(cx, cy, deg) {
    const a = (deg * Math.PI) / 180;
    const tip = [cx + Math.cos(a) * 130, cy + Math.sin(a) * 130];
    const l = [cx + Math.cos(a - 0.5) * 80, cy + Math.sin(a - 0.5) * 80];
    const r = [cx + Math.cos(a + 0.5) * 80, cy + Math.sin(a + 0.5) * 80];
    return `M${cx} ${cy} Q${l[0].toFixed(1)} ${l[1].toFixed(1)} ${tip[0].toFixed(1)} ${tip[1].toFixed(1)} Q${r[0].toFixed(1)} ${r[1].toFixed(1)} ${cx} ${cy} Z`;
  }
  function blobPath(cx, cy, r, n) {
    const pts = [];
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n;
      const rr = r * (i % 2 ? rnd(0.45, 0.7) : rnd(0.85, 1.25));
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} `;
    for (let i = 0; i < n; i += 1) {
      const p1 = pts[(i + 1) % n];
      const mid = [(pts[i][0] + p1[0]) / 2, (pts[i][1] + p1[1]) / 2];
      d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mid[0].toFixed(1)} ${mid[1].toFixed(1)} `;
    }
    return `${d}Z`;
  }
})();
