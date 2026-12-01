// Pornire: Meowcasso, pisica-pictor pentru live-uri TikTok.
// Folosește aceleași conexiuni la TikTok ca Vlad.exe (TikFinity + conexiunea directă) și vocea
// neuronală Microsoft (gratuită) în engleză, ca să poată rosti numele fiecărui om.
import path from 'node:path';
import { config as base } from '../config.js';
import { Studio } from './studio.js';
import { startPainterServer } from './server.js';
import { LiveVoice } from '../livevoice.js';
import { startSimulator, SIM_USERS } from '../sources/simulator.js';

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const env = process.env;

const config = {
  ...base,
  port: num(env.PAINTER_PORT, 3001),
  tierColor: num(env.PAINTER_TIER_COLOR, 10),
  tierPremium: num(env.PAINTER_TIER_PREMIUM, 99),
  tierPopart: num(env.PAINTER_TIER_POPART, 299),
  likesPerSplash: Math.max(50, num(env.PAINTER_TAPS_PER_SPLASH, 1000)),
  idleAfterSec: num(env.PAINTER_IDLE_AFTER_SEC, 14),
  voiceName: env.PAINTER_VOICE || 'en-US-AndrewMultilingualNeural',
  voicePitch: env.PAINTER_VOICE_PITCH || '+6%',
  voiceRate: env.PAINTER_VOICE_RATE || '+12%',
};

const log = {
  info: (...a) => console.log(time(), ...a),
  warn: (...a) => console.warn(time(), ...a),
  error: (...a) => console.error(time(), ...a),
};
function time() { return new Date().toLocaleTimeString('ro-RO'); }

process.on('uncaughtException', (err) => log.error(`[eroare] ${err.stack || err.message}`));
process.on('unhandledRejection', (err) => log.error(`[eroare] ${err?.stack || err}`));

const simMode = process.argv.includes('--sim') || !config.tiktokUsername;
const voice = env.PAINTER_VOICE === 'off'
  ? null
  : new LiveVoice({ voice: config.voiceName, pitch: config.voicePitch, rate: config.voiceRate, log });
const studio = new Studio({ config, voice, dataDir: simMode ? path.join(config.dataDir, 'test') : config.dataDir, log });

studio.on('log', (e) => log.info(e.kind === 'speech' ? `🎨🐱 ${e.voice ? '' : '[fără voce] '}${e.text}` : e.text));
log.info(`[voce] ${voice ? `${config.voiceName} (Microsoft, gratuit)` : 'oprită (PAINTER_VOICE=off) — doar subtitrare'}`);
log.info(`[praguri] schiță creion < ${config.tierColor} ≤ color < ${config.tierPremium} ≤ premium < ${config.tierPopart} ≤ pop art · splash la ${config.likesPerSplash} tap-uri`);

// Simulatorul (test): oameni inventați, cu fețe desenate, gifturi, tap-tap, culori în chat.
let sim = null;
const SIM_COLORS = ['blue please', 'PINK!!', 'verde', 'gold', 'rainbow pls', 'purple', 'red', 'albastru'];
const withAvatar = (e) => (e.user ? { ...e, user: { ...e.user, avatar: `/api/sim-avatar/${e.user.userId}` } } : e);
const setSim = (on) => {
  if (on && !sim) {
    const s = startSimulator({ onEvent: (e) => studio.handle(withAvatar(e)), battles: false });
    const t = setInterval(() => {
      const user = SIM_USERS[Math.floor(Math.random() * SIM_USERS.length)];
      studio.handle(withAvatar({ type: 'chat', user, text: SIM_COLORS[Math.floor(Math.random() * SIM_COLORS.length)] }));
    }, 15000);
    sim = { stop() { s.stop(); clearInterval(t); } };
  }
  if (!on && sim) { sim.stop(); sim = null; }
  studio.simOn = Boolean(sim);
  studio.broadcastState();
};

startPainterServer({ config, studio, log, openBrowser: process.argv.includes('--open'), onControlEvent: (e) => studio.handle(withTestAvatar(e)), onSimToggle: setSim });
studio.start();

