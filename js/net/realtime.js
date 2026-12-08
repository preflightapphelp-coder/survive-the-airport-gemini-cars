// Meadowfield Zombies: same tiny client, its own topic (mfz) so rooms never clash with Meadowfield.
// Tiny Supabase Realtime (Phoenix channels) client: Broadcast only, no database, no library.
// Uses the public "publishable" key of the Supabase project (safe to ship in a web page).
const URL_ = 'wss://epduruzlydtkfvyoridg.supabase.co/realtime/v1/websocket';
const KEY = 'sb_publishable_Tl-MNuvdrUZmn6ALYCmLHg_9ajupEx_';

export class Channel {
  constructor(room, onMsg, onStatus) {
    this.topic = 'realtime:mfz:' + room;
    this.onMsg = onMsg; this.onStatus = onStatus || (() => {});
    this.ref = 0; this.joinRef = null; this.joined = false; this.closed = false;
    this.backoff = 1000; this.ws = null; this.hb = null;
    this.open();
  }
  open() {
    if (this.closed) return;
    this.status('connecting');
    let ws;
    try { ws = new WebSocket(`${URL_}?apikey=${encodeURIComponent(KEY)}&vsn=1.0.0`); }
    catch (e) { this.retry(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.joinRef = String(++this.ref);
      this.raw({ topic: this.topic, event: 'phx_join', ref: this.joinRef, join_ref: this.joinRef,
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } } });
      clearInterval(this.hb);
      this.hb = setInterval(() => this.raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) }), 25000);
    };
    ws.onmessage = (m) => {
      let d; try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d.topic !== this.topic) return;
      if (d.event === 'phx_reply' && d.ref === this.joinRef) {
        if (d.payload && d.payload.status === 'ok') { this.joined = true; this.backoff = 1000; this.status('joined'); }
        else { this.status('error'); try { ws.close(); } catch (e) { } }
      } else if (d.event === 'broadcast' && d.payload) {
        try { this.onMsg(d.payload.event, d.payload.payload || {}); } catch (e) { console.warn('co-op message failed', e); }
      } else if (d.event === 'phx_error' || d.event === 'phx_close') {
        try { ws.close(); } catch (e) { }
      }
    };
    ws.onclose = () => { if (this.ws !== ws) return; this.joined = false; clearInterval(this.hb); this.retry(); };
    ws.onerror = () => { };
  }
  retry() {
    if (this.closed) return;
    this.status('offline');
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.open(), this.backoff);
    this.backoff = Math.min(10000, this.backoff * 2);
  }
  // reconnect right away (e.g. when the app comes back to the foreground)
  kick() { if (this.closed) return; if (!this.ws || this.ws.readyState > 1) { clearTimeout(this.rt); this.backoff = 1000; this.open(); } }
  status(s) { this.state = s; this.onStatus(s); }
  raw(obj) { try { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(obj)); return true; } } catch (e) { } return false; }
  send(event, payload) {
    if (!this.joined) return false;
    return this.raw({ topic: this.topic, event: 'broadcast', ref: String(++this.ref), join_ref: this.joinRef, payload: { type: 'broadcast', event, payload } });
  }
  close() {
    this.closed = true; this.joined = false; clearInterval(this.hb); clearTimeout(this.rt);
    try { this.raw({ topic: this.topic, event: 'phx_leave', payload: {}, ref: String(++this.ref), join_ref: this.joinRef }); } catch (e) { }
    try { this.ws && this.ws.close(); } catch (e) { }
    this.ws = null;
  }
}

// gzip + base64 for big snapshots (falls back to plain JSON on old browsers)
export const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
export async function pack(obj, zip) {
  const json = JSON.stringify(obj);
  if (!zip || !canZip) return { j: json };
  const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const u8 = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { z: btoa(s) };
}
export async function unpack(p) {
  if (p.j) return JSON.parse(p.j);
  const bin = atob(p.z), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const txt = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(txt);
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRoom() {
  const a = new Uint32Array(5); (self.crypto || window.crypto).getRandomValues(a);
  return Array.from(a, (n) => ALPHA[n % ALPHA.length]).join('');
}
export function cleanRoom(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }
