// npm run voices          -> descarcă vocile care lipsesc
// npm run voices:check    -> arată ce replici nu au încă voce (și scrie voice/todo.json)
import fs from 'node:fs';
import path from 'node:path';
import { VoiceBank } from '../src/voicebank.js';
import { LINE_BY_ID } from '../src/lines.js';

const bank = new VoiceBank();
if (process.argv.includes('--check')) {
  const s = bank.status();
  console.log(`Replici: ${s.total} · cu voce locală: ${s.local} · în manifest: ${s.inManifest} · fără voce: ${s.missing.length}`);
  const todo = s.missing.map((id) => ({ id, text: LINE_BY_ID.get(id).text }));
  for (const t of todo) console.log(`  - ${t.id}: ${t.text}`);
  const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'voice', 'todo.json');
  fs.writeFileSync(out, JSON.stringify(todo, null, 2));
  if (todo.length) console.log(`\nLista e în voice/todo.json. Generează-le pe Higgsfield și pune-le ca public/voice/<id>.mp3`);
} else {
  const r = await bank.download();
  const s = bank.status();
  console.log(`Voce locală pentru ${s.local}/${s.total} replici.${r.failed ? ' Unele descărcări au eșuat — rulează din nou.' : ''}`);
}
