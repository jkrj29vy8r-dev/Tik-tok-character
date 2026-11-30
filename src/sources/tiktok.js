// Conexiunea la live-ul TikTok (bibliotecă neoficială: tiktok-live-connector).
// Transformă evenimentele TikTok în evenimentele simple pe care le înțelege Regizorul.
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { giftCoins } from '../economy.js';

const BATTLE_OPEN = 4;
const BATTLE_FINISH = 5;
const RESULT = { 0: 'win', 1: 'lose', 2: 'draw' };

export function startTikTok({ username, eulerApiKey, onEvent, onStatus = () => {}, log = console }) {
  // Site-ul Euler afișează cheia ascunsă („euler_abcd...wxyz”). Copiată așa, nu merge.
  if (eulerApiKey && /\.\.\.|…|\*{3}/.test(eulerApiKey)) {
    log.warn('[tiktok] ⚠ Cheia Euler din .env are „...” la mijloc: e forma ASCUNSĂ de pe site, nu cheia întreagă.');
    log.warn('[tiktok] ➜ Pe eulerstream.com fă o cheie NOUĂ și copiaz-o cu butonul de copiere imediat după creare, apoi pune-o cu 5-Pune-cheia-Euler.bat.');
    eulerApiKey = undefined; // fără cheie stricată: măcar încercăm varianta gratuită
  }
  const connection = new TikTokLiveConnection(username, {
    signApiKey: eulerApiKey,
    enableExtendedGiftInfo: true,
    processInitialData: false,
  });

  let myUserId = null;
  let battleSide = null; // { mine: anchorId, theirs: anchorId }
  let retry = 0;
  let stopped = false;

  const user = (u) =>
    u && {
      userId: String(u.userId ?? u.id ?? u.uniqueId ?? u.displayId ?? 'anon'),
      uniqueId: u.uniqueId || u.displayId || '',
      nickname: u.nickname || u.nickName || '',
      avatar: u.profilePictureUrl || pic(u.avatarLarge) || pic(u.avatarMedium) || pic(u.avatarThumb) || null,
    };

  connection.on(WebcastEvent.CHAT, (d) => {
    if (d.user) onEvent({ type: 'chat', user: user(d.user), text: d.comment || '' });
  });

  connection.on(WebcastEvent.QUESTION_NEW, (d) => {
    const text = d.details?.text || d.questionText;
    if (d.details?.user || d.user) onEvent({ type: 'question', user: user(d.details?.user || d.user), text: text || '' });
  });

  connection.on(WebcastEvent.GIFT, (d) => {
    if (!d.user) return;
    const g = d.gift || {};
    const ext = d.extendedGiftInfo || {};
    const det = d.giftDetails || {};
    const giftType = g.type ?? det.giftType ?? ext.type;
    const diamonds = g.diamondCount ?? det.diamondCount ?? ext.diamond_count ?? 0;
    const name = g.name || det.giftName || ext.name || `gift ${d.giftId}`;
    const count = d.repeatCount || 1;
    const image = g.image?.urlList?.[0] || ext.image?.url_list?.[0] || det.giftImage?.giftPictureUrl || null;
    const streaking = giftType === 1 && !d.repeatEnd;
    onEvent({
      type: 'gift', user: user(d.user), giftName: name, count, streaking,
      coins: giftCoins(diamonds, count), giftImage: image,
    });
  });

  connection.on(WebcastEvent.LIKE, (d) => {
    onEvent({ type: 'like', user: user(d.user), count: d.likeCount || 0, total: d.totalLikeCount || 0 });
  });

  connection.on(WebcastEvent.FOLLOW, (d) => d.user && onEvent({ type: 'follow', user: user(d.user) }));
  connection.on(WebcastEvent.SHARE, (d) => d.user && onEvent({ type: 'share', user: user(d.user) }));
  connection.on(WebcastEvent.MEMBER, (d) => {
    if (d.user) onEvent({ type: 'join', user: user(d.user) });
    if (d.memberCount) onEvent({ type: 'viewers', count: d.memberCount });
  });
  connection.on(WebcastEvent.ROOM_USER, (d) => {
    if (d.viewerCount !== undefined) onEvent({ type: 'viewers', count: d.viewerCount });
  });

  // ── Battle-uri ──
  connection.on(WebcastEvent.LINK_MIC_BATTLE, (d) => {
    const anchors = normalizeAnchors(d.anchorsInfo ?? d.anchorInfo);
    if (d.action === BATTLE_FINISH) {
      const results = d.battleResult || {};
      const mine = battleSide?.mine && results[battleSide.mine];
      const theirs = battleSide?.theirs && results[battleSide.theirs];
      onEvent({
        type: 'battleEnd',
        result: mine ? RESULT[mine.result] : undefined,
        myScore: mine ? Number(mine.score) : undefined,
        theirScore: theirs ? Number(theirs.score) : undefined,
      });
      battleSide = null;
      return;
    }
    if (d.action !== BATTLE_OPEN && anchors.length < 2) return;
    const me = anchors.find(
      (a) => a.userId === myUserId || a.displayId?.toLowerCase() === username.toLowerCase(),
    ) || anchors[0];
    const them = anchors.find((a) => a !== me);
    if (!them) return;
    battleSide = { mine: me.key, theirs: them.key };
    onEvent({
      type: 'battleStart',
      battleId: d.battleId,
      opponent: them.nickName || them.displayId,
      durationSec: d.battleSettings?.duration || 300,
    });
  });

  connection.on(WebcastEvent.LINK_MIC_ARMIES, (d) => {
    if (!battleSide || !d.armies) return;
    const mine = d.armies[battleSide.mine];
    const theirs = d.armies[battleSide.theirs];
    onEvent({
      type: 'battleScore',
      myScore: mine ? Number(mine.hostscore ?? mine.hostScore ?? 0) : undefined,
      theirScore: theirs ? Number(theirs.hostscore ?? theirs.hostScore ?? 0) : undefined,
    });
  });

  // ── Conectare + reconectare ──
  connection.on(ControlEvent.DISCONNECTED, () => {
    if (stopped) return;
    onStatus({ connected: false, username, error: 'deconectat' });
    log.warn('[tiktok] deconectat — reîncerc...');
    scheduleReconnect();
  });
  connection.on(ControlEvent.ERROR, (err) => log.warn(`[tiktok] ${err?.message || err?.info || err}`));

  async function connect() {
    try {
      const state = await connection.connect();
      const owner = state.roomInfo?.owner || state.roomInfo?.data?.owner;
      myUserId = owner ? String(owner.id_str || owner.id || '') : null;
      retry = 0;
      onStatus({ connected: true, username });
      log.info(`[tiktok] conectat la @${username} (room ${state.roomId})`);
    } catch (err) {
      onStatus({ connected: false, username, error: err.message });
      log.warn(`[tiktok] nu m-am putut conecta la @${username}: ${err.message}`);
      // Motivul pentru fiecare metodă încercată (pagina TikTok, API TikTok, Euler Stream)
      const subs = err?.config?.requestErrs || err?.requestErrs || [];
      for (const e of subs) log.warn(`[tiktok]   • ${String(e?.message || e).slice(0, 220)}`);
      const all = [err.message, ...subs.map((e) => String(e?.message || e))].join(' ');
      if (/business plan|pricing/i.test(all)) {
        log.warn('[tiktok] ➜ Euler cere acum abonament plătit (Business) pentru conexiunea directă. SOLUȚIA GRATUITĂ: aplicația TikFinity pentru Windows, conectată la contul tău.');
      } else if (!eulerApiKey && /permission|euler/i.test(all)) {
        log.warn('[tiktok] ➜ SOLUȚIA: fă-ți o cheie GRATUITĂ pe https://www.eulerstream.com și pune-o cu 5-Pune-cheia-Euler.bat');
      } else if (/offline|not live|UserOffline/i.test(all)) {
        log.warn(`[tiktok] ➜ @${username} nu pare să fie live acum. Intră live, iar Vlad se conectează singur.`);
      } else if (/not found|doesn.t exist|404/i.test(all)) {
        log.warn(`[tiktok] ➜ Verifică numele contului în .env (TIKTOK_USERNAME=${username}).`);
      }
      scheduleReconnect();
    }
  }

  function scheduleReconnect() {
    retry += 1;
    const delay = Math.min(60_000, 5000 * retry);
    setTimeout(() => !stopped && connect(), delay);
  }

  connect();
  return {
    stop() {
      stopped = true;
      try { connection.disconnect(); } catch { /* ignorăm */ }
    },
  };
}

// Prima adresă a pozei într-un format pe care browserul îl poate afișa (nu .heic).
function pic(img) {
  const list = img?.urlList || img?.url || img?.url_list || [];
  return list.find((x) => typeof x === 'string' && !/\.heic/i.test(x)) || null;
}

function normalizeAnchors(info) {
  if (!info) return [];
  const list = Array.isArray(info)
    ? info.map((w) => ({ key: w.key, u: w.value?.user }))
    : Object.entries(info).map(([key, v]) => ({ key, u: v?.user }));
  return list
    .filter((a) => a.u)
    .map((a) => ({ key: String(a.key ?? a.u.userId), userId: String(a.u.userId), nickName: a.u.nickName, displayId: a.u.displayId }));
}
