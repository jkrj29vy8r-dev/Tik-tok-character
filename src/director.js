// Regizorul: primește evenimentele live-ului, decide ce spune Vlad și când,
// ține energia, battle-ul, nivelul castelului și trimite totul către overlay.
// Totul e logică din cod: replicile vin din src/lines.js, vocea din public/voice/.
import { EventEmitter } from 'node:events';
import { LinePicker, PUNISHMENTS } from './lines.js';
import { detectIntent, extractFacts } from './intents.js';
import { speakableName } from './names.js';
import {
  ENERGY, energyMood, MOOD_LABELS, rankFor, nextRank, castleFor, giftSignature, tierFx,
} from './economy.js';
import { sanitizeIncoming, sanitizeOutgoing } from './moderation.js';
import { renderMoment } from './brain.js';

// Priorități: număr mic = mai important.
export const P = { CRITICAL: 0, BIG_GIFT: 1, GIFT: 2, BATTLE: 2, SOCIAL: 3, CHAT: 4, IDLE: 5 };

const MAX_QUEUE = 8;
const SMALL_GIFT_WINDOW_MS = 2500;
const SOCIAL_FLUSH_MS = 15_000;
const LIKE_MILESTONE = 1000;
const PUNISHMENT_MS = 5 * 60_000;
const BATTLE_HYPE_EVERY_MS = 14_000;
const LOW_ENERGY_TALK_MS = 75_000;
const BIG_GIFT = 99;
const HUGE_GIFT = 1000;
const START_ENERGY = 60;
const SIG_REPEAT_MS = 4000; // aceeași semnătură nu se repetă vocal mai des (efectul vizual da)
const EXPLAIN_EVERY_MS = 4 * 60_000;
const THRONE_MIN_COINS = 5;
const GREET_EVERY_MS = 9000; // cel mult un salut vocal la 9 s (altfel ar vorbi doar asta)
const LIKE_BURST = 300; // la fiecare 300 de like-uri: o reacție scurtă
const LIKE_BURST_EVERY_MS = 20_000;
const VIEWER_MILESTONES = [10, 25, 50, 100, 200, 500, 1000];
const OPERATOR_HOLD_MS = 1500; // după ce taci la microfon, Vlad mai așteaptă puțin
const AI_BANTER_EVERY_MS = 50_000; // când e liniște: o glumă scrisă de AI cel mult o dată la 50 s
const AI_GIFT_MIN_COINS = 5; // mulțumire pe nume pentru gifturi de la 5 monede (sau primul gift al cuiva)

export class Director extends EventEmitter {
  constructor({ memory, voices, config, brain = null, liveVoice = null, log = console, now = () => Date.now() }) {
    super();
    this.memory = memory;
    this.voices = voices;
    this.config = config;
    this.log = log;
    this.now = now;
    this.picker = new LinePicker();

    this.energy = clamp(memory.castle.energy ?? 60, 0, ENERGY.max);
    this.queue = [];
    this.speaking = null;
    this.muted = false;
    this.pendingChat = [];
    this.smallGifts = [];
    this.smallGiftTimer = null;
    this.social = { follow: [], share: [] };
    this.lastSocialFlush = this.now();
    this.lastSpokeAt = this.now();
    this.lastChatReplyAt = 0;
    this.lastLowEnergyTalk = this.now();
    this.lastLikeMilestone = 0;
    this.viewerCount = null;
    this.session = new Map(); // userId -> monede în acest live
    this.battle = { active: false };
    this.punishment = null;
    this.greeted = new Set();
    this.wakeBank = 0; // puncte de trezire (din gifturi, like-uri, mesaje, share-uri)
    this.lastSigAt = new Map();
    this.chatEnergyAt = new Map();
    this.lastExplainAt = this.now();
    this.throne = null; // { userId, name, coins }
    this.form = null; // { type, until } — liliac / forma finală
    this.lastGreetAt = 0;
    this.likeCounter = 0;
    this.lastLikeBurstAt = 0;
    this.viewerMilestone = 0;
    this.idleTurn = 0;
    this.operatorUntil = 0; // modul VTuber: cât timp vorbește omul la microfon
    // AI (opțional): ce s-a adunat de la ultima replică AI
    this.brain = brain;
    this.liveVoice = liveVoice;
    this.aiJoins = [];
    this.aiGifts = [];
    this.aiPending = false;
    this.lastAiAt = 0;
    this.lastBanterAt = this.now();
    this.giftedThisLive = new Set();
    this.recentSaid = [];
    this.recentChatters = [];
    this.castleIndex = castleFor(memory.castle.totalCoins).index;
    this._id = 0;
    this._lastBroadcast = 0;
  }

