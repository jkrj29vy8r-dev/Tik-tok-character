// Regizorul: primește evenimentele live-ului, decide ce spune Vlad și când,
// ține energia, battle-ul, nivelul castelului și trimite totul către overlay.
import { EventEmitter } from 'node:events';
import {
  LINES, PUNISHMENTS, IDLE_SEEDS, pick, fill, speakableName,
} from './persona.js';
import {
  ENERGY, energyMood, MOOD_LABELS, rankFor, nextRank, castleFor, giftRole,
} from './economy.js';
import { sanitizeIncoming, sanitizeOutgoing } from './moderation.js';

// Priorități: număr mic = mai important.
export const P = { CRITICAL: 0, BIG_GIFT: 1, GIFT: 2, BATTLE: 2, SOCIAL: 3, CHAT: 4, IDLE: 5 };

const MAX_QUEUE = 8;
const RECENT_LINES = 8;
const SMALL_GIFT_WINDOW_MS = 2500;
const SOCIAL_FLUSH_MS = 15_000;
const LIKE_MILESTONE = 1000;
const PUNISHMENT_MS = 5 * 60_000;
const BATTLE_HYPE_EVERY_MS = 14_000;

export class Director extends EventEmitter {
  constructor({ brain, tts, memory, config, log = console, now = () => Date.now() }) {
    super();
    this.brain = brain;
    this.tts = tts;
    this.memory = memory;
    this.config = config;
    this.log = log;
    this.now = now;

    this.energy = clamp(memory.castle.energy ?? 60, 0, ENERGY.max);
    this.queue = [];
    this.speaking = null;
    this.muted = false;
    this.recent = [];
    this.pendingChat = [];
    this.smallGifts = [];
    this.smallGiftTimer = null;
    this.social = { follow: [], share: [] };
    this.lastSocialFlush = this.now();
    this.lastSpokeAt = this.now();
    this.lastChatReplyAt = 0;
    this.lastLikeMilestone = 0;
    this.viewerCount = null;
    this.session = new Map(); // userId -> monede în acest live
    this.recentGifts = [];
    this.battle = { active: false };
    this.punishment = null;
    this.operatorNote = null;
    this.greeted = new Set();
    this.castleIndex = castleFor(memory.castle.totalCoins).index;
    this._id = 0;
    this._lastBroadcast = 0;
  }

