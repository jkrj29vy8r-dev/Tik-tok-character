// Voce: ElevenLabs dacă există cheie; altfel overlay-ul folosește vocea browserului.
export class TTS {
  constructor({ apiKey, voiceId, model, log = console }) {
    this.enabled = Boolean(apiKey && voiceId);
    this.apiKey = apiKey;
    this.voiceId = voiceId;
    this.model = model;
    this.log = log;
  }

  /** @returns {Promise<string|null>} audio ca data-URI (mp3) sau null */
  async synth(text) {
    if (!this.enabled || !text) return null;
    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(this.voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': this.apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          body: JSON.stringify({
            text,
            model_id: this.model,
            language_code: 'ro',
            voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.6 },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) {
        this.log.warn(`[tts] ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      return `data:audio/mpeg;base64,${buf.toString('base64')}`;
    } catch (err) {
      this.log.warn(`[tts] ${err.message}`);
      return null;
    }
  }
}
