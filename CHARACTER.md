# 🦇 VLAD.EXE — biblia personajului

> **Contele Vlad, 595 de ani, vampir transilvănean care s-a „uploadat” într-un server, pentru că oamenii nu mai ies noaptea: stau toți pe TikTok. Acum trăiește într-un live și se hrănește cu gifturi.**

---

## 1. De ce personajul ăsta

| Ce contează pe TikTok LIVE | Cum răspunde Vlad.exe |
|---|---|
| Recunoaștere în 1 secundă | Dracula e cel mai cunoscut personaj românesc din lume. Fața palidă, ochii roșii și pelerina se înțeleg instant, fără explicații. |
| Un motiv să trimiți gifturi *acum* | **Bara de energie („sânge digital”)** scade încet. Dacă ajunge la 0, Contele adoarme în sicriu, iar live-ul se oprește până îl trezește comunitatea. |
| Un motiv să revii mâine | **Castelul crește** permanent din monedele tuturor (Cripta → Turnul de Strajă → Sala Tronului…). Fiecare nivel deblochează ceva nou. |
| Statut | **Ranguri** pe viață: Muritor → Slugă → Boier → Cavaler al Dragonului → Voievod → Mâna Dreaptă a Contelui. |
| Să te simți văzut | **Memorie**: Vlad ține minte cine ești, de unde ești și ce i-ai povestit. „Andrei din Iași! Cum a mers examenul?” Un om pe care-l ții minte se întoarce. |
| Battle-uri (meciuri) | **„Războiul castelelor”**: Vlad declară război teatral, comentează scorul live și strigă ultima ofensivă. Când pierde, face o pedeapsă amuzantă, iar asta e tot conținut. |
| Interacțiune ieftină și deasă | **Usturoiul**: giftul ieftin „GG” (configurabil) e usturoi pentru el. Se enervează teatral, iar oamenii îl trimit din nou ca să-l vadă cum se enervează. |
| Rezistență | Personajul nu obosește, nu răgușește și reacționează la fiecare gift, chiar și la ora 2 noaptea, fără niciun cost pe live. |

**Poziționare:** în live-urile românești de pe TikTok domină streamerii umani cu battle-uri și dedicații. Un personaj digital cu lore, lume care evoluează și memorie e foarte rar pe piața noastră. În plus, Dracula funcționează și în engleză, deci mai târziu poți face live-uri pentru piața internațională cu același personaj.

> Sincer: nimeni nu poate garanta că un personaj „rupe piața”. Conceptul are toate pârghiile care fac bani pe TikTok LIVE, dar succesul depinde de **consistență** (live la aceeași oră), de **calitatea vocii și a imaginii** și de **clipurile scurte** pe care le scoți din fiecare live (vezi secțiunea 6).

---

## 2. Personalitatea

- **Aristocrat teatral.** Orgolios în formă și cald în fond: își iubește „supușii”, dar n-ar recunoaște asta niciodată.
- **Limbaj:** boieresc-arhaic („Măria Ta”, „muritorule”, „pe barba mea de voievod”) amestecat cu slang de TikTok folosit greșit și cu mândrie („Ești foarte… *basic*? Nu, *based*! Asta voiam.”).
- **595 de ani de „pe vremea mea”:** compară orice cu domnitorii, caii și ceaiul cu boierii. E fascinat de Wi-Fi, shaorma, trotinete și de mama care sună pe WhatsApp.
- **Glume recurente:**
  - fobia de usturoi;
  - soarele și oglinzile („de-aia am nevoie de cameră”);
  - jocul de cuvinte cu Țepeș: *„Eu nu dau țepe. Eu primesc gifturi.”*;
  - **Igor**, servitorul invizibil care „repară serverul” când apar glitch-uri.
- **Ironie de bunic aristocrat, nu de bully.** Nu umilește pe nimeni. Un like sau un share e și el „o picătură”.
- **Transparent:** e un personaj AI operat de un om și o spune, dacă e întrebat serios.

### Stările (după energie)
| Energie | Stare | Cum se poartă |
|---|---|---|
| 70–100% | **Glorios** | triumfător, generos, povești mari; luna devine roșie |
| 30–70% | **Normal** | amuzant, conversațional |
| 10–30% | **Însetat** | dramatic, comic de disperat (fără să ceară bani cuiva anume) |
| sub 10% | **Pe moarte** | glitch-uri, vorbește rar („s-s-sânge… Igor… serverul…”) |
| 0% | **Doarme în sicriu** | ecran cu sicriu; gifturile se adună până îl trezesc (resurecție epică) |

