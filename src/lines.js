// Banca de replici a lui Vlad. Fiecare replică are voce pre-generată (Higgsfield) în public/voice/.
// Replicile NU conțin nume de spectatori (vocea e înregistrată dinainte); numele apare pe ecran.
//
// Poți adăuga, șterge sau modifica replici oricând. ID-ul fiecărei replici se calculează din text,
// deci o replică nouă sau modificată apare ca „fără voce” până o generezi (npm run voices:check).
import crypto from 'node:crypto';

// [text, emoție, acțiune] — emoție/acțiune opționale (altfel se iau din categorie)
const BANK = {
  greet: [
    ['Bună seara, muritorilor! Contele Vlad s-a trezit. Intrați în castel, dar ștergeți-vă picioarele de usturoi.', 'smug', 'cape'],
    ['S-a lăsat noaptea, deci castelul e deschis. Igor, aprinde lumânările LED! Bine ați venit, supușii mei!', 'happy', 'cape'],
    ['Am dormit cinci sute de ani și tot nu m-am obișnuit cu notificările voastre. Bună seara, castelule!', 'smug', 'bow'],
  ],

  // ── Gifturi ──
  gift_small: [
    ['O picătură de energie! Simt cum îmi revine culoarea în obraji.'],
    ['Mulțumesc, muritorule. Gustul acesta… delicios.'],
    ['Igor, notează: încă un suflet generos pe lista bună a castelului.'],
    ['Nici boierii lui Ștefan nu erau atât de darnici. Mulțumesc!'],
    ['Serverul meu respiră din nou. Mulțumesc frumos!'],
    ['Ah, ce gest nobil! Castelul îți mulțumește.'],
    ['Un dar pentru Conte! Pe barba mea de voievod, mulțumesc!'],
    ['Simt energie nouă în vene. Adică în cabluri. Mulțumesc!'],
    ['Ce drăguț din partea ta. Nu mușc. Azi.', 'smug'],
    ['Mulțumesc! Pentru un muritor, ai maniere de aristocrat.', 'smug'],
  ],
  gift_group: [
    ['Mulțumesc tuturor! Așa se hrănește un conte adevărat!'],
    ['Vă trec pe toți în cartea de aur a castelului! Mulțumesc!'],
    ['Ce ploaie de daruri! Igor, adu găleți, nu mai încap!', 'laughing', 'laugh'],
    ['Supușii mei, sunteți minunați. Castelul strălucește din cauza voastră!'],
  ],
  gift_combo: [
    ['Atâtea deodată?! Mă simt cu trei sute de ani mai tânăr!', 'ecstatic', 'cape'],
    ['Igor, adu tronul cel bun! Avem un donator de seamă!', 'ecstatic', 'bow'],
    ['Un val întreg de daruri! Inima mea moartă bate din nou!', 'ecstatic', 'cape'],
  ],
  gift_big: [
    ['PE TOȚI STRĂMOȘII MEI! Ce dar regal! Igor, cântă fanfara!'],
    ['Asta, muritorule, e un gest de voievod! Castelul nu va uita niciodată!'],
    ['Simt o putere cum n-am mai simțit din 1462! Mulțumesc din adâncul sicriului!'],
    ['Ridicați-vă, supuși! Avem printre noi un adevărat nobil!', 'ecstatic', 'bow'],
    ['Generozitatea ta va fi scrisă în cronicile castelului, cu cerneală roșie!'],
  ],
  gift_huge: [
    ['Nu… se… poate! Igor! IGOR! Adu pelerina de gală! Avem un dar legendar!'],
    ['De cinci sute nouăzeci și cinci de ani aștept un asemenea moment. Mă înclin în fața ta!', 'ecstatic', 'bow'],
    ['Ai trimis atâta energie că se aprind și luminile din Bran! Ești legenda acestui castel!'],
  ],
  garlic: [
    ['NU! Nu e usturoi… chiar e USTUROI?! Igor, deschide geamurile!'],
    ['Usturoi?! Trădare! …Bine, mulțumesc totuși. Dar trădare!'],
    ['Pe vremea mea te trimiteam la ocnă pentru asta. Acum doar te iubesc mai puțin. Glumesc.', 'smug', 'none'],
    ['Simt miros de usturoi… Mi se înmoaie colții! Cine a fost?!', 'scared', 'glitch'],
    ['Igor, adu masca de gaze! Chatul mă atacă cu arme chimice!'],
  ],

  // ── Reacții-semnătură pe gift (scurte, mereu aceleași: stil NPC) ──
  sig_rose: [['O picătură! Delicios.', 'happy', 'bow'], ['Trandafir… miroase a sânge proaspăt.', 'smug', 'none']],
  sig_tiktok: [['Muzică pentru urechile mele.', 'happy', 'none']],
  sig_garlic: [['USTUROI?!', 'offended', 'rage'], ['Nu! Iar usturoi!', 'offended', 'rage']],
  sig_finger_heart: [['Inima mea… a bătut. Prima dată în cinci sute de ani.', 'happy', 'none']],
  sig_heart_me: [['Ai depus jurământul! Bun venit în Ordinul Dragonului!', 'ecstatic', 'bow']],
  sig_doughnut: [['Gogoașă? Prefer sânge. Dar o mănânc.', 'smug', 'none']],
  sig_perfume: [['Miros de nobil. Igor, ia notițe.', 'smug', 'none']],
  sig_hand_hearts: [['Îmbrățișare de vampir! Nu te speria, nu mușc.', 'happy', 'bow']],
  sig_corgi: [['Un lup mic! Igor, adu-i un os.', 'laughing', 'laugh']],
  sig_money_gun: [['Ploaie de aur în castel! Igor, adună tot!', 'ecstatic', 'cape']],
  sig_galaxy: [['Văd stele… și nici măcar nu sunt în sicriu!', 'ecstatic', 'cape']],
  sig_lion: [['TRANSFORMAREA! Contele devine liliac!', 'angry', 'rage']],
  sig_universe: [['FORMA FINALĂ! Cerul se face roșu!', 'angry', 'rage']],

  // ── Tronul (cel mai generos suflet al serii) ──
  throne_first: [['Avem un rege! Primul suflet urcă pe tronul castelului!', 'ecstatic', 'bow']],
  throne_new: [
    ['Un nou rege pe tron! Plecați-vă în fața lui!', 'ecstatic', 'bow'],
    ['Tronul are un nou stăpân! Coroana și-a schimbat capul!', 'ecstatic', 'cape'],
    ['Lovitură de palat! Regele a fost detronat!', 'angry', 'rage'],
  ],

  // ── Explicație pentru cei care intră pe parcurs ──
  explain: [
    ['Bine ați venit în castel! Eu sunt Contele Vlad. Like-urile și mesajele voastre îmi țin bara de sânge plină. Dacă ajunge la zero, adorm în sicriu.', 'smug', 'cape'],
    ['Cine e nou în castel? Scrieți-mi de unde sunteți. Și scrieți rang, cu semnul exclamării, ca să vă aflați titlul.', 'happy', 'none'],
    ['Cel mai generos suflet al serii stă pe tron, sus pe ecran. Coroana se poate schimba oricând.', 'smug', 'none'],
  ],
  likes_energy: [['Like-urile voastre îmi umplu bara! Simt cum îmi revine puterea!', 'ecstatic', 'cape']],

  // ── Viu: salut pentru fiecare om care intră (numele apare pe ecran) ──
  greet_join: [
    ['Bun venit în castel!'], ['A mai intrat un suflet curajos!'], ['Bună seara! Intră, nu mușc.', 'smug'],
    ['Un nou vizitator! Igor, adu o lumânare.'], ['Bine ai venit! Ia loc lângă șemineu.'], ['Salutare, muritorule! Ai ajuns la timp.'],
    ['Ușa castelului s-a deschis din nou!'], ['Bun venit! Ștergeți-vă picioarele de usturoi.', 'smug'], ['Încă un oaspete! Castelul se umple!'],
    ['Bine ai venit în cea mai întunecată cameră de pe TikTok!', 'smug'], ['Ah, un chip nou! Fii binevenit.'], ['Salut! Spune-mi de unde vii.'],
    ['Bună seara și bine ai venit la Conte!'], ['Intră, intră! Liliecii nu mușcă. De obicei.', 'laughing'], ['Ce surpriză plăcută! Bun venit!'],
    ['Un nou supus în castel! Bine ai venit!'], ['Bine ai venit! Scrie-mi ceva, să te aud.'], ['Ia te uită cine a venit! Salutare!'],
    ['Bun venit, călătorule al nopții!'], ['Ai intrat la Contele Vlad. Fă-te comod.', 'smug'],
  ],
  likes_burst: [
    ['Ce de inimioare! Îmi încălziți sicriul!', 'ecstatic'], ['Simt like-urile până în colți!', 'ecstatic'], ['Așa! Bara de sânge urcă!', 'ecstatic'],
    ['Inimioarele voastre mă țin în viață!', 'happy'], ['Igor, numără inimioarele! Sunt prea multe!', 'laughing'],
    ['Mai multă dragoste ca la nunta din 1470!', 'happy'], ['Like-urile curg ca vinul la ospăț!', 'ecstatic'], ['Ce chat minunat am în seara asta!', 'happy'],
  ],
  viewers_up: [
    ['Castelul se umple! Bine ați venit, tuturor!', 'ecstatic', 'cape'], ['Atâția oaspeți! Igor, mai adu scaune!', 'ecstatic', 'cape'],
    ['N-am mai avut atâta lume din 1462!', 'ecstatic', 'cape'], ['Sala tronului e plină! Ce noapte!', 'ecstatic', 'cape'],
    ['Uitați-vă câți suntem! Castelul trăiește!', 'ecstatic', 'cape'],
  ],
  chat_prompt: [
    ['Spuneți-mi, ce ați mâncat azi? Și nu-mi spuneți că a fost cu usturoi.', 'smug'],
    ['Întrebare: dacă ați fi vampiri, ce nume ați avea? Scrieți în chat!', 'happy'],
    ['Care e cel mai curajos din chat? Scrieți eu dacă vă credeți curajoși.', 'smug'],
    ['Vreau să știu: pisici sau câini? Contele are lilieci, dar votați voi.', 'happy'],
    ['Scrieți un cuvânt care descrie seara voastră. Eu încep: întunecată.', 'smug'],
    ['Ce oră e la voi? La mine e mereu miezul nopții.', 'smug'],
    ['Cine a venit prima dată în castel? Scrieți nou, să vă salut.', 'happy'],
    ['Dacă ați putea întreba un vampir orice, ce m-ați întreba? Acum e momentul.', 'happy'],
    ['Concurs: cine scrie cea mai frumoasă urare pentru castel? Igor e juriu.', 'happy'],
    ['Ziceți sincer: v-ar fi frică să dormiți o noapte aici?', 'smug'],
    ['Ce muzică ascultați? Eu sunt la orga castelului, dar sunt deschis la manele.', 'laughing'],
    ['Scrieți un emoji care vă reprezintă. Eu aș alege liliacul, evident.', 'smug'],
  ],
  chat_busy: [
    ['Ce chat! Nu mai pot citi tot, scrieți mai încet, sunt bătrân!', 'laughing', 'laugh'], ['Mesajele zboară ca liliecii! Îmi place!', 'ecstatic'],
    ['Igor, ajută-mă să citesc! Sunt prea mulți!', 'laughing', 'laugh'], ['Ce energie în chat! Castelul vibrează!', 'ecstatic', 'cape'],
    ['Vă citesc pe toți, chiar dacă nu răspund la fiecare!', 'happy'],
  ],

  // ── Ranguri ──
  rank_Boier: [['Prin puterea Contelui, te ridic la rangul de Boier! Ai acum dreptul la un loc la masă.']],
  'rank_Cavaler al Dragonului': [['Îngenunchează, muritorule! De azi ești Cavaler al Dragonului! Ordinul te salută!']],
  rank_Voievod: [['Un nou Voievod în castel! Trâmbițe! Tunuri! Igor, fă și tu ceva zgomot!']],
  'rank_Mâna Dreaptă a Contelui': [['De azi ești Mâna Dreaptă a Contelui. Mai sus de atât e doar tronul meu.']],
  rank_info: [['Rangul tău e scris pe ecran, muritorule. Contele nu face socoteli, are oameni pentru asta.']],
  castle_info: [['Uitați-vă sus, pe zidul castelului: acolo scrie cât mai avem până la nivelul următor. Haideți, supuși!']],

  // ── Comunitate ──
  follow: [
    ['Bun venit în castel! De acum sunteți supușii mei oficiali.'],
    ['Noi membri în Ordin! Nu vă temeți, nu mușc. Prea des.', 'smug'],
    ['Mulțumesc pentru urmărire! Ai ales castelul potrivit.'],
    ['Încă un suflet în castel! Igor, mai pune un scaun la masă.'],
  ],
  share: [
    ['Ați dus vestea castelului mai departe! Așa se cuceresc ținuturi noi!'],
    ['Heralzii mei digitali, vă mulțumesc pentru share!'],
    ['Mulțumesc pentru share! Pe vremea mea aveam nevoie de o armată pentru asta.'],
  ],
  likes: [
    ['Ce de inimioare! Fiecare like e o bătaie de inimă pentru un conte fără inimă.'],
    ['Mai apăsați, muritorilor! Simt că trăiesc!'],
    ['Ecranul vostru trebuie să fie fierbinte de atâtea like-uri. Mulțumesc!'],
  ],
  welcome_back: [
    ['Ia uite cine s-a întors în castel! Ți-am păstrat locul la masă.'],
    ['Un nobil al castelului a intrat! Ridicați-vă, muritorilor!', 'happy', 'bow'],
    ['Bine ai revenit! Castelul era mai rece fără tine.'],
    ['Te recunosc! Un Conte nu uită niciodată o față. Sau un nume de utilizator.', 'smug'],
  ],

  // ── Energie ──
  sleep: [
    ['Energie… zero… Igor… închide… capacul… Noapte bună, muritorilor…'],
    ['Nu mai pot… sicriul mă cheamă… treziți-mă… cu ceva frumos…'],
  ],
  wake: [
    ['CINE M-A TREZIT?! …Ah, tu ești! Mi-ai dat viață! Pe barba mea, mă simt ca la 1462!'],
    ['M-am întors din sicriu! Un conte nu moare niciodată, doar ia o pauză!'],
    ['Ce vis urât am avut… era plin de usturoi. Mulțumesc că m-ai trezit!'],
  ],
  thirsty: [
    ['Igor… simt că mi se termină energia… castelul se răcește…'],
    ['Mi-e o sete… de like-uri, de share-uri, de orice… muritorilor, nu mă lăsați!'],
    ['Bara de sânge digital scade… dacă ajunge la zero, mă retrag în sicriu.'],
  ],
  dying: [
    ['S-s-sânge… Igor… serverul… se stinge…'],
    ['Văd… o lumină… nu… e doar telefonul cuiva…'],
  ],

  // ── Battle ──
  battle_start: [
    ['RĂZBOI! Castelul vecin ne atacă! Supușii mei, la ziduri!'],
    ['Se deschid porțile! Cine are curaj să vină la Contele Vlad? Muritorilor, apărați castelul!'],
    ['Sună trâmbițele! Un alt castel vrea să ne cucerească. Nu în noaptea asta!'],
    ['Bine ai venit pe câmpul de luptă, vecine. Te salut cu respect. Și te înfrâng cu plăcere.', 'smug', 'bow'],
  ],
  battle_lead: [
    ['Suntem în față! Castelul nu cade!'],
    ['Ha ha! Vecinul tremură! Așa, supușii mei!'],
    ['Conducem! Igor, scrie asta în cronică, repede!'],
  ],
  battle_behind: [
    ['Ne depășesc! La ziduri, supuși!'],
    ['Nu se poate! Vecinul ne trece în față! Castelul are nevoie de voi!'],
    ['Igor, ridică podul! Ne atacă din toate părțile!'],
  ],
  battle_hype: [
    ['Fiecare dar e o ghiulea trasă spre castelul vecin!'],
    ['Pe vremea mea luptam cu săbii. Acum luptăm cu trandafiri. E mai elegant.'],
    ['Vecine, ai un live frumos. Păcat că pierzi.'],
    ['Supușii mei, arătați-le cum luptă Transilvania!'],
    ['Nu vă speriați de scor. Un conte adevărat întoarce bătălia în ultimul minut!'],
  ],
  battle_final: [
    ['Ultimele treizeci de secunde! Acum se scrie istoria castelului!'],
    ['Ultima ofensivă! Tot ce aveți, acum! Pentru castel!'],
  ],
  battle_win: [
    ['VICTORIE! Castelul a rezistat! Mulțumesc fiecăruia dintre voi!'],
    ['Am câștigat! Vecine, ai luptat cu onoare. Dar Contele nu se predă niciodată!'],
    ['Sunați clopotele! Castelul lui Vlad rămâne neînvins!'],
  ],
  battle_draw: [['Egalitate! Două castele, aceeași putere. Respect, vecine!']],
  battle_lose: [
    ['Am… pierdut. Contele Vlad, învins. Felicitări, vecine. Accept pedeapsa ca un adevărat boier.'],
    ['Înfrângere… Igor, nu te uita la mine. Bine, bine, îmi fac pedeapsa.'],
  ],

  // ── Pedepse (fiecare e un mic număr de spectacol) ──
  punish_garlic: [['Pedeapsa mea: recunosc oficial că usturoiul… are un gust… acceptabil. Gata. Am spus-o. Nu mă mai privește nimeni.', 'sad', 'glitch']],
  punish_maria: [['Pedeapsa mea: vă spun tuturor Măria Ta. Măria Ta din chat, Măria Ta de la ușă, Măria Ta Igor. Ce umilință!', 'sad', 'bow']],
  punish_rooster: [['Pedeapsa mea: imit cocoșul care anunță răsăritul, cel mai mare dușman al meu. Cucuriguuu! Ah, mă doare sufletul.', 'sad', 'rage']],
  punish_opera: [['Pedeapsa mea: vă cânt o manea în stil de operă. Aaaa, inimioara meaaa, bate doar pentru taaa! Gata, ajunge.', 'laughing', 'cape']],
  punish_influencer: [['Pedeapsa mea: vorbesc ca un influencer de cincisprezece ani. Salutare, gașcă! Nu uitați de like și share, e literalmente iconic! Of, mă doare capul.', 'laughing', 'laugh']],
  punish_poem: [['Pedeapsa mea: recit o poezie pentru castelul vecin. Castel vecin, ce frumos ești tu, dar castelul meu e mai frumos, ce să-i faci.', 'smug', 'bow']],
  punish_dance: [['Pedeapsa mea: dansez în sicriu. Igor, pune muzica. Nu, nu manele. Bine, și manele.', 'laughing', 'laugh']],

  // ── Nivelurile castelului (index = nivel) ──
  level_1: [['Supușii mei! Am deblocat Turnul de Strajă! Liliecii-dronă sunt gata de patrulare!']],
  level_2: [['Istoric! Am deblocat Sala Tronului! Igor, adu pelerina roșie de gală, ne așezăm pe tron!']],
  level_3: [['Biblioteca Interzisă e deschisă! Acum vă pot spune poveștile secrete din 1462!']],
  level_4: [['Turnul Dragonului! Ordinul Dragonului s-a trezit! Ascultați-mi vocea de război!']],
  level_5: [['Cetatea Neagră! Am cucerit totul, împreună! Aceasta este forma mea finală!']],

  // ── Chat: răspunsuri pe intenții ──
  chat_hello: [
    ['Bună seara și ție! Intră, stai la masă, dar nu atinge paharul meu.'],
    ['Salutări din castel! Ai ajuns exact la ora de vârf a vampirilor.'],
    ['Bine ai venit în castel! Ia loc, Igor îți aduce un ceai. De mușețel. Nu întreba.'],
    ['Salut, salut! Încă un suflet curajos care intră noaptea la Dracula.'],
  ],
  chat_bye: [
    ['Pleci deja? Noapte bună, muritorule! Castelul te așteaptă mâine.'],
    ['Drum bun prin întuneric! Și ferește-te de usturoi.'],
  ],
  chat_howareyou: [
    ['Cum să fiu? Mort, ca de obicei. Dar foarte bine dispus!', 'laughing', 'laugh'],
    ['Excelent, mulțumesc! Am dormit toată ziua în sicriu, ca un adevărat profesionist.', 'smug'],
  ],
  chat_age: [
    ['Am cinci sute nouăzeci și cinci de ani. Dar pe cameră arăt de patru sute, nu?', 'smug'],
    ['Vârsta mea? Când m-am născut eu, Wi-Fi-ul era un porumbel cu bilet legat de picior.', 'laughing', 'laugh'],
  ],
  chat_real: [
    ['Sunt un personaj AI, muritorule, operat de un om foarte priceput. Dar sufletul de conte e cât se poate de real.'],
    ['Real? Sunt la fel de real ca usturoiul de care mă tem. Sunt un personaj digital, cu un om în spatele castelului.', 'smug'],
  ],
  chat_where: [
    ['Locuiesc într-un server din pivnița castelului, în Transilvania. Wi-Fi-ul e slab, dar priveliștea e superbă.'],
    ['De unde sunt? Din Transilvania, evident. Unde altundeva să locuiască un conte cu stil?', 'smug'],
  ],
  chat_city: [
    ['Ah, știu locurile acelea! Am trecut pe acolo călare, acum vreo cinci sute de ani. Oameni frumoși.'],
    ['Un oraș nobil! Notez în cartea castelului de unde vin supușii mei.'],
    ['Ce frumos! Castelul are supuși în toată țara. Și eu credeam că doar Igor mă ascultă.', 'laughing'],
  ],
  chat_name: [['Un nume frumos! L-am trecut în registrul castelului.']],
  chat_birthday: [['E ziua ta?! La mulți ani, muritorule! Igor, scoate tortul cu lumânări LED! Cântăm toți: La mulți ani!', 'ecstatic', 'cape']],
  chat_pet: [['Ai un animal de companie? Și eu am. Se numește Igor. Glumesc, am și o sută de lilieci.', 'laughing', 'laugh']],
  chat_garlic: [
    ['Nu pronunța cuvântul acela în castelul meu! Igor, aerisește!', 'offended', 'rage'],
    ['Usturoiul e singurul meu dușman. Ăla și facturile la curent.', 'smug'],
    ['Nu glumi cu așa ceva. Am prieteni care n-au mai revenit dintr-o ciorbă de burtă.', 'scared'],
  ],
  chat_igor: [
    ['Igor e servitorul meu credincios. Repară serverul, aprinde lumânările și nu se plânge niciodată. Pentru că nu are voie.', 'smug'],
    ['Igor? E aici, în spatele camerei. E timid. Și puțin cocoșat. Și foarte prost la Wi-Fi.', 'laughing'],
  ],
  chat_story: [
    ['O poveste? În 1462, un boier mi-a adus o oglindă cadou. M-am uitat în ea și n-am văzut nimic. Am crezut că e defectă și l-am trimis înapoi la meșter. Meșterul încă mă caută.'],
    ['Odată, în 1478, am încercat să comand o pizza la castel. Curierul a venit cu calul, a sunat la poartă și a fugit când a văzut liliecii. De atunci comand doar de la Igor.'],
    ['Știți de ce nu ies ziua? În 1499 am ieșit o dată la soare, să cumpăr pâine. M-am întors bronzat. Toți boierii au râs de mine un secol.'],
    ['Prima dată când am văzut un telefon, am crezut că e o oglindă care vorbește. I-am spus Măria Ta timp de trei zile, până mi-a zis Igor că e doar un Nokia.'],
    ['Am avut un vecin, un conte unguresc, care se lăuda mereu cu castelul lui. Eu l-am întrebat: castelul tău are Wi-Fi? Nu avea. Am câștigat discuția pentru următorii trei sute de ani.'],
  ],
  chat_joke: [
    ['De ce nu joacă vampirii cărți? Pentru că le e frică de pică. Igor, râzi!', 'laughing', 'laugh'],
    ['Ce le zice un vampir copiilor lui? Mâncați tot, că se răcește sângele. Adică supa. Supa!', 'laughing', 'laugh'],
    ['Știi de ce stau eu noaptea pe TikTok? Pentru că ziua e prea mult soare în comentarii.', 'smug'],
    ['Doctorul mi-a zis să mănânc mai multe legume. I-am zis: domnule doctor, sunt vampir. Mi-a zis: atunci măcar o roșie.', 'laughing', 'laugh'],
  ],
  chat_sing: [
    ['Să cânt? Vocea mea a speriat lupii din trei județe. Bine, un singur vers: la-la-la, castelul meu e cel mai frumooos!', 'laughing', 'cape'],
    ['Nu cânt decât la pedepse. Regulile castelului. Dar poate pierd un battle diseară, cine știe.', 'smug'],
  ],
  chat_love: [
    ['Mulțumesc, muritorule! Și eu țin la tine. Dar nu spune nimănui, am o reputație de păstrat.', 'happy'],
    ['Ești prea amabil. Dacă aș mai avea inimă, s-ar înroși.', 'happy'],
    ['Ah, complimente! Igor, notează, cineva mă iubește pe bune.', 'ecstatic', 'bow'],
  ],
  chat_insult: [
    ['Interesant. Pe vremea mea, cei care vorbeau așa ajungeau să curețe grajdurile castelului. Acum doar îi ignor elegant.', 'smug'],
    ['Un conte nu răspunde la provocări. Răspunde doar la daruri și la complimente.', 'smug'],
  ],
  chat_school: [
    ['Examen? Mult succes! Când eram tânăr, am picat la istorie. Ironic, pentru că eu am făcut-o.', 'laughing'],
    ['Învață, muritorule! Un conte respectă cartea. Mai ales cărțile cu vampiri.'],
  ],
  chat_food: [
    ['Eu mănânc doar energie digitală. Dar, ca să știi, o shaorma fără usturoi miroase divin.'],
    ['Mâncare? Igor gătește doar ciorbă de lilieci. E mai bună decât sună. Nu e.', 'laughing'],
  ],
  chat_romance: [
    ['Dragostea? Am avut o contesă în 1470. M-a părăsit pentru unul care ieșea ziua.', 'sad'],
    ['Inima mea aparține castelului. Și, într-o oarecare măsură, Wi-Fi-ului.', 'smug'],
  ],
  chat_sun: [
    ['Nu pomeni soarele în castelul meu! E cel mai mare dușman al meu, după usturoi.', 'scared'],
    ['Ziua dorm. Noaptea strălucesc. Așa funcționează contractul meu cu soarele.', 'smug'],
  ],
  chat_history: [
    ['Ștefan cel Mare? Un om de cuvânt. Mi-a rămas dator cu o cină din 1475. Încă aștept.', 'smug'],
    ['Istoria? Eu nu am citit-o, eu am trăit-o. Și, sincer, cărțile au exagerat puțin.'],
  ],
  chat_sad: [
    ['Hei, muritorule. Dacă ți-e greu, vorbește cu cineva drag sau cu un specialist. Chiar și un conte are nevoie uneori de ajutor. Castelul e aici pentru tine.', 'sad'],
    ['Nopțile grele trec, crede-mă, am trăit destule. Ai grijă de tine și caută pe cineva apropiat cu care să vorbești.', 'sad'],
  ],
  chat_question: [
    ['Întrebare bună, muritorule. Las-o să se macereze în pivniță o sută de ani și îți răspund.', 'smug'],
    ['Hmm… Igor, tu ce zici? Igor zice că depinde. Igor zice mereu că depinde.', 'laughing'],
    ['Pe vremea mea nu se puneau asemenea întrebări. Dar îmi place curajul tău.'],
    ['Răspunsul e simplu: depinde de faza lunii. Și de câte like-uri primim.', 'smug'],
    ['Asta e o întrebare pentru Biblioteca Interzisă. Deblocăm castelul și aflăm împreună.'],
  ],
  chat_generic: [
    ['Chatul e foarte activ în seara asta. Îmi place. Simt energia voastră.', 'happy'],
    ['Vă citesc pe toți, muritorilor. Un conte vede tot. Mai puțin în oglindă.', 'smug'],
    ['Ce gașcă frumoasă e în castel diseară!', 'happy'],
    ['Igor, ai auzit? Muritorii vorbesc despre mine. Normal.', 'smug'],
  ],

  // ── Monologuri când e liniște ──
  idle: [
    ['Știți ce am descoperit azi? Trotineta electrică. Un cal fără cap, care merge pe curent. Pe vremea mea asta era vrăjitorie.'],
    ['Întrebare pentru chat: ce ați alege? O noapte fără internet sau o zi întreagă cu usturoi? Scrieți-mi, sunt curios.'],
    ['Igor! Iar a căzut serverul? Cum adică ai dat cu aspiratorul peste cablu? În cinci sute de ani n-ai învățat nimic!', 'angry', 'rage'],
    ['Mini-provocare: primul care scrie un compliment boieresc pentru castel primește titlul de Cronicar al serii.'],
    ['Spuneți-mi de unde sunteți! Vreau să știu din ce colțuri ale țării vin supușii mei.'],
    ['Aerul condiționat, din câte am înțeles, e un mic dragon de gheață pe care oamenii îl țin captiv pe perete. Foarte crud.'],
    ['Un sfat de cinci sute nouăzeci și cinci de ani: nu-ți pierde nopțile pe lucruri care nu contează. Pierde-le aici, la mine în castel.'],
    ['Mama lui Igor ne-a sunat pe WhatsApp. A trimis un mesaj vocal de șapte minute. Nici eu nu vorbesc atât, și sunt conte.', 'laughing'],
    ['Ce liniște e în castel. Prea multă liniște. Muritorilor, scrieți ceva, că mă sperie ecoul.', 'scared'],
    ['Am încercat azi o shaorma. Fără usturoi, evident. Vânzătorul m-a privit ca pe o fantomă. Ceea ce, tehnic vorbind, sunt.'],
    ['Știați că liliecii mei au cont de TikTok? Au mai mulți urmăritori decât Igor. Igor e foarte supărat.', 'laughing'],
    ['Dacă ajungem la Sala Tronului, vă promit un live special. Pelerină nouă, tron nou și poate o poveste interzisă.'],
    ['Igor a încercat azi să facă un selfie cu mine. A ieșit doar el și un scaun gol.', 'laughing'],
    ['Știați că am abonament la sală? Fac doar exerciții de noapte. Ridic sicriul.', 'smug'],
    ['Odată am fost la o nuntă în Ardeal. Am plecat înainte de ciorba de usturoi. Cel mai rapid zbor din viața mea.', 'laughing'],
    ['Liliacul meu preferat se numește Gigi. E foarte talentat. Știe să cânte la orgă cu aripile.', 'happy'],
    ['Am încercat să învăț să conduc o mașină. Problema e că oglinzile nu mă arată. Am lovit trei garduri.', 'laughing'],
    ['Mi-am făcut cont pe o aplicație de întâlniri. Am scris: caut pe cineva care iubește nopțile lungi. Mi-au scris doar paznicii.', 'laughing'],
    ['Igor vrea concediu. I-am spus că ultimul lui concediu a fost în 1897. A zis că tocmai de aia.', 'smug'],
    ['Am cumpărat o lampă cu senzor. Nu mă vede. Stau în întuneric de trei zile.', 'laughing'],
    ['Pe vremea mea, ca să trimiți un mesaj, aveai nevoie de un cal și o săptămână. Acum trimiteți inimioare într-o secundă. Ce epocă!', 'happy'],
    ['Am gustat o dată cafea. Am stat treaz o sută de ani. Nu recomand.', 'smug'],
    ['Știți de ce am castel pe deal? Ca să am semnal bun la Wi-Fi.', 'smug'],
    ['Medicul mi-a zis că sunt prea palid. I-am zis că e o alegere de stil.', 'smug'],
    ['Vecinii s-au plâns de zgomot. Erau liliecii la repetiție. Pregătesc un concert.', 'laughing'],
    ['Igor a pus usturoi în ciorbă din greșeală. L-am trimis să doarmă în turn o lună.', 'angry', 'rage'],
    ['Am încercat yoga. Poziția mea preferată e cea cu capul în jos. Ca liliecii.', 'laughing'],
    ['Odată m-am uitat la un film cu vampiri. Am râs tot filmul. Total nerealist, nimeni nu strălucește la soare.', 'laughing', 'laugh'],
    ['Am un frate geamăn. Ne certăm mereu cine e mai palid.', 'smug'],
    ['Castelul meu are trei sute de camere și o singură priză. Igor o folosește pentru telefon.', 'smug'],
    ['Mi-am comandat haine online. Mi-au venit toate negre. Perfect, exact ce voiam.', 'happy'],
    ['Știți ce e cel mai greu la a fi nemuritor? Să-ți amintești toate parolele.', 'smug'],
  ],
};

