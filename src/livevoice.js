// Voce în timp real pentru replicile scrise de AI (nume, răspunsuri, caterincă).
// Folosește vocile neuronale Microsoft (gratuit, fără cheie). Replicile fixe rămân pe vocea Higgsfield.
import pkg from 'msedge-tts';

const { MsEdgeTTS, OUTPUT_FORMAT } = pkg;

export class LiveVoice {
  constructor({ voice = 'ro-RO-EmilNeural', pitch = '-12%', rate = '-6%', log = console } = {}) {
    this.voice = voice;
    this.prosody = { pitch, rate };
    this.log = log;
    this.enabled = true;
    this.tts = null;
    this.failures = 0;
  }

  async connect() {
    this.tts = new MsEdgeTTS();
    await this.tts.setMetadata(this.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  }

  /** @returns {Promise<string|null>} mp3 ca data-URI, sau null dacă nu merge */
  async synth(text) {
    if (!this.enabled || !text) return null;
    try {
      if (!this.tts) await this.connect();
      const buf = await withTimeout(this.collect(text), 12_000);
      this.failures = 0;
      return `data:audio/mpeg;base64,${buf.toString('base64')}`;
    } catch (err) {
      this.failures += 1;
      this.tts = null; // reconectare la următoarea replică
      this.log.warn(`[voce live] ${err.message}`);
      if (this.failures >= 5) {
        this.enabled = false;
        this.log.warn('[voce live] dezactivată după 5 erori la rând — replicile AI apar doar ca subtitrare');
      }
      return null;
    }
  }

  collect(text) {
    return new Promise((resolve, reject) => {
      const { audioStream } = this.tts.toStream(escapeXml(text), this.prosody);
      const chunks = [];
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => (chunks.length ? resolve(Buffer.concat(chunks)) : reject(new Error('fără audio'))));
      audioStream.on('error', reject);
    });
  }
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

function escapeXml(s) {
  return String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}
