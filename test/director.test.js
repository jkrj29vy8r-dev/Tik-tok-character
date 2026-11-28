import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Director } from '../src/director.js';
import { Memory } from '../src/memory.js';
import { LINES, LINE_BY_ID, PUNISHMENTS, lineId } from '../src/lines.js';
import { detectIntent, extractFacts } from '../src/intents.js';
import { speakableName } from '../src/names.js';
import { sanitizeIncoming, sanitizeOutgoing } from '../src/moderation.js';
import { rankFor, castleFor, RANKS, CASTLE_LEVELS, GIFT_SIGNATURES } from '../src/economy.js';

const quiet = { info() {}, warn() {}, error() {} };
const cfg = { chatIntervalSec: 0, idleAfterSec: 9999 };
const andrei = { userId: 'u1', uniqueId: 'andrei_iasi99', nickname: 'Andrei' };
const fakeVoices = { url: (id) => `/voice/${id}.mp3`, status: () => ({ local: 1, total: 1 }) };

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlad-'));
  const memory = new Memory(dir);
  const d = new Director({ memory, voices: fakeVoices, config: cfg, log: quiet });
  const said = [];
  d.on('overlay', (m) => {
    if (m.kind === 'speak') {
      said.push({ ...m, category: LINE_BY_ID.get(m.audio?.slice(7, -4))?.category });
      setImmediate(() => d.speechDone(m.id));
    }
  });
  return { d, memory, said };
}

const flush = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const cats = (said) => said.map((s) => s.category);

test('fiecare categorie folosită de cod are replici', () => {
  const needed = [
    'greet', 'gift_small', 'gift_group', 'gift_combo', 'gift_big', 'gift_huge', 'garlic', 'follow', 'share', 'likes',
    'welcome_back', 'sleep', 'wake', 'thirsty', 'dying', 'throne_first', 'throne_new', 'explain', 'likes_energy', 'greet_join', 'likes_burst', 'viewers_up', 'chat_prompt', 'chat_busy', 'battle_start', 'battle_lead', 'battle_behind', 'battle_hype',
    'battle_final', 'battle_win', 'battle_draw', 'battle_lose', 'rank_info', 'castle_info', 'idle',
    'chat_question', 'chat_generic',
    ...RANKS.filter((r) => r.min >= 100).map((r) => `rank_${r.name}`),
    ...CASTLE_LEVELS.slice(1).map((_, i) => `level_${i + 1}`),
    ...PUNISHMENTS.map((p) => p.category),
    ...Object.values(GIFT_SIGNATURES).map((g) => g.line),
  ];
  for (const c of needed) assert.ok(LINES[c]?.length, `lipsește categoria ${c}`);
});

test('nicio replică nu conține acolade sau emoji (vocea e pre-generată)', () => {
  for (const l of LINE_BY_ID.values()) {
    assert.ok(!/[{}]/.test(l.text), l.text);
    assert.equal(sanitizeOutgoing(l.text), l.text.replace(/\s+/g, ' ').trim(), `filtrul ar modifica: ${l.text}`);
  }
});

test('ID-ul replicii depinde de text (o modificare cere voce nouă)', () => {
  assert.notEqual(lineId('idle', 'a'), lineId('idle', 'b'));
  assert.equal(lineId('idle', 'a'), lineId('idle', 'a'));
});

test('intențiile din chat', () => {
  assert.equal(detectIntent('câți ani ai?').category, 'chat_age');
  assert.equal(detectIntent('esti AI?').category, 'chat_real');
  assert.equal(detectIntent('spune o poveste').category, 'chat_story');
  assert.equal(detectIntent('iti place usturoiul?').category, 'chat_garlic');
  assert.equal(detectIntent('ce mai faci?').category, 'chat_howareyou');
  assert.equal(detectIntent('ma simt singur').category, 'chat_sad');
  assert.equal(detectIntent('ce culoare preferi?').category, 'chat_question');
  assert.deepEqual(extractFacts('sunt din Iași și am examen mâine'), ['e din Iasi', 'are examen curând']);
  assert.deepEqual(extractFacts('sunt din baia mare'), ['e din Baia Mare']);
});

