# 🎨🐱 Meowcasso: pisica-pictor care îi pictează pe oamenii de pe live

Al doilea personaj din proiect, separat de Vlad.exe, cu aceleași conexiuni la TikTok (TikFinity și conexiunea directă).

**Ideea pe scurt:** o pisică portocalie cu beretă roșie are un atelier și pictează live oamenii care o susțin. Fiecare om își vede numele, poza de profil și desenul pe ecran. Cei care așteaptă stau la **coadă, ca niște omuleți cu capul făcut din poza lor de profil**. Portretele terminate se agață pe **Wall of Fame**.

---

## 1. De ce personajul ăsta

- **Pisicile sunt mereu în trend**, iar „orange cat” e deja un meme cunoscut. Personajul e original: nu copiază niciun brand sau personaj existent.
- **Oamenii se văd pe ei înșiși pe ecran.** Poza ta de profil, pictată și agățată pe perete, e cel mai puternic motiv să rămâi pe live și să revii.
- **În engleză**, ca să prindă public din toată lumea. Vocea pronunță bine și nume românești, pentru că e multilingvă.
- **Ecranul nu stă niciodată pe loc:** chiar și când nu donează nimeni, pisica pictează „community canvas” cu culorile scrise în chat. Ecranele statice sunt penalizate de TikTok.

---

## 2. Schema: ce primește fiecare

| Ce trimite omul | Ce face Meowcasso | Durată |
|---|---|---|
| 🌹 **1 monedă** (Rose, GG, TikTok, Heart Me…) | **Schiță**: desenează chiar giftul (trandafir → trandafir, inimă → inimă, gogoașă → gogoașă) și semnează „for Maria”. La combo (×5 sau mai mult) desenează un buchet. | ~7 s |
| 💎 **10–29 monede** (Perfume…) | **Graffiti**: îi scrie numele cu spray pe un zid de cărămidă, cu picături care curg, coroană și stele. | ~11 s |
| 👑 **30 de monede strânse pe live** (o gogoașă, sau 30 de trandafiri în timp) | **Portretul**: îi pictează **poza de profil** tușă cu tușă, cu culori mai vii, apoi o pune în ramă de aur și o agață pe **Wall of Fame**. | ~20 s |
| 🌈 **300+ monede** | **Legendar**: ramă curcubeu animată, confetti, coroană pe perete. | ~28 s |

### Monedele se adună pe tot live-ul

Fiecare om are pe ecran o bară, de exemplu **„15/30 👑”**. Fiecare gift îi dă desenul lui pe loc (schiță sau graffiti) și **îi umple bara**. Când ajunge la 30, apare **„PORTRAIT UNLOCKED!”**, pisica strigă „Every rose counted!”, iar următorul lui desen e portretul. Apoi bara o ia de la zero.

- Bara se vede sub omul din coadă, sub cel de pe scăunel și ca mesaj scurt în dreapta sus, după fiecare gift.
- Progresul se păstrează până la miezul nopții, chiar dacă repornești programul.
- Pisica **nu spune niciodată** „mai ai nevoie de X monede”. Bara doar arată progresul, iar omul decide singur.
- **Sfat:** începe cu portretul la 30. Când coada e mereu lungă, urcă la 99–100 în `.env`.

- Dacă omul e deja la coadă și mai trimite gifturi, desenele lui se unesc într-unul singur, care poate primi **UPGRADE** (de exemplu din schiță în graffiti).
- **Combo-urile** (de exemplu 20 de trandafiri la rând) se pictează o singură dată, ca un singur desen mare.
- **Coada e în ordinea sosirii.** Când e lungă, schițele și graffiti-urile se pictează mai repede, ca să nu aștepte nimeni prea mult.

### Gratuit (contează mult pentru reach)

| Acțiune | Ce se întâmplă |
|---|---|
| 👆 **Tap-tap** | Din colțul din dreapta jos urcă picături de vopsea și se umple **găleata** din colțul de sus. La 1000 de tap-uri vine **SPLASH!**: vopsea pe tot ecranul, iar cel care a dat cele mai multe tap-uri primește o **schiță gratuită**. |
| ⭐ **Follow** | Banner mare cu poza omului, confetti și voce („NEW FAN ALERT! Maria, you have incredible taste!”). |
| 🚀 **Share** | Banner cu voce. |
| 👋 **Intrare pe live** | Apare pe ecran cu poza lui („Maria walked in”). Vocea salută pe nume, cel mult o dată la 10 secunde. |
| 💬 **O culoare în chat** („blue”, „albastru”, „pink”, „rainbow”…) | Schimbă culoarea pensulei, iar pe ecran apare „Maria picked BLUE”. **Comentariile ridică live-ul în algoritm.** |

Pragurile se schimbă din `.env` (vezi secțiunea 6).

### Pe ecran mai sunt

- **Scăunelul:** cel care e pictat acum stă pe un scăunel lângă șevalet, cu capul făcut din poza lui de profil.
- **Borcanul cu gifturi** (dreapta jos): fiecare gift cade în borcan ca o iconiță (🌹 🍩 ❤️ …). Sub borcan apar totalul de monede al live-ului de azi și cel mai generos om (👑).
- **Latest fan:** ultimul om care a dat follow, cu poza lui.
- **Fereastra atelierului:** apus peste acoperișuri, cu luminițe deasupra Wall of Fame.

