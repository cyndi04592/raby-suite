/* RiDEA 多人同時編輯的中繼（Cloudflare Workers + Durable Objects，免費方案可用）
   一份文件一個房間。中繼只負責：排順序、轉送、暫存。內容在瀏覽器裡就加密好了，鑰匙只在分享連結 # 後面，不會送到這裡，所以這裡看不到內容。
   第一個位元組是種類：
   0 改動  進：[0][內容]                       出：[0][序號 u32][誰 u32][內容]（送的人自己也會收到，當作確認）
   1 游標  進：[1][內容]                       出：[1][誰 u32][內容]，不存
   2 整份  進：[2][到第幾號 u32][檔案代號 16][後面接還要留的檔案代號…]，之前的改動就可以丟掉
   3 檔案  進出：[3][代號 16][第幾塊 u16][共幾塊 u16][內容]
   4 要檔案 進：[4][代號 16]                   出：好幾個 3；沒有的話 [5][代號 16]
   文字訊息：連上時的 {hi,you,seq,snap,peers}、{ready}、{join}、{leave}、{full}、{have}、{snap}（剛存好整份） */
const OK = /^https:\/\/(studio\.rabyai\.com|cyndi04592\.github\.io)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAXMSG = 900 * 1024, MAXROOM = 80 * 1024 * 1024, MAXPEER = 30, DAYS = 14;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = /^\/r\/([A-Za-z0-9_-]{20,40})$/.exec(u.pathname);
    if (!m) return new Response('RiDEA relay', { status: u.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    if (!OK.test(req.headers.get('Origin') || '')) return new Response('origin', { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  }
};

const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

export class Room {
  constructor(ctx) {
    this.ctx = ctx; this.sql = ctx.storage.sql; this.init();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  init() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ops(seq INTEGER PRIMARY KEY, who INTEGER, d BLOB);
      CREATE TABLE IF NOT EXISTS files(h TEXT, i INTEGER, n INTEGER, t INTEGER, d BLOB, PRIMARY KEY(h,i));
      CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);`);
  }
  get(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k=?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  set(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta VALUES(?,?)', k, JSON.stringify(v)); }
  peers() { return this.ctx.getWebSockets().filter(w => w.readyState === 1); }
  all(d, no) { for (const w of this.peers()) if (w !== no) try { w.send(d); } catch (e) { } }
  async fetch(req) {
    const u = new URL(req.url), P = this.peers();
    const [a, b] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(b);
    if (P.length >= MAXPEER) { b.send(JSON.stringify({ full: 'peers' })); b.close(4001, 'full'); return new Response(null, { status: 101, webSocket: a }); }
    const id = (this.get('id') || 0) + 1; this.set('id', id); b.serializeAttachment({ id });
    const seq = this.get('seq') || 0, snap = this.get('snap'), since = u.searchParams.has('since') ? +u.searchParams.get('since') : -1;
    /* 斷線重連：還接得上就只補少的，接不上才整份重來 */
    const cont = since >= (snap ? snap.seq : 0) && since <= seq;
    b.send(JSON.stringify({ hi: 1, you: id, seq, snap, cont, peers: P.map(w => (w.deserializeAttachment() || {}).id) }));
    for (const r of this.sql.exec('SELECT seq,who,d FROM ops WHERE seq>? ORDER BY seq', cont ? since : snap ? snap.seq : 0)) b.send(this.op(r.seq, r.who, new Uint8Array(r.d)));
    b.send(JSON.stringify({ ready: 1 }));
    this.all(JSON.stringify({ join: id }), b);
    await this.ctx.storage.setAlarm(Date.now() + DAYS * 864e5);
    return new Response(null, { status: 101, webSocket: a });
  }
  op(seq, who, d) { const o = new Uint8Array(9 + d.length), v = new DataView(o.buffer); o[0] = 0; v.setUint32(1, seq); v.setUint32(5, who); o.set(d, 9); return o; }
  async webSocketMessage(ws, m) {
    if (typeof m === 'string') return;
    const b = new Uint8Array(m), who = (ws.deserializeAttachment() || {}).id; if (!who || !b.length) return;
    if (b.length > MAXMSG) return ws.close(4002, 'big');
    if (b[0] === 0) {
      if (this.size() > MAXROOM) return ws.send(JSON.stringify({ full: 'room' }));
      const seq = (this.get('seq') || 0) + 1, d = b.slice(1); this.set('seq', seq); this.sql.exec('INSERT INTO ops VALUES(?,?,?)', seq, who, d); this.all(this.op(seq, who, d));
    } else if (b[0] === 1) {
      const o = new Uint8Array(4 + b.length); o[0] = 1; new DataView(o.buffer).setUint32(1, who); o.set(b.slice(1), 5); this.all(o, ws);
    } else if (b[0] === 2) {
      const v = new DataView(b.buffer, b.byteOffset), to = v.getUint32(1), h = hex(b.slice(5, 21)), old = this.get('snap'), keep = new Set([h]);
      if (old && old.seq >= to || to > (this.get('seq') || 0) || !this.whole(h)) return;
      for (let i = 21; i + 16 <= b.length; i += 16) keep.add(hex(b.slice(i, i + 16)));
      this.set('snap', { seq: to, h }); this.sql.exec('DELETE FROM ops WHERE seq<=?', to); this.all(JSON.stringify({ snap: { seq: to, h } }));
      /* 沒用到的檔案：放超過十分鐘才刪（可能是別人剛傳、改動還沒到） */
      for (const r of this.sql.exec('SELECT DISTINCT h FROM files WHERE t<?', Date.now() - 6e5).toArray()) if (!keep.has(r.h)) this.sql.exec('DELETE FROM files WHERE h=?', r.h);
    } else if (b[0] === 3) {
      if (this.size() > MAXROOM) return ws.send(JSON.stringify({ full: 'room' }));
      const v = new DataView(b.buffer, b.byteOffset), h = hex(b.slice(1, 17));
      this.sql.exec('INSERT OR IGNORE INTO files VALUES(?,?,?,?,?)', h, v.getUint16(17), v.getUint16(19), Date.now(), b.slice(21));
      if (this.whole(h)) ws.send(JSON.stringify({ have: h }));
    } else if (b[0] === 4) {
      const h = hex(b.slice(1, 17));
      if (!this.whole(h)) { const o = new Uint8Array(17); o[0] = 5; o.set(b.slice(1, 17), 1); return ws.send(o); }
      for (const r of this.sql.exec('SELECT i,n,d FROM files WHERE h=? ORDER BY i', h)) { const d = new Uint8Array(r.d), o = new Uint8Array(21 + d.length), v = new DataView(o.buffer); o[0] = 3; o.set(b.slice(1, 17), 1); v.setUint16(17, r.i); v.setUint16(19, r.n); o.set(d, 21); ws.send(o); }
    }
  }
  size() { return this.sql.databaseSize; }
  whole(h) { const r = this.sql.exec('SELECT COUNT(*) c, MAX(n) n FROM files WHERE h=?', h).toArray()[0]; return !!r.c && r.c === r.n; }
  webSocketClose(ws) { const a = ws.deserializeAttachment(); try { ws.close(); } catch (e) { } if (a) this.all(JSON.stringify({ leave: a.id }), ws); }
  webSocketError(ws) { this.webSocketClose(ws); }
  /* 兩週沒有人打開就整間清掉（大家自己電腦裡的那份還在） */
  async alarm() { if (this.peers().length) return this.ctx.storage.setAlarm(Date.now() + DAYS * 864e5); await this.ctx.storage.deleteAll(); this.init(); }
}