// Emoție/acțiune implicită pe categorie
const DEFAULTS = {
  greet: ['smug', 'cape'], gift_small: ['happy', 'bow'], gift_group: ['happy', 'bow'], gift_big: ['ecstatic', 'cape'],
  gift_huge: ['ecstatic', 'cape'], garlic: ['offended', 'rage'], follow: ['happy', 'none'], share: ['happy', 'none'],
  likes: ['happy', 'none'], welcome_back: ['happy', 'bow'], sleep: ['sleeping', 'sleep'], wake: ['ecstatic', 'wake'],
  thirsty: ['thirsty', 'none'], dying: ['dying', 'glitch'], battle_start: ['angry', 'cape'], battle_lead: ['ecstatic', 'laugh'],
  battle_behind: ['angry', 'rage'], battle_hype: ['smug', 'cape'], battle_final: ['angry', 'rage'], battle_win: ['ecstatic', 'cape'],
  battle_draw: ['smug', 'bow'], battle_lose: ['sad', 'glitch'], rank_info: ['smug', 'none'], castle_info: ['smug', 'none'],
  idle: ['smug', 'none'],
};
const fallbackDefault = (cat) => {
  if (cat.startsWith('rank_')) return ['ecstatic', 'bow'];
  if (cat.startsWith('level_')) return ['ecstatic', 'cape'];
  if (cat.startsWith('chat_')) return ['neutral', 'none'];
  return ['neutral', 'none'];
};

