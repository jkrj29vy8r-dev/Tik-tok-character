import 'dotenv/config';
import { DATA_DIR } from './paths.js';

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export const config = {
  tiktokUsername: (process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim(),
  eulerApiKey: process.env.EULER_API_KEY || undefined,

  port: num(process.env.PORT, 3000),
  // 127.0.0.1 = doar pe calculatorul tău. 0.0.0.0 = și din rețea (setează CONTROL_PASSWORD!)
  host: process.env.HOST || '127.0.0.1',
  controlPassword: process.env.CONTROL_PASSWORD || '',

  chatIntervalSec: num(process.env.CHAT_INTERVAL_SEC, 8),
  idleAfterSec: num(process.env.IDLE_AFTER_SEC, 45),

  dataDir: process.env.DATA_DIR || DATA_DIR,
};
