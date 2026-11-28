// Sursa de evenimente prin TikFinity (aplicație gratuită pentru streameri, tikfinity.zerody.one).
// TikFinity se conectează el la live-ul tău (cu contul tău TikTok) și trimite toate evenimentele
// pe un WebSocket local: ws://localhost:21213/. E mult mai stabil decât conexiunea directă,
// pe care TikTok o blochează des. Mesajele sunt de forma {"event": "gift", "data": {...}}.
import WebSocket from 'ws';
import { giftCoins } from '../economy.js';

export const TIKFINITY_URL = 'ws://localhost:21213/';

export function startTikFinity({ username = '', url = TIKFINITY_URL, onEvent, onStatus = () => {}, log = console }) {
  let ws = null;
  let stopped = false;
  let connected = false;
  let warned = false;
  const parse = createParser(username);

  function connect() {
    if (stopped) return;
    ws = new WebSocket(url);
    ws.on('open', () => {
      connected = true;
      warned = false;
      onStatus({ connected: true, via: 'TikFinity' });
      log.info('[tikfinity] conectat — evenimentele din live vin prin TikFinity');
    });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      for (const e of parse(msg)) onEvent(e);
    });
    ws.on('error', () => { /* tratat la close */ });
    ws.on('close', () => {
      if (connected) log.warn('[tikfinity] deconectat — reîncerc...');
      else if (!warned) {
        warned = true;
        log.info('[tikfinity] TikFinity nu e pornit (opțional). Dacă TikTok blochează conexiunea directă, pornește TikFinity.');
      }
      connected = false;
      onStatus({ connected: false, via: 'TikFinity' });
      if (!stopped) setTimeout(connect, 5000);
    });
  }

  connect();
  return {
    get connected() { return connected; },
    stop() { stopped = true; try { ws?.close(); } catch { /* ignorăm */ } },
  };
}

/** Transformă mesajele TikFinity în evenimentele Regizorului. Acceptă ambele forme de date
 *  (câmpuri „plate” ca în TikTok-Live-Connector 1.x, sau imbricate în data.user / data.gift). */
export function createParser(username = '') {
  const me = username.toLowerCase();
  let battle = null; // { mine: userId, theirs: userId }

  const user = (d) => {
    const u = d.user || d;
    const userId = u.userId ?? u.id ?? u.uniqueId ?? u.displayId;
    if (userId === undefined && !u.nickname) return null;
    return {
      userId: String(userId ?? u.nickname),
      uniqueId: u.uniqueId || u.displayId || '',
      nickname: u.nickname || u.nickName || u.uniqueId || '',
      avatar: u.profilePictureUrl || null,
    };
  };

  return function parse(msg) {
    const type = msg?.event;
    const d = msg?.data || {};
    const u = user(d);
    switch (type) {
      case 'chat':
        return u ? [{ type: 'chat', user: u, text: String(d.comment ?? '') }] : [];
      case 'gift': {
        if (!u) return [];
        const g = d.gift || {};
        const det = d.giftDetails || {};
        const ext = d.extendedGiftInfo || {};
        const giftType = d.giftType ?? g.type ?? det.giftType ?? ext.type;
        const diamonds = d.diamondCount ?? g.diamondCount ?? g.diamond_count ?? det.diamondCount ?? ext.diamond_count ?? 0;
        const count = d.repeatCount || 1;
        return [{
          type: 'gift', user: u,
          giftName: d.giftName || g.name || det.giftName || ext.name || `gift ${d.giftId ?? ''}`.trim(),
          count,
          streaking: giftType === 1 && !d.repeatEnd,
          coins: giftCoins(diamonds, count),
          giftImage: d.giftPictureUrl || g.image?.urlList?.[0] || null,
        }];
      }
      case 'like':
        return [{ type: 'like', user: u, count: d.likeCount || 0, total: d.totalLikeCount || 0 }];
      case 'follow':
        return u ? [{ type: 'follow', user: u }] : [];
      case 'share':
        return u ? [{ type: 'share', user: u }] : [];
      case 'social': {
        const kind = String(d.displayType || d.label || '');
        if (!u) return [];
        if (/follow/i.test(kind)) return [{ type: 'follow', user: u }];
        if (/share/i.test(kind)) return [{ type: 'share', user: u }];
        return [];
      }
      case 'member': {
        const out = u ? [{ type: 'join', user: u }] : [];
        if (d.memberCount) out.push({ type: 'viewers', count: d.memberCount });
        return out;
      }
      case 'roomUser':
        return d.viewerCount !== undefined ? [{ type: 'viewers', count: d.viewerCount }] : [];
      case 'linkMicBattle': {
        const users = d.battleUsers || [];
        if (users.length < 2) return [];
        const mine = users.find((x) => String(x.uniqueId || '').toLowerCase() === me) || users[0];
        const them = users.find((x) => x !== mine);
        battle = { mine: String(mine.userId), theirs: String(them.userId) };
        return [{ type: 'battleStart', battleId: String(d.battleId ?? Date.now()), opponent: them.nickname || them.uniqueId, durationSec: 300 }];
      }
      case 'linkMicArmies': {
        const armies = d.battleArmies || [];
        if (!battle || !armies.length) return [];
        const pts = (id) => {
          const a = armies.find((x) => String(x.hostUserId) === id);
          return a ? Number(a.points || 0) : undefined;
        };
        const myScore = pts(battle.mine);
        const theirScore = pts(battle.theirs);
        if (d.battleStatus === 2) {
          battle = null;
          return [{ type: 'battleEnd', myScore, theirScore }];
        }
        return [{ type: 'battleScore', myScore, theirScore }];
      }
      default:
        return [];
    }
  };
}
