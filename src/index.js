// Pornire: Vlad.exe
import { config } from './config.js';
import { Memory } from './memory.js';
import { Brain } from './brain.js';
import { TTS } from './tts.js';
import { Director } from './director.js';
import { startServer } from './server.js';
import { startSimulator } from './sources/simulator.js';
import { startTikTok } from './sources/tiktok.js';

const log = {
  info: (...a) => console.log(time(), ...a),
  warn: (...a) => console.warn(time(), ...a),
  error: (...a) => console.error(time(), ...a),
};
function time() {
  return new Date().toLocaleTimeString('ro-RO');
}

const simMode = process.argv.includes('--sim') || !config.tiktokUsername;

const memory = new Memory(config.dataDir);
const brain = new Brain({ apiKey: config.anthropicKey, model: config.claudeModel, effort: config.claudeEffort, log });
const tts = new TTS({ apiKey: config.elevenKey, voiceId: config.elevenVoice, model: config.elevenModel, log });
const director = new Director({ brain, tts, memory, config, log });

director.on('log', (e) => log.info(`🦇 [${e.emotion}] ${e.text}`));

let sim = null;
const setSim = (on) => {
  if (on && !sim) sim = startSimulator({ onEvent: (e) => director.handle(e) });
  if (!on && sim) { sim.stop(); sim = null; }
};

startServer({ config, director, log, onControlEvent: (e) => director.handle(e), onSimToggle: setSim });
director.start();

let tiktok = null;
if (simMode) {
  log.info(config.tiktokUsername ? '[mod] SIMULATOR (--sim)' : '[mod] SIMULATOR — nu e setat TIKTOK_USERNAME în .env');
  setSim(true);
} else {
  tiktok = startTikTok({ username: config.tiktokUsername, eulerApiKey: config.eulerApiKey, onEvent: (e) => director.handle(e), log });
}

log.info(`[ai] ${brain.enabled ? `Claude activ (${config.claudeModel}, effort ${config.claudeEffort})` : 'FĂRĂ cheie Anthropic — doar replici scriptate'}`);
log.info(`[voce] ${tts.enabled ? 'ElevenLabs' : 'vocea browserului (fallback)'}`);

const shutdown = () => {
  log.info('Închid castelul... memoria e salvată.');
  setSim(false);
  tiktok?.stop();
  director.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
