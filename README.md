# 🦇 Vlad.exe: personaj pentru live-uri TikTok, fără costuri pe live

Un vampir transilvănean de 595 de ani, „uploadat” într-un server, care face live pe TikTok. Vlad:
- reacționează la fiecare gift;
- răspunde la chat și ține minte cine sunt oamenii;
- face battle-uri, cu pedepse amuzante când pierde;
- are o bară de energie: adoarme în sicriu când ajunge la zero și se trezește din gifturi;
- are un castel care crește odată cu comunitatea.

**Totul e logică din cod: nu folosește AI plătit.** Vocea lui Vlad e pre-generată o singură dată pe **Higgsfield** (265 de replici, ~102 credite), deci pe live nu costă nimic.

**Ce îl face să aducă bani:**
- **reacții-semnătură** instant pentru fiecare gift, cu efecte și sunete;
- **Contele-Liliac** (Leu) și **Forma finală** (Univers);
- **👑 Tronul** pentru cel mai generos;
- **combo** când cineva trimite gifturi în serie;
- **intrările** oamenilor pe ecran;
- **energie** ținută de like-uri și mesaje.

Toate respectă regulile TikTok: Vlad reacționează la gifturi, dar nu le cere.

**Conceptul complet (personalitate, strategie, formate de live, riscuri): [CHARACTER.md](CHARACTER.md)**

> 🎨🐱 **Personaj nou: Meowcasso, pisica-pictor.** Pictează pe ecran oamenii care trimit gifturi: poza de profil a fiecăruia: schiță în creion de la 1 monedă, color de la 10, portret premium pe Wall of Fame de la 99 (se adună și din trandafiri), pop art ×4 de la 299. Vorbește în engleză, cu voce hype. Pornești cu `6-Pictor-TEST.bat` / `7-Pictor-LIVE.bat`. **Tot conceptul: [PICTOR.md](PICTOR.md)**

---

## Cum funcționează

```
TikTok LIVE ──► sources/tiktok.js ──► director.js ──► lines.js: ce spune (172 de replici)
 (sau simulator)                        │   ▲           intents.js: ce vrea omul din chat
                                        │   └── memory.js: spectatori, ranguri, castel
                                        ▼
                         server.js ──► /overlay (în OBS / LIVE Studio): Vlad animat + vocea
                                   └─► /control (pentru tine): operator, teste, log
```

- **Gifturi, follow-uri, share-uri, battle-uri:** fiecare tip are replicile lui (mulțumire mică, mare, legendară, criza de usturoi, ceremonie de rang, victorie, înfrângere cu pedeapsă etc.).
- **Chatul:** `intents.js` recunoaște ce scriu oamenii: salut, „ce mai faci”, „câți ani ai”, „ești AI?”, „de unde ești”, povești, bancuri, usturoi, Igor, examene, ziua de naștere, complimente, tristețe și altele. Vlad răspunde la cel mai interesant mesaj, iar **numele omului apare pe ecran** lângă subtitrare („VLAD.EXE → Andrei”).
- **Memoria:** din chat reține lucruri ca „e din Iași”, „are examen curând”, „are câine pe nume Rex”, „ține cu Steaua”. Le vezi în panou când omul revine, ca să-l poți saluta personal.
- **Fără repetiții:** Vlad nu repetă o replică până nu le-a folosit pe celelalte din aceeași categorie.

---

## Instalare (Windows / Mac)

1. Instalează **Node.js 20+** de pe nodejs.org.
2. Deschide un terminal în folderul proiectului:
   ```bash
   npm install
   cp .env.example .env        # pe Windows: copy .env.example .env
   ```
3. Pornește **simulatorul**:
   ```bash
   npm run sim
   ```
   La prima pornire, aplicația **descarcă automat vocile** de pe Higgsfield în `public/voice/` (durează câteva secunde). Le poți descărca și separat, cu `npm run voices`.
4. Deschide în Chrome:
   - **http://localhost:3000/control**: panoul tău. Sus-dreapta trebuie să scrie „Voci: 172/172”.
   - **http://localhost:3000/overlay**: Vlad cu sunet. Dă click o dată pe pagină ca să pornească sunetul.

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
   - **TikTok LIVE Studio:** adaugă o sursă de tip link/browser dacă e disponibilă. Altfel, deschide `/overlay` în Chrome și folosește captură de fereastră (cu sunetul de la Chrome).
   - Vrei overlay-ul peste camera ta? Folosește `/overlay?transparent`.
4. **Ține panoul `/control` deschis pe alt ecran sau pe telefon.** Tu ești operatorul:
   - **Spune replica:** alegi o categorie (poveste, banc, la mulți ani, încurajare, battle…) și, opțional, un nume care apare pe ecran. Vlad o spune cu vocea lui.
   - **Text liber:** apare ca subtitrare. Nu are voce pregătită.
   - **Sari replica / Golește coada / Mut:** frâna de urgență.
   - **Energie:** setezi manual bara (de ex. o umpli la începutul live-ului).

