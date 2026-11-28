// Server local: overlay-ul (pentru OBS / TikTok LIVE Studio) + panoul de control + WebSocket.
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { LINES } from './lines.js';
import { PUBLIC_DIR, ROOT } from './paths.js';
import fs from 'node:fs';

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;


export function startServer({ config, director, voices, onControlEvent, onSimToggle, log = console }) {
  const app = express();
  const pub = PUBLIC_DIR;
  // Fără cache: OBS / LIVE Studio iau mereu versiunea nouă a overlay-ului.
  app.use((req, res, next) => {
    if (!req.path.startsWith('/voice/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.static(pub));
  app.get('/api/version', (_req, res) => res.json({ version: VERSION }));
  app.get('/', (_req, res) => res.redirect('/control.html'));
  app.get('/overlay', (_req, res) => res.sendFile(path.join(pub, 'overlay.html')));
  app.get('/control', (_req, res) => res.sendFile(path.join(pub, 'control.html')));
  // Lista de replici pentru butoanele rapide din panou
  app.get('/api/lines', (_req, res) => {
    res.json(Object.fromEntries(Object.entries(LINES).map(([cat, list]) => [
      cat, list.map((l) => ({ id: l.id, text: l.text, voice: Boolean(voices?.url(l.id)) })),
    ])));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const logs = [];
  let lastState = null;

  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const broadcast = (msg, role) => {
    for (const ws of wss.clients) if (!role || ws.role === role) send(ws, msg);
  };

  director.on('overlay', (msg) => {
    if (msg.kind === 'state') lastState = msg;
    broadcast(msg);
  });
  director.on('log', (entry) => {
    logs.push(entry);
    if (logs.length > 100) logs.shift();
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
    if (lastState) send(ws, lastState);

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type === 'done') return director.speechDone(msg.id);
      if (ws.role !== 'control') return undefined; // overlay-ul nu poate trimite comenzi
      if (msg.type === 'event' && msg.event) return onControlEvent(msg.event);
      if (msg.type === 'operator') return director.operator(msg);
      if (msg.type === 'sim') return onSimToggle(Boolean(msg.on));
      if (msg.type === 'mic') {
        // Modul VTuber: nivelul vocii tale mișcă gura lui Vlad în overlay.
        director.operatorTalking(Boolean(msg.talking));
        broadcast({ kind: 'mic', level: Math.max(0, Math.min(1, Number(msg.level) || 0)), talking: Boolean(msg.talking) }, 'overlay');
        return undefined;
      }
      return undefined;
    });
  });

  const onListenError = (err) => {
    if (err.code === 'EADDRINUSE') {
      log.error(`[server] Portul ${config.port} e deja folosit. Probabil Vlad rulează deja într-o altă fereastră neagră: închide-o și pornește din nou (sau schimbă PORT în .env).`);
    } else {
      log.error(`[server] ${err.message}`);
    }
    process.exit(1);
  };
  server.on('error', onListenError);
  wss.on('error', onListenError); // ws retrimite erorile serverului; fără asta s-ar pierde

  server.listen(config.port, config.host, () => {
    const base = `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`;
    log.info(`[server] Overlay (OBS):     ${base}/overlay`);
    log.info(`[server] Panou de control:  ${base}/control`);
  });
  return server;
}
