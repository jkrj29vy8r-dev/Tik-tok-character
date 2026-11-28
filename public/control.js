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
    ['Rose', 1, '🌹'], ['GG', 1, '🧄'], ['Finger Heart', 5, '🫰'], ['Doughnut', 30, '🍩'],
    ['Hand Hearts', 100, '🫶'], ['Money Gun', 500, '💸'], ['Galaxy', 1000, '🌌'], ['Lion', 29999, '🦁'],
  ];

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
    setChip($('cAi'), s.ai, s.ai ? 'AI: Claude' : 'AI: scriptat');
    setChip($('cVoice'), s.voice, s.voice ? 'Voce: ElevenLabs' : 'Voce: browser');
    $('muteBtn').textContent = s.muted ? '🔊 Pornește vocea' : '🔇 Mut';
    $('muteBtn').dataset.muted = s.muted ? '1' : '';
    if (!energyTouched) $('energy').value = Math.round(s.energy);
  }

  function addLog(e) {
    const el = document.createElement('div');
    el.innerHTML = `<small>${new Date(e.at).toLocaleTimeString('ro-RO')} · ${e.emotion}</small>`;
    el.append(document.createTextNode(e.text));
    $('log').prepend(el);
    while ($('log').children.length > 80) $('log').lastChild.remove();
  }

  // operator
  $('sayBtn').onclick = () => { if ($('sayText').value.trim()) { op('say', { text: $('sayText').value }); $('sayText').value = ''; } };
  $('noteBtn').onclick = () => { if ($('noteText').value.trim()) { op('note', { text: $('noteText').value }); $('noteText').value = ''; } };
  $('skipBtn').onclick = () => op('skip');
  $('clearBtn').onclick = () => op('clear');
  $('endPun').onclick = () => op('endPunishment');
  $('muteBtn').onclick = () => op('mute', { value: !$('muteBtn').dataset.muted });
  $('energy').oninput = () => { energyTouched = true; };
  $('energyBtn').onclick = () => { op('energy', { value: Number($('energy').value) }); energyTouched = false; };
  $('sayText').onkeydown = (e) => e.key === 'Enter' && $('sayBtn').click();
  $('noteText').onkeydown = (e) => e.key === 'Enter' && $('noteBtn').click();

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
  $('simToggle').onchange = (e) => send({ type: 'sim', on: e.target.checked });
})();
