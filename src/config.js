import 'dotenv/config';

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export const config = {
  tiktokUsername: (process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim(),
  eulerApiKey: process.env.EULER_API_KEY || undefined,

  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
  claudeEffort: process.env.CLAUDE_EFFORT || 'low',

  elevenKey: process.env.ELEVENLABS_API_KEY || '',
  elevenVoice: process.env.ELEVENLABS_VOICE_ID || '',
  elevenModel: process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5',

  port: num(process.env.PORT, 3000),
  // 127.0.0.1 = doar pe calculatorul tău. 0.0.0.0 = și din rețea (setează CONTROL_PASSWORD!)
  host: process.env.HOST || '127.0.0.1',
  controlPassword: process.env.CONTROL_PASSWORD || '',

  chatIntervalSec: num(process.env.CHAT_INTERVAL_SEC, 7),
  idleAfterSec: num(process.env.IDLE_AFTER_SEC, 40),
  aiGiftThreshold: num(process.env.AI_GIFT_THRESHOLD, 99),

  dataDir: process.env.DATA_DIR || new URL('../data/', import.meta.url).pathname,
};
