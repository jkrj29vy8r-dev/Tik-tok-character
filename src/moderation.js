// Filtru simplu: ce NU citim cu voce tare din chat și ce NU lăsăm să iasă din gura lui Vlad.
// Completează lista cu cuvintele care apar la tine pe live.
const BLOCKED = [
  'pula', 'pizda', 'muie', 'futu', 'fut ', 'coaie', 'sugi', 'curva', 'curvă', 'târfă', 'tarfa',
  'cacat', 'căcat', 'bozgor', 'cioara', 'cioară', 'țigan împuțit', 'nigger', 'nigga', 'faggot',
  'retard', 'sinucid', 'kill yourself', 'kys', 'omoara-te', 'omoară-te',
];

const LINK = /(https?:\/\/|www\.|\.com\b|\.ro\b|t\.me|discord\.gg)/i;
const PHONE = /(\+?\d[\d\s-]{7,}\d)/;

const strip = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const BLOCKED_NORM = BLOCKED.map(strip);

export function isClean(text) {
  if (!text) return true;
  const t = strip(text);
  if (BLOCKED_NORM.some((w) => t.includes(w))) return false;
  if (LINK.test(text) || PHONE.test(text)) return false;
  return true;
}

// Pentru chat: întoarce textul sau null dacă nu trebuie trimis la AI.
export function sanitizeIncoming(text) {
  if (!text) return null;
  const t = String(text).replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!t || !isClean(t)) return null;
  return t;
}

// Pentru ieșire: dacă AI-ul a scăpat ceva, nu-l rostim.
export function sanitizeOutgoing(text) {
  if (!text) return null;
  const t = String(text)
    .replace(/[*_#`>]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t || !isClean(t)) return null;
  return t.slice(0, 600);
}
