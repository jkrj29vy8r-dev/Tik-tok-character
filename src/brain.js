// Creierul lui Vlad: o cerere scurtă la Claude per „moment” de live.
// Fiecare cerere e independentă: promptul de sistem (stabil, în cache) + o fotografie a
// live-ului acum (energie, battle, chat, amintiri, ce a zis recent). Răspunsul e JSON strict.
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT } from './persona.js';

export const EMOTIONS = [
  'neutral', 'happy', 'ecstatic', 'smug', 'offended', 'angry', 'thirsty', 'dying', 'sad', 'scared', 'laughing', 'sleeping',
];
export const ACTIONS = ['none', 'bow', 'laugh', 'cape', 'glitch', 'rage', 'sleep', 'wake'];

const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['say', 'emotion', 'action', 'remember'],
  properties: {
    say: { type: 'string', description: 'Ce spune Vlad, cu voce tare. Text simplu, fără emoji.' },
    emotion: { type: 'string', enum: EMOTIONS },
    action: { type: 'string', enum: ACTIONS },
    remember: {
      type: 'array',
      description: 'Fapte utile, nesensibile, pe care un spectator le-a spus despre el.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['userId', 'fact'],
        properties: {
          userId: { type: 'string' },
          fact: { type: 'string' },
        },
      },
    },
  },
};

export class Brain {
  constructor({ apiKey, model, effort, log = console }) {
    this.enabled = Boolean(apiKey);
    this.model = model;
    this.effort = effort;
    this.log = log;
    this.busy = false;
    this.stats = { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, cacheRead: 0 };
    if (this.enabled) {
      this.client = new Anthropic({ apiKey, timeout: 25_000, maxRetries: 1 });
    }
  }

  /**
   * @param {string} task    Ce trebuie să facă Vlad acum (ex: „Răspunde la chat”).
   * @param {object} context Fotografia live-ului (vezi Director.snapshot()).
   * @returns {Promise<{say:string, emotion:string, action:string, remember:{userId:string,fact:string}[]}|null>}
   */
  async think(task, context) {
    if (!this.enabled) return null;
    this.busy = true;
    this.stats.calls += 1;
    try {
      const response = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 4000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
        output_config: {
          effort: this.effort,
          format: { type: 'json_schema', schema: RESPONSE_SCHEMA },
        },
        messages: [{ role: 'user', content: renderContext(task, context) }],
      });

      const u = response.usage || {};
      this.stats.inputTokens += u.input_tokens || 0;
      this.stats.outputTokens += u.output_tokens || 0;
      this.stats.cacheRead += u.cache_read_input_tokens || 0;

      if (response.stop_reason === 'refusal') {
        this.log.warn('[brain] refuz de la model, folosesc replică scriptată');
        this.stats.failures += 1;
        return null;
      }
      const text = response.content.find((b) => b.type === 'text')?.text;
      if (!text) return null;
      const out = JSON.parse(text);
      if (!out.emotion || !EMOTIONS.includes(out.emotion)) out.emotion = 'neutral';
      if (!out.action || !ACTIONS.includes(out.action)) out.action = 'none';
      if (!Array.isArray(out.remember)) out.remember = [];
      return out;
    } catch (err) {
      this.stats.failures += 1;
      if (err instanceof Anthropic.AuthenticationError) {
        this.log.error('[brain] cheia ANTHROPIC_API_KEY e invalidă — dezactivez AI-ul');
        this.enabled = false;
      } else if (err instanceof Anthropic.RateLimitError) {
        this.log.warn('[brain] rate limit — încerc mai târziu');
      } else if (err instanceof Anthropic.APIError) {
        this.log.warn(`[brain] eroare API ${err.status}: ${err.message}`);
      } else if (err instanceof SyntaxError) {
        this.log.warn('[brain] răspuns JSON invalid');
      } else {
        this.log.warn(`[brain] ${err.message}`);
      }
      return null;
    } finally {
      this.busy = false;
    }
  }
}

// Transformă starea live-ului într-un mesaj clar pentru model.
export function renderContext(task, c) {
  const lines = [];
  lines.push(`# SARCINA ACUM\n${task}`);
  lines.push(
    `# STAREA TA\nEnergie: ${Math.round(c.energy)}% (${c.moodLabel})\nCastel: ${c.castle.level.name}` +
      (c.castle.next
        ? ` — mai sunt ${c.castle.next.min - c.castle.totalCoins} monede până la „${c.castle.next.name}” (deblochează ${c.castle.next.unlock})`
        : ' — nivel maxim') +
      `\nSpectatori acum: ${c.viewerCount ?? 'necunoscut'}`,
  );
  if (c.punishment) lines.push(`# PEDEAPSĂ ACTIVĂ (respect-o în tot ce spui)\n${c.punishment}`);
  if (c.battle?.active) {
    const b = c.battle;
    const secLeft = b.endsAt ? Math.max(0, Math.round((b.endsAt - Date.now()) / 1000)) : null;
    lines.push(
      `# BATTLE ÎN DESFĂȘURARE\nAdversar: ${b.opponent}\nScor: noi ${b.myScore} — ei ${b.theirScore}` +
        (secLeft !== null ? `\nTimp rămas: ~${secLeft}s` : ''),
    );
  }
  if (c.people?.length) {
    lines.push(
      '# OAMENII DIN ACEST MOMENT\n' +
        c.people
          .map(
            (p) =>
              `- ${p.name} (userId ${p.userId}) — ${p.rank}, ${p.coins} monede total, vizita nr. ${p.visits}` +
              (p.notes?.length ? `; amintiri: ${p.notes.join(' | ')}` : ''),
          )
          .join('\n'),
    );
  }
  if (c.event) lines.push(`# CE S-A ÎNTÂMPLAT\n${c.event}`);
  if (c.chat?.length) {
    lines.push(
      '# CHAT NOU (alege 1–2)\n' + c.chat.map((m) => `- ${m.name} [${m.rank}]: ${m.text}`).join('\n'),
    );
  }
  if (c.operatorNote) lines.push(`# NOTĂ DE LA OPERATOR (prioritară)\n${c.operatorNote}`);
  if (c.recent?.length) {
    lines.push('# CE AI SPUS RECENT (nu repeta)\n' + c.recent.map((s) => `- ${s}`).join('\n'));
  }
  return lines.join('\n\n');
}