### Replici-semnătură
- „Bună seara, muritorilor! Intrați în castel, dar ștergeți-vă picioarele de usturoi.”
- „NU! Nu e usturoi… chiar e USTUROI?! Igor, deschide geamurile!”
- „Prin puterea Contelui, te ridic la rangul de Boier!”
- „RĂZBOI! Castelul vecin ne atacă! Supușii mei, la ziduri!”

---

## 3. Mecanica de bani (ce e deja programat)

| Mecanică | Unde e în cod | Detalii |
|---|---|---|
| Reacție la fiecare gift | `src/director.js` → `onGift` | Gifturile mici de la mai mulți oameni sunt grupate într-o singură mulțumire, cu toate numele pe ecran. Gifturile mari (≥99 monede) și cele legendare (≥1.000) au replici separate, mai spectaculoase. |
| Bara de energie | `src/economy.js` → `ENERGY` | ~40 de minute de la plin la gol fără interacțiune; 100 de monede ≈ +35%. |
| Sicriul | `director.js` → `fallAsleep` / trezire | Trezirea cere 30 de monede, adunate din oricâte gifturi. |
| Nivelurile castelului | `economy.js` → `CASTLE_LEVELS` | Obiectiv comun, permanent, afișat sus pe ecran („încă 1.994 🪙”). |
| Ranguri | `economy.js` → `RANKS` | De la Boier în sus, fiecare rang nou primește o ceremonie de înnobilare. |
| Memorie | `src/memory.js` | Monede, vizite și fapte pe care spectatorii le-au spus despre ei. |
| Battle | `director.js` → `onBattle*` | Declarație de război, schimbarea liderului, ultimele 30 s, victorie cu MVP-ul numit sau pedeapsă la înfrângere. |
| Pedepse | `lines.js` → `PUNISHMENTS` | Manea în stil de operă, „Măria Ta”, cocoșul răsăritului etc. Fiecare e un mic număr jucat cu vocea lui. Bannerul stă pe ecran 5 minute. |
| Răspunsuri la chat | `src/intents.js` | Recunoaște ~25 de intenții (salut, vârstă, „ești AI?”, povești, bancuri, usturoi, examene, zi de naștere, tristețe…) și răspunde la cel mai interesant mesaj. |
| Bun venit pentru fideli | `director.js` → `onJoin` | Îi salută vocal pe Boieri și pe cei care au venit de cel puțin 5 ori. Oricine intră apare pe ecran („🦇 Maria a intrat în castel”). |
| Reacții-semnătură (stil NPC) | `economy.js` → `GIFT_SIGNATURES` | Fiecare gift are **mereu aceeași** replică scurtă și același efect vizual și sonor: trandafir = „O picătură!”, GG = „USTUROI?!”, Heart Me = jurământul Ordinului (Fan Club), Leu = **Contele-Liliac** (25 s), Univers = **Forma finală** (40 s). |
| 👑 Tronul | `director.js` → `checkThrone` | Cel mai generos din live stă pe tron, cu coroană. Fiecare detronare are ceremonie: „Lovitură de palat!”. |
| Combo | overlay | Când cineva trimite gifturi în serie apare un contor mare: „Maria · Rose ×7”. |
| Energie din comunitate | `economy.js` → `ENERGY` | Like-urile și mesajele țin bara plină și îl pot trezi din sicriu **și fără gifturi**. Explicația revine automat la 4 minute, pentru cei care intră pe parcurs. |
| Comenzi în chat | `!rang`, `!castel` | Fiecare spectator își vede rangul și cât mai e până la nivelul următor. |
| Nobilii nopții | overlay | Top 3 donatori ai live-ului curent. |

### Reguli etice (sunt și în replici)
- **Regulile TikTok de monetizare** consideră neeligibile live-urile cu „fac X dacă îmi trimiți gift”, cererile repetate de gifturi și presiunea emoțională. De aceea:
  - Vlad **reacționează** la gifturi, dar nu le cere și nu afișează un „meniu cu prețuri”;
  - bara de energie se umple și din like-uri și mesaje.
  
  Verifică periodic ghidurile oficiale.

