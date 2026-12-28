/* =====================================================================
   ОНЛАЙН: транспорт (комнаты платформы, capability «room»). Игровой логики здесь нет — она в app.js.
   Работает только на странице-артефакте (в локальном zip window.claude нет — тогда Net.available() даёт false).

   Net.available()            -> Promise<bool>
   Net.open(code)             -> Promise<{ok, err}>   войти в комнату «chess-<code>»
   Net.on(type, fn)           -> fn(data)             получатель сообщений типа type (и служебные _err, _peers)
   Net.send(type, data)       -> маленькое сообщение (до ~3,5 КБ)
   Net.sendBig(type, obj)     -> большое (сжимается gzip, режется на куски, досылается, пока не придёт подтверждение)
   Net.close()
   Все исходящие идут строго по очереди, входящие обрабатываются строго по очереди.
   ===================================================================== */
(function () {
  'use strict';
  const CH = 3000;
  let room = null, offs = [], handlers = {}, sid = Math.random().toString(36).slice(2, 8), seq = 0;
  let txChain = Promise.resolve(), rxChain = Promise.resolve(), resendT = null; const pend = new Map();
  const asm = {}, done = new Set();

  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function pack(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) {
      const cs = new CompressionStream('gzip'), w = cs.writable.getWriter(); w.write(raw); w.close();
      return 'z' + b64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
    }
    return 'j' + b64(raw);
  }
  async function unpack(str) {
    const u = unb64(str.slice(1));
    if (str[0] === 'z') {
      const ds = new DecompressionStream('gzip'), w = ds.writable.getWriter(); w.write(u); w.close();
      return JSON.parse(new TextDecoder().decode(new Uint8Array(await new Response(ds.readable).arrayBuffer())));
    }
    return JSON.parse(new TextDecoder().decode(u));
  }
  /* всё, что пришло от соперника, чистится: текст не может стать разметкой или кодом на нашей странице */
  const BAD = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': '’' };
  const clean = (v, deep) => {
    deep = deep || 0;
    if (typeof v === 'string') return v.replace(/[<>"'`]/g, ch => BAD[ch]);
    if (!v || typeof v !== 'object' || deep > 12) return deep > 12 ? null : v;
    if (Array.isArray(v)) return v.map(x => clean(x, deep + 1));
    const o = {};
    for (const k of Object.keys(v)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[clean(k)] = clean(v[k], deep + 1);
    return o;
  };
  const fire = (t, d) => { try { if (Object.prototype.hasOwnProperty.call(handlers, t)) handlers[t](t[0] === '_' ? d : clean(d)); } catch (e) { console.error('Net handler', t, e); } };
  /* ---- второй транспорт: прямое соединение (WebRTC) без аккаунтов. Обмен «кодами» вручную (через мессенджер) ---- */
  let pc = null, dc = null, rtcOpen = false;
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun1.l.google.com:19302' }] };
  /* свой посредник из turn.js: без него устройства из разных сетей часто не соединяются */
  const tc = window.TURN_SERVER || {}, host = String(tc.server || '').trim().replace(/^turns?:/, '');
  let relay = null;
  if (host && tc.username && tc.password) {
    relay = { urls: ['turn:' + host, 'turn:' + host + '?transport=tcp'], username: String(tc.username).trim(), credential: String(tc.password).trim() };
    ICE.iceServers.push(relay);
  }
  // серверы-посредники, вшитые в PeerJS, больше не работают — даём свой список
  if (!window.PEER_OPTS) window.PEER_OPTS = { config: { iceServers: ICE.iceServers, sdpSemantics: 'unified-plan' } };
  const NOTE = { none: 'Посредник не настроен (turn.js): из разных домов может не соединиться.', ok: 'Посредник работает ✅', bad: 'Посредник не отвечает ❌ Проверь turn.js.', wait: 'Проверяю посредника…' };
  let relayState = relay ? 'wait' : 'none';
  const relayNote = () => NOTE[relayState];
  const relayCheck = new Promise(res => {
    if (!relay || typeof RTCPeerConnection === 'undefined') return res(relayState);
    let t = null, test = null;
    const fin = s => { if (relayState !== 'wait') return; relayState = s; clearTimeout(t); try { test.close(); } catch (e) {} res(s); };
    try {
      test = new RTCPeerConnection({ iceServers: [relay], iceTransportPolicy: 'relay' });
      test.onicecandidate = e => { if (e.candidate && / typ relay/.test(e.candidate.candidate)) fin('ok'); };
      test.createDataChannel('x'); test.createOffer().then(o => test.setLocalDescription(o)).catch(() => fin('bad'));
      t = setTimeout(() => fin('bad'), 10000);
    } catch (e) { fin('bad'); }
  });
  function rtcInit() {
    rtcClose();
    pc = new RTCPeerConnection(ICE);
    pc.onconnectionstatechange = () => { const st = pc && pc.connectionState; if ((st === 'failed' || st === 'closed' || st === 'disconnected') && rtcOpen) { rtcOpen = false; fire('_peers', 1); } if (st === 'failed') fire('_rtcfail', {}); };
  }
  function rtcWire(ch) {
    dc = ch;
    ch.onopen = () => { rtcOpen = true; fire('_peers', 2); fire('_rtcopen', {}); };
    ch.onclose = () => { if (rtcOpen) { rtcOpen = false; fire('_peers', 1); } };
    ch.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch (er) { return; } onMsg({ data: d }); };
  }
  function rtcClose() { rtcOpen = false; try { if (dc) dc.close(); } catch (e) {} try { if (pc) pc.close(); } catch (e) {} pc = null; dc = null; }
  const gathered = () => new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 4500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc && pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
  const rtcAvailable = () => typeof RTCPeerConnection !== 'undefined';
  async function rtcHost() {                       // -> код приглашения
    rtcInit(); rtcWire(pc.createDataChannel('g'));
    await pc.setLocalDescription(await pc.createOffer()); await gathered();
    return pack({ type: 'offer', sdp: pc.localDescription.sdp });
  }
  async function rtcAccept(code) {                  // хост вставляет ответ друга
    const d = await unpack(String(code).replace(/\s+/g, ''));
    await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
  }
  async function rtcJoin(code) {                    // гость вставляет приглашение -> код ответа
    const d = await unpack(String(code).replace(/\s+/g, ''));
    rtcInit(); pc.ondatachannel = e => rtcWire(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
    await pc.setLocalDescription(await pc.createAnswer()); await gathered();
    return pack({ type: 'answer', sdp: pc.localDescription.sdp });
  }
  /* ---- третий транспорт: короткий код комнаты (PeerJS). Для своего сайта, например GitHub Pages ---- */
  let peer = null, conn = null, lastRx = 0, playerTok = null;
  const viewers = new Set(), vSent = new Map();
  const myTok = () => { let t = ''; try { t = sessionStorage.getItem('spgTok') || ''; if (!t) sessionStorage.setItem('spgTok', t = Math.random().toString(36).slice(2, 12)); } catch (e) {} return t || (myTok.t = myTok.t || Math.random().toString(36).slice(2, 12)); };
  /* картинка партии для зрителей: каждому отправляется, только если что-то изменилось */
  let vBusy = false;
  async function sendViewers(obj) {
    if (!viewers.size || vBusy) return;
    vBusy = true;
    try {
      const json = JSON.stringify(obj), s = await pack(obj), id = 'v' + (++seq), n = Math.ceil(s.length / CH) || 1;
      for (const c of viewers) {
        if (!c.open || vSent.get(c) === json) continue;
        for (let i = 0; i < n; i++) c.send({ t: '_c', id, i, n, ty: 'view', b: s.slice(i * CH, (i + 1) * CH) });
        vSent.set(c, json);
      }
    } catch (e) { console.error('viewers', e); }
    vBusy = false;
  }
  const PID = code => 'spg-chess-' + code;
  const peerAvailable = () => typeof Peer !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
  function peerWire(c) {
    if (conn && conn !== c) { const old = conn; conn = null; try { old.close(); } catch (e) {} }
    conn = c;
    c.on('open', () => { if (conn !== c) return; fire('_peers', 2); fire('_peeropen', {}); });
    c.on('data', d => { if (conn === c) { lastRx = Date.now(); onMsg({ data: d }); } });
    c.on('close', () => { if (conn === c) { conn = null; fire('_peers', 1); } });
  }
  function peerStart(id) {                          // -> Promise<{ok, err}>
    return new Promise(res => {
      let done = false; const fin = r => { if (!done) { done = true; clearTimeout(t); res(r); } };
      const t = setTimeout(() => fin({ ok: false, err: 'timeout' }), 12000);
      try { peer = id ? new Peer(id, window.PEER_OPTS || {}) : new Peer(window.PEER_OPTS || {}); }
      catch (e) { fin({ ok: false, err: 'blocked' }); return; }
      peer.on('open', () => fin({ ok: true }));
      peer.on('error', e => { fin({ ok: false, err: (e && e.type) || 'peer' }); fire('_peererr', { type: e && e.type }); });
      peer.on('disconnected', () => { try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) {} });
    });
  }
  async function peerHost(code) {
    close(); const r = await peerStart(PID(code)); if (!r.ok) return r;
    peer.on('connection', c => {
      const tok = String((c.metadata && c.metadata.tok) || c.peer);
      // игрок — первый, кто зашёл (или он же после обновления страницы, или замена тому, кто минуту молчит); остальные — зрители
      if (!playerTok || tok === playerTok || Date.now() - lastRx > 60000) { playerTok = tok; lastRx = Date.now(); peerWire(c); return; }
      if (viewers.size >= 8) { c.on('open', () => c.close()); return; }
      viewers.add(c);
      c.on('close', () => { viewers.delete(c); vSent.delete(c); });   // от зрителей ничего не принимаем
    });
    return r;
  }
  async function peerJoin(code) {
    close(); const r = await peerStart(null); if (!r.ok) return r;
    peerWire(peer.connect(PID(code), { reliable: true, serialization: 'json', metadata: { tok: myTok() } }));
    return r;
  }
  function peerClose() { const c = conn, p = peer; conn = null; peer = null; playerTok = null; viewers.clear(); vSent.clear(); try { if (c) c.close(); } catch (e) {} try { if (p) p.destroy(); } catch (e) {} }
  const emitRaw = msg => {
    if (conn && conn.open) { try { conn.send(msg); } catch (e) { fire('_err', { code: 'peer_send' }); } return Promise.resolve(); }
    if (rtcOpen && dc && dc.readyState === 'open') { try { dc.send(JSON.stringify(msg)); } catch (e) { fire('_err', { code: 'rtc_send' }); } return Promise.resolve(); }
    if (!room) return Promise.resolve();
    return room.emit('g', msg).catch(e => { fire('_err', { code: (e && e.code) || 'emit', message: (e && e.message) || '' }); });
  };

  async function available() {
    try {
      if (typeof claude === 'undefined' || !claude || !claude.use) return false;
      const r = await Promise.race([claude.use('room'), new Promise(res => setTimeout(() => res(null), 8000))]);
      return !!r;
    } catch (e) { return false; }
  }
  async function open(code) {
    close();
    let lobby; try { lobby = await claude.use('room'); } catch (e) { lobby = null; }
    if (!lobby) return { ok: false, err: 'unavailable' };
    try { room = await lobby.join('chess-' + String(code).toLowerCase()); } catch (e) { return { ok: false, err: (e && e.code) || 'join' }; }
    offs.push(room.on('g', onMsg, e => fire('_err', e || {})));
    offs.push(room.onPeers(ch => fire('_peers', ch.peers.length)));
    return { ok: true };
  }
  function close() {
    rtcClose(); peerClose();
    for (const f of offs) try { f(); } catch (e) {} offs = [];
    if (room) { try { room.leave(); } catch (e) {} room = null; }
    pend.clear(); clearInterval(resendT); resendT = null; txChain = Promise.resolve(); rxChain = Promise.resolve();
    for (const k in asm) delete asm[k];
  }
  const peers = () => (rtcOpen || (conn && conn.open) ? 2 : room ? room.peers().length : 0);

  function onMsg(msg) {
    if (!msg || msg.isMe) return;
    const d = msg.data; if (!d || typeof d !== 'object') return;
    if (d.t === '_c') {                                   // кусок большого сообщения
      const a = asm[d.id] || (asm[d.id] = { n: d.n, ty: d.ty, parts: [], got: 0 });
      if (a.parts[d.i] == null) { a.parts[d.i] = String(d.b); a.got++; }
      if (a.got === a.n) {
        delete asm[d.id];
        const again = done.has(d.id); done.add(d.id);
        rxChain = rxChain.then(async () => {
          if (!again) { let obj; try { obj = await unpack(a.parts.join('')); } catch (e) { console.error('unpack', e); return; } fire(a.ty, obj); }
          emitRaw({ t: '_ack', id: d.id });
        });
      }
    } else if (d.t === '_ack') {
      pend.delete(d.id); if (!pend.size) { clearInterval(resendT); resendT = null; }
    } else if (typeof d.t === 'string') {
      rxChain = rxChain.then(() => fire(d.t, d.d));
    }
  }
  function send(type, data) { txChain = txChain.then(() => emitRaw({ t: type, d: data })); return txChain; }
  function sendBig(type, obj) {
    txChain = txChain.then(async () => {
      const s = await pack(obj), id = sid + (++seq), n = Math.ceil(s.length / CH) || 1, chunks = [];
      for (let i = 0; i < n; i++) chunks.push({ t: '_c', id, i, n, ty: type, b: s.slice(i * CH, (i + 1) * CH) });
      pend.set(id, { chunks, tries: 0 });
      for (const c of chunks) await emitRaw(c);
      clearInterval(resendT);
      resendT = setInterval(() => {                       // сообщения могут теряться: досылаем, пока не придёт подтверждение
        for (const [k, p] of pend) if (++p.tries > 8) pend.delete(k);
        if (!pend.size) { clearInterval(resendT); resendT = null; return; }
        txChain = txChain.then(async () => { for (const p of pend.values()) for (const c of p.chunks) await emitRaw(c); });
      }, 1500);
    });
    return txChain;
  }
  window.Net = { relayNote, relayCheck, clean, peerAvailable, peerHost, peerJoin, sendViewers, viewerCount: () => viewers.size, rtcAvailable, rtcHost, rtcAccept, rtcJoin, available, open, close, send, sendBig, peers, on(t, fn) { handlers[t] = fn; }, off(t) { delete handlers[t]; } };
})();
