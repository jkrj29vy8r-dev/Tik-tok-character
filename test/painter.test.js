// Teste pentru logica studioului Meowcasso (fără server, fără overlay).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { Studio, displayName } from '../src/painter/studio.js';
import { findColor, LINES } from '../src/painter/lines.js';

const config = { tierColor: 10, tierPremium: 100, tierPopart: 1000, likesPerSplash: 1000, idleAfterSec: 999 };
const quiet = { info() {}, warn() {}, error() {} };

function makeStudio() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meow-'));
  const s = new Studio({ config, dataDir: dir, log: quiet });
  const out = [];
  s.on('overlay', (m) => out.push(m));
  return { s, out };
}
const user = (n, avatar) => ({ userId: n, uniqueId: n, nickname: n, avatar });
const gift = (n, coins, extra = {}) => ({ type: 'gift', user: user(n), giftName: 'Rose', count: 1, coins, streaking: false, ...extra });

test('pragurile: 1 = creion, 10 = color, 100 = premium, 1000 = pop art', () => {
  const { s } = makeStudio();
  assert.equal(s.tierFor(1), 'sketch');
  assert.equal(s.tierFor(9), 'sketch');
  assert.equal(s.tierFor(10), 'color');
  assert.equal(s.tierFor(99), 'color');
  assert.equal(s.tierFor(100), 'premium');
  assert.equal(s.tierFor(1000), 'popart');
  s.stop();
});

test('primul gift începe imediat pictura, următorii stau la coadă', () => {
  const { s, out } = makeStudio();
  s.handle(gift('ana', 100));
  s.handle(gift('dan', 1));
  assert.equal(s.current.job.person.name, 'Ana');
  assert.equal(s.current.job.tier, 'premium');
  assert.equal(s.queue.length, 1);
  assert.ok(out.some((m) => m.kind === 'paint'));
  s.stop();
});

test('același om la coadă: monedele se adună și primește upgrade', () => {
  const { s, out } = makeStudio();
  s.handle(gift('ana', 100)); // ocupă șevaletul
  s.handle(gift('dan', 5));
  s.handle(gift('dan', 5));
  assert.equal(s.queue.length, 1);
  assert.equal(s.queue[0].tier, 'color');
  s.handle(gift('dan', 95));
  assert.equal(s.queue[0].tier, 'premium');
  assert.ok(out.some((m) => m.kind === 'alert' && m.type === 'upgrade'));
  s.stop();
});

test('combo (streak): se pictează o singură dată, la final', () => {
  const { s } = makeStudio();
  s.handle(gift('ana', 3, { streaking: true, count: 3 }));
  assert.equal(s.current, null);
  s.handle(gift('ana', 12, { streaking: false, count: 12 }));
  assert.equal(s.current.job.tier, 'color');
  assert.equal(s.current.job.count, 12);
  assert.equal(s.queue.length, 0);
  s.stop();
});

test('tap-tap: la prag face SPLASH și cel mai harnic primește schiță gratuită', () => {
  const { s, out } = makeStudio();
  s.handle({ type: 'like', user: user('ana'), count: 400 });
  s.handle({ type: 'like', user: user('dan'), count: 700 });
  const sp = out.find((m) => m.kind === 'splash');
  assert.ok(sp);
  assert.equal(sp.person.name, 'Dan');
  assert.equal(s.current.job.free, true);
  assert.equal(s.taps.count, 0);
  s.stop();
});

test('portretele terminate ajung pe Wall of Fame (maxim 6)', async () => {
  const { s } = makeStudio();
  for (let i = 0; i < 8; i += 1) {
    s.handle(gift(`om${i}`, 100));
    s.finish();
  }
  assert.equal(s.stats.wall.length, 6);
  assert.equal(s.stats.paintedToday, 8);
  s.stop();
});