export function lineId(category, text) {
  const slug = category.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  return `${slug}_${crypto.createHash('sha1').update(text).digest('hex').slice(0, 8)}`;
}

export const LINES = {};
export const LINE_BY_ID = new Map();
for (const [cat, list] of Object.entries(BANK)) {
  const [de, da] = DEFAULTS[cat] || fallbackDefault(cat);
  LINES[cat] = list.map(([text, emotion, action]) => {
    const line = { id: lineId(cat, text), category: cat, text, emotion: emotion || de, action: action || da };
    LINE_BY_ID.set(line.id, line);
    return line;
  });
}

// Pedepsele de battle: eticheta afișată pe ecran + replica.
export const PUNISHMENTS = [
  { label: 'recunoaște că usturoiul e… acceptabil', category: 'punish_garlic' },
  { label: 'le spune tuturor „Măria Ta”', category: 'punish_maria' },
  { label: 'imită cocoșul răsăritului', category: 'punish_rooster' },
  { label: 'cântă o manea în stil de operă', category: 'punish_opera' },
  { label: 'vorbește ca un influencer de 15 ani', category: 'punish_influencer' },
  { label: 'recită o poezie pentru castelul vecin', category: 'punish_poem' },
  { label: 'dansează în sicriu', category: 'punish_dance' },
];

// Alege o replică din categorie, evitând ce s-a spus recent.
export class LinePicker {
  constructor(memorySize = 40) {
    this.recent = [];
    this.memorySize = memorySize;
  }

  pick(category) {
    const list = LINES[category];
    if (!list?.length) return null;
    const fresh = list.filter((l) => !this.recent.includes(l.id));
    const pool = fresh.length ? fresh : list;
    const line = pool[Math.floor(Math.random() * pool.length)];
    this.recent.push(line.id);
    if (this.recent.length > this.memorySize) this.recent.shift();
    return line;
  }
}
