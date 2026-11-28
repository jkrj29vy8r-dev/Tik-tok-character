// Economia castelului: ranguri pentru spectatori, nivelurile castelului (obiectivul comun),
// energia și rolurile speciale ale unor gifturi. Totul e configurabil aici.

// Rang pe baza monedelor donate în total (de-a lungul tuturor live-urilor).
export const RANKS = [
  { min: 0, name: 'Muritor' },
  { min: 1, name: 'Slugă' },
  { min: 100, name: 'Boier' },
  { min: 1000, name: 'Cavaler al Dragonului' },
  { min: 5000, name: 'Voievod' },
  { min: 20000, name: 'Mâna Dreaptă a Contelui' },
];

export function rankFor(coins) {
  let r = RANKS[0];
  for (const rank of RANKS) if (coins >= rank.min) r = rank;
  return r.name;
}

export function nextRank(coins) {
  return RANKS.find((r) => r.min > coins) || null;
}

// Castelul crește cu TOATE monedele comunității, permanent. E obiectivul comun
// („mai avem 2.300 până la Sala Tronului”) — motorul principal de retenție.
export const CASTLE_LEVELS = [
  { min: 0, name: 'Cripta', unlock: 'sicriul și o lumânare LED' },
  { min: 2000, name: 'Turnul de Strajă', unlock: 'liliecii-dronă' },
  { min: 10000, name: 'Sala Tronului', unlock: 'tronul și pelerina roșie de gală' },
  { min: 35000, name: 'Biblioteca Interzisă', unlock: 'poveștile secrete din 1462' },
  { min: 100000, name: 'Turnul Dragonului', unlock: 'dragonul de pe castel și vocea de război' },
  { min: 300000, name: 'Cetatea Neagră', unlock: 'forma finală a Contelui' },
];

export function castleFor(totalCoins) {
  let idx = 0;
  CASTLE_LEVELS.forEach((l, i) => {
    if (totalCoins >= l.min) idx = i;
  });
  const cur = CASTLE_LEVELS[idx];
  const next = CASTLE_LEVELS[idx + 1] || null;
  const progress = next ? (totalCoins - cur.min) / (next.min - cur.min) : 1;
  return { index: idx, level: cur, next, progress: Math.max(0, Math.min(1, progress)) };
}

// Energie: 0–100. Scade încet în timp, crește cu gifturi și (puțin) cu like-uri/share-uri.
export const ENERGY = {
  max: 100,
  decayPerMinute: 2.5, // ~40 de minute de la plin la gol fără nicio interacțiune
  perCoin: 0.35, // 100 de monede ≈ +35%
  perLikeBatch: 0.5, // per 100 like-uri
  perShare: 1,
  perFollow: 1.5,
  wakeCoins: 30, // câte monede (dintr-un singur gift) îl trezesc din sicriu
};

export function energyMood(energy) {
  if (energy <= 0) return 'sleeping';
  if (energy < 10) return 'dying';
  if (energy < 30) return 'thirsty';
  if (energy < 70) return 'normal';
  return 'glorious';
}

export const MOOD_LABELS = {
  sleeping: 'Doarme în sicriu',
  dying: 'Pe moarte',
  thirsty: 'Însetat',
  normal: 'Normal',
  glorious: 'Glorios',
};

// Roluri speciale pe numele giftului (numele vin în engleză din TikTok).
// "garlic" = giftul care îl „enervează” comic. Un gift ieftin și des → interacțiuni amuzante, frecvente.
export const GIFT_ROLES = {
  GG: 'garlic',
  'Ice Cream Cone': 'garlic',
};

export function giftRole(giftName) {
  return GIFT_ROLES[giftName] || null;
}

// Câte monede are un gift (TikTok trimite diamondCount per bucată).
export function giftCoins(diamondsPerUnit, repeatCount) {
  return Math.max(0, Number(diamondsPerUnit) || 0) * Math.max(1, Number(repeatCount) || 1);
}
