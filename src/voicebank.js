// Banca de voci: fișiere audio pre-generate (Higgsfield), câte unul pentru fiecare replică.
// voice/manifest.json ține linkurile; la pornire descărcăm local ce lipsește în public/voice/.
import fs from 'node:fs';
import path from 'node:path';
import { LINE_BY_ID } from './lines.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const MANIFEST_FILE = path.join(ROOT, 'voice', 'manifest.json');
export const VOICE_DIR = path.join(ROOT, 'public', 'voice');
const EXTS = ['.mp3', '.wav', '.ogg'];

export function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  } catch {
    return { voice: null, lines: {} };
  }
}

export class VoiceBank {
  constructor({ log = console } = {}) {
    this.log = log;
    fs.mkdirSync(VOICE_DIR, { recursive: true });
    this.manifest = readManifest();
    this.files = new Map(); // id -> nume fișier
    this.scan();
  }

  scan() {
    this.files.clear();
    for (const f of fs.readdirSync(VOICE_DIR)) {
      const ext = path.extname(f).toLowerCase();
      if (EXTS.includes(ext)) this.files.set(path.basename(f, ext), f);
    }
  }

  /** URL-ul (relativ la server) al vocii pentru o replică, sau null. */
  url(id) {
    const f = this.files.get(id);
    return f ? `/voice/${f}` : null;
  }

  status() {
    const ids = [...LINE_BY_ID.keys()];
    const local = ids.filter((id) => this.files.has(id)).length;
    const inManifest = ids.filter((id) => this.manifest.lines?.[id]?.url).length;
    const missing = ids.filter((id) => !this.files.has(id) && !this.manifest.lines?.[id]?.url);
    return { total: ids.length, local, inManifest, missing };
  }

  /** Descarcă din manifest vocile care lipsesc local. */
  async download({ concurrency = 6 } = {}) {
    const todo = [...LINE_BY_ID.keys()].filter((id) => !this.files.has(id) && this.manifest.lines?.[id]?.url);
    if (!todo.length) return { downloaded: 0, failed: 0 };
    this.log.info(`[voce] descarc ${todo.length} replici de pe Higgsfield...`);
    let downloaded = 0;
    let failed = 0;
    const queue = [...todo];
    const worker = async () => {
      while (queue.length) {
        const id = queue.shift();
        const { url } = this.manifest.lines[id];
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const ext = (path.extname(new URL(url).pathname) || '.mp3').toLowerCase();
          const file = path.join(VOICE_DIR, id + (EXTS.includes(ext) ? ext : '.mp3'));
          fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
          downloaded += 1;
        } catch (err) {
          failed += 1;
          if (failed <= 3) this.log.warn(`[voce] ${id}: ${err.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
    this.scan();
    this.log.info(`[voce] gata: ${downloaded} descărcate${failed ? `, ${failed} eșuate (verifică internetul și rulează npm run voices)` : ''}`);
    return { downloaded, failed };
  }
}
