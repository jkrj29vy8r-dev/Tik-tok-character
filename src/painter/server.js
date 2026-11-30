// Serverul local al lui Meowcasso: overlay-ul (OBS / LIVE Studio), panoul de control, WebSocket,
// plus un „proxy” pentru pozele de profil TikTok (altfel browserul nu ne lasă să le pictăm pe canvas).
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { PUBLIC_DIR, ROOT } from '../paths.js';

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const PAINTER_DIR = path.join(PUBLIC_DIR, 'painter');

// Doar serverele de imagini TikTok. Nu e un proxy deschis pentru orice adresă.
const AVATAR_HOST = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|ibyteimg\.com|byteimg\.com|ibytedtos\.com|muscdn\.com|tiktok\.com)$/i;
const MAX_AVATAR = 3 * 1024 * 1024;

export function startPainterServer({ config, studio, onControlEvent, onSimToggle, openBrowser = false, log = console }) {
  const app = express();
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/avatar') && !req.path.startsWith('/api/sim-avatar')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.static(PAINTER_DIR));
  app.get('/', (_req, res) => res.redirect('/control'));
  app.get('/overlay', (_req, res) => res.sendFile(path.join(PAINTER_DIR, 'overlay.html')));
  app.get('/control', (_req, res) => res.sendFile(path.join(PAINTER_DIR, 'control.html')));
  app.get('/api/version', (_req, res) => res.json({ version: VERSION }));

  // ── Poze de profil ──
  const cache = new Map();
  app.get('/api/avatar', async (req, res) => {
    let url;
    try { url = new URL(String(req.query.u || '')); } catch { return res.status(400).end(); }
    if (url.protocol !== 'https:' || !AVATAR_HOST.test(url.hostname)) return res.status(403).end();
    const key = url.toString();
    let hit = cache.get(key);
    if (!hit) {
      try {
        const r = await fetch(key, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.tiktok.com/' } });
        const type = r.headers.get('content-type') || '';
        if (!r.ok || !type.startsWith('image/')) return res.status(404).end();
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > MAX_AVATAR) return res.status(413).end();
        hit = { type, buf };
        cache.set(key, hit);
        if (cache.size > 200) cache.delete(cache.keys().next().value);
      } catch {
        return res.status(504).end();
      }
    }
    res.set('Content-Type', hit.type);
    res.set('Cache-Control', 'public, max-age=3600');
    return res.end(hit.buf);
  });

  // Fețe inventate pentru simulator (ca să vezi pictura fără să fii live).
  app.get('/api/sim-avatar/:seed', (req, res) => {
    res.set('Content-Type', 'image/svg+xml');
    res.set('Cache-Control', 'public, max-age=86400');
    res.end(simAvatar(String(req.params.seed)));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });
  const logs = [];
  let lastState = null;
  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const broadcast = (msg, role) => {
    for (const ws of wss.clients) if (!role || ws.role === role) send(ws, msg);
  };

  studio.on('overlay', (msg) => {
    if (msg.kind === 'state') lastState = msg;
    broadcast(msg);
  });
  studio.on('log', (entry) => {
    logs.push({ ...entry, t: Date.now() });
    if (logs.length > 120) logs.shift();
    broadcast({ kind: 'log', entry }, 'control');
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const role = url.searchParams.get('role') === 'control' ? 'control' : 'overlay';
    if (role === 'control' && config.controlPassword && url.searchParams.get('key') !== config.controlPassword) {
      send(ws, { kind: 'auth', ok: false });
      ws.close();
      return;
    }
    ws.role = role;
    if (role === 'control') {
      send(ws, { kind: 'auth', ok: true });
      send(ws, { kind: 'logs', entries: logs });
    }
    send(ws, lastState || studio.snapshot());
    send(ws, studio.wallMessage());

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return undefined; }
      if (msg.type === 'done') return studio.speechDone(msg.id);
      if (msg.type === 'thumb') return studio.setThumb(String(msg.jobId || ''), msg.dataUrl);
      if (ws.role !== 'control') return undefined;
      if (msg.type === 'event' && msg.event) return onControlEvent(msg.event);
      if (msg.type === 'operator') return studio.operator(msg);
      if (msg.type === 'sim') return onSimToggle(Boolean(msg.on));
      return undefined;
    });
  });

  const onListenError = (err) => {
    if (err.code === 'EADDRINUSE') {
      log.error(`[server] Portul ${config.port} e deja folosit. Probabil Meowcasso rulează deja într-o altă fereastră neagră: închide-o și pornește din nou (sau schimbă PAINTER_PORT în .env).`);
    } else {
      log.error(`[server] ${err.message}`);
    }
    process.exit(1);
  };
  server.on('error', onListenError);
  wss.on('error', onListenError);

  server.listen(config.port, config.host, () => {
    const base = `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`;
    log.info(`[server] Overlay (OBS):     ${base}/overlay`);
    log.info(`[server] Panou de control:  ${base}/control`);
    if (openBrowser) openUrl(`http://localhost:${config.port}/control`, log);
  });
  return server;
}

