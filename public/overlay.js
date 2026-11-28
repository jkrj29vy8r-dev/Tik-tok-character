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
      case 'mvp': return socialAlert({ type: 'mvp', name: m.name });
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
    $('top').classList.toggle('hidden', !top.length);
    $('topList').innerHTML = top.map((t) => `<li><span>${esc(t.name)}</span><span>${fmt(t.coins)}</span></li>`).join('');
  }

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

  document.addEventListener('pointerdown', () => $('soundBtn').classList.add('hidden'));
  $('soundBtn').onclick = () => {
    ensureAudio();
    audioCtx?.resume();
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
    mouth += (target - mouth) * 0.45;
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
    const label = { follow: '🦇 a intrat în Ordin', share: '📜 a dus vestea', likes: '❤️ am ajuns la', mvp: '👑 MVP-ul bătăliei' }[m.type] || '';
    el.innerHTML = `<div class="what">${label} — <b>${esc(m.name)}</b></div>`;
    pushAlert(el, 6000);
  }
  function pushAlert(el, ms) {
    const box = $('alerts');
    box.prepend(el);
    while (box.children.length > 5) box.lastChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  let rankTimer;
  function rankCard(m) {
    $('rcKicker').textContent = m.ceremony ? 'ÎNNOBILARE' : 'RANGUL TĂU';
    $('rcName').textContent = m.name;
    $('rcRank').textContent = m.rank;
    $('rcNext').textContent = m.next ? `Încă ${fmt(m.remaining)} 🪙 până la ${m.next}` : (m.ceremony ? 'Ordinul Dragonului te salută' : 'Rangul suprem');
    const el = $('rankCard');
    el.classList.add('hidden');
    void el.offsetWidth;
    el.classList.remove('hidden');
    clearTimeout(rankTimer);
    rankTimer = setTimeout(() => el.classList.add('hidden'), 7000);
  }

  function levelUp(m) {
    const el = $('levelUp');
    $('luName').textContent = m.level;
    $('luUnlock').textContent = `Deblocat: ${m.unlock}`;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    setTimeout(() => el.classList.add('hidden'), 6000);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmt(n) {
    return Number(n || 0).toLocaleString('ro-RO');
  }
})();
