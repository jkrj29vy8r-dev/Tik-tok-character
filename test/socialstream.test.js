// Teste pentru sursa Social Stream Ninja (mesajele lor → evenimentele pisicii).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSsnParser, cleanSession, ssnCoins } from '../src/sources/socialstream.js';

const IMG = '<img src="https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/eba3a9bb85c33e017f3648eaf88d7189~tplv-obj.webp">';

test('gift TikTok din SSN: nume, număr, monede, combo', () => {
  const parse = createSsnParser();
  const [e] = parse({
    type: 'tiktok', event: 'gift', chatname: 'gusexplains', chatimg: 'https://p16-sign.tiktokcdn.com/a.jpeg',
    chatmessage: `Sent Rose ${IMG} ×5`, hasDonation: '5 coins', donoValue: 0.05,
    meta: { giftName: 'Rose', tiktokGiftCount: 5, tiktokGiftStreakId: 'tiktok-gift-1-7' },
  });
  assert.equal(e.type, 'gift');
  assert.equal(e.user.nickname, 'gusexplains');
  assert.equal(e.user.avatar, 'https://p16-sign.tiktokcdn.com/a.jpeg');
  assert.equal(e.giftName, 'Rose');
  assert.equal(e.count, 5);
  assert.equal(e.coins, 5);
  assert.equal(e.streaking, true);
  assert.equal(e.streakKey, 'ssn:tiktok-gift-1-7');
});

test('gift în română fără nume în meta, cu diamante', () => {
  const [e] = createSsnParser()({ type: 'tiktok', event: 'gift', chatname: 'Maria', chatmessage: `a trimis Trandafir ${IMG} ×2`, hasDonation: '2 💎' });
  assert.equal(e.giftName, 'Trandafir');
  assert.equal(e.count, 2);
  assert.equal(e.coins, 2);
});

test('follow, intrare, like, chat; alte platforme ignorate', () => {
  const parse = createSsnParser();
  assert.equal(parse({ type: 'tiktok', event: 'followed', chatname: 'Ana', chatmessage: 'followed the host' })[0].type, 'follow');
  assert.equal(parse({ type: 'tiktok', event: 'joined', chatname: 'Ana', chatmessage: 'joined' })[0].type, 'join');
  assert.equal(parse({ type: 'tiktok', event: 'liked', chatname: 'Ana', chatmessage: 'liked the LIVE' })[0].count, 15);
  const [c] = parse({ type: 'tiktok', chatname: 'Ana', chatmessage: 'blue <b>please</b>', event: false });
  assert.equal(c.type, 'chat');
  assert.equal(c.text, 'blue please');
  assert.deepEqual(parse({ type: 'youtube', chatname: 'X', chatmessage: 'hi' }), []);
});

test('ID-ul sesiunii: simplu sau dintr-un link', () => {
  assert.equal(cleanSession(' Ab12cd '), 'Ab12cd');
  assert.equal(cleanSession('https://socialstream.ninja/dock.html?session=XyZ987&lanonly'), 'XyZ987');
  assert.equal(cleanSession(''), '');
  assert.equal(ssnCoins({ hasDonation: '1,000 coins' }), 1000);
});