test('numele devin pronunțabile', () => {
  assert.equal(speakableName('', 'andrei_2009xx'), 'Andrei xx');
  assert.equal(speakableName('Maria 🌹', 'm'), 'Maria');
});

test('moderarea blochează insulte, linkuri, telefoane', () => {
  assert.equal(sanitizeIncoming('esti o curva'), null);
  assert.equal(sanitizeIncoming('intra pe www.site.ro'), null);
  assert.equal(sanitizeIncoming('suna la 0722 123 456'), null);
  assert.equal(sanitizeIncoming('salut conte!'), 'salut conte!');
});

test('ranguri și niveluri de castel', () => {
  assert.equal(rankFor(150), 'Boier');
  assert.equal(castleFor(6000).level.name, 'Turnul de Strajă');
});

test('gifturile mici de la mai mulți se grupează, cu numele pe ecran', async () => {
  const { d, memory, said } = setup();
  // gifturi fără semnătură → mulțumire grupată
  d.handle({ type: 'gift', user: andrei, giftName: 'Sticker', count: 1, coins: 1 });
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'Sticker', count: 1, coins: 1 });
  await flush(2900);
  const g = said.filter((s) => s.category === 'gift_group');
  assert.equal(g.length, 1);
  assert.equal(g[0].to, 'Andrei, Maria');
  assert.ok(g[0].audio.startsWith('/voice/'));
  assert.equal(memory.castle.totalCoins, 2);
  d.stop();
});

test('gift mare, gift legendar și usturoi au replici diferite', async () => {
  const { d, said } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Hand Hearts', count: 1, coins: 100 }); // + rang Boier
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'GG', count: 1, coins: 1 });
  await flush(1200);
  assert.ok(cats(said).includes('rank_Boier'), cats(said).join());
  assert.ok(cats(said).includes('sig_garlic'));
  d.stop();
});

test('streak-ul în desfășurare nu se numără de două ori', () => {
  const { d, memory } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 3, coins: 3, streaking: true });
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 5, coins: 5, streaking: false });
  assert.equal(memory.get('u1').coins, 5);
  d.stop();
});

test('comunitatea îl trezește din sicriu și fără gifturi (like-uri + mesaje)', async () => {
  const { d, said } = setup();
  d.energy = 0;
  d.handle({ type: 'like', user: andrei, count: 1000, total: 1000 });
  assert.equal(d.energy, 0, '1.000 de like-uri nu ajung singure');
  for (let i = 0; i < 5; i++) d.handle({ type: 'chat', user: { userId: `c${i}`, nickname: `Om${i}` }, text: 'trezește-te conte' });
  await flush();
  assert.ok(d.energy >= 40);
  assert.ok(cats(said).includes('wake'));
  d.stop();
});

test('un gift de 30 de monede îl trezește singur', async () => {
  const { d } = setup();
  d.energy = 0;
  d.handle({ type: 'gift', user: andrei, giftName: 'Doughnut', count: 1, coins: 30 });
  assert.ok(d.energy >= 40);
  d.stop();
});

test('reacții-semnătură: același gift → aceeași replică + efect; fără repetiție vocală în rafală', async () => {
  const { d, said } = setup();
  const fx = [];
  d.on('overlay', (m) => m.kind === 'fx' && fx.push(m.fx));
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 1, coins: 1 });
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'Rose', count: 1, coins: 1 });
  await flush();
  assert.deepEqual(fx, ['blood', 'blood']);
  assert.equal(said.filter((s) => s.category === 'sig_rose').length, 1);
  d.stop();
});

test('leul îl transformă în liliac pentru câteva secunde', () => {
  const { d } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Lion', count: 1, coins: 29999 });
  assert.equal(d.form?.type, 'bat_form');
  assert.ok(d.form.until > Date.now());
  d.stop();
});

