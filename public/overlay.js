// Overlay Vlad.exe — se conectează la server, animă personajul, redă vocea.
(() => {
  const params = new URLSearchParams(location.search);
  const PREVIEW = params.has('preview'); // previzualizare din panou: fără sunet, nu confirmă vorbirea
  if (params.has('transparent')) document.body.classList.add('transparent');

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const vlad = $('vlad');

  // ── Scalare 1080×1920 la orice fereastră ──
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
    ws.onmessage = (e) => handle(JSON.parse(e.data));
    ws.onclose = () => setTimeout(connect, 1500);
  }
  const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  connect();

  function handle(m) {
    switch (m.kind) {
      case 'state': return renderState(m);
      case 'speak': return speak(m);
      case 'stop': return stopSpeech();
      case 'alert': return giftAlert(m);
      case 'social': return socialAlert(m);
      case 'levelUp': return levelUp(m);
      case 'rankCard': return rankCard(m);
      case 'fx': return playFx(m.fx, m.count);
      case 'join': return showJoin(m);
      case 'throne': return coronation(m);
      case 'giftStreak': return showCombo(m);
      case 'mvp': return socialAlert({ type: 'mvp', name: m.name });
      case 'mic': micLevel = m.level; micTalking = m.talking; micAt = Date.now(); return undefined;
      case 'chat': return lookAtChat();
      case 'wakeProgress': $('wakeFill').style.width = `${Math.round(m.progress * 100)}%`; return undefined;
      default: return undefined;
    }
  }

  // ── Stare ──
  let mood = 'normal';
  function renderState(s) {
    $('energyFill').style.width = `${s.energy.toFixed(1)}%`;
    $('energyPct').textContent = `${Math.round(s.energy)}%`;
    $('moodLabel').textContent = s.moodLabel;
    if (s.mood !== mood) {
      stage.classList.remove(`mood-${mood}`);
      mood = s.mood;
      stage.classList.add(`mood-${mood}`);
      if (mood === 'sleeping') setEmotion('sleeping');
      else if (currentEmotion === 'sleeping') setEmotion('neutral');
    }
    $('coffin').classList.toggle('hidden', s.mood !== 'sleeping');
    if (s.mood !== 'sleeping') $('wakeFill').style.width = '0%';

    $('castleName').textContent = s.castle.name;
    $('castleNext').textContent = s.castle.next ? `→ ${s.castle.next} · încă ${fmt(s.castle.remaining)} 🪙` : 'nivel maxim';
    $('castleFill').style.width = `${Math.round(s.castle.progress * 100)}%`;

    const b = s.battle;
    $('battle').classList.toggle('hidden', !b);
    if (b) {
      $('scoreUs').textContent = fmt(b.myScore);
      $('scoreThem').textContent = fmt(b.theirScore);
      $('oppName').textContent = (b.opponent || 'vecinul').toUpperCase();
      const total = b.myScore + b.theirScore || 1;
      $('battleUs').style.flexGrow = Math.max(0.25, b.myScore / total) * 4;
      $('battleThem').style.flexGrow = Math.max(0.25, b.theirScore / total) * 4;
      battleEndsAt = b.endsAt;
    } else battleEndsAt = null;

    $('punishment').classList.toggle('hidden', !s.punishment);
    $('punishment').textContent = s.punishment || '';

    const top = s.top || [];
    $('top').classList.toggle('hidden', !top.length && !s.throne);
    $('king').classList.toggle('empty', !s.throne);
    $('kingName').textContent = s.throne ? s.throne.name : 'Tronul e liber…';
    $('kingCoins').textContent = s.throne ? fmt(s.throne.coins) : '';
    $('kingCoins').style.display = s.throne ? '' : 'none';
    $('topList').innerHTML = top.slice(1).map((t) => `<li><span>${esc(t.name)}</span><span>${fmt(t.coins)}</span></li>`).join('');

    const form = s.form && s.form.until > Date.now() ? s.form.type : null;
    if (form !== currentForm) {
      stage.classList.remove(`form-${currentForm}`);
      if (form) stage.classList.add(`form-${form}`);
      currentForm = form;
      $('formBanner').textContent = form === 'final_form' ? 'FORMA FINALĂ' : form === 'bat_form' ? 'CONTELE-LILIAC' : '';
      $('formBanner').classList.toggle('hidden', !form);
      clearTimeout(bannerTimer);
      if (form) bannerTimer = setTimeout(() => $('formBanner').classList.add('hidden'), 3500);
    }
  }

  let currentForm = null;
  let bannerTimer;
  let battleEndsAt = null;
  setInterval(() => {
    if (!battleEndsAt) return;
    const left = Math.max(0, Math.round((battleEndsAt - Date.now()) / 1000));
    $('battleTimer').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }, 250);

  // ── Emoții & acțiuni ──
  let currentEmotion = 'neutral';
  function setEmotion(e) {
    vlad.classList.remove(`emo-${currentEmotion}`);
    // Ochii închiși doar cât doarme cu adevărat (o replică de somn întârziată nu-i mai închide).
    if (mood === 'sleeping') currentEmotion = 'sleeping';
    else currentEmotion = e === 'sleeping' ? 'neutral' : e || 'neutral';
    vlad.classList.add(`emo-${currentEmotion}`);
  }
  let actionTimer;
  function doAction(a) {
    if (!a || a === 'none') return;
    stage.className = stage.className.replace(/\bact-\S+/g, '').trim();
    void stage.offsetWidth; // restart animație
    stage.classList.add(`act-${a}`);
    clearTimeout(actionTimer);
    actionTimer = setTimeout(() => stage.classList.remove(`act-${a}`), 2200);
  }

  // clipit
  (function blink() {
    setTimeout(() => {
      vlad.classList.add('blink');
      setTimeout(() => vlad.classList.remove('blink'), 140);
      blink();
    }, 2500 + Math.random() * 4000);
  })();

  // ── Vorbire ──
  let audioCtx;
  let analyser;
  let audioEl;
  let speakingId = null;
  let synthMouth = false;
  let revealTimer;

  function ensureAudio() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.connect(audioCtx.destination);
  }

  function speak(m) {
    stopSpeech(true);
    speakingId = m.id;
    setEmotion(m.emotion);
    doAction(m.action);
    showSubtitle(m.text);
    $('subTo').textContent = m.to || '';
    const words = m.text.split(/\s+/).length;
    const estMs = Math.max(1800, (words / 2.6) * 1000);

    if (PREVIEW || m.muted) {
      synthMouth = !m.muted;
      reveal(estMs);
      revealTimer = setTimeout(() => finish(m.id, !PREVIEW), estMs);
      return;
    }

    if (m.audio) {
      ensureAudio();
      audioEl = new Audio(m.audio);
      if (audioCtx) {
        try { audioCtx.createMediaElementSource(audioEl).connect(analyser); } catch { /* deja conectat */ }
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      }
      audioEl.onloadedmetadata = () => reveal((audioEl.duration || estMs / 1000) * 1000);
      audioEl.onended = () => finish(m.id);
      audioEl.onerror = () => finish(m.id);
      audioEl.play().catch(() => {
        $('soundBtn').classList.remove('hidden');
        synthMouth = true;
        reveal(estMs);
        revealTimer = setTimeout(() => finish(m.id), estMs);
      });
      return;
    }

    // Fără ElevenLabs: vocea browserului (Chrome o pornește doar după un click pe pagină)
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      $('soundBtn').classList.remove('hidden');
    }
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(m.text);
      const voices = speechSynthesis.getVoices();
      u.voice = voices.find((v) => v.lang?.toLowerCase().startsWith('ro')) || null;
      u.lang = 'ro-RO';
      u.pitch = mood === 'dying' ? 0.4 : 0.65;
      u.rate = mood === 'dying' ? 0.8 : 0.98;
      u.onstart = () => { synthMouth = true; reveal(estMs); };
      u.onend = () => finish(m.id);
      u.onerror = () => finish(m.id);
      speechSynthesis.speak(u);
      // unele browsere (ex. OBS) nu au voci: nu rămânem blocați
      revealTimer = setTimeout(() => finish(m.id), estMs + 6000);
      return;
    }
    synthMouth = true;
    reveal(estMs);
    revealTimer = setTimeout(() => finish(m.id), estMs);
  }

  function finish(id, ack = true) {
    if (speakingId !== id) return;
    speakingId = null;
    synthMouth = false;
    clearTimeout(revealTimer);
    document.querySelectorAll('#subText .w').forEach((w) => w.classList.add('on'));
    setTimeout(() => { if (!speakingId) $('subtitle').classList.add('hidden'); }, 1800);
    if (ack) send({ type: 'done', id });
  }

  function stopSpeech(silent) {
    if (audioEl) { audioEl.onended = null; audioEl.pause(); audioEl = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    clearTimeout(revealTimer);
    clearInterval(wordTimer);
    synthMouth = false;
    if (!silent) { speakingId = null; $('subtitle').classList.add('hidden'); }
  }

  document.addEventListener('pointerdown', () => {
    $('soundBtn').classList.add('hidden');
    ensureAudio();
    audioCtx?.resume().then(startAmbient).catch(() => {});
  });
  $('soundBtn').onclick = () => {
    ensureAudio();
    audioCtx?.resume().then(startAmbient).catch(() => {});
    $('soundBtn').classList.add('hidden');
  };

  // subtitrare cuvânt cu cuvânt
  let wordTimer;
  function showSubtitle(text) {
    $('subText').innerHTML = text.split(/\s+/).map((w) => `<span class="w">${esc(w)}</span> `).join('');
    $('subtitle').classList.remove('hidden');
  }
  function reveal(ms) {
    clearInterval(wordTimer);
    const words = [...document.querySelectorAll('#subText .w')];
    let i = 0;
    const step = Math.max(80, ms / Math.max(1, words.length));
    words[0]?.classList.add('on');
    wordTimer = setInterval(() => {
      i += 1;
      if (i >= words.length) return clearInterval(wordTimer);
      words[i].classList.add('on');
      return undefined;
    }, step);
  }

  let micLevel = 0;
  let micTalking = false;
  let micAt = 0;

  // gura: amplitudine audio sau „bla-bla” sintetic
  const buf = new Uint8Array(256);
  let mouth = 0;
  (function loop(t) {
    let target = 0;
    if (audioEl && analyser && !audioEl.paused) {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += Math.abs(buf[i] - 128);
      target = Math.min(1, (sum / buf.length) / 18);
    } else if (synthMouth) {
      target = 0.25 + 0.55 * Math.abs(Math.sin(t / 95)) * (0.6 + 0.4 * Math.sin(t / 333));
    }
    // Modul VTuber: vocea omului de la microfon mișcă gura
    if (Date.now() - micAt < 400 && micTalking) {
      target = Math.max(target, Math.min(1, 0.12 + micLevel * 1.1) * (0.75 + 0.25 * Math.sin(t / 70)));
    }
    mouth += (target - mouth) * 0.45;
    // capul „vorbește” și el puțin când gura e deschisă
    vlad.style.setProperty('--talk', (mouth * 6).toFixed(2));
    vlad.style.setProperty('--mouth', mouth.toFixed(3));
    requestAnimationFrame(loop);
  })(0);

  // ── Alerte ──
  const GIFT_ICONS = { Rose: '🌹', GG: '🧄', 'Ice Cream Cone': '🧄', TikTok: '🎵', 'Finger Heart': '🫰', Doughnut: '🍩', 'Hand Hearts': '🫶', Corgi: '🐶', 'Money Gun': '💸', Galaxy: '🌌', Lion: '🦁', Universe: '🪐' };
  function giftAlert(m) {
    const el = document.createElement('div');
    el.className = `alert ${m.tier}`;
    const icon = m.image ? `<img src="${encodeURI(m.image)}" alt="">` : `<div class="gico">${GIFT_ICONS[m.gift] || '🎁'}</div>`;
    el.innerHTML = `${icon}<div><div class="who">${esc(m.name)}</div><div class="what">${m.count > 1 ? `${m.count}× ` : ''}${esc(m.gift)} · ${fmt(m.coins)} 🪙</div></div>`;
    pushAlert(el, m.tier === 'legendary' ? 9000 : 6000);
  }
  function socialAlert(m) {
    const el = document.createElement('div');
    el.className = 'alert social';
    const label = { follow: '🦇 a intrat în Ordin', share: '📜 a dus vestea', likes: '❤️ am ajuns la', mvp: '👑 MVP-ul bătăliei', fanclub: '🐉 a depus jurământul Ordinului' }[m.type] || '';
    el.innerHTML = `<div class="what">${label} — <b>${esc(m.name)}</b></div>`;
    pushAlert(el, 6000);
  }
  function pushAlert(el, ms) {
    const box = $('alerts');
    box.prepend(el);
    while (box.children.length > 5) box.lastChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  // Anunțurile mari (nivel nou, înnobilare) vin pe rând, nu unul peste altul.
  const bigQueue = [];
  let bigBusy = false;
  function queueBig(fn, ms) {
    bigQueue.push([fn, ms]);
    if (!bigBusy) runBig();
  }
  function runBig() {
    const next = bigQueue.shift();
    if (!next) { bigBusy = false; return; }
    bigBusy = true;
    next[0]();
    setTimeout(runBig, next[1]);
  }

  let rankTimer;
  function rankCard(m) { queueBig(() => showRankCard(m), 4200); }
  function showRankCard(m) {
    $('rcKicker').textContent = m.ceremony ? 'ÎNNOBILARE' : 'RANGUL TĂU';
    $('rcName').textContent = m.name;
    $('rcRank').textContent = m.rank;
    $('rcNext').textContent = m.next ? `Încă ${fmt(m.remaining)} 🪙 până la ${m.next}` : (m.ceremony ? 'Ordinul Dragonului te salută' : 'Rangul suprem');
    const el = $('rankCard');
    el.classList.add('hidden');
    void el.offsetWidth;
    el.classList.remove('hidden');
    clearTimeout(rankTimer);
    rankTimer = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function levelUp(m) { queueBig(() => showLevelUp(m), 6200); }
  function showLevelUp(m) {
    const el = $('levelUp');
    $('luName').textContent = m.level;
    $('luUnlock').textContent = `Deblocat: ${m.unlock}`;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    setTimeout(() => el.classList.add('hidden'), 6000);
  }

  // ── Efecte: particule + sunete sintetizate (fără fișiere) ──
  const FX = {
    blood: { p: ['🩸'], mode: 'fall', n: 10, sfx: 'drip' },
    music: { p: ['🎵', '🎶'], mode: 'rise', n: 8, sfx: 'arp' },
    garlic: { p: ['🧄'], mode: 'fall', n: 14, sfx: 'boing', fog: true, shake: true },
    heart: { p: ['❤️', '💗'], mode: 'rise', n: 12, sfx: 'heartbeat' },
    dragon: { p: ['🐉'], mode: 'pop', n: 1, sfx: 'horn', flash: '#e3b456' },
    gold: { p: ['🪙', '💰'], mode: 'fall', n: 26, sfx: 'coins' },
    stars: { p: ['✨', '🌟', '⭐'], mode: 'pop', n: 18, sfx: 'chime' },
    bats: { p: ['🦇'], mode: 'fly', n: 14, sfx: 'bats' },
    lightning: { p: ['⚡'], mode: 'pop', n: 4, sfx: 'thunder', flash: '#ffffff', shake: true },
    bat_form: { p: ['🦇'], mode: 'fly', n: 30, sfx: 'thunder', flash: '#ff1e3c', shake: true },
    final_form: { p: ['🦇', '🩸', '⚡'], mode: 'fly', n: 40, sfx: 'final', flash: '#ff1e3c', shake: true },
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  function playFx(type, count = 1) {
    const f = FX[type] || FX.blood;
    const box = $('fx');
    const n = Math.min(f.n + Math.min(20, (count - 1) * 2), 50);
    for (let i = 0; i < n && box.childElementCount < 120; i++) {
      const el = document.createElement('div');
      el.className = `pt ${f.mode}`;
      el.textContent = f.p[i % f.p.length];
      el.style.fontSize = `${f.mode === 'pop' && f.n === 1 ? 360 : rnd(50, 110)}px`;
      el.style.setProperty('--x', `${rnd(40, 980)}px`);
      el.style.setProperty('--y', `${f.n === 1 ? 700 : rnd(300, 1500)}px`);
      el.style.setProperty('--dx', `${rnd(-160, 160)}px`);
      el.style.setProperty('--dy', `${rnd(-300, 300)}px`);
      el.style.setProperty('--r', `${rnd(-400, 400)}deg`);
      el.style.setProperty('--s', rnd(0.7, 1.6).toFixed(2));
      el.style.setProperty('--d', `${rnd(1.6, 3.2).toFixed(2)}s`);
      el.style.animationDelay = `${rnd(0, f.mode === 'pop' && f.n === 1 ? 0 : 0.6).toFixed(2)}s`;
      if (f.mode === 'pop' && f.n === 1) { el.style.setProperty('--x', '360px'); }
      box.appendChild(el);
      setTimeout(() => el.remove(), 4500);
    }
    if (f.fog) {
      const fog = document.createElement('div');
      fog.className = 'fog';
      box.appendChild(fog);
      setTimeout(() => fog.remove(), 2600);
    }
    if (f.flash) {
      const fl = $('fxFlash');
      fl.style.background = f.flash;
      fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    }
    if (f.shake) { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
    if (!PREVIEW) sfx(f.sfx);
  }

  function sfx(kind) {
    ensureAudio();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const ctx = audioCtx;
    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.35;
    out.connect(ctx.destination);
    const tone = (freq, start, dur, type = 'sine', vol = 0.5, endFreq) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0 + start);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + start + dur);
      g.gain.setValueAtTime(0.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(vol, t0 + start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      o.connect(g); g.connect(out); o.start(t0 + start); o.stop(t0 + start + dur + 0.05);
    };
    const noise = (start, dur, vol = 0.6, freq = 800) => {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(out); src.start(t0 + start);
    };
    switch (kind) {
      case 'drip': tone(900, 0, 0.15, 'sine', 0.4, 300); tone(700, 0.18, 0.15, 'sine', 0.3, 250); break;
      case 'arp': [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.3, 'triangle', 0.3)); break;
      case 'boing': tone(600, 0, 0.5, 'square', 0.25, 90); noise(0, 0.3, 0.3, 2000); break;
      case 'heartbeat': tone(60, 0, 0.18, 'sine', 0.9, 40); tone(55, 0.22, 0.18, 'sine', 0.7, 38); break;
      case 'horn': [110, 165, 220].forEach((f) => tone(f, 0, 1.4, 'sawtooth', 0.18)); break;
      case 'coins': for (let i = 0; i < 10; i++) tone(rnd(1800, 2800), i * 0.06, 0.12, 'square', 0.12); break;
      case 'chime': [1318, 1760, 2637].forEach((f, i) => tone(f, i * 0.1, 0.9, 'sine', 0.25)); break;
      case 'bats': for (let i = 0; i < 12; i++) tone(rnd(3500, 6000), i * 0.05, 0.04, 'sine', 0.15, rnd(2500, 4000)); break;
      case 'thunder': noise(0, 2.2, 0.9, 400); tone(45, 0, 1.6, 'sine', 0.8, 30); break;
      case 'thunderSoft': noise(0, 2.6, 0.35, 260); break;
      case 'final': noise(0, 2.8, 1, 300); [55, 82, 110, 165].forEach((f) => tone(f, 0.1, 2.6, 'sawtooth', 0.15)); break;
      default: break;
    }
  }

  // ── Tron, intrări, combo ──
  function coronation(m) {
    const k = $('king');
    k.classList.remove('coronation'); void k.offsetWidth; k.classList.add('coronation');
    $('top').classList.remove('hidden');
    $('king').classList.remove('empty');
    $('kingName').textContent = m.name;
    $('kingCoins').textContent = fmt(m.coins);
    $('kingCoins').style.display = '';
    playFx('stars');
    if (!PREVIEW) sfx('horn');
  }

  const joinQueue = [];
  let joinTimer = null;
  function showJoin(m) {
    joinQueue.push(m);
    if (joinQueue.length > 4) joinQueue.shift();
    if (!joinTimer) nextJoin();
  }
  function nextJoin() {
    const m = joinQueue.shift();
    if (!m) { joinTimer = null; return; }
    const el = document.createElement('div');
    const vip = m.rank && m.rank !== 'Muritor';
    el.className = `join${vip ? ' vip' : ''}`;
    el.innerHTML = `🦇 <b>${esc(m.name)}</b> ${vip ? `(${esc(m.rank)}) ` : ''}a intrat în castel`;
    const box = $('joins');
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 3800);
    joinTimer = setTimeout(nextJoin, 1300);
  }

  let comboTimer;
  function showCombo(m) {
    const c = $('combo');
    $('comboGift').textContent = `${m.name} · ${m.gift}`;
    $('comboGift').style.fontSize = '30px';
    $('comboCount').textContent = `×${m.count}`;
    c.classList.remove('hidden', 'pop'); void c.offsetWidth; c.classList.add('pop');
    clearTimeout(comboTimer);
    comboTimer = setTimeout(() => c.classList.add('hidden'), 2500);
    if (m.count % 5 === 0) playFx('blood', 1);
  }

  // ── VIU: privire, mimică, legănat, fundal ──────────────────
  const NO_LIFE = params.has('static');
  function setLook(x, y) {
    vlad.style.setProperty('--lx', `${x}px`);
    vlad.style.setProperty('--ly', `${y}px`);
  }
  let lookHold = 0;
  (function saccade() {
    if (!NO_LIFE && Date.now() > lookHold) {
      // privește prin cameră: mai des spre centru (spre public)
      const r = Math.random();
      if (r < 0.45) setLook(0, 0);
      else setLook(rnd(-9, 9), rnd(-5, 5));
    }
    setTimeout(saccade, rnd(900, 3200));
  })();
  function lookAtChat() {
    lookHold = Date.now() + 1400;
    setLook(-9, 6);
    pulseClass(vlad, 'nod', 700);
  }
  function pulseClass(el, cls, ms) {
    el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }
  // micro-expresii când nu vorbește
  const MICRO = ['mx-brow', 'mx-smirk', 'mx-squint', 'mx-tilt'];
  (function micro() {
    if (!NO_LIFE && !speakingId && mood !== 'sleeping') {
      const mx = MICRO[Math.floor(Math.random() * MICRO.length)];
      pulseClass(vlad, mx, 1400);
      if (Math.random() < 0.18) doAction('cape');
    }
    setTimeout(micro, rnd(3500, 8000));
  })();
  // viață pe fundal: lilieci care trec, fulgere rare
  (function ambientLife() {
    if (!NO_LIFE && mood !== 'sleeping') {
      const box = $('fx');
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const el = document.createElement('div');
        el.className = 'pt fly bg-bat';
        el.textContent = '🦇';
        el.style.fontSize = `${rnd(36, 64)}px`;
        el.style.setProperty('--y', `${rnd(250, 700)}px`);
        el.style.setProperty('--dy', `${rnd(-200, 120)}px`);
        el.style.setProperty('--s', rnd(0.6, 1).toFixed(2));
        el.style.setProperty('--d', `${rnd(4, 7).toFixed(1)}s`);
        el.style.animationDelay = `${rnd(0, 1.2).toFixed(2)}s`;
        box.appendChild(el);
        setTimeout(() => el.remove(), 9000);
      }
    }
    setTimeout(ambientLife, rnd(7000, 14000));
  })();
  (function lightning() {
    if (!NO_LIFE && mood !== 'sleeping' && !currentForm) {
      const fl = $('fxFlash');
      fl.style.background = '#cfd8ff';
      fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
      if (!PREVIEW) setTimeout(() => sfx('thunderSoft'), 400);
    }
    setTimeout(lightning, rnd(45000, 90000));
  })();

  // ── Muzică ambientală (sintetizată, în surdină; scade când vorbește cineva) ──
  let ambient = null;
  function startAmbient() {
    if (ambient || PREVIEW || params.has('nomusic') || !audioCtx || audioCtx.state !== 'running') return;
    const ctx = audioCtx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 4);
    master.connect(ctx.destination);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 3;
    const lfo = ctx.createOscillator(); const lfoG = ctx.createGain();
    lfo.frequency.value = 0.07; lfoG.gain.value = 220; lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    const pad = ctx.createGain(); pad.gain.value = 0.045;
    lp.connect(pad); pad.connect(master);
    [110, 130.81, 164.81, 220.4].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle';
      o.frequency.value = f; o.detune.value = (i - 1.5) * 6; o.connect(lp); o.start();
    });
    // cutie muzicală: note rare din La minor
    const notes = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    (function box() {
      if (!ambient) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 2.4);
      setTimeout(box, rnd(1400, 4200));
    })();
    ambient = { master };
    // atenuare când vorbește Vlad sau omul de la microfon
    setInterval(() => {
      const busy = speakingId || (Date.now() - micAt < 500 && micTalking);
      master.gain.setTargetAtTime(busy ? 0.35 : 0.9, ctx.currentTime, 0.4);
    }, 250);
  }
  // în OBS / LIVE Studio sunetul pornește fără click
  setTimeout(() => { ensureAudio(); if (audioCtx?.state === 'running') startAmbient(); }, 1500);

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmt(n) {
    return Number(n || 0).toLocaleString('ro-RO');
  }
})();