  // ── Ciclu de viață ───────────────────────────────────────────────────────
  start() {
    this.memory.castle.lives = (this.memory.castle.lives || 0) + 1;
    this.memory.save();
    this.timer = setInterval(() => this.tick(), 1000);
    this.say(
      this.energy > 0
        ? 'Bună seara, muritorilor! Contele Vlad s-a trezit. Intrați în castel, dar ștergeți-vă picioarele de usturoi.'
        : pick(LINES.sleep),
      { priority: P.CRITICAL, emotion: this.energy > 0 ? 'smug' : 'sleeping', action: this.energy > 0 ? 'cape' : 'sleep' },
    );
    this.broadcastState(true);
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.smallGiftTimer);
    this.memory.castle.energy = this.energy;
    this.memory.flush();
  }

  get mood() {
    return energyMood(this.energy);
  }

  // ── Intrare: evenimente normalizate (vezi sources/) ─────────────────────
  handle(ev) {
    try {
      switch (ev.type) {
        case 'chat': return this.onChat(ev);
        case 'question': return this.onChat({ ...ev, text: `(întrebare) ${ev.text}` });
        case 'gift': return this.onGift(ev);
        case 'like': return this.onLike(ev);
        case 'follow': return this.onSocial('follow', ev);
        case 'share': return this.onSocial('share', ev);
        case 'join': return this.onJoin(ev);
        case 'viewers': this.viewerCount = ev.count; return undefined;
        case 'battleStart': return this.onBattleStart(ev);
        case 'battleScore': return this.onBattleScore(ev);
        case 'battleEnd': return this.onBattleEnd(ev);
        default: return undefined;
      }
    } catch (err) {
      this.log.error(`[director] eroare la ${ev.type}: ${err.stack || err.message}`);
      return undefined;
    }
  }

  onChat({ user, text }) {
    const v = this.memory.touch(user);
    const clean = sanitizeIncoming(text);
    this.emit('overlay', { kind: 'chat', name: speakableName(user.nickname, user.uniqueId), text: clean ?? '•••' });
    if (!clean) return;

    const cmd = clean.trim().toLowerCase();
    if (cmd === '!rang' || cmd === '!rank') return this.replyRank(user, v);
    if (cmd === '!castel') return this.replyCastle();

    this.pendingChat.push({ user, text: clean, at: this.now(), weight: chatWeight(clean, v) });
    if (this.pendingChat.length > 30) this.pendingChat.splice(0, this.pendingChat.length - 30);
  }

  onGift(ev) {
    if (ev.streaking) {
      // Streak în desfășurare: doar efect vizual, reacția vine la final.
      this.emit('overlay', { kind: 'giftStreak', name: speakableName(ev.user.nickname, ev.user.uniqueId), gift: ev.giftName, count: ev.count, image: ev.giftImage });
      return;
    }
    const coins = ev.coins;
    const res = this.memory.addCoins(ev.user, coins);
    const v = res?.viewer;
    const name = speakableName(ev.user.nickname, ev.user.uniqueId);
    this.session.set(ev.user.userId, (this.session.get(ev.user.userId) || 0) + coins);
    if (this.battle.active) {
      this.battle.contributors[ev.user.userId] = (this.battle.contributors[ev.user.userId] || 0) + coins;
    }
    this.recentGifts.unshift({ name, gift: ev.giftName, count: ev.count, coins, at: this.now() });
    this.recentGifts.length = Math.min(this.recentGifts.length, 6);

    this.emit('overlay', { kind: 'alert', tier: tierFor(coins), name, gift: ev.giftName, count: ev.count, coins, image: ev.giftImage });

    // Trezire din sicriu: gifturile se adună până ajung la pragul de trezire.
    if (this.energy <= 0) {
      this.wakeBank = (this.wakeBank || 0) + coins;
      if (this.wakeBank >= ENERGY.wakeCoins) {
        this.energy = clamp(35 + this.wakeBank * ENERGY.perCoin, 0, ENERGY.max);
        this.wakeBank = 0;
        this.react(
          `${name} ți-a trimis ${ev.count}x ${ev.giftName} (${coins} monede) și TE-A TREZIT din sicriu. Resurecție epică, mulțumește-i ca unui salvator.`,
          fill(pick(LINES.wake), { name }), { priority: P.CRITICAL, emotion: 'ecstatic', action: 'wake', people: [v] },
        );
      } else {
        this.emit('overlay', { kind: 'wakeProgress', progress: this.wakeBank / ENERGY.wakeCoins });
      }
      this.checkCastleLevel();
      this.broadcastState(true);
      return;
    }
    this.addEnergy(coins * ENERGY.perCoin);

    // Ceremonie doar pentru rangurile mari; „Slugă” (primul gift) intră în mulțumirile normale.
    if (res?.rankUp && res.viewer.coins >= 100) {
      this.react(
        `${name} tocmai a urcat la rangul „${res.rankUp}” cu un ${ev.giftName}. Înnobilează-l solemn, ca la o ceremonie.`,
        `${name}, prin puterea Contelui, te ridic la rangul de ${res.rankUp}!`,
        { priority: P.BIG_GIFT, emotion: 'ecstatic', action: 'bow', people: [v] },
      );
    } else if (giftRole(ev.giftName) === 'garlic') {
      this.say(fill(pick(LINES.garlic), { name }), { priority: P.GIFT, emotion: 'offended', action: 'rage' });
    } else if (coins >= this.config.aiGiftThreshold) {
      this.react(
        `${name} ți-a trimis ${ev.count}x ${ev.giftName} (${coins} monede). Reacție mare, personalizată, teatrală.` +
          (this.battle.active ? ' Suntem în battle — leagă darul de luptă.' : ''),
        fill(pick(LINES.giftCombo), { name, gift: ev.giftName, count: ev.count }),
        { priority: P.BIG_GIFT, emotion: 'ecstatic', action: 'cape', people: [v] },
      );
    } else {
      this.queueSmallGift(name, ev);
    }
    this.checkCastleLevel();
  }

  queueSmallGift(name, ev) {
    this.smallGifts.push({ name, gift: ev.giftName, count: ev.count });
    if (this.smallGiftTimer) return;
    this.smallGiftTimer = setTimeout(() => {
      this.smallGiftTimer = null;
      const batch = this.smallGifts.splice(0);
      if (!batch.length) return;
      const names = [...new Set(batch.map((b) => b.name))];
      let text;
      if (names.length === 1) {
        const total = batch.reduce((s, b) => s + b.count, 0);
        text = total > 1
          ? fill(pick(LINES.giftCombo), { name: names[0], gift: batch[0].gift, count: total })
          : fill(pick(LINES.giftSmall), { name: names[0], gift: batch[0].gift });
      } else {
        text = fill(pick(LINES.giftGroup), { names: joinNames(names) });
      }
      this.say(text, { priority: P.GIFT, emotion: 'happy', action: 'bow' });
    }, SMALL_GIFT_WINDOW_MS);
  }

  onLike({ user, count, total }) {
    this.addEnergy((count / 100) * ENERGY.perLikeBatch);
    if (this.mood !== 'sleeping' && total && Math.floor(total / LIKE_MILESTONE) > this.lastLikeMilestone) {
      this.lastLikeMilestone = Math.floor(total / LIKE_MILESTONE);
      if (this.lastLikeMilestone > 0) {
        this.say(fill(pick(LINES.likes), { total: this.lastLikeMilestone * LIKE_MILESTONE }), { priority: P.SOCIAL, emotion: 'happy' });
      }
    }
    if (user) this.memory.touch(user);
  }

  onSocial(kind, { user }) {
    this.memory.touch(user);
    this.addEnergy(kind === 'follow' ? ENERGY.perFollow : ENERGY.perShare);
    const name = speakableName(user.nickname, user.uniqueId);
    if (!this.social[kind].includes(name)) this.social[kind].push(name);
    this.emit('overlay', { kind: 'social', type: kind, name });
  }

  onJoin({ user }) {
    const v = this.memory.touch(user);
    if (!v || this.greeted.has(v.userId)) return;
    // Salutăm doar oamenii care contează pentru castel: ranguri sau obișnuiți.
    if (v.coins >= 100 || v.visits >= 5) {
      this.greeted.add(v.userId);
      const rank = rankFor(v.coins);
      this.say(fill(pick(LINES.welcomeBack), { name: speakableName(v.nickname, v.uniqueId), rank }), {
        priority: P.SOCIAL, emotion: 'happy', action: 'bow',
      });
    }
  }

  // ── Battle ──────────────────────────────────────────────────────────────
  onBattleStart({ opponent, durationSec, battleId }) {
    if (this.battle.active && this.battle.battleId === battleId) return;
    const opp = opponent ? speakableName(opponent) : 'castelul vecin';
    this.battle = {
      active: true, battleId, opponent: opp, myScore: 0, theirScore: 0,
      startedAt: this.now(), endsAt: durationSec ? this.now() + durationSec * 1000 : null,
      contributors: {}, lastHypeAt: this.now(), lastLeader: 'tie', finalPushDone: false,
    };
    this.punishment = null;
    this.react(
      `Începe un battle împotriva lui ${opp}. Declară război teatral, cheamă supușii la apărarea castelului, salută-l elegant pe adversar.`,
      fill(pick(LINES.battleStart), { opponent: opp }),
      { priority: P.CRITICAL, emotion: 'angry', action: 'cape' },
    );
    this.broadcastState(true);
  }

  onBattleScore({ myScore, theirScore }) {
    if (!this.battle.active) return;
    const b = this.battle;
    b.myScore = myScore ?? b.myScore;
    b.theirScore = theirScore ?? b.theirScore;
    const leader = b.myScore > b.theirScore ? 'us' : b.myScore < b.theirScore ? 'them' : 'tie';
    if (leader !== b.lastLeader && leader !== 'tie') {
      b.lastLeader = leader;
      const t = leader === 'us'
        ? 'Tocmai am trecut în FAȚĂ în battle. Explozie de bucurie, scurt!'
        : 'Adversarul tocmai a trecut în față. Reacție dramatică scurtă, mobilizează castelul.';
      this.react(t, leader === 'us' ? 'Suntem în față! Castelul nu cade!' : 'Ne depășesc! La ziduri, supuși!', {
        priority: P.BATTLE, emotion: leader === 'us' ? 'ecstatic' : 'angry', action: leader === 'us' ? 'laugh' : 'rage',
      });
      b.lastHypeAt = this.now();
    }
    this.broadcastState(true);
  }

  onBattleEnd({ result, myScore, theirScore }) {
    if (!this.battle.active) return;
    const b = this.battle;
    if (myScore !== undefined) b.myScore = myScore;
    if (theirScore !== undefined) b.theirScore = theirScore;
    const res = result || (b.myScore > b.theirScore ? 'win' : b.myScore < b.theirScore ? 'lose' : 'draw');
    const top = Object.entries(b.contributors).sort((a, z) => z[1] - a[1]).slice(0, 3)
      .map(([id]) => this.memory.get(id)).filter(Boolean);
    const mvpNames = top.map((v) => speakableName(v.nickname, v.uniqueId));
    const mvp = mvpNames[0] || 'fiecare dintre voi';
    b.active = false;

    if (res === 'win') {
      this.react(
        `AI CÂȘTIGAT battle-ul cu ${b.myScore} la ${b.theirScore} împotriva lui ${b.opponent}. Discurs de victorie scurt; mulțumește pe nume: ${mvpNames.join(', ') || 'tuturor'}.`,
        fill(pick(LINES.battleWin), { mvp, opponent: b.opponent }),
        { priority: P.CRITICAL, emotion: 'ecstatic', action: 'cape', people: top },
      );
    } else if (res === 'lose') {
      const punishment = pick(PUNISHMENTS);
      this.punishment = { text: punishment, until: this.now() + PUNISHMENT_MS };
      this.react(
        `AI PIERDUT battle-ul (${b.myScore} la ${b.theirScore}) cu ${b.opponent}. Felicită-l elegant. Pedeapsa ta: ${punishment}. Anunț-o dramatic și începe s-o faci chiar acum.`,
        fill(pick(LINES.battleLose), { punishment }),
        { priority: P.CRITICAL, emotion: 'sad', action: 'glitch' },
      );
    } else {
      this.say(fill(pick(LINES.battleDraw), { opponent: b.opponent }), { priority: P.CRITICAL, emotion: 'smug' });
    }
    this.broadcastState(true);
  }

  // ── Bucla principală ────────────────────────────────────────────────────
  tick() {
    const now = this.now();
    // Energia scade încet
    if (this.energy > 0) {
      const before = this.mood;
      this.energy = Math.max(0, this.energy - ENERGY.decayPerMinute / 60);
      if (this.energy <= 0 && before !== 'sleeping') this.fallAsleep();
    }
    if (this.punishment && now > this.punishment.until) this.punishment = null;

    // Mulțumiri grupate pentru follow / share
    if (now - this.lastSocialFlush > SOCIAL_FLUSH_MS) {
      this.lastSocialFlush = now;
      for (const kind of ['follow', 'share']) {
        const names = this.social[kind].splice(0);
        if (names.length) this.say(fill(pick(LINES[kind]), { names: joinNames(names) }), { priority: P.SOCIAL, emotion: 'happy' });
      }
    }

    // Battle: finalul + hype periodic
    if (this.battle.active) {
      const b = this.battle;
      const left = b.endsAt ? (b.endsAt - now) / 1000 : null;
      if (left !== null && left < 30 && left > 0 && !b.finalPushDone) {
        b.finalPushDone = true;
        this.react(
          `Ultimele 30 de secunde din battle! Scor ${b.myScore}–${b.theirScore}. Strigă ultima ofensivă, energic și scurt.`,
          'Ultimele treizeci de secunde! Acum se scrie istoria castelului!',
          { priority: P.CRITICAL, emotion: 'angry', action: 'rage' },
        );
      } else if (left !== null && left < -20) {
        this.onBattleEnd({}); // n-am primit finalul de la TikTok
      } else if (now - b.lastHypeAt > BATTLE_HYPE_EVERY_MS && this.idleForSpeech()) {
        b.lastHypeAt = now;
        this.react(
          `Battle în curs (${b.myScore}–${b.theirScore} cu ${b.opponent}). O replică scurtă de hype, alt unghi decât înainte.`,
          null, { priority: P.BATTLE, emotion: 'smug', action: 'cape' },
        );
      }
    }

    // Chat cu AI
    if (
      this.mood !== 'sleeping' && this.pendingChat.length && this.idleForSpeech() && !this.brain.busy &&
      now - this.lastChatReplyAt > this.config.chatIntervalSec * 1000
    ) {
      this.replyToChat();
    }

    // Monolog când e liniște
    if (
      this.mood !== 'sleeping' && this.idleForSpeech() && !this.brain.busy && !this.pendingChat.length &&
      now - this.lastSpokeAt > this.config.idleAfterSec * 1000
    ) {
      this.lastSpokeAt = now;
      const seed = pick(IDLE_SEEDS);
      this.react(`E liniște în chat. ${seed}`, null, { priority: P.IDLE, emotion: 'smug' });
    }

    // Siguranță: dacă overlay-ul nu confirmă terminarea vorbirii
    if (this.speaking && now > this.speaking.deadline) this.speechDone(this.speaking.id);

    if (now - this._lastBroadcast > 1000) this.broadcastState();
  }

  idleForSpeech() {
    return !this.speaking && this.queue.length === 0;
  }

  async replyToChat() {
    this.lastChatReplyAt = this.now();
    const batch = this.pendingChat.splice(0);
    const best = batch.sort((a, b) => b.weight - a.weight).slice(0, 8);
    const chat = best.map((m) => {
      const v = this.memory.get(m.user.userId);
      return { name: speakableName(m.user.nickname, m.user.uniqueId), rank: rankFor(v?.coins || 0), text: m.text };
    });
    const people = uniqueViewers(best.map((m) => this.memory.get(m.user.userId)));
    const fallback = !this.brain.enabled && best[0]?.text.includes('?')
      ? fill(pick(LINES.fallbackChat), { name: chat[0].name })
      : null;
    await this.react('Răspunde la chat.', fallback, { priority: P.CHAT, emotion: 'neutral', people, chat });
  }

  // ── Reacții ─────────────────────────────────────────────────────────────
  // Cere AI-ului o replică; dacă nu merge, folosește replica scriptată (dacă există).
  async react(task, fallbackText, { priority, emotion = 'neutral', action = 'none', people = [], chat } = {}) {
    if (!this.brain.enabled) {
      if (fallbackText) this.say(fallbackText, { priority, emotion, action });
      return;
    }
    const ctx = this.snapshot({ people, chat });
    if (this.operatorNote) {
      ctx.operatorNote = this.operatorNote;
      this.operatorNote = null;
    }
    const out = await this.brain.think(task, ctx);
    if (out?.say) {
      for (const r of out.remember || []) this.memory.remember(r.userId, r.fact);
      this.say(out.say, { priority, emotion: out.emotion || emotion, action: out.action !== 'none' ? out.action : action });
    } else if (fallbackText) {
      this.say(fallbackText, { priority, emotion, action });
    }
  }

  snapshot({ people = [], chat } = {}) {
    const castle = castleFor(this.memory.castle.totalCoins);
    return {
      energy: this.energy,
      moodLabel: MOOD_LABELS[this.mood],
      castle: { ...castle, totalCoins: this.memory.castle.totalCoins },
      viewerCount: this.viewerCount,
      battle: this.battle.active ? this.battle : null,
      punishment: this.punishment?.text || null,
      people: uniqueViewers(people).map((v) => ({
        userId: v.userId,
        name: speakableName(v.nickname, v.uniqueId),
        rank: rankFor(v.coins),
        coins: v.coins,
        visits: v.visits,
        notes: v.notes,
      })),
      chat,
      recent: this.recent,
    };
  }

  fallAsleep() {
    this.queue = [];
    this.pendingChat = [];
    this.say(pick(LINES.sleep), { priority: P.CRITICAL, emotion: 'sleeping', action: 'sleep' });
  }

  // Pune o replică în coadă (fără AI).
  say(text, { priority = P.CHAT, emotion = 'neutral', action = 'none' } = {}) {
    const clean = sanitizeOutgoing(text);
    if (!clean) return;
    // În sicriu vorbește doar pentru momentele critice (adormire, trezire, operator).
    if (this.energy <= 0 && priority > P.CRITICAL) return;
    const item = { id: ++this._id, text: clean, emotion, action, priority, at: this.now() };
    // Inserare după prioritate (stabil)
    const idx = this.queue.findIndex((q) => q.priority > priority);
    if (idx === -1) this.queue.push(item);
    else this.queue.splice(idx, 0, item);
    // Coadă prea lungă: aruncăm ce e mai puțin important
    while (this.queue.length > MAX_QUEUE) this.queue.pop();
    this.pump();
  }

  async pump() {
    if (this.speaking || !this.queue.length) return;
    const item = this.queue.shift();
    const words = item.text.split(/\s+/).length;
    this.speaking = { id: item.id, deadline: this.now() + 20_000 };
    this.lastSpokeAt = this.now();
    this.recent.push(item.text);
    if (this.recent.length > RECENT_LINES) this.recent.shift();

    const audio = this.muted ? null : await this.tts.synth(item.text);
    // estimare durată vorbire (≈ 2,6 cuvinte/sec) + marjă
    this.speaking.deadline = this.now() + Math.max(3000, (words / 2.6) * 1000 + 4000);
    this.emit('overlay', { kind: 'speak', id: item.id, text: item.text, emotion: item.emotion, action: item.action, audio, muted: this.muted });
    this.emit('log', { at: this.now(), text: item.text, emotion: item.emotion, priority: item.priority });
  }

  speechDone(id) {
    if (!this.speaking || this.speaking.id !== id) return;
    this.speaking = null;
    this.lastSpokeAt = this.now();
    setTimeout(() => this.pump(), 350);
  }

  // ── Operator (panoul de control) ────────────────────────────────────────
  operator(cmd) {
    switch (cmd.action) {
      case 'say': return this.say(cmd.text, { priority: P.CRITICAL, emotion: cmd.emotion || 'neutral' });
      case 'note': this.operatorNote = String(cmd.text || '').slice(0, 300); return undefined;
      case 'skip':
        if (this.speaking) {
          this.emit('overlay', { kind: 'stop' });
          this.speechDone(this.speaking.id);
        }
        return undefined;
      case 'clear': this.queue = []; return undefined;
      case 'mute': this.muted = Boolean(cmd.value); this.broadcastState(true); return undefined;
      case 'energy': {
        const wasAwake = this.energy > 0;
        this.energy = clamp(Number(cmd.value) || 0, 0, ENERGY.max);
        if (wasAwake && this.energy <= 0) this.fallAsleep();
        this.broadcastState(true);
        return undefined;
      }
      case 'endPunishment': this.punishment = null; return undefined;
      default: return undefined;
    }
  }

  replyRank(user, v) {
    const coins = v?.coins || 0;
    const name = speakableName(user.nickname, user.uniqueId);
    const next = nextRank(coins);
    const text = next
      ? `${name}, ești ${rankFor(coins)}. Mai ai ${next.min - coins} monede până la rangul de ${next.name}.`
      : `${name}, ești Mâna Dreaptă a Contelui. Mai sus de atât e doar tronul meu.`;
    this.say(text, { priority: P.SOCIAL, emotion: 'smug' });
  }

  replyCastle() {
    const c = castleFor(this.memory.castle.totalCoins);
    const text = c.next
      ? `Castelul e acum ${c.level.name}. Mai avem ${c.next.min - this.memory.castle.totalCoins} monede până la ${c.next.name}, unde deblocăm ${c.next.unlock}.`
      : `Castelul e la forma finală: ${c.level.name}. Am cucerit totul, împreună.`;
    this.say(text, { priority: P.SOCIAL, emotion: 'smug' });
  }

  // ── Stare ───────────────────────────────────────────────────────────────
  addEnergy(amount) {
    // Din sicriu te scot doar gifturile (vezi onGift), nu like-urile.
    if (amount <= 0 || this.energy <= 0) return;
    this.energy = clamp(this.energy + amount, 0, ENERGY.max);
  }

  checkCastleLevel() {
    const c = castleFor(this.memory.castle.totalCoins);
    if (c.index > this.castleIndex) {
      this.castleIndex = c.index;
      this.emit('overlay', { kind: 'levelUp', level: c.level.name, unlock: c.level.unlock });
      this.react(
        `Comunitatea tocmai a deblocat un nivel nou al castelului: „${c.level.name}” (${c.level.unlock}). Moment istoric, celebrează-l.`,
        fill(pick(LINES.levelUp), { level: c.level.name }),
        { priority: P.CRITICAL, emotion: 'ecstatic', action: 'cape' },
      );
    }
  }

  broadcastState(force = false) {
    const now = this.now();
    if (!force && now - this._lastBroadcast < 900) return;
    this._lastBroadcast = now;
    this.memory.castle.energy = this.energy;
    const castle = castleFor(this.memory.castle.totalCoins);
    const top = [...this.session.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, coins]) => {
      const v = this.memory.get(id);
      return { name: speakableName(v?.nickname, v?.uniqueId), coins, rank: rankFor(v?.coins || 0) };
    });
    this.emit('overlay', {
      kind: 'state',
      energy: this.energy,
      mood: this.mood,
      moodLabel: MOOD_LABELS[this.mood],
      castle: {
        name: castle.level.name,
        next: castle.next?.name || null,
        nextUnlock: castle.next?.unlock || null,
        remaining: castle.next ? castle.next.min - this.memory.castle.totalCoins : 0,
        progress: castle.progress,
      },
      battle: this.battle.active
        ? { opponent: this.battle.opponent, myScore: this.battle.myScore, theirScore: this.battle.theirScore, endsAt: this.battle.endsAt }
        : null,
      punishment: this.punishment?.text || null,
      top,
      viewerCount: this.viewerCount,
      muted: this.muted,
      ai: this.brain.enabled,
      voice: this.tts.enabled,
      queue: this.queue.length,
    });
  }
}

// ── utilitare ────────────────────────────────────────────────────────────
function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function tierFor(coins) {
  if (coins >= 1000) return 'legendary';
  if (coins >= 100) return 'epic';
  if (coins >= 10) return 'rare';
  return 'common';
}

function joinNames(names) {
  const n = names.slice(0, 4);
  const extra = names.length - n.length;
  if (extra > 0) return `${n.join(', ')} și încă ${extra}`;
  if (n.length === 1) return n[0];
  return `${n.slice(0, -1).join(', ')} și ${n[n.length - 1]}`;
}

function chatWeight(text, v) {
  let w = 1;
  if (text.includes('?')) w += 2;
  if (/vlad|conte|contele/i.test(text)) w += 2;
  if (v?.coins) w += Math.min(4, Math.log10(v.coins + 1) * 1.5);
  if (v && v.visits <= 1) w += 1; // oamenii noi contează
  if (text.length < 3) w -= 1;
  return w;
}

function uniqueViewers(list) {
  const seen = new Set();
  return list.filter((v) => v && !seen.has(v.userId) && seen.add(v.userId));
}
