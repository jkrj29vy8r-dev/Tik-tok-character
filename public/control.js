(() => {
  const $ = (id) => document.getElementById(id);
  const USERS = [
    { userId: 'u1', uniqueId: 'andrei_iasi99', nickname: 'Andrei' },
    { userId: 'u2', uniqueId: 'mariaa.b', nickname: 'Maria' },
    { userId: 'u3', uniqueId: 'gigel_bossu', nickname: 'Gigel Bossu' },
    { userId: 'u6', uniqueId: 'bianca.cluj', nickname: 'Bianca din Cluj' },
    { userId: 'u8', uniqueId: 'tanti_veta', nickname: 'Tanti Veta' },
  ];
  const GIFTS = [
    ['Rose', 1, '🌹'], ['TikTok', 1, '🎵'], ['GG', 1, '🧄'], ['Heart Me', 1, '💗'], ['Finger Heart', 5, '🫰'],
    ['Perfume', 20, '🧴'], ['Doughnut', 30, '🍩'], ['Hand Hearts', 100, '🫶'], ['Corgi', 299, '🐶'],
    ['Money Gun', 500, '💸'], ['Galaxy', 1000, '🌌'], ['Lion', 29999, '🦁'], ['Universe', 34999, '🪐'],
  ];

  fetch('/api/version').then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version}`; }).catch(() => {});
  $('user').innerHTML = USERS.map((u, i) => `<option value="${i}">${u.nickname}</option>`).join('');
  const user = () => USERS[Number($('user').value)];
  $('gifts').innerHTML = GIFTS.map(([n, c, i]) => `<button data-gift="${n}" data-coins="${c}">${i} ${n} <small>(${c})</small></button>`).join('');

  let ws;
  let likes = 0;
  let battle = { my: 0, their: 0 };
  const key = new URLSearchParams(location.search).get('key') || localStorageGet('castleKey') || '';

  function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch { /* ignorăm */ } }

  function connect(k) {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=control&key=${encodeURIComponent(k)}`);
    ws.onopen = () => setChip($('cConn'), true, 'conectat');
    ws.onclose = () => { setChip($('cConn'), false, 'deconectat'); setTimeout(() => connect(k), 2000); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.kind === 'auth' && !m.ok) {
        const p = prompt('Parola panoului (CONTROL_PASSWORD):');
        if (p) { localStorageSet('castleKey', p); location.reload(); }
      }
      if (m.kind === 'state') renderState(m);
      if (m.kind === 'logs') m.entries.forEach(addLog);
      if (m.kind === 'log') addLog(m.entry);
    };
  }
  connect(key);

  const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  const event = (e) => send({ type: 'event', event: e });
  const op = (action, extra = {}) => send({ type: 'operator', action, ...extra });

  function setChip(el, on, text) {
    el.className = `chip ${on ? 'on' : 'off'}`;
    if (text) el.textContent = text;
  }

  let energyTouched = false;
  function renderState(s) {
    $('sEnergy').textContent = `${Math.round(s.energy)}%`;
    $('sMood').textContent = s.moodLabel;
    $('sCastle').textContent = s.castle.name;
    $('sViewers').textContent = s.viewerCount ?? '–';
    $('sQueue').textContent = s.queue;
    if (s.voices) setChip($('cVoice'), s.voices.local === s.voices.total, `Voci: ${s.voices.local}/${s.voices.total}`);
    if (!s.tiktok) setChip($('cTik'), true, 'TikTok: test (simulator)');
    else setChip($('cTik'), s.tiktok.connected, s.tiktok.connected
      ? `TikTok: conectat la @${s.tiktok.username}${s.tiktok.via === 'TikFinity' ? ' (prin TikFinity)' : ''}`
      : `TikTok: NECONECTAT (@${s.tiktok.username}) — Vlad nu vede gifturile`);
    $('tikHelp').hidden = !s.tiktok || s.tiktok.connected;
    if (!s.ai) setChip($('cAi'), false, 'AI: oprit (fără cheie)');
    else {
      const usd = (n) => n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
      const model = s.ai.model.includes('haiku') ? 'Haiku' : s.ai.model.includes('sonnet') ? 'Sonnet' : s.ai.model;
      setChip($('cAi'), s.ai.enabled && !s.ai.overBudget,
        `AI ${model}: ${usd(s.ai.spent)} $ live · ${usd(s.ai.hour)}/${usd(s.ai.budget)} $ oră${s.ai.overBudget ? ' (limită atinsă)' : ''}`);
    }
    $('muteBtn').textContent = s.muted ? '🔊 Pornește vocea' : '🔇 Mut';
    $('muteBtn').dataset.muted = s.muted ? '1' : '';
    if (!energyTouched) $('energy').value = Math.round(s.energy);
  }

  function addLog(e) {
    const el = document.createElement('div');
    const t = new Date(e.at).toLocaleTimeString('ro-RO');
    if (e.kind === 'memory') {
      el.className = 'mem';
      el.innerHTML = `<small>${t}</small>`;
      el.append(document.createTextNode(e.text));
    } else {
      el.innerHTML = `<small>${t} · ${e.ai ? '🤖 AI · ' : ''}${esc(e.emotion || '')}${e.to ? ` → ${esc(e.to)}` : ''}</small>`;
      el.append(document.createTextNode(e.text));
      if (e.voice === false) el.insertAdjacentHTML('beforeend', '<span class="nov">fără voce</span>');
      if (e.quote) el.insertAdjacentHTML('beforeend', `<span class="q">la: „${esc(e.quote)}”</span>`);
    }
    $('log').prepend(el);
    while ($('log').children.length > 80) $('log').lastChild.remove();
  }

  // operator
  $('sayBtn').onclick = () => { if ($('sayText').value.trim()) { op('say', { text: $('sayText').value }); $('sayText').value = ''; } };
  $('lineBtn').onclick = () => op('line', { category: $('lineCat').value, to: $('lineTo').value.trim() });
  const CAT_LABELS = {
    greet: 'Salut de început', idle: 'Monolog', chat_story: 'Poveste', chat_joke: 'Banc', chat_hello: 'Salut cuiva',
    gift_big: 'Mulțumire mare', gift_small: 'Mulțumire mică', garlic: 'Criză de usturoi', thirsty: 'Însetat',
    battle_start: 'Battle: start', battle_hype: 'Battle: hype', battle_final: 'Battle: final', battle_win: 'Battle: victorie',
    battle_lose: 'Battle: înfrângere', chat_birthday: 'La mulți ani', chat_sad: 'Încurajare', chat_bye: 'La revedere',
  };
  fetch('/api/lines').then((r) => r.json()).then((lines) => {
    const cats = Object.keys(lines);
    const first = Object.keys(CAT_LABELS).filter((c) => cats.includes(c));
    const rest = cats.filter((c) => !first.includes(c));
    $('lineCat').innerHTML = [...first, ...rest].map((c) => `<option value="${c}">${CAT_LABELS[c] || c} (${lines[c].length})</option>`).join('');
  });
  function esc(x) { return String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  $('skipBtn').onclick = () => op('skip');
  $('clearBtn').onclick = () => op('clear');
  $('endPun').onclick = () => op('endPunishment');
  $('muteBtn').onclick = () => op('mute', { value: !$('muteBtn').dataset.muted });
  $('energy').oninput = () => { energyTouched = true; };
  $('energyBtn').onclick = () => { op('energy', { value: Number($('energy').value) }); energyTouched = false; };
  $('sayText').onkeydown = (e) => e.key === 'Enter' && $('sayBtn').click();

  // evenimente de test
  $('gifts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const coins = Number(b.dataset.coins);
    event({ type: 'gift', user: user(), giftName: b.dataset.gift, count: 1, streaking: false, coins, giftImage: null });
  };
  $('chatBtn').onclick = () => {
    const t = $('chatText').value.trim();
    if (!t) return;
    event({ type: 'chat', user: user(), text: t });
    $('chatText').value = '';
  };
  $('chatText').onkeydown = (e) => e.key === 'Enter' && $('chatBtn').click();
  document.querySelectorAll('[data-ev]').forEach((b) => { b.onclick = () => event({ type: b.dataset.ev, user: user() }); });
  $('likeBtn').onclick = () => { likes += 500; event({ type: 'like', user: user(), count: 500, total: likes }); };
  $('bStart').onclick = () => { battle = { my: 0, their: 0 }; event({ type: 'battleStart', battleId: String(Date.now()), opponent: 'Contesa_Elena', durationSec: 180 }); };
  $('bUs').onclick = () => { battle.my += 300; event({ type: 'battleScore', myScore: battle.my, theirScore: battle.their }); };
  $('bThem').onclick = () => { battle.their += 300; event({ type: 'battleScore', myScore: battle.my, theirScore: battle.their }); };
  $('bEnd').onclick = () => event({ type: 'battleEnd', myScore: battle.my, theirScore: battle.their });
  // ── Modul VTuber: microfonul tău mișcă gura lui Vlad ──
  let mic = null;
  $('micBtn').onclick = async () => {
    if (mic) {
      mic.stop();
      mic = null;
      $('micBtn').textContent = '🎙️ Pornește microfonul';
      setChip($('micState'), false, 'oprit');
      send({ type: 'mic', level: 0, talking: false });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      let talkUntil = 0;
      const timer = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const sens = Number($('micSens').value) / 100; // mai mare = mai sensibil
        const level = Math.min(1, rms * (4 + sens * 26));
        if (level > 0.18) talkUntil = Date.now() + 350;
        const talking = Date.now() < talkUntil;
        $('micLevel').style.width = `${Math.round(level * 100)}%`;
        setChip($('micState'), talking, talking ? 'vorbești' : 'ascult');
        send({ type: 'mic', level: talking ? level : 0, talking });
      }, 60);
      mic = { stop: () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
      $('micBtn').textContent = '⏹ Oprește microfonul';
    } catch (err) {
      alert(`Nu pot porni microfonul: ${err.message}. Dă voie la microfon în browser.`);
    }
  };

  $('simToggle').onchange = (e) => send({ type: 'sim', on: e.target.checked });
})();
