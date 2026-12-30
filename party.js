/* =====================================================================
   СЕТЕВАЯ КОМНАТА на 2–4 человека для режимов «на четверых» и «от первого лица».
   Игровой логики тут нет. Звезда: все подключаются к хозяину комнаты (PeerJS),
   он раздаёт остальным. Партию меняет тот, чья сейчас очередь («писатель»),
   и отсылает её целиком; за ботов пишет хозяин.

   Режим отдаёт «переходник»:
     get()          -> {s, fx} общая часть партии (или null — пока не отправлять)
     writer(s)      -> номер игрока (1..4), который сейчас меняет партию
     apply(msg, me) -> принять партию; me = {p, host, spec}
     start(n, opts, me) -> хозяин начинает партию на n человек
     drop(p)        -> игрок p пропал, заменить ботом
     leave()        -> выйти в меню
   ===================================================================== */
window.Party = (() => {
  'use strict';
  const PID = c => 'spg-party-' + c, CH = 3500, MAX = 4, SPECS = 8;
  const adapters = {};
  const T = Object.assign({ beat: 3000, silent: 20000, grace: 30000 }, window.PARTY_T || {});   // пульс связи, тишина, отсрочка до бота
  let beatT = 0, heard = 0;
  let peer = null, up = null, guests = [], me = null, mode = null, started = false, base = null, poll = 0, box = null, view = '', msg = '', code = '', n = 1;
  let opts = { duo: 'duo', shift: 0 };
  const tok = () => { let t = ''; try { t = sessionStorage.getItem('spgTok') || ''; if (!t) sessionStorage.setItem('spgTok', t = Math.random().toString(36).slice(2, 12)); } catch (e) {} return t || (tok.t = tok.t || Math.random().toString(36).slice(2, 12)); };
  const ad = () => adapters[mode];

  /* ---------- куски (PeerJS в режиме json не пропускает большие сообщения) ---------- */
  function send(c, obj) {
    if (!c || !c.open) return;
    const s = JSON.stringify(obj), k = Math.ceil(s.length / CH);
    try { for (let i = 0; i < k; i++) c.send({ i, k, b: s.slice(i * CH, (i + 1) * CH) }); } catch (e) { console.error('party send', e); }
  }
  function receiver(fn) {
    let parts = [];
    return d => {
      if (!d || typeof d.b !== 'string' || !(d.k > 0 && d.k < 200)) return;
      if (d.i === 0) parts = [];
      parts.push(d.b);
      if (parts.length < d.k) return;
      let o; try { o = JSON.parse(parts.join('')); } catch (e) { return; } finally { parts = []; }
      if (o.t === 'ping') return;
      try { fn(Net.clean(o)); } catch (e) { console.error('party', e); }   // всё чужое чистится от разметки
    };
  }
  const toGuests = (obj, except) => { for (const g of guests) if (g !== except && g.on) send(g.c, obj); };

  /* ---------- синхронизация ---------- */
  function snapshot() { const g = ad() && ad().get(); return g ? { t: 'state', mode, s: g.s, fx: g.fx || [] } : null; }
  function push() {                                            // отправить свою партию прямо сейчас
    const m = snapshot(); if (!m) return;
    base = JSON.stringify(m.s);
    if (me.host) toGuests(m); else send(up, m);
  }
  function tick() {
    if (!me || !started || me.spec) return;
    const m = snapshot(); if (!m) return;
    const j = JSON.stringify(m.s); if (j === base) return;
    if (base === null ? me.host : ad().writer(JSON.parse(base)) === me.p) push();
  }
  function accept(m) {
    base = JSON.stringify(m.s);                               // всё, что режим изменит сам при приёме, уйдёт следующей отправкой
    ad().apply(m, me);
  }

  /* ---------- соединение ---------- */
  function start(id) {
    return new Promise(res => {
      let done = false; const fin = r => { if (!done) { done = true; clearTimeout(t); res(r); } };
      const t = setTimeout(() => fin('timeout'), 12000);
      try { peer = id ? new Peer(id, window.PEER_OPTS || {}) : new Peer(window.PEER_OPTS || {}); } catch (e) { fin('blocked'); return; }
      peer.on('open', () => fin(''));
      peer.on('error', e => { const type = (e && e.type) || 'peer'; fin(type); if (type === 'peer-unavailable' && me && !started) { quit(); say('Комната с таким кодом не найдена.'); } });
      peer.on('disconnected', () => { try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) {} });
    });
  }
  const WHY = e => e === 'blocked' ? 'Тут сеть закрыта. Открой игру на своём сайте (GitHub Pages).' : 'Не получилось подключиться (' + e + '). Проверь интернет и попробуй ещё раз.';
  function quit() {
    const p = peer; peer = null; up = null; guests = []; me = null; started = false; base = null; n = 1; code = '';
    clearInterval(poll); clearInterval(beatT); try { if (p) p.destroy(); } catch (e) {}
  }
  const usable = () => typeof Peer !== 'undefined' && typeof RTCPeerConnection !== 'undefined';

  async function host() {
    if (!usable()) return say('Этот браузер не умеет соединяться напрямую.');
    quit(); say('Создаю комнату…');
    const c = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
    const err = await start(PID(c)); if (err) { quit(); return say(WHY(err)); }
    code = c; me = { p: 1, host: true, spec: false }; poll = setInterval(tick, 250); beatT = setInterval(beat, T.beat);
    peer.on('connection', join);
    view = 'room'; say('');
  }
  function join(conn) {
    const t = String((conn.metadata && conn.metadata.tok) || conn.peer);
    let g = guests.find(x => x.tok === t);
    if (g) { const old = g.c; g.c = conn; clearTimeout(g.gone); try { old.close(); } catch (e) {} }
    else {
      const seats = guests.filter(x => !x.spec).length;
      const spec = started || seats >= MAX - 1;
      if (spec && guests.filter(x => x.spec).length >= SPECS) { conn.on('open', () => conn.close()); return; }
      g = { c: conn, tok: t, spec, p: 0 }; guests.push(g);
    }
    const rx = receiver(m => {
      if (m.t === 'pause') { if (g.c === conn && !g.spec && started && m.d) { toGuests(m, g); Pause.remote(m.d); } return; }
      if (g.c === conn && !g.spec && started && m.t === 'ev' && m.d && ad().event) { m.d.p = g.p; toGuests(m, g); ad().event(m.d); return; }   // просьбы вне очереди (призрак)
      if (g.c !== conn || g.spec || !started || m.t !== 'state' || m.mode !== mode || !base) return;   // зрителей не слушаем
      if (ad().writer(JSON.parse(base)) !== g.p) return;                  // не его очередь
      toGuests(m, g); accept(m);
    });
    conn.on('open', () => {
      if (g.c !== conn) return;
      g.on = true; g.seen = Date.now(); lobby();
      if (started && g.undo) { g.undo(); g.undo = null; push(); say('Игрок ' + g.p + ' вернулся.', true); }
      if (started) { const m = snapshot(); send(conn, { t: 'seat', p: g.p, spec: g.spec, mode }); if (m) send(conn, m); if (Pause.state().on) send(conn, { t: 'pause', mode, d: { on: true, p: me.p } }); }
    });
    g.seen = Date.now();
    conn.on('data', d => { g.seen = Date.now(); rx(d); });
    conn.on('close', () => lost(g, conn));
  }
  function lost(g, conn) {
      if (g.c !== conn || !me || !g.on) return;
      g.on = false;
      if (!started) { guests = guests.filter(x => x !== g); return lobby(); }
      if (g.spec) { guests = guests.filter(x => x !== g); return; }
      say('Игрок ' + g.p + ' отключился. Ждём полминуты, потом вместо него бот.', true);
      g.gone = setTimeout(() => { if (me && !g.on) { g.undo = ad().drop(g.p); push(); say('Вместо игрока ' + g.p + ' теперь бот.', true); } }, T.grace);
  }
  function beat() {                                             // раз в несколько секунд: «я здесь», и проверка, что там тоже живы
    if (!me) return;
    if (me.host) for (const g of guests.slice()) {
      if (!g.on) continue;
      send(g.c, { t: 'ping' });
      if (Date.now() - g.seen > T.silent) { const c = g.c; lost(g, c); try { c.close(); } catch (e) {} }
    } else if (up && up.open) {
      send(up, { t: 'ping' });
      if (Date.now() - heard > T.silent) down();
    }
  }
  function down() {                                             // хозяин пропал
    const was = started, m = mode;
    if (was) { ad().leave(); quit(); open(m); } else { quit(); view = ''; }
    say('Связь с комнатой пропала. Войди по тому же коду ещё раз.');
  }
  function lobby() {                                           // раздать номера и состав комнаты
    if (!me || !me.host) return;
    if (!started) { let k = 2; for (const g of guests) if (!g.spec) g.p = k++; n = k - 1; for (const g of guests) if (g.on) send(g.c, { t: 'lobby', p: g.p, n, spec: g.spec, mode }); }
    paint();
  }
  async function enter(c) {
    if (!/^\d{6}$/.test(c)) return say('Код — это 6 цифр.');
    if (!usable()) return say('Этот браузер не умеет соединяться напрямую.');
    quit(); say('Вхожу…');
    const err = await start(null); if (err) { quit(); return say(WHY(err)); }
    me = { p: 0, host: false, spec: false }; code = c; poll = setInterval(tick, 250); heard = Date.now(); beatT = setInterval(beat, T.beat);
    up = peer.connect(PID(c), { reliable: true, serialization: 'json', metadata: { tok: tok() } });
    const conn = up;
    const rx = receiver(m => {
      if (up !== conn) return;
      if (!adapters[m.mode]) return;
      mode = m.mode;
      if (m.t === 'lobby') { me.p = m.p; me.spec = m.spec; n = m.n; view = 'room'; say(''); }
      else if (m.t === 'pause') Pause.remote(m.d);
      else if (m.t === 'ev') { if (started && ad().event) ad().event(m.d); }
      else if (m.t === 'seat') { me.p = m.p; me.spec = m.spec; }
      else if (m.t === 'state' && me.p + (me.spec ? 1 : 0) > 0) { if (!started) { started = true; close(); } accept(m); }
    });
    conn.on('data', d => { heard = Date.now(); rx(d); });
    conn.on('open', () => { heard = Date.now(); });
    conn.on('close', () => { if (up === conn) down(); });
    setTimeout(() => { if (up === conn && !conn.open && !started) { quit(); say('Не получается соединить устройства. Нужен посредник: смотри README, раздел про turn.js.'); view = ''; paint(); } }, 20000);
  }
  function begin() {
    if (!me || !me.host || n < 2) return;
    started = true; base = null; close();
    for (const g of guests) send(g.c, { t: 'seat', p: g.p, spec: g.spec, mode });
    ad().start(n, opts, me);
    push();
  }
  function sendPause(d) { if (!me || !started) return; const m = { t: 'pause', mode, d }; if (me.host) toGuests(m); else send(up, m); }
  function sendEvent(d) { if (!me || !started || me.spec) return; d.p = me.p; const m = { t: 'ev', mode, d }; if (me.host) toGuests(m); else send(up, m); }
  function restart() { if (me && me.host && started) { n = Math.max(2, n); ad().start(n, opts, me); push(); } }
  function leave() { quit(); if (ad()) ad().leave(); }

  /* ---------- окно комнаты ---------- */
  function say(t, quiet) {
    msg = t;
    if (quiet && started) { const e = document.createElement('div'); e.className = 'ptyt'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 3500); return; }
    paint();
  }
  function open(m) {
    if (!started) mode = m;
    if (!box) {
      box = document.createElement('div'); box.id = 'party'; document.body.appendChild(box);
      box.addEventListener('click', e => {
        const a = e.target.closest('[data-n]'); if (!a) return;
        const k = a.dataset.n;
        if (k === 'host') host();
        else if (k === 'join') enter(box.querySelector('#ptyCode').value.trim());
        else if (k === 'go') begin();
        else if (k === 'duo' || k === 'ffa') { opts.duo = k; paint(); }
        else if (k === 'shift') { opts.shift++; paint(); }
        else if (k === 'x') { quit(); view = ''; msg = ''; close(); if (ad()) ad().back(); }
      });
      box.addEventListener('keydown', e => e.stopPropagation());
    }
    box.classList.add('on'); paint(); Net.relayCheck.then(paint);
  }
  function close() { if (box) box.classList.remove('on'); }
  function paint() {
    if (!box || !box.classList.contains('on')) return;
    const b = (k, label, cls, off) => '<button class="btn ' + (cls || '') + '" data-n="' + k + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
    let h = '<h3>' + (mode === 'fp' ? '🌐 От первого лица по сети' : '🌐 На четверых по сети') + '</h3>';
    if (view !== 'room' || !me) h += '<p>Каждый играет со своего телефона.</p>' + b('host', 'Создать комнату') + '<div class="ptyrow"><input id="ptyCode" maxlength="6" inputmode="numeric" placeholder="6 цифр" autocomplete="off">' + b('join', 'Войти', 'ghost') + '</div>';
    else {
      if (me.host) h += '<p>Скажи друзьям код:</p><div class="ptycode">' + code + '</div>';
      const seats = mode === 'fp' && ad().roles ? ad().roles(n, opts) : null;
      h += '<div class="ptylist">' + Array.from({ length: n }, (_, i) => '<div>Игрок ' + (i + 1) + (i + 1 === me.p && !me.spec ? ' (ты)' : '') + (me.host && seats && seats[i] ? '<small>' + seats[i] + '</small>' : '') + '</div>').join('') + '</div>';
      if (me.spec) h += '<p>Мест нет — ты будешь смотреть.</p>';
      if (me.host) {
        if (mode === 'fp') h += '<div class="ptyrow">' + b('duo', 'Король + Исполнитель', opts.duo === 'duo' ? '' : 'ghost') + b('ffa', 'Каждый за себя', opts.duo === 'ffa' ? '' : 'ghost') + '</div>' + (opts.duo === 'duo' && n > 1 ? b('shift', '🔀 Поменять роли', 'ghost') : '');
        h += n < 2 ? '<p>Ждём хотя бы одного друга…</p>' : '';
        h += b('go', 'НАЧАТЬ · людей: ' + n, '', n < 2) + '<p class="ptyhint">Свободные стороны займут боты. Не закрывай игру: она идёт через твой телефон.</p>';
      } else h += '<p>Ждём, пока хозяин комнаты начнёт…</p>';
    }
    const typed = box.querySelector('#ptyCode') ? box.querySelector('#ptyCode').value : '';
    box.innerHTML = '<div>' + h + (msg ? '<p class="ptymsg">' + msg + '</p>' : '') + '<p class="ptyhint">' + Net.relayNote() + '</p>' + b('x', 'Назад', 'ghost') + '</div>';
    if (typed && box.querySelector('#ptyCode')) box.querySelector('#ptyCode').value = typed;
  }
  return { register: (m, a) => { adapters[m] = a; }, open, leave, restart, active: () => !!me && started, sendPause, sendEvent };
})();
