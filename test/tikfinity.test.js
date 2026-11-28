import test from 'node:test';
import assert from 'node:assert/strict';
import { createParser } from '../src/sources/tikfinity.js';

test('TikFinity: gift, chat, like, member, social sunt transformate corect', () => {
  const p = createParser('smvx07');
  const [g] = p({ event: 'gift', data: { userId: '7', uniqueId: 'ana_99', nickname: 'Ana', giftName: 'Rose', diamondCount: 1, repeatCount: 5, giftType: 1, repeatEnd: true } });
  assert.equal(g.type, 'gift'); assert.equal(g.giftName, 'Rose'); assert.equal(g.count, 5); assert.equal(g.coins, 5); assert.equal(g.streaking, false);
  assert.equal(g.user.nickname, 'Ana');
  const [s] = p({ event: 'gift', data: { user: { userId: '8', nickname: 'Bogdan' }, gift: { name: 'Lion', diamondCount: 29999, type: 2 } } });
  assert.equal(s.coins, 29999); assert.equal(s.user.nickname, 'Bogdan');
  assert.deepEqual(p({ event: 'chat', data: { userId: '7', nickname: 'Ana', comment: 'salut' } })[0].text, 'salut');
  assert.equal(p({ event: 'like', data: { userId: '7', likeCount: 15, totalLikeCount: 900 } })[0].total, 900);
  assert.equal(p({ event: 'member', data: { userId: '9', nickname: 'Ion' } })[0].type, 'join');
  assert.equal(p({ event: 'social', data: { userId: '9', nickname: 'Ion', displayType: 'pm_mt_msg_viewer_follow' } })[0].type, 'follow');
  assert.equal(p({ event: 'roomUser', data: { viewerCount: 42 } })[0].count, 42);
  assert.deepEqual(p({ event: 'necunoscut', data: {} }), []);
});

test('TikFinity: battle start, scor și final', () => {
  const p = createParser('smvx07');
  const [b] = p({ event: 'linkMicBattle', data: { battleUsers: [{ userId: '1', uniqueId: 'altcineva', nickname: 'Rivalul' }, { userId: '2', uniqueId: 'smvx07', nickname: 'Eu' }] } });
  assert.equal(b.type, 'battleStart'); assert.equal(b.opponent, 'Rivalul');
  const [sc] = p({ event: 'linkMicArmies', data: { battleStatus: 1, battleArmies: [{ hostUserId: '2', points: 300 }, { hostUserId: '1', points: 100 }] } });
  assert.deepEqual([sc.myScore, sc.theirScore], [300, 100]);
  assert.equal(p({ event: 'linkMicArmies', data: { battleStatus: 2, battleArmies: [{ hostUserId: '2', points: 500 }] } })[0].type, 'battleEnd');
});