---

## 3. Ce se vede pe ecran (1080×1920)

```
┌──────────────────────────────────┐
│  (zona TikTok: nume, viewers)    │
│ MEOWCASSO        🖼️ 12 painted  │
│ LIVE PORTRAIT    🪣 ▓▓▓░ tap tap  │
│  ★ WALL OF FAME ★  [🖼][🖼][🖼]…  │  ← ultimele 6 portrete
│ 🌹1 Sketch 💎10 Graffiti 👑100 …  │  ← meniul
│ NOW PAINTING: Maria              │
│ ┌──────────┐      /\_/\  🎨      │
│ │ șevaletul│     ( o.o ) bereta  │  ← pisica pictează
│ └──────────┘      bula de vorbit │
│ WAITING LINE: ☺ ☺ ☺ ☺ ☺ +3       │  ← coada cu pozele oamenilor
│                                  │
│  (zona chatului TikTok: liberă)  │
└──────────────────────────────────┘
```

Zona de jos rămâne liberă, ca să nu fie acoperită de chatul TikTok.

---

## 4. Vocea

- În **engleză**, cu ton hype: *„Hold still, darling. I am painting your portrait!”*, *„STOP EVERYTHING! Bianca, this one gets the LEGENDARY golden frame!”*, *„TAP TAP POWER! The paint bucket exploded!”*
- E **vocea neuronală Microsoft** (gratuită, fără cheie), aceeași tehnologie ca vocea AI a lui Vlad. **Rostește numele fiecărui om.**
- Implicit e vocea `en-US-AndrewMultilingualNeural`, puțin mai rapidă și mai sus decât normal. Alte variante: `en-US-BrianMultilingualNeural` sau `en-US-EmmaMultilingualNeural` (voce de femeie).
- Replicile sunt în `src/painter/lines.js`. Le poți schimba, dar respectă regula de aur de mai jos.
- Din panou poți scrie orice text, iar Meowcasso îl spune cu vocea lui. Poți și să-l oprești sau să-l pui pe mut.

---

## 5. Pornire

1. **Test:** dublu-click pe `6-Pictor-TEST.bat`.
   - Se deschide panoul `http://localhost:3001/control`.
   - Overlay-ul cu sunet e la `http://localhost:3001/overlay`. Dă un click pe pagină ca să pornească sunetul.
   - Simulatorul trimite oameni inventați cu fețe desenate. Din panou poți apăsa: Rose, ×10, Doughnut, Hand Hearts, Galaxy, Follow, Tap-tap, culoare.
2. **Live:**
   - Pornește **TikFinity** (cea mai stabilă conexiune).
   - Intră live, apoi dă dublu-click pe `7-Pictor-LIVE.bat`.
   - În **OBS / LIVE Studio** adaugă o sursă **Browser** cu `http://localhost:3001/overlay`, la **1080×1920**, și bifează *Control audio via OBS*.
3. Merge pe portul **3001**, deci poate rula în paralel cu Vlad.exe, care e pe 3000.
4. **Panoul `/control`:**
   - sari pictura curentă;
   - scoate un om din coadă sau mută-l în față;
   - pune pauză;
   - scoate un portret de pe perete;
   - spune text liber, taci sau pune pe mut.

---

### Conexiunea la TikTok (de unde vin gifturile)

Programul ascultă trei surse și folosește una singură odată, ca să nu numere un gift de două ori:

1. **TikFinity**: aplicația gratuită pentru Windows, conectată la contul tău. E cea mai simplă.
2. **Social Stream Ninja** (gratuit, `8-Pune-sesiunea-SSN.bat`): extensia citește gifturile, follow-urile, intrările și chatul din pagina live-ului tău deschisă în Chrome.
   - În meniul extensiei pornești „Enable remote API control of extension” și „Send chat messages to API server”.
   - Lipești ID-ul sesiunii cu `8-Pune-sesiunea-SSN.bat`.
   - Ții deschis, în Chrome, tab-ul `tiktok.com/@contul_tau/live`.
   - Like-urile vin fără număr exact, așa că găleata se umple aproximativ.
3. **Conexiunea directă**: din 2026, Euler cere abonament plătit (Business), deci fără el de obicei nu merge.

Căsuța de diagnostic din panou arată ce sursă merge și când a venit ultimul eveniment din live.

## 6. Setări (`.env`)

```
PAINTER_TIER_TAG=10            # de la câte monede e graffiti
PAINTER_TIER_PORTRAIT=30       # câte monede strânse pe live dau portret
PAINTER_TIER_LEGEND=300        # de la câte monede e legendar
PAINTER_TAPS_PER_SPLASH=1000   # câte tap-uri umplu găleata
PAINTER_VOICE=en-US-AndrewMultilingualNeural   # „off” = doar subtitrare
PAINTER_VOICE_PITCH=+6%
PAINTER_VOICE_RATE=+12%
```

