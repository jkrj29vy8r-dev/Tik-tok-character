// Pornire: Vlad.exe (fără AI plătit: replici din cod + voce pre-generată pe Higgsfield)
import { config } from './config.js';
import path from 'node:path';
import { Memory } from './memory.js';
import { VoiceBank } from './voicebank.js';
import { Director } from './director.js';
import { Brain } from './brain.js';
import { LiveVoice } from './livevoice.js';
import { startServer } from './server.js';
import { startSimulator } from './sources/simulator.js';

const log = {
  info: (...a) => console.log(time(), ...a),
  warn: (...a) => console.warn(time(), ...a),
  error: (...a) => console.error(time(), ...a),
};
function time() {
  return new Date().toLocaleTimeString('ro-RO');
}

process.on('uncaughtException', (err) => log.error(`[eroare] ${err.stack || err.message}`));
process.on('unhandledRejection', (err) => log.error(`[eroare] ${err?.stack || err}`));

const simMode = process.argv.includes('--sim') || !config.tiktokUsername;

// Testul (simulatorul) are datele lui separate, ca gifturile false să nu ajungă în castelul real.
const memory = new Memory(simMode ? path.join(config.dataDir, 'test') : config.dataDir);
const voices = new VoiceBank({ log });
const brain = config.anthropicKey
  ? new Brain({ apiKey: config.anthropicKey, model: config.claudeModel, budgetPerHour: config.aiBudgetPerHour, log })
  : null;
const liveVoice = brain ? new LiveVoice({ voice: config.liveVoice, log }) : null;
const director = new Director({ memory, voices, config, brain, liveVoice, log });
log.info(brain
  ? `[ai] PORNIT: ${config.claudeModel}, buget ${config.aiBudgetPerHour} $ / oră, voce ${config.liveVoice}`
  : '[ai] oprit (fără ANTHROPIC_API_KEY în .env) — doar replici gratuite');

director.on('log', (e) => log.info(e.kind === 'speech' ? `🦇 [${e.emotion}]${e.to ? ` (→ ${e.to})` : ''}${e.voice ? '' : ' [fără voce]'} ${e.text}` : e.text));

let sim = null;
const setSim = (on) => {
  if (on && !sim) sim = startSimulator({ onEvent: (e) => director.handle(e) });
  if (!on && sim) { sim.stop(); sim = null; }
};

startServer({ config, director, voices, log, onControlEvent: (e) => director.handle(e), onSimToggle: setSim });

// Vocile: descărcăm ce lipsește (o singură dată), apoi pornim.
const vs = voices.status();
if (vs.local < vs.total && vs.inManifest > vs.local) await voices.download();
const after = voices.status();
log.info(`[voce] ${after.local}/${after.total} replici au voce${after.missing.length ? ` · ${after.missing.length} fără voce (npm run voices:check)` : ''}`);

director.start();

let tiktok = null;
if (simMode) {
  log.info(config.tiktokUsername ? '[mod] SIMULATOR (--sim)' : '[mod] SIMULATOR — nu e setat TIKTOK_USERNAME în .env');
  setSim(true);
} else {
  // Două surse de evenimente: TikFinity (dacă rulează pe calculator — cea mai stabilă) și
  // conexiunea directă (neoficială; TikTok o blochează uneori). Cât timp TikFinity e conectat,
  // evenimentele din conexiunea directă se ignoră, ca să nu vină fiecare gift de două ori.
  const { startTikTok } = await import('./sources/tiktok.js');
  const { startTikFinity } = await import('./sources/tikfinity.js');
  const st = { direct: false, tikfinity: false, error: null };
  const update = () => {
    const via = st.tikfinity ? 'TikFinity' : st.direct ? 'direct' : null;
    director.tiktok = { connected: Boolean(via), via, username: config.tiktokUsername, error: st.error };
    director.broadcastState(true);
  };
  update();
  const tf = startTikFinity({
    username: config.tiktokUsername, log,
    onEvent: (e) => director.handle(e),
    onStatus: (s) => { st.tikfinity = s.connected; update(); },
  });
  const direct = startTikTok({
    username: config.tiktokUsername, eulerApiKey: config.eulerApiKey, log,
    onEvent: (e) => { if (!tf.connected) director.handle(e); },
    onStatus: (s) => { st.direct = s.connected; st.error = s.error || null; update(); },
  });
  tiktok = { stop() { tf.stop(); direct.stop(); } };
}

const shutdown = () => {
  log.info('Închid castelul... memoria e salvată.');
  setSim(false);
  tiktok?.stop();
  director.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