> Citește secțiunea **Riscuri** din [CHARACTER.md](CHARACTER.md#7-riscuri-ce-trebuie-să-știi), mai ales partea despre regulile TikTok pentru live-uri automatizate. Fii prezent la live.

---

## 🤖 AI (opțional): Vlad vorbește liber

Cu o cheie Anthropic, Vlad **salută pe nume**, **mulțumește pe nume** pentru gifturi, **răspunde la orice** din chat și face **caterincă**, totul într-o singură replică („Bun venit, Ana! Andrei, mersi de gogoașă!”).

- **Model:** `claude-haiku-5-5`, ieftin și rapid. Costă ~0,0001 $ pe replică, adică câțiva cenți pe oră de live.
- **Vocea replicilor AI:** voce neuronală Microsoft în română (`ro-RO-EmilNeural`), gratuită. Replicile fixe (gifturi, tron, battle) rămân pe vocea Higgsfield.
- **Buget:** `AI_BUDGET_PER_HOUR` în `.env` (implicit 0,5 $). Peste limită, Vlad trece automat pe replicile gratuite. În panou vezi live cât s-a cheltuit.
- **Cheia:** dublu-click pe `4-Pune-cheia-AI.bat` și lipește cheia de pe console.anthropic.com. **Nu arăta niciodată fișierul `.env` și nu-l pune pe live.**
- Ca să treci pe Sonnet (mai amuzant, ~1,5–2,5 $ pe oră): `CLAUDE_MODEL=claude-sonnet-5-5` în `.env`.

## 🎙️ Modul VTuber (recomandat: TikTok vrea un om real pe live)

TikTok poate restricționa live-urile care par complet automate („nu e destul de entertaining”). Cea mai bună protecție e **să fii tu vocea lui Vlad**, cel puțin din când în când:
1. În panou (`/control`) apasă **🎙️ Pornește microfonul** și dă voie browserului să-l folosească.
2. Vorbește în microfon: **gura lui Vlad se mișcă după vocea ta**, iar replicile lui automate **se opresc** cât vorbești și revin când taci.
3. Vocea ta intră în live prin microfonul din LIVE Studio. Ideal e să vorbești în personaj, cu o voce gravă și teatrală, sau cu un efect de voce.

Între intervențiile tale, Vlad rămâne viu singur: salută vocal pe cine intră, reacționează la like-uri, pune întrebări chatului, spune povești, se uită prin cameră și are mimică. Pe fundal pâlpâie lumânări, trec lilieci și cântă o muzică ambientală în surdină.

## Vocea (Higgsfield)

- Vocea folosită: **„Vlad”** (preset Higgsfield, motor ElevenLabs). Detaliile sunt în `voice/manifest.json`.
- Fiecare replică are un ID calculat din textul ei. **Dacă modifici sau adaugi o replică** în `src/lines.js`, ea apare „fără voce” până îi generezi vocea:
  ```bash
  npm run voices:check     # arată replicile fără voce și le scrie în voice/todo.json
  ```
  Ai două variante:
  - îmi ceri mie să le generez pe Higgsfield;
  - le generezi tu pe higgsfield.ai, cu aceeași voce („Vlad”, Text to Speech, ElevenLabs), și salvezi fiecare fișier ca `public/voice/<id>.mp3`.
- O replică fără voce apare doar ca subtitrare, iar în Chrome o citește și vocea browserului (în OBS, de obicei, nu).

---

## Personalizare

| Vreau să schimb… | Fișier |
|---|---|
| replicile, pedepsele, monologurile | `src/lines.js` (apoi `npm run voices:check`) |
| ce recunoaște din chat și ce ține minte | `src/intents.js` |
| reacția-semnătură și efectul fiecărui gift | `src/economy.js` → `GIFT_SIGNATURES` |
| rangurile, nivelurile castelului, viteza energiei, giftul-usturoi | `src/economy.js` |
| cuvintele interzise | `src/moderation.js` |
| ritmul (cât de des răspunde la chat, după cât timp începe un monolog) | `.env`: `CHAT_INTERVAL_SEC`, `IDLE_AFTER_SEC` |
| aspectul lui Vlad și al ecranului | `public/overlay.html`, `public/overlay.css` |

Memoria spectatorilor și progresul castelului se salvează în `data/viewers.json` și `data/castle.json`. **Fă backup la ele**: sunt istoria comunității tale.

---

## Costuri

- **Pe live: 0.** Nu există niciun API plătit care să ruleze în timpul live-ului.
- **Vocea:** generată o singură dată pe Higgsfield (~55 de credite pentru tot setul). O replică nouă costă ~0,5 credite.
- **Opțional:** o cheie Euler Stream (`EULER_API_KEY`) pentru o conexiune mai stabilă la TikTok.
- **Recomandat:** [TikFinity](https://tikfinity.zerody.one) pornit pe același calculator. Vlad citește evenimentele de pe WebSocket-ul lui local (`ws://localhost:21213/`) și ignoră conexiunea directă cât timp TikFinity e conectat (`src/sources/tikfinity.js`).

---

## Teste

```bash
npm test
```
Verifică:
- că fiecare situație are replici;
- recunoașterea chatului și a faptelor de ținut minte;
- gruparea gifturilor, rangurile, sicriul și trezirea;
- battle-urile și pedepsele;
- comenzile și panoul operatorului.

## Structură

```
src/
  index.js          pornire (live sau --sim), descarcă vocile
  director.js       regizorul: cozi de priorități, energie, battle, chat, monologuri
  lines.js          banca de 172 de replici (+ pedepse)
  intents.js        recunoaște ce vrea omul din chat + faptele de ținut minte
  voicebank.js      vocile pre-generate (manifest + descărcare)
  economy.js        ranguri, castel, energie, roluri de gifturi
  memory.js         memoria spectatorilor (JSON pe disc)
  moderation.js     filtru pentru chat
  names.js          nume afișabile („andrei_2009xx” → „Andrei xx”)
  server.js         overlay + panou + WebSocket
  sources/tiktok.js     conexiunea TikTok LIVE
  sources/simulator.js  live fals pentru teste
voice/manifest.json linkurile Higgsfield pentru fiecare replică
scripts/voices.js   npm run voices / voices:check
public/
  overlay.*         ecranul lui Vlad (1080×1920)
  control.*         panoul operatorului
  voice/            fișierele audio (se descarcă automat)
```
