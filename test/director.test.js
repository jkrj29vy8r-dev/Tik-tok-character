import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Director } from '../src/director.js';
import { Memory } from '../src/memory.js';
import { renderContext } from '../src/brain.js';
import { speakableName } from '../src/persona.js';
import { sanitizeIncoming, sanitizeOutgoing } from '../src/moderation.js';
import { rankFor, castleFor } from '../src/economy.js';

const quiet = { info() {}, warn() {}, error() {} };
const cfg = { chatIntervalSec: 0, idleAfterSec: 9999, aiGiftThreshold: 99 };
const andrei = { userId: 'u1', uniqueId: 'andrei_iasi99', nickname: 'Andrei' };

function setup({ brain } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlad-'));
  const memory = new Memory(dir);
  const b = brain || { enabled: false, busy: false, think: async () => null };
  const tts = { enabled: false, synth: async () => null };
  const d = new Director({ brain: b, tts, memory, config: cfg, log: quiet });
  const said = [];
  d.on('overlay', (m) => {
    if (m.kind === 'speak') {
      said.push(m);
      setImmediate(() => d.speechDone(m.id));
    }
  });
  return { d, memory, said };
}

const flush = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('numele devin pronunțabile', () => {
  assert.equal(speakableName('', 'andrei_2009xx'), 'Andrei xx');
  assert.equal(speakableName('Maria 🌹', 'm'), 'Maria');
  assert.equal(speakableName('', ''), 'Muritorule');
});

test('moderarea blochează insulte, linkuri, telefoane', () => {
  assert.equal(sanitizeIncoming('esti o curva'), null);
  assert.equal(sanitizeIncoming('intra pe www.site.ro'), null);
  assert.equal(sanitizeIncoming('suna la 0722 123 456'), null);
  assert.equal(sanitizeIncoming('salut conte!'), 'salut conte!');
  assert.equal(sanitizeOutgoing('**Bun** venit 🦇'), 'Bun venit');
});

test('ranguri și niveluri de castel', () => {
  assert.equal(rankFor(0), 'Muritor');
  assert.equal(rankFor(150), 'Boier');
  assert.equal(rankFor(25000), 'Mâna Dreaptă a Contelui');
  const c = castleFor(6000);
  assert.equal(c.level.name, 'Turnul de Strajă');
  assert.equal(c.next.name, 'Sala Tronului');
  assert.ok(c.progress > 0.4 && c.progress < 0.6);
});

test('gifturile mici se grupează într-o singură replică', async () => {
  const { d, memory, said } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 1, coins: 1 });
  d.handle({ type: 'gift', user: { userId: 'u2', nickname: 'Maria' }, giftName: 'Rose', count: 1, coins: 1 });
  await flush(2700);
  const giftLines = said.filter((s) => /Andrei/.test(s.text) && /Maria/.test(s.text));
  assert.equal(giftLines.length, 1);
  assert.equal(memory.get('u1').coins, 1);
  assert.equal(memory.castle.totalCoins, 2);
  d.stop();
});

test('urcarea în rang primește ceremonie', async () => {
  const { d, said } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Hand Hearts', count: 1, coins: 100 });
  await flush(450);
  assert.ok(said.some((s) => /Boier/.test(s.text)), said.map((s) => s.text).join(' | '));
  d.stop();
});

test('streak-ul în desfășurare nu se numără de două ori', async () => {
  const { d, memory } = setup();
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 3, coins: 3, streaking: true });
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 5, coins: 5, streaking: false });
  assert.equal(memory.get('u1').coins, 5);
  d.stop();
});

test('adoarme la 0 energie și se trezește doar cu gifturi suficiente', async () => {
  const { d, said } = setup();
  d.energy = 0;
  d.handle({ type: 'like', user: andrei, count: 1000, total: 1000 });
  assert.equal(d.energy, 0, 'like-urile nu-l trezesc');
  d.handle({ type: 'gift', user: andrei, giftName: 'Rose', count: 10, coins: 10 });
  assert.equal(d.energy, 0);
  d.handle({ type: 'gift', user: andrei, giftName: 'Doughnut', count: 1, coins: 30 });
  await flush(450);
  assert.ok(d.energy >= 35);
  assert.ok(said.some((s) => s.action === 'wake'));
  d.stop();
});

test('battle pierdut activează o pedeapsă; MVP-ul e cel cu cele mai multe monede', async () => {
  const { d, said } = setup();
  d.handle({ type: 'battleStart', battleId: 'b1', opponent: 'Contesa_Elena', durationSec: 120 });
  d.handle({ type: 'battleScore', myScore: 100, theirScore: 500 });
  d.handle({ type: 'battleEnd', myScore: 100, theirScore: 500 });
  await flush(450);
  assert.ok(d.punishment?.text);
  assert.equal(d.battle.active, false);

  d.handle({ type: 'battleStart', battleId: 'b2', opponent: 'Rege', durationSec: 120 });
  d.handle({ type: 'gift', user: andrei, giftName: 'Galaxy', count: 1, coins: 1000 });
  d.handle({ type: 'battleEnd', myScore: 900, theirScore: 10 });
  await flush(900);
  assert.ok(said.some((s) => /Andrei/.test(s.text) && /(VICTORIE|câștigat)/i.test(s.text)), said.map((s) => s.text).join(' | '));
  d.stop();
});

test('AI-ul primește contextul și amintirile se salvează', async () => {
  let seenTask = null;
  let seenCtx = null;
  const brain = {
    enabled: true,
    busy: false,
    think: async (task, ctx) => {
      seenTask = task;
      seenCtx = ctx;
      return { say: 'Andrei din Iași, bine ai venit!', emotion: 'happy', action: 'bow', remember: [{ userId: 'u1', fact: 'e din Iași' }] };
    },
  };
  const { d, memory, said } = setup({ brain });
  d.handle({ type: 'chat', user: andrei, text: 'salut, sunt din Iasi' });
  await d.replyToChat();
  assert.equal(seenTask, 'Răspunde la chat.');
  assert.equal(seenCtx.chat[0].text, 'salut, sunt din Iasi');
  assert.deepEqual(memory.get('u1').notes, ['e din Iași']);
  assert.ok(said.some((s) => s.text.includes('Iași')));
  const rendered = renderContext(seenTask, seenCtx);
  assert.match(rendered, /CHAT NOU/);
  assert.match(rendered, /Energie:/);
  d.stop();
});

test('comanda !rang răspunde fără AI', async () => {
  const { d, said } = setup();
  d.handle({ type: 'chat', user: andrei, text: '!rang' });
  await flush(450);
  assert.ok(said.some((s) => /Muritor/.test(s.text)));
  d.stop();
});

test('operatorul poate face personajul să spună un text exact', async () => {
  const { d, said } = setup();
  d.operator({ action: 'say', text: 'Test de la operator.' });
  await flush(450);
  assert.equal(said.at(-1).text, 'Test de la operator.');
  d.stop();
});
