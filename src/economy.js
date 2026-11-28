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

// Energia e un joc al COMUNITĂȚII: like-urile și mesajele o țin plină, nu doar gifturile.
// (Regulile TikTok penalizează presiunea pentru gifturi; așa, oricine îl poate ține treaz.)
export const ENERGY = {
  max: 100,
  decayPerMinute: 3, // ~33 de minute de la plin la gol fără nicio interacțiune
  perCoin: 0.35, // 100 de monede ≈ +35%
  perLike: 0.02, // 50 de like-uri ≈ +1%
  perChat: 0.4, // un mesaj ≈ +0,4% (max. un mesaj / om / 20 s)
  chatCooldownMs: 20_000,
  perShare: 3,
  perFollow: 3,
  // Trezirea din sicriu: puncte adunate din orice interacțiune
  wakePoints: 60,
  wakePerCoin: 2, // 30 de monede trezesc singure
  wakePerLike: 0.05, // ~1.200 de like-uri trezesc singure
  wakePerChat: 2, // ~30 de mesaje trezesc singure
  wakePerShare: 10,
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

// Reacții-semnătură: fiecare gift are mereu ACEEAȘI reacție (stil NPC) + efect vizual/sonor.
// Cheia = numele giftului venit din TikTok (în engleză), cu litere mici.
// fx: blood | music | garlic | heart | dragon | gold | stars | bats | lightning | bat_form | final_form
export const GIFT_SIGNATURES = {
  rose: { line: 'sig_rose', fx: 'blood' },
  rosa: { line: 'sig_rose', fx: 'blood' },
  tiktok: { line: 'sig_tiktok', fx: 'music' },
  gg: { line: 'sig_garlic', fx: 'garlic', garlic: true },
  'ice cream cone': { line: 'sig_garlic', fx: 'garlic', garlic: true },
  'finger heart': { line: 'sig_finger_heart', fx: 'heart' },
  'heart me': { line: 'sig_heart_me', fx: 'dragon', fanClub: true },
  doughnut: { line: 'sig_doughnut', fx: 'blood' },
  perfume: { line: 'sig_perfume', fx: 'stars' },
  'hand hearts': { line: 'sig_hand_hearts', fx: 'heart' },
  corgi: { line: 'sig_corgi', fx: 'bats' },
  'money gun': { line: 'sig_money_gun', fx: 'gold' },
  galaxy: { line: 'sig_galaxy', fx: 'stars' },
  lion: { line: 'sig_lion', fx: 'bat_form', formSec: 25 },
  universe: { line: 'sig_universe', fx: 'final_form', formSec: 40 },
};

// Nume în română (dacă TikTok le trimite localizate) → numele englezesc.
const GIFT_ALIASES = {
  trandafir: 'rose', 'inimă cu degete': 'finger heart', 'inima cu degete': 'finger heart',
  gogoașă: 'doughnut', gogoasa: 'doughnut', parfum: 'perfume', 'mâini inimă': 'hand hearts',
  'pistol cu bani': 'money gun', galaxie: 'galaxy', leu: 'lion', univers: 'universe',
  'cornet de înghețată': 'ice cream cone', 'înghețată': 'ice cream cone',
};

export function giftSignature(giftName) {
  const n = String(giftName || '').trim().toLowerCase();
  return GIFT_SIGNATURES[n] || GIFT_SIGNATURES[GIFT_ALIASES[n]] || null;
}

// Efect pentru gifturile fără semnătură, după valoare.
export function tierFx(coins) {
  if (coins >= 1000) return 'lightning';
  if (coins >= 100) return 'gold';
  if (coins >= 10) return 'bats';
  return 'blood';
}

export function giftRole(giftName) {
  return giftSignature(giftName)?.garlic ? 'garlic' : null;
}

// Câte monede are un gift (TikTok trimite diamondCount per bucată).
export function giftCoins(diamondsPerUnit, repeatCount) {
  return Math.max(0, Number(diamondsPerUnit) || 0) * Math.max(1, Number(repeatCount) || 1);
}
