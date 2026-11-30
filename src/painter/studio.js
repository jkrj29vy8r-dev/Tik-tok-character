// Studioul lui Meowcasso: primește evenimentele din live (gifturi, tap-tap, follow, intrări, chat),
// ține coada de oameni care așteaptă să fie pictați și îi spune overlay-ului ce să deseneze.
//
//   1–9 monede      → SKETCH   (schiță: desenează giftul primit, ex. un trandafir)
//   10–99 monede    → TAG      (graffiti: numele omului scris cu spray pe perete)
//   100–999 monede  → PORTRAIT (îi pictează poza de profil și o agață pe Wall of Fame)
//   1000+ monede    → LEGEND   (portret cu ramă de aur, confetti, „Masterpiece of the day”)
//
// Gratuit: tap-tap umple găleata de vopsea (la prag: SPLASH + schiță gratuită pentru cel mai harnic),
// follow / share / intrare = alertă pe ecran, o culoare scrisă în chat = schimbă culoarea pânzei.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { LINES, findColor, isGreeting, COLOR_HEX } from './lines.js';
import { isClean } from '../moderation.js';

export const TIERS = ['sketch', 'tag', 'portrait', 'legend'];
export const TIER_LABEL = { sketch: 'quick sketch', tag: 'graffiti tag', portrait: 'portrait', legend: 'legendary portrait' };
const TIER_ICON = { sketch: '🌹', tag: '💎', portrait: '👑', legend: '🌈' };
const BASE_MS = { sketch: 7000, tag: 11000, portrait: 20000, legend: 28000 };
const WALL_SIZE = 6;

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** Nume scurt și curat pentru ecran și voce: „andrei_2009.ro” → „Andrei”. */
export function displayName(user) {
  const raw = (user?.nickname || '').trim() || (user?.uniqueId || '').trim();
  let n = raw
    .replace(/[@#_.\-|]+/g, ' ')
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|‍|️/gu, '')
    .replace(/\d{3,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!n || !isClean(n)) return 'my friend';
  n = n.split(' ').slice(0, 2).join(' ');
  if (n.length > 16) n = n.slice(0, 16).trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
}

export class Studio extends EventEmitter {
  constructor({ config, voice = null, dataDir, log = console }) {
    super();
    this.config = config;
    this.voice = voice;
    this.log = log;
    this.file = path.join(dataDir, 'painter.json');
    this.tiers = {
      tag: config.tierTag,
      portrait: config.tierPortrait,
      legend: config.tierLegend,
    };
    this.queue = [];
    this.current = null; // { job, startedAt, durationMs }
    this.paintTimer = null;
    this.streaks = new Map();
    this.speech = [];
    this.speaking = null;
    this.speakTimer = null;
    this.voiceCache = new Map();
    this.muted = false;
    this.paused = false;
    this.color = 'rainbow';
    this.colorBy = null;
    this.colorAt = 0;
    this.taps = { count: 0, by: new Map() };
    // Borcanul cu gifturi al live-ului de azi (doar afișare: total, cel mai generos, ce gifturi au venit)
    this.session = { coins: 0, by: new Map(), jar: [], jarCount: 0 };
    this.latestFollower = null;
    this.lastSaid = new Map();
    this.lastJoinVoice = 0;
    this.lastHello = 0;
    this.lastActivity = Date.now();
    this.idleTimer = null;
    this.seq = 0;
    this.tiktok = { connected: false, via: null };
    this.stats = { wall: [], paintedTotal: 0, day: today(), paintedToday: 0, bucket: 0, progress: {} };
    this.load();
    this.taps.count = this.stats.bucket || 0;
  }

  // ── Persistență: Wall of Fame + contoare ──
  load() {
    try {
      const s = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.stats = { ...this.stats, ...s, wall: Array.isArray(s.wall) ? s.wall.slice(0, WALL_SIZE) : [] };
      if (!s.progress || typeof s.progress !== 'object') this.stats.progress = {};
    } catch { /* prima pornire */ }
    if (this.stats.day !== today()) { this.stats.day = today(); this.stats.paintedToday = 0; this.stats.progress = {}; }
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify({ ...this.stats, bucket: this.taps.count }));
      } catch (err) { this.log.warn(`[studio] nu pot salva: ${err.message}`); }
    }, 500);
  }

  start() {
    this.idleTimer = setInterval(() => this.idleTick(), 1000);
    this.broadcastState();
  }

  stop() {
    clearInterval(this.idleTimer);
    clearTimeout(this.paintTimer);
    clearTimeout(this.speakTimer);
    for (const s of this.streaks.values()) clearTimeout(s.timer);
    this.saveNow();
  }

  saveNow() {
    clearTimeout(this.saveTimer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify({ ...this.stats, bucket: this.taps.count }));
    } catch { /* ignorăm */ }
  }

  tierFor(coins) {
    if (coins >= this.tiers.legend) return 'legend';
    if (coins >= this.tiers.portrait) return 'portrait';
    if (coins >= this.tiers.tag) return 'tag';
    return 'sketch';
  }

  person(user) {
    const avatar = user?.avatar ? String(user.avatar) : null;
    return {
      id: String(user?.userId ?? user?.uniqueId ?? 'anon'),
      name: displayName(user),
      avatar: avatar && /^https?:\/\//.test(avatar) ? `/api/avatar?u=${encodeURIComponent(avatar)}` : (avatar?.startsWith('/') ? avatar : null),
    };
  }

  // ── Evenimente din live ──
  handle(e) {
    if (!e || !e.type) return;
    this.lastActivity = Date.now();
    switch (e.type) {
      case 'gift': return this.onGift(e);
      case 'like': return this.onLike(e);
      case 'follow': return this.onSocial('follow', e.user);
      case 'share': return this.onSocial('share', e.user);
      case 'join': return this.onJoin(e.user);
      case 'chat': return this.onChat(e);
      case 'viewers': this.viewers = e.count; return undefined;
      default: return undefined;
    }
  }

  onGift(e) {
    const key = e.streakKey || `${e.user?.userId}|${e.giftName}`;
    if (e.streaking) {
      // Combo în desfășurare: așteptăm finalul (sau 5 secunde de pauză).
      const prev = this.streaks.get(key);
      clearTimeout(prev?.timer);
      const timer = setTimeout(() => { this.streaks.delete(key); this.addGift(e); }, 5000);
      this.streaks.set(key, { e, timer });
      this.emit('overlay', { kind: 'combo', person: this.person(e.user), gift: e.giftName, count: e.count });
      return;
    }
    const prev = this.streaks.get(key);
    if (prev) { clearTimeout(prev.timer); this.streaks.delete(key); }
    this.addGift(e);
  }

  addGift(e) {
    const person = this.person(e.user);
    const coins = Math.max(1, Number(e.coins) || 1);
    this.emitLog(`🎁 ${person.name}: ${e.giftName} ×${e.count || 1} (${coins} monede)`);
    this.session.coins += coins;
    const tally = this.session.by.get(person.id) || { person, coins: 0 };
    tally.coins += coins;
    tally.person = person;
    this.session.by.set(person.id, tally);
    for (let i = 0; i < Math.min(12, e.count || 1); i += 1) { this.session.jar.push(String(e.giftName || 'Rose')); this.session.jarCount += 1; }
    if (this.session.jar.length > 90) this.session.jar = this.session.jar.slice(-90);
    // Monedele fiecărui om se adună pe tot live-ul (până la miezul nopții). Când ajung la pragul de
    // portret, următorul lui desen devine portret, iar contorul o ia de la zero.
    if (this.stats.day !== today()) { this.stats.day = today(); this.stats.paintedToday = 0; this.stats.progress = {}; }
    const progress = (this.stats.progress[person.id] || 0) + coins;
    let tier = this.tierFor(coins) === 'tag' ? 'tag' : 'sketch';
    let unlocked = false;
    if (progress >= this.tiers.portrait) {
      tier = progress >= this.tiers.legend ? 'legend' : 'portrait';
      unlocked = coins < this.tiers.portrait; // a ajuns la portret adunând gifturi mai mici
      delete this.stats.progress[person.id];
    } else {
      this.stats.progress[person.id] = progress;
    }
    this.save();

    // Dacă omul e deja la coadă și n-a început pictura, îi adunăm desenele într-unul singur (și poate primește upgrade).
    const waiting = this.queue.find((j) => j.person.id === person.id && !j.free);
    if (waiting) {
      const before = waiting.tier;
      waiting.coins += coins;
      waiting.count += e.count || 1;
      waiting.tier = maxTier(waiting.tier, tier, this.tierFor(waiting.coins) === 'tag' ? 'tag' : 'sketch');
      if (person.avatar) waiting.person.avatar = person.avatar;
      if (TIERS.indexOf(waiting.tier) > TIERS.indexOf(before)) {
        this.emit('overlay', { kind: 'alert', type: 'upgrade', person, text: `UPGRADE → ${TIER_LABEL[waiting.tier].toUpperCase()}`, icon: TIER_ICON[waiting.tier] });
        this.say(unlocked ? 'unlocked' : 'upgrade', { name: person.name, tier: TIER_LABEL[waiting.tier] }, { priority: 2 });
      } else this.emitProgress(person);
      this.broadcastState();
      return;
    }
    const job = {
      id: `j${Date.now().toString(36)}${(this.seq++).toString(36)}`,
      person,
      tier,
      coins,
      gift: String(e.giftName || 'Rose'),
      count: e.count || 1,
      color: this.color,
      unlocked,
      at: Date.now(),
    };
    if (!unlocked) this.emitProgress(person);
    this.enqueue(job);
  }

  /** Cât mai are omul până la portret (pentru bara de pe ecran). */
  progressOf(id) {
    const n = this.stats.progress[id] || 0;
    return n > 0 ? { n, goal: this.tiers.portrait } : null;
  }

  emitProgress(person) {
    const pr = this.progressOf(person.id);
    if (pr) this.emit('overlay', { kind: 'progress', person, ...pr });
  }

  enqueue(job) {
    this.queue.push(job);
    if (job.unlocked) {
      this.emit('overlay', { kind: 'alert', type: 'upgrade', person: job.person, text: `${TIER_LABEL[job.tier].toUpperCase()} UNLOCKED!`, icon: TIER_ICON[job.tier] });
      this.say('unlocked', { name: job.person.name, tier: TIER_LABEL[job.tier] }, { priority: 3 });
    } else if (job.tier !== 'sketch') {
      this.emit('overlay', { kind: 'alert', type: 'gift', person: job.person, text: TIER_LABEL[job.tier].toUpperCase(), icon: TIER_ICON[job.tier] });
    }
    if (this.current || this.paused) {
      if (job.tier !== 'sketch' && !job.unlocked) this.say('queued', { name: job.person.name, tier: TIER_LABEL[job.tier] }, { priority: 1, maxAgeMs: 15000 });
      if (this.queue.length === 8) this.say('busy', {}, { priority: 0 });
    }
    this.broadcastState();
    this.next();
  }

  onLike(e) {
    const n = Math.max(0, Number(e.count) || 0);
    if (!n) return;
    const p = e.user ? this.person(e.user) : null;
    if (p) {
      const prev = this.taps.by.get(p.id) || { person: p, n: 0 };
      prev.n += n;
      this.taps.by.set(p.id, prev);
    }
    this.taps.count += n;
    this.emit('overlay', { kind: 'taps', count: n, bucket: this.taps.count, goal: this.config.likesPerSplash });
    if (this.taps.count >= this.config.likesPerSplash) {
      this.taps.count = 0;
      const top = [...this.taps.by.values()].sort((a, b) => b.n - a.n)[0];
      this.taps.by.clear();
      this.emit('overlay', { kind: 'splash', person: top?.person || null });
      if (top) {
        this.say('splash', { name: top.person.name }, { priority: 3 });
        this.enqueue({
          id: `f${Date.now().toString(36)}${(this.seq++).toString(36)}`,
          person: top.person, tier: 'sketch', coins: 0, gift: 'Splash', count: 1, color: this.color, free: true, at: Date.now(),
        });
      }
    }
    this.save();
    this.broadcastState();
  }

  onSocial(type, user) {
    if (!user) return;
    const person = this.person(user);
    if (type === 'follow') { this.latestFollower = person; this.broadcastState(); }
    this.emit('overlay', { kind: 'alert', type, person, text: type === 'follow' ? 'NEW FAN!' : 'SHARED THE STUDIO!', icon: type === 'follow' ? '⭐' : '🚀' });
    this.say(type, { name: person.name }, { priority: 2, maxAgeMs: 20000 });
    this.emitLog(`${type === 'follow' ? '⭐ follow' : '🚀 share'}: ${person.name}`);
  }

  onJoin(user) {
    if (!user) return;
    const person = this.person(user);
    this.emit('overlay', { kind: 'join', person });
    // Vocea salută cel mult o dată la 10 secunde, ca să nu acopere restul.
    if (Date.now() - this.lastJoinVoice > 10_000 && this.speech.length < 2) {
      this.lastJoinVoice = Date.now();
      this.say('join', { name: person.name }, { priority: 0, maxAgeMs: 8000 });
    }
  }

  onChat(e) {
    const text = String(e.text || '');
    const person = this.person(e.user);
    const color = findColor(text);
    if (color && Date.now() - this.colorAt > 3000) {
      this.colorAt = Date.now();
      this.color = color;
      this.colorBy = person.name;
      this.emit('overlay', { kind: 'color', color, hex: COLOR_HEX[color], person });
      if (Math.random() < 0.5) this.say('color', { name: person.name, color }, { priority: 0, maxAgeMs: 8000 });
      this.broadcastState();
      return;
    }
    if (isGreeting(text) && Date.now() - this.lastHello > 15_000 && this.speech.length === 0) {
      this.lastHello = Date.now();
      this.say('hello', { name: person.name }, { priority: 0, maxAgeMs: 6000 });
    }
  }

  // ── Pictura ──
  durationFor(job) {
    const n = this.queue.length;
    let f = 1;
    if (job.tier === 'sketch' || job.tier === 'tag') f = n > 8 ? 0.55 : n > 4 ? 0.75 : 1;
    else if (job.tier === 'portrait') f = n > 6 ? 0.8 : 1;
    return Math.round(BASE_MS[job.tier] * f);
  }

  next() {
    if (this.current || this.paused || !this.queue.length) return;
    const job = this.queue.shift();
    const durationMs = this.durationFor(job);
    this.current = { job, startedAt: Date.now(), durationMs };
    this.emit('overlay', { kind: 'paint', job, durationMs, elapsedMs: 0 });
    const vars = { name: job.person.name, gift: job.gift, tier: TIER_LABEL[job.tier] };
    if (job.tier === 'sketch') {
      if (!job.free) this.say(job.count >= 5 ? 'sketchStartMany' : 'sketchStart', vars, { priority: 1, maxAgeMs: 9000 });
    } else {
      this.say(`${job.tier}Start`, vars, { priority: job.tier === 'tag' ? 1 : 3 });
    }
    this.emitLog(`🎨 pictez: ${job.person.name} → ${TIER_LABEL[job.tier]} (${Math.round(durationMs / 1000)}s)`);
    this.broadcastState();
    this.paintTimer = setTimeout(() => this.finish(), durationMs);
  }

  finish(skipped = false) {
    clearTimeout(this.paintTimer);
    const cur = this.current;
    if (!cur) return;
    const { job } = cur;
    this.current = null;
    this.emit('overlay', { kind: 'paintDone', jobId: job.id, skipped });
    if (!skipped) {
      this.stats.paintedTotal += 1;
      if (this.stats.day !== today()) { this.stats.day = today(); this.stats.paintedToday = 0; this.stats.progress = {}; }
      this.stats.paintedToday += 1;
      const vars = { name: job.person.name };
      if (job.tier === 'portrait' || job.tier === 'legend') {
        this.stats.wall.unshift({ id: job.id, name: job.person.name, avatar: job.person.avatar, tier: job.tier, at: Date.now(), thumb: null });
        this.stats.wall = this.stats.wall.slice(0, WALL_SIZE);
        this.wallChanged();
        this.say(`${job.tier}Done`, vars, { priority: 3 });
      } else if (job.tier === 'tag') {
        this.say('tagDone', vars, { priority: 1, maxAgeMs: 8000 });
      }
      this.save();
    }
    this.broadcastState();
    // O mică pauză între picturi, ca să se vadă rezultatul.
    const gap = skipped ? 300 : job.tier === 'sketch' ? 1600 : 3200;
    setTimeout(() => this.next(), gap);
  }

  /** Overlay-ul trimite miniatura picturii, ca Wall of Fame să rămână și după restart. */
  setThumb(jobId, dataUrl) {
    if (typeof dataUrl !== 'string' || !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 150_000) return;
    const item = this.stats.wall.find((w) => w.id === jobId);
    if (!item || item.thumb) return;
    item.thumb = dataUrl;
    this.save();
    this.wallChanged();
  }

  // ── Vocea ──
  say(category, vars = {}, { priority = 1, maxAgeMs = 25000 } = {}) {
    const list = LINES[category];
    if (!list?.length) return;
    // nu repetăm aceeași replică de două ori la rând
    const last = this.lastSaid.get(category);
    const options = list.length > 1 ? list.filter((l) => l !== last) : list;
    const line = rand(options);
    this.lastSaid.set(category, line);
    this.sayText(fill(line, vars), { priority, maxAgeMs, name: vars.name });
  }

  sayText(text, { priority = 1, maxAgeMs = 25000, name = '' } = {}) {
    if (!text) return;
    // coada de vorbire: cele importante în față; cele mici expiră dacă e aglomerat
    this.speech.push({ text, priority, name, at: Date.now(), maxAgeMs });
    this.speech.sort((a, b) => b.priority - a.priority || a.at - b.at);
    if (this.speech.length > 6) this.speech = this.speech.slice(0, 6);
    this.pumpSpeech();
  }

  async pumpSpeech() {
    if (this.speaking) return;
    const now = Date.now();
    this.speech = this.speech.filter((s) => now - s.at < s.maxAgeMs);
    const item = this.speech.shift();
    if (!item) return;
    const id = `s${(this.seq++).toString(36)}`;
    this.speaking = { id, text: item.text };
    let audio = null;
    if (this.voice && !this.muted) {
      audio = this.voiceCache.get(item.text) || null;
      if (!audio) {
        audio = await this.voice.synth(item.text);
        // păstrăm în memorie replicile fără nume (se repetă des)
        if (audio && !item.name) {
          this.voiceCache.set(item.text, audio);
          if (this.voiceCache.size > 120) this.voiceCache.delete(this.voiceCache.keys().next().value);
        }
      }
    }
    if (this.speaking?.id !== id) return;
    this.emit('overlay', { kind: 'speak', id, text: item.text, audio, muted: this.muted });
    this.emit('log', { kind: 'speech', text: item.text, voice: Boolean(audio) });
    const words = item.text.split(/\s+/).length;
    const est = Math.max(2200, (words / 2.6) * 1000);
    clearTimeout(this.speakTimer);
    this.speakTimer = setTimeout(() => this.speechDone(id), est + 6000); // siguranță dacă overlay-ul nu răspunde
  }

  speechDone(id) {
    if (!this.speaking || this.speaking.id !== id) return;
    clearTimeout(this.speakTimer);
    this.speaking = null;
    this.lastSpoke = Date.now();
    setTimeout(() => this.pumpSpeech(), 350);
  }

  idleTick() {
    // Linia de expirare a combo-urilor, idle etc. Vorbește singur când e liniște.
    const quietFor = Date.now() - Math.max(this.lastSpoke || 0, this.lastActivity - 4000);
    if (!this.speaking && !this.speech.length && quietFor > this.config.idleAfterSec * 1000) {
      this.lastSpoke = Date.now();
      this.say('idle', {}, { priority: 0, maxAgeMs: 5000 });
    }
  }

  // ── Operator (panoul de control) ──
  operator(cmd) {
    switch (cmd.action) {
      case 'skip': return this.finish(true);
      case 'remove':
        this.queue = this.queue.filter((j) => j.id !== cmd.id);
        return this.broadcastState();
      case 'up': {
        const i = this.queue.findIndex((j) => j.id === cmd.id);
        if (i > 0) [this.queue[i - 1], this.queue[i]] = [this.queue[i], this.queue[i - 1]];
        return this.broadcastState();
      }
      case 'clearQueue':
        this.queue = [];
        return this.broadcastState();
      case 'pause':
        this.paused = Boolean(cmd.on);
        if (!this.paused) this.next();
        return this.broadcastState();
      case 'mute':
        this.muted = Boolean(cmd.on);
        if (this.muted) this.stopSpeech();
        return this.broadcastState();
      case 'stopSpeech': return this.stopSpeech();
      case 'say': {
        const text = String(cmd.text || '').replace(/\s+/g, ' ').trim().slice(0, 220);
        if (text) this.sayText(text, { priority: 5, maxAgeMs: 60000, name: 'op' });
        return undefined;
      }
      case 'line':
        return this.say(cmd.category, { name: String(cmd.name || 'my friend').slice(0, 20) }, { priority: 4 });
      case 'removeWall':
        this.stats.wall = this.stats.wall.filter((w) => w.id !== cmd.id);
        this.save();
        this.wallChanged();
        return this.broadcastState();
      case 'clearWall':
        this.stats.wall = [];
        this.save();
        this.wallChanged();
        return this.broadcastState();
      case 'bucket':
        this.taps.count = Math.max(0, Math.min(this.config.likesPerSplash - 1, Number(cmd.value) || 0));
        return this.broadcastState();
      default: return undefined;
    }
  }

  stopSpeech() {
    this.speech = [];
    if (this.speaking) {
      const { id } = this.speaking;
      this.emit('overlay', { kind: 'stop' });
      this.speechDone(id);
    }
  }

  emitLog(text) { this.emit('log', { kind: 'info', text }); }

  snapshot() {
    return {
      kind: 'state',
      queue: this.queue.map(({ id, person, tier, count, gift, free }) => ({ id, person, tier, count, gift, free: Boolean(free), progress: this.progressOf(person.id) })),
      current: this.current ? { job: this.current.job, progress: this.progressOf(this.current.job.person.id), durationMs: this.current.durationMs, elapsedMs: Date.now() - this.current.startedAt } : null,
      wall: this.stats.wall.map(({ thumb, ...w }) => ({ ...w, hasThumb: Boolean(thumb) })),
      paintedToday: this.stats.paintedToday,
      paintedTotal: this.stats.paintedTotal,
      bucket: this.taps.count,
      goal: this.config.likesPerSplash,
      color: this.color,
      colorHex: COLOR_HEX[this.color],
      colorBy: this.colorBy,
      tiers: this.tiers,
      muted: this.muted,
      paused: this.paused,
      voice: Boolean(this.voice?.enabled),
      tiktok: this.tiktok,
      sim: Boolean(this.simOn),
      session: {
        coins: this.session.coins,
        top: [...this.session.by.values()].sort((a, b) => b.coins - a.coins)[0] || null,
        jar: this.session.jar,
        jarCount: this.session.jarCount,
      },
      latestFollower: this.latestFollower,
    };
  }

  /** Wall of Fame cu miniaturi (mai mare): trimis doar când se schimbă peretele. */
  wallMessage() {
    return { kind: 'wall', items: this.stats.wall };
  }

  wallChanged() {
    this.emit('overlay', this.wallMessage());
  }

  broadcastState() {
    clearTimeout(this.stateTimer);
    this.stateTimer = setTimeout(() => this.emit('overlay', this.snapshot()), 30);
  }
}

function maxTier(...tiers) {
  return tiers.reduce((a, b) => (TIERS.indexOf(b) > TIERS.indexOf(a) ? b : a), 'sketch');
}

function today() {
  return new Date().toISOString().slice(0, 10);
}