test('poza de profil TikTok trece prin proxy-ul local', () => {
  const { s } = makeStudio();
  const p = s.person(user('ana', 'https://p16-sign.tiktokcdn.com/abc.jpeg?x=1'));
  assert.match(p.avatar, /^\/api\/avatar\?u=https%3A%2F%2Fp16-sign\.tiktokcdn\.com/);
  assert.equal(s.person(user('dan', 'javascript:alert(1)')).avatar, null);
  s.stop();
});

test('numele urâte nu ajung pe ecran sau în voce', () => {
  assert.equal(displayName({ nickname: 'andrei_2009.ro' }), 'Andrei ro');
  assert.equal(displayName({ nickname: 'muie psd' }), 'my friend');
  assert.equal(displayName({ nickname: '🔥🔥', uniqueId: 'maria.x' }), 'my friend');
  assert.equal(displayName({ nickname: 'Bianca' }), 'Bianca');
});

test('culorile din chat (engleză și română)', () => {
  assert.equal(findColor('blue please'), 'blue');
  assert.equal(findColor('vreau ALBASTRU'), 'blue');
  assert.equal(findColor('roz!!'), 'pink');
  assert.equal(findColor('credit card'), null); // „red” în interiorul altui cuvânt nu contează
  assert.equal(findColor('salut'), null);
});

test('regula TikTok: nicio replică nu cere gifturi', () => {
  const begging = /\b(send|donate|gift me|coins?|need \d+|who.?s next to send|drop a (rose|gift))\b/i;
  for (const [cat, list] of Object.entries(LINES)) {
    for (const line of list) assert.doesNotMatch(line, begging, `${cat}: ${line}`);
  }
});

test('borcanul cu gifturi: total pe live, cel mai generos și ultimul follower', () => {
  const { s } = makeStudio();
  s.handle(gift('ana', 30));
  s.handle(gift('dan', 100));
  s.handle(gift('ana', 5, { count: 5 }));
  s.handle({ type: 'follow', user: user('ioana') });
  const snap = s.snapshot();
  assert.equal(snap.session.coins, 135);
  assert.equal(snap.session.top.person.name, 'Dan');
  assert.equal(snap.session.jarCount, 7);
  assert.equal(snap.latestFollower.name, 'Ioana');
  s.stop();
});

test('trandafirii se adună pe tot live-ul până la premium (prag 30 în test)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meow-'));
  const s = new Studio({ config: { ...config, tierPremium: 30, tierPopart: 300 }, dataDir: dir, log: quiet });
  const out = [];
  s.on('overlay', (m) => out.push(m));
  s.handle(gift('ana', 10)); // graffiti, pictat imediat
  s.finish();
  s.handle(gift('ana', 5)); // schiță
  s.finish();
  assert.equal(s.progressOf('ana').n, 15);
  assert.ok(out.some((m) => m.kind === 'progress' && m.n === 15 && m.goal === 30));
  s.handle(gift('ana', 15)); // 30 → premium deblocat
  assert.equal(s.current.job.tier, 'premium');
  assert.equal(s.progressOf('ana'), null); // contorul o ia de la zero
  assert.ok(out.some((m) => m.kind === 'alert' && /UNLOCKED/.test(m.text)));
  s.stop();
});

test('progresul se păstrează după restart în aceeași zi', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meow-'));
  const a = new Studio({ config: { ...config, tierPremium: 30 }, dataDir: dir, log: quiet });
  a.handle(gift('dan', 7));
  a.stop();
  const b = new Studio({ config: { ...config, tierPremium: 30 }, dataDir: dir, log: quiet });
  assert.equal(b.progressOf('dan').n, 7);
  b.stop();
});

test('pop art: ajunge „Masterpiece of the day”, nu printre ramele mici', () => {
  const { s } = makeStudio();
  s.handle(gift('ana', 100));
  s.finish();
  s.handle(gift('dan', 1000));
  s.finish();
  assert.equal(s.stats.master.name, 'Dan');
  assert.equal(s.stats.wall.length, 1);
  assert.equal(s.stats.wall[0].name, 'Ana');
  assert.equal(s.wallMessage().master.name, 'Dan');
  s.stop();
});
