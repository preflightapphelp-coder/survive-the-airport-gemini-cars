// Co-op transport. Online rooms use the Supabase Realtime broadcast client from Meadowfield (its own "mfz" topic);
// "same computer" rooms use a BroadcastChannel between browser tabs (handy for testing and LAN-less couch play on one PC).
// The protocol is host-authoritative: the host runs the World and sends snapshots; guests send their own movement,
// shots, buys and picks. Messages:
//   guest -> host : hello {id,name,av} · in {id,x,z,y,yaw,w,sp,ads,ph,mv,use} · shot {id,o,d,w} · melee {id,yaw} ·
//                   nade {id,o,v} · buy {id,what} · pick {id,key} · bye {id}
//   host  -> all  : welcome {to} · full {to} · deny {to,why} · snap {s, ev} · bye {}
import { Channel, makeRoom, cleanRoom } from '../net/realtime.js';

class LocalChan {
  constructor(room, onMsg, onStatus) {
    this.bc = new BroadcastChannel('mfz:' + room); this.onMsg = onMsg; this.state = 'joined'; this.joined = true;
    this.bc.onmessage = (e) => { const d = e.data; if (d && d.ev) { try { onMsg(d.ev, d.p); } catch (err) { console.warn('co-op message failed', err); } } };
    setTimeout(() => onStatus && onStatus('joined'), 0);
  }
  send(ev, p) { try { this.bc.postMessage({ ev, p }); return true; } catch (e) { return false; } }
  kick() { }
  close() { try { this.bc.close(); } catch (e) { } this.joined = false; }
}
export function openChannel(room, local, onMsg, onStatus) {
  return local ? new LocalChan(room, onMsg, onStatus) : new Channel(room, onMsg, onStatus);
}
export { makeRoom, cleanRoom };