  // ── Ciclu de viață ───────────────────────────────────────────────────────
  start() {
    this.memory.castle.lives = (this.memory.castle.lives || 0) + 1;
    this.memory.save();
    // Între live-uri, Contele s-a odihnit în sicriu: fiecare live începe cu cel puțin START_ENERGY.
    this.energy = Math.max(this.energy, START_ENERGY);
    this.timer = setInterval(() => this.tick(), 1000);
    this.sayCat(this.energy > 0 ? 'greet' : 'sleep', { priority: P.CRITICAL });
    this.broadcastState(true);
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this._pumpRetry);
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
        case 'question': return this.onChat(ev);
        case 'gift': return this.onGift(ev);
        case 'like': return this.onLike(ev);
        case 'follow': return this.onSocial('follow', ev);
        case 'share': return this.onSocial('share', ev);
        case 'join': return this.onJoin(ev);
        case 'viewers': return this.onViewers(ev.count);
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
    const name = speakableName(user.nickname, user.uniqueId);
    const clean = sanitizeIncoming(text);
    this.emit('overlay', { kind: 'chat', name, text: clean ?? '•••' });

    // Fiecare mesaj ține Contele treaz (max. unul pe om la 20 s, ca să nu conteze spamul).
    const last = this.chatEnergyAt.get(user.userId) || 0;
    if (this.now() - last > ENERGY.chatCooldownMs) {
      this.chatEnergyAt.set(user.userId, this.now());
      this.addEnergy(ENERGY.perChat);
      this.addWake(ENERGY.wakePerChat, name);
    }
    if (!clean) return;

    for (const fact of extractFacts(clean)) {
      if (v) {
        this.memory.remember(v.userId, fact);
        this.emit('log', { at: this.now(), kind: 'memory', text: `🧠 ${name}: ${fact}` });
      }
    }

    const cmd = clean.trim().toLowerCase();
    if (cmd === '!rang' || cmd === '!rank') return this.replyRank(user, v);
    if (cmd === '!castel') return this.sayCat('castle_info', { priority: P.SOCIAL });