// Evenimentele de test din panou: dacă nu au poză, primesc o față inventată.
function withTestAvatar(e) {
  if (e.user && !e.user.avatar) return { ...e, user: { ...e.user, avatar: `/api/sim-avatar/${e.user.userId}` } };
  return e;
}

let tiktok = null;
if (simMode) {
  log.info(config.tiktokUsername ? '[mod] SIMULATOR (--sim)' : '[mod] SIMULATOR — nu e setat TIKTOK_USERNAME în .env');
  setSim(true);
} else {
  const { startTikTok } = await import('../sources/tiktok.js');
  const { startTikFinity } = await import('../sources/tikfinity.js');
  const { startSocialStream, cleanSession } = await import('../sources/socialstream.js');
  const st = { direct: false, tikfinity: false, ssn: false, error: null, last: null, tfLast: 0, ssnLast: 0 };
  const ssnId = cleanSession(config.ssnSession);
  const update = () => {
    const via = st.tikfinity ? 'TikFinity' : (st.ssn && st.ssnLast) ? 'Social Stream' : st.direct ? 'direct' : st.ssn ? 'Social Stream' : null;
    studio.tiktok = {
      connected: Boolean(via), via, username: config.tiktokUsername, error: st.error,
      tikfinity: st.tikfinity, direct: st.direct, last: st.last, euler: Boolean(config.eulerApiKey),
      ssn: st.ssn, ssnConfigured: Boolean(ssnId),
    };
    studio.broadcastState();
  };
  // Primul eveniment de fiecare fel apare în fereastra neagră: așa se vede clar dacă vine ceva din live.
  const seen = new Set();
  let lastPush = 0;
  const fromLive = (via) => (e) => {
    if (!seen.has(`${via}:${e.type}`)) {
      seen.add(`${via}:${e.type}`);
      log.info(`[live] ✓ primesc „${e.type}” prin ${via}`);
    }
    st.last = { type: e.type, via, at: Date.now() };
    if (via === 'TikFinity') st.tfLast = Date.now();
    if (via === 'Social Stream') st.ssnLast = Date.now();
    studio.handle(e);
    if (e.type === 'gift' || Date.now() - lastPush > 3000) { lastPush = Date.now(); update(); }
  };
  // O singură sursă „vorbește” odată, ca să nu vină fiecare gift de două ori:
  // TikFinity, apoi Social Stream Ninja, apoi conexiunea directă. O sursă tăcută 30 de secunde își pierde rândul.
  const quiet = (connected, lastAt) => !connected || Date.now() - lastAt > 30_000;
  update();
  const tf = startTikFinity({
    username: config.tiktokUsername, log,
    onEvent: fromLive('TikFinity'),
    onStatus: (s) => { st.tikfinity = s.connected; update(); },
  });
  const viaSsn = fromLive('Social Stream');
  const ssn = ssnId
    ? startSocialStream({
      session: ssnId, server: process.env.SSN_SERVER || undefined, log,
      onEvent: (e) => { if (quiet(tf.connected, st.tfLast)) viaSsn(e); },
      onStatus: (s) => { st.ssn = s.connected; update(); },
    })
    : null;
  if (!ssnId) log.info('[ssn] Social Stream Ninja nu e setat (opțional): 8-Pune-sesiunea-SSN.bat');
  const viaDirect = fromLive('direct');
  const direct = startTikTok({
    username: config.tiktokUsername, eulerApiKey: config.eulerApiKey, log,
    onEvent: (e) => { if (quiet(tf.connected, st.tfLast) && quiet(st.ssn, st.ssnLast)) viaDirect(e); },
    onStatus: (s) => { st.direct = s.connected; st.error = s.error || null; update(); },
  });
  tiktok = { stop() { tf.stop(); ssn?.stop(); direct.stop(); } };
}

const shutdown = () => {
  log.info('Închid studioul... Wall of Fame e salvat.');
  setSim(false);
  tiktok?.stop();
  studio.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