test('tronul: noul rege e anunțat, iar regele vechi e detronat doar de cineva care dă mai mult', async () => {
  const { d, said } = setup();
  const thrones = [];
  d.on('overlay', (m) => m.kind === 'throne' && thrones.push(m.name));
  d.handle({ type: 'gift', user: andrei, giftName: 'Doughnut', count: 1, coins: 30 });
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'Doughnut', count: 1, coins: 30 });
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'Finger Heart', count: 1, coins: 5 });
  await flush(900);
  assert.deepEqual(thrones, ['Andrei', 'Maria']);
  assert.equal(d.throne.name, 'Maria');
  assert.ok(cats(said).includes('throne_first'), 'primul rege');
  assert.ok(cats(said).includes('throne_new'), 'detronare');
  d.stop();
});

test('oricine intră apare pe ecran', () => {
  const { d } = setup();
  const joins = [];
  d.on('overlay', (m) => m.kind === 'join' && joins.push(m.name));
  d.handle({ type: 'join', user: { userId: 'j1', nickname: 'Bianca din Cluj' } });
  assert.deepEqual(joins, ['Bianca din Cluj']);
  d.stop();
});

test('battle pierdut: replica de înfrângere + pedeapsa; victorie: MVP pe ecran', async () => {
  const { d, said } = setup();
  d.handle({ type: 'battleStart', battleId: 'b1', opponent: 'Contesa_Elena', durationSec: 120 });
  d.handle({ type: 'battleEnd', myScore: 100, theirScore: 500 });
  await flush(1200);
  assert.ok(d.punishment?.text);
  assert.ok(cats(said).includes('battle_lose'));
  assert.ok(cats(said).some((c) => c?.startsWith('punish_')));

  d.handle({ type: 'battleStart', battleId: 'b2', opponent: 'Rege', durationSec: 120 });
  d.handle({ type: 'gift', user: andrei, giftName: 'Galaxy', count: 1, coins: 1000 });
  d.handle({ type: 'battleEnd', myScore: 900, theirScore: 10 });
  await flush(1500);
  const win = said.find((s) => s.category === 'battle_win');
  assert.equal(win?.to, 'MVP: Andrei');
  d.stop();
});

test('chatul: răspunde la cel mai interesant mesaj și ține minte faptele', async () => {
  const { d, memory, said } = setup();
  d.handle({ type: 'chat', user: { userId: 'u2', nickname: 'Maria' }, text: 'hahaha' });
  d.handle({ type: 'chat', user: andrei, text: 'sunt din Cluj, câți ani ai?' });
  d.replyToChat();
  await flush(50);
  assert.equal(said.at(-1).category, 'chat_age');
  assert.equal(said.at(-1).to, 'Andrei');
  assert.deepEqual(memory.get('u1').notes, ['e din Cluj']);
  d.stop();
});

test('comanda !rang afișează cartea de rang și răspunde', async () => {
  const { d, said } = setup();
  const cards = [];
  d.on('overlay', (m) => m.kind === 'rankCard' && cards.push(m));
  d.handle({ type: 'chat', user: andrei, text: '!rang' });
  await flush(50);
  assert.equal(cards[0].rank, 'Muritor');
  assert.equal(said.at(-1).category, 'rank_info');
  d.stop();
});

test('operatorul: replică din bancă sau text liber', async () => {
  const { d, said } = setup();
  d.operator({ action: 'line', category: 'chat_joke', to: 'Maria' });
  d.operator({ action: 'say', text: 'Test de la operator.' });
  await flush(900);
  assert.equal(said[0].category, 'chat_joke');
  assert.equal(said[0].to, 'Maria');
  assert.equal(said[1].text, 'Test de la operator.');
  assert.equal(said[1].audio, null);
  d.stop();
});