    const intent = detectIntent(clean);
    if (!this.recentChatters.includes(name)) this.recentChatters.push(name);
    if (this.recentChatters.length > 8) this.recentChatters.shift();
    this.pendingChat.push({
      user, name, text: clean, at: this.now(), category: intent.category,
      weight: intent.score + viewerWeight(v),
    });
    if (this.pendingChat.length > 30) this.pendingChat.splice(0, this.pendingChat.length - 30);
    return undefined;
  }

  onGift(ev) {
    const name = speakableName(ev.user.nickname, ev.user.uniqueId);
    if (ev.streaking) {
      // Streak în desfășurare: doar efect vizual, reacția vine la final.
      this.emit('overlay', { kind: 'giftStreak', name, gift: ev.giftName, count: ev.count, image: ev.giftImage });
      return;
    }
    const coins = ev.coins;
    const res = this.memory.addCoins(ev.user, coins);
    this.session.set(ev.user.userId, (this.session.get(ev.user.userId) || 0) + coins);
    if (this.battle.active) {
      this.battle.contributors[ev.user.userId] = (this.battle.contributors[ev.user.userId] || 0) + coins;
    }
    const sig = giftSignature(ev.giftName);
    this.emit('log', { at: this.now(), kind: 'memory', text: `🎁 ${name}: ${ev.count}× ${ev.giftName} (${coins} monede)${sig ? '' : ' — fără reacție-semnătură'}` });
    this.emit('overlay', { kind: 'alert', tier: tierFor(coins), name, gift: ev.giftName, count: ev.count, coins, image: ev.giftImage });
    // Efectul vizual + sonor vine INSTANT, indiferent de coada de replici.
    this.emit('overlay', { kind: 'fx', fx: sig?.fx || tierFx(coins), count: ev.count });
    if (sig?.formSec) {
      this.form = { type: sig.fx, until: this.now() + sig.formSec * 1000 };
      this.broadcastState(true);
    }
    if (sig?.fanClub) this.emit('overlay', { kind: 'social', type: 'fanclub', name });

    // Din sicriu: orice interacțiune adună puncte de trezire; gifturile doar mai repede.
    if (this.energy <= 0) {
      this.addWake(coins * ENERGY.wakePerCoin, name);
      this.checkThrone(ev.user, name, true);
      this.checkCastleLevel();
      return;
    }
    this.addEnergy(coins * ENERGY.perCoin);
    const kingChange = this.checkThrone(ev.user, name);
    if (this.aiReady() && (coins >= AI_GIFT_MIN_COINS || !this.giftedThisLive.has(ev.user.userId))) {
      this.aiGifts.push({ userId: ev.user.userId, name, gift: ev.giftName, count: ev.count, coins });
      if (this.aiGifts.length > 6) this.aiGifts.shift();
    }
    this.giftedThisLive.add(ev.user.userId);

    // Ceremonie doar pentru rangurile mari; „Slugă” (primul gift) intră în mulțumirile normale.
    if (res?.rankUp && res.viewer.coins >= 100) {
      this.sayCat(`rank_${res.rankUp}`, { priority: P.BIG_GIFT, to: name });
      this.emit('overlay', { kind: 'rankCard', name, rank: res.rankUp, ceremony: true });
    } else if (kingChange) {
      this.sayCat(kingChange === 'first' ? 'throne_first' : 'throne_new', { priority: P.BIG_GIFT, to: `👑 ${name}` });
    } else if (sig) {
      // Stil NPC: aceeași replică scurtă pentru același gift; nu o repetăm vocal în rafală.
      const lastAt = this.lastSigAt.get(sig.line) || 0;
      if (this.now() - lastAt > SIG_REPEAT_MS || coins >= BIG_GIFT) {
        this.lastSigAt.set(sig.line, this.now());
        this.sayCat(sig.line, { priority: coins >= BIG_GIFT ? P.BIG_GIFT : P.GIFT, to: name });
      }
    } else if (coins >= HUGE_GIFT) {
      this.sayCat('gift_huge', { priority: P.BIG_GIFT, to: name });
    } else if (coins >= BIG_GIFT) {
      this.sayCat('gift_big', { priority: P.BIG_GIFT, to: name });
    } else {
      this.queueSmallGift(name, ev);
    }
    this.checkCastleLevel();
  }

  /** Tronul: cel mai generos din acest live. Întoarce 'first' / 'new' dacă s-a schimbat regele, altfel false. */
  checkThrone(user, name, silent = false) {
    const coins = this.session.get(user.userId) || 0;
    if (coins < THRONE_MIN_COINS) return false;
    if (this.throne?.userId === user.userId) {
      this.throne.coins = coins;
      this.broadcastState(true);
      return false;
    }
    if (this.throne && coins <= this.throne.coins) return false;
    const previous = this.throne;
    this.throne = { userId: user.userId, name, coins };
    this.emit('overlay', { kind: 'throne', name, coins, previous: previous?.name || null });
    this.emit('log', { at: this.now(), kind: 'memory', text: `👑 ${name} a urcat pe tron (${coins} monede)${previous ? `, în locul lui ${previous.name}` : ''}` });
    this.broadcastState(true);
    if (silent) return false;
    return previous ? 'new' : 'first';
  }

  /** Puncte de trezire din sicriu (vin din orice interacțiune). */
  addWake(points, name) {
    if (this.energy > 0 || points <= 0) return;
    this.wakeBank += points;
    if (this.wakeBank >= ENERGY.wakePoints) {
      this.energy = 40;
      this.wakeBank = 0;
      this.sayCat('wake', { priority: P.CRITICAL, to: name ? `trezit de ${name}` : null });
    } else {
      this.emit('overlay', { kind: 'wakeProgress', progress: this.wakeBank / ENERGY.wakePoints });
    }
    this.broadcastState(true);
  }

  queueSmallGift(name, ev) {
    this.smallGifts.push({ name, count: ev.count });
    if (this.smallGiftTimer) return;
    this.smallGiftTimer = setTimeout(() => {
      this.smallGiftTimer = null;
      const batch = this.smallGifts.splice(0);
      if (!batch.length) return;
      const names = [...new Set(batch.map((b) => b.name))];
      const total = batch.reduce((s, b) => s + b.count, 0);
      const cat = names.length > 1 ? 'gift_group' : total >= 10 ? 'gift_combo' : 'gift_small';
      this.sayCat(cat, { priority: P.GIFT, to: joinNames(names) });
    }, SMALL_GIFT_WINDOW_MS);
  }

  onLike({ user, count, total }) {
    this.addEnergy(count * ENERGY.perLike);
    this.likeCounter += count;
    if (this.likeCounter >= LIKE_BURST && this.now() - this.lastLikeBurstAt > LIKE_BURST_EVERY_MS && this.mood !== 'sleeping') {
      this.likeCounter = 0;
      this.lastLikeBurstAt = this.now();
      this.sayCat('likes_burst', { priority: P.SOCIAL });
      this.emit('overlay', { kind: 'fx', fx: 'heart', count: 3 });
    }
    this.addWake(count * ENERGY.wakePerLike, user ? speakableName(user.nickname, user.uniqueId) : null);
    if (this.mood !== 'sleeping' && total && Math.floor(total / LIKE_MILESTONE) > this.lastLikeMilestone) {
      this.lastLikeMilestone = Math.floor(total / LIKE_MILESTONE);
      this.sayCat(this.lastLikeMilestone % 2 ? 'likes' : 'likes_energy', { priority: P.SOCIAL });
      this.emit('overlay', { kind: 'social', type: 'likes', name: `${(this.lastLikeMilestone * LIKE_MILESTONE).toLocaleString('ro-RO')} like-uri` });
    }
    if (user) this.memory.touch(user);
  }

  onSocial(kind, { user }) {
    this.memory.touch(user);
    this.addEnergy(kind === 'follow' ? ENERGY.perFollow : ENERGY.perShare);
    const name = speakableName(user.nickname, user.uniqueId);
    this.addWake(ENERGY.wakePerShare, name);
    if (!this.social[kind].includes(name)) this.social[kind].push(name);
    this.emit('overlay', { kind: 'social', type: kind, name });
  }

  onJoin({ user }) {
    const v = this.memory.touch(user);
    if (!v) return;
    // Oricine intră apare pe ecran (overlay-ul le dozează); cei fideli primesc și salut vocal.
    this.emit('overlay', { kind: 'join', name: speakableName(v.nickname, v.uniqueId), rank: rankFor(v.coins), returning: v.visits > 1 });
    if (this.greeted.has(v.userId)) return;
    const name = speakableName(v.nickname, v.uniqueId);
    // Cu AI: salut PE NUME, scris pe loc (fideli + noi), adunați într-o singură replică.
    if (this.aiReady()) {
      this.greeted.add(v.userId);
      if (!this.aiJoins.some((j) => j.userId === v.userId)) this.aiJoins.push(v);
      if (this.aiJoins.length > 6) this.aiJoins.shift();
      return;
    }
    // Cei fideli: salut special, mereu.
    if (v.coins >= 100 || v.visits >= 5) {
      this.greeted.add(v.userId);
      this.sayCat('welcome_back', { priority: P.SOCIAL, to: `${rankFor(v.coins)} ${name}` });
      if (v.notes?.length) this.emit('log', { at: this.now(), kind: 'memory', text: `🧠 ${name} s-a întors — ține minte: ${v.notes.join(' · ')}` });
      return;
    }
    // Ceilalți: salut vocal scurt, dozat (numele apare pe ecran), dacă Vlad nu e prins cu altceva.
    if (this.mood !== 'sleeping' && this.now() - this.lastGreetAt > GREET_EVERY_MS && this.queue.length < 2) {
      this.lastGreetAt = this.now();
      this.greeted.add(v.userId);
      this.sayCat('greet_join', { priority: P.SOCIAL, to: name });
    }
  }

  onViewers(count) {
    this.viewerCount = count;
    const reached = VIEWER_MILESTONES.filter((m) => count >= m).pop() || 0;
    if (reached > this.viewerMilestone) {
      const first = this.viewerMilestone === 0 && reached <= 10;
      this.viewerMilestone = reached;
      if (!first && this.mood !== 'sleeping') this.sayCat('viewers_up', { priority: P.SOCIAL, to: `${reached}+ în castel` });
    }
  }

  /** Modul VTuber: omul vorbește la microfon → Vlad tace și îl lasă pe el. */
  operatorTalking(on) {
    if (on) {
      const wasTalking = this.operatorUntil > this.now();
      this.operatorUntil = this.now() + OPERATOR_HOLD_MS;
      this.lastSpokeAt = this.now();
      if (!wasTalking && this.speaking) {
        this.emit('overlay', { kind: 'stop' });
        this.speechDone(this.speaking.id);
      }
    }
  }

  get operatorActive() {
    return this.operatorUntil > this.now();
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
    this.sayCat('battle_start', { priority: P.CRITICAL, to: opp });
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
      this.sayCat(leader === 'us' ? 'battle_lead' : 'battle_behind', { priority: P.BATTLE });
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
    const mvp = Object.entries(b.contributors).sort((a, z) => z[1] - a[1]).map(([id]) => this.memory.get(id)).find(Boolean);
    const mvpName = mvp ? speakableName(mvp.nickname, mvp.uniqueId) : null;
    b.active = false;

    if (res === 'win') {
      this.sayCat('battle_win', { priority: P.CRITICAL, to: mvpName ? `MVP: ${mvpName}` : null });
      if (mvpName) this.emit('overlay', { kind: 'mvp', name: mvpName });
    } else if (res === 'lose') {
      const p = PUNISHMENTS[Math.floor(Math.random() * PUNISHMENTS.length)];
      this.punishment = { text: p.label, until: this.now() + PUNISHMENT_MS };
      this.sayCat('battle_lose', { priority: P.CRITICAL, to: b.opponent });
      this.sayCat(p.category, { priority: P.CRITICAL });
    } else {
      this.sayCat('battle_draw', { priority: P.CRITICAL, to: b.opponent });
    }
    this.broadcastState(true);
  }

  // ── Bucla principală ────────────────────────────────────────────────────
  tick() {
    const now = this.now();
    if (this.energy > 0) {
      this.energy = Math.max(0, this.energy - ENERGY.decayPerMinute / 60);
      if (this.energy <= 0) this.fallAsleep();
    }
    if (this.punishment && now > this.punishment.until) this.punishment = null;
    if (this.form && now > this.form.until) { this.form = null; this.broadcastState(true); }

    // Mulțumiri grupate pentru follow / share
    if (now - this.lastSocialFlush > SOCIAL_FLUSH_MS) {
      this.lastSocialFlush = now;
      for (const kind of ['follow', 'share']) {
        const names = this.social[kind].splice(0);
        if (names.length) this.sayCat(kind, { priority: P.SOCIAL, to: joinNames(names) });
      }
    }

    // Battle: finalul + hype periodic
    if (this.battle.active) {
      const b = this.battle;
      const left = b.endsAt ? (b.endsAt - now) / 1000 : null;
      if (left !== null && left < 30 && left > 0 && !b.finalPushDone) {
        b.finalPushDone = true;
        this.sayCat('battle_final', { priority: P.CRITICAL });
      } else if (left !== null && left < -20) {
        this.onBattleEnd({}); // n-am primit finalul de la TikTok
      } else if (now - b.lastHypeAt > BATTLE_HYPE_EVERY_MS && this.idleForSpeech()) {
        b.lastHypeAt = now;
        this.sayCat('battle_hype', { priority: P.BATTLE });
      }
    }

    if (this.mood !== 'sleeping' && this.idleForSpeech() && this.aiReady()
      && now - this.lastAiAt > this.config.aiIntervalSec * 1000
      && (this.pendingChat.length || this.aiJoins.length || this.aiGifts.length)) {
      this.aiTurn();
    } else if (this.mood !== 'sleeping' && this.idleForSpeech()) {
      if (this.pendingChat.length && now - this.lastChatReplyAt > this.config.chatIntervalSec * 1000 && !this.aiReady()) {
        this.replyToChat();
      } else if ((this.mood === 'thirsty' || this.mood === 'dying') && now - this.lastLowEnergyTalk > LOW_ENERGY_TALK_MS) {
        this.lastLowEnergyTalk = now;
        this.sayCat(this.mood, { priority: P.IDLE });
      } else if (now - this.lastExplainAt > EXPLAIN_EVERY_MS) {
        this.lastExplainAt = now;
        this.sayCat('explain', { priority: P.IDLE });
      } else if (!this.pendingChat.length && now - this.lastSpokeAt > this.config.idleAfterSec * 1000) {
        this.idleTurn += 1;
        if (this.aiReady() && now - this.lastBanterAt > AI_BANTER_EVERY_MS) {
          this.lastBanterAt = now;
          this.aiTurn('E liniște în chat. Fă o glumă scurtă sau o provocare amuzantă pentru chat, legată de ce se întâmplă acum în castel (cine e pe tron, câți suntem, energia). Poți tachina cu drag pe cineva din lista „au scris mai devreme”, dacă există; altfel vorbește cu tot chatul.');
        } else {
          this.sayCat(this.idleTurn % 2 ? 'chat_prompt' : 'idle', { priority: P.IDLE });
        }
      }
    }

    // Siguranță: dacă overlay-ul nu confirmă terminarea vorbirii
    if (this.speaking && now > this.speaking.deadline) this.speechDone(this.speaking.id);
    if (now - this._lastBroadcast > 1000) this.broadcastState();
  }

  idleForSpeech() {
    return !this.speaking && this.queue.length === 0 && !this.operatorActive && !this.aiPending;
  }

  // ── AI ──────────────────────────────────────────────────────────────────
  aiReady() {
    return Boolean(this.brain?.enabled) && !this.brain.status().overBudget;
  }

  /** O replică AI care rezolvă tot ce s-a adunat: saluturi, mulțumiri, chat. */
  async aiTurn(task = null) {
    this.aiPending = true;
    this.lastAiAt = this.now();
    this.lastSpokeAt = this.now();
    const chat = this.pendingChat.splice(0).sort((a, b) => b.weight - a.weight).slice(0, 6);
    const joins = this.aiJoins.splice(0);
    const gifts = this.aiGifts.splice(0);
    const person = (v) => v && {
      userId: v.userId, name: speakableName(v.nickname, v.uniqueId), rank: rankFor(v.coins || 0), visits: v.visits, notes: v.notes,
    };
    const people = [...new Map([...chat.map((c) => this.memory.get(c.user.userId)), ...gifts.map((g) => this.memory.get(g.userId))]
      .filter(Boolean).map((v) => [v.userId, v])).values()].filter((v) => v.notes?.length || v.coins > 0).map(person);
    const moment = renderMoment({
      energy: this.energy,
      viewerCount: this.viewerCount,
      castle: castleFor(this.memory.castle.totalCoins).level.name,
      throne: this.throne?.name,
      battle: this.battle.active ? this.battle.opponent : null,
      punishment: this.punishment?.text,
      joins: joins.map(person),
      gifts,
      chat: chat.map((c) => ({ name: c.name, rank: rankFor(this.memory.get(c.user.userId)?.coins || 0), text: c.text })),
      people,
      task,
      recent: this.recentSaid.slice(-6),
      recentChatters: task ? this.recentChatters.slice(-5) : [],
    });
    const names = [...new Set([...gifts.map((g) => g.name), ...joins.map((j) => speakableName(j.nickname, j.uniqueId)), ...chat.slice(0, 1).map((c) => c.name)])];
    try {
      const out = await this.brain.think(moment);
      if (out?.say && sanitizeOutgoing(out.say)) {
        for (const r of out.remember || []) this.memory.remember(r.userId, r.fact);
        const line = shortenLine(sanitizeOutgoing(out.say));
        const audio = this.liveVoice ? await this.liveVoice.synth(line) : null;
        this.enqueue({
          lineId: null, text: line, emotion: out.emotion, action: out.action, audio,
          priority: gifts.length || joins.length ? P.SOCIAL : P.CHAT, to: names.slice(0, 3).join(', ') || null,
          quote: chat[0]?.text || null, ai: true,
        });
        return;
      }
      // AI-ul n-a putut (buget, eroare): replici gratuite în loc
      if (gifts.length) this.sayCat('gift_group', { priority: P.SOCIAL, to: joinNames(gifts.map((g) => g.name)) });
      else if (joins.length) this.sayCat('greet_join', { priority: P.SOCIAL, to: names[0] });
      else if (chat.length) this.sayCat(chat[0].category, { priority: P.CHAT, to: chat[0].name, quote: chat[0].text });
      else if (task) this.sayCat('chat_prompt', { priority: P.IDLE });
    } finally {
      this.aiPending = false;
    }
  }

  // Alege cel mai interesant mesaj din chat și răspunde la el.
  replyToChat() {
    this.lastChatReplyAt = this.now();
    const batch = this.pendingChat.splice(0);
    const best = batch.sort((a, b) => b.weight - a.weight)[0];
    if (!best) return;
    if (batch.length >= 6 && Math.random() < 0.35) {
      this.sayCat('chat_busy', { priority: P.CHAT });
      return;
    }
    // Mesajele fără nimic special primesc răspuns doar uneori, ca să nu sune robotic.
    if (best.category === 'chat_generic' && best.weight < 2 && Math.random() < 0.6) return;
    this.sayCat(best.category, { priority: P.CHAT, to: best.name, quote: best.text });
  }

  // ── Vorbire ─────────────────────────────────────────────────────────────
  fallAsleep() {
    this.queue = [];
    this.pendingChat = [];
    this.sayCat('sleep', { priority: P.CRITICAL });
  }

  /** Spune o replică din bancă (cu vocea ei pre-generată). */
  sayCat(category, { priority = P.CHAT, to = null, quote = null } = {}) {
    const line = this.picker.pick(category);
    if (!line) {
      this.log.warn(`[director] nu există replici pentru „${category}”`);
      return;
    }
    this.enqueue({
      lineId: line.id, text: line.text, emotion: line.emotion, action: line.action,
      audio: this.voices?.url(line.id) || null, priority, to, quote,
    });
  }

  /** Text liber (de la operator). Nu are voce pre-generată: apare ca subtitrare (+ vocea browserului). */
  sayText(text, { priority = P.CRITICAL, emotion = 'neutral', action = 'none' } = {}) {
    const clean = sanitizeOutgoing(text);
    if (!clean) return;
    this.enqueue({ lineId: null, text: clean, emotion, action, audio: null, priority, to: null });
  }

  enqueue(item) {
    // În sicriu vorbește doar pentru momentele critice (adormire, trezire, operator).
    if (this.energy <= 0 && item.priority > P.CRITICAL) return;
    const entry = { ...item, id: ++this._id, at: this.now() };
    const idx = this.queue.findIndex((q) => q.priority > entry.priority);
    if (idx === -1) this.queue.push(entry);
    else this.queue.splice(idx, 0, entry);
    while (this.queue.length > MAX_QUEUE) this.queue.pop();
    this.pump();
  }

  pump() {
    if (this.speaking || !this.queue.length) return;
    if (this.operatorActive) {
      clearTimeout(this._pumpRetry);
      this._pumpRetry = setTimeout(() => this.pump(), 400);
      return;
    }
    const item = this.queue.shift();
    const words = item.text.split(/\s+/).length;
    // Vocea lui Vlad e lentă și teatrală; overlay-ul confirmă oricum finalul.
    this.speaking = { id: item.id, deadline: this.now() + Math.max(5000, (words / 1.2) * 1000 + 4000) };
    this.lastSpokeAt = this.now();
    this.emit('overlay', {
      kind: 'speak', id: item.id, text: item.text, emotion: item.emotion, action: item.action,
      audio: item.audio, to: item.to, muted: this.muted,
    });
    this.recentSaid.push(item.text);
    if (this.recentSaid.length > 10) this.recentSaid.shift();
    this.emit('log', {
      at: this.now(), kind: 'speech', ai: Boolean(item.ai), text: item.text, emotion: item.emotion, to: item.to, quote: item.quote,
      voice: Boolean(item.audio), lineId: item.lineId,
    });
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
      case 'say': return this.sayText(cmd.text, { emotion: cmd.emotion || 'neutral' });
      case 'line': return this.sayCat(cmd.category, { priority: P.CRITICAL, to: cmd.to || null });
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
    this.emit('overlay', { kind: 'rankCard', name, rank: rankFor(coins), next: next?.name || null, remaining: next ? next.min - coins : 0 });
    this.sayCat('rank_info', { priority: P.SOCIAL, to: name });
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
      this.sayCat(`level_${c.index}`, { priority: P.CRITICAL });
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
    const vs = this.voices?.status();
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
      throne: this.throne ? { name: this.throne.name, coins: this.throne.coins } : null,
      form: this.form ? { type: this.form.type, until: this.form.until } : null,
      top,
      viewerCount: this.viewerCount,
      muted: this.muted,
      voices: vs ? { local: vs.local, total: vs.total } : null,
      ai: this.brain ? this.brain.status() : null,
      tiktok: this.tiktok || null,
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
  if (extra > 0) return `${n.join(', ')} +${extra}`;
  return n.join(', ');
}

// Replicile AI prea lungi se taie la propoziția care trece de ~32 de cuvinte.
export function shortenLine(text, maxWords = 32) {
  const words = text.split(/\s+/);
  if (words.length <= maxWords) return text;
  const sentences = text.match(/[^.!?…]+[.!?…]+/g) || [text];
  let out = '';
  for (const s of sentences) {
    if ((out + s).split(/\s+/).filter(Boolean).length > maxWords && out) break;
    out += s;
  }
  return out.trim() || words.slice(0, maxWords).join(' ') + '…';
}

function viewerWeight(v) {
  let w = 0;
  if (v?.coins) w += Math.min(4, Math.log10(v.coins + 1) * 1.5);
  if (v && v.visits <= 1) w += 1; // oamenii noi contează
  return w;
}
