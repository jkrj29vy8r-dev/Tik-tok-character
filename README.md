# 🦇 Vlad.exe: personaj AI pentru live-uri TikTok

Un vampir transilvănean de 595 de ani, „uploadat” într-un server, care face live pe TikTok. Vlad:
- reacționează la fiecare gift;
- vorbește cu oamenii din chat și ține minte cine sunt;
- face battle-uri;
- are o bară de energie care scade, adoarme în sicriu când ajunge la zero și se trezește din gifturi;
- are un castel care crește cu toată comunitatea.

**Conceptul complet (personalitate, strategie, formate de live, riscuri): [CHARACTER.md](CHARACTER.md)**

---

## Cum funcționează

```
TikTok LIVE ──► sources/tiktok.js ──► director.js ──► brain.js (Claude): ce spune
 (sau simulator)                        │   ▲          tts.js (ElevenLabs): vocea
                                        │   └── memory.js: spectatori, ranguri, castel
                                        ▼
                         server.js ──► /overlay (în OBS / LIVE Studio): Vlad animat
                                   └─► /control (pentru tine): operator, teste, log
```

- **Regizorul** (`director.js`) decide ce spune Vlad și când. Folosește o coadă cu priorități: battle > gifturi mari > gifturi mici > follow-uri > chat > monolog.
- **Gifturile mici** primesc replici instant, fără așteptare. **Gifturile mari și chatul** primesc răspunsuri scrise de AI.
- **Fără cheie Anthropic** proiectul merge pe replici scriptate (gifturi, battle-uri, comenzi). Fără conversație liberă, dar bun pentru teste.

---

## Instalare (Windows / Mac)

1. Instalează **Node.js 20+** de pe nodejs.org.
2. Deschide un terminal în folderul proiectului:
   ```bash
   npm install
   cp .env.example .env        # pe Windows: copy .env.example .env
   ```
3. Pornește **simulatorul**. Nu ai nevoie de nimic altceva:
   ```bash
   npm run sim
   ```
4. Deschide în Chrome:
   - **http://localhost:3000/control**: panoul tău (butoane de test, operator, log);
   - **http://localhost:3000/overlay**: Vlad cu sunet. Dă click o dată pe pagină ca să pornească sunetul.

### Cheile (în fișierul `.env`)
| Variabilă | Pentru ce | Obligatoriu? |
|---|---|---|
| `TIKTOK_USERNAME` | contul de pe care faci live (fără @) | doar pentru live real |
| `ANTHROPIC_API_KEY` | creierul (conversație, reacții personalizate), de pe console.anthropic.com | recomandat |
| `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID` | vocea lui Vlad | recomandat pentru live (vocea din browser nu merge de obicei în OBS) |
| `CONTROL_PASSWORD` | parolă pentru panou | dacă pui `HOST=0.0.0.0` |

---

## Live real

1. Pune `TIKTOK_USERNAME=numele_tau` în `.env`.
2. **Intră întâi live pe TikTok**, apoi rulează:
   ```bash
   npm start
   ```
   Aplicația se conectează singură și reîncearcă automat dacă pică.
3. **Pune overlay-ul în stream:**
   - **OBS** (dacă ai cheie de stream de la TikTok): *Sursă nouă → Browser*, URL `http://localhost:3000/overlay`, lățime **1080**, înălțime **1920**. Bifează *Control audio via OBS*. Canvas-ul OBS trebuie să fie vertical, 1080×1920.
   - **TikTok LIVE Studio:** adaugă o sursă de tip link/browser dacă e disponibilă. Altfel, deschide `/overlay` în Chrome și folosește captură de fereastră.
   - Vrei să pui overlay-ul peste camera ta sau peste alt fundal? Folosește `/overlay?transparent`.
4. **Ține panoul `/control` deschis pe alt ecran sau pe telefon.** Tu ești operatorul:
   - **Spune**: Vlad rostește exact textul tău (răspunsuri sigure, anunțuri);
   - **Notă pentru AI**: „salut-o pe Maria, e ziua ei”, iar următoarea replică ține cont de ea;
   - **Sari replica / Golește coada / Mut**: frâna de urgență;
   - **Energie**: setezi manual bara (de ex. o umpli la începutul live-ului).

> Citește secțiunea **Riscuri** din [CHARACTER.md](CHARACTER.md#7-riscuri-ce-trebuie-să-știi), mai ales partea despre regulile TikTok pentru AI și live-uri automatizate. Fii prezent la live.

---

## Personalizare

| Vreau să schimb… | Fișier |
|---|---|
| personalitatea, regulile, replicile instant, pedepsele, monologurile | `src/persona.js` |
| rangurile, nivelurile castelului, viteza energiei, giftul-usturoi | `src/economy.js` |
| cuvintele interzise | `src/moderation.js` |
| ritmul (cât de des răspunde la chat, după cât timp începe un monolog) | `.env`: `CHAT_INTERVAL_SEC`, `IDLE_AFTER_SEC`, `AI_GIFT_THRESHOLD` |
| aspectul lui Vlad și al ecranului | `public/overlay.html`, `public/overlay.css` |

Memoria spectatorilor și progresul castelului se salvează în `data/viewers.json` și `data/castle.json`. **Fă backup la ele**: sunt istoria comunității tale.

---

## Costuri (estimare)

- **Claude:** implicit e `claude-opus-5-5` cu `CLAUDE_EFFORT=low` (cel mai bun model, setat pe răspunsuri rapide). O replică costă în jur de 1–2 cenți. Cu un chat activ (o replică la ~7–10 secunde), asta înseamnă câțiva dolari pe oră de live. Ca să reduci costul:
  - mărește `CHAT_INTERVAL_SEC`;
  - sau pune `CLAUDE_MODEL=claude-sonnet-5-5` (cam la jumătate de preț);
  - sau `CLAUDE_MODEL=claude-haiku-5-5` (mult mai ieftin, mai puțin spumos).
- **ElevenLabs:** se plătește la caracter. Un live activ consumă orientativ 30.000–50.000 de caractere pe oră. Alege planul după asta.

---

## Teste

```bash
npm test
```
Testează gruparea gifturilor, rangurile, sicriul și trezirea, battle-urile și pedepsele, memoria, moderarea și comenzile.

## Structură

```
src/
  index.js          pornire (live sau --sim)
  director.js       regizorul: cozi, energie, battle, chat, monologuri
  brain.js          Claude: JSON strict {say, emotion, action, remember}
  persona.js        personalitatea + replici instant
  economy.js        ranguri, castel, energie, roluri de gifturi
  memory.js         memoria spectatorilor (JSON pe disc)
  moderation.js     filtru intrare/ieșire
  tts.js            ElevenLabs
  server.js         overlay + panou + WebSocket
  sources/tiktok.js     conexiunea TikTok LIVE
  sources/simulator.js  live fals pentru teste
public/
  overlay.*         ecranul lui Vlad (1080×1920)
  control.*         panoul operatorului
```