test('personaj viu: salută vocal oamenii care intră (dozat la 9 s)', async () => {
  const { d, said } = setup();
  d.handle({ type: 'join', user: { userId: 'n1', nickname: 'Ana' } });
  d.handle({ type: 'join', user: { userId: 'n2', nickname: 'Dan' } });
  await flush(50);
  const greets = said.filter((s) => s.category === 'greet_join');
  assert.equal(greets.length, 1);
  assert.equal(greets[0].to, 'Ana');
  d.stop();
});

test('personaj viu: reacționează la valuri de like-uri', async () => {
  const { d, said } = setup();
  d.handle({ type: 'like', user: andrei, count: 320, total: 320 });
  await flush(50);
  assert.ok(cats(said).includes('likes_burst'));
  d.stop();
});

test('modul VTuber: cât vorbește omul la microfon, Vlad tace și oprește replica curentă', async () => {
  const { d, said } = setup();
  const stops = [];
  d.on('overlay', (m) => m.kind === 'stop' && stops.push(m));
  d.operatorTalking(true);
  d.operator({ action: 'line', category: 'chat_joke' });
  await flush(300);
  assert.equal(said.length, 0, 'nu vorbește peste om');
  assert.equal(d.idleForSpeech(), false);
  d.operatorUntil = 0; // omul a tăcut
  await flush(900);
  assert.equal(said.length, 1, 'își spune replica după');
  d.stop();
});

// ── AI (cu un „creier” fals, fără costuri) ──
function setupAI(thinkImpl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlad-ai-'));
  const memory = new Memory(dir);
  let calls = 0;
  const brain = {
    enabled: true, busy: false,
    status: () => ({ overBudget: false }),
    think: async (moment) => { calls += 1; return thinkImpl(moment); },
  };
  const liveVoice = { synth: async () => 'data:audio/mpeg;base64,AAAA' };
  const d = new Director({ memory, voices: fakeVoices, config: { ...cfg, aiIntervalSec: 0 }, brain, liveVoice, log: quiet });
  const said = [];
  d.on('overlay', (m) => { if (m.kind === 'speak') { said.push(m); setImmediate(() => d.speechDone(m.id)); } });
  return { d, memory, said, calls: () => calls };
}

test('AI: o singură replică salută pe nume, mulțumește pentru gift și răspunde la chat', async () => {
  let seen = '';
  const { d, memory, said, calls } = setupAI((moment) => {
    seen = moment;
    return { say: 'Bun venit, Ana! Andrei, mersi de gogoașă! Mihai, am 595 de ani.', emotion: 'happy', action: 'bow', remember: [{ userId: 'm1', fact: 'e din Brașov' }] };
  });
  d.handle({ type: 'join', user: { userId: 'a1', nickname: 'Ana' } });
  d.handle({ type: 'gift', user: andrei, giftName: 'Doughnut', count: 1, coins: 30 });
  d.handle({ type: 'chat', user: { userId: 'm1', nickname: 'Mihai' }, text: 'câți ani ai? sunt din Brașov' });
  await flush(450); // trece replica-semnătură a giftului
  await d.aiTurn();
  await flush(450);
  assert.equal(calls(), 1);
  assert.match(seen, /AU INTRAT ACUM[\s\S]*Ana/);
  assert.match(seen, /GIFTURI PRIMITE[\s\S]*Andrei: 1× Doughnut/);
  assert.match(seen, /CHAT[\s\S]*Mihai/);
  const ai = said.find((s) => s.text.startsWith('Bun venit, Ana'));
  assert.ok(ai, 'replica AI a fost spusă');
  assert.ok(ai.audio.startsWith('data:audio/mpeg'));
  assert.ok(memory.get('m1').notes.includes('e din Brașov'));
  d.stop();
});

test('AI: dacă AI-ul nu răspunde (buget/eroare), Vlad folosește replicile gratuite', async () => {
  const { d, said } = setupAI(() => null);
  d.handle({ type: 'join', user: { userId: 'a1', nickname: 'Ana' } });
  await d.aiTurn();
  await flush(450);
  assert.ok(said.some((s) => s.to === 'Ana' && s.audio?.startsWith('/voice/')));
  d.stop();
});
