// Transformă „andrei_2009xx.ro” în „Andrei” pentru afișare pe ecran.
const STOP = new Set(['din', 'de', 'la', 'si', 'și', 'cu', 'the', 'of']);

export function speakableName(nickname, uniqueId) {
  const raw = (nickname && nickname.trim()) || uniqueId || 'muritorule';
  let n = raw
    .replace(/[@#_.\-]+/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\d{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!n) n = 'muritorule';
  const words = n.split(' ').slice(0, 3);
  while (words.length > 1 && STOP.has(words[words.length - 1].toLowerCase())) words.pop();
  n = words.join(' ');
  if (n.length > 22) n = n.slice(0, 22).trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
}
