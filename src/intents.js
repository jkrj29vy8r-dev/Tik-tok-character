// „Creierul” din cod: recunoaște ce vrea omul din chat și alege categoria de replică.
// Fără AI, fără costuri. Lucrează pe text fără diacritice, cu litere mici.

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Ordinea contează: prima regulă potrivită câștigă. Scorul = cât de interesant e mesajul.
const RULES = [
  { cat: 'chat_sad', score: 9, re: /\b(sunt trist|ma simt (rau|singur)|vreau sa mor|nu mai pot|deprimat|depresie|plang|sunt singur)\b/ },
  { cat: 'chat_birthday', score: 8, re: /\b(e|este|azi e|astazi e) ziua mea\b|\bam ziua\b|\bimplinesc\b/ },
  { cat: 'chat_insult', score: 2, re: /\b(prost|fraier|urat|penibil|cringe|jalnic|nasol|ratat|idiot|bot prost|esti fake)\b/ },
  { cat: 'chat_age', score: 7, re: /\b(cati ani ai|ce varsta ai|cat de batran|varsta ta)\b/ },
  { cat: 'chat_real', score: 7, re: /\b(esti (real|om|ai|robot|bot|fake)|e (un )?(ai|bot|robot)|inteligenta artificiala|cine te (face|controleaza)|cine e in spate)\b/ },
  { cat: 'chat_howareyou', score: 4, re: /\b(ce (mai )?faci|cum esti|ce mai zici|cum te simti)\b/ },
  { cat: 'chat_where', score: 6, re: /\b(de unde esti|unde (stai|locuiesti)|din ce oras esti)\b/ },
  { cat: 'chat_story', score: 7, re: /\b(poveste|povesteste|spune-ne ceva|o intamplare|story)\b/ },
  { cat: 'chat_joke', score: 7, re: /\b(banc|gluma|glumă|spune o gluma|fa-ne sa radem|ceva amuzant)\b/ },
  { cat: 'chat_sing', score: 6, re: /\b(canta|cantec|melodie|manele?)\b/ },
  { cat: 'chat_garlic', score: 6, re: /\b(usturoi|usturoiul|mujdei)\b/ },
  { cat: 'chat_igor', score: 6, re: /\bigor\b/ },
  { cat: 'chat_sun', score: 5, re: /\b(soare|soarele|lumina zilei|ziua iesi)\b/ },
  { cat: 'chat_history', score: 5, re: /\b(stefan cel mare|mihai viteazul|tepes|istorie|otomani|turci|1462|bran)\b/ },
  { cat: 'chat_school', score: 6, re: /\b(examen|bac|bacalaureat|teza|lucrare|scoala|facultate|test maine|olimpiada)\b/ },
  { cat: 'chat_food', score: 4, re: /\b(mananci|mancare|ce mananca|shaorma|pizza|sarmale|foame)\b/ },
  { cat: 'chat_romance', score: 5, re: /\b(prietena|iubita|iubire|dragoste|casatorit|contesa|crush)\b/ },
  { cat: 'chat_pet', score: 5, re: /\bam (un|o) (caine|catel|pisica|pisic|papagal|hamster|iepure)\b/ },
  { cat: 'chat_city', score: 5, re: /\b(sunt|suntem|scriu) din\b/ },
  { cat: 'chat_name', score: 4, re: /\b(ma numesc|ma cheama|numele meu e)\b/ },
  { cat: 'chat_love', score: 5, re: /\b(te iubesc|te ador|esti (cel mai tare|tare|super|smecher|genial|frumos|top)|cel mai tare live|iubesc live)\b/ },
  { cat: 'chat_bye', score: 3, re: /\b(pa pa|pa\b|noapte buna|plec|ma duc la somn|ne vedem maine)\b/ },
  { cat: 'chat_hello', score: 3, re: /\b(salut|buna|buna seara|hello|hey|hei|neata|servus|ceau|sal)\b/ },
];

/** @returns {{category: string, score: number}} */
export function detectIntent(text) {
  const t = norm(text);
  for (const r of RULES) if (r.re.test(t)) return { category: r.cat, score: r.score };
  if (t.includes('?')) return { category: 'chat_question', score: 3 };
  if (/\b(vlad|conte|contele|dracula)\b/.test(t)) return { category: 'chat_generic', score: 2 };
  return { category: 'chat_generic', score: 0 };
}

// Fapte pe care Vlad le ține minte (doar lucruri spuse de om despre el, nesensibile).
const FACTS = [
  { re: /\b(?:sunt|scriu) din ([a-z][a-z\-]{2,20})(?: ([a-z][a-z\-]{2,20}))?/, fmt: (m) => `e din ${city(m[1], m[2])}` },
  { re: /\b(?:ma numesc|ma cheama|numele meu e) ([a-z][a-z\-]{1,20})/, fmt: (m) => `îl/o cheamă ${titleCase(m[1])}` },
  { re: /\bam (?:un|o) (caine|catel|pisica|papagal|hamster|iepure)(?: (?:pe nume|care se numeste|numit) ([a-z]{2,15}))?/, fmt: (m) => `are ${m[1]}${m[2] ? ` pe nume ${titleCase(m[2])}` : ''}` },
  { re: /\b(?:am|dau) (examen|bac|bacalaureat|teza|olimpiada)/, fmt: (m) => `are ${m[1]} curând` },
  { re: /\b(?:e|este|azi e|astazi e) ziua mea\b/, fmt: () => `și-a serbat ziua pe ${new Date().toLocaleDateString('ro-RO')}` },
  { re: /\btin cu ([a-z][a-z ]{2,20})/, fmt: (m) => `ține cu ${titleCase(m[1])}` },
];

export function extractFacts(text) {
  const t = norm(text);
  const out = [];
  for (const f of FACTS) {
    const m = t.match(f.re);
    if (m) out.push(f.fmt(m).trim());
  }
  return out;
}

// Orașe din două cuvinte: „baia mare”, „targu mures”, „cluj napoca” etc.
const TWO_WORD = ['baia', 'satu', 'piatra', 'targu', 'drobeta', 'ramnicu', 'sfantu', 'miercurea', 'cluj', 'alba', 'turnu', 'campulung', 'curtea', 'sighetu', 'negresti'];
function city(first, second) {
  return titleCase(second && TWO_WORD.includes(first) ? `${first} ${second}` : first);
}

function titleCase(s) {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