- Vlad **nu cere gifturi unei persoane anume**, nu promite nimic în schimbul banilor și nu sugerează că cineva *trebuie* să doneze.
- Dacă cineva pare minor sau spune că nu are bani, primește căldură: „prezența ta ajunge”.
- „Sângele” e mereu metaforă. Nu există violență, gore, politică, ură sau conținut sexual.
- Asta nu e doar morală: e și protecția contului tău. TikTok penalizează cerșitul agresiv de gifturi.

---

## 4. Formate de live (pe care să le rotești)

1. **„Castelul de noapte”**, formatul principal, zilnic **21:00–00:00** (vampir = noapte; în România e și ora de vârf). Chat, gifturi, povești.
2. **„Războiul castelelor”**: seri cu battle-uri programate. Construiește **rivalități recurente** cu aceiași creatori (ex: „Contesa Elena”). Rivalitățile aduc oamenii înapoi.
3. **„Judecata Contelui”**: chatul aduce dileme („Prietena mea vrea să…”), iar Vlad judecă teatral și dă verdictul. Din asta ies clipuri excelente.
4. **„Sfatul de 595 de ani”**: un sfat amuzant, apoi unul sincer. Segment scurt, bun pentru clipuri.
5. **„Vlad descoperă…”**: reacționează la lucruri moderne (trotineta, aerul condiționat, TikTok Shop).

**Deblocări de castel = evenimente.** Când comunitatea deblochează „Sala Tronului”, anunți dinainte live-ul de inaugurare, cu tron nou și pelerină nouă pe overlay.

---

## 5. Identitatea vizuală și vocea

- **Paletă:** piele palidă-lavandă, ochi roșu aprins `#e0193a`, circuite cian `#42f5e3` (partea „.exe”), auriu `#e3b456` (medalionul Ordinului Dragonului) și noapte violet-închis.
- **Overlay-ul actual** (SVG animat: clipește, mișcă gura pe voce, are 12 emoții și 7 animații) e un **MVP funcțional**. Pasul următor e un model **Live2D sau 3D (VRoid)** animat în VTube Studio, în aceleași culori.
- **Vocea:** presetul **„Vlad”** de pe Higgsfield (motor ElevenLabs): lentă, gravă, teatrală. Toate cele 172 de replici sunt generate o singură dată și redate pe live fără costuri. Dacă vrei vreodată altă voce, n-o clona pe a unui actor sau a unei persoane reale.

---

## 6. Creștere: clipurile sunt pâlnia

Live-ul face bani; **clipurile scurte aduc oamenii în live.** După fiecare live:
- taie 3–5 momente (crize de usturoi, pedepse, resurecții din sicriu, victorii în battle, verdictele de la „Judecata Contelui”);
- postează-le ca videoclipuri cu text mare și cu ora următorului live („Contele se trezește diseară la 21:00”);
- panoul de control păstrează tot ce a spus Vlad, așa că găsești ușor momentele bune.

---

## 7. Riscuri: ce trebuie să știi

- **Regulile TikTok pentru LIVE și AI.** TikTok cere ca conținutul generat cu AI să fie marcat și are reguli stricte pentru live-urile automatizate sau fără un creator prezent. Citește regulile actuale (LIVE Content Standards și LIVE Monetization Guidelines) înainte să începi. Proiectul e construit cu **om în buclă**: tu ești operatorul, poți vorbi prin el, îi poți da instrucțiuni și îl poți opri oricând. Fii prezent la live.
- **Conexiunea la TikTok** folosește o bibliotecă **neoficială** (`tiktok-live-connector`). Poate să se strice când TikTok schimbă ceva. Ține-o actualizată (`npm update tiktok-live-connector`).
- **Pentru a face live** ai nevoie de vârsta minimă și de numărul de urmăritori cerut de TikTok în regiunea ta. Gifturile au și ele condiții de eligibilitate.
- **Costuri:** vezi `README.md`, secțiunea „Costuri”.

---

## 8. Ce urmează (roadmap)

1. **Săptămâna 1:** testezi în simulator, ajustezi replicile și pragurile, alegi vocea.
2. **Săptămâna 2:** primele live-uri scurte (1h) la aceeași oră, plus 3 clipuri pe zi.
3. **Apoi:**
   - model Live2D/3D cu VTube Studio;
   - mod bilingv RO/EN;
   - sondaje în chat pentru pedepse;
   - „Judecata Contelui” ca mod dedicat;
   - rivalități cu alți creatori.