// Deschide panoul în browser abia când serverul e gata (altfel Chrome arată „refused to connect”).
function openUrl(url, log) {
  try {
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch (err) { log.warn(`[server] nu pot deschide browserul: ${err.message}`); }
}

// ── Avatar SVG inventat (doar pentru test) ──
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function simAvatar(seed) {
  const h = hash(seed);
  const pick = (arr, k) => arr[(h >>> k) % arr.length];
  const bg = pick(['#ffb4a2', '#a0c4ff', '#bdb2ff', '#caffbf', '#ffd6a5', '#9bf6ff', '#ffc6ff', '#fdffb6'], 1);
  const skin = pick(['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#f5cfa0'], 4);
  const hair = pick(['#2b1b10', '#6b3e26', '#e6be8a', '#b55239', '#111111', '#7a4bff', '#ff5fa2'], 7);
  const shirt = pick(['#ef476f', '#118ab2', '#06d6a0', '#ffd166', '#8338ec', '#fb5607'], 10);
  const longHair = (h >>> 13) % 2 === 0;
  const glasses = (h >>> 15) % 4 === 0;
  const smile = (h >>> 17) % 3;
  const mouth = smile === 0 ? 'M108 150 q20 18 40 0' : smile === 1 ? 'M110 152 q18 10 36 0' : 'M112 150 h32';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="${bg}"/>
<circle cx="200" cy="50" r="70" fill="#ffffff" opacity=".25"/>
${longHair ? `<path d="M58 120 q-6 110 30 130 h80 q36 -20 30 -130 z" fill="${hair}"/>` : ''}
<path d="M40 256 q8 -70 88 -70 q80 0 88 70 z" fill="${shirt}"/>
<rect x="110" y="160" width="36" height="34" rx="14" fill="${skin}"/>
<ellipse cx="128" cy="120" rx="58" ry="66" fill="${skin}"/>
<path d="M68 110 q4 -64 60 -66 q58 2 62 66 q-20 -36 -62 -38 q-42 2 -60 38z" fill="${hair}"/>
<ellipse cx="106" cy="122" rx="7" ry="9" fill="#222"/><ellipse cx="150" cy="122" rx="7" ry="9" fill="#222"/>
<circle cx="108" cy="119" r="2.5" fill="#fff"/><circle cx="152" cy="119" r="2.5" fill="#fff"/>
${glasses ? '<g fill="none" stroke="#222" stroke-width="4"><circle cx="106" cy="122" r="17"/><circle cx="150" cy="122" r="17"/><path d="M123 122 h10"/></g>' : ''}
<ellipse cx="92" cy="142" rx="10" ry="6" fill="#ff7b7b" opacity=".35"/><ellipse cx="164" cy="142" rx="10" ry="6" fill="#ff7b7b" opacity=".35"/>
<path d="${mouth}" fill="none" stroke="#5a2a1a" stroke-width="5" stroke-linecap="round"/>
</svg>`;
}
