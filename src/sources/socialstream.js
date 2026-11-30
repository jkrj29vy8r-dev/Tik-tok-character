// Sursa de evenimente prin Social Stream Ninja (SSN, gratuit: socialstream.ninja).
// Extensia SSN citește chatul, gifturile, follow-urile și intrările direct din pagina live-ului tău
// deschisă în Chrome și le trimite prin serverul lor de API: wss://io.socialstream.ninja/join/SESIUNE/4.
// În SSN trebuie pornite: „Enable remote API control of extension” și „Send chat messages to API server”.
import WebSocket from 'ws';

export const SSN_SERVER = 'wss://io.socialstream.ninja';

/** Acceptă ID-ul sesiunii sau un link întreg din SSN (…?session=ABC123) și păstrează doar ID-ul. */
export function cleanSession(raw) {
  const s = String(raw || '').trim();
  const fromUrl = s.match(/[?&]session=([^&#\s]+)/i);
  const id = (fromUrl ? fromUrl[1] : s).replace(/[^A-Za-z0-9_-]/g, '');
  return id.length >= 3 ? id : '';
}

export function startSocialStream({ session, server = SSN_SERVER, onEvent, onStatus = () => {}, log = console }) {
  const id = cleanSession(session);
  let ws = null;
  let stopped = false;
  let connected = false;
  let retry = 0;
  const parse = createSsnParser();

  function connect() {
    if (stopped) return;
    ws = new WebSocket(`${server}/join/${id}/4`);
    ws.on('open', () => {
      connected = true;
      retry = 0;
      onStatus({ connected: true });
      log.info('[ssn] conectat la Social Stream Ninja — aștept evenimentele din pagina live-ului deschisă în Chrome');
    });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      for (const e of parse(msg)) onEvent(e);
    });
    ws.on('error', (err) => { if (!connected) log.warn(`[ssn] ${err.message}`); });
    ws.on('close', () => {
      if (connected) log.warn('[ssn] deconectat — reîncerc...');
      connected = false;
      onStatus({ connected: false });
      if (stopped) return;
      retry += 1;
      setTimeout(connect, Math.min(30_000, 3000 * retry));
    });
  }

  connect();
  return {
    get connected() { return connected; },
    stop() { stopped = true; try { ws?.close(); } catch { /* ignorăm */ } },
  };
}

const stripHtml = (s) => String(s || '')
  .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, ' $1 ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, ' ')
  .trim();

/** Câte monede valorează un gift în SSN: „50 coins”, „50 💎” sau „3 gifts” (gift fără preț = 1 monedă). */
export function ssnCoins(data) {
  const label = String(data.hasDonation || '');
  const m = label.replace(/,/g, '').match(/([\d.]+)/);
  if (m) return Math.max(1, Math.round(Number(m[1])));
  const v = Number(data.donoValue);
  if (Number.isFinite(v) && v > 0) return Math.max(1, Math.round(v * 100));
  return Math.max(1, Number(data.meta?.tiktokGiftCount) || 1);
}

/** Numele giftului: din datele SSN sau din text („Sent Rose ×5”, „a trimis Trandafir ×5”). */
export function ssnGiftName(data) {
  if (data.meta?.giftName) return String(data.meta.giftName);
  const t = stripHtml(data.chatmessage)
    .replace(/[x×]\s*\d+\s*$/i, '')
    .replace(/^(sent|a trimis|trimis|envió|a envoyé|hat gesendet)\s+/i, '')
    .trim();
  return t.slice(0, 40) || 'Gift';
}

/** Transformă mesajele SSN în evenimentele Regizorului (doar cele de pe TikTok). */
export function createSsnParser() {
  return function parse(msg) {
    const d = msg && typeof msg === 'object' ? msg : null;
    if (!d || (d.type && d.type !== 'tiktok')) return [];
    const name = stripHtml(d.chatname);
    const user = name ? {
      userId: `ssn:${String(d.userid || name).toLowerCase()}`,
      uniqueId: String(d.userid || name),
      nickname: name,
      avatar: typeof d.chatimg === 'string' && /^https:\/\//.test(d.chatimg) ? d.chatimg : null,
    } : null;
    const ev = d.event;
    if (ev === 'gift' || (d.hasDonation && !ev)) {
      if (!user) return [];
      const count = Math.max(1, Number(d.meta?.tiktokGiftCount) || Number(String(stripHtml(d.chatmessage)).match(/[x×]\s*(\d+)/i)?.[1]) || 1);
      const giftName = ssnGiftName(d);
      // SSN retrimite același combo cu numărul crescut (×1, ×2, ×3…): regizorul așteaptă finalul.
      return [{
        type: 'gift', user, giftName, count,
        coins: ssnCoins(d),
        streaking: d.meta?.repeatEnd !== true,
        streakKey: d.meta?.tiktokGiftStreakId ? `ssn:${d.meta.tiktokGiftStreakId}` : undefined,
        giftImage: null,
      }];
    }
    if (ev === 'followed' || ev === 'follow') return user ? [{ type: 'follow', user }] : [];
    if (ev === 'joined' || ev === 'join') return user ? [{ type: 'join', user }] : [];
    if (ev === 'shared' || ev === 'share') return user ? [{ type: 'share', user }] : [];
    if (ev === 'liked' || ev === 'like') {
      // TikTok arată doar „X a apreciat LIVE-ul”, fără număr exact: socotim ~15 tap-uri.
      const n = Number(stripHtml(d.chatmessage).match(/(\d+)/)?.[1]);
      return [{ type: 'like', user, count: Number.isFinite(n) && n > 0 && n < 10000 ? n : 15 }];
    }
    if (!ev && user && d.chatmessage) return [{ type: 'chat', user, text: stripHtml(d.chatmessage) }];
    return [];
  };
}