---

## 7. Regulile TikTok: ce e deja făcut și ce trebuie să faci tu

Am verificat ce publică TikTok despre LIVE. Ghidurile de monetizare din mai 2024 spun că live-urile „low quality” sau „inauthentic” nu pot câștiga bani prin gifturi și că încălcările repetate duc la restricții. Textul complet e în aplicație, în **LIVE Center → LIVE Safety Education Center**: **citește-l o dată înainte de primul live**, pentru că regulile se schimbă.

**Ce e deja construit în cod:**
- ✅ **Nu cere niciodată gifturi.** Replicile doar **mulțumesc**. Un test automat (`npm test`) pică dacă cineva adaugă o replică de tipul „send a rose” sau „coins”. Cere doar lucruri gratuite: tap-tap, follow, share, mesaje în chat.
- ✅ **Interacțiune și pentru cei care nu plătesc:** splash-ul de la tap-tap dă o schiță gratuită, culorile din chat schimbă pânza, intrările și follow-urile apar pe ecran. Așa live-ul nu arată ca un „pay-to-play”.
- ✅ **Ecranul nu e niciodată static.** Pisica e mereu animată și pictează și când nu e nimeni la coadă.
- ✅ **Eticheta „🤖 AI-animated”** e mereu pe ecran.
- ✅ **Filtru pentru nume urâte:** numele vulgare sau cu linkuri devin „my friend”, atât pe ecran, cât și în voce.
- ✅ **Sunetele sunt generate din cod**, deci fără muzică cu drepturi de autor.
- ✅ **Portretele sunt făcute să arate frumos** (culori mai vii, lumină caldă), niciodată caricaturi care să râdă de cineva.

**Ce trebuie să faci TU:**
- 🎙️ **Fii prezent.** TikTok tratează live-urile fără om (personaj singur, buclă, ecran static) ca „low quality”: nu le recomandă și le poate tăia monetizarea. Vorbește la microfon, salută oamenii, comentează portretele. Panoul te ajută, dar nu te înlocuiește.
- 🚫 **Nu promite nimic în afara live-ului** pentru gifturi: printuri, trimis desenul în privat, bani, premii, „follow back pentru gift”. Tot ce primesc oamenii se întâmplă pe ecran, pe loc.
- 🚫 **Nu spune pe microfon „trimiteți trandafiri” sau „cine dă următorul?”.** Meniul de pe ecran descrie ce se întâmplă, iar oamenii aleg singuri.
- 🧒 **Minorii nu au voie să trimită gifturi** (gifturile sunt doar pentru 18+). Nu încuraja copiii.
- 🖼️ Dacă apare o **poză de profil nepotrivită**, scoate-o din panou: din coadă (✕) sau de pe perete (click pe ea).
- 🏷️ Dacă LIVE Studio îți oferă opțiunea de a eticheta conținutul ca **generat cu AI**, activeaz-o.

---

## 8. Cum să ai reach mare

1. **Titlul live-ului:** „I paint YOUR profile picture 🎨 LIVE” sau „Drawing everyone in chat 🐱🎨”. Oamenii intră ca să vadă dacă îi pictezi și pe ei.
2. **Primele 3 secunde contează:** pe șevalet se pictează mereu ceva, deci cine dă scroll vede mișcare.
3. **Comentariile ridică live-ul în algoritm:** întreabă des „Type your favorite color!” și „Where are you from?” (le spune și pisica singură).
4. **Clipuri = pâlnia de oameni noi:** înregistrează în OBS fiecare portret legendar și postează-l ca video scurt: „I painted a stranger's profile picture LIVE 🎨”. Dezvăluirea finală, cu rama de aur, e momentul perfect.
5. **Aceeași oră în fiecare zi**, live-uri de 1–2 ore.
6. **Hashtaguri:** #art #painting #livepainting #catsoftiktok #portrait #fyp.
7. **Wall of Fame rămâne de la un live la altul:** „Your portrait could be on the wall tomorrow” e un motiv să revină.

---

## 9. Cum funcționează (tehnic)

```
TikTok LIVE ─► sources/tikfinity.js + tiktok.js ─► painter/studio.js ─► WebSocket ─► /overlay
 (sau simulator)                                     coada, praguri,        pisica, șevalet,
                                                     voce, Wall of Fame     coadă, perete
                                                         │
                                                         └─► /control (panoul tău)
```

- **Pozele de profil** trec printr-un proxy local, `/api/avatar`, care acceptă doar serverele de imagini TikTok. Fără el, browserul nu lasă poza să fie „pictată” pe canvas.
- **Portretul** e generat din poză cu ~3.500 de tușe de pensulă: pete mari, apoi tușe mijlocii, apoi detalii pe contururi (ochi, gură, păr). La final se adaugă o glazură transparentă cu poza, ca omul să se recunoască.
- **Wall of Fame și contoarele** se salvează în `data/painter.json`. Testul are datele lui separate, în `data/test/`.
- Dacă un om nu are poză sau poza nu se încarcă, pisica pictează un avatar colorat cu inițiala lui.
