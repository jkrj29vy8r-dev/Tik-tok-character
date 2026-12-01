// Panoul operatorului pentru Meowcasso.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const key = new URLSearchParams(location.search).get('key') || localStorageGet('meow-key') || '';
  $('ovUrl').textContent = `${location.origin}/overlay`;
  let ws;
  let state = null;

  function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=control&key=${encodeURIComponent(key)}`);
    ws.onmessage = (e) => handle(JSON.parse(e.data));
    ws.onclose = () => setTimeout(connect, 1500);
  }
  const send = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  const op = (action, extra = {}) => send({ type: 'operator', action, ...extra });
  connect();

  function handle(m) {
    if (m.kind === 'auth' && !m.ok) {
      const k = prompt('Parola panoului (CONTROL_PASSWORD din .env):');
      if (k) { try { localStorage.setItem('meow-key', k); } catch { /* */ } location.search = `?key=${encodeURIComponent(k)}`; }
      return;
    }
    if (m.kind === 'state') return render(m);
    if (m.kind === 'wall') return renderWall(m.items || []);
    if (m.kind === 'logs') return m.entries.forEach(addLog);
    if (m.kind === 'log') return addLog(m.entry);
    return undefined;
  }

  function render(s) {
    state = s;
    const t = s.tiktok || {};
    $('stTiktok').textContent = t.connected ? `TikTok: conectat (${t.via})` : (t.username ? 'TikTok: NECONECTAT' : 'TikTok: simulator');
    $('stTiktok').className = `st ${t.connected ? 'ok' : t.username ? 'bad' : ''}`;
    renderDiag(t);
    $('stVoice').textContent = s.muted ? 'Voce: MUT' : s.voice ? 'Voce: Microsoft (EN)' : 'Voce: doar subtitrare';
    $('stVoice').className = `st ${s.muted ? 'bad' : s.voice ? 'ok' : ''}`;
    $('stQueue').textContent = `Coadă: ${s.queue.length}${s.paused ? ' (PAUZĂ)' : ''}`;
    $('btnPause').textContent = s.paused ? '▶ Continuă' : '⏸ Pauză';
    $('btnPause').classList.toggle('on', s.paused);
    $('btnMute').classList.toggle('on', s.muted);
    $('btnSim').classList.toggle('on', s.sim);
    $('btnSim').textContent = `Simulator: ${s.sim ? 'pornit' : 'oprit'}`;
    $('btnMute').textContent = s.muted ? '🔈 Pornește vocea' : '🔇 Mut';
    const icon = { sketch: '✏️ creion', color: '🎨 color', premium: '👑 premium', popart: '🌈 pop art', tag: '💎 graffiti', portrait: '👑 portret', legend: '🌈 legendar' };
    const rows = [];
    if (s.current) rows.push(item(s.current.job, true, icon));
    s.queue.forEach((j) => rows.push(item(j, false, icon)));
    $('queue').innerHTML = rows.join('') || '<p class="mut">Nimeni la coadă. Overlay-ul pictează „community canvas” cu culorile din chat.</p>';
  }
  // Diagnostic: de unde (nu) vin evenimentele din live
  function renderDiag(t) {
    const box = $('diag');
    if (!t.username) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const ago = t.last ? Math.round((Date.now() - t.last.at) / 1000) : null;
    const lines = [];
    lines.push(t.tikfinity
      ? '✅ <b>TikFinity</b>: pornit și conectat la program'
      : '❌ <b>TikFinity</b>: nu e pornit (deschide <b>aplicația TikFinity pentru Windows</b>, nu site-ul, și conecteaz-o la contul tău)');
    lines.push(!t.ssnConfigured
      ? '➖ <b>Social Stream Ninja</b>: nesetat (opțional: 8-Pune-sesiunea-SSN.bat)'
      : t.ssn
        ? '✅ <b>Social Stream Ninja</b>: conectat la serverul SSN (ține pagina live-ului deschisă în Chrome, cu extensia pornită)'
        : '❌ <b>Social Stream Ninja</b>: nu mă pot conecta la serverul SSN (verifică ID-ul sesiunii)');
    lines.push(t.direct
      ? '✅ <b>Conexiune directă</b>: conectat la live'
      : `❌ <b>Conexiune directă</b>: ${esc(t.error || 'neconectat')}${t.euler ? '' : ' · fără cheie Euler (5-Pune-cheia-Euler.bat)'}`);
    lines.push(t.last
      ? `✅ <b>Ultimul eveniment din live</b>: „${esc(t.last.type)}” prin ${esc(t.last.via)}, acum ${ago} s`
      : '❌ <b>Niciun eveniment din live încă</b> (nici tap-tap, nici chat, nici gifturi). Programul nu vede live-ul.');
    box.innerHTML = lines.join('<br>');
    box.classList.toggle('ok', Boolean(t.last && ago < 120));
  }

  function item(j, cur, icon) {
    return `<div class="qi${cur ? ' cur' : ''}"><img src="${esc(j.person.avatar || '')}" alt="" onerror="this.style.visibility='hidden'"><b>${cur ? '🖌️ ' : ''}${esc(j.person.name)}</b><span>${icon[j.tier]}${j.count > 1 ? ` ×${j.count}` : ''}${j.free ? ' (gratuit)' : ''}</span>${cur ? '' : `<button data-up="${esc(j.id)}" title="mută în față">▲</button><button data-rm="${esc(j.id)}" title="scoate">✕</button>`}</div>`;
  }
  $('queue').addEventListener('click', (e) => {
    const up = e.target.closest('[data-up]');
    const rm = e.target.closest('[data-rm]');
    if (up) op('up', { id: up.dataset.up });
    if (rm) op('remove', { id: rm.dataset.rm });
  });

  function renderWall(items) {
    $('wall').innerHTML = items.map((w) => `<div data-id="${esc(w.id)}" title="Scoate de pe perete"><img src="${esc(w.thumb || w.avatar || '')}" alt="">${esc(w.name)}</div>`).join('') || '<p class="mut">Încă niciun portret.</p>';
  }
  $('wall').addEventListener('click', (e) => {
    const d = e.target.closest('[data-id]');
    if (d && confirm('Scot portretul de pe Wall of Fame?')) op('removeWall', { id: d.dataset.id });
  });

  function addLog(e) {
    const box = $('log');
    const div = document.createElement('div');
    if (e.kind === 'speech') div.className = 'sp';
    div.textContent = `${new Date(e.t || Date.now()).toLocaleTimeString('ro-RO')}  ${e.kind === 'speech' ? '🐱 ' : ''}${e.text}`;
    box.appendChild(div);
    while (box.children.length > 200) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  // ── Butoane de test ──
  const testUser = () => {
    const name = $('tName').value.trim() || 'Maria';
    return { userId: `test_${name.toLowerCase().replace(/\W+/g, '')}`, uniqueId: name.toLowerCase(), nickname: name };
  };
  document.querySelectorAll('[data-gift]').forEach((b) => b.addEventListener('click', () => {
    const [giftName, coins, count] = b.dataset.gift.split('|');
    send({ type: 'event', event: { type: 'gift', user: testUser(), giftName, count: Number(count), streaking: false, coins: Number(coins) * Number(count) } });
  }));
  document.querySelectorAll('[data-ev]').forEach((b) => b.addEventListener('click', () => {
    const user = testUser();
    const ev = b.dataset.ev;
    if (ev === 'like') send({ type: 'event', event: { type: 'like', user, count: 200 } });
    else if (ev === 'color') send({ type: 'event', event: { type: 'chat', user, text: 'blue!' } });
    else send({ type: 'event', event: { type: ev, user } });
  }));

  $('btnSim').addEventListener('click', () => {
    const on = !$('btnSim').classList.contains('on');
    send({ type: 'sim', on });
    $('btnSim').classList.toggle('on', on);
    $('btnSim').textContent = `Simulator: ${on ? 'pornit' : 'oprit'}`;
  });
  $('btnSkip').addEventListener('click', () => op('skip'));
  $('btnPause').addEventListener('click', () => op('pause', { on: !state?.paused }));
  $('btnClearQ').addEventListener('click', () => confirm('Golesc toată coada?') && op('clearQueue'));
  $('btnClearWall').addEventListener('click', () => confirm('Scot toate portretele de pe perete?') && op('clearWall'));
  $('btnSay').addEventListener('click', () => { const t = $('sayText').value.trim(); if (t) { op('say', { text: t }); $('sayText').value = ''; } });
  $('sayText').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnSay').click(); });
  $('btnLine').addEventListener('click', () => op('line', { category: $('lineCat').value, name: $('lineName').value.trim() || undefined }));
  $('btnStop').addEventListener('click', () => op('stopSpeech'));
  $('btnMute').addEventListener('click', () => op('mute', { on: !state?.muted }));
})();
