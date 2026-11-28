// Simulator de live: generează spectatori, chat, gifturi și battle-uri false,
// ca să poți testa personajul fără să intri live.

export const SIM_USERS = [
  { userId: 'u1', uniqueId: 'andrei_iasi99', nickname: 'Andrei 🦇' },
  { userId: 'u2', uniqueId: 'mariaa.b', nickname: 'Maria' },
  { userId: 'u3', uniqueId: 'gigel_bossu', nickname: 'Gigel Bossu' },
  { userId: 'u4', uniqueId: 'ioana_xo', nickname: 'Ioana' },
  { userId: 'u5', uniqueId: 'vlad_fan_2010', nickname: 'darkboy' },
  { userId: 'u6', uniqueId: 'bianca.cluj', nickname: 'Bianca din Cluj' },
  { userId: 'u7', uniqueId: 'mihai.tm', nickname: 'Mihai' },
  { userId: 'u8', uniqueId: 'tanti_veta', nickname: 'Tanti Veta' },
];

export const SIM_GIFTS = [
  { name: 'Rose', diamonds: 1, streak: true, w: 30 },
  { name: 'GG', diamonds: 1, streak: true, w: 12 },
  { name: 'TikTok', diamonds: 1, streak: true, w: 15 },
  { name: 'Ice Cream Cone', diamonds: 1, streak: true, w: 8 },
  { name: 'Heart Me', diamonds: 1, streak: true, w: 6 },
  { name: 'Finger Heart', diamonds: 5, streak: true, w: 10 },
  { name: 'Perfume', diamonds: 20, streak: true, w: 4 },
  { name: 'Doughnut', diamonds: 30, streak: true, w: 6 },
  { name: 'Hand Hearts', diamonds: 100, streak: false, w: 3 },
  { name: 'Corgi', diamonds: 299, streak: false, w: 1.5 },
  { name: 'Money Gun', diamonds: 500, streak: false, w: 1 },
  { name: 'Galaxy', diamonds: 1000, streak: false, w: 0.4 },
  { name: 'Lion', diamonds: 29999, streak: false, w: 0.03 },
  { name: 'Universe', diamonds: 34999, streak: false, w: 0.01 },
];

const CHAT = [
  'salut vlad!', 'de unde ești conte?', 'ce mai faci?', 'esti real sau ai?', 'cati ani ai de fapt',
  'iti place usturoiul?', 'sunt din Iasi', 'am examen maine la mate', 'spune o poveste!', 'hahaha',
  'cine e Igor?', 'ce mananca vampirii la micul dejun', 'esti cel mai tare live', 'vlad cant-o una',
  'eu sunt din Timisoara', 'ai prietena?', 'ce echipa tii?', 'imi place castelul', 'buna seara tuturor',
  'zi ceva de Stefan cel Mare', 'cum e in sicriu?', 'am un caine pe nume Rex', '!rang', '!castel',
];

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const weighted = (list) => {
  const total = list.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  for (const x of list) if ((r -= x.w) <= 0) return x;
  return list[0];
};

export function giftEvent(user, giftName, count = 1) {
  const g = SIM_GIFTS.find((x) => x.name === giftName) || { name: giftName, diamonds: 1 };
  return { type: 'gift', user, giftName: g.name, count, streaking: false, coins: g.diamonds * count, giftImage: null };
}

export function startSimulator({ onEvent, intensity = 1, battles = true }) {
  let likes = 0;
  let viewers = 40;
  const timers = [];
  const every = (ms, fn) => timers.push(setInterval(fn, ms / intensity));

  every(4000, () => onEvent({ type: 'chat', user: rand(SIM_USERS), text: rand(CHAT) }));
  every(7000, () => {
    const g = weighted(SIM_GIFTS);
    const count = g.streak ? 1 + Math.floor(Math.random() * (Math.random() < 0.2 ? 15 : 3)) : 1;
    onEvent(giftEvent(rand(SIM_USERS), g.name, count));
  });
  every(3000, () => {
    const n = 20 + Math.floor(Math.random() * 120);
    likes += n;
    onEvent({ type: 'like', user: rand(SIM_USERS), count: n, total: likes });
  });
  every(20000, () => onEvent({ type: Math.random() < 0.6 ? 'follow' : 'share', user: rand(SIM_USERS) }));
  every(9000, () => onEvent({ type: 'join', user: rand(SIM_USERS) }));
  every(5000, () => {
    viewers = Math.max(5, viewers + Math.round((Math.random() - 0.45) * 8));
    onEvent({ type: 'viewers', count: viewers });
  });

  if (battles) {
    let battle = null;
    every(1500, () => {
      if (!battle && Math.random() < 0.004 * intensity) {
        battle = { my: 0, their: 0, left: 120 };
        onEvent({ type: 'battleStart', battleId: String(Date.now()), opponent: rand(['Contesa_Elena', 'Regele Burger', 'Mama Natura Live']), durationSec: 120 });
      } else if (battle) {
        battle.left -= 1.5;
        battle.my += Math.random() < 0.5 ? Math.floor(Math.random() * 60) : 0;
        battle.their += Math.random() < 0.5 ? Math.floor(Math.random() * 60) : 0;
        onEvent({ type: 'battleScore', myScore: battle.my, theirScore: battle.their });
        if (battle.left <= 0) {
          onEvent({ type: 'battleEnd', myScore: battle.my, theirScore: battle.their });
          battle = null;
        }
      }
    });
  }

  return { stop: () => timers.forEach(clearInterval) };
}
