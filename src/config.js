import 'dotenv/config';
import { DATA_DIR } from './paths.js';

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export const config = {
  tiktokUsername: (process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim(),
  eulerApiKey: process.env.EULER_API_KEY || undefined,
  // Social Stream Ninja (gratuit): ID-ul sesiunii din extensie
  ssnSession: (process.env.SSN_SESSION || '').trim(),

  port: num(process.env.PORT, 3000),
  // 127.0.0.1 = doar pe calculatorul tău. 0.0.0.0 = și din rețea (setează CONTROL_PASSWORD!)
  host: process.env.HOST || '127.0.0.1',
  controlPassword: process.env.CONTROL_PASSWORD || '',

  chatIntervalSec: num(process.env.CHAT_INTERVAL_SEC, 4),

  // AI (opțional): fără cheie, Vlad merge doar pe replicile gratuite
  anthropicKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
  claudeModel: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
  aiBudgetPerHour: num(process.env.AI_BUDGET_PER_HOUR, 0.5),
  aiIntervalSec: num(process.env.AI_INTERVAL_SEC, 5),
  liveVoice: process.env.LIVE_VOICE || 'ro-RO-EmilNeural',
  idleAfterSec: num(process.env.IDLE_AFTER_SEC, 10),

  dataDir: process.env.DATA_DIR || DATA_DIR,
};
