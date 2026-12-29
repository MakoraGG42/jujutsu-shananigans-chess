'use strict';
(function () {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const $ = s => document.querySelector(s);
  const PNG = 'png/';                                   // папка с картинками
  const pimg = p => PNG + (p > 0 ? 'w' : 'b') + 'PNBRQK'[Math.abs(p) - 1] + '.png';   // wP.png, bN.png ...
  const boardEl = $('#board'), cam = $('#cam'), fx = $('#fx'), bwrap = $('#bwrap');
  const cells = [];
  /* если phrases.js сломан (например, пропущена запятая), игра не зависает, а работает без фраз */
  const PH_OK = typeof PHRASES !== 'undefined';
  const _PH = PH_OK ? PHRASES : { win: {}, lose: {} };
  const _CS = typeof CUTSCENE !== 'undefined' ? CUTSCENE : { zoom: 1.7, zoomMs: 650, phraseMs: 1400, slideMs: 420, afterMs: 500 };
  const _FX = typeof EFFECTS !== 'undefined' ? EFFECTS : [];
  const _RULES = Object.assign({ pieceValue: { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 10 }, captureReward: 1, checkReward: 1,
    redeemCost: { N: 4, B: 4, R: 6, Q: 10 }, pieceHp: { P: 3, N: 5, B: 5, R: 7, Q: 10 }, botRedeemChance: .5, kingCost: 25, kingMinFullMoves: 20, botBuyKingChance: .5, coinSpawnChance: .25, coinMax: 3, coinValue: 2 }, typeof GAME_RULES !== 'undefined' ? GAME_RULES : {});
  /* магазин: если shop.js сломан или отсутствует — игра работает без него */
  const _SR = Object.assign({ offersPerShelf: 3, refreshFullMoves: 8, maxSkills: 4, itemStackMax: 9, botShopChance: .35 }, typeof SHOP_RULES !== 'undefined' ? SHOP_RULES : {});
  const _ITEMS = typeof SHOP_ITEMS !== 'undefined' ? SHOP_ITEMS : [];
  const _SKILLS = typeof SHOP_SKILLS !== 'undefined' ? SHOP_SKILLS : [];
  const IT = id => _ITEMS.find(x => x.id === id), SK = (id, by) => {
    const d = _SKILLS.find(x => x.id === id);
    if (!d || !G || !G.state || !rampage(by || G.state.turn)) return d;
    const o = Object.assign({}, d);                                        // киберпсихоз: урон навыков удвоен
    for (const k of ['damage', 'successDamage', 'blackDamage', 'lastDamage', 'splash']) if (o[k]) o[k] *= 2;
    if (id === 'rage') o.damageSteps = (o.damageSteps || [[0, 1], [3, 2], [6, 3]]).map(([a, b]) => [a, b * 2]);
    return o;
  };
  function psycho(c) { return !!(G && G.impl && G.impl[c] && G.impl[c].load >= ((G.cap && G.cap[c]) || (typeof IMPLANT_RULES !== 'undefined' && IMPLANT_RULES.cells) || 10)); }
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LET = p => 'PNBRQK'[Math.abs(p) - 1];
  const maxHp = p => (Math.abs(p) === 6 ? 0 : (_RULES.pieceHp[LET(p)] || 0));
  const valueOf = p => _RULES.pieceValue[LET(p)] || 0;
  /* ночь/осколки/биржа (config.js: NIGHT_RULES, EXCHANGE_RULES) */
  const NR = Object.assign({ enabled: true, dayPlies: 12, nightPlies: 8, startNight: false, crystalChance: .55, crystalMax: 3, crystalValue: 1, darkness: .975,
    redeemShards: { N: 3, B: 3, R: 5, Q: 8 }, kingShards: 10, botShardChance: .12,
    seasons: { winter: { dayPlies: 8, nightPlies: 12 }, spring: { dayPlies: 12, nightPlies: 8 }, summer: { dayPlies: 14, nightPlies: 6 }, autumn: { dayPlies: 12, nightPlies: 8 } },
    lightRevealsEnemy: true, lampRadius: 2, winterFirstExtra: 10, rainChance: .35, thunderChance: .4, boltChance: .15, boltDamage: 3, puddles: 6, puddleDry: 6, pilesPerDawn: 5, pilesMax: 8, syringeChance: 3, honeyChance: .08, honeyPlies: 6, honeyBeeMax: 10, lampLights: true, coldEvery: 6, coldDamage: 1, blizzardCold: 2, blizzardChance: .22, blizzardWarn: 2, blizzardPlies: 3, beeChance: .3, beeMax: 3 }, typeof NIGHT_RULES !== 'undefined' ? NIGHT_RULES : {});
  const XR = Object.assign({ enabled: true, minPrice: .5, maxPrice: 3.5, softMax: 2.5, startPrices: [.5, 1, 1.5, 2, 2.5], histLen: 7, updateEvery: 6,
    chess: { min: 3, max: 4.5, startPrices: [3, 3.5, 4] } }, typeof EXCHANGE_RULES !== 'undefined' ? EXCHANGE_RULES : {});
  const costOf = p => { const t = (G && G.dn) ? NR.redeemShards : _RULES.redeemCost, c = t[LET(p)]; return c == null ? null : c; };   // null — выкупать нельзя. В режиме ночи выкуп стоит осколки
  const kingPrice = () => (G && G.dn) ? NR.kingShards : _RULES.kingCost;
  const wallet = c => (G && G.dn) ? G.shards[c] : G.money[c];
  const spendCur = (c, n) => { if (G.dn) G.shards[c] = Math.round((G.shards[c] - n) * 100) / 100; else G.money[c] = Math.round((G.money[c] - n) * 100) / 100; };
  const curName = () => (G && G.dn) ? 'осколков' : 'монет';
  const curSym = () => (G && G.dn) ? ' ◆' : '';
  const fmt = x => String(Math.round(x * 10) / 10);
  let G = null;                 // текущая партия
  let actx = null;              // звуковой контекст
  let ui = { sel: -1, targetSet: new Set(), premove: null };
  let drag = null, promoOpen = false, setup = { color: 'w' };

  /* ---------- настройки игрока ---------- */
  const SETTINGS = { cutscene: true, phrases: true, effects: true, noBlood: false, debug: false };
  window.gameSettings = SETTINGS;                             // нужно режиму «на четверых» для отладки
  try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('chess_settings') || '{}')); } catch (e) {}
  const saveSettings = () => { try { localStorage.setItem('chess_settings', JSON.stringify(SETTINGS)); } catch (e) {} };

  /* ---------- экраны и окна ---------- */
  function show(id) { try { if (window.Duel) Duel.cancel(); } catch (e) {} for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); }
  function modal(html, wire) {
    const m = $('#modal'), box = $('#mbox');
    box.innerHTML = html; m.classList.remove('hidden');
    const close = () => m.classList.add('hidden');
    if (wire) wire(box, close);
    return close;
  }
  function runSplash() {
    const sp = $('#splash');
    setTimeout(() => sp.classList.add('out'), 2900);
    setTimeout(() => sp.remove(), 3700);
  }
  for (const c of 'wb') for (const t of 'PNBRQK') { const i = new Image(); i.src = PNG + c + t + '.png'; }

  /* ---------- меню ---------- */
  $('#btnPlay').onclick = () => show('setup');
  $('#btnBack').onclick = () => { try { clearInterval(NET.helloT); if (!G) Net.close(); } catch (e) {} show('menu'); };
  $('#btnEditor').onclick = () => modal('<h3>Редактор позиций</h3><p>Потом добавим.</p><div class="btns"><button class="btn" id="ok">Ок</button></div>', (b, close) => { b.querySelector('#ok').onclick = close; });
  $('#btnSettings').onclick = () => modal(
    '<div class="seg" id="segLang" data-noi18n>' + [['ru', 'Русский'], ['uk', 'Українська'], ['en', '🇬🇧🇺🇸 English']].map(([k, n]) => '<button class="chip' + (k === LANG ? ' on' : '') + '" data-lang="' + k + '">' + n + '</button>').join('') + '</div>' +
    '<h3>Настройки</h3>' +
    '<label class="tgl"><span>Сценки взятий (приближение)</span><input type="checkbox" data-k="cutscene"></label>' +
    '<label class="tgl"><span>Фразы фигур</span><input type="checkbox" data-k="phrases"></label>' +
    '<label class="tgl"><span>Случайные эффекты (взрыв и др.)</span><input type="checkbox" data-k="effects"></label>' +
    '<label class="tgl"><span>Без крови (розовая «кровь»)</span><input type="checkbox" data-k="noBlood"></label>' +
    '<label class="tgl"><span>Отладка (выдавать что угодно)</span><input type="checkbox" data-k="debug"></label>' +
    '<div class="btns"><button class="btn" id="ok">Готово</button></div>', (b, close) => {
      for (const c of b.querySelectorAll('[data-lang]')) c.onclick = () => { if (c.dataset.lang !== LANG) setLang(c.dataset.lang); };
      for (const i of b.querySelectorAll('input')) { i.checked = !!SETTINGS[i.dataset.k]; i.onchange = () => { SETTINGS[i.dataset.k] = i.checked; saveSettings(); }; }
      b.querySelector('#ok').onclick = close;
    });
  $('#segLevel').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    setup.level = b.dataset.level;
    for (const c of document.querySelectorAll('#segLevel .chip')) c.classList.toggle('on', c === b);
  };
  $('#segColor').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    setup.color = b.dataset.color;
    for (const c of document.querySelectorAll('#segColor .chip')) c.classList.toggle('on', c === b);
  };
  /* ---------- онлайн ---------- */
  const NET = { poll: 0, lastHash: '', ver: 0, rver: {}, q: Promise.resolve(), replaying: false, force: false, started: false, hostColor: 1, waitT: 0, helloT: 0 };
  const olMsg = h => { $('#onlineMsg').innerHTML = h; };
  /* Синхронизация: всё состояние партии, кроме «личного» для этого телефона. Отсылается только то, что изменилось. */
  const LOCAL = new Set(['id', 'player', 'over', 'busy', 'skip', 'legal', 'online', 'hot', 'flies', 'floats', 'popId', 'newCoin', 'newCoins', 'newCrystals', 'waitWheel', 'waitSnap', 'thinking', '_wake', 'spec', 'endSt']);
  const netKeys = () => Object.keys(G).filter(k => !LOCAL.has(k) && typeof G[k] !== 'function');
  const pack1 = k => JSON.stringify(G[k] === undefined ? null : G[k]);
  function shared() { const o = {}; for (const k of netKeys()) o[k] = G[k] === undefined ? null : G[k]; return o; }
  function netRebase() { NET.base = {}; for (const k of netKeys()) NET.base[k] = pack1(k); }
  function netAct(a) { netPoll(true); Net.send('act', a); }
  function netPoll(now) {
    if (!G || !G.online || G.spec || NET.replaying || (G.busy && !now)) return;
    const d = {}; let n = 0;
    for (const k of netKeys()) { const s = pack1(k); if (NET.base[k] !== s) { NET.base[k] = s; d[k] = JSON.parse(s); n++; } }
    if (n) Net.sendBig('diff', { d });
  }
  function netRefresh() {
    for (const c of [1, -1]) while (G.inv[c].skills.length < _SR.maxSkills) G.inv[c].skills.push(null);
    G.legal = computeLegal(G.state); ui.sel = -1; ui.targetSet = new Set();
    renderAll();
    if (myTurn()) tryPremove();
  }
  function applyDiff(p) {
    if (!G || !G.online || !p || !p.d) return;
    for (const k in p.d) { if (LOCAL.has(k)) continue; G[k] = p.d[k]; NET.base[k] = JSON.stringify(p.d[k]); }
    netRefresh();
  }
  const netIdle = async (max = 12000) => { const t0 = Date.now(); while (G && G.online && G.busy && Date.now() - t0 < max) await new Promise(r => setTimeout(r, 60)); };
  /* ход соперника повторяется только «для картинки»: после сценки состояние берётся то, что прислал он */
  async function netReplay(a) {
    if (!G || !G.online || G.over) return;
    netPoll(true); NET.replaying = true;
    const keep = Object.assign({}, NET.base);
    try {
      if (a.k === 'move' && a.m && Math.sign(a.m.piece) !== G.player) {
        const m = G.legal.find(x => x.from === a.m.from && x.to === a.m.to && (x.promo || 0) === (a.m.promo || 0)) || a.m;
        playMove(m); await new Promise(r => setTimeout(r, 40)); await netIdle();
      } else if (a.k === 'abil' && a.color !== G.player) {
        const def = SK(a.id); if (def) { await Promise.race([performAbility(a.color, def, a.caster, a.target, a.slot), new Promise(r => setTimeout(r, 15000))]); await netIdle(); }
      }
    } catch (e) { console.error('replay', e); }
    if (G && G.online) { for (const k in keep) G[k] = JSON.parse(keep[k]); NET.base = keep; G.busy = false; }
    NET.replaying = false;
    if (G && G.online) netRefresh();
  }
  function startOnline(player, snapData, season) {
    G = newGameObj(player); G.online = true;
    if (snapData) { for (const k in snapData) if (!LOCAL.has(k)) G[k] = snapData[k]; G.dn = !!snapData.dn; if (G.dn) initDN(); }
    else { G.dn = NR.enabled; initDN(); G.season = season; ensureHp(); rollShop(true); }
    for (const c of [1, -1]) while (G.inv[c].skills.length < _SR.maxSkills) G.inv[c].skills.push(null);
    G.legal = computeLegal(G.state); ensureHp();
    netRebase(); NET.q = Promise.resolve(); NET.replaying = false;
    ui = { sel: -1, targetSet: new Set(), premove: null };
    resetFx(); show('game'); buildBoard();
    if (G.dn && season) G.waitWheel = true;
    renderAll();
    if (G.waitWheel) showWheel(SEASON_LIST.indexOf(season));
    clearInterval(NET.poll); NET.poll = setInterval(netPoll, 250); netGuards(true);
    toast('Онлайн-партия: ты играешь ' + (player === 1 ? 'белыми' : 'чёрными') + '.');
  }
  /* ---- ЗРИТЕЛИ: создатель комнаты раз в секунду шлёт им картинку партии; они только смотрят ---- */
  setInterval(() => {
    if (!G || !G.online || G.spec || G.busy || !Net.viewerCount()) return;
    Net.sendViewers({ s: shared(), end: G.over ? G.endSt || null : null });
  }, 1000);
  function applyView(p) {
    if (!p || !p.s || !p.s.state || (G && !G.spec)) return;
    const first = !G;
    if (first) { NET.started = true; clearInterval(NET.helloT); G = newGameObj(1); G.online = true; G.spec = true; }
    if (G.over) return;
    for (const k in p.s) if (!LOCAL.has(k)) G[k] = p.s[k];
    if (G.dn) initDN();
    for (const c of [1, -1]) while (G.inv[c].skills.length < _SR.maxSkills) G.inv[c].skills.push(null);
    G.legal = []; ui = { sel: -1, targetSet: new Set(), premove: null };
    document.body.classList.add('spec');
    if (first) { olMsg(''); resetFx(); show('game'); buildBoard(); toast('👀 Ты зритель: смотришь партию.'); }
    renderAll();
    if (p.end) {
      G.over = true; renderStatus();
      const w = p.end.winner;
      modal('<h3>Партия окончена</h3><p>' + (w === 1 ? 'Победили белые.' : w === -1 ? 'Победили чёрные.' : 'Ничья.') + '</p><div class="btns"><button class="btn" id="mMenu">В меню</button></div>', (box, close) => { box.querySelector('#mMenu').onclick = () => { close(); leaveGame(); show('menu'); }; });
    }
  }
  /* зрителю нельзя ничего нажимать, кроме «В меню» и окна конца партии */
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'contextmenu']) window.addEventListener(type, e => {
    if (!G || !G.spec || (e.target.closest && e.target.closest('#btnMenu, #modal'))) return;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  /* ---- защита от «зависания» онлайна: сторож, пульс и ручная синхронизация ---- */
  const NS = { busyFor: 0, mism: 0, wd: 0, hb: 0 };
  function netUnlock() {
    if (!G) return;
    G.busy = false; NET.replaying = false;
    drag = null; promoOpen = false; ui.sel = -1; ui.targetSet = new Set(); ui.cast = null;
    for (const b of document.querySelectorAll('.bubble,.screenflash')) b.remove();
    cam.style.transition = 'none'; cam.style.transform = '';
    try { G.legal = computeLegal(G.state); } catch (e) {}
    renderAll();
  }
  function netSendSnap() { if (G && G.online) Net.sendBig('diff', { d: JSON.parse(JSON.stringify(shared())) }); }
  function netGuards(on) {
    clearInterval(NS.wd); clearInterval(NS.hb); NS.busyFor = 0; NS.mism = 0;
    $('#btnSync').classList.toggle('hidden', !on);
    if (!on) return;
    NS.wd = setInterval(() => {
      if (!G || !G.online || G.over) return;
      if (G.busy || NET.replaying) { if (++NS.busyFor > 40) { NS.busyFor = 0; netUnlock(); Net.send('sync', { n: G.moves.length }); toast('Игра зависла — разблокировал и синхронизирую.'); } } else NS.busyFor = 0;
    }, 1000);
    NS.hb = window.setInterval(() => { if (G && G.online && !G.over && NET.started) Net.send('hb', { n: G.moves.length }); }, 4000);
  }
  $('#btnSync').onclick = () => { if (!G || !G.online) return; netUnlock(); Net.send('sync', { n: G.moves.length }); toast('Синхронизирую с соперником…'); };
  const netStart = () => ({ hostColor: NET.hostColor, season: NET.season, snap: shared() });
  function netWire(isHost) {
    const q = fn => { NET.q = NET.q.then(fn).catch(e => console.error(e)); };
    NET.started = false; NET.isHost = isHost;
    Net.on('pause', d => Pause.remote(d));
    Net.on('hello', () => {
      if (!isHost) return;
      if (Pause.state().on) setTimeout(() => Net.send('pause', { on: true, p: 1 }), 1500);
      if (!NET.started) { NET.started = true; NET.season = NR.enabled ? rnd(SEASON_LIST) : null; startOnline(NET.hostColor, null, NET.season); Net.sendBig('start', netStart()); }
      else if (G && G.online) Net.sendBig('start', netStart());           // друг перезашёл — отдаём партию заново
    });
    Net.on('start', d => {
      if (isHost || NET.started || !d || !d.snap) return;
      NET.started = true; clearInterval(NET.helloT); startOnline(-d.hostColor, d.snap, d.snap.moves && d.snap.moves.length ? null : d.season);
    });
    Net.on('hb', d => {
      if (!G || !G.online || G.over || !d) return;
      if (d.n > G.moves.length && !G.busy && !NET.replaying) { if (++NS.mism >= 3) { NS.mism = 0; Net.send('sync', { n: G.moves.length }); } } else NS.mism = 0;
    });
    Net.on('sync', d => {
      if (!G || !G.online || G.over || !d) return;
      if (G.moves.length >= d.n) { if (!G.busy && !NET.replaying) netSendSnap(); else setTimeout(() => { if (G && G.online) netSendSnap(); }, 1500); }
      else Net.send('sync', { n: G.moves.length });
    });
    if (!isHost) Net.on('view', p => q(async () => applyView(p)));
    Net.on('diff', p => q(async () => { await netIdle(); applyDiff(p); }));
    Net.on('act', a => q(async () => { await netIdle(); await netReplay(a); }));
    /* взлом и пинг: окошко показывается на телефоне жертвы, ответ возвращается атакующему */
    Net.on('net', d => { if (G && G.online && !G.over && d) Internet.remote(d); });
    Net.on('end', d => q(async () => { await netIdle(); if (G && G.online && !G.over && d && d.st) { d.st.remote = true; endGame(d.st); } }));
    Net.on('bye', () => { if (G && G.online && !G.over) { G.over = true; modal('<h3>Соперник вышел</h3><p>Партия прервана.</p><div class="btns"><button class="btn" id="mMenu">В меню</button></div>', (box, close) => { box.querySelector('#mMenu').onclick = () => { close(); leaveGame(); show('menu'); }; }); } });
    Net.on('_err', e => {
      const code = e && e.code;
      const t = code === 'not_permitted' ? 'У тебя нет права отправлять ходы в этой комнате. Хозяин страницы должен дать доступ уровня «может взаимодействовать» (Contributor) или выше.' : 'Связь с комнатой: ' + (code || 'ошибка');
      if (G && G.online) toast(t); else olMsg(t);
    });
    Net.on('_peers', n => { if (G && G.online && !G.over && n < 2 && NET.started) toast(G.spec ? 'Связь с комнатой пропала.' : 'Соперник отключился…'); });
  }
  const rndCode = () => { const al = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 5; i++) s += al[Math.floor(Math.random() * al.length)]; return s; };
  async function onlineCreate() {
    olMsg('Проверяю связь…');
    if (!(await Net.available())) { olMsg('Онлайн работает только на странице-артефакте и только у тех, кто вошёл в аккаунт Claude и кому хозяин дал доступ.'); return; }
    const code = rndCode(), c = setup.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : setup.color;
    NET.hostColor = c === 'w' ? 1 : -1;
    const r = await Net.open(code); if (!r.ok) { olMsg('Не удалось открыть комнату (' + r.err + ').'); return; }
    netWire(true);
    olMsg('Код комнаты: <b>' + code.toUpperCase() + '</b><br>Брат открывает ту же ссылку → Играть → Онлайн → вводит код → Войти. Ты играешь ' + (NET.hostColor === 1 ? 'белыми' : 'чёрными') + '. Жду соперника…');
  }
  async function onlineJoin() {
    const code = ($('#inpCode').value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (code.length < 3) { olMsg('Введи код комнаты.'); return; }
    olMsg('Проверяю связь…');
    if (!(await Net.available())) { olMsg('Онлайн работает только на странице-артефакте и только у тех, кто вошёл в аккаунт Claude и кому хозяин дал доступ.'); return; }
    const r = await Net.open(code); if (!r.ok) { olMsg('Не удалось войти в комнату (' + r.err + ').'); return; }
    netWire(false);
    olMsg('Вошёл в комнату <b>' + code.toUpperCase() + '</b>. Жду начала партии…');
    clearInterval(NET.helloT); NET.helloT = setInterval(() => { if (NET.started) { clearInterval(NET.helloT); return; } Net.send('hello', {}); }, 1000); Net.send('hello', {});
  }
  $('#btnCreate').onclick = onlineCreate; $('#btnJoin').onclick = onlineJoin;
  /* ---- комната по короткому коду (PeerJS) ---- */
  const NOPEER = 'Комнаты с кодом работают на своём сайте (например, GitHub Pages). Здесь связь с сервером закрыта.';
  const peerErr = r => r.err === 'unavailable-id' ? 'Такой код уже занят, нажми ещё раз.' : r.err === 'peer-unavailable' ? 'Комнаты с таким кодом нет. Проверь код.' : NOPEER;
  const helloLoop = () => { clearInterval(NET.helloT); NET.helloT = setInterval(() => { if (NET.started) { clearInterval(NET.helloT); return; } Net.send('hello', {}); }, 800); Net.send('hello', {}); };
  const relayShow = () => { $('#relayNote').textContent = Net.relayNote(); };
  relayShow(); Net.relayCheck.then(relayShow);
  const NOLINK = 'Не получается соединить устройства. Нужен посредник: смотри README, раздел про turn.js.';
  $('#btnPeerHost').onclick = async () => {
    if (!Net.peerAvailable()) { olMsg(NOPEER); return; }
    const code = String(100000 + (window.crypto ? crypto.getRandomValues(new Uint32Array(1))[0] % 900000 : Math.floor(Math.random() * 900000))), c = setup.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : setup.color;
    NET.hostColor = c === 'w' ? 1 : -1; olMsg('Создаю комнату…'); $('#btnPeerHost').disabled = true;
    const r = await Net.peerHost(code); $('#btnPeerHost').disabled = false;
    if (!r.ok) { olMsg(peerErr(r)); return; }
    netWire(true);
    olMsg('Код комнаты: <b class="bigcode">' + code + '</b><br>Друг открывает этот же сайт → Играть → Онлайн → вводит код. Ты играешь ' + (NET.hostColor === 1 ? 'белыми' : 'чёрными') + '. Жду…');
  };
  $('#btnPeerJoin').onclick = async () => {
    const code = ($('#inpPeer').value || '').replace(/\D/g, '');
    if (code.length !== 6) { olMsg('Введи 6 цифр кода.'); return; }
    if (!Net.peerAvailable()) { olMsg(NOPEER); return; }
    olMsg('Подключаюсь…');
    const r = await Net.peerJoin(code); if (!r.ok) { olMsg(peerErr(r)); return; }
    netWire(false);
    setTimeout(() => { if (!NET.started && Net.peers() < 2) olMsg(NOLINK); }, 20000);
    Net.on('_peeropen', helloLoop);
    Net.on('_peererr', e => { if (!NET.started) olMsg(peerErr({ err: e.type })); });
  };
  /* ---- онлайн по коду (WebRTC, без аккаунтов) ---- */
  $('#segNet').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    for (const c of document.querySelectorAll('#segNet .chip')) c.classList.toggle('on', c === b);
    $('#netPeer').classList.toggle('hidden', b.dataset.net !== 'peer'); $('#netRtc').classList.toggle('hidden', b.dataset.net !== 'rtc'); $('#netRoom').classList.toggle('hidden', b.dataset.net !== 'room'); olMsg('');
  };
  const copyTa = async (ta, btn) => { ta.select(); let ok = false; try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (e2) {} } btn.textContent = ok ? 'Скопировано ✓' : 'Выдели код и скопируй вручную'; };
  function rtcWire(isHost) {
    netWire(isHost);
    Net.on('_rtcopen', () => {
      olMsg('Соединено! Начинаем…');
      if (!isHost) { clearInterval(NET.helloT); NET.helloT = setInterval(() => { if (NET.started) { clearInterval(NET.helloT); return; } Net.send('hello', {}); }, 800); Net.send('hello', {}); }
    });
    Net.on('_rtcfail', () => { if (!NET.started) olMsg('Не получилось соединиться напрямую (у одного из вас строгий интернет/NAT). Попробуйте по Wi‑Fi или режим «Через Claude».'); });
  }
  $('#btnRtcHost').onclick = async () => {
    if (!Net.rtcAvailable()) { olMsg('Этот браузер не умеет прямое соединение (WebRTC).'); return; }
    const c = setup.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : setup.color; NET.hostColor = c === 'w' ? 1 : -1;
    olMsg('Готовлю приглашение… (до 5 сек)'); $('#btnRtcHost').disabled = true;
    try {
      rtcWire(true);
      const code = await Net.rtcHost(); $('#rtcOffer').value = code;
      for (const id of ['#rtcOffer', '#btnCopyOffer', '#rtcAnsWrap']) $(id).classList.remove('hidden');
      olMsg('Отправь код другу (Телеграм и т.п.). Друг откроет игру → Играть → Онлайн → вставит код → пришлёт тебе ответ. Ты играешь ' + (NET.hostColor === 1 ? 'белыми' : 'чёрными') + '.');
    } catch (e) { console.error(e); olMsg('Не удалось создать приглашение.'); }
    $('#btnRtcHost').disabled = false;
  };
  $('#btnCopyOffer').onclick = () => copyTa($('#rtcOffer'), $('#btnCopyOffer'));
  $('#btnCopyAnswer').onclick = () => copyTa($('#rtcAnswer'), $('#btnCopyAnswer'));
  $('#btnRtcConnect').onclick = async () => {
    const v = $('#rtcAnsIn').value.trim(); if (!v) { olMsg('Вставь код ответа от друга.'); return; }
    try { olMsg('Соединяю…'); await Net.rtcAccept(v); } catch (e) { console.error(e); olMsg('Код ответа не подошёл. Скопируй его целиком.'); }
  };
  $('#btnRtcJoin').onclick = async () => {
    if (!Net.rtcAvailable()) { olMsg('Этот браузер не умеет прямое соединение (WebRTC).'); return; }
    const v = $('#rtcOfferIn').value.trim(); if (!v) { olMsg('Вставь код приглашения.'); return; }
    olMsg('Готовлю ответ… (до 5 сек)'); $('#btnRtcJoin').disabled = true;
    try {
      rtcWire(false);
      const code = await Net.rtcJoin(v); $('#rtcAnswer').value = code;
      $('#rtcAnswer').classList.remove('hidden'); $('#btnCopyAnswer').classList.remove('hidden');
      olMsg('Скопируй этот ответ и отправь тому, кто тебя пригласил. Потом жди — игра начнётся сама.');
    } catch (e) { console.error(e); olMsg('Код приглашения не подошёл. Скопируй его целиком.'); }
    $('#btnRtcJoin').disabled = false;
  };
  $('#segMode').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    setup.mode = b.dataset.mode;
    for (const c of document.querySelectorAll('#segMode .chip')) c.classList.toggle('on', c === b);
    const on = setup.mode === 'online', hot = setup.mode === 'hot';
    $('#levelBox').classList.toggle('hidden', on || hot);
    $('#segColor').classList.toggle('hidden', hot); if ($('#segColor').previousElementSibling) $('#segColor').previousElementSibling.classList.toggle('hidden', hot);
    $('#onlineBox').classList.toggle('hidden', !on); $('#btnStart').classList.toggle('hidden', on);
  };
  $('#btnStart').onclick = () => {
    if (setup.mode === 'hot') { startGame(1, null, null, null, null, null, { hot: true, wheel: true }); return; }
    const c = setup.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : setup.color;
    startGame(c === 'w' ? 1 : -1, null, null, null, null, null, { wheel: true });
  };
  $('#btnMenu').onclick = () => { leaveGame(); show('menu'); };
  $('#btnResign').onclick = () => {
    if (!G || G.over || G.busy) return;
    modal('<h3>Сдаться?</h3><p>Партия будет засчитана как поражение.</p><div class="btns"><button class="btn ghost" id="mNo">Продолжить</button><button class="btn" id="mYes">Сдаться</button></div>', (box, close) => {
      box.querySelector('#mNo').onclick = close;
      box.querySelector('#mYes').onclick = () => { close(); endGame({ type: 'resign', winner: -G.player }); };
    });
  };
  function leaveGame() { Mail.close(); $('#mtab').classList.add('hidden'); document.body.classList.remove('spec'); inspClear(); Internet.reset(); clearGhosts(); clearPsy(); document.body.classList.remove('sand'); $('#rpanel').classList.remove('open'); $('#rodds').classList.add('hidden'); rSide = 0; for (const e of document.querySelectorAll('#rmini,.rbanner')) e.remove(); netGuards(false); pfxSet(''); $('#wheel').classList.add('hidden'); document.body.classList.remove('isnight'); if (G && G.online) { try { Net.send('bye', {}); } catch (e) {} setTimeout(() => Net.close(), 400); clearInterval(NET.poll); NET.started = false; } if (G) G.id = -1; G = null; resetFx(); }

  /* ---------- партия ---------- */
  function newGameObj(player, state, keys, moves, last, hand, money, cosmic, coins, extra) {
    state = state || startState();
    return { id: Date.now() + Math.random(), state, keys: keys || [posKey(state)], moves: moves || [], last: last || null,
      player, over: false, busy: false, skip: false, legal: null,
      hand: hand || [], cosmic: cosmic || [], coins: coins || [], newCoin: -1, flies: [], money: money || { 1: 0, '-1': 0 }, floats: [], uid: (hand || []).reduce((a, h) => Math.max(a, h.id), 0), popId: -1,
      food: null, hn: { 1: 0, '-1': 0 }, insp: { 1: 0, '-1': 0 }, inspCd: { 1: 0, '-1': 0 }, inspBig: { 1: 0, '-1': 0 }, diag: { 1: 0, '-1': 0 }, diagWait: { 1: 0, '-1': 0 }, starve: { 1: 0, '-1': 0 }, pots: [], spins: { 1: 0, '-1': 0 }, forced: { 1: false, '-1': false }, rlog: [], newCoins: [], newCrystals: [], season: null, rain: null, wet: 0, dry: 0, puddles: [], piles: [], boots: [], sink: [], honey: 0, bliz: null, bees: [], lamps: [], marks: [], beeHits: [], beeEat: [], waitWheel: false, shards: { 1: 0, '-1': 0 }, crystals: [], candles: [], cBoard: null, tick: 0, ex: null, dn: false, hp: null, pending: { 1: null, '-1': null }, bought: { 1: false, '-1': false }, shop: null,
      inv: { 1: { items: [], skills: new Array(_SR.maxSkills).fill(null) }, '-1': { items: [], skills: new Array(_SR.maxSkills).fill(null) } } };
  }
  function applyExtra(g, x) {
    if (!x) return g;
    for (const k of ['inv', 'bought', 'shop', 'hp', 'pending', 'hot', 'shards', 'crystals', 'candles', 'ex', 'tick', 'dn', 'season', 'bliz', 'bees', 'lamps', 'marks', 'honey', 'rain', 'wet', 'dry', 'puddles', 'piles', 'boots', 'sink', 'spins', 'forced', 'rlog', 'food', 'starve', 'pots', 'hn', 'insp', 'inspCd', 'inspBig', 'diag', 'diagWait', 'net', 'impl', 'sand', 'cloak', 'cloakMv', 'seen', 'psyShown', 'psyT', 'cap', 'hacked', 'magic', 'fx', 'black', 'edu', 'mood', 'mail']) if (x[k]) g[k] = x[k];
    for (const c of [1, -1]) while (g.inv[c].skills.length < _SR.maxSkills) g.inv[c].skills.push(null);
    return g;
  }
  function startGame(player, state, hand, money, cosmic, coins, extra) {
    G = applyExtra(newGameObj(player, state, null, null, null, hand, money, cosmic, coins), extra);
    G.dn = NR.enabled && !(extra && extra.dn === false); initDN();
    if (!(extra && extra.wheel) && !G.season) G.season = (extra && extra.season) || 'autumn';
    G.legal = computeLegal(G.state); ensureHp(); rollShop(true);
    ui = { sel: -1, targetSet: new Set(), premove: null };
    if (extra && extra.wheel && G.dn) G.waitWheel = true;
    resetFx(); show('game'); buildBoard(); renderAll();
    if (G.waitWheel) showWheel();
    if (G.state.turn !== G.player) scheduleBot();
  }
  /* для будущего редактора позиций: loadPosition('<FEN>', 1 или -1) */
  window.loadPosition = (fen, color, hand, money, cosmic, coins, extra) => startGame(color || 1, fromFEN(fen), hand, money, cosmic, coins, extra);
  window.__G = () => G;        // для проверок
  const myTurn = () => G && !G.spec && !G.over && !G.busy && !G.waitWheel && G.state.turn === G.player;

  function buildBoard() {
    boardEl.innerHTML = ''; cells.length = 0;
    for (let d = 0; d < 64; d++) {
      const el = document.createElement('div');
      el.className = 'sq'; el.dataset.d = d;
      boardEl.appendChild(el); cells.push(el);
    }
    setNames();
  }
  function setNames() {
    if (G.spec) { $('#nameTop').textContent = 'Чёрные'; $('#nameBottom').textContent = 'Белые'; return; }
    if (G.hot) {
      $('#nameTop').textContent = (G.player === 1 ? 'Игрок 2 (чёрные)' : 'Игрок 1 (белые)');
      $('#nameBottom').textContent = (G.player === 1 ? 'Игрок 1 (белые)' : 'Игрок 2 (чёрные)');
      return;
    }
    $('#nameTop').textContent = (G.online ? 'Соперник (' : ({ dumb: 'Бот · ужасный (', genius: 'Бот · гений (' }[setup.level] || 'Бот · плохой (')) + (G.player === 1 ? 'чёрные' : 'белые') + ')';
    $('#nameBottom').textContent = 'Ты (' + (G.player === 1 ? 'белые' : 'чёрные') + ')';
  }
  /* режим «вдвоём на одном устройстве»: после хода доска разворачивается к тому, кто ходит */
  function hotSwitch() {
    Mail.close();
    if (!G || !G.hot || G.over || G.state.turn === G.player) return;
    G.player = G.state.turn; clearSel(false); setNames();
    toast('Ход ' + (G.player === 1 ? 'белых' : 'чёрных') + ' — передай устройство');
  }
  const sqOfD = d => G.player === 1 ? d : 63 - d;
  const dispOf = sq => { const d = G.player === 1 ? sq : 63 - sq; return { d, row: d >> 3, col: d & 7 }; };

  function render() {
    if (G.dn) candleSync();
    const s = G.state, b = s.board, night = G.dn && isNight();
    document.body.classList.toggle('isnight', night);
    const chk = inCheck(b, s.turn) || G.forced[s.turn] ? findKing(b, s.turn) : -1;
    const stm = new Map(), wnd = new Set();                      // Soul Strike: фигуры в замахе и клетки, куда они ударят
    for (const c of [1, -1]) { const pd = G.pending[c]; if (!pd) continue; wnd.add(pd.sq); const r = (pd.sq >> 3) + pd.ur * pd.dist, cc = (pd.sq & 7) + pd.uc * pd.dist; if (r >= 0 && r < 8 && cc >= 0 && cc < 8) stm.set(r * 8 + cc, pd.left); }
    for (let d = 0; d < 64; d++) {
      const sq = sqOfD(d), r = sq >> 3, c = sq & 7, p = b[sq], el = cells[d];
      kingTip(el, p, sq);
      const gone = !G.spec && Math.abs(p) === 6 && unseen(Math.sign(p));
      const hid = gone || (!G.spec && night && p && Math.sign(p) !== G.player && !(NR.lightRevealsEnemy && !blizzard() && litSq(sq)));      // ночью вражеских фигур не видно, под маскировкой — короля
      let cls = 'sq ' + (((r + c) & 1) ? 'dark' : 'light');
      if (G.last && !night && !unseen(-G.player) && (sq === G.last.from || sq === G.last.to)) cls += ' last';
      if (sq === ui.sel) cls += ' sel';
      if (ui.targetSet.has(sq)) cls += p && !hid ? ' target cap' : ' target';
      if (sq === chk && !hid) cls += ' check';
      if (ui.premove && (sq === ui.premove.from || sq === ui.premove.to)) cls += ' pre';
      if (p && Math.sign(p) === G.player) cls += ' hasp';
      const stun = Math.abs(p) === 6 && !hid && stunned(Math.sign(p));
      if (stun) cls += ' overload';
      const hk = p && !hid ? hackAt(sq) : null;
      const mfx = p && !hid && G.fx ? G.fx.filter(f => f.sq === sq && f.p === p && f.t !== 'warm') : [];
      for (const f of mfx) cls += ' fx-' + f.t;
      if (hk) cls += ' hacked';
      el.className = cls;
      let html = '';
      if (!p && G.coins.includes(sq)) html += '<img class="coin' + (G.newCoin === sq || G.newCoins.includes(sq) ? ' spawn' : '') + '" alt="" draggable="false" src="' + PNG + 'money.png">';
      if (G.dn && !p && G.crystals.includes(sq)) html += '<img class="crystal' + (G.newCrystals.includes(sq) ? ' spawn' : '') + '" alt="" draggable="false" src="' + PNG + 'shard.png">';
      if (G.dn && p && !hid && G.candles.includes(sq)) html += '<span class="candle"><i></i></span>';
      if (G.dn && G.puddles.includes(sq)) html += '<i class="pud"></i>';
      if (G.dn && !p && G.piles.includes(sq)) html += '<img class="pile" alt="" draggable="false" src="' + PNG + 'leafpile.png">';
      if (G.dn && G.lamps.includes(sq)) html += '<img class="lamp" alt="" draggable="false" src="' + PNG + 'shop/lamp.png">';
      const pot = G.dn && potAt(sq);
      if (pot) html += '<img class="lamp pot' + (pot.left > 0 ? ' boil' : '') + '" alt="" draggable="false" src="' + PNG + 'shop/pot.png"><b class="potb' + (pot.dish && pot.left <= 0 ? ' ready' : '') + '">' + (pot.left > 0 ? Math.ceil(pot.left / 2) : pot.dish ? '✓' : '+') + '</b>';
      if (G.dn && !p && G.bees.includes(sq)) html += '<span class="bee">🐝</span>';
      if (G.dn && p && !hid && G.boots.includes(sq)) html += '<img class="boots" alt="" draggable="false" src="' + PNG + 'shop/boots.png">';
      if (G.dn && p && G.marks.some(m => m.sq === sq && m.by === G.player)) html += '<span class="mark"></span>';
      const cos = p && !hid && G.cosmic.includes(sq);
      if (cos) html += '<span class="aura"></span>';
      if (stm.has(sq)) html += '<span class="stmark"><b>' + stm.get(sq) + '</b></span>';
      const sunk = G.dn && p && G.sink.find(x => x.sq === sq && x.p === p);
      if (p && !hid) html += '<img class="pc' + (sunk ? ' sink' + Math.min(3, 1 + Math.floor(sunk.n / 2)) : '') + (cos ? ' cosmic' : '') + (wnd.has(sq) ? ' windup' : '') + (Math.abs(p) === 6 && cloaked(Math.sign(p)) ? ' cloaked' : '') + ((ui.lapse && ui.lapse.target === sq) || (ui.hide && ui.hide.has(sq)) ? ' lifted' : '') + '" draggable="false" alt="" src="' + pimg(p) + '">';
      if (p && !hid && !(ui.lapse && ui.lapse.target === sq) && !(ui.hide && ui.hide.has(sq))) {
        const mx = maxHp(p), h = G.hp[sq];
        if (mx && h > 0 && h < mx) html += '<span class="hpbar ' + (h / mx <= .34 ? 'low' : h / mx <= .67 ? 'mid' : '') + '">' + Array.from({ length: mx }, (_, i) => '<i' + (i < h ? ' class="on"' : '') + '></i>').join('') + '</span>';
      }
      if (stun) html += '<b class="stunb">⚡' + G.psyT[Math.sign(p)].off + '</b>';
      if (mfx.length) html += '<b class="fxb">' + mfx.map(f => f.t === 'wet' ? '💧' : f.t === 'burn' ? '🔥' : '🧊').join('') + '</b>';
      const gr = p && !hid && G.edu && G.edu.grads.find(g => g.sq === sq && g.p === p);
      if (gr) html += '<b class="profb">' + EDU_RULES.profs[gr.prof].ic + '<i>' + gr.lvl + '</i></b>';
      if (hk) html += '<b class="hackb">💻' + hk.left + '</b>';
      if (d >= 56) html += '<span class="lbl f">' + 'abcdefgh'[c] + '</span>';
      if ((d & 7) === 0) html += '<span class="lbl r">' + (8 - r) + '</span>';
      el.innerHTML = html;
    }
    G.newCoin = -1; G.newCoins = []; G.newCrystals = [];
    renderMoney(); renderInv(); renderNight();
  }
  function renderMoves() {
    let h = '';
    const hidden = !G.spec && G.dn && isNight() ? cycPos(G.tick) - dayLen() : 0;
    const mv = i => { const x = G.moves[i] || ''; if (x && !G.spec && unseen(-G.player) && (i % 2 ? -1 : 1) !== G.player && i >= ((G.cloakMv || {})[-G.player] || 0) && /^(⚡|🤯)?[KКO]/.test(x)) return '👻 ???';
      return x && i >= G.moves.length - hidden && (i % 2 ? -1 : 1) !== G.player ? '???' : x; };
    for (let i = 0; i < G.moves.length; i += 2)
      h += '<span class="n">' + (i / 2 + 1) + '.</span><span>' + mv(i) + '</span><span>' + mv(i + 1) + '</span>';
    const ml = $('#movelist'); ml.innerHTML = h; ml.scrollTop = ml.scrollHeight;
  }
  function renderStatus() {
    const st = $('#status');
    if (G.over) { st.textContent = 'Партия окончена'; return; }
    const chk = inCheck(G.state.board, G.state.turn) || G.forced[G.state.turn];
    if (G.spec) { st.textContent = '👀 Зритель · ход ' + (G.state.turn === 1 ? 'белых' : 'чёрных') + (chk ? ' · шах!' : ''); return; }
    st.textContent = (G.dn ? (isNight() ? '🌙 ' : '☀ ') : '') + (G.hot ? 'Ход ' + (G.state.turn === 1 ? 'белых' : 'чёрных') : G.state.turn === G.player ? 'Твой ход' : (G.online ? 'Ход соперника…' : 'Бот думает…')) + (chk ? ' · шах!' : '') + (PH_OK ? '' : ' · ошибка в phrases.js');
  }
  function renderAll() { render(); renderTrays(); renderMoves(); renderStatus(); snap(); }

  /* ---------- «рука»: съеденные фигуры (внизу — те, что съел ты, вверху — те, что съел соперник) ----------
     G.hand — список { id, piece, by }: piece — знак и тип съеденной фигуры, by — кто её съел (1 белые / -1 чёрные).
     Количество не ограничено (на доске теоретически может быть и 10 коней). */
  const TRAY_ORDER = { 5: 0, 4: 1, 3: 2, 2: 3, 1: 4 };
  function renderTrays() {
    if (!G) return;
    const base = boardEl.clientWidth / 8 * .55;
    for (const [id, mineSide] of [['#trayBottom', G.player], ['#trayTop', -G.player]]) {
      const tray = $(id), mine = id === '#trayBottom';
      const items = G.hand.filter(h => h.by === mineSide).sort((a, b) => (TRAY_ORDER[Math.abs(a.piece)] - TRAY_ORDER[Math.abs(b.piece)]) || a.id - b.id);
      const n = items.length, tw = tray.clientWidth;
      const minStep = base * .5, roomy = base * .78;
      // сколько фигур помещается в строку, не слипаясь сильнее половины ширины; больше — идут во вторую строку и т.д.
      const perRow = Math.max(1, Math.floor((tw - base) / minStep) + 1);
      const rows = Math.max(1, Math.ceil(n / perRow));
      const inRow = Math.ceil(n / rows);
      let step = roomy;
      if (inRow > 1 && (inRow - 1) * step + base > tw) step = Math.max(6, (tw - base) / (inRow - 1));
      tray.innerHTML = '';
      tray.style.flexDirection = 'column'; tray.style.alignItems = 'flex-start'; tray.style.justifyContent = 'center';
      tray.style.height = rows > 1 ? (base + (rows - 1) * base * .6) + 'px' : '';
      for (let r = 0; r < rows; r++) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;height:' + (rows > 1 ? base * .6 : base) + 'px';
        items.slice(r * inRow, (r + 1) * inRow).forEach((h, i) => {
          const im = document.createElement('img');
          im.className = 'tpc' + (mine ? ' mine' : '') + (h.id === G.popId ? ' popin' : '');
          im.src = pimg(h.piece); im.alt = ''; im.draggable = false; im.dataset.id = h.id;
          im.style.width = im.style.height = base + 'px';
          if (i) im.style.marginLeft = (step - base) + 'px';
          im.classList.add('mine');
          im.addEventListener('pointerdown', e => startHandDrag(e, h, im));
          if (Math.sign(h.piece) === G.player) { const c = costOf(h.piece); im.title = c == null ? 'Выкупать нельзя' : 'Выкуп: ' + fmt(c) + curSym(); }
          row.appendChild(im);
        });
        tray.appendChild(row);
      }
    }
    G.popId = -1;
  }
  window.addEventListener('resize', () => { if (G) renderTrays(); });

  /* ---------- ДЕНЬГИ ---------- */
  function collectCoin(color, sq) {
    collectCrystal(color, sq); collectBee(sq); collectLamp(sq); collectPot(sq); collectPile(color, sq);
    const i = G.coins.indexOf(sq); if (i < 0) return;
    G.coins.splice(i, 1); earn(color, _RULES.coinValue); G.flies.push({ sq, color });
  }
  function maybeSpawnCoin() {
    if (G.coins.length >= _RULES.coinMax || Math.random() >= _RULES.coinSpawnChance) return;
    const free = [];
    for (let i = 0; i < 64; i++) if (!G.state.board[i] && !G.coins.includes(i)) free.push(i);
    if (!free.length) return;
    const sq = rnd(free); G.coins.push(sq); G.newCoin = sq;
  }
  function earn(color, n) { if (!n) return; G.money[color] = Math.round((G.money[color] + n) * 100) / 100; G.floats.push({ color, n }); }
  function renderMoney() {
    if (!G) return;
    $('#moneyBottom b').textContent = fmt(G.money[G.player]);
    $('#moneyTop b').textContent = fmt(G.money[-G.player]);
    for (const id of ['#shardsBottom', '#shardsTop']) $(id).classList.toggle('hidden', !G.dn);
    for (const [id, c] of [['#foodBottom', G.player], ['#foodTop', -G.player]]) {
      const el = $(id), on = G.dn && HR.enabled && !!G.food; el.classList.toggle('hidden', !on); if (!on) continue;
      el.classList.toggle('low', G.food[c] <= 5); el.querySelector('i').style.width = G.food[c] / HR.max * 100 + '%'; el.querySelector('b').textContent = G.food[c];
    }
    $('#btnEx').classList.toggle('hidden', !G.dn);
    if (G.dn) { $('#shardsBottom b').textContent = fmt(G.shards[G.player]); $('#shardsTop b').textContent = fmt(G.shards[-G.player]); }
    updateKingBtn();
    while (G.flies.length) {
      const f = G.flies.shift(), from = cells[dispOf(f.sq).d].getBoundingClientRect(), to = $(f.color === G.player ? (f.kind === 'shard' ? '#shardsBottom' : '#moneyBottom') : (f.kind === 'shard' ? '#shardsTop' : '#moneyTop')).getBoundingClientRect();
      const im = document.createElement('img'), sz = from.width * .5;
      im.className = 'flycoin'; im.src = PNG + (f.kind === 'shard' ? 'shard.png' : 'money.png'); im.style.width = im.style.height = sz + 'px';
      document.body.appendChild(im);
      const x0 = from.left + from.width / 2 - sz / 2, y0 = from.top + from.height / 2 - sz / 2, x1 = to.left + 10, y1 = to.top + to.height / 2 - sz / 2;
      im.animate([{ transform: `translate(${x0}px,${y0}px) scale(1)` }, { transform: `translate(${x0}px,${y0 - 30}px) scale(1.4)`, offset: .25 }, { transform: `translate(${x1}px,${y1}px) scale(.5)` }],
        { duration: 800, easing: 'ease-in-out' }).onfinish = () => im.remove();
    }
    while (G.floats.length) {
      const f = G.floats.shift();
      const el = $(f.color === G.player ? (f.kind === 'shard' ? '#shardsBottom' : '#moneyBottom') : (f.kind === 'shard' ? '#shardsTop' : '#moneyTop')), r = el.getBoundingClientRect();
      const t = document.createElement('div');
      t.className = 'mfloat'; t.textContent = '+' + fmt(f.n);
      t.style.left = (r.left + r.width / 2) + 'px'; t.style.top = r.top + 'px';
      document.body.appendChild(t);
      t.animate([{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-36px)', opacity: 0 }], { duration: 1200, easing: 'ease-out' }).onfinish = () => t.remove();
    }
  }
  function toast(t) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = t; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }


  /* ---------- ВРЕМЕНА ГОДА, ДЕНЬ И НОЧЬ, ОСКОЛКИ, СВЕЧИ, ЛАМПЫ, БИРЖА ---------- */
  const r2 = x => Math.round(x * 100) / 100;
  const SEASONS = { winter: { n: 'Зима', ic: '❄', col: '#8fd3ff', info: 'Ночь длинная, день короткий. Ночью идёт снег и бывают метели — холодно! Нужны лампы.' },
    spring: { n: 'Весна', ic: '🌸', col: '#ff9fcf', info: 'Всё как обычно, но всё цветёт. Днём летают пчёлы: наступишь — 1 урон; заденешь навыком — рой съест ударившую фигуру.' },
    summer: { n: 'Лето', ic: '🌻', col: '#ffd84a', info: 'День длинный, ночь короткая.' },
    autumn: { n: 'Осень', ic: '🍂', col: '#e08a3a', info: 'Листопад и дожди: долгий дождь делает лужи, в них можно утонуть. После ночи — кучи листьев с сюрпризами.' } };
  const SEASON_LIST = ['winter', 'spring', 'summer', 'autumn'];
  const seasonCfg = () => Object.assign({ dayPlies: NR.dayPlies, nightPlies: NR.nightPlies }, (NR.seasons || {})[G.season] || {});
  const dayLen = () => seasonCfg().dayPlies, nightLen = () => seasonCfg().nightPlies;
  const cycLen = () => dayLen() + nightLen();
  const firstExtra = () => G.season === 'winter' && !NR.startNight ? NR.winterFirstExtra : 0;
  const cycPos = tick => (Math.max(0, tick - firstExtra()) + (NR.startNight ? dayLen() : 0)) % cycLen();
  const isNight = () => !!G && G.dn && cycPos(G.tick) >= dayLen();
  const phaseLeft = () => { const t = cycPos(G.tick); return t >= dayLen() ? cycLen() - t : dayLen() - t + Math.max(0, firstExtra() - G.tick); };
  const snowing = () => !!G && G.dn && G.season === 'winter' && isNight();
  const blizzard = () => snowing() && G.bliz && G.bliz.left > 0;
  const lightSqs = () => G.candles.concat(NR.lampLights ? G.lamps : []);
  const litSq = sq => lightSqs().some(c => cheb(c, sq) <= 1);
  const warmSq = sq => G.lamps.some(l => cheb(l, sq) <= NR.lampRadius) || G.pots.some(x => x.left > 0 && cheb(x.sq, sq) <= 1);   // кипящий котёл греет соседей
  let dnDirty = false;

  const assetCfg = k => Object.assign({ min: XR.minPrice, max: XR.maxPrice, startPrices: XR.startPrices }, k === 'cc' ? XR.chess : {});
  function newExchange() {
    const mk = k => { const h = [rnd(assetCfg(k).startPrices)]; while (h.length < XR.histLen) h.push(stepPrice(k, h[h.length - 1])); return { p: h[h.length - 1], h }; };
    return { cc: mk('cc'), kc: mk('kc'), hold: { 1: { cc: 0, kc: 0 }, '-1': { cc: 0, kc: 0 } } };
  }
  function initDN() {
    if (!G.shards) G.shards = { 1: 0, '-1': 0 };
    for (const k of ['crystals', 'candles', 'bees', 'lamps', 'marks', 'beeHits', 'beeEat', 'newCrystals']) if (!G[k]) G[k] = [];
    if (!G.ex) G.ex = newExchange();
    if (!G.food) G.food = { 1: HR.max, '-1': HR.max };
    if (!G.starve) G.starve = { 1: 0, '-1': 0 };
    if (!G.pots) G.pots = [];
    for (const k of ['hn', 'insp', 'inspCd', 'inspBig', 'diag', 'diagWait']) if (!G[k]) G[k] = { 1: 0, '-1': 0 };
    if (!G.bliz) G.bliz = { warn: 0, left: 0 };
    if (!G.rain) G.rain = { len: 0, period: 0, thunder: false };
    for (const k of ['puddles', 'piles', 'boots', 'sink']) if (!G[k]) G[k] = [];
    G.cBoard = G.state.board.slice();
  }
  function stepPrice(k, p) {
    const cfg = assetCfg(k), mid = k === 'cc' ? (cfg.min + cfg.max) / 2 : 1.5;
    const pDown = Math.max(.12, Math.min(.88, .5 + (p - mid) * (k === 'cc' ? .35 : .16))), dir = Math.random() < pDown ? -1 : 1, r = Math.random();
    const n = r < .22 ? 0 : r < .86 ? 1 : (k === 'cc' || r < .97) ? 2 : 3;
    let np = p + dir * n * .5;
    if (k !== 'cc') {
      if (np > XR.softMax && np > p && Math.random() > .22) np = Math.max(p, XR.softMax);      // выше 2.5 — редко
      if (np > 3 && Math.random() > .3) np = 3;                                                // 3.5 — совсем редко
    }
    return Math.max(cfg.min, Math.min(cfg.max, Math.round(np * 2) / 2));
  }
  function stepExchange() {
    if (!XR.enabled || !G.ex || G.tick % XR.updateEvery !== 0) return;
    for (const k of ['cc', 'kc']) { const a = G.ex[k]; a.p = stepPrice(k, a.p); a.h.push(a.p); while (a.h.length > XR.histLen) a.h.shift(); }
    toast('📈 Курс на бирже обновился.');
  }
  /* свечи и метки едут вместе с фигурой; съели фигуру — свеча гаснет */
  function moveTrack(sq, ob, nb, taken) {
    const P = ob[sq]; if (nb[sq] === P) return sq;
    let best = -1, bd = 99;
    for (let t = 0; t < 64; t++) if (nb[t] === P && ob[t] !== P && !taken.includes(t)) { const d = cheb(sq, t); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function candleSync() {
    const nb = G.state.board, ob = G.cBoard; G.cBoard = nb.slice();
    if (!ob) return;
    if (G.candles.length) { const out = []; for (const sq of G.candles) { const t = moveTrack(sq, ob, nb, out); if (t >= 0) out.push(t); } G.candles = out; }
    if (G.boots.length) { const out = []; for (const sq of G.boots) { const t = moveTrack(sq, ob, nb, out); if (t >= 0) out.push(t); } G.boots = out; }
    if (G.marks.length) { const out = []; for (const m of G.marks) { const t = moveTrack(m.sq, ob, nb, out.map(x => x.sq)); if (t >= 0) out.push({ sq: t, by: m.by }); } G.marks = out; }
  }
  /* выбор клетки для предмета (свеча, лампа, индикатор) */
  function startPick(id, set, msg) {
    cancelCast(); ui.placing = false; clearSel(false);
    ui.pick = { id }; ui.targetSet = new Set(set); render(); toast(msg); return 'pending';
  }
  function lampSpots(color) {
    const set = new Set(), b = G.state.board;
    for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === color)
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const r = (sq >> 3) + dr, c = (sq & 7) + dc; if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        const t = r * 8 + c; if (!b[t] && !G.lamps.includes(t) && !potAt(t)) set.add(t);
      }
    return set;
  }
  function applyPick(id, sq, from) {
    candleSync();
    const c = G.player, inv = G.inv[c], it = inv.items.find(x => x.id === id), b = G.state.board;
    if (!it || it.n <= 0) { render(); return; }
    let msg = '';
    if (id === 'candle' && b[sq] && Math.sign(b[sq]) === c && !G.candles.includes(sq)) { G.candles.push(sq); msg = '🕯 Свеча зажжена.'; }
    else if (id === 'lamp' && !b[sq] && !G.lamps.includes(sq)) { G.lamps.push(sq); msg = '🏮 Лампа стоит: рядом (радиус ' + NR.lampRadius + ') никто не мёрзнет.'; }
    else if (id === 'pot' && !b[sq] && !potAt(sq) && !G.lamps.includes(sq)) { G.pots = G.pots.filter(x => x.by !== c); G.pots.push({ sq, by: c, left: 0, dish: null }); msg = '🍲 Котёл стоит. Нажми на него на доске, чтобы положить еду.'; }
    else if (id === 'indicator' && b[sq] && Math.sign(b[sq]) === -c) { G.marks.push({ sq, by: c }); msg = '📡 Метка: эта фигура будет видна ночью.'; }
    else if (id === 'boots' && b[sq] && Math.sign(b[sq]) === c && !G.boots.includes(sq)) { G.boots.push(sq); G.sink = G.sink.filter(x => x.sq !== sq); msg = '👢 Башмачки надеты.'; }
    else if (id === 'sachok' && from != null && netTargets(from).includes(sq)) {
      it.cd = (IT('sachok') || {}).cooldown || 3;
      collectCrystal(c, sq); burst(sq, 'purple', 16); toast('🥅 Кристалл в сачке.'); renderAll(); return;
    }
    else if (id === 'rake' && from != null && rakeTargets(from).includes(sq)) {
      it.cd = (IT('rake') || {}).cooldown || 3;
      openPile(c, sq, true);
      const s1 = dnPending(); renderAll(); if (s1) endGame(s1); return;
    }
    else if (id === 'syringe' && from != null && syringeAim(from, c).includes(sq)) {
      it.cd = (IT('syringe') || {}).cooldown || 4;
      const s2 = useSyringe(c, from, sq); renderAll(); if (s2) endGame(s2); return;
    }
    else { render(); return; }
    it.n--; if (it.n <= 0) inv.items = inv.items.filter(x => x !== it);
    renderAll(); toast(msg + ' Осталось: ' + Math.max(0, it.n));
  }
  function collectLamp(sq) {
    if (!G.dn) return; const i = G.lamps.indexOf(sq); if (i < 0) return;
    G.lamps.splice(i, 1); toast('Лампа раздавлена.');
  }
  function collectBee(sq) {
    if (!G.dn) return; const i = G.bees.indexOf(sq); if (i < 0) return;
    G.bees.splice(i, 1); G.beeHits.push(sq); toast('🐝 Ужалила! Фигура получает 1 урон.');
  }
  /* ---- урон ночью/пчёлами ---- */
  function dnKill(sq) {
    const b = G.state.board.slice(), p = b[sq]; if (!p || Math.abs(p) === 6) return false;
    b[sq] = 0; if (inCheck(b, -G.state.turn)) { G.hp[sq] = 1; return false; }
    G.hp[sq] = 0; G.cosmic = G.cosmic.filter(x => x !== sq);
    for (const c of [1, -1]) if (G.pending[c] && G.pending[c].sq === sq) G.pending[c] = null;
    G.hand.push({ id: ++G.uid, piece: p, by: -Math.sign(p) }); G.popId = G.uid;
    G.state = Object.assign({}, G.state, { board: b }); G.keys[G.keys.length - 1] = posKey(G.state); dnDirty = true;
    return true;
  }
  function dnDamage(sq, n, mode) {
    const p = G.state.board[sq]; if (!p || Math.abs(p) === 6) return;
    G.hp[sq] = (G.hp[sq] || maxHp(p)) - n; burst(sq, mode, 10);
    if (G.hp[sq] <= 0) dnKill(sq);
  }
  function swarmFx(sq) {
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5;
    for (let i = 0; i < 9; i++) {
      const e = document.createElement('div'), a = Math.random() * 6.28, R = 40 + Math.random() * 14;
      e.textContent = '🐝'; e.style.cssText = `position:absolute;pointer-events:none;z-index:9;left:${cx}%;top:${cy}%;font-size:${bwrap.offsetWidth / 22}px;margin:-1% 0 0 -1%`;
      fx.appendChild(e);
      e.animate([{ transform: `translate(${Math.cos(a) * R * 6}px,${Math.sin(a) * R * 6}px) scale(.6)`, opacity: 0 }, { transform: 'translate(0,0) scale(1.2)', opacity: 1, offset: .55 }, { transform: `translate(${(Math.random() - .5) * 20}px,${(Math.random() - .5) * 20}px) scale(1)`, opacity: 0 }], { duration: 1300, delay: i * 60, fill: 'both' }).onfinish = () => e.remove();
    }
  }
  function dnPending() {
    for (const sq of G.beeHits.splice(0)) dnDamage(sq, 1, 'metal');
    for (const e of G.beeEat.splice(0)) if (G.state.board[e.sq] === e.piece) { swarmFx(e.sq); dnKill(e.sq); }
    if (!dnDirty) return null;
    dnDirty = false; G.legal = computeLegal(G.state);
    return getStatus(G.state, G.legal, G.keys);
  }
  function crystalFall(sq) {
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5;
    const st = document.createElement('div');
    st.style.cssText = `position:absolute;pointer-events:none;z-index:9;left:${cx - .9}%;top:0;width:1.8%;height:${cy}%;border-radius:50%;background:linear-gradient(rgba(190,150,255,0),rgba(215,190,255,.95));filter:blur(1.2px)`;
    fx.appendChild(st);
    st.animate([{ transform: 'translateY(-100%)', opacity: 1 }, { transform: 'translateY(0)', opacity: 1, offset: .8 }, { transform: 'translateY(0)', opacity: 0 }], { duration: 950, easing: 'ease-in', fill: 'forwards' }).onfinish = () => st.remove();
    setTimeout(() => { if (G && fx.isConnected) burst(sq, 'purple', 16); }, 780);
  }
  function maybeSpawnCrystal() {
    if (G.crystals.length >= NR.crystalMax || Math.random() >= NR.crystalChance) return;
    const free = [], b = G.state.board;
    for (let i = 0; i < 64; i++) if (!b[i] && !G.coins.includes(i) && !G.crystals.includes(i)) free.push(i);
    if (!free.length) return;
    const sq = rnd(free); G.crystals.push(sq); G.newCrystals.push(sq); crystalFall(sq);
  }
  function collectCrystal(color, sq) {
    if (!G.dn) return;
    const i = G.crystals.indexOf(sq); if (i < 0) return;
    G.crystals.splice(i, 1); G.shards[color] = r2(G.shards[color] + NR.crystalValue);
    G.floats.push({ color, n: NR.crystalValue, kind: 'shard' }); G.flies.push({ sq, color, kind: 'shard' });
  }
  function addBees(n, max) {
    const b = G.state.board;
    while (n-- > 0 && G.bees.length < max) {
      const free = []; for (let i = 0; i < 64; i++) if (!b[i] && !G.bees.includes(i)) free.push(i);
      if (!free.length) return; G.bees.push(rnd(free));
    }
  }
  function startHoney() {
    G.honey = NR.honeyPlies; addBees(5, NR.honeyBeeMax);
    const e = document.createElement('div'); e.className = 'honeyban'; e.innerHTML = '🍯 Медовые дни! 🍯<small>сладко, пыльца и очень много пчёл</small>';
    document.body.appendChild(e); setTimeout(() => e.remove(), 3200);
  }
  /* ---------- ОСЕНЬ: листья, дожди, лужи, молнии, кучи листьев ---------- */
  const DROWN_PLIES = 6;
  const canDrown = p => [1, 2, 3, 4].includes(Math.abs(p));          // король и ферзь не тонут
  function spawnPiles() {
    const b = G.state.board, free = [];
    for (let i = 0; i < 64; i++) if (!b[i] && !G.piles.includes(i) && !G.puddles.includes(i) && !G.coins.includes(i)) free.push(i);
    let n = NR.pilesPerDawn;
    while (n-- > 0 && free.length && G.piles.length < NR.pilesMax) G.piles.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
    toast('🍂 Ночной ветер намёл кучи листьев. Наступи на кучу — что-то выпадет!');
  }
  function addPuddles(n) {
    const b = G.state.board, free = [];
    for (let i = 0; i < 64; i++) if (!b[i] && !G.puddles.includes(i)) free.push(i);
    while (n-- > 0 && free.length) { const sq = free.splice(Math.floor(Math.random() * free.length), 1)[0]; G.puddles.push(sq); G.coins = G.coins.filter(x => x !== sq); }
  }
  function rainPeriod() {
    const R = G.rain;
    R.thunder = Math.random() < NR.thunderChance;
    if (R.period === 2) { G.piles = []; G.dry = 0; addPuddles(NR.puddles); toast('🌧 Ливень не стихает: кучи листьев смыло, появились лужи! В них можно утонуть.'); }
    if (R.period === 3) { addPuddles(3); toast('🌊 Вода поднимается — всё слегка затопило!'); }
  }
  function bolt() {
    const b = G.state.board, occ = []; for (let i = 0; i < 64; i++) if (b[i]) occ.push(i);
    const sq = Math.random() < .5 && occ.length ? rnd(occ) : Math.floor(Math.random() * 64);
    boltFx(sq); toast('⚡ Молния ударила в ' + sqName(sq) + '!');
    dnDamage(sq, NR.boltDamage, 'blue');
    if (G.rain.period >= 3) for (let i = 0; i < 64; i++) if (i !== sq && G.state.board[i]) dnDamage(i, 1, 'blue');   // все в воде — бьёт током всех
  }
  function boltFx(sq) {
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5;
    let x = cx + (Math.random() - .5) * 24, pts = x.toFixed(1) + ',0';
    for (let i = 1; i < 6; i++) pts += ' ' + (cx + (x - cx) * (1 - i / 6) + (Math.random() - .5) * 9).toFixed(1) + ',' + (cy * i / 6).toFixed(1);
    const e = document.createElement('div');
    e.style.cssText = 'position:absolute;inset:0;z-index:11;pointer-events:none';
    e.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%"><polyline points="' + pts + ' ' + cx + ',' + cy + '" fill="none" stroke="#fff" stroke-width="1.1" style="filter:drop-shadow(0 0 3px #9ad0ff)"/></svg>';
    fx.appendChild(e);
    e.animate([{ opacity: 0, background: 'rgba(220,235,255,0)' }, { opacity: 1, background: 'rgba(220,235,255,.75)', offset: .1 }, { opacity: .3, offset: .25 }, { opacity: 1, background: 'rgba(220,235,255,.35)', offset: .4 }, { opacity: 0, background: 'rgba(220,235,255,0)' }], { duration: 900, fill: 'forwards' }).onfinish = () => e.remove();
  }
  function drownStep() {
    const b = G.state.board, keep = [];
    for (const sq of G.puddles) {
      const p = b[sq]; if (!p || !canDrown(p) || G.boots.includes(sq)) continue;
      if (Math.abs(p) === 1) { if (dnKill(sq)) { burst(sq, 'blue', 18); toast('💧 Пешка утонула в луже!'); } continue; }
      const old = G.sink.find(x => x.sq === sq && x.p === p), n = old ? old.n + 1 : 0;
      if (n >= DROWN_PLIES && dnKill(sq)) { burst(sq, 'blue', 18); toast('💧 Фигура утонула!'); continue; }
      if (!old) toast('💧 Фигура начала тонуть в луже на ' + sqName(sq) + '!');
      keep.push({ sq, p, n });
    }
    G.sink = keep;
  }
  function autumnStep(now, was) {
    const R = G.rain;
    if (now !== was) {
      if (R.len) {
        if (R.period >= R.len) {                                   // дождь кончился
          G.wet = R.period >= 3 ? 10 : 6; if (G.puddles.length) G.dry = NR.puddleDry;
          R.len = 0; R.period = 0; R.thunder = false; toast('🌈 Дождь закончился.');
        } else { R.period++; rainPeriod(); }
      } else if (Math.random() < NR.rainChance) {
        const r = Math.random(); R.len = r < .65 ? 1 : r < .9 ? 2 : 3; R.period = 1; toast('🌧 Пошёл дождь.'); rainPeriod();
      }
      if (!now && !(R.len && R.period >= 2)) spawnPiles();
    }
    if (R.len) { G.wet = R.period >= 3 ? 10 : 6; if (R.thunder && Math.random() < NR.boltChance) bolt(); }
    else {
      if (G.wet > 0) G.wet--;
      if (G.dry > 0 && --G.dry === 0) { G.puddles = []; G.sink = []; toast('Лужи высохли.'); }
    }
    drownStep();
  }
  /* что выпадает из кучи листьев; safe — собрано граблями (без уколов) */
  function openPile(color, sq, safe) {
    const i = G.piles.indexOf(sq); if (i < 0) return;
    G.piles.splice(i, 1); burst(sq, 'metal', 10);
    const table = [['money', 30], ['candle', 18], ['treat', 15], ['item', 17], ['prick', safe ? 0 : 17], ['syringe', NR.syringeChance]];
    let r = Math.random() * table.reduce((a, x) => a + x[1], 0), kind = 'money';
    for (const [k, w] of table) { if ((r -= w) < 0) { kind = k; break; } }
    if (kind === 'syringe' && itemCount(color, 'syringe')) kind = 'money';
    const who = 'В куче листьев: ';
    if (kind === 'money') { const n = 2 + Math.floor(Math.random() * 3); earn(color, n); toast(who + 'монеты +' + n); }
    else if (kind === 'candle') { giveItem(color, 'candle', 2); toast(who + 'две свечечки 🕯'); }
    else if (kind === 'item') { const id = rnd(['tooth', 'scroll', 'indicator', 'boots']); giveItem(color, id, 1); toast(who + ((IT(id) || {}).name || id) + '!'); }
    else if (kind === 'syringe') { giveItem(color, 'syringe', 1); toast(who + '💉 ЛЕГЕНДАРНЫЙ ШПРИЦ!'); }
    else if (kind === 'treat') {
      const p = G.state.board[sq];
      if (!safe && p && maxHp(p)) { G.hp[sq] = Math.min(maxHp(p), (G.hp[sq] || maxHp(p)) + 2); toast(who + 'вкусняшка 🍬 фигура подлечилась'); }
      else {
        const hurt = G.state.board.map((q, t) => ({ q, t })).filter(o => o.q && Math.sign(o.q) === color && maxHp(o.q) && (G.hp[o.t] || maxHp(o.q)) < maxHp(o.q));
        if (hurt.length) { const o = rnd(hurt); G.hp[o.t] = Math.min(maxHp(o.q), G.hp[o.t] + 2); toast(who + 'вкусняшка 🍬 раненая фигура подлечилась'); }
        else toast(who + 'вкусняшка 🍬 (лечить некого)');
      }
    }
    else { G.beeHits.push(sq); toast(who + 'шприц 💉 фигура укололась: −1 здоровья'); }
  }
  function collectPile(color, sq) { if (G.dn && G.piles.includes(sq)) openPile(color, sq, false); }
  const rakeTargets = from => G.piles.filter(t => cheb(from, t) === 1);
  function rayCells(from, dr, dc) {
    const out = [];
    for (let k = 1; k <= 2; k++) { const r = (from >> 3) + dr * k, c = (from & 7) + dc * k; if (r < 0 || r > 7 || c < 0 || c > 7) break; out.push(r * 8 + c); }
    return out;
  }
  const isFoe = (t, color) => { const p = G.state.board[t]; return !!p && Math.sign(p) === -color && Math.abs(p) !== 6; };
  function syringeAim(from, color) {            // клетки всех направлений, где есть кого уколоть
    const out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const cells2 = rayCells(from, dr, dc); if (cells2.some(t => isFoe(t, color))) out.push(...cells2);
    }
    return out;
  }
  /* второй шаг прицеливания: фигура выбрана — выбираем клетку/направление */
  const netTargets = from => G.crystals.filter(t => cheb(from, t) <= 2);
  function aimItem(id, from) {
    const set = id === 'rake' ? rakeTargets(from) : id === 'sachok' ? netTargets(from) : syringeAim(from, G.player);
    cancelCast(); ui.placing = false; clearSel(false);
    ui.pick = { id, from }; ui.targetSet = new Set(set); ui.sel = from; render();
    toast(id === 'sachok' ? 'Выбери кристалл не дальше 2 клеток (Esc — отмена)' : id === 'rake' ? 'Выбери кучу листьев рядом (Esc — отмена)' : 'Выбери направление удара (Esc — отмена)');
    return 'pending';
  }
  function stabFx(from, to) {                    // тонкий быстрый прокол
    const a = dispOf(from), z = dispOf(to), x1 = a.col * 12.5 + 6.25, y1 = a.row * 12.5 + 6.25, x2 = z.col * 12.5 + 6.25, y2 = z.row * 12.5 + 6.25;
    const e = document.createElement('div'); e.style.cssText = 'position:absolute;inset:0;z-index:11;pointer-events:none';
    const ln = (w, c) => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/>';
    e.innerHTML = '<svg viewBox="0 0 100 100" style="width:100%;height:100%">' + ln(2.2, 'rgba(255,70,130,.55)') + ln(.7, '#fff') + '</svg>';
    fx.appendChild(e);
    for (const l of e.querySelectorAll('line')) l.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0, offset: .4 }, { strokeDashoffset: -1 }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => e.remove(), 360);
  }
  function useSyringe(color, from, to) {
    const dr = Math.sign((to >> 3) - (from >> 3)), dc = Math.sign((to & 7) - (from & 7)), ray = rayCells(from, dr, dc);
    stabFx(from, ray[ray.length - 1]);
    for (const t of ray) if (isFoe(t, color)) { const v = G.state.board[t]; burst(t, 'purple', 12); dnDamage(t, 1, 'purple'); if (!G.state.board[t]) earn(color, valueOf(v) * _RULES.captureReward + capBonus(color)); }
    return dnPending();
  }

  function seasonStep(now, was) {
    const sn = G.season;
    if (sn === 'autumn') autumnStep(now, was);
    if (sn === 'winter' && now) {                                   // метель: сначала предупреждение
      const B = G.bliz;
      if (B.left > 0) { if (--B.left === 0) toast('🌤 Метель утихла.'); }
      else if (B.warn > 0) { if (--B.warn === 0) { B.left = NR.blizzardPlies; toast('🌨 МЕТЕЛЬ! Почти ничего не видно, кроме фигур со свечами.'); } else toast('⚠ Надвигается метель! Через ' + B.warn + ' хода.'); }
      else if (phaseLeft() > NR.blizzardWarn + 1 && Math.random() < NR.blizzardChance) { B.warn = NR.blizzardWarn; toast('⚠ Надвигается метель! Через ' + B.warn + ' хода.'); }
    }
    if (snowing() && G.tick % NR.coldEvery === 0) {                 // холод: фигуры вне тепла лампы мёрзнут
      const dmg = blizzard() ? NR.blizzardCold : NR.coldDamage, b = G.state.board; let any = false;
      for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.abs(b[sq]) !== 6 && !warmSq(sq)) { dnDamage(sq, dmg, 'blue'); any = true; }
      if (any) toast('❄ Холодно! Фигуры вне радиуса ламп мёрзнут.');
    }
    if (sn === 'spring' && !now) {                                  // пчёлы летают днём
      const b = G.state.board;
      if (!G.honey && phaseLeft() >= 4 && Math.random() < NR.honeyChance) startHoney();
      else if (G.honey > 0 && --G.honey === 0) { G.bees = G.bees.slice(0, NR.beeMax); toast('Медовые дни закончились.'); }
      G.bees = G.bees.map(sq => {
        if (Math.random() > .65) return sq;
        const opts = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const r = (sq >> 3) + dr, c = (sq & 7) + dc; if (r < 0 || r > 7 || c < 0 || c > 7 || (!dr && !dc)) continue; const t = r * 8 + c; if (!b[t] && !G.bees.includes(t)) opts.push(t); }
        return opts.length ? rnd(opts) : sq;
      });
      if (G.honey > 0) addBees(2, NR.honeyBeeMax);
      else if (Math.random() < NR.beeChance) addBees(1, NR.beeMax);
    }
  }
  function botLamp() {
    const c = -G.player, cost = (IT('lamp') || {}).cost || 2; if (G.money[c] < cost) return;
    const b = G.state.board, spots = [...lampSpots(c)]; if (!spots.length) return;
    const n = t => b.reduce((a, p, sq) => a + (p && Math.sign(p) === c && cheb(t, sq) <= NR.lampRadius ? 1 : 0), 0);
    spots.sort((x, y) => n(y) - n(x)); G.lamps.push(spots[0]); G.money[c] = r2(G.money[c] - cost);
  }
  function dnStep() {
    if (!G || !G.dn) return null;
    const was = isNight(); G.tick++; const now = isNight();
    if (now) G.honey = 0;
    if (now && !was) { G.bees = []; toast(G.season === 'winter' ? '🌙 Ночь, идёт снег. Холодно — нужна лампа и свечи!' : '🌙 Наступила ночь. Темно — ставь свечи! С неба падают осколки.'); }
    if (!now && was) {
      const n = G.crystals.length; for (const sq of G.crystals) burst(sq, 'purple', 20); G.crystals = []; G.bliz = { warn: 0, left: 0 };
      toast('☀ Рассвет.' + (n ? ' Несобранные осколки лопнули.' : ''));
    }
    if (now) maybeSpawnCrystal();
    if (now && !was && G.season === 'winter' && !G.hot && !G.online) botLamp();
    seasonStep(now, was);
    if (G.season !== 'autumn' && G.puddles.length) { if (G.dry > 0 && --G.dry === 0) { G.puddles = []; G.sink = []; toast('Лужи высохли.'); } else drownStep(); }
    stepExchange();
    hungerStep(-G.state.turn);
    inspStep(-G.state.turn);
    magicStep(-G.state.turn);
    eduStep(-G.state.turn);
    moodStep(-G.state.turn);
    Mail.step(-G.state.turn);
    blackStep();
    Internet.step(-G.state.turn);
    if (!G.hot && !G.online && G.state.turn === G.player && Math.random() < NR.botShardChance) G.shards[-G.player] = r2(G.shards[-G.player] + 1);   // бот пополняет осколки сам
    return dnPending();
  }
  /* ---- слой ночи, снег, лепестки ---- */
  const PFX = { cv: null, mode: '', parts: [], raf: 0, bliz: false };
  window.pfxSet = (mode, bliz, canvas) => pfxSet(mode, bliz, canvas);   // этим же пользуется режим на четверых
  function pfxSet(mode, bliz, canvas) {
    const cv0 = canvas || $('#pfx'); if (!cv0) return;
    PFX.bliz = !!bliz;
    if (PFX.mode === mode && PFX.cv === cv0) return;
    PFX.cv = cv0;
    PFX.mode = mode; cancelAnimationFrame(PFX.raf); PFX.parts = [];
    if (!mode) { PFX.cv.classList.add('hidden'); return; }
    PFX.cv.classList.remove('hidden');
    const loop = () => {
      const cv = PFX.cv, dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
      if (!W) { PFX.raf = requestAnimationFrame(loop); return; }
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const want = PFX.mode === 'snow' ? (PFX.bliz ? 280 : 70) : PFX.mode === 'honey' ? 110 : PFX.mode === 'rain' ? 130 : PFX.mode === 'leaves' ? 14 : 30;
      while (PFX.parts.length < want) PFX.parts.push({ x: Math.random() * W, y: Math.random() * H, r: .6 + Math.random() * 2.2, v: .4 + Math.random() * 1.2, ph: Math.random() * 6.28 });
      if (PFX.parts.length > want) PFX.parts.length = want;
      const t = Pause.now() / 1000;
      for (const q of PFX.parts) {
        if (PFX.mode === 'snow') {
          const wind = PFX.bliz ? 3.2 + Math.sin(t * .8) * 1.2 : .35 * Math.sin(t + q.ph);
          q.y += q.v * (PFX.bliz ? 2.4 : 1) * (W / 380); q.x += wind * (W / 380);
          if (q.y > H + 4) { q.y = -4; q.x = Math.random() * W; } if (q.x > W + 4) q.x = -4; if (q.x < -4) q.x = W + 4;
          ctx.globalAlpha = PFX.bliz ? .85 : .75; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (W / 380), 0, 6.28); ctx.fill();
        } else if (PFX.mode === 'rain') {
          q.y += (6 + q.v * 4) * (W / 380); q.x -= 1.2 * (W / 380);
          if (q.y > H) { q.y = -12; q.x = Math.random() * (W + 40); }
          ctx.globalAlpha = .45; ctx.strokeStyle = '#bcd8ff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - 2.4, q.y + 11); ctx.stroke();
        } else if (PFX.mode === 'leaves') {
          q.y += q.v * .45 * (W / 380); q.x += Math.sin(t * 1.2 + q.ph) * .8;
          if (q.y > H + 8) { q.y = -8; q.x = Math.random() * W; }
          const z = (3 + q.r * 1.5) * (W / 380);
          ctx.globalAlpha = .85; ctx.fillStyle = ['#d9731f', '#b8451c', '#e0a526'][Math.floor(q.ph) % 3];
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.sin(t + q.ph) * 1.4 + q.ph); ctx.beginPath(); ctx.ellipse(0, 0, z, z * .5, 0, 0, 6.28); ctx.fill(); ctx.restore();
        } else {
          q.y -= q.v * .25 * (W / 380); q.x += Math.sin(t * .9 + q.ph) * .3;
          if (q.y < -6) { q.y = H + 6; q.x = Math.random() * W; }
          const a = .25 + .55 * Math.abs(Math.sin(t * 1.6 + q.ph)), sz = q.r * 1.3 * (W / 380);
          ctx.globalAlpha = a; ctx.fillStyle = PFX.mode === 'honey' ? (q.ph > 3.2 ? '#ffc21a' : '#ffe680') : q.ph > 3.2 ? '#ffd1ea' : '#fff3fa'; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ph + t * .3);
          ctx.beginPath(); ctx.moveTo(0, -sz * 1.6); ctx.lineTo(sz * .5, 0); ctx.lineTo(0, sz * 1.6); ctx.lineTo(-sz * .5, 0); ctx.closePath(); ctx.fill(); ctx.restore();
        }
      }
      ctx.globalAlpha = 1; PFX.raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function renderNight() {
    const n = $('#night'), badge = $('#phase'); if (!n || !badge) return;
    if (!G || !G.dn) { n.classList.remove('on', 'bliz'); badge.classList.add('hidden'); bwrap.removeAttribute('data-season'); pfxSet(''); return; }
    const night = isNight(), sc = SEASONS[G.season] || SEASONS.autumn, bl = blizzard();
    bwrap.dataset.season = G.season || 'autumn';
    badge.classList.remove('hidden');
    badge.textContent = sc.ic + ' ' + (night ? '🌙 ' : '☀ ') + phaseLeft() + (G.bliz && G.bliz.warn > 0 && night ? ' ⚠' : '') + (bl ? ' 🌨' : '') + (G.honey > 0 && !night ? ' 🍯' : '');
    bwrap.classList.toggle('honey', G.honey > 0 && !night);
    const raining = G.season === 'autumn' && G.rain && G.rain.len > 0;
    if (raining) badge.textContent += ' 🌧';
    bwrap.classList.toggle('flood', !!raining && G.rain.period >= 3);
    bwrap.classList.toggle('raining', !!raining);
    badge.title = sc.n + '. ' + (night ? 'Ночь: ходов до рассвета ' : 'День: ходов до ночи ') + phaseLeft();
    pfxSet(snowing() ? 'snow' : G.season === 'spring' ? (G.honey > 0 && !night ? 'honey' : 'petals') : raining ? 'rain' : G.season === 'autumn' && !night ? 'leaves' : '', bl);
    if (night) {
      const lights = lightSqs().map(sq => dispOf(sq)), R = bl ? 1.0 : 1.75, dark = bl ? .995 : NR.darkness;
      const hole = lights.map(l => `<circle cx="${l.col + .5}" cy="${l.row + .5}" r="${R}" fill="url(#nh)"/>`).join('');
      const warm = lights.map(l => `<circle class="nwarm" cx="${l.col + .5}" cy="${l.row + .5}" r="${R}" fill="url(#nw)"/>`).join('');
      const rings = snowing() ? G.lamps.map(sq => ({ sq, r: NR.lampRadius })).concat(G.pots.filter(x => x.left > 0).map(x => ({ sq: x.sq, r: 1 }))).map(({ sq, r }) => { const d = dispOf(sq), z = r + .5; return `<rect class="lring" x="${d.col + .5 - z}" y="${d.row + .5 - z}" width="${2 * z}" height="${2 * z}" rx=".4"/>`; }).join('') : '';
      const seeAll = itemCount(G.player, 'locator') > 0;
      const hints = G.crystals.filter(sq => !litSq(sq)).map(sq => { const d = dispOf(sq); if (seeAll) return `<img class="cloc" alt="" src="${PNG}shard.png" style="left:${d.col * 12.5}%;top:${d.row * 12.5}%">`; return `<i class="chint" style="left:${(d.col + .5) * 12.5}%;top:${(d.row + .5) * 12.5}%"></i>`; }).join('');
      const marked = G.marks.filter(m => m.by === G.player && G.state.board[m.sq]).map(m => { const d = dispOf(m.sq); return `<img class="mpc" alt="" src="${pimg(G.state.board[m.sq])}" style="left:${d.col * 12.5}%;top:${d.row * 12.5}%">`; }).join('');
      n.innerHTML = '<svg viewBox="0 0 8 8" preserveAspectRatio="none"><defs>' +
        '<radialGradient id="nh"><stop offset="0" stop-color="#000"/><stop offset=".78" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="nw"><stop offset="0" stop-color="#ffd58a" stop-opacity=".38"/><stop offset=".7" stop-color="#ff9d4a" stop-opacity=".13"/><stop offset="1" stop-color="#ff8a30" stop-opacity="0"/></radialGradient>' +
        '<mask id="nm" maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="8"><rect width="8" height="8" fill="#fff"/>' + hole + '</mask></defs>' +
        '<rect width="8" height="8" fill="rgb(3,4,16)" fill-opacity="' + dark + '" mask="url(#nm)"/>' + warm + rings + '</svg><div class="ngrid"></div>' + hints + marked;
    }
    n.classList.toggle('on', night); n.classList.toggle('bliz', bl);
  }
  /* ---- колесо времени года (в начале партии, когда готовы все) ---- */
  function showWheel(preset) {
    const w = $('#wheel'), svg = $('#wsvg'); if (!w) { G.waitWheel = false; return; }
    const ic = ['❄', '🌸', '☀', '🍂'], cl = SEASON_LIST.map(k => SEASONS[k].col);
    const pt = (a, r) => (r * Math.sin(a * Math.PI / 180)).toFixed(2) + ' ' + (-r * Math.cos(a * Math.PI / 180)).toFixed(2);
    let g = '';
    for (let i = 0; i < 4; i++) {
      const a0 = i * 90 - 45, a1 = i * 90 + 45;
      g += `<path d="M0 0 L${pt(a0, 96)} A96 96 0 0 1 ${pt(a1, 96)} Z" fill="${cl[i]}" stroke="#2b2417" stroke-width="3"/>` +
        `<text x="${pt(i * 90, 62).split(' ')[0]}" y="${(+pt(i * 90, 62).split(' ')[1] + 9).toFixed(1)}" text-anchor="middle" font-size="26" transform="rotate(0)">${ic[i]}</text>`;
    }
    svg.innerHTML = '<g id="wrot">' + g + '</g><circle r="9" fill="#2b2417"/>';
    const rot = $('#wrot'); rot.style.transition = 'none'; rot.style.transform = 'rotate(0deg)';
    const need = G.hot ? [1, 2] : [1], ready = new Set(), btns = $('#wbtns'), msg = $('#wmsg');
    msg.textContent = G.hot ? 'Оба игрока нажмите «Готов» — колесо определит время года на всю партию.' : 'Нажми «Готов» — колесо определит время года на всю партию.';
    w.classList.remove('hidden');
    btns.innerHTML = need.map(i => `<button class="btn small" data-r="${i}">${G.hot ? 'Игрок ' + i + ': ' : ''}Готов</button>`).join('');
    let spinning = false;
    btns.onclick = e => {
      const b = e.target.closest('[data-r]'); if (!b || spinning) return;
      ready.add(+b.dataset.r); b.disabled = true; b.textContent = (G.hot ? 'Игрок ' + b.dataset.r + ': ' : '') + 'готов ✓';
      if (ready.size < need.length) return;
      spinning = true; msg.textContent = 'Крутится…';
      const idx = preset >= 0 ? preset : Math.floor(Math.random() * 4), deg = 360 * 5 + ((360 - idx * 90) % 360) + (Math.random() * 50 - 25);
      rot.style.transition = 'transform 4s cubic-bezier(.12,.6,.12,1)'; rot.style.transform = 'rotate(' + deg + 'deg)';
      const id = G.id;
      setTimeout(() => {
        if (!G || G.id !== id) return;
        const k = SEASON_LIST[idx], sc = SEASONS[k]; msg.innerHTML = '<b style="color:' + sc.col + ';font-size:26px">' + sc.ic + ' ' + sc.n + '</b><br>' + sc.info;
        setTimeout(() => {
          if (!G || G.id !== id) return;
          w.classList.add('hidden'); G.season = k; G.waitWheel = false; if (!G.online) { G.shop = null; rollShop(true); }
          toast(sc.ic + ' ' + sc.n + ': ' + sc.info); renderAll();
          if (G.state.turn !== G.player) scheduleBot();
        }, 2600);
      }, 4300);
    };
  }
  /* ---- биржа ---- */
  const EX_ASSETS = [{ k: 'cc', name: 'Чесс коин', icon: 'png/ex-chess.png', col: '#ffd84a', cur: 'монеты' }, { k: 'kc', name: 'Космо коин', icon: 'png/ex-cosmo.png', col: '#c77dff', cur: 'осколки' }];
  function spark(a, col, k) {
    const cfg = assetCfg(k), W = 320, H = 128, h = (a.h.length > 1 ? a.h : [a.h[0], a.h[0]]).slice(-XR.histLen);
    const x = i => 16 + i * (W - 32) / (h.length - 1), y = v => 20 + (cfg.max - v) / (cfg.max - cfg.min) * (H - 34);
    const pts = h.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
    let g = '<polyline fill="none" stroke="' + col + '" stroke-width="3.5" stroke-linejoin="round" points="' + pts + '"/>';
    h.forEach((v, i) => {
      const last = i === h.length - 1;
      g += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="' + (last ? 6 : 3.5) + '" fill="' + (last ? '#fff' : col) + '"/>' +
        '<text x="' + x(i) + '" y="' + (y(v) - 8) + '" text-anchor="middle" font-size="' + (last ? 15 : 12) + '" font-weight="' + (last ? 900 : 600) + '" fill="' + (last ? '#fff' : '#cfc6a8') + '">' + fmt(v) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="spark">' + g + '</svg>';
  }
  function exHtml() {
    const c = G.player, hold = G.ex.hold[c];
    let h = '<h3>Биржа</h3><p class="exbal">Монеты: <b>' + fmt(G.money[c]) + '</b> · Осколки: <b>' + fmt(G.shards[c]) + '</b> ◆</p>';
    for (const A of EX_ASSETS) {
      const a = G.ex[A.k], prev = a.h.length > 1 ? a.h[a.h.length - 2] : a.p, d = a.p - prev;
      h += '<div class="exrow"><div class="exhead"><img src="' + A.icon + '" alt=""><b>' + A.name + '</b><span class="exp">' + fmt(a.p) + ' <small>' + A.cur + '</small> <i class="' + (d > 0 ? 'up' : d < 0 ? 'dn' : '') + '">' + (d > 0 ? '▲' : d < 0 ? '▼' : '•') + '</i></span></div>' +
        spark(a, A.col, A.k) + '<div class="exown">У тебя: <b>' + hold[A.k] + '</b> шт. · стоимость ' + fmt(hold[A.k] * a.p) + ' ' + A.cur + '</div><div class="exbtns">' +
        '<button class="btn small" data-ex="buy:' + A.k + ':1">Купить 1</button><button class="btn small" data-ex="buy:' + A.k + ':5">Купить 5</button>' +
        '<button class="btn small ghost" data-ex="sell:' + A.k + ':1">Продать 1</button><button class="btn small ghost" data-ex="sell:' + A.k + ':all">Продать всё</button></div></div>';
    }
    return h + '<p class="shnote">Чесс коин — за монеты, Космо коин — за осколки. Покупка и продажа ход не тратят. Новый курс через ходов: ' + Math.ceil((XR.updateEvery - G.tick % XR.updateEvery) / 2) + ' (меняется раз в ' + XR.updateEvery / 2 + ' хода).</p><div class="btns"><button class="btn ghost" id="exClose">Закрыть</button></div>';
  }
  function openExchange() {
    if (!G || G.over || !G.dn) return;
    if (blockedBuy(G.player)) { diagToast(); return; }
    if (!myTurn()) { toast('Биржа открыта только в твой ход.'); return; }
    modal('<div id="exBody"></div>', (box, close) => {
      box.classList.add('wide');
      const paint = () => { box.querySelector('#exBody').innerHTML = exHtml(); };
      box.onclick = e => {
        if (e.target.closest('#exClose')) { box.classList.remove('wide'); box.onclick = null; close(); renderAll(); return; }
        const b = e.target.closest('[data-ex]'); if (!b) return;
        if (!myTurn()) { toast('Сейчас не твой ход.'); return; }
        const [act, k, n] = b.dataset.ex.split(':'), c = G.player, a = G.ex[k], hd = G.ex.hold[c], wal = k === 'kc' ? G.shards : G.money, nm = k === 'kc' ? 'осколков' : 'монет';
        if (act === 'buy') {
          const q = +n, cost = r2(a.p * q);
          if (wal[c] + 1e-9 < cost) { toast('Не хватает ' + nm + ': ' + fmt(cost) + '.'); return; }
          wal[c] = r2(wal[c] - cost); hd[k] += q;
        } else if (act === 'sell') {
          const q = n === 'all' ? hd[k] : +n; if (q <= 0 || hd[k] < q) { toast('Нечего продавать.'); return; }
          hd[k] -= q; wal[c] = r2(wal[c] + a.p * q);
        }
        renderAll(); paint();
      };
      paint();
    });
  }
  $('#btnEx').onclick = openExchange;
  $('#wquit').onclick = () => { leaveGame(); show('menu'); };

  /* ---------- ПОКУПКА КОРОЛЯ ----------
     Королей может быть сколько угодно. Пока у игрока один король — обычные шахматы (шах, мат).
     Если королей больше одного — короли просто фигуры: их можно съесть, шаха нет.
     Король не может стоять и ходить на битых клетках. Падает на любую клетку (можно со взятием),
     кроме клеток рядом с вражескими королями и клеток под боем. */
  const kingUnlocked = () => G.state.full > _RULES.kingMinFullMoves;
  function kingSpots(color) {
    const b = G.state.board, enemyKings = [];
    for (let i = 0; i < 64; i++) if (b[i] === -color * 6) enemyKings.push(i);
    const spots = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p && Math.sign(p) === color) continue;                          // на свои фигуры нельзя
      if (p === -color * 6 && enemyKings.length < 2) continue;            // единственного вражеского короля съесть нельзя
      const r = sq >> 3, c = sq & 7;
      if (enemyKings.some(k => k !== sq && Math.abs((k >> 3) - r) <= 1 && Math.abs((k & 7) - c) <= 1)) continue;   // рядом с вражеским королём
      const nb = b.slice(); nb[sq] = color * 6;
      if (isAttacked(nb, sq, -color)) continue;                           // клетка под боем
      spots.push(sq);
    }
    return spots;
  }
  function updateKingBtn() {
    const btn = $('#btnKing'), hint = $('#kingHint');
    if (!G || !btn) return;
    const cost = kingPrice(), kt = btn.querySelector('.kt');
    if (ui.placing) { kt.textContent = 'ОТМЕНА'; btn.disabled = false; btn.classList.remove('go'); hint.textContent = 'Выбери подсвеченную клетку'; return; }
    kt.textContent = 'КУПИТЬ';
    if (!kingUnlocked()) { btn.disabled = true; btn.classList.remove('go'); hint.textContent = 'Король: ' + fmt(cost) + curSym() + ' · откроется после ' + _RULES.kingMinFullMoves + ' хода'; return; }
    btn.disabled = false;
    const can = wallet(G.player) >= cost && myTurn() && !G.over;
    btn.classList.toggle('go', can);
    hint.textContent = 'Король: ' + fmt(cost) + curSym() + (wallet(G.player) < cost ? ' · не хватает ' + fmt(cost - wallet(G.player)) : '');
  }
  function endPlacing() { ui.placing = false; ui.targetSet = new Set(); if (G) { render(); updateKingBtn(); } }
  $('#btnKing').onclick = () => {
    if (!G || G.over || G.busy) return;
    if (ui.placing) { endPlacing(); return; }
    if (!kingUnlocked()) return;
    if (G.sand) { toast('Сначала закончи три хода.'); return; }
    if (blockedBuy(G.player)) { diagToast(); return; }
    if (G.forced[G.player]) { toast('Шах с рулетки: сначала сходи королём.'); return; }
    if (!myTurn()) { toast('Короля можно купить только в свой ход.'); return; }
    if (wallet(G.player) < kingPrice()) { toast('Не хватает ' + curName() + ': король стоит ' + fmt(kingPrice()) + curSym() + '.'); return; }
    clearSel(false);
    const spots = kingSpots(G.player);
    if (!spots.length) { toast('Некуда приземлиться — ход не потрачен, деньги целы.'); return; }
    ui.placing = true; ui.targetSet = new Set(spots); render(); updateKingBtn();
    toast('Выбери клетку, куда упадёт король');
  };
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && G && ui.placing) endPlacing();
    if (e.key === 'Escape' && G && ui.pick) { ui.pick = null; ui.targetSet = new Set(); render(); }
    if (e.key === 'Escape' && G && ui.cast) cancelCast();
    if (e.key === 'Escape' && G && ui.lapse && ui.lapse.resolve) ui.lapse.resolve(-1);
    if (e.key === 'Escape' && G && ui.fist) ui.fist.cancel();
    if (G && ui.fist && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) ui.fist.press(); return; }
    if (G && !G.over && !promoOpen && $('#modal').classList.contains('hidden') && !e.repeat && /^[1-9]$/.test(e.key) && +e.key <= _SR.maxSkills) clickSkill(+e.key - 1);
  });

  async function doBuyKing(sq) {
    const id = G.id, color = G.state.turn;
    G.busy = true; G.skip = false;
    await asteroidFall(sq);
    if (!G || G.id !== id) { resetFx(); return; }
    const s = G.state, nb = s.board.slice(), cap = nb[sq];
    nb[sq] = color * 6; G.hp[sq] = 0;
    let castle = s.castle;
    if (sq === 60) castle &= ~3; else if (sq === 4) castle &= ~12; else if (sq === 63) castle &= ~1; else if (sq === 56) castle &= ~2; else if (sq === 7) castle &= ~4; else if (sq === 0) castle &= ~8;
    const ns = { board: nb, turn: -color, castle, ep: -1, half: 0, full: s.full + (color === -1 ? 1 : 0) };
    spendCur(color, kingPrice());
    if (cap) { G.hand.push({ id: ++G.uid, piece: cap, by: color }); G.popId = G.uid; earn(color, valueOf(cap) * _RULES.captureReward + capBonus(color)); }
    G.cosmic = G.cosmic.filter(x => x !== sq); G.cosmic.push(sq);
    G.state = ns; G.keys.push(posKey(ns)); G.last = { from: -1, to: sq }; afterPly(color, -1, sq); G.legal = computeLegal(ns);
    collectCoin(color, sq);
    const chk = inCheck(nb, ns.turn);
    G.moves.push('K@' + (cap ? 'x' : '') + sqName(sq) + (chk ? (G.legal.length ? '+' : '#') : ''));
    if (chk) earn(color, _RULES.checkReward);
    ui.sel = -1; ui.targetSet = new Set(); ui.placing = false;
    const st = getStatus(ns, G.legal, G.keys);
    render(); renderTrays(); renderMoves(); renderStatus();
    const ke = cells[dispOf(sq).d].querySelector('.pc');
    if (ke) ke.animate([{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(.9)', opacity: 1, offset: .55 }, { transform: 'scale(1)' }], { duration: 650, easing: 'ease-out' });
    shake(bwrap, 16);
    await explosion(sq, true);
    if (!G || G.id !== id) { resetFx(); return; }
    resetFx(); G.busy = false; G.skip = false;
    afterMove(st);
  }
  /* Падение синего астероида: летит сверху на клетку, на экране появляется картинка png/king-fall.png, играет звук */
  async function asteroidFall(sq) {
    const rc = cells[dispOf(sq).d].getBoundingClientRect();
    const tx = rc.left + rc.width / 2, ty = rc.top + rc.height / 2, vw = window.innerWidth;
    const x0 = tx + Math.min(vw * .35, 420), y0 = -170, dur = 1700;
    const ang = Math.atan2(ty - y0, tx - x0) * 180 / Math.PI;
    const ast = document.createElement('div');
    ast.className = 'asteroid'; ast.innerHTML = '<div class="atail"></div><div class="ahead"></div>';
    document.body.appendChild(ast);
    ast.animate([{ transform: `translate(${x0}px,${y0}px) rotate(${ang}deg)` }, { transform: `translate(${tx}px,${ty}px) rotate(${ang}deg)` }],
      { duration: dur, easing: 'cubic-bezier(.45,0,.85,.5)', fill: 'forwards' });
    const pic = document.createElement('img');
    pic.id = 'kingfall'; pic.src = PNG + 'king-fall.png'; pic.alt = '';
    document.body.appendChild(pic);
    pic.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .15 },
      { opacity: 1, transform: 'translate(-50%,-50%) scale(1.06)', offset: .9 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.25)' }], { duration: dur + 250, fill: 'forwards' });
    asteroidSound();
    await sleep(dur);
    ast.remove();
    const fl = document.createElement('div'); fl.className = 'screenflash'; document.body.appendChild(fl);
    fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => fl.remove();
    setTimeout(() => pic.remove(), 300);
  }
  function asteroidSound() {
    let fell = false;
    const fallback = () => { if (fell) return; fell = true; whooshSound(); };
    try { const a = new Audio('sounds/asteroid.mp3'); a.volume = .9; a.onerror = fallback; a.play().catch(fallback); } catch (e) { fallback(); }
  }
  function whooshSound() {          // запасной звук полёта (свист вниз), если нет файла sounds/asteroid.mp3
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime, dur = 1.7;
      const n = actx.sampleRate * dur, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = actx.createBufferSource(); src.buffer = buf;
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.setValueAtTime(3200, t0); bp.frequency.exponentialRampToValueAtTime(260, t0 + dur);
      const g = actx.createGain(); g.gain.setValueAtTime(.02, t0); g.gain.linearRampToValueAtTime(.8, t0 + dur * .9); g.gain.linearRampToValueAtTime(0, t0 + dur);
      src.connect(bp); bp.connect(g); g.connect(actx.destination); src.start(t0);
      const o = actx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(900, t0); o.frequency.exponentialRampToValueAtTime(90, t0 + dur);
      const og = actx.createGain(); og.gain.setValueAtTime(.0, t0); og.gain.linearRampToValueAtTime(.25, t0 + dur * .85); og.gain.linearRampToValueAtTime(0, t0 + dur);
      o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0 + dur);
    } catch (e) {}
  }
  function botBuyKing() {
    const col = -G.player, cost = kingPrice();
    if (!kingUnlocked() || blockedBuy(col) || wallet(col) < cost || Math.random() >= _RULES.botBuyKingChance) return false;
    const spots = kingSpots(col); if (!spots.length) return false;
    const b = G.state.board;
    spots.sort((x, y) => (valueOf(b[y]) - valueOf(b[x])) || (Math.random() - .5));
    doBuyKing(spots[0]);
    return true;
  }

  /* ---------- ВЫКУП ФИГУРЫ ----------
     Выкупается своя съеденная фигура (лежит в верхнем ряду «руки»). Ход тратится, пешки нельзя.
     Ставить можно на стартовые клетки этой фигуры и на соседние с ними пустые клетки, но так,
     чтобы не оставить своего короля под шахом. Взять фигуру появлением нельзя. */
  function redeemSpots(piece) {
    const color = Math.sign(piece), cols = { 2: [1, 6], 3: [2, 5], 4: [0, 7], 5: [3] }[Math.abs(piece)];
    if (!cols) return [];
    const b = G.state.board, row = color === 1 ? 7 : 0, set = new Set();
    for (const c of cols) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr, cc = c + dc;
      if (r < 0 || r > 7 || cc < 0 || cc > 7) continue;
      if (!b[r * 8 + cc]) set.add(r * 8 + cc);
    }
    return [...set].filter(sq => { const nb = b.slice(); nb[sq] = piece; return !inCheck(nb, color); });
  }
  async function doRedeem(item, sq) {
    const id = G.id, color = Math.sign(item.piece), cost = costOf(item.piece);
    G.busy = true; G.skip = false;
    const s = G.state, nb = s.board.slice(); nb[sq] = item.piece;
    const ns = { board: nb, turn: -color, castle: s.castle, ep: -1, half: 0, full: s.full + (color === -1 ? 1 : 0) };
    spendCur(color, cost);
    G.hand = G.hand.filter(h => h.id !== item.id); G.hp[sq] = maxHp(item.piece);
    G.state = ns; G.keys.push(posKey(ns)); G.last = { from: -1, to: sq }; afterPly(color, -1, sq); G.legal = computeLegal(ns);
    collectCoin(color, sq);
    const chk = inCheck(nb, ns.turn);
    G.moves.push(LET(item.piece) + '@' + sqName(sq) + (chk ? (G.legal.length ? '+' : '#') : ''));
    if (chk) earn(color, _RULES.checkReward);
    ui.sel = -1; ui.targetSet = new Set();
    const st = getStatus(ns, G.legal, G.keys);
    render(); renderTrays(); renderMoves(); renderStatus();
    await summonFx(sq);
    if (!G || G.id !== id) { resetFx(); return; }
    G.busy = false; G.skip = false;
    afterMove(st);
  }
  async function summonFx(sq) {
    const { d, row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5, W = bwrap.offsetWidth;
    const mk = (tag, css) => { const e = document.createElement(tag); e.style.cssText = 'position:absolute;pointer-events:none;' + css; fx.appendChild(e); return e; };
    mk('div', `left:${col * 12.5 - 2}%;top:0;width:16.5%;height:${(row + 1) * 12.5}%;z-index:5;background:linear-gradient(rgba(255,244,170,0),rgba(255,244,170,.75));filter:blur(3px)`)
      .animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: 1250, fill: 'forwards' });
    const w = mk('img', `left:${cx - 24}%;top:${cy - 12}%;width:48%;z-index:6;opacity:0`); w.src = PNG + 'wings.png';
    w.animate([
      { transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(.92)', opacity: 1, offset: .5 },
      { transform: 'scale(1.12)', opacity: 1, offset: .72 }, { transform: 'scale(1.35)', opacity: 0 }], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
    const pe = cells[d].querySelector('.pc');
    if (pe) pe.animate([{ transform: 'translateY(-80%) scale(1.25)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 650, delay: 350, easing: 'ease-out', fill: 'backwards' });
    for (let i = 0; i < 12; i++) {
      const sp = mk('div', `left:${cx + (Math.random() - .5) * 22}%;top:${cy + (Math.random() - .3) * 14}%;z-index:7;color:#fff3a0;font-size:${W / 40}px;text-shadow:0 0 6px #ffd84a`);
      sp.textContent = '✦';
      sp.animate([{ transform: 'translateY(0) scale(.4)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `translateY(${-W * .12 - Math.random() * W * .08}px) scale(1.1)`, opacity: 0 }],
        { duration: 900 + Math.random() * 500, delay: 150 + Math.random() * 400, fill: 'both' });
    }
    await sleep(1350);
  }
  function botRedeem() {
    if (blockedBuy(-G.player) || Math.random() >= _RULES.botRedeemChance) return false;
    const col = -G.player;
    const opts = G.hand.filter(h => Math.sign(h.piece) === col && costOf(h.piece) != null && wallet(col) >= costOf(h.piece))
      .sort((a, b) => valueOf(b.piece) - valueOf(a.piece));
    for (const h of opts) { const spots = redeemSpots(h.piece); if (spots.length) { doRedeem(h, rnd(spots)); return true; } }
    return false;
  }

  /* Перетаскивание из «руки». Верхний ряд — твои съеденные фигуры: их можно выкупить (тащи на подсвеченную клетку).
     Нижний ряд — трофеи (фигуры соперника): их хватать можно, но выкупать нельзя. */
  function startHandDrag(e, item, imgEl) {
    if (!G || G.over || G.busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); clearSel(false);
    const own = Math.sign(item.piece) === G.player, cost = own ? costOf(item.piece) : null;
    let spots = [], msg = null;
    if (!own) msg = 'Это трофей. Выкупать можно свои фигуры — те, что лежат сверху.';
    else if (cost == null) msg = Math.abs(item.piece) === 6 ? 'Короля выкупить нельзя — его можно купить кнопкой справа.' : 'Пешек выкупать нельзя.';
    else if (!myTurn()) msg = 'Выкуп — только в твой ход.';
    else if (G.sand) msg = 'Сначала закончи три хода Сандевистана.';
    else if (blockedBuy(G.player)) msg = 'Идёт диагностика платежей — выкуп закрыт.';
    else if (G.forced[G.player]) msg = 'Шах с рулетки: сначала сходи королём.';
    else if (wallet(G.player) < cost) msg = 'Не хватает ' + curName() + ': выкуп стоит ' + fmt(cost) + curSym() + '.';
    else { spots = redeemSpots(item.piece); if (!spots.length) msg = 'Некуда приземлиться — ход не потрачен, деньги целы.'; }
    ui.targetSet = new Set(spots); if (spots.length) render();
    const g = document.createElement('img');
    g.className = 'dragpc'; g.src = pimg(item.piece); g.draggable = false;
    document.body.appendChild(g); imgEl.classList.add('ghosted');
    let tag = null;
    if (own && cost != null) { tag = document.createElement('div'); tag.className = 'pricetag'; tag.textContent = 'Выкуп: ' + fmt(cost) + curSym(); document.body.appendChild(tag); }
    const mv = ev => {
      g.style.transform = 'translate(' + ev.clientX + 'px,' + ev.clientY + 'px) translate(-50%,-50%)';
      if (tag) tag.style.transform = 'translate(' + (ev.clientX + 28) + 'px,' + (ev.clientY - 52) + 'px)';
    };
    mv(e);
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      g.remove(); if (tag) tag.remove(); imgEl.classList.remove('ghosted');
      ui.targetSet = new Set();
      if (!G) return;
      let dropSq = -1;
      if (ev.type !== 'pointercancel') {
        const rc = boardEl.getBoundingClientRect();
        const col = Math.floor((ev.clientX - rc.left) / rc.width * 8), row = Math.floor((ev.clientY - rc.top) / rc.height * 8);
        if (col >= 0 && col < 8 && row >= 0 && row < 8) dropSq = sqOfD(row * 8 + col);
      }
      if (spots.length && spots.includes(dropSq) && myTurn()) { doRedeem(item, dropSq); return; }
      render();
      if (msg && ev.type !== 'pointercancel') toast(msg);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  /* ---------- выбор клетки и ходы ---------- */
  function premoveTargets(sq) {
    const fake = { board: G.state.board, turn: G.player, castle: G.state.castle, ep: -1, half: 0, full: 1 };
    return pseudoMoves(fake).filter(m => m.from === sq).map(m => m.to);
  }
  function selectSq(sq) {
    ui.sel = sq;
    const t = myTurn() ? G.legal.filter(m => m.from === sq).map(m => m.to) : premoveTargets(sq);
    ui.targetSet = new Set(t);
    render();
  }
  function clearSel(r = true) { ui.sel = -1; ui.targetSet = new Set(); if (r) render(); }

  function onDown(e) {
    if (!G || G.over || promoOpen) return;
    if (ui.fist) { ui.fist.press(); return; }                            // Divergent Fist: касание доски тоже считается нажатием
    if (ui.lapse && ui.lapse.resolve) {                                  // Lapse Blue: выбор клетки для броска
      const c = e.target.closest('.sq'); if (!c) return;
      const sq = sqOfD(+c.dataset.d);
      if (ui.targetSet.has(sq)) ui.lapse.resolve(sq); else toast('Выбери подсвеченную пустую клетку. Esc — отмена.');
      return;
    }
    if (G.busy) { G.skip = true; if (G._wake) G._wake(); return; }      // клик пропускает сценку
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const cell = e.target.closest('.sq'); if (!cell) return;
    const sq = sqOfD(+cell.dataset.d), p = G.state.board[sq];
    if (p === G.player * 6 && !ui.pick && !ui.cast && !ui.placing && !G.over) holdKing(e);
    if (ui.pick) { const ok = ui.targetSet.has(sq), pk = ui.pick; ui.pick = null; ui.targetSet = new Set(); ui.sel = -1;
      if (!ok) render(); else if ((pk.id === 'rake' || pk.id === 'syringe' || pk.id === 'sachok') && pk.from == null) aimItem(pk.id, sq); else if (pk.id === 'magic') castSpell(pk.from, sq); else if (pk.id === 'study') sendToStudy(pk.from, sq); else if (pk.id === 'offer') doSacrifice(sq); else applyPick(pk.id, sq, pk.from); return; }
    if (ui.placing) { const ok = ui.targetSet.has(sq); endPlacing(); if (ok) doBuyKing(sq); return; }
    if (ui.cast) { const c = ui.cast, ok = ui.targetSet.has(sq); cancelCast(); if (ok) { if ((c.bees || []).includes(sq)) hitBee(G.player, c.def, c.caster, sq, c.i); else performAbility(G.player, c.def, c.caster, sq, c.i); } return; }
    if (ui.sel >= 0 && ui.targetSet.has(sq)) { attempt(ui.sel, sq); return; }
    if (!p && G.dn) { const pot = potAt(sq); if (pot && pot.by === G.player) { clearSel(); openPot(pot); return; } }
    if (p && Math.sign(p) === G.player) {
      const wasSel = ui.sel === sq;
      selectSq(sq);
      drag = { sq, x: e.clientX, y: e.clientY, moved: false, wasSel, ghost: null };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      e.preventDefault();
    } else {
      if (ui.sel >= 0) clearSel();
      else if (ui.premove) { ui.premove = null; render(); }
    }
  }
  function onMove(e) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      drag.moved = true;
      const g = document.createElement('img');
      g.className = 'dragpc'; g.src = pimg(G.state.board[drag.sq]); g.draggable = false;
      document.body.appendChild(g); drag.ghost = g;
      const pc = cells[dispOf(drag.sq).d].querySelector('.pc'); if (pc) pc.classList.add('ghosted');
    }
    if (drag.moved) drag.ghost.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-50%)';
  }
  function onUp(e) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const d = drag; drag = null; if (!d) return;
    if (d.moved) {
      d.ghost.remove();
      const rc = boardEl.getBoundingClientRect();
      const col = Math.floor((e.clientX - rc.left) / rc.width * 8), row = Math.floor((e.clientY - rc.top) / rc.height * 8);
      if (col >= 0 && col < 8 && row >= 0 && row < 8 && e.type !== 'pointercancel') {
        const sq = sqOfD(row * 8 + col);
        if (sq !== d.sq && ui.targetSet.has(sq) && G && !G.over && !G.busy) { attempt(d.sq, sq); return; }
      }
      if (G) render();
    } else if (d.wasSel && G) clearSel();
  }
  bwrap.addEventListener('pointerdown', onDown);
  bwrap.addEventListener('contextmenu', e => { e.preventDefault(); if (G && ui.lapse && ui.lapse.resolve) { ui.lapse.resolve(-1); return; } ui.premove = null; if (G && !G.busy) { clearSel(false); render(); } });

  function attempt(from, to) {
    if (myTurn()) {
      const c = G.legal.filter(m => m.from === from && m.to === to);
      if (!c.length) return;
      if (c.length > 1) { clearSel(); askPromo(c).then(m => { if (m && myTurn()) playMove(m); }); }
      else playMove(c[0]);
    } else {
      ui.premove = { from, to }; clearSel();
    }
  }
  function askPromo(cands) {
    promoOpen = true;
    return new Promise(res => {
      const col = G.player;
      modal('<h3>Превращение</h3><div class="promo">' + [5, 4, 3, 2].map(t => '<button data-t="' + t + '"><img alt="" src="' + pimg(col * t) + '"></button>').join('') + '</div>', (box, close) => {
        box.onclick = e => {
          const b = e.target.closest('button'); if (!b) return;
          close(); promoOpen = false; box.onclick = null;
          res(cands.find(m => m.promo === +b.dataset.t));
        };
      });
    });
  }

  /* ---------- применение хода ---------- */
  function applyAndRecord(m) {
    const s = G.state;
    const san = toSAN(s, m, G.legal);
    const ns = applyMove(s, m); moveHp(m, s.turn);
    for (const c of [1, -1]) {                                   // замах Soul Strike едет вместе с фигурой, а съеденная фигура теряет замах
      const pd = G.pending[c]; if (!pd) continue;
      if (c === s.turn && pd.sq === m.from) { pd.sq = m.to; pd.piece = ns.board[m.to]; }
      else if (c !== s.turn && (pd.sq === m.to || (m.flag === 'ep' && pd.sq === m.to + (s.turn === 1 ? 8 : -8)))) G.pending[c] = null;
    }
    const wasCos = G.cosmic.includes(m.from);
    G.cosmic = G.cosmic.filter(x => x !== m.from && x !== m.to);
    if (wasCos) G.cosmic.push(m.to);
    G.state = ns; G.keys.push(posKey(ns)); G.moves.push(san); G.last = { from: m.from, to: m.to };
    afterPly(s.turn, m.from, m.to); G.legal = computeLegal(ns);
    if (m.captured) {
      G.hand.push({ id: ++G.uid, piece: m.captured, by: s.turn }); G.popId = G.uid;
      earn(s.turn, valueOf(m.captured) * _RULES.captureReward + capBonus(s.turn));
      if (Math.abs(m.piece) === 6) axolotl(s.turn);
    }
    if (inCheck(ns.board, ns.turn)) earn(s.turn, _RULES.checkReward);
    collectCoin(s.turn, m.to);
    ui.sel = -1; ui.targetSet = new Set();
    return getStatus(ns, G.legal, G.keys);
  }
  function afterMove(st) {
    if (!G) return;
    if (G.sand) { if (st && st.type === 'checkmate') G.sand = null; else { sandCheck(); return; } }
    if (!st) {                                                   // Soul Strike: удар случается после хода игрока
      const mover = -G.state.turn, pd = G.pending[mover];
      if (pd && --pd.left <= 0) { G.pending[mover] = null; resolveStrike(mover, pd).then(r => afterMove2(r || null)); return; }
    }
    afterMove2(st);
  }
  function afterMove2(st) {
    if (!G) return;
    if (st) { endGame(st); return; }
    maybeSpawnCoin(); rollShop(false);
    hotSwitch();
    const st2 = dnStep();
    if (st2) { renderAll(); endGame(st2); return; }
    renderAll();
    if (!G.legal.length) { passTurn(); return; }
    if (G.state.turn !== G.player) scheduleBot(); else tryPremove();
  }
  function playMove(m) {
    if (!G.sand && Math.abs(m.piece) === 6 && rampage(Math.sign(m.piece))) beginPsy(Math.sign(m.piece));
    if (G.sand && Math.sign(m.piece) === G.sand.c && Math.abs(m.piece) === 6) { sandStep(m); return; }
    if (G.online && Math.sign(m.piece) === G.player) netAct({ k: 'move', m });
    if (m.captured && shouldDuel(m)) { duelThenMove(m); return; }
    if (m.captured && SETTINGS.cutscene && !isNight() && !unseen(Math.sign(m.piece))) runCutscene(m);
    else afterMove(applyAndRecord(m));
  }
  /* ---- дуэль-миниигры при взятии (duel.js, шанс DUEL_RULES.chance) ---- */
  function shouldDuel(m) {
    if (G.online || G.hot) return false;                     // в онлайне пока без дуэлей
    if (!window.Duel || typeof DUEL_RULES === 'undefined' || !(Math.random() < DUEL_RULES.chance)) return false;
    if (Math.abs(m.piece) === 6 || Math.abs(m.captured) === 6) return false;        // короли в дуэлях не участвуют
    const nb = G.state.board.slice(); nb[m.from] = 0;
    return !inCheck(nb, Math.sign(m.piece));                                         // исчезновение атакующего не должно открывать шах его королю
  }
  async function duelThenMove(m) {
    const id = G.id, color = Math.sign(m.piece);
    G.busy = true; ui.sel = -1; ui.targetSet = new Set(); ui.premove = null; render();
    const mk = pc => ({ piece: pc, human: Math.sign(pc) === G.player });
    let w = null;
    try { w = await Duel.run({ L: mk(color === -1 ? m.piece : m.captured), R: mk(color === 1 ? m.piece : m.captured), pimg, pink: SETTINGS.noBlood }); }
    catch (e) { console.error(e); }
    if (!G || G.id !== id) return;
    G.busy = false;
    const attackerWon = w == null || ((w === 'L') === (color === -1));
    if (attackerWon) { if (SETTINGS.cutscene) runCutscene(m); else afterMove(applyAndRecord(m)); }
    else explodeAttacker(m);
  }
  /* атакующий проиграл дуэль: фигура взрывается кровью (туман, брызги) и исчезает без следа; ход потрачен, взятия нет */
  async function explodeAttacker(m) {
    const id = G.id, alive = () => G && G.id === id, s = G.state, color = Math.sign(m.piece);
    G.busy = true; G.skip = false; clearSel(false); render();
    const A = dispOf(m.from), img = cells[A.d].querySelector('.pc');
    const cl = document.createElement('img'); cl.className = 'fpc'; cl.src = pimg(m.piece); cl.alt = '';
    cl.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${A.col * 12.5}%;top:${A.row * 12.5}%`; fx.appendChild(cl);
    if (img) img.style.visibility = 'hidden';
    await cl.animate([{ transform: 'scale(1) rotate(0)', filter: 'none' }, { transform: 'scale(1.15) rotate(-6deg)', offset: .3 }, { transform: 'scale(1.3) rotate(7deg)', offset: .55 }, { transform: 'scale(1.6) rotate(-5deg)', filter: 'brightness(1.6) saturate(2)' }], { duration: 650, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    if (!alive()) return;
    cl.remove(); shake(bwrap, 12);
    Duel.bloodBurst(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5, { pink: SETTINGS.noBlood, scale: 1.5 });
    try { VFX.hitSound(1); } catch (e) {}
    await sleep(1100); if (!alive()) return;
    const san = toSAN(s, m, G.legal), nb = s.board.slice(); nb[m.from] = 0; G.hp[m.from] = 0;
    G.cosmic = G.cosmic.filter(x => x !== m.from);
    for (const c of [1, -1]) if (G.pending[c] && G.pending[c].sq === m.from) G.pending[c] = null;
    let castle = s.castle; const lose = (bit, sq, pc) => { if (nb[sq] !== pc) castle &= ~bit; };
    lose(1, 63, 4); lose(2, 56, 4); lose(4, 7, -4); lose(8, 0, -4);
    const ns = { board: nb, turn: -color, castle, ep: -1, half: s.half + 1, full: s.full + (color === -1 ? 1 : 0) };
    afterPly(color); G.state = ns; G.keys.push(posKey(ns)); G.moves.push(san.replace(/[+#]$/, '') + ' ☠'); G.last = { from: m.from, to: m.from };
    G.legal = computeLegal(ns);
    const st = getStatus(ns, G.legal, G.keys);
    resetFx(); G.busy = false; render();
    afterMove(st);
  }
  function tryPremove() {
    const pm = ui.premove; ui.premove = null;
    render();
    if (!pm) return;
    const m = G.legal.find(x => x.from === pm.from && x.to === pm.to && (!x.promo || x.promo === 5));
    if (m) { const id = G.id; setTimeout(() => { if (G && G.id === id && myTurn()) playMove(m); }, 120); }
  }
  function scheduleBot() {
    if (G.online || G.hot || G.waitWheel) return;          // онлайн / вдвоём: за соперника ходит человек; пока крутится колесо — ждём
    const id = G.id;
    setTimeout(async () => {
      if (!G || G.id !== id || G.over || G.busy || G.thinking) return;
      const dumb = setup.level === 'dumb';
      botEat(); if (!dumb) { botShop(); botSpin(); } renderMoney();
      if (!dumb && !G.forced[-G.player] && !hungry(-G.player)) {
        if (rampage(-G.player)) { if (botCast()) return; const pm = psyPick(-G.player); if (pm) playMove(pm); return; }
        await botSoul();
        if (!G || G.id !== id || G.over) return;
        await botThrust();
        if (!G || G.id !== id || G.over || G.busy) return;
        if (botCast()) return;
        if (botBuyKing()) return;
        if (botRedeem()) return;
      }
      const dry = G.dn ? G.legal.filter(x => !(G.puddles.includes(x.to) && canDrown(x.piece) && !G.boots.includes(x.from))) : G.legal;
      const list = dry.length ? dry : G.legal, st = G.state;
      let m = cloaked(G.player) ? blindPick(list) : dumb ? pickDumbMove(st, list) : null;
      if (!m && setup.level === 'genius' && !G.sand) {
        G.thinking = true; toast('🧠 Гений думает…');
        const r = await Genius(st, list, 2600);
        if (!G || G.id !== id) return;
        G.thinking = false;
        if (G.over) return;
        if (G.busy || G.state !== st) { scheduleBot(); return; }   // пока он думал, позиция изменилась — думаем заново
        m = r && (list.find(x => x.from === r.from && x.to === r.to && (!x.promo || x.promo === r.promo)));
      }
      if (!m) m = pickBotMove(st, list);
      const bc = -G.player;
      if (Internet.distracted(bc) && Math.random() < .3 && G.legal.length) { m = rnd(dry.length ? dry : G.legal); toast('📱 Бот отвлёкся на телефон и ходит не глядя.'); }
      if (inspected(bc)) {                                   // у бота проверка: то взятку даст, то она сходит за него
        if (G.money[bc] >= inspFee(bc) && Math.random() < .25) { bribe(bc); }
        else if (Math.random() < PR.moveChance) { m = rnd(G.legal); toast('👩‍💼 Проверка сходила за соперника!'); }
      }
      if (m) playMove(m);
    }, 450 + Math.random() * 500);
  }

  /* =====================================================================
     МАГАЗИН, ИНВЕНТАРЬ, ПРЕДМЕТЫ И НАВЫКИ
     Каталог (названия, цены, описания) — в shop.js. Здесь — механика каждого по его id (объект ABIL).
     ABIL[id]:  targets(color, caster) → список клеток-целей (для 'target' / 'select-target')
                valid(color, caster)   → можно ли применить на выбранную фигуру (для 'select')
                fx(color, caster, target)  — анимация ДО изменения доски (async)
                run(color, caster, target, slotIdx, def) — вся анимация и запись хода; возвращает статус партии
                use(color) — для предметов-«active»
     ===================================================================== */
  const cheb = (a, b) => Math.max(Math.abs((a >> 3) - (b >> 3)), Math.abs((a & 7) - (b & 7)));
  const computeLegal = st => {
    if (G && G.sand && st.turn === G.sand.c) return sandMoves(st);
    if (rampage(st.turn)) return sandMoves(st);
    let l = legalMoves(st);
    if (G && stunned(st.turn)) l = l.filter(x => Math.abs(x.piece) !== 6);           // перегруз: король стоит
    if (G && ((G.hacked && G.hacked.length) || (G.fx && G.fx.length))) l = l.filter(x => !frozenMove(st, x) && Math.abs(x.captured) !== 6);   // взломанные не ходят, короля не едят
    if (G && G.forced && G.forced[st.turn]) { const k = l.filter(x => Math.abs(x.piece) === 6); if (k.length) return k; }   // «шах» с рулетки
    return l;
  };
  /* ---------- отключения света ---------- */
  const BLACK = { winter: .012, spring: .025, summer: .042, autumn: .025 }, BLACK_LEN = 6, BLACK_WAIT = 14;
  const isDark = () => !!(G && G.black && G.black.left > 0);
  function startBlackout() {
    G.black = { left: BLACK_LEN, wait: 0 };
    Internet.powerCut();
    toast('💡 Отключили свет! Телефон не работает, ферма аварийно встала.');
  }
  function blackStep() {
    const b = G.black || (G.black = { left: 0, wait: 8 });
    if (b.left > 0) { if (--b.left === 0) { b.wait = BLACK_WAIT; toast('💡 Свет дали! Телефон снова работает.'); } }
    else if (b.wait > 0) b.wait--;
    else if (Math.random() < (BLACK[G.season] || .025)) startBlackout();
  }

  /* ---------- магия: мана, заклинания, посохи, реакции (каталог — в magic.js) ---------- */
  const MG = window.MAGIC_RULES;
  const magicOn = () => !!(G && G.dn);
  const mageOf = c => {
    if (!G.magic) G.magic = {};
    return G.magic[c] || (G.magic[c] = { v: MG.mana, max: MG.mana, regen: MG.regen, own: [], pot: {}, amulet: false });
  };
  const fxList = () => G.fx || (G.fx = []);
  const fxAt = (sq, t) => fxList().find(f => f.sq === sq && f.t === t && G.state.board[sq] === f.p);
  const fxDrop = (sq, t) => { G.fx = fxList().filter(f => !(f.sq === sq && f.t === t)); };
  const fxAdd = (sq, t, left) => { fxDrop(sq, t); G.fx.push({ sq, p: G.state.board[sq], t, left }); };
  const isWet = sq => !!(fxAt(sq, 'wet') || (G.puddles || []).includes(sq) || (G.season === 'autumn' && G.rain && G.rain.len > 0));
  const zone = (sq, big) => big ? [sq, ...around(sq)] : [sq];
  function magicBuy(c, id) {
    const n = G.net, m = mageOf(c), sp = MG.spells[id], po = MG.potions[id];
    const price = r2((sp ? sp.price : po ? po.price : MG.amulet.price) * (1 - discount(c)));
    if (!n || !n.card[c]) { toast('Волшебники берут только карту. Оформи её в Белом Банке.'); return; }
    if ((sp && m.own.includes(id)) || (id === 'amulet' && m.amulet)) return;
    if (n.bank[c] < price) { toast('На карте не хватает: нужно ' + price + '.'); return; }
    n.bank[c] = r2(n.bank[c] - price);
    if (sp) { m.own.push(id); toast('✨ ' + sp.name + ': теперь в твоём гримуаре под инвентарём.'); }
    else if (po) { m.pot[id] = (m.pot[id] || 0) + 1; toast('✨ ' + po.name + ' куплено.'); }
    else { m.amulet = true; m.max += MG.amulet.max; m.regen += MG.amulet.regen; m.v = m.max; toast('🔮 Амулет архимага: маны теперь ' + m.max + '.'); }
    renderAll();
  }
  function clickMagic(id) {
    if (!magicOn() || G.over || G.busy) return;
    if (!myTurn()) { toast('Магия — только в твой ход.'); return; }
    const c = G.player, m = mageOf(c);
    if (ui.placing) endPlacing();
    if (ui.cast) cancelCast();
    if (MG.potions[id]) {
      if (!m.pot[id]) return;
      if (m.v >= m.max) { toast('Мана и так полная.'); return; }
      m.pot[id]--; m.v = Math.min(m.max, m.v + MG.potions[id].add); toast('🧪 Мана: ' + m.v + '/' + m.max); renderAll(); return;
    }
    if (ui.pick && ui.pick.from === id) { ui.pick = null; ui.targetSet = new Set(); render(); return; }
    const sp = MG.spells[id], b = G.state.board; if (!sp || !m.own.includes(id)) return;
    if (G.sand) { toast('Сначала закончи ходы королём.'); return; }
    if (hungry(c)) { toast('Король голодает — колдовать не выходит. Накорми его!'); return; }
    if (G.forced[c]) { toast('Шах с рулетки: сначала сходи королём.'); return; }
    if (m.v < sp.mana) { toast('Не хватает маны: нужно ' + sp.mana + ', есть ' + m.v + '.'); return; }
    const set = [], night = isNight();
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (sp.area) set.push(sq);
      else if (sp.el === 'heal') { if (Math.sign(p) === c && Math.abs(p) !== 6 && G.hp[sq] > 0 && G.hp[sq] < maxHp(p)) set.push(sq); }
      else if (Math.sign(p) === -c && Math.abs(p) !== 6 && (!night || (NR.lightRevealsEnemy && !blizzard() && litSq(sq)))) set.push(sq);
    }
    if (!set.length) { toast(sp.el === 'heal' ? 'Раненых нет.' : 'Целей не видно.'); return; }
    startPick('magic', set, sp.ic + ' ' + sp.name + ': ' + (sp.area ? 'выбери центр квадрата 3×3' : 'выбери цель') + ' (Esc — отмена)');
    ui.pick.from = id;
  }
  function magicPop(sq, ch) {
    const { row, col } = dispOf(sq), e = document.createElement('div');
    e.className = 'mpop'; e.textContent = ch; e.style.left = col * 12.5 + '%'; e.style.top = row * 12.5 + '%';
    fx.appendChild(e); setTimeout(() => e.remove(), 700);
  }
  function castSpell(id, target) {
    const c = G.player, m = mageOf(c), sp = MG.spells[id]; if (!sp || m.v < sp.mana || !myTurn()) { render(); return; }
    const s = G.state, b = s.board.slice(), hp = G.hp.slice(), kills = [], dmgs = [], adds = [], drops = [], notes = new Set();
    const mul = rampage(c) ? 2 : 1;
    const hurt = (sq, n) => {
      if (!n || !b[sq]) return;
      hp[sq] = (hp[sq] || maxHp(b[sq])) - n; dmgs.push({ sq, n });
      if (hp[sq] <= 0) { kills.push({ sq, piece: b[sq] }); b[sq] = 0; hp[sq] = 0; }
    };
    const k = findKing(s.board, c);
    if (sp.el === 'heal') hp[target] = Math.min(maxHp(b[target]), hp[target] + sp.dmg * mul);
    else for (const sq of zone(target, sp.area)) {
      const p = b[sq]; if (!p || Math.sign(p) !== -c || Math.abs(p) === 6) continue;      // королям магия не вредит
      const wet = isWet(sq), ice = !!fxAt(sq, 'frozen'), burning = !!fxAt(sq, 'burn');
      let n = sp.dmg;
      if (sp.el === 'water') { if (burning) { drops.push([sq, 'burn']); notes.add('💨 Потушено'); } adds.push([sq, 'wet', 2]); }
      else if (sp.el === 'cold') {
        if (burning) drops.push([sq, 'burn']);
        if (wet) { n = sp.dmg * 2; drops.push([sq, 'wet']);
          if (fxAt(sq, 'warm')) notes.add('🌡 Уже оттаивал — не замёрз');
          else { adds.push([sq, 'frozen', 1], [sq, 'warm', 3]); notes.add('🧊 Заморозка!'); } }
      } else if (sp.el === 'fire') {
        if (ice) { n = sp.dmg * 2; drops.push([sq, 'frozen']); adds.push([sq, 'wet', 2]); notes.add('🫗 Таяние!'); }
        else if (wet) { drops.push([sq, 'wet']); notes.add('♨ Пар: огонь не схватился'); }
        else adds.push([sq, 'burn', 1]);
      } else if (sp.el === 'bolt') {
        if (ice) { n += 2; drops.push([sq, 'frozen']); notes.add('💥 Раскол льда!'); }
        else if (wet) {
          n += 1; drops.push([sq, 'wet']); notes.add('🌊⚡ Разряд по мокрым!');
          for (const t of around(sq)) if (b[t] && Math.sign(b[t]) === -c && Math.abs(b[t]) !== 6 && isWet(t)) hurt(t, mul);
        }
      }
      hurt(sq, n * mul);
    }
    if (inCheck(b, c)) { toast('Нельзя: твой король останется под шахом.'); render(); return; }
    if (k < 0) return;
    m.v -= sp.mana; ui.sel = -1; ui.targetSet = new Set();
    for (const [sq, t] of drops) fxDrop(sq, t);
    for (const [sq, t, left] of adds) if (b[sq]) { fxDrop(sq, t); fxList().push({ sq, p: b[sq], t, left }); }
    for (const sq of zone(target, sp.area)) magicPop(sq, sp.ic);
    const st = commit(c, {}, -1, b, hp, sp.ic + sqName(target), k, target, kills);
    renderAll();
    for (const d of dmgs) dmgPop(d.sq, d.n, sp.el === 'cold' ? '#7fd8ff' : sp.el === 'fire' ? '#ff8a2a' : '#ffe14a');
    if (notes.size) toast([...notes].join(' · '));
    try { VFX.shake(bwrap, sp.area ? 9 : 6, 300); VFX.hitSound(sp.el === 'bolt' ? .5 : 1.2); } catch (e) {}
    afterMove(st || null);
  }
  /* в конце хода игрока color: горящие получают урон, статусы тают, мана восстанавливается */
  function magicStep(color) {
    if (!magicOn()) return;
    const m = mageOf(color); m.v = Math.min(m.max, m.v + m.regen);
    G.fx = fxList().filter(f => G.state.board[f.sq] === f.p);
    for (const f of G.fx) {
      if (Math.sign(f.p) !== color) continue;
      if (f.t === 'burn') dnDamage(f.sq, 1, 'red');
      if (--f.left <= 0 && f.t === 'frozen') dnDirty = true;
    }
    G.fx = G.fx.filter(f => f.left > 0 && G.state.board[f.sq] === f.p);
  }
  function renderMagic() {
    const bar = $('#mana'), box = $('#myMagic'), lamp = $('#blk'), live = magicOn();
    bar.classList.toggle('hidden', !live); lamp.classList.toggle('hidden', !isDark()); document.body.classList.toggle('blackout', isDark());
    if (isDark()) lamp.textContent = '🔌 Нет света · ' + G.black.left;
    if (!live) { box.classList.add('hidden'); return; }
    const m = mageOf(G.player);
    bar.querySelector('i').style.height = Math.round(m.v / m.max * 100) + '%'; bar.querySelector('b').textContent = m.v; bar.title = 'Мана ' + m.v + '/' + m.max;
    const btn = (id, ic, sub, off, name, desc) => '<button class="mbtn' + (off ? ' off' : '') + (ui.pick && ui.pick.from === id ? ' on' : '') + '" data-magic="' + id + '"' + tipAttr(name, desc, '') + '><span>' + ic + '</span><small>' + sub + '</small></button>';
    const html = m.own.map(id => { const s = MG.spells[id]; return btn(id, s.ic, s.mana + '💠', m.v < s.mana, s.name, s.note); }).join('') +
      Object.entries(MG.potions).filter(([id]) => m.pot[id] > 0).map(([id, p]) => btn(id, p.ic, '×' + m.pot[id], false, p.name, 'Восстановить ману, ход не тратится')).join('');
    box.innerHTML = html; box.classList.toggle('hidden', !html);
  }
  $('#myMagic').addEventListener('click', e => { const b = e.target.closest('[data-magic]'); if (b) clickMagic(b.dataset.magic); });

  /* ---------- учёба пешек: профессии (числа — EDU_RULES в config.js) ---------- */
  const ED = window.__EDU = EDU_RULES;
  const eduOf = () => G.edu || (G.edu = { study: [], grads: [] });
  const grads = c => eduOf().grads.filter(g => Math.sign(g.p) === c && G.state.board[g.sq] === g.p);
  const best = (c, prof) => grads(c).reduce((a, g) => g.prof === prof ? Math.max(a, g.lvl) : a, 0);
  const discount = c => best(c, 'econ') * .1;
  const farmBoost = c => [0, .25, .5, 1][best(c, 'coder')];
  const eduCount = c => eduOf().study.filter(x => x.c === c).length + grads(c).length;
  function studyPick(school, prof) {
    if (!magicOn() || !myTurn()) return false;
    const c = G.player, b = G.state.board, sc = ED.schools[school], n = G.net;
    if (!n.card[c]) { toast('Учёба оплачивается картой. Оформи её в Белом Банке.'); return false; }
    if (eduCount(c) >= ED.limit) { toast('Больше ' + ED.limit + ' пешек учить и держать на работе нельзя.'); return false; }
    if (n.bank[c] < r2(sc.price * (1 - discount(c)))) { toast('На карте не хватает денег.'); return false; }
    if (G.sand || G.forced[c]) { toast('Сейчас отправить не получится.'); return false; }
    const set = [], busy = new Set(grads(c).map(g => g.sq));
    for (let sq = 0; sq < 64; sq++) if (b[sq] === c && !busy.has(sq)) { const t = b.slice(); t[sq] = 0; if (!inCheck(t, c)) set.push(sq); }
    if (!set.length) { toast('Некого отправить.'); return false; }
    startPick('study', set, sc.ic + ' Выбери пешку на учёбу. Это займёт твой ход (Esc — отмена)');
    ui.pick.from = school + ':' + prof; return true;
  }
  function sendToStudy(key, sq) {
    const c = G.player, [school, prof] = key.split(':'), sc = ED.schools[school], b = G.state.board.slice(), hp = G.hp.slice();
    if (!myTurn() || b[sq] !== c) { render(); return; }
    const price = r2(sc.price * (1 - discount(c)));
    if (G.net.bank[c] < price) { render(); return; }
    G.net.bank[c] = r2(G.net.bank[c] - price);
    eduOf().study.push({ c, sq, school, prof, hp: hp[sq] || maxHp(c), left: sc.turns + 1 });
    b[sq] = 0; hp[sq] = 0; ui.sel = -1; ui.targetSet = new Set(); G.cosmic = G.cosmic.filter(x => x !== sq);
    const st = commit(c, {}, -1, b, hp, '🎓' + sqName(sq), sq, sq, []);
    toast('🎓 Пешка уехала учиться (' + sc.name + ') на ' + sc.turns + ' ходов.'); renderAll(); afterMove(st || null);
  }
  function freeSpot(c, from) {
    const b = G.state.board, ok = t => !b[t] && (t >> 3) > 0 && (t >> 3) < 7 && !G.puddles.includes(t) && !G.bees.includes(t) && !G.lamps.includes(t) && !potAt(t);
    if (ok(from)) return from;
    let found = -1, bd = 1e9;
    for (let t = 0; t < 64; t++) if (ok(t)) { const d = cheb(t, from) * 100 + Math.abs((t >> 3) - (c === 1 ? 6 : 1)); if (d < bd) { bd = d; found = t; } }
    return found;
  }
  function eduStep(color) {
    if (!magicOn() || !G.edu) return;
    const e = eduOf();
    for (const x of e.study.slice()) {
      if (x.c !== color || --x.left > 0) continue;
      const sq = freeSpot(color, x.sq);
      if (sq < 0) { x.left = 1; continue; }
      const nb = G.state.board.slice(); nb[sq] = color;
      G.state = Object.assign({}, G.state, { board: nb }); G.keys[G.keys.length - 1] = posKey(G.state); G.hp[sq] = x.hp;
      e.study.splice(e.study.indexOf(x), 1);
      e.grads = e.grads.filter(g => g.sq !== sq); e.grads.push({ sq, p: color, prof: x.prof, lvl: ED.schools[x.school].level, age: 0 });
      dnDirty = true; burst(sq, 'metal', 20); toast('🎓 Выпускник вернулся: ' + ED.profs[x.prof].name + ' (уровень ' + ED.schools[x.school].level + ').');
    }
    e.grads = e.grads.filter(g => G.state.board[g.sq] === g.p);
    for (const g of grads(color)) {
      if (++g.age % (4 - g.lvl)) continue;
      if (g.prof === 'cook' && G.food) G.food[color] = Math.min(HR.max, G.food[color] + 1);
      if (g.prof === 'doctor') for (let t = 0; t < 64; t++) {
        const p = G.state.board[t];
        if (p && Math.sign(p) === color && maxHp(p) && cheb(t, g.sq) <= 3 && G.hp[t] > 0 && G.hp[t] < maxHp(p)) { G.hp[t]++; if (color === G.player) magicPop(t, '💚'); }
      }
    }
  }

  /* ---------- настроение короля: медленно падает, растёт от взятий и от роликов в ТикТаке (0..100, числа игроку не показываются) ---------- */
  const MOOD = { start: 70, fall: 3, capture: 10, watch: .7 };
  const pieceCount = c => G.state.board.filter(p => Math.sign(p) === c).length;
  const moodOf = () => G.mood || (G.mood = { v: { 1: MOOD.start, '-1': MOOD.start }, n: { 1: pieceCount(1), '-1': pieceCount(-1) } });
  function moodStep(color) {
    if (!magicOn()) return;
    const m = moodOf(), lost = Math.max(0, m.n[-color] - pieceCount(-color));
    m.v[color] = Math.max(0, Math.min(100, m.v[color] - MOOD.fall + lost * MOOD.capture));
    m.n = { 1: pieceCount(1), '-1': pieceCount(-1) };
  }
  function watchTok() {
    if (!magicOn()) return;
    const m = moodOf(), c = G.player; m.v[c] = Math.min(100, m.v[c] + MOOD.watch);
    const bar = document.querySelector('#kmood i'); if (bar) bar.style.height = m.v[c] + '%';
  }
  const moodFace = v => v > 75 ? ['😄', 'доволен'] : v > 50 ? ['🙂', 'нормально'] : v > 25 ? ['😐', 'скучновато'] : ['😒', 'скучает'];

  /* ---------- панель короля (зажми своего короля) ---------- */
  function openKing() {
    if (!G || G.over) return;
    const c = G.player, im = G.impl ? implOf(c) : { list: [], load: 0 }, night = magicOn(), cap = psyCap(c), load = Math.min(im.load, cap);
    const face = night ? moodFace(moodOf().v[c]) : null;
    const food = G.dn && HR.enabled && G.food ? G.food[c] : null;
    const st = [];
    if (food != null && food <= 0) st.push('🍗 голодает'); else if (food != null && food <= 5) st.push('🍗 проголодался');
    if (psycho(c)) st.push(stunned(c) ? '⚡ перегруз' : '🤯 киберпсихоз');
    if (kingHacked(G.state.board, c)) st.push('💻 взломан');
    if (cloaked(c)) st.push('👻 замаскирован');
    if (inCheck(G.state.board, c)) st.push('⚠ под шахом');
    if (inspected(c)) st.push('👩‍💼 идёт проверка');
    if (face && moodOf().v[c] <= 25) st.push('😒 скучает');
    const cells = Array.from({ length: cap }, (_, i) => '<i' + (i < load ? ' class="on"' : '') + '></i>').join('');
    modal('<div class="kpanel"><h3>Мой король</h3><div class="ktop"><div class="kface"><img alt="" src="' + pimg(c * 6) + '">' + (face ? '<span>' + face[0] + '</span>' : '') + '</div>' +
      (face ? '<div class="kmoodbox"><div id="kmood"><i style="height:' + moodOf().v[c] + '%"></i></div><small>настроение<br>' + face[1] + '</small></div>' : '') + '</div>' +
      (food != null ? '<div class="krow"><b>🍗 Сытость <em>' + food + ' / ' + HR.max + '</em></b><div class="kbar' + (food <= 5 ? ' low' : '') + '"><i style="width:' + food / HR.max * 100 + '%"></i></div></div>' : '') +
      '<div class="krow"><b>🦾 Киберимпланты <em>' + load + ' / ' + cap + '</em></b><div class="kcells">' + cells + '</div><small>' + (im.list.length ? im.list.map(id => IMPLANTS[id].ic + ' ' + IMPLANTS[id].name).join(' · ') : 'пока чистый человек') + '</small></div>' +
      (night ? '<div class="krow"><b>💠 Мана <em>' + mageOf(c).v + ' / ' + mageOf(c).max + '</em></b><div class="kbar mana"><i style="width:' + mageOf(c).v / mageOf(c).max * 100 + '%"></i></div></div>' : '') +
      '<div class="kchips">' + (st.length ? st.map(x => '<span>' + x + '</span>').join('') : '<span>всё спокойно</span>') + '</div>' +
      '<div class="btns"><button class="btn" id="ok">Закрыть</button></div></div>', (b, close) => { b.querySelector('#ok').onclick = close; });
  }
  let kingHold = 0, kingXY = null;
  function holdEnd(e) {
    if (e && e.type === 'pointermove' && Math.hypot(e.clientX - kingXY.x, e.clientY - kingXY.y) < 10) return;
    clearTimeout(kingHold); for (const t of ['pointerup', 'pointercancel', 'pointermove']) window.removeEventListener(t, holdEnd);
  }
  function holdKing(e) {
    holdEnd(); kingXY = { x: e.clientX, y: e.clientY };
    for (const t of ['pointerup', 'pointercancel', 'pointermove']) window.addEventListener(t, holdEnd);
    kingHold = setTimeout(() => {
      holdEnd();
      if (drag) { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); if (drag.ghost) drag.ghost.remove(); drag = null; }
      if (!G || G.busy) return;
      clearSel(); render();
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {}
      openKing();
    }, 450);
  }

  /* ---------- голубиная почта: то, что mr. HandSon✌ делает с доской (письма и числа — в mail.js) ---------- */
  function mailSacrifice() {
    if (!magicOn() || !myTurn()) return false;
    if (G.sand || G.forced[G.player]) { toast('Сейчас не получится.'); return false; }
    const c = G.player, b = G.state.board, set = [];
    for (let sq = 0; sq < 64; sq++) if (b[sq] === c) { const t = b.slice(); t[sq] = 0; if (!inCheck(t, c)) set.push(sq); }
    if (!set.length) { toast('Некого отдать.'); return false; }
    startPick('offer', set, '♟ Выбери пешку для mr. HandSon✌. Это тратит ход (Esc — отмена)'); return true;
  }
  function doSacrifice(sq) {
    const c = G.player, b = G.state.board.slice(), hp = G.hp.slice();
    if (!myTurn() || b[sq] !== c) { render(); return; }
    b[sq] = 0; hp[sq] = 0; ui.sel = -1; ui.targetSet = new Set(); G.cosmic = G.cosmic.filter(x => x !== sq);
    const st = commit(c, {}, -1, b, hp, '🕊' + sqName(sq), sq, sq, []);
    burst(sq, 'metal', 18); Mail.pawnDone(c); renderAll(); afterMove(st || null);
  }
  /* true — желание выполнено; строка — почему выполнять нечего */
  function mailWish(id, c) {
    const b = G.state.board;
    if (id === 'money') { G.money[c] = r2(G.money[c] + 8); return true; }
    if (id === 'food') { if (!G.food) return 'Ты и так сыт.'; G.food[c] = HR.max; G.starve[c] = 0; return true; }
    if (id === 'mood') { moodOf().v[c] = 100; return true; }
    if (id === 'mana') { const m = mageOf(c); m.v = m.max; return true; }
    if (id === 'light') { if (!isDark()) return 'У тебя и так светло. Не гоняй голубя зря.'; G.black = { left: 0, wait: BLACK_WAIT }; return true; }
    if (id === 'heal') {
      let n = 0;
      for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === c && maxHp(b[sq]) && G.hp[sq] > 0 && G.hp[sq] < maxHp(b[sq])) { G.hp[sq] = maxHp(b[sq]); n++; }
      return n ? true : 'Все твои и так здоровы.';
    }
    if (id === 'strike') {
      const foes = []; for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === -c && Math.abs(b[sq]) <= 3) foes.push(sq);
      while (foes.length) { const sq = foes.splice(rnd(foes.length), 1)[0]; if (dnKill(sq)) { burst(sq, 'red', 26); return true; } }
      return 'Не нашёл, кого убрать без скандала.';
    }
    const lost = G.hand.filter(h => h.by === -c).sort((x, y) => valueOf(y.piece) - valueOf(x.piece));
    for (const h of lost) {
      const t = Math.abs(h.piece), home = (c === 1 ? 56 : 0) + ({ 2: 1, 3: 2, 4: 0, 5: 3 }[t] || 0);
      let sq = -1;
      if (t === 1) sq = freeSpot(c, (c === 1 ? 48 : 8) + rnd(8));
      else for (let i = 0; i < 16; i++) { const q = c === 1 ? 63 - i : i, cand = i === 0 && !b[home] ? home : q; if (!b[cand]) { sq = cand; break; } }
      if (sq < 0) continue;
      const nb = b.slice(); nb[sq] = h.piece;
      G.state = Object.assign({}, G.state, { board: nb }); G.keys[G.keys.length - 1] = posKey(G.state); G.hp[sq] = maxHp(h.piece);
      G.hand = G.hand.filter(x => x !== h); dnDirty = true; burst(sq, 'purple', 26); return true;
    }
    return 'Из твоих никого не потерял — или поставить некуда.';
  }

  /* после любого хода/действия игрока color: идут перезарядки его навыков, у соперника начинается новая покупка */
  function afterPly(color) {
    for (const sl of G.inv[color].skills) if (sl && sl.cd > 0) sl.cd--;
    for (const it of G.inv[color].items) if (it.cd > 0) it.cd--;
    G.bought[-color] = false; G.forced[color] = false;
    const im = G.impl && G.impl[color]; if (im) for (const k in im.cd) if (im.cd[k] > 0) im.cd[k]--;
    psyTick(color);
    for (const h of G.hacked || []) if (Math.sign(h.p) === color) h.left--;
    if (G.cloak && G.cloak[-color] > 0 && !--G.cloak[-color]) toast('👻 Маскировка кончилась: король снова виден.');
  }
  const capBonus = color => G.inv[color].items.reduce((a, it) => a + ((IT(it.id) || {}).captureBonus || 0) * it.n, 0);
  const hasSkill = (c, id) => G.inv[c].skills.some(x => x && x.id === id);

  /* ---- здоровье фигур ---- */
  function ensureHp() { if (!G.hp || G.hp.length !== 64) G.hp = G.state.board.map(p => p ? maxHp(p) : 0); }
  function moveHp(m, color) {          // здоровье едет вместе с фигурой при обычном ходе
    const hp = G.hp, h = hp[m.from] || maxHp(m.piece);
    if (G.edu) {                                   // выпускник переезжает вместе с пешкой (при превращении профессия теряется)
      G.edu.grads = G.edu.grads.filter(g => g.sq !== m.to);
      for (const g of G.edu.grads) if (g.sq === m.from) g.sq = m.to;
    }
    if (G.fx) {                                    // мокрый / горящий статус едет вместе с фигурой
      G.fx = G.fx.filter(f => f.sq !== m.to);
      const shift = m.flag === 'ck' ? [m.from + 3, m.from + 1] : m.flag === 'cq' ? [m.from - 4, m.from - 1] : null;
      for (const f of G.fx) { if (f.sq === m.from) { f.sq = m.to; if (m.promo) f.p = color * m.promo; } else if (shift && f.sq === shift[0]) f.sq = shift[1]; }
    }
    hp[m.from] = 0;
    if (m.flag === 'ep') hp[m.to + (color === 1 ? 8 : -8)] = 0;
    hp[m.to] = m.promo ? maxHp(color * m.promo) : (Math.abs(m.piece) === 6 ? 0 : h);
    if (m.flag === 'ck') { hp[m.from + 1] = hp[m.from + 3]; hp[m.from + 3] = 0; }
    if (m.flag === 'cq') { hp[m.from - 1] = hp[m.from - 4]; hp[m.from - 4] = 0; }
  }
  /* прикидка урона: list = [{sq, n}] → новая доска, здоровье и список погибших */
  function simDamage(list) {
    const b = G.state.board.slice(), hp = G.hp.slice(), kills = [];
    for (const { sq, n } of list) {
      if (!b[sq] || Math.abs(b[sq]) === 6) continue;               // у короля здоровья нет
      hp[sq] = (hp[sq] || 0) - n;
      if (hp[sq] <= 0) { kills.push({ sq, piece: b[sq] }); b[sq] = 0; hp[sq] = 0; }
    }
    return { b, hp, kills };
  }
  function dmgPop(sq, n, color) {
    const { row, col } = dispOf(sq), W = bwrap.offsetWidth, e = document.createElement('div');
    e.textContent = '-' + n;
    e.style.cssText = `position:absolute;pointer-events:none;z-index:9;left:${col * 12.5}%;top:${row * 12.5}%;width:12.5%;text-align:center;font-weight:900;font-size:${W / 20}px;color:${color || '#ff4d3d'};text-shadow:0 2px 0 #000,0 0 8px #000`;
    fx.appendChild(e);
    e.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(-25%) scale(1.2)', opacity: 1, offset: .25 }, { transform: 'translateY(-90%) scale(1)', opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
    const pc = cells[dispOf(sq).d].querySelector('.pc');
    if (pc) pc.animate([{ filter: 'brightness(2.4) saturate(0) drop-shadow(0 0 6px #f33)' }, { filter: 'none' }], { duration: 450 });
  }
  function burst(sq, mode, size) {        // небольшая вспышка без звука (для побочного урона)
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5, W = bwrap.offsetWidth;
    const red = mode === 'red', metal = mode === 'metal', purple = mode === 'purple', green = mode === 'green', pink = mode === 'pink', e = document.createElement('div'), sz = size || 14;
    e.style.cssText = `position:absolute;pointer-events:none;z-index:7;border-radius:50%;left:${cx}%;top:${cy}%;width:${sz}%;height:${sz}%;margin:-${sz / 2}% 0 0 -${sz / 2}%;background:radial-gradient(circle,#fff 0%,${red ? '#ff9a9a 30%,#e01010 60%,rgba(120,0,0,0) 72%' : metal ? '#ffe9a0 30%,#b8b8b8 60%,rgba(90,90,90,0) 72%' : purple ? '#e3b8ff 30%,#9b30ff 60%,rgba(60,0,120,0) 72%' : green ? '#d6ffd9 30%,#27d84a 60%,rgba(0,90,20,0) 72%' : pink ? '#ffe0f0 30%,#ff4fa8 60%,rgba(140,0,80,0) 72%' : '#a8e4ff 30%,#2f78ff 60%,rgba(30,60,255,0) 72%'})`;
    fx.appendChild(e);
    e.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.7)', opacity: 0 }], { duration: 600, easing: 'ease-out', fill: 'forwards' });
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, dist = (6 + Math.random() * 10) * W / 100, p = document.createElement('div');
      p.style.cssText = `position:absolute;pointer-events:none;z-index:7;border-radius:50%;left:${cx}%;top:${cy}%;width:1.8%;height:1.8%;background:${red ? '#ff4a4a' : metal ? '#ffe9a0' : purple ? '#c77dff' : green ? '#5dff7a' : pink ? '#ff7ac0' : '#6fb4ff'}`;
      fx.appendChild(p);
      p.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * dist}px,${Math.sin(a) * dist}px) scale(.2)`, opacity: 0 }], { duration: 500 + Math.random() * 250, fill: 'forwards' });
    }
  }
  /* общая запись хода-навыка в партию: nb — новая доска, hp — новое здоровье, kills — погибшие фигуры */
  function commit(color, def, slotIdx, nb, hp, san, from, to, kills) {
    const s = G.state;
    let castle = s.castle;
    const lose = (bit, sq, pc) => { if (nb[sq] !== pc) castle &= ~bit; };
    lose(1, 63, 4); lose(2, 56, 4); lose(4, 7, -4); lose(8, 0, -4);
    if (nb[60] !== 6) castle &= ~3; if (nb[4] !== -6) castle &= ~12;
    if (!G.sand && rampage(color)) beginPsy(color);
    const inSand = !!(G.sand && G.sand.c === color);
    const ns = { board: nb, turn: inSand ? color : -color, castle, ep: -1, half: 0, full: s.full + (color === -1 && !inSand ? 1 : 0) };
    if (!inSand) afterPly(color);
    const sl = G.inv[color].skills[slotIdx]; if (sl) sl.cd = def.cooldown || 0;
    G.hp = hp;
    for (const k of kills) {
      G.cosmic = G.cosmic.filter(x => x !== k.sq);
      const mine = Math.sign(k.piece) === color;                    // своя погибшая фигура (от побочного урона) — выкупается из верхнего ряда
      G.hand.push({ id: ++G.uid, piece: k.piece, by: mine ? -color : color }); G.popId = G.uid;
      if (!mine) earn(color, valueOf(k.piece) * _RULES.captureReward + capBonus(color));
    }
    G.state = ns; G.keys.push(posKey(ns)); G.last = { from, to }; G.legal = computeLegal(ns);
    const chk = inCheck(nb, ns.turn);
    G.moves.push(san + (chk ? (G.legal.length ? '+' : '#') : ''));
    if (chk) earn(color, _RULES.checkReward);
    return inSand ? null : getStatus(ns, G.legal, G.keys);
  }
  async function zoomOn(sqA, sqB) {       // приближение камеры, как при взятии
    const A = dispOf(sqA), V = dispOf(sqB);
    const need = Math.max(Math.abs(A.col - V.col), Math.abs(A.row - V.row)) * 12.5 + 12.5 + 25;
    const z = Math.max(1, Math.min(_CS.zoom, 100 / need)), size = 100 / z;
    const win = (a, b) => Math.min(Math.max(((a + b) / 2 + .5) * 12.5 - size / 2, 0), 100 - size);
    const org = s0 => z > 1.001 ? s0 * z / (z - 1) : 50;
    cam.style.transformOrigin = org(win(A.col, V.col)) + '% ' + org(win(A.row, V.row)) + '%';
    cam.style.transition = 'transform ' + _CS.zoomMs + 'ms ease'; cam.style.transform = 'scale(' + z + ')';
    await sleep(_CS.zoomMs);
  }
  async function zoomOut() { cam.style.transition = 'transform ' + _CS.zoomMs + 'ms ease'; cam.style.transform = 'scale(1)'; await sleep(_CS.zoomMs); }

  /* ---- механика навыков (читает числа из shop.js) ---- */
  const enemyTargets = (color, caster, range) => {
    const b = G.state.board, out = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p && Math.sign(p) === -color && Math.abs(p) !== 6 && cheb(caster, sq) <= range) out.push(sq);
    }
    return out;
  };
  const neighbours = sq => { const o = []; if (sq >= 8) o.push(sq - 8); if (sq < 56) o.push(sq + 8); if (sq & 7) o.push(sq - 1); if ((sq & 7) < 7) o.push(sq + 1); return o; };
  const redList = (def, target) => [{ sq: target, n: def.damage || 3 }].concat(def.splash ? neighbours(target).map(sq => ({ sq, n: def.splash })) : []);
  const redSim = (def, target) => simDamage(redList(def, target));
  /* Reserve Balls: шарик бьёт цель и отскакивает в ближайшую вражескую фигуру рядом с ней */
  function ballBounce(color, def, target) {
    const b = G.state.board; let best = -1, bd = 99;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (sq === target || !p || Math.sign(p) !== -color || Math.abs(p) === 6) continue;
      const d = cheb(target, sq); if (d > (def.bounceRange || 2)) continue;
      const e = d + Math.hypot((sq >> 3) - (target >> 3), (sq & 7) - (target & 7)) * .01;
      if (e < bd) { bd = e; best = sq; }
    }
    return best;
  }
  const ballList = (color, def, t) => { const o = [{ sq: t, n: def.damage || 2 }], b2 = ballBounce(color, def, t); if (b2 >= 0) o.push({ sq: b2, n: def.damage || 2 }); return o; };
  function flyBall(fromSq, toSq, ms) {
    const a = dispOf(fromSq), t = dispOf(toSq), W = bwrap.offsetWidth;
    const o = document.createElement('div');
    o.style.cssText = `position:absolute;pointer-events:none;z-index:7;left:${(a.col + .5) * 12.5 - 2}%;top:${(a.row + .5) * 12.5 - 2}%;width:4%;height:4%;border-radius:50%;background:radial-gradient(circle at 32% 30%,#fff 0%,#d9d9d9 25%,#8a8f96 60%,#3c4046 100%);box-shadow:0 2px 6px rgba(0,0,0,.6)`;
    fx.appendChild(o);
    const dx = (t.col - a.col) * W / 8, dy = (t.row - a.row) * W / 8;
    const an = o.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${dx}px,${dy}px) rotate(540deg)` }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    return new Promise(r => { an.onfinish = () => { o.remove(); r(); }; setTimeout(r, ms + 150); });
  }
  function blueDests(color, def, caster, target) {
    const b = G.state.board, out = [], pawn = Math.abs(b[target]) === 1;
    for (let sq = 0; sq < 64; sq++) {
      if (b[sq] || cheb(caster, sq) > (def.throwRange || 4)) continue;
      if (pawn && ((sq >> 3) === 0 || (sq >> 3) === 7)) continue;
      const nb = b.slice(); nb[sq] = b[target]; nb[target] = 0;
      if (inCheck(nb, color)) continue;
      out.push(sq);
    }
    return out;
  }
  /* мини-игра Divergent Fist: круг → второе нажатие запускает кольцо → третье нажатие должно попасть в момент совпадения.
     Возвращает true (успех), false (провал) или 'cancel' (Esc до первого нажатия). */
  function fistGame(def, sq, slotIdx) {
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5, ringMs = def.ringMs || 350, win = def.windowMs || 300;
    const mk = css => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;pointer-events:none;border-radius:50%;z-index:8;left:' + cx + '%;top:' + cy + '%;' + css; fx.appendChild(e); return e; };
    const D = 9;                                            // диаметр круга, % доски
    const circle = mk(`width:${D}%;height:${D}%;margin:-${D / 2}% 0 0 -${D / 2}%;border:3px solid #fff;background:rgba(255,255,255,.2);box-shadow:0 0 14px #fff`);
    circle.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }], { duration: 420, direction: 'alternate', iterations: Infinity });
    const msg = document.createElement('div'); msg.className = 'fistmsg'; msg.textContent = 'Используйте дважды'; document.body.appendChild(msg);
    return new Promise(res => {
      let stage = 0, t0 = 0, ring = null, timer = null;
      const done = v => {
        clearTimeout(timer); ui.fist = null; circle.remove(); if (ring) ring.remove();
        if (v === true) { msg.textContent = '⚡ ЧЁРНАЯ ВСПЫШКА ⚡'; setTimeout(() => msg.remove(), 900); }
        else if (v === false) { msg.textContent = 'Мимо…'; setTimeout(() => msg.remove(), 600); }
        else msg.remove();
        res(v);
      };
      ui.fist = {
        slot: slotIdx,
        press() {
          if (stage === 0) {
            stage = 1; msg.textContent = 'Сейчас!'; t0 = Pause.now();
            ring = mk(`width:${D}%;height:${D}%;margin:-${D / 2}% 0 0 -${D / 2}%;border:4px solid #ffd84a;box-shadow:0 0 12px #ffd84a`);
            ring.animate([{ transform: 'scale(3.6)', opacity: .2 }, { transform: 'scale(1)', opacity: 1 }], { duration: ringMs, easing: 'linear', fill: 'forwards' });
            timer = setTimeout(() => done(false), ringMs + win / 2);
          } else if (stage === 1) { stage = 2; done(Math.abs(Pause.now() - t0 - ringMs) <= win / 2); }
        },
        cancel() { if (stage === 0) done('cancel'); }
      };
    });
  }
  /* ---- Soul Strike: расчёт удара ----
     Возвращает { nb, hp, kills, ev, from, end, vFrom, vFinal } или null (удар сорвался). ev — события для анимации. */
  function soulPlan(color, def, pend) {
    const b = G.state.board.slice(), hp = G.hp.slice(), kills = [], ev = [];
    const inb = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8, P = b[pend.sq], sr = pend.sq >> 3, sc = pend.sq & 7;
    const pawnBad = (sq, pc) => Math.abs(pc) === 1 && ((sq >> 3) === 0 || (sq >> 3) === 7);
    const dmgTo = (sq, n) => {
      const q = b[sq]; if (!q || Math.abs(q) === 6 || n <= 0) return false;
      hp[sq] = (hp[sq] || 0) - n;
      if (hp[sq] <= 0) { kills.push({ sq, piece: q }); b[sq] = 0; hp[sq] = 0; return true; }
      return false;
    };
    let victim = -1; const path = [];
    for (let i = 1; i <= pend.dist; i++) { const r = sr + pend.ur * i, c = sc + pend.uc * i; if (!inb(r, c)) break; const sq = r * 8 + c; if (b[sq]) { victim = sq; break; } path.push(sq); }
    if (victim < 0 && !path.length) return null;
    let end = victim >= 0 ? victim : path[path.length - 1], vFinal = -1;
    const before = path.length ? path[path.length - 1] : pend.sq;
    if (pawnBad(end, P)) end = before;
    if (victim >= 0) {
      const V = b[victim], hitD = def.hitDamage == null ? 1 : def.hitDamage;
      ev.push({ t: 'hit', sq: victim, dmg: Math.abs(V) === 6 ? 0 : hitD });
      if (dmgTo(victim, hitD)) { ev[ev.length - 1].died = true; }
      else {
        let vhp = hp[victim]; hp[victim] = 0; b[victim] = 0;
        let cur = victim, wall = false;
        for (let i = 1; i <= (def.knockback || 3); i++) {
          const r = (victim >> 3) + pend.ur * i, c = (victim & 7) + pend.uc * i, sq = r * 8 + c;
          if (!inb(r, c) || pawnBad(sq, V)) { wall = true; break; }
          cur = sq;
        }
        if (cur === victim && end === victim) end = before;      // враг не сдвинулся с места — занять его клетку нельзя
        ev.push({ t: 'fly', from: victim, to: cur, wall });
        let dead = false;
        if (wall && Math.abs(V) !== 6) {
          vhp -= (def.wallDamage == null ? 1 : def.wallDamage); ev.push({ t: 'wall', sq: cur, dmg: def.wallDamage == null ? 1 : def.wallDamage });
          if (vhp <= 0) { kills.push({ sq: cur, piece: V }); dead = true; ev[ev.length - 1].died = true; }
        }
        if (!dead) {
          const visited = new Set([cur]); let n = 0;
          while (n++ < 8) {
            const q = b[cur];
            if (!q && cur !== end) break;
            if (cur === end) {                                   // на клетку, куда придёт ударивший, садиться нельзя — отскок
              const nx = nextBounce(cur); if (nx < 0) break; ev.push({ t: 'bounce', from: cur, to: nx }); cur = nx; visited.add(cur); continue;
            }
            const died = dmgTo(cur, def.fallDamage == null ? 1 : def.fallDamage);
            ev.push({ t: 'land', sq: cur, dmg: Math.abs(q) === 6 ? 0 : (def.fallDamage == null ? 1 : def.fallDamage), died });
            if (died) break;
            const nx = nextBounce(cur); if (nx < 0) break;
            ev.push({ t: 'bounce', from: cur, to: nx }); cur = nx; visited.add(cur);
          }
          function nextBounce(from) {
            const fr = from >> 3, fc = from & 7, cand = [];
            for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
              if (!r && !c) continue;
              const nr = fr + r, nc = fc + c; if (!inb(nr, nc)) continue;
              const sq = nr * 8 + nc; if (visited.has(sq) || sq === end || pawnBad(sq, V)) continue;
              cand.push({ sq, free: !b[sq] && sq !== pend.sq, dot: r * pend.ur + c * pend.uc + Math.random() * .3 });
            }
            const free = cand.filter(x => x.free), pool = free.length ? free : cand;
            if (!pool.length) return -1;
            pool.sort((a, z) => z.dot - a.dot); return pool[0].sq;
          }
          if (b[cur]) return null;                              // совсем негде приземлиться
          b[cur] = V; hp[cur] = vhp; vFinal = cur; ev.push({ t: 'settle', sq: cur });
        }
      }
    }
    const sh = hp[pend.sq]; b[pend.sq] = 0; hp[pend.sq] = 0;
    if (b[end]) return null;
    b[end] = P; hp[end] = sh;
    ev.push({ t: 'slide', from: pend.sq, to: end });
    if (inCheck(b, color)) return null;                          // свой король под шахом — удар сорван
    return { nb: b, hp, kills, ev, from: pend.sq, end, vFrom: victim, vFinal };
  }
  function glide(el, a, b, ms, o) {
    o = o || {}; const A = dispOf(a), B = dispOf(b);
    return new Promise(res => {
      const t0 = Pause.now(); let lg = 0;
      const f = now => {
        const t = Math.min(1, (now - t0) / ms), e = o.ease ? o.ease(t) : t, x = A.col + (B.col - A.col) * e, y = A.row + (B.row - A.row) * e;
        el.style.left = x * 12.5 + '%'; el.style.top = y * 12.5 + '%';
        el.style.transform = `scale(${1 + (o.arc || 0) * Math.sin(Math.PI * t)}) rotate(${(o.spin || 0) * t}deg)`;
        if (o.ghost && now - lg > 38) { lg = now; VFX.afterimage(fx, el.src, x * 12.5, y * 12.5, 12.5, { life: 320, opacity: .5, color: '#b04cff' }); }
        if (t < 1) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
  }
  async function resolveStrike(color, pend) {
    const id = G.id, alive = () => G && G.id === id, def = SK('soul', color) || {}, human = color === G.player;
    G.busy = true;
    const s = G.state, P = pend.piece;
    const fail = msg => { if (msg && human) toast(msg); G.busy = false; ui.hide = null; resetFx(); render(); return null; };
    if (s.board[pend.sq] !== P) return fail('Замах сорвался: фигуры нет на месте.');
    const plan = soulPlan(color, def, pend);
    if (!plan) return fail('Удар сорван: он оставил бы твоего короля под шахом.');
    const purple = '#c77dff', ctr = sq => { const d = dispOf(sq); return [(d.col + .5) * 12.5, (d.row + .5) * 12.5]; };
    const mk = (piece, sq, glow) => { const d = dispOf(sq), e = document.createElement('img'); e.className = 'fpc'; e.src = pimg(piece); e.alt = ''; e.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${d.col * 12.5}%;top:${d.row * 12.5}%;filter:drop-shadow(0 0 6px ${glow || purple}) drop-shadow(0 0 12px #8a2be2)`; fx.appendChild(e); return e; };
    ui.hide = new Set([plan.from]); if (plan.vFrom >= 0) ui.hide.add(plan.vFrom); ui.sel = -1; ui.targetSet = new Set(); render();
    const sc = mk(P, plan.from);
    const hit = plan.ev.find(e => e.t === 'hit'), vPiece = hit ? s.board[hit.sq] : 0;
    const vc = hit && !hit.died ? mk(vPiece, hit.sq, '#ff9bd0') : null;
    if (hit) {                                                   // удар: рывок к цели
      const A = dispOf(plan.from), V = dispOf(hit.sq);
      await sc.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(V.col - A.col) * 55}%,${(V.row - A.row) * 55}%) scale(1.25)` }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
      if (!alive()) return null;
      const [cx, cy] = ctr(hit.sq);
      VFX.ring(fx, cx, cy, { size: 24, color: '#fff', width: 4 }); VFX.ring(fx, cx, cy, { size: 32, color: purple, ms: 700 }); burst(hit.sq, 'purple', 24);
      VFX.shake(bwrap, 12, 380); VFX.hitSound(.55); VFX.thunderSound && 0;
      if (hit.dmg) dmgPop(hit.sq, hit.dmg, purple);
      if (hit.died) { burst(hit.sq, 'purple', 26); }
    } else VFX.ring(fx, ...ctr(plan.from), { size: 16, color: purple });
    // ударивший медленно подходит на клетку (инерция), враг в это время летит
    const slide = glide(sc, plan.from, plan.end, hit ? 1150 : 800, { ease: t => 1 - Math.pow(1 - t, 3) });
    if (vc) {
      let pos = hit.sq;
      for (const e of plan.ev) {
        if (!alive()) return null;
        if (e.t === 'fly') {
          const n = Math.max(1, Math.max(Math.abs((e.to >> 3) - (e.from >> 3)), Math.abs((e.to & 7) - (e.from & 7))));
          await glide(vc, e.from, e.to, 220 + n * 130, { arc: .55, spin: 540, ghost: true }); pos = e.to;
        } else if (e.t === 'wall') {
          const [cx, cy] = ctr(e.sq); VFX.ring(fx, cx, cy, { size: 22, color: '#fff', width: 4 }); burst(e.sq, 'purple', 20); VFX.shake(bwrap, 12, 350); VFX.hitSound(.45); dmgPop(e.sq, e.dmg, purple);
          if (e.died) vc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
          await sleep(220);
        } else if (e.t === 'land') {
          const [cx, cy] = ctr(e.sq); VFX.ring(fx, cx, cy, { size: 22, color: '#ffd0ff', width: 4 }); burst(e.sq, 'purple', 18); VFX.shake(bwrap, 8, 280); VFX.hitSound(.7);
          if (e.dmg) dmgPop(e.sq, e.dmg, purple);
          const q = cells[dispOf(e.sq).d].querySelector('.pc'); if (q) q.animate([{ transform: 'scale(1)' }, { transform: 'scale(.8,1.15)' }, { transform: 'scale(1)' }], { duration: 300 });
          await sleep(160);
        } else if (e.t === 'bounce') {
          await glide(vc, e.from, e.to, 330, { arc: .6, spin: 270, ghost: true }); pos = e.to;
        }
      }
    }
    await slide; if (!alive()) return null;
    // ---- запись результата в партию (тот же ход, ничего не переходит) ----
    let castle = s.castle; const nb = plan.nb;
    const lose = (bit, sq, pc) => { if (nb[sq] !== pc) castle &= ~bit; };
    lose(1, 63, 4); lose(2, 56, 4); lose(4, 7, -4); lose(8, 0, -4);
    if (nb[60] !== 6) castle &= ~3; if (nb[4] !== -6) castle &= ~12;
    const ns = { board: nb, turn: s.turn, castle, ep: -1, half: s.half, full: s.full };
    G.hp = plan.hp;
    G.cosmic = G.cosmic.map(x => x === plan.from ? plan.end : (x === plan.vFrom && plan.vFinal >= 0 ? plan.vFinal : x)).filter(x => !plan.kills.some(k => k.sq === x));
    for (const k of plan.kills) {
      const mine = Math.sign(k.piece) === color;
      G.hand.push({ id: ++G.uid, piece: k.piece, by: mine ? -color : color }); G.popId = G.uid;
      if (!mine) earn(color, valueOf(k.piece) * _RULES.captureReward + capBonus(color));
    }
    const wasChk = inCheck(s.board, s.turn);
    G.state = ns; G.keys[G.keys.length - 1] = posKey(ns); G.last = { from: plan.from, to: plan.end }; G.legal = computeLegal(ns);
    const chk = inCheck(nb, ns.turn);
    G.moves[G.moves.length - 1] += ' · ' + (def.short || 'Душа') + (plan.vFrom >= 0 ? '×' + sqName(plan.vFrom) : '') + '→' + sqName(plan.end) + (chk ? (G.legal.length ? '+' : '#') : '');
    if (chk && !wasChk) earn(color, _RULES.checkReward);
    const st = getStatus(ns, G.legal, G.keys);
    ui.hide = null; render(); renderTrays(); renderMoves(); renderStatus(); sc.remove(); if (vc) vc.remove();
    await sleep(350);
    resetFx(); G.busy = false;
    return st;
  }
  async function botSoul() {
    const col = -G.player, i = G.inv[col].skills.findIndex(x => x && x.id === 'soul' && x.cd <= 0);
    if (i < 0 || G.pending[col] || Math.random() > .6) return;
    const def = SK('soul'), b = G.state.board; let best = null, bv = .5;
    for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === col && !isHacked(sq)) {
      for (const t of ABIL.soul.targets(col, sq)) {
        const q = b[t]; let v = q ? (Math.sign(q) === -col ? (Math.abs(q) === 6 ? .3 : valueOf(q) * .8) : -valueOf(q) * 1.2) : .1;
        v += Math.random() * .3; if (v > bv) { bv = v; best = { sq, t }; }
      }
    }
    if (best) await performAbility(col, def, best.sq, best.t, i);
  }
  /* Blind Rage: клетка «вперёд» (к стороне соперника). victim=false — пустая (рывок), true — вражеская фигура (захват). */
  function rageFront(color, caster) {
    const b = G.state.board, p = b[caster];
    if (!p || Math.abs(p) === 6 || Math.sign(p) !== color) return null;
    const nrow = (caster >> 3) + (color === 1 ? -1 : 1); if (nrow < 0 || nrow > 7) return null;
    const sq = nrow * 8 + (caster & 7), q = b[sq];
    if (q === 0) {
      if (Math.abs(p) === 1 && (nrow === 0 || nrow === 7)) return null;
      const nb = b.slice(); nb[sq] = p; nb[caster] = 0;
      return inCheck(nb, color) ? null : { sq, victim: false };
    }
    if (Math.sign(q) === -color && Math.abs(q) !== 6 && !inCheck(b, color)) return { sq, victim: true };
    return null;
  }

  /* Soul Fire: 3 выстрела по прямой. t — соседняя клетка (задаёт направление). Возвращает [{sq,n,kind,end}] */
  function fireShots(def, caster, t) {
    const b0 = G.state.board, ur = Math.sign((t >> 3) - (caster >> 3)), uc = Math.sign((t & 7) - (caster & 7)), out = [];
    const walk = bd => { let r = (caster >> 3) + ur, c = (caster & 7) + uc, last = caster; while (r >= 0 && r < 8 && c >= 0 && c < 8) { const sq = r * 8 + c; last = sq; if (bd[sq]) return { hit: sq, end: sq }; r += ur; c += uc; } return { hit: -1, end: last }; };
    const w1 = walk(b0); if (w1.hit < 0) return out;
    out.push({ sq: w1.hit, n: def.damage || 2, kind: 'green', end: w1.end });
    const w2 = walk(simDamage([out[0]]).b);
    out.push({ sq: w2.hit, n: def.lastDamage || 1, kind: 'purple', end: w2.end });
    return out.filter(x => x.sq >= 0 || x.kind === 'purple');
  }
  function flyOrb(fromSq, toSq, ms, glow, size) {
    const a = dispOf(fromSq), t = dispOf(toSq), W = bwrap.offsetWidth, sz = size || 4.5;
    const o = document.createElement('div');
    o.style.cssText = `position:absolute;pointer-events:none;z-index:7;left:${(a.col + .5) * 12.5 - sz / 2}%;top:${(a.row + .5) * 12.5 - sz / 2}%;width:${sz}%;height:${sz}%;border-radius:50%;background:radial-gradient(circle,#fff 0%,${glow[0]} 35%,${glow[1]} 70%,rgba(0,0,0,0) 78%);box-shadow:0 0 14px 5px ${glow[2]}`;
    fx.appendChild(o);
    const dx = (t.col - a.col) * W / 8, dy = (t.row - a.row) * W / 8;
    const an = o.animate([{ transform: 'translate(0,0) scale(.7)' }, { transform: `translate(${dx}px,${dy}px) scale(1.1)` }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    return new Promise(r => { an.onfinish = () => { o.remove(); r(); }; setTimeout(r, ms + 150); });
  }
  const GREEN = ['#9dffb0', '#1fc84a', 'rgba(60,255,110,.8)'], PURP = ['#e3b8ff', '#9b30ff', 'rgba(170,70,255,.85)'];
  const DIRS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const nb8 = sq => DIRS8.map(([r, c]) => [(sq >> 3) + r, (sq & 7) + c]).filter(([r, c]) => r >= 0 && r < 8 && c >= 0 && c < 8).map(([r, c]) => r * 8 + c);
  /* убрать погибшие фигуры из побочных состояний (как в commit) */
  function applyKills(color, kills) {
    for (const k of kills) {
      G.cosmic = G.cosmic.filter(x => x !== k.sq);
      for (const c of [1, -1]) if (G.pending[c] && G.pending[c].sq === k.sq) G.pending[c] = null;
      const mine = Math.sign(k.piece) === color;
      G.hand.push({ id: ++G.uid, piece: k.piece, by: mine ? -color : color }); G.popId = G.uid;
      if (!mine) earn(color, valueOf(k.piece) * _RULES.captureReward + capBonus(color));
    }
  }
  async function botThrust() {
    const col = -G.player, i = G.inv[col].skills.findIndex(x => x && x.id === 'thrust' && x.cd <= 0);
    if (i < 0 || Math.random() > .7) return;
    const def = SK('thrust'), b = G.state.board; let best = null, bv = .3;
    for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === col && !isHacked(sq)) {
      for (const t of ABIL.thrust.targets(col, sq)) {
        const q = b[t], hp = G.hp[t] || maxHp(q);
        let v = valueOf(q) / (maxHp(q) || 1) + (hp <= (def.damage || 1) ? valueOf(q) * 1.5 : 0) + Math.random() * .2;
        if (v > bv) { bv = v; best = { sq, t }; }
      }
    }
    if (best) await performAbility(col, def, best.sq, best.t, i);
  }

  /* ---- Resolute Slash: телепорт на соседнюю клетку + удар по следующей в том же направлении ---- */
  const dirOf = (a, b) => [Math.sign((b >> 3) - (a >> 3)), Math.sign((b & 7) - (a & 7))];
  function slashResult(from, to, dir, n) {
    const b = G.state.board.slice(), hp = G.hp.slice(), kills = [], p = b[from];
    b[to] = p; b[from] = 0; hp[to] = hp[from]; hp[from] = 0;
    const r = (to >> 3) + dir[0], c = (to & 7) + dir[1], v = (r >= 0 && r < 8 && c >= 0 && c < 8) ? r * 8 + c : -1;
    const occ = v >= 0 && !!b[v], hit = occ && Math.abs(b[v]) !== 6;
    if (hit) { hp[v] = (hp[v] || 0) - n; if (hp[v] <= 0) { kills.push({ sq: v, piece: b[v] }); b[v] = 0; hp[v] = 0; } }
    return { b, hp, kills, v, hit, occ };
  }
  const slashLand = (from, to) => { const b = G.state.board; if (b[to] && to !== from) return false; return !(Math.abs(b[from]) === 1 && ((to >> 3) === 0 || (to >> 3) === 7)); };
  function slashFirst(color, caster, def) {
    return nb8(caster).filter(t => slashLand(caster, t) && !inCheck(slashResult(caster, t, dirOf(caster, t), def.damage || 2).b, color));
  }
  function slashSecond(color, caster, d1, def) {
    return nb8(d1).filter(t => t !== caster && slashLand(caster, t) && !inCheck(slashResult(caster, t, dirOf(d1, t), def.blackDamage || 3).b, color));
  }
  function slashBest(col, def, caster, d1) {
    const r1 = slashResult(caster, d1, dirOf(caster, d1), def.damage || 2);
    let best = { v: r1.hit ? botEval(col, [{ sq: r1.v, n: def.damage || 2 }]) : -Infinity, second: -1 };
    for (const t of slashSecond(col, caster, d1, def)) {
      const r = slashResult(caster, t, dirOf(d1, t), def.blackDamage || 3);
      if (!r.hit) continue;
      const v = botEval(col, [{ sq: r.v, n: def.blackDamage || 3 }], 8);
      if (v > best.v) best = { v, second: t };
    }
    return best;
  }
  async function slashTp(from, to, piece, prev) {
    const A = dispOf(from), B = dispOf(to), dx = (B.col - A.col) * 100, dy = (B.row - A.row) * 100, ang = Math.atan2(B.row - A.row, B.col - A.col);
    const mk = d => { const e = document.createElement('img'); e.className = 'fpc'; e.src = pimg(piece); e.alt = ''; e.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${d.col * 12.5}%;top:${d.row * 12.5}%;filter:drop-shadow(0 0 6px #ff4fa8)`; fx.appendChild(e); return e; };
    const c1 = prev || mk(A);
    for (let i = 0; i < 3; i++) VFX.streak(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5 + (i - 1) * 2.2, ang, 8, { life: 260 });
    try { VFX.hitSound(.4); } catch (e) {}
    const sc = Math.abs(dx) > Math.abs(dy) ? '1.5,.7' : '.7,1.5';
    await c1.animate([{ opacity: 1, filter: 'blur(0) brightness(1)', transform: 'translate(0,0)' }, { opacity: 0, filter: 'blur(8px) brightness(2.6)', transform: `translate(${dx * .3}%,${dy * .3}%) scale(${sc})` }], { duration: G.skip ? 0 : 150, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    c1.remove();
    const c2 = mk(B);
    c2.animate([{ opacity: 0, filter: 'blur(8px) brightness(2.6)', transform: `translate(${-dx * .3}%,${-dy * .3}%)` }, { opacity: 1, filter: 'blur(0) brightness(1) drop-shadow(0 0 6px #ff4fa8)', transform: 'translate(0,0)' }], { duration: G.skip ? 0 : 150, easing: 'ease-out', fill: 'forwards' });
    await sleep(150);
    return c2;
  }
  async function slashFx(fin, v, dir, black, occ) {
    const F = dispOf(fin), V = v >= 0 ? dispOf(v) : null, cx = (F.col + .5) * 12.5, cy = (F.row + .5) * 12.5;
    const tx = V ? (V.col + .5) * 12.5 : cx + (dir[1] || 0) * 10, ty = V ? (V.row + .5) * 12.5 : cy + (dir[0] || 0) * 10;
    if (black) {
      if (!V || !occ) return;                                          // второй телепорт на пустую клетку — без молнии
      VFX.screenFlash(); VFX.thunderSound(); VFX.shake(bwrap, 18, 500);
      VFX.blackLightning(fx, { from: { x: cx, y: cy }, to: { x: tx, y: ty }, bolts: 3 });
      burst(v, 'red', 24);
      await new Promise(r => setTimeout(r, 600));                      // молнию пропустить нельзя (sleep тут не используется)
    } else {
      [-38, 38].forEach((rot, i) => setTimeout(() => {
        const e = document.createElement('div');
        e.style.cssText = `position:absolute;pointer-events:none;z-index:8;left:${tx}%;top:${ty}%;width:24%;height:2.6%;margin:-1.3% 0 0 -12%;border-radius:50%;background:linear-gradient(90deg,rgba(255,79,168,0),#fff 45%,#ff4fa8 62%,rgba(255,79,168,0));box-shadow:0 0 14px 4px rgba(255,79,168,.85)`;
        fx.appendChild(e);
        e.animate([{ transform: `rotate(${rot}deg) scaleX(0)`, opacity: 1 }, { transform: `rotate(${rot}deg) scaleX(1.2)`, opacity: 1, offset: .5 }, { transform: `rotate(${rot}deg) scaleX(1.3)`, opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
      }, i * 90));
      try { VFX.hitSound(.8); } catch (e) {}
      shake(bwrap, 6); if (V) burst(v, 'pink', 20);
      await sleep(380);
    }
  }
  const ABIL = {
    red: {
      targets(color, caster) {
        const def = SK('red') || {};
        return enemyTargets(color, caster, def.range || 3).filter(t => !inCheck(redSim(def, t).b, color));    // нельзя оставить своего короля под шахом
      },
      async run(color, caster, target, sl, def) {
        const a = dispOf(caster), t = dispOf(target), W = bwrap.offsetWidth;
        const o = document.createElement('div');
        o.style.cssText = `position:absolute;pointer-events:none;z-index:7;left:${(a.col + .5) * 12.5 - 4}%;top:${(a.row + .5) * 12.5 - 4}%;width:8%;height:8%;border-radius:50%;background:radial-gradient(circle,#fff 0%,#ff8c8c 28%,#e01010 60%,rgba(120,0,0,0) 76%);box-shadow:0 0 20px 7px rgba(230,20,20,.85)`;
        fx.appendChild(o);
        const dx = (t.col - a.col) * W / 8, dy = (t.row - a.row) * W / 8;
        const an = o.animate([{ transform: 'translate(0,0) scale(.6)' }, { transform: `translate(${dx}px,${dy}px) scale(1.6)` }], { duration: 520, easing: 'ease-in', fill: 'forwards' });
        await new Promise(r => { an.onfinish = r; setTimeout(r, 650); });
        o.remove();
        const list = redList(def, target), sim = simDamage(list);
        const pre = G.state.board;
        const st = commit(color, def, sl, sim.b, sim.hp, (def.short || 'Красн') + '×' + sqName(target), caster, target, sim.kills);
        render(); renderTrays(); renderMoves(); renderStatus();
        for (const it of list) if (it.sq !== target && pre[it.sq] && Math.abs(pre[it.sq]) !== 6) { burst(it.sq, 'red', 12); dmgPop(it.sq, it.n); }
        dmgPop(target, list[0].n);
        await explosion(target, 'red');
        return st;
      }
    },
    blue: {
      targets(color, caster) {
        const def = SK('blue') || {}, b = G.state.board;
        return enemyTargets(color, caster, def.range || 3).filter(t => {
          if (G.hp[t] <= (def.damage || 2)) { const nb = b.slice(); nb[t] = 0; return !inCheck(nb, color); }   // добьёт на месте
          return blueDests(color, def, caster, t).length > 0;
        });
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id, dmg = def.damage || 2;
        const A = dispOf(caster), V = dispOf(target), b0 = G.state.board, piece = b0[target];
        const lethal = G.hp[target] <= dmg;
        const mk = (tag, css) => { const e = document.createElement(tag); e.style.cssText = 'position:absolute;pointer-events:none;' + css; fx.appendChild(e); return e; };
        render();
        await zoomOn(caster, target); if (!alive()) return;
        // синий плоский эффект рядом с кастующей фигурой, повёрнутый в сторону цели
        const ang = Math.atan2(V.row - A.row, V.col - A.col), ux = Math.sign(V.col - A.col), uy = Math.sign(V.row - A.row);
        const ex = (A.col + .5 + Math.cos(ang) * .55) * 12.5, ey = (A.row + .5 + Math.sin(ang) * .55) * 12.5;
        const disc = mk('div', `z-index:6;left:${ex}%;top:${ey}%;width:22%;height:22%;margin:-11% 0 0 -11%;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.9) 0%,rgba(120,200,255,.85) 25%,rgba(40,100,255,.6) 55%,rgba(20,40,200,0) 72%);box-shadow:0 0 18px 4px rgba(80,160,255,.7)`);
        const rot = ang * 180 / Math.PI + 90;
        disc.animate([{ transform: `rotate(${rot}deg) scale(.2,.05)`, opacity: 0 }, { transform: `rotate(${rot}deg) scale(1,.34)`, opacity: 1, offset: .35 }, { transform: `rotate(${rot + 40}deg) scale(1,.34)`, opacity: 1 }], { duration: 900, fill: 'forwards', easing: 'ease-out' });
        await sleep(450); if (!alive()) return;
        // притягиваем врага к себе
        ui.lapse = { target }; render();
        const clone = mk('img', `z-index:6;left:${V.col * 12.5}%;top:${V.row * 12.5}%;width:12.5%;height:12.5%;object-fit:contain;filter:drop-shadow(0 0 8px #4aa8ff)`);
        clone.src = pimg(piece);
        const px = (A.col + ux - V.col) * 100, py = (A.row + uy - V.row) * 100, pullT = `translate(${px}%,${py}%) scale(.92)`;
        await clone.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: pullT }], { duration: G.skip ? 0 : 520, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        let dest = -1;
        if (!lethal) {
          await zoomOut(); if (!alive()) return;
          ui.targetSet = new Set(blueDests(color, def, caster, target)); render();
          if (color === G.player) {
            toast('Куда бросить? Выбери подсвеченную клетку. Esc — отмена.');
            dest = await new Promise(res => { ui.lapse.resolve = res; });
          } else {                  // бот: предпочитает клетку под ударом своих фигур
            await sleep(450);
            const ds = blueDests(color, def, caster, target), good = ds.filter(d => { const nb = G.state.board.slice(); nb[d] = piece; nb[target] = 0; return isAttacked(nb, d, color); });
            dest = rnd(good.length ? good : ds);
          }
          ui.targetSet = new Set(); if (!alive()) return;
          if (dest < 0) {              // отмена: враг возвращается на место, ход и перезарядка не тратятся
            await clone.animate([{ transform: pullT }, { transform: 'translate(0,0) scale(1)' }], { duration: 350, fill: 'forwards' }).finished.catch(() => {});
            disc.remove(); clone.remove(); ui.lapse = null; render(); return 'cancel';
          }
          await sleep(1);
        }
        const nb = G.state.board.slice(), hp = G.hp.slice(); let st, kills = [];
        if (lethal) {
          await clone.animate([{ transform: pullT, opacity: 1 }, { transform: pullT + ' scale(.1) rotate(90deg)', opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.catch(() => {});
          kills = [{ sq: target, piece }]; nb[target] = 0; hp[target] = 0;
          ui.lapse = null; disc.remove();
          st = commit(color, def, sl, nb, hp, (def.short || 'Син') + '×' + sqName(target), caster, target, kills);
          render(); renderTrays(); renderMoves(); renderStatus(); clone.remove();
          dmgPop(target, dmg, '#6fb4ff'); await explosion(target, true);
          return st;
        }
        const D = dispOf(dest), tx = (D.col - V.col) * 100, ty = (D.row - V.row) * 100;
        await clone.animate([{ transform: pullT }, { transform: `translate(${(px + tx) / 2}%,${(py + ty) / 2 - 40}%) scale(1.45) rotate(180deg)`, offset: .5 }, { transform: `translate(${tx}%,${ty}%) scale(1) rotate(360deg)` }], { duration: G.skip ? 0 : 560, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        nb[dest] = piece; nb[target] = 0; hp[dest] = hp[target] - dmg; hp[target] = 0;
        ui.lapse = null; disc.remove();
        st = commit(color, def, sl, nb, hp, (def.short || 'Син') + sqName(target) + '→' + sqName(dest), target, dest, kills);
        render(); renderTrays(); renderMoves(); renderStatus(); clone.remove();
        dmgPop(dest, dmg, '#6fb4ff'); await explosion(dest, true);
        return st;
      }
    },
    fist: {
      targets(color, caster) {
        const def = SK('fist') || {};
        return enemyTargets(color, caster, def.range || 1).filter(t => [def.damage || 2, def.successDamage || 3].every(n => !inCheck(simDamage([{ sq: t, n }]).b, color)));
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id;
        const A = dispOf(caster), V = dispOf(target), piece = G.state.board[caster];
        render();
        await zoomOn(caster, target); if (!alive()) return;
        const ok = color === G.player ? await fistGame(def, target, sl) : (await sleep(450), Math.random() < .35);   // бот попадает в окно не всегда
        if (!alive()) return;
        if (ok === 'cancel') return 'cancel';
        const dmg = ok ? (def.successDamage || 3) : (def.damage || 2);
        const aImg = cells[A.d].querySelector('.pc'), clone = document.createElement('img');
        clone.className = 'fpc'; clone.src = pimg(piece); clone.alt = ''; clone.style.left = A.col * 12.5 + '%'; clone.style.top = A.row * 12.5 + '%';
        clone.style.zIndex = 6; fx.appendChild(clone); if (aImg) aImg.style.visibility = 'hidden';
        const dx = (V.col - A.col) * 100, dy = (V.row - A.row) * 100;
        await clone.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .72}%,${dy * .72}%) scale(1.35)` }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        const cx = (V.col + .5) * 12.5, cy = (V.row + .5) * 12.5, ax = (A.col + .5) * 12.5, ay = (A.row + .5) * 12.5;
        if (ok) {                                   // ЧЁРНАЯ ВСПЫШКА
          VFX.screenFlash(); VFX.thunderSound(); VFX.shake(bwrap, 18, 550);
          VFX.blackLightning(fx, { from: { x: ax, y: ay }, to: { x: cx, y: cy }, bolts: 3 });
          VFX.blackLightning(fx, { from: { x: cx + (Math.random() - .5) * 30, y: -8 }, to: { x: cx, y: cy }, bolts: 2, power: 1.3 });
          burst(target, 'red', 26);
        } else { burst(target, 'blue', 22); shake(bwrap, 7); }
        await sleep(ok ? 380 : 220);
        const sim = simDamage([{ sq: target, n: dmg }]);
        const st = commit(color, ok ? Object.assign({}, def, { cooldown: 0 }) : def, sl, sim.b, sim.hp, (def.short || 'Кул') + (ok ? '⚡' : '') + '×' + sqName(target), caster, target, sim.kills);
        render(); renderTrays(); renderMoves(); renderStatus(); clone.remove();
        dmgPop(target, dmg, ok ? '#ff2a2a' : '#6fb4ff');
        await sleep(ok ? 650 : 450);
        return st;
      }
    },
    balls: {
      targets(color, caster) {
        const def = SK('balls') || {};
        return enemyTargets(color, caster, def.range || 3).filter(t => !inCheck(simDamage(ballList(color, def, t)).b, color));
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id;
        const list = ballList(color, def, target), b2 = list.length > 1 ? list[1].sq : -1;
        await flyBall(caster, target, 330); if (!alive()) return;
        burst(target, 'metal', 14); shake(bwrap, 5);
        if (b2 >= 0) { await sleep(120); await flyBall(target, b2, 300); if (!alive()) return; burst(b2, 'metal', 14); shake(bwrap, 5); }
        const sim = simDamage(list);
        const st = commit(color, def, sl, sim.b, sim.hp, (def.short || 'Шар') + '×' + sqName(target) + (b2 >= 0 ? '→' + sqName(b2) : ''), caster, target, sim.kills);
        render(); renderTrays(); renderMoves(); renderStatus();
        for (const it of list) dmgPop(it.sq, it.n, '#cfd3d8');
        await sleep(650);
        return st;
      }
    },
    rage: {
      valid(color, caster) { return !!rageFront(color, caster); },
      targets(color, caster) { const f = rageFront(color, caster); return f && f.victim ? [f.sq] : []; },
      async run(color, caster, _t, sl, def) {
        const id = G.id, alive = () => G && G.id === id, human = color === G.player;
        const f = rageFront(color, caster); if (!f) return 'cancel';
        const b0 = G.state.board, A = dispOf(caster), V = dispOf(f.sq), piece = b0[caster], vPiece = f.victim ? b0[f.sq] : 0;
        const cen = d => ({ x: d.col + .5, y: d.row + .5 }), pct = v => (v - .5) * 12.5;          // клетки → % слоя (левый верх картинки 12.5%)
        const mkImg = (src, d) => { const e = document.createElement('img'); e.className = 'fpc'; e.src = src; e.alt = ''; e.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${d.col * 12.5}%;top:${d.row * 12.5}%;will-change:left,top,transform`; fx.appendChild(e); return e; };
        const ang0 = Math.atan2(V.row - A.row, V.col - A.col);
        ui.hide = new Set(f.victim ? [caster, f.sq] : [caster]); ui.sel = -1; ui.targetSet = new Set(); render();
        const cc = mkImg(pimg(piece), A);
        for (let i = 0; i < 4; i++) VFX.streak(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5 + (i - 1.5) * 2.4, ang0, 9, { life: 300 });
        VFX.hitSound(.8);
        const dist = f.victim ? .5 : 1;                                      // до врага — рывок на полпути, в пустоту — на целую клетку
        await cc.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${(V.col - A.col) * 100 * dist}%,${(V.row - A.row) * 100 * dist}%) scale(1.2)` }], { duration: 230, easing: 'cubic-bezier(.6,0,1,.6)', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        const nb = G.state.board.slice(), hp = G.hp.slice();
        if (!f.victim) {                                                     // просто рывок вперёд
          VFX.ring(fx, (V.col + .5) * 12.5, (V.row + .5) * 12.5, { size: 16, color: '#ffb347' }); shake(bwrap, 5);
          nb[f.sq] = piece; nb[caster] = 0; hp[f.sq] = hp[caster]; hp[caster] = 0;
          const st = commit(color, def, sl, nb, hp, (def.short || 'Яр') + sqName(caster) + '→' + sqName(f.sq), caster, f.sq, []);
          ui.hide = null; render(); renderTrays(); renderMoves(); renderStatus(); cc.remove();
          await sleep(250); return st;
        }
        // ---- столкновение и захват ----
        const mx = (A.col + V.col) / 2 + .5, my = (A.row + V.row) / 2 + .5;
        VFX.ring(fx, mx * 12.5, my * 12.5, { size: 22, color: '#fff', width: 4 }); VFX.ring(fx, mx * 12.5, my * 12.5, { size: 30, color: '#ff8a3a', ms: 700 });
        burst(f.sq, 'metal', 22); VFX.shake(bwrap, 12, 350); VFX.hitSound(.6);
        const vc = mkImg(pimg(vPiece), V); vc.style.filter = 'drop-shadow(0 0 8px #ff5a1f)';
        let p = { x: V.col + .5 - (V.col - A.col) * .25, y: V.row + .5 - (V.row - A.row) * .25 };
        let tgt = { x: p.x, y: p.y }, pv = { x: p.x, y: p.y }, dir = { x: V.col - A.col, y: V.row - A.row };
        const dl = Math.hypot(dir.x, dir.y) || 1; dir = { x: dir.x / dl, y: dir.y / dl };
        // управление: мышь/палец (игрок) или обход фигур (бот)
        const fr = bwrap.getBoundingClientRect();
        const onMove = e => { const r = bwrap.getBoundingClientRect(); tgt = { x: Math.max(.5, Math.min(7.5, (e.clientX - r.left) / r.width * 8)), y: Math.max(.5, Math.min(7.5, (e.clientY - r.top) / r.height * 8)) }; };
        if (human) { window.addEventListener('pointermove', onMove); window.addEventListener('pointerdown', onMove); }
        let way = [], wi = 0, wt = 0;
        if (!human) {
          const pcs = []; for (let sq = 0; sq < 64; sq++) if (b0[sq] && sq !== caster && sq !== f.sq) { const d = dispOf(sq); pcs.push({ x: d.col + .5, y: d.row + .5 }); }
          let cur = { x: p.x, y: p.y };
          while (pcs.length && way.length < 9) { pcs.sort((a, b) => Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(b.x - cur.x, b.y - cur.y)); const n = pcs.splice(Math.floor(Math.random() * Math.min(2, pcs.length)), 1)[0]; way.push(n); cur = n; }
        }
        const hud = document.createElement('div'); hud.className = 'ragehud';
        hud.innerHTML = '<div class="rn"></div><div class="rd"></div><div class="rb"><i></i></div>'; document.body.appendChild(hud);
        const wind = VFX.windLoop();
        const flightMs = def.flightMs || 3000, hitCd = def.hitCooldownMs || 900, tickMs = def.tickMs || 110;
        const lastHit = {}; let pts = 0, lastTick = 0, lastGhost = 0, lastAng = Math.atan2(dir.y, dir.x), lastAngT = 0, speed = 0;
        const dmgOf = n => {
          const steps = def.damageSteps || [[0, 1], [3, 2], [6, 3]]; let d = 1;
          for (const [th, v] of steps) if (n >= th) d = v;
          const top = steps[steps.length - 1][0]; if (n > top) d += Math.floor((n - top) / (def.extraEvery || 10));
          return d;
        };
        const setHud = (left) => { hud.querySelector('.rn').textContent = 'ЯРОСТЬ ×' + pts; hud.querySelector('.rd').textContent = 'урон: ' + dmgOf(pts); hud.querySelector('.rb i').style.width = Math.max(0, left / flightMs * 100) + '%'; };
        setHud(flightMs);
        const hitters = []; for (let sq = 0; sq < 64; sq++) if (b0[sq] && sq !== caster && sq !== f.sq) hitters.push({ sq, d: dispOf(sq), el: cells[dispOf(sq).d] });
        await new Promise(done => {
          const t0 = Pause.now(); let last = t0;
          const frame = now => {
            if (!alive()) { done(); return; }
            const el = now - t0, dt = Math.max(.001, Math.min(.05, (now - last) / 1000)); last = now;
            if (!human) { wt += dt; if (wt > .38) { wt = 0; wi++; } const w = way[Math.min(wi, way.length - 1)]; if (w && el < flightMs - 350) tgt = { x: w.x, y: w.y }; else tgt = { x: 4, y: 4 }; }
            const k = 1 - Math.exp(-dt * 14);
            pv = { x: p.x, y: p.y }; p = { x: p.x + (tgt.x - p.x) * k, y: p.y + (tgt.y - p.y) * k };
            const vx = (p.x - pv.x) / dt, vy = (p.y - pv.y) / dt; speed = Math.hypot(vx, vy);
            if (speed > .8) { dir = { x: dir.x + (vx / speed - dir.x) * .35, y: dir.y + (vy / speed - dir.y) * .35 }; const l = Math.hypot(dir.x, dir.y) || 1; dir = { x: dir.x / l, y: dir.y / l }; }
            const cp = { x: p.x + dir.x * .3, y: p.y + dir.y * .3 }, vp = { x: p.x - dir.x * .5, y: p.y - dir.y * .5 };
            const lift = 1.22 + Math.sin(el / 90) * .03, tilt = Math.max(-25, Math.min(25, vx * 1.6));
            const fl = `drop-shadow(${-vx * .5}px ${-vy * .5}px ${3 + Math.min(10, speed * .5)}px rgba(255,130,40,.8))`;
            cc.style.left = pct(cp.x) + '%'; cc.style.top = pct(cp.y) + '%'; cc.style.transform = `scale(${lift}) rotate(${tilt}deg)`; cc.style.filter = fl;
            vc.style.left = pct(vp.x) + '%'; vc.style.top = pct(vp.y) + '%'; vc.style.transform = `scale(${lift - .1}) rotate(${tilt * 2 + el / 3}deg)`; vc.style.filter = fl;
            wind.set(Math.min(1, speed / 25));
            if (speed > 4 && now - lastGhost > 32) {                                  // шлейф и линии скорости
              lastGhost = now;
              VFX.afterimage(fx, cc.src, pct(cp.x), pct(cp.y), 12.5, { life: 280, opacity: Math.min(.55, speed / 30), blur: 2 });
              VFX.afterimage(fx, vc.src, pct(vp.x), pct(vp.y), 12.5, { life: 280, opacity: Math.min(.45, speed / 35), blur: 3, color: '#ff4a1f' });
              if (speed > 9) VFX.streak(fx, p.x * 12.5, p.y * 12.5 + (Math.random() - .5) * 7, Math.atan2(-dir.y, -dir.x), 6 + Math.min(14, speed * .5), { life: 240 });
            }
            if (now - lastAngT > 80) {                                                // резкий поворот → кольцо-импульс
              const a = Math.atan2(dir.y, dir.x); let da = Math.abs(a - lastAng); if (da > Math.PI) da = 2 * Math.PI - da;
              if (speed > 5 && da > .9) { VFX.ring(fx, p.x * 12.5, p.y * 12.5, { size: 12 + Math.min(10, speed * .4), color: '#ffd84a', ms: 450 }); VFX.hitSound(1.4); }
              lastAng = a; lastAngT = now;
            }
            if (now - lastTick > tickMs) {                                            // столкновения (по тикам)
              for (const h of hitters) {
                const hx = h.d.col + .5, hy = h.d.row + .5;
                if (Math.min(Math.hypot(cp.x - hx, cp.y - hy), Math.hypot(vp.x - hx, vp.y - hy)) > .8) continue;
                if (now - (lastHit[h.sq] || -1e9) < hitCd) continue;
                lastHit[h.sq] = now; lastTick = now; pts++;
                VFX.ring(fx, hx * 12.5, hy * 12.5, { size: 18, color: '#fff', width: 4, ms: 480 }); burst(h.sq, 'metal', 12); VFX.hitSound(1 + Math.min(1.5, pts * .08)); VFX.shake(bwrap, 4 + Math.min(6, pts), 220);
                const img = h.el.querySelector('.pc'); if (img) img.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${dir.x * 14}px,${dir.y * 14}px) rotate(${dir.x * 18}deg)` }, { transform: 'translate(0,0) rotate(0)' }], { duration: 320 });
                setHud(flightMs - el); const rn = hud.querySelector('.rn'); rn.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 200 });
                break;
              }
            }
            hud.querySelector('.rb i').style.width = Math.max(0, (flightMs - el) / flightMs * 100) + '%';
            if (el >= flightMs) { done(); return; }
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        });
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onMove); wind.stop(); hud.remove();
        if (!alive()) return;
        // ---- приземление: ближайшие свободные клетки ----
        let dmg = dmgOf(pts); const vhp = G.hp[f.sq];
        const base = G.state.board.slice(); base[caster] = 0; base[f.sq] = 0;
        const okSq = (sq, pc) => !(Math.abs(pc) === 1 && ((sq >> 3) === 0 || (sq >> 3) === 7));
        const empties = []; for (let sq = 0; sq < 64; sq++) if (!base[sq]) empties.push(sq);
        const cd = sq => { const d = dispOf(sq); return Math.hypot(d.col + .5 - p.x, d.row + .5 - p.y); };
        const near = (sq, list) => list.filter(x => x !== sq).sort((a, b) => { const da = dispOf(a), db = dispOf(b), ds = dispOf(sq); return Math.hypot(da.col - ds.col, da.row - ds.row) - Math.hypot(db.col - ds.col, db.row - ds.row); });
        const plan = dm => {
          const dies = vhp - dm <= 0, cands = empties.filter(sq => okSq(sq, piece)).sort((a, b) => cd(a) - cd(b));
          for (const c of cands.slice(0, 14)) {
            const test = base.slice(); test[c] = piece;
            if (dies) { if (!inCheck(test, color)) return { c, v: -1, dies }; continue; }
            for (const v of near(c, empties).filter(sq => okSq(sq, vPiece))) { const t2 = test.slice(); t2[v] = vPiece; if (!inCheck(t2, color)) return { c, v, dies }; }
          }
          return null;
        };
        let pl = plan(dmg);
        if (!pl && vhp - dmg <= 0) { dmg = Math.max(1, vhp - 1); pl = plan(dmg); }       // добить нельзя (открылся бы шах) — враг остаётся жить
        if (!pl) pl = { c: caster, v: f.sq, dies: false, back: true };
        const Dc = dispOf(pl.c), Dv = pl.v >= 0 ? dispOf(pl.v) : null;
        const ease = 'cubic-bezier(.2,.9,.3,1)', fromC = { x: parseFloat(cc.style.left), y: parseFloat(cc.style.top) }, fromV = { x: parseFloat(vc.style.left), y: parseFloat(vc.style.top) };
        const drop = (el, from, D) => el.animate([{ left: from.x + '%', top: from.y + '%', transform: el.style.transform }, { left: D.col * 12.5 + '%', top: D.row * 12.5 + '%', transform: 'scale(1.5)', offset: .7 }, { left: D.col * 12.5 + '%', top: D.row * 12.5 + '%', transform: 'scale(1)' }], { duration: 320, easing: ease, fill: 'forwards' }).finished.catch(() => {});
        await Promise.all([drop(cc, fromC, Dc), Dv ? drop(vc, fromV, Dv) : (vc.remove(), 0)]);
        if (!alive()) return;
        const fn = G.state.board.slice(), fh = G.hp.slice(), kills = [];
        fn[caster] = 0; fn[f.sq] = 0; fn[pl.c] = piece; fh[pl.c] = fh[caster]; if (pl.c !== caster) fh[caster] = 0;
        if (pl.dies) { kills.push({ sq: f.sq, piece: vPiece }); fh[f.sq] = 0; }
        else { fn[pl.v] = vPiece; const nh = vhp - dmg; if (pl.v !== f.sq) fh[f.sq] = 0; fh[pl.v] = nh; }
        VFX.ring(fx, (Dc.col + .5) * 12.5, (Dc.row + .5) * 12.5, { size: 20, color: '#fff', width: 4 });
        if (Dv) VFX.ring(fx, (Dv.col + .5) * 12.5, (Dv.row + .5) * 12.5, { size: 26, color: '#ff5a1f', width: 4, ms: 650 });
        VFX.shake(bwrap, 14, 450); VFX.hitSound(.5);
        const st = commit(color, def, sl, fn, fh, (def.short || 'Яр') + '[' + pts + ']' + sqName(caster) + '×' + sqName(f.sq) + '→' + sqName(pl.c), caster, pl.c, kills);
        ui.hide = null; render(); renderTrays(); renderMoves(); renderStatus(); cc.remove(); vc.remove();
        if (pl.v >= 0) burst(pl.v, 'red', 18); else burst(f.sq, 'red', 22);
        dmgPop(pl.dies ? f.sq : pl.v, dmg, '#ff7a1f');
        try { collectCoin(color, pl.c); } catch (e) {}
        await sleep(700);
        return st;
      }
    },
    soul: {
      targets(color, caster) {
        const def = SK('soul') || {}, b = G.state.board, out = [];
        if (G.pending[color] || !b[caster] || Math.sign(b[caster]) !== color) return out;
        for (let ur = -1; ur <= 1; ur++) for (let uc = -1; uc <= 1; uc++) {
          if (!ur && !uc) continue;
          for (let i = 1; i <= (def.range || 3); i++) {
            const r = (caster >> 3) + ur * i, c = (caster & 7) + uc * i;
            if (r < 0 || r > 7 || c < 0 || c > 7) break;
            const sq = r * 8 + c; out.push(sq);
            if (b[sq]) break;                                  // дальше занятой клетки замахнуться нельзя
          }
        }
        return out;
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id;
        const dr = (target >> 3) - (caster >> 3), dc = (target & 7) - (caster & 7), piece = G.state.board[caster];
        G.pending[color] = { sq: caster, piece, ur: Math.sign(dr), uc: Math.sign(dc), dist: Math.max(Math.abs(dr), Math.abs(dc)), left: def.delay || 2 };
        const slot = G.inv[color].skills[sl]; if (slot) slot.cd = def.cooldown || 0;
        const A = dispOf(caster), T = dispOf(target), ang = Math.atan2(T.row - A.row, T.col - A.col);
        ui.hide = new Set([caster]); render();
        const cl = document.createElement('img'); cl.className = 'fpc'; cl.src = pimg(piece); cl.alt = '';
        cl.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${A.col * 12.5}%;top:${A.row * 12.5}%;filter:drop-shadow(0 0 6px #c77dff) drop-shadow(0 0 12px #8a2be2)`; fx.appendChild(cl);
        VFX.ring(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5, { size: 18, color: '#c77dff', ms: 650 }); VFX.hitSound(.5);
        await cl.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-Math.cos(ang) * 30}%,${-Math.sin(ang) * 30}%) scale(1.1)`, offset: .6 }, { transform: `translate(${-Math.cos(ang) * 30}%,${-Math.sin(ang) * 30}%) scale(1.1)` }], { duration: 480, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        if (color === G.player) toast('Замах готов. Удар случится после твоего второго хода (счётчик на фигуре).');
        return 'noturn';
      }
    },
    sfire: {
      targets(color, caster) {
        const def = SK('sfire') || {}, b = G.state.board, out = [];
        if (!b[caster] || Math.sign(b[caster]) !== color) return out;
        for (const t of nb8(caster)) {
          const sh = fireShots(def, caster, t), f = sh[0];
          if (!f || f.sq < 0 || Math.sign(b[f.sq]) !== -color || Math.abs(b[f.sq]) === 6) continue;
          if (inCheck(simDamage(sh.filter(x => x.sq >= 0)).b, color)) continue;
          out.push(t);
        }
        return out;
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id;
        const shots = fireShots(def, caster, target), g = shots[0], p = shots[1];
        const A = dispOf(caster);
        VFX.ring(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5, { size: 16, color: '#5dff7a', ms: 500 }); VFX.hitSound(.5);
        await sleep(200); if (!alive()) return;
        const f1 = flyOrb(caster, g.end, 330, GREEN, 4.5); await sleep(90); const f2 = flyOrb(caster, g.end, 330, GREEN, 4.5);
        await Promise.all([f1, f2]); if (!alive()) return;
        burst(g.sq, 'green', 18); shake(bwrap, 6); dmgPop(g.sq, g.n, '#6dff8a');
        await sleep(260); if (!alive()) return;
        VFX.ring(fx, (A.col + .5) * 12.5, (A.row + .5) * 12.5, { size: 14, color: '#c77dff', ms: 450 });
        await flyOrb(caster, p.end, 300, PURP, 5); if (!alive()) return;
        if (p.sq >= 0) { burst(p.sq, 'purple', 16); shake(bwrap, 5); dmgPop(p.sq, p.n, '#c77dff'); }
        const list = shots.filter(x => x.sq >= 0), sim = simDamage(list);
        const st = commit(color, def, sl, sim.b, sim.hp, (def.short || 'Огонь') + '×' + sqName(g.sq) + (p.sq >= 0 && p.sq !== g.sq ? '→' + sqName(p.sq) : ''), caster, g.sq, sim.kills);
        render(); renderTrays(); renderMoves(); renderStatus();
        await sleep(650);
        return st;
      }
    },
    thrust: {
      targets(color, caster) {
        const b = G.state.board, out = [];
        if (!b[caster] || Math.sign(b[caster]) !== color) return out;
        for (const t of nb8(caster)) if (b[t] && Math.sign(b[t]) === -color && Math.abs(b[t]) !== 6) out.push(t);
        return out;
      },
      async run(color, caster, target, sl, def) {
        const id = G.id, alive = () => G && G.id === id;
        const piece = G.state.board[caster], A = dispOf(caster), T = dispOf(target);
        const slot = G.inv[color].skills[sl]; if (slot) slot.cd = def.cooldown || 0;
        ui.hide = new Set([caster]); render();
        const cl = document.createElement('img'); cl.className = 'fpc'; cl.src = pimg(piece); cl.alt = '';
        cl.style.cssText = `position:absolute;pointer-events:none;z-index:7;width:12.5%;height:12.5%;object-fit:contain;left:${A.col * 12.5}%;top:${A.row * 12.5}%;filter:drop-shadow(0 0 6px #c77dff) drop-shadow(0 0 12px #8a2be2)`; fx.appendChild(cl);
        const dx = (T.col - A.col) * 100, dy = (T.row - A.row) * 100;
        await cl.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${-dx * .18}%,${-dy * .18}%) scale(1.05)`, offset: .35 }, { transform: `translate(${dx * .62}%,${dy * .62}%) scale(1.3)` }], { duration: 330, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
        if (!alive()) return;
        VFX.ring(fx, (T.col + .5) * 12.5, (T.row + .5) * 12.5, { size: 20, color: '#c77dff', ms: 550 }); burst(target, 'purple', 20); shake(bwrap, 8); VFX.hitSound(.8);
        const n = def.damage || 1, sim = simDamage([{ sq: target, n }]), s = G.state;
        let castle = s.castle;
        const lose = (bit, sq, pc) => { if (sim.b[sq] !== pc) castle &= ~bit; };
        lose(1, 63, 4); lose(2, 56, 4); lose(4, 7, -4); lose(8, 0, -4);
        G.hp = sim.hp; applyKills(color, sim.kills);
        const ns = { board: sim.b, turn: s.turn, castle, ep: s.ep, half: s.half, full: s.full };
        G.state = ns; if (G.keys.length) G.keys[G.keys.length - 1] = posKey(ns); G.legal = computeLegal(ns);
        if (G.moves.length) G.moves[G.moves.length - 1] += ' · ' + (def.short || 'Пинок') + '×' + sqName(target);
        ui.hide = null; render(); renderTrays(); renderMoves(); renderStatus(); cl.remove();
        dmgPop(target, n, '#c77dff');
        await sleep(550);
        return 'noturn';
      }
    },
    slash: {
      targets(color, caster) {
        const b = G.state.board; if (!b[caster] || Math.sign(b[caster]) !== color) return [];
        return slashFirst(color, caster, SK('slash') || {});
      },
      async run(color, caster, d1, sl, def) {
        const id = G.id, alive = () => G && G.id === id, human = color === G.player, piece = G.state.board[caster];
        const dir1 = dirOf(caster, d1), B = dispOf(d1);
        ui.hide = new Set([caster]); ui.sel = -1; ui.targetSet = new Set(); render();
        let cl = await slashTp(caster, d1, piece, null); if (!alive()) return;
        // короткое окно: можно отменить удар и сделать второй телепорт (третьего нет)
        let second = -1; const cands = slashSecond(color, caster, d1, def), winMs = def.windowMs || 800;
        if (cands.length) {
          if (human) {
            ui.lapse = { target: -1 }; ui.targetSet = new Set(cands); render();
            const ring = document.createElement('div');
            ring.style.cssText = `position:absolute;pointer-events:none;z-index:8;left:${(B.col + .5) * 12.5}%;top:${(B.row + .5) * 12.5}%;width:30%;height:30%;margin:-15% 0 0 -15%;border-radius:50%;border:3px solid #ff4fa8;box-shadow:0 0 12px #ff4fa8`;
            fx.appendChild(ring); ring.animate([{ transform: 'scale(1)', opacity: .8 }, { transform: 'scale(.4)', opacity: 1 }], { duration: winMs, easing: 'linear', fill: 'forwards' });
            const lp = ui.lapse, pr = new Promise(res => { lp.resolve = res; });
            second = await Promise.race([pr, sleep(winMs).then(() => -1)]);
            lp.resolve = null; ui.lapse = null; ui.targetSet = new Set(); ring.remove();
            if (!alive()) return; render();
          } else {
            const best = slashBest(color, def, caster, d1); await sleep(winMs * .45); if (!alive()) return;
            if (best.second >= 0) second = best.second;
          }
        }
        let fin = d1, dir = dir1, n = def.damage || 2, black = false;
        if (second >= 0) { cl = await slashTp(d1, second, piece, cl); if (!alive()) return; fin = second; dir = dirOf(d1, second); n = def.blackDamage || 3; black = true; }
        const res = slashResult(caster, fin, dir, n);
        await slashFx(fin, res.v, dir, black, res.occ); if (!alive()) return;
        if (G.cosmic.includes(caster)) { G.cosmic = G.cosmic.filter(x => x !== caster); G.cosmic.push(fin); }
        for (const c of [1, -1]) { const pd = G.pending[c]; if (!pd) continue; if (c === color && pd.sq === caster) pd.sq = fin; else if (res.kills.some(k => k.sq === pd.sq)) G.pending[c] = null; }
        const san = (def.short || 'Рез') + sqName(caster) + '→' + sqName(d1) + (second >= 0 ? '→' + sqName(second) + '⚡' : '') + (res.hit ? '×' + sqName(res.v) : '');
        const st = commit(color, def, sl, res.b, res.hp, san, caster, fin, res.kills);
        ui.hide = null; render(); renderTrays(); renderMoves(); renderStatus(); cl.remove();
        if (res.hit) dmgPop(res.v, n, black ? '#ff2a2a' : '#ff7ac0');
        await sleep(600);
        return st;
      }
    },
    candle: { use(color) {
      if (!G.dn) return false;
      candleSync(); const set = [], b = G.state.board;
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === color && !G.candles.includes(i)) set.push(i);
      if (!set.length) { toast('У всех твоих фигур уже есть свечи.'); return 'none'; }
      return startPick('candle', set, 'Выбери свою фигуру, ей зажгут свечу (Esc — отмена)');
    } },
    boots: { use(color) {
      if (!G.dn) return false;
      candleSync(); const set = [], b = G.state.board;
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === color && canDrown(b[i]) && !G.boots.includes(i)) set.push(i);
      if (!set.length) { toast('Обувать некого.'); return 'none'; }
      return startPick('boots', set, 'Выбери фигуру, ей наденут жёлтые башмачки (Esc — отмена)');
    } },
    sachok: { use(color) {
      const b = G.state.board, set = [];
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === color && netTargets(i).length) set.push(i);
      if (!set.length) { toast('Рядом с твоими фигурами нет кристаллов.'); return 'none'; }
      if (set.includes(ui.sel)) return aimItem('sachok', ui.sel);
      return startPick('sachok', set, 'Выбери фигуру с сачком (Esc — отмена)');
    } },
    locator: { use() { toast('📡 Локатор работает сам: ночью кристаллы видны.'); return 'none'; } },
    rake: { use(color) {
      if (!G.dn) return false;
      const set = [], b = G.state.board, sel = ui.sel;
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === color && rakeTargets(i).length) set.push(i);
      if (!set.length) { toast('Рядом с твоими фигурами нет куч листьев.'); return 'none'; }
      if (set.includes(sel)) return aimItem('rake', sel);
      return startPick('rake', set, 'Выбери фигуру с граблями (Esc — отмена)');
    } },
    syringe: { use(color) {
      if (!G.dn) return false;
      const set = [], b = G.state.board, sel = ui.sel;
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === color && syringeAim(i, color).length) set.push(i);
      if (!set.length) { toast('Шприцем некого достать (2 клетки по прямой или диагонали).'); return 'none'; }
      if (set.includes(sel)) return aimItem('syringe', sel);
      return startPick('syringe', set, 'Выбери фигуру со шприцем (Esc — отмена)');
    } },
    lamp: { use(color) {
      if (!G.dn) return false;
      const set = [...lampSpots(color)];
      if (!set.length) { toast('Некуда поставить: нужна пустая клетка рядом с твоей фигурой.'); return 'none'; }
      return startPick('lamp', set, 'Выбери пустую клетку рядом со своей фигурой (Esc — отмена)');
    } },
    pot: { use(color) {
      if (!G.dn) return false;
      const set = [...lampSpots(color)];
      if (!set.length) { toast('Некуда поставить: нужна пустая клетка рядом с твоей фигурой.'); return 'none'; }
      return startPick('pot', set, 'Выбери пустую клетку для котла (Esc — отмена)');
    } },
    indicator: { use(color) {
      if (!G.dn) return false;
      if (isNight()) { toast('Метку ставят днём, пока фигуры видно.'); return 'none'; }
      candleSync(); const set = [], b = G.state.board;
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === -color && !G.marks.some(m => m.sq === i && m.by === color)) set.push(i);
      if (!set.length) { toast('Нет вражеских фигур без метки.'); return 'none'; }
      return startPick('indicator', set, 'Выбери вражескую фигуру: она будет видна ночью (Esc — отмена)');
    } },
    scroll: {
      use(color) {
        const free = [];
        for (let i = 0; i < 64; i++) if (!G.state.board[i] && !G.coins.includes(i)) free.push(i);
        const n = Math.min(3, free.length);
        for (let k = 0; k < n; k++) { const sq = free.splice(Math.floor(Math.random() * free.length), 1)[0]; G.coins.push(sq); G.newCoins.push(sq); }
        return n > 0;
      }
    }
  };

  /* применение навыка, который тратит ход */
  async function performAbility(color, def, caster, target, slotIdx) {
    const A = ABIL[def.id]; if (!A || !G) return;
    if (G.online && color === G.player) netAct({ k: 'abil', color, id: def.id, caster, target, slot: slotIdx });
    const id = G.id; G.busy = true; G.skip = false; ui.sel = -1; ui.targetSet = new Set(); ui.cast = null;
    render();
    let st; const preB = G.state.board.slice(), preP = preB[caster], hitBees = G.dn && target != null && target >= 0 ? G.bees.filter(sq => cheb(sq, target) <= (def.splash || 0)) : [];
    try { st = await A.run(color, caster, target, slotIdx, def); } catch (e) { console.error(e); st = undefined; }
    if (!G || G.id !== id) { resetFx(); return; }
    ui.lapse = null; ui.hide = null; resetFx(); G.busy = false; G.skip = false;
    if (hitBees.length && st !== 'cancel') {                              // навык задел пчёл: рой съедает ту фигуру, что ударила (кроме короля)
      G.bees = G.bees.filter(sq => !hitBees.includes(sq));
      const nb = G.state.board; let from = nb[caster] === preP ? caster : -1;
      if (from < 0) { let bd = 99; for (let t = 0; t < 64; t++) if (nb[t] === preP && preB[t] !== preP) { const d = cheb(caster, t); if (d < bd) { bd = d; from = t; } } }
      if (from >= 0 && Math.abs(preP) !== 6) G.beeEat.push({ sq: from, piece: preP });
      toast('🐝 Пчёлы разозлились!');
    }
    if (st === 'cancel' || st === 'noturn') { if (G.dn && st === 'noturn') { const s3 = dnPending(); renderAll(); if (s3) endGame(s3); return; } renderAll(); return; }      // отмена или навык без траты хода
    afterMove(st || null);
  }

  /* ---- витрина ---- */
  function pickN(arr, n) { const a = arr.slice(), r = []; while (a.length && r.length < n) r.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return r; }
  function rollShop() {
    if (G.shop && G.state.full - G.shop.at < _SR.refreshFullMoves) return;
    G.shop = { items: _ITEMS.filter(x => !x.loot && (!x.night || G.dn) && (!x.season || x.season === G.season)).map(x => x.id), skills: pickN(_SKILLS, _SR.offersPerShelf).map(x => x.id), at: G.state.full };
  }
  function giveItem(c, id, q) { q = q || 1; const it = G.inv[c].items.find(x => x.id === id); if (it) it.n = Math.min(_SR.itemStackMax, it.n + q); else G.inv[c].items.push({ id, n: Math.min(_SR.itemStackMax, q) }); }
  function itemCount(c, id) { const it = G.inv[c].items.find(x => x.id === id); return it ? it.n : 0; }

  /* ---- UI: использование ---- */
  function cancelCast() {
    if (!ui.cast) return;
    ui.cast = null; ui.targetSet = new Set();
    if (ui.sel >= 0 && G) selectSq(ui.sel); else if (G) render();
  }
  function hitBee(color, def, caster, target, slotIdx) {
    const b = G.state.board, piece = b[caster], rest = b.slice(); rest[caster] = 0;
    if (Math.abs(piece) !== 6 && inCheck(rest, color)) { toast('Нельзя: рой съест эту фигуру и откроет твоего короля.'); render(); return; }
    ui.sel = -1; ui.targetSet = new Set();
    G.bees = G.bees.filter(sq => sq !== target);
    if (Math.abs(piece) !== 6) G.beeEat.push({ sq: caster, piece });
    burst(target, 'metal', 14); toast('🐝 Пчёлы разозлились!');
    const san = (def.short || 'Удар') + '×🐝' + sqName(target);
    if (def.endsTurn === false) {
      const sl = G.inv[color].skills[slotIdx]; if (sl) sl.cd = def.cooldown || 0;
      const st = dnPending(); renderAll(); if (st) endGame(st); return;
    }
    const st = commit(color, def, slotIdx, b.slice(), G.hp.slice(), san, caster, target, []);
    renderAll(); afterMove(st || null);
  }
  function clickSkill(i) {
    if (!G || G.over) return;
    if (ui.pick) { ui.pick = null; ui.targetSet = new Set(); render(); }
    if (ui.fist) { if (ui.fist.slot === i) ui.fist.press(); return; }
    if (!myTurn()) { toast('Навыки — только в твой ход.'); return; }
    if (ui.placing) endPlacing();
    const sl = G.inv[G.player].skills[i];
    if (!sl) { toast('Слот пуст — купи навык в магазине.'); return; }
    const def = SK(sl.id); if (!def) return;
    if (hungry(G.player)) { toast('Король голодает — навыки не работают. Накорми его!'); return; }
    if (G.forced[G.player] && def.endsTurn !== false) { toast('Шах с рулетки: сначала сходи королём.'); return; }
    if (ui.cast && ui.cast.i === i) { cancelCast(); return; }
    if (ui.cast) cancelCast();
    if (sl.cd > 0) { toast('«' + def.name + '» перезаряжается: ещё ходов — ' + sl.cd + '.'); return; }
    const A = ABIL[def.id]; if (!A) { toast('Для навыка нет механики в app.js.'); return; }
    const color = G.player, b = G.state.board;
    const needSel = def.kind === 'select' || def.kind === 'select-target';
    let caster = -1;
    if (needSel) {
      caster = ui.sel;
      if (caster < 0 || !b[caster] || Math.sign(b[caster]) !== color) { toast('Сначала выбери свою фигуру на доске, потом навык.'); return; }
      if (isHacked(caster)) { toast('Эта фигура взломана и не слушается.'); return; }
      if (G.sand && Math.abs(b[caster]) !== 6) { toast('Под Сандевистаном действует только король.'); return; }
    }
    if (def.kind === 'select' || def.kind === 'active') {
      if (A.valid && !A.valid(color, caster)) { toast('Сейчас этот навык применить нельзя.'); return; }
      performAbility(color, def, caster, caster, i); return;
    }
    const t = A.targets(color, caster);
    const bees = G.dn && caster >= 0 ? G.bees.filter(sq => !t.includes(sq) && cheb(sq, caster) <= (def.range || 1)) : [];   // пчёл можно ударить нарочно
    if (!t.length && !bees.length) { toast('Нет подходящих целей.'); return; }
    ui.cast = { i, def, caster, bees }; ui.targetSet = new Set(t.concat(bees)); render();
    toast('Выбери цель (Esc — отмена)');
  }
  function clickItem(id) {
    if (!G || G.over) return;
    const def = IT(id); if (!def) return;
    if (def.kind === 'passive') { toast('«' + def.name + '» работает сам — нажимать не нужно.'); return; }
    if (!myTurn()) { toast('Предметы — только в твой ход.'); return; }
    const A = def.food ? { use: c => eat(c, def) } : ABIL[id]; if (!A || !A.use) { toast('Для предмета нет механики в app.js.'); return; }
    if (!itemCount(G.player, id)) return;
    const own = G.inv[G.player].items.find(x => x.id === id);
    if (own.cd > 0) { toast('«' + def.name + '» перезаряжается: ещё ходов — ' + own.cd + '.'); return; }
    const ur = A.use(G.player);
    if (ur === 'pending' || ur === 'none') return;
    if (ur === false) { toast('Сейчас использовать нельзя.'); return; }
    const it = G.inv[G.player].items.find(x => x.id === id);
    if (def.consumable !== false) { it.n--; if (it.n <= 0) G.inv[G.player].items = G.inv[G.player].items.filter(x => x !== it); }
    render();
  }
  /* ---- отрисовка инвентаря ---- */
  const tipAttr = (n, d, l) => ' data-tn="' + esc(n) + '" data-td="' + esc(d) + '" data-tl="' + esc(l) + '"';
  /* ---------- голод короля, еда и котёл ---------- */
  const HR = Object.assign({ enabled: true, max: 20, perTurn: 1, everyTurns: 2, desertEvery: 4, cookTurns: 4, portions: 2 }, typeof HUNGER_RULES !== 'undefined' ? HUNGER_RULES : {});
  const potAt = sq => (G.pots || []).find(x => x.sq === sq);
  const hungry = c => HR.enabled && G.dn && G.food && G.food[c] <= 0;
  function eat(c, def) {
    if (!G.dn || !HR.enabled) return false;
    if (G.food[c] >= HR.max) { toast('Король сыт, не лезет.'); return 'none'; }
    G.food[c] = Math.min(HR.max, G.food[c] + def.food); G.starve[c] = 0;
    toast('😋 Король съел: ' + def.name + ' (+' + def.food + ' сытости)'); renderMoney();
    return true;
  }
  function hungerStep(c) {
    for (const x of G.pots) if (x.left > 0 && --x.left === 0) toast('🍲 Готово! Нажми на котёл, чтобы забрать.');
    if (!HR.enabled) return;
    const was = G.food[c]; if (++G.hn[c] % HR.everyTurns === 0) G.food[c] = Math.max(0, was - HR.perTurn);
    const who = G.hot ? (c === 1 ? 'Белый король' : 'Чёрный король') : c === G.player ? 'Твой король' : 'Король соперника';
    if (G.food[c] === 5 && was > 5) toast('🍗 ' + who + ' проголодался!');
    if (G.food[c] > 0) return;
    if (was > 0) { toast('💀 ' + who + ' голодает: навыки не работают, пешки начнут сбегать!'); G.starve[c] = 0; return; }
    if (++G.starve[c] % HR.desertEvery) return;
    const pawns = []; G.state.board.forEach((p, i) => { if (p === c) pawns.push(i); });
    while (pawns.length) { const sq = pawns.splice(Math.floor(Math.random() * pawns.length), 1)[0]; if (dnKill(sq)) { burst(sq, 'red', 16); toast('🏃 Пешка сбежала от голодного короля!'); break; } }
  }
  function collectPot(sq) {
    if (!G.dn) return; const x = potAt(sq); if (!x) return;
    G.pots = G.pots.filter(y => y !== x); burst(sq, 'metal', 16); toast('💥 Котёл разбит' + (x.left > 0 || x.dish ? ', еда пропала!' : '.'));
  }
  /* блюдо зависит от того, сколько стоили продукты */
  const dishFor = ids => { const sum = ids.reduce((a, id) => a + IT(id).cost, 0); return sum <= 7 ? 'soup' : sum <= 11 ? 'stew' : 'feast'; };
  function openPot(pot) {
    if (!myTurn()) { toast('Котёл — только в свой ход.'); return; }
    const c = G.player;
    if (pot.left > 0) { toast('🍲 Ещё варится: ходов — ' + Math.ceil(pot.left / 2)); return; }
    if (pot.dish) {
      const d = IT(pot.dish); giveItem(c, pot.dish, HR.portions); pot.dish = null; renderAll(); toast('Забрал: ' + d.name + ' ×' + HR.portions); return;
    }
    const have = G.inv[c].items.filter(x => { const d = IT(x.id); return d && d.food && !d.dish; }), chosen = [];
    if (have.reduce((a, x) => a + x.n, 0) < 3) { toast('Для готовки нужно 3 любых еды (купи в магазине).'); return; }
    const draw = () => modal('<h3>🍲 Котёл</h3><p>Положи 3 продукта (' + chosen.length + '/3)</p><div class="rrow">' +
      have.map(x => { const d = IT(x.id), left = x.n - chosen.filter(i => i === x.id).length; return '<button class="btn small ghost" data-f="' + x.id + '"' + (left && chosen.length < 3 ? '' : ' disabled') + '><img class="fic" alt="" src="' + d.icon + '"> ' + esc(d.name) + ' ×' + left + '</button>'; }).join('') +
      '</div><p>' + chosen.map(i => '<img class="fic" alt="" src="' + IT(i).icon + '">').join(' ') + (chosen.length === 3 ? ' → <b>' + esc(IT(dishFor(chosen)).name) + '</b>: ' + HR.portions + ' порции по +' + IT(dishFor(chosen)).food : '') + '</p>' +
      '<div class="btns"><button class="btn ghost" id="pNo">Отмена</button><button class="btn" id="pGo"' + (chosen.length === 3 ? '' : ' disabled') + '>Варить (' + HR.cookTurns + ' хода)</button></div>', (box, close) => {
        box.querySelector('#pNo').onclick = close;
        for (const b of box.querySelectorAll('[data-f]')) b.onclick = () => { chosen.push(b.dataset.f); draw(); };
        box.querySelector('#pGo').onclick = () => {
          close(); if (!G || G.pots.indexOf(pot) < 0) return;
          for (const id of chosen) { const it = G.inv[c].items.find(x => x.id === id); if (it) it.n--; }
          G.inv[c].items = G.inv[c].items.filter(x => x.n > 0);
          pot.dish = dishFor(chosen); pot.left = HR.cookTurns * 2; renderAll(); toast('🔥 Варится!');
        };
      });
    draw();
  }
  function botEat() {
    const c = -G.player; if (!HR.enabled || !G.dn || G.food[c] > 6) return;
    const own = G.inv[c].items.find(x => (IT(x.id) || {}).food);
    if (own) { G.food[c] = Math.min(HR.max, G.food[c] + IT(own.id).food); if (--own.n <= 0) G.inv[c].items = G.inv[c].items.filter(x => x !== own); return; }
    const funds = G.money[c] + (netOn() ? Internet.botFunds(c) : 0), can = _ITEMS.filter(x => x.food && !x.loot && x.cost <= funds).sort((a, b) => b.food - a.food)[0];
    if (!can || G.bought[c] || blockedBuy(c)) return;
    if (netOn()) { if (!Internet.botPay(c, can.cost)) return; } else G.money[c] = r2(G.money[c] - can.cost); G.bought[c] = true; G.food[c] = Math.min(HR.max, G.food[c] + can.food);
  }

  /* ---------- проверка: приходит к тем, у кого слишком много монет ---------- */
  const PR = Object.assign({ enabled: true, turns: 20, bribe: 15, chances: [[30, .7], [25, .3], [20, .1]], bigLimit: 50, bigTurns: 30, bigBribe: 22,
    moveChance: .25, grace: 10, diagChance: .35, diagTurns: 3 }, typeof INSPECT_RULES !== 'undefined' ? INSPECT_RULES : {});
  const INSP_SAY = ['Так-так-так… а это у нас что?', 'Чек на этого коня имеется?', 'Записываю…', 'Ферзь оформлен официально?', 'Откуда монетки, ваше величество?', 'Не отвлекайтесь, играйте. Я просто посмотрю.',
    'А пешки у вас по договору?', 'Ой, нарушеньице!', 'Где печать на ладье?', 'Подпишите здесь. И здесь. И вот тут.', 'У меня обед, подождите. Шучу, не подождём.', 'Картошка задекларирована?',
    'Алло! Алло! Вы меня слышите?', 'Ещё одну справочку!', 'Ваш слон ходит по диагонали. Подозрительно.', 'А можно ксерокопию короля?'];
  const INSP_NOTE = ['📩 Вам новое требование №', '⚠ Срочно! Форма 3-КОНЬ №', '🔔 Напоминание о напоминании №', '📎 Приложите приложение №', '💳 Подозрительный платёж №', '📞 Пропущенный вызов №'];
  const INSP_ERR = ['Ошибка 404: совесть не найдена', 'Ваш отчёт потерян. Заполните заново.', 'Обнаружена незадекларированная пешка', 'Сеанс истекает. Или нет.', 'Вы уверены, что вы уверены?', 'Принтер просит внимания'];
  const inspected = c => !!(G && G.dn && G.insp && G.insp[c] > 0);
  const blockedBuy = c => inspected(c) && G.diag[c] > 0;
  const inspFee = c => G.inspBig[c] ? PR.bigBribe : PR.bribe;
  const diagToast = () => toast('🔒 Идёт диагностика платежей: покупки, биржа и рулетка закрыты ещё ходов — ' + G.diag[G.player] + '.');
  const sideWord = c => G.hot ? (c === 1 ? ' к белым' : ' к чёрным') : c === G.player ? ' к тебе' : ' к сопернику';
  function inspArrive(c, big) {
    G.insp[c] = big ? PR.bigTurns : PR.turns; G.inspBig[c] = big ? 1 : 0; G.diag[c] = 0; G.diagWait[c] = 1;
    toast((big ? '🚨 КРУПНАЯ ПРОВЕРКА пришла' : '📋 Проверка пришла') + sideWord(c) + '!');
  }
  function inspEnd(c) { G.insp[c] = 0; G.diag[c] = 0; G.inspBig[c] = 0; G.inspCd[c] = PR.grace; }
  function inspStep(mover) {
    if (!PR.enabled) return;
    if (inspected(mover)) {
      if (G.diag[mover] > 0 && --G.diag[mover] === 0) G.diagWait[mover] = 3;
      else if (G.diagWait[mover] > 0) G.diagWait[mover]--;
      if (--G.insp[mover] === 0) { inspEnd(mover); toast('📋 Проверка ушла. Пока что.'); }
    } else if (G.inspCd[mover] > 0) G.inspCd[mover]--;
    const next = -mover;
    if (inspected(next) && !G.diag[next] && !(G.diagWait[next] > 0) && Math.random() < PR.diagChance) G.diag[next] = PR.diagTurns;
    for (const c of [1, -1]) {
      const m = G.money[c], big = m >= PR.bigLimit;
      if (inspected(c)) { if (big && !G.inspBig[c]) inspArrive(c, true); continue; }
      if (G.inspCd[c] > 0 || c !== mover) continue;           // бросок — один раз после каждого своего хода
      const rule = PR.chances.find(x => m >= x[0]);
      if (big || (rule && Math.random() < rule[1])) inspArrive(c, big);
    }
  }
  function bribe(c) {
    if (!inspected(c)) return;
    const fee = inspFee(c);
    if (G.money[c] < fee) { toast('Не хватает: проверке нужно ' + fee + ' монет.'); return; }
    G.money[c] = r2(G.money[c] - fee); inspEnd(c);
    toast('🤝 Проверка взяла ' + fee + ' монет и ушла.'); renderAll(); inspUi();
  }

  /* противные звуки */
  function sfx(kind) {
    const a = window.Roulette && Roulette.audio(); if (!a || a.state !== 'running') return;
    const beep = (f, at, len, type, vol) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + len * .8); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len);
    };
    if (kind === 'printer') for (let i = 0; i < 34; i++) beep(i % 9 < 6 ? 1500 + (i % 3) * 420 : 240, i * .045, .032, 'sawtooth', .07);     // матричный принтер
    else if (kind === 'phone') for (let r = 0; r < 2; r++) for (let i = 0; i < 14; i++) beep(i % 2 ? 1320 : 1050, r * .9 + i * .04, .038, 'square', .09);
    else if (kind === 'buzz') { beep(110, 0, .55, 'sawtooth', .22); beep(117, 0, .55, 'square', .14); }
    else if (kind === 'stamp') { beep(75, 0, .16, 'square', .4); beep(2400, .2, .05, 'square', .08); }
    else if (kind === 'squeak') for (let i = 0; i < 12; i++) beep(2100 + i * 130 * (i % 2 ? 1 : -1), i * .05, .05, 'sine', .1);
  }
  document.addEventListener('pointerdown', () => { if (G && (inspected(1) || inspected(-1)) && window.Roulette) Roulette.audio(); });

  let inspMoveKey = '', inspNextPop = 0, inspNextLoad = 0, inspNextNoise = 0;
  function inspClear() { for (const e of document.querySelectorAll('#insp,#diag,.ipop')) e.remove(); }
  function inspUi() {
    if (!G || G.over || !inspected(G.player) || $('#game').classList.contains('hidden')) { inspClear(); return false; }
    const c = G.player;
    let card = $('#insp');
    if (!card) {
      card = document.createElement('div'); card.id = 'insp';
      card.innerHTML = '<span class="iface">👩‍💼</span><div><b></b><i></i></div><button class="btn small"></button>';
      document.body.appendChild(card); card.querySelector('button').onclick = () => bribe(G.player);
    }
    card.querySelector('b').textContent = (G.inspBig[c] ? 'КРУПНАЯ проверка: ещё ходов ' : 'Проверка: ещё ходов ') + G.insp[c];
    card.querySelector('button').textContent = 'Дать ' + inspFee(c) + ' 🪙';
    let d = $('#diag');
    if (!G.diag[c]) { if (d) d.remove(); }
    else {
      if (!d) {
        d = document.createElement('div'); d.id = 'diag';
        d.innerHTML = '<h4>🔍 ДИАГНОСТИКА ПЛАТЕЖЕЙ</h4><div class="dbar"><i></i></div><div class="dlog"></div><b></b>';
        document.body.appendChild(d); sfx('buzz'); inspNextNoise = Date.now() + 900;
      }
      d.querySelector('b').textContent = '🔒 Покупки, биржа и рулетка: ещё ходов ' + G.diag[c];
    }
    return true;
  }
  const rndNo = () => 100 + Math.floor(Math.random() * 900);
  function ipop(cls, html, ms) {
    const e = document.createElement('div'); e.className = 'ipop ' + cls; e.innerHTML = html;
    document.body.appendChild(e); setTimeout(() => e.remove(), ms); return e;
  }
  const scatter = e => { e.style.left = 3 + Math.random() * 45 + 'vw'; e.style.top = 6 + Math.random() * 52 + 'vh'; };
  function errDialog() {
    const e = ipop('err', '<h4>⛔ Ошибка ' + rndNo() + '</h4><p>' + rnd(INSP_ERR) + '</p><button class="btn small">ОК</button>', 8000);
    scatter(e); sfx('buzz');
    e.querySelector('button').onclick = () => { e.remove(); if (Math.random() < .45) errDialog(); };   // закрыл — а там ещё одно
  }
  /* лезет на экран: реплики, бумажки, печати, уведомления, ошибки, капчи и вечные загрузки */
  function inspPop() {
    if (document.querySelectorAll('.ipop').length >= 6) return;
    const card = $('#insp'), say = rnd(INSP_SAY); card.querySelector('i').textContent = say;
    const now = Date.now();
    let kind = rnd(['face', 'paper', 'stamp', 'note', 'note', 'err', 'captcha', 'load']);
    if (kind === 'load' && now < inspNextLoad) kind = 'note';
    if (kind === 'face') { scatter(ipop('face', '<span>👩‍💼</span><p>' + say + '</p>', 3500)); sfx('squeak'); }
    else if (kind === 'paper') { scatter(ipop('paper', '<h4>АКТ ПРОВЕРКИ № ' + rndNo() + '</h4><p>' + say + '</p><span>🖊 📋 🔍</span>', 3800)); sfx('printer'); }
    else if (kind === 'stamp') { scatter(ipop('stamp', rnd(['ПРОВЕРЕНО', 'ОТКАЗАНО', 'НАРУШЕНИЕ', 'КОПИЯ']), 2800)); sfx('stamp'); shake(document.body, 9); }
    else if (kind === 'note') {
      for (let i = 0; i < 3; i++) setTimeout(() => { if (!inspected(G && G.player)) return; const e = ipop('note', rnd(INSP_NOTE) + rndNo(), 4500); e.style.top = 8 + document.querySelectorAll('.ipop.note').length * 46 + 'px'; sfx('stamp'); }, i * 350);
    } else if (kind === 'err') errDialog();
    else if (kind === 'captcha') {
      const e = ipop('captcha', '<label><input type="checkbox"> Подтвердите, что вы не король</label>', 7000); scatter(e); sfx('phone');
      e.querySelector('input').onchange = () => { e.innerHTML = '❌ Не похоже. Попробуйте позже.'; sfx('buzz'); setTimeout(() => e.remove(), 1200); };
    } else {
      inspNextLoad = now + 18000;
      const e = ipop('load', '<div class="spinr">⏳</div><p>Загрузка декларации…</p><div class="dbar"><i></i></div><b>0%</b>', 3600);
      let v = 0; const t = setInterval(() => { if (!e.isConnected) return clearInterval(t); v = v < 99 ? Math.min(99, v + 6 + Math.floor(Math.random() * 9)) : (Math.random() < .3 ? 12 : 99); e.querySelector('b').textContent = v + '%'; e.querySelector('i').style.width = v + '%'; }, 200);
      sfx('printer');
    }
  }
  const DIAG_LINES = ['Проверяем монету №', 'Пересчитываем пешки, заход №', 'Запрос в королевский банк №', 'Сверяем подпись коня №', 'Ищем чек на свечку №', 'Ошибка сверки, начинаем заново №'];
  setInterval(() => {
    if (!inspUi()) return;
    const now = Date.now(), d = $('#diag');
    if (d) {
      const bar = d.querySelector('i'), w = (parseFloat(bar.style.width) || 0) + 9;
      bar.style.width = (w > 96 ? 3 : w) + '%';
      const log = d.querySelector('.dlog'), line = document.createElement('div'); line.textContent = rnd(DIAG_LINES) + rndNo(); log.prepend(line);
      while (log.children.length > 5) log.lastChild.remove();
      if (now > inspNextNoise) { inspNextNoise = now + 2500 + Math.random() * 2000; sfx(rnd(['printer', 'printer', 'phone', 'squeak'])); }
    }
    if (now > inspNextPop && $('#modal').classList.contains('hidden')) { inspNextPop = now + 1400 + Math.random() * 2000; inspPop(); }
    /* иногда ходит за тебя: решается один раз на каждый твой ход */
    if (!myTurn() || promoOpen || drag || ui.pick || ui.cast || ui.placing || !$('#modal').classList.contains('hidden')) return;
    const key = G.id + ':' + G.moves.length;
    if (inspMoveKey === key) return;
    inspMoveKey = key;
    if (Math.random() >= PR.moveChance) return;
    const id = G.id;
    toast('👩‍💼 «Дайте-ка я сама схожу!»');
    setTimeout(() => {
      if (!G || G.id !== id || G.over || !myTurn() || !inspected(G.player) || inspMoveKey !== key || !G.legal.length) return;
      clearSel(false); playMove(rnd(G.legal));
    }, 1400);
  }, 700);

  Mail.init({ G: () => G, on: () => magicOn(), myTurn: () => myTurn(), toast, r2, renderAll: () => renderAll(), png: PNG, sacrifice: () => mailSacrifice(), wish: (id, c) => mailWish(id, c) });
  Internet.init({ send: d => Net.send('net', d), watch: () => watchTok(), studyPick: (s, p) => studyPick(s, p), edu: c => ({ study: eduOf().study.filter(x => x.c === c), grads: grads(c), count: eduCount(c) }), disc: c => discount(c), farmBoost: c => farmBoost(c), magicBuy: (c, id) => magicBuy(c, id), mage: c => mageOf(c), G: () => G, myTurn: () => myTurn(), toast, fmt, r2, renderAll: () => renderAll(), blocked: c => blockedBuy(c),
    give: (c, id, n) => giveItem(c, id, n), implant: (c, id) => installImplant(c, id), hasImplant: (c, id) => implOf(c).list.includes(id), foods: () => foodList(), item: id => IT(id), bought: c => !!G.bought[c], setBought: c => { G.bought[c] = true; }, count: (c, id) => itemCount(c, id), stackMax: () => _SR.itemStackMax, slotFree: (c, id) => slotFree(c, id), img: p => pimg(p), cell: sq => [...document.querySelectorAll('#board .sq')].find(e => dispOf(sq).col === (+e.dataset.d % 8) && dispOf(sq).row === (+e.dataset.d >> 3)), lock: v => { if (G) G.busy = v; }, lose: c => { G.busy = false; renderAll(); endGame({ type: 'police', winner: -c }); } });

  /* ---------- киберимпланты короля ---------- */
  const IR = Object.assign({ cells: 10 }, typeof IMPLANT_RULES !== 'undefined' ? IMPLANT_RULES : {});
  const IMPLANTS = { sandevistan: { name: 'Сандевистан', ic: '⚡', load: 4, cd: 5, moves: 3, desc: 'Король делает 3 хода подряд со взятиями. Первые два можно через шах, третий должен закончиться в безопасной клетке.' },
    axolotl: { name: 'Аксолотль', ic: '🦎', load: 3, cd: 5, passive: true, desc: 'Движок в лобной доле. Пассивно: когда король берёт любую фигуру, все перезарядки навыков и имплантов сбрасываются. Потом сам перезаряжается 5 ходов.' },
    camo: { name: 'Оптическая маскировка', ic: '👻', load: 4, cd: 10, turns: 5, desc: 'Соперник 5 своих ходов не видит короля. Ход не тратится.' },
    deck: { name: 'Кибердек', ic: '💻', load: 3, cd: 5, desc: 'Взламывает вражескую фигуру: 2 хода соперника она не может ходить. Взломанному королю мат не ставится. Ход не тратится.' },
    accel: { name: 'Акселератор', ic: '💉', load: 0, cd: 0, y: true, desc: 'Укол: −2 ячейки имплантов, но психоз теперь наступает на 1 ячейку раньше. Ход не тратится, перезарядки нет.' } };
  const slotFree = (c, id) => IMPLANTS[id].passive || IMPLANTS[id].y || activeImpl(c).length < 2;   // R и T — два слота, Y — только акселератор
  const activeImpl = c => implOf(c).list.filter(id => !IMPLANTS[id].passive && !IMPLANTS[id].y);
  function axolotl(c) {
    const im = G.impl && implOf(c); if (!im || !im.list.includes('axolotl') || im.cd.axolotl > 0) return false;
    const sanding = G.sand && G.sand.c === c && G.sand.id === 'sandevistan';
    if (!sanding && !G.inv[c].skills.some(x => x && x.cd > 0) && !Object.values(im.cd).some(v => v > 0)) return false;   // нечего откатывать — не тратим
    for (const sl of G.inv[c].skills) if (sl) sl.cd = 0;
    im.cd = { axolotl: IMPLANTS.axolotl.cd };
    toast('🦎 Аксолотль: все перезарядки сброшены!'); try { VFX.screenFlash(); } catch (e) {}
    return true;
  }
  const implOf = c => { if (!G.impl) G.impl = { 1: { list: [], load: 0, cd: {} }, '-1': { list: [], load: 0, cd: {} } }; return G.impl[c]; };
  const around = sq => { const o = [], r = sq >> 3, c = sq & 7; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && r + dr >= 0 && r + dr < 8 && c + dc >= 0 && c + dc < 8) o.push((r + dr) * 8 + c + dc); return o; };
  const kingSteps = (b, k, c) => around(k).filter(t => Math.abs(b[t]) !== 6 && (Math.sign(b[t]) !== c || rampage(c)));   // псих ест и своих
  const shifted = (b, from, to) => { const nb = b.slice(); nb[to] = nb[from]; nb[from] = 0; return nb; };
  /* есть ли путь из n шагов, заканчивающийся не под боем */
  function canFinish(b, k, c, n) {
    return kingSteps(b, k, c).some(t => { const nb = shifted(b, k, t); return n === 1 ? !isAttacked(nb, t, -c) : canFinish(nb, t, c, n - 1); });
  }
  function sandMoves(st) {
    if (kingHacked(st.board, st.turn)) return [];
    const c = st.turn, b = st.board, k = G.sand && b[G.sand.sq] === c * 6 ? G.sand.sq : findKing(b, c);
    if (k < 0) return [];
    const n = G.sand ? G.sand.left : 2;
    return kingSteps(b, k, c).filter(t => { const nb = shifted(b, k, t); return n === 1 ? !isAttacked(nb, t, -c) : canFinish(nb, t, c, n - 1); })
      .map(t => ({ from: k, to: t, piece: c * 6, captured: b[t], flag: '', promo: 0 }));
  }
  function useImplant(id) {
    if (!G || G.over) return;
    const c = G.player, im = implOf(c); if (!id || !im.list.includes(id)) return;
    const d = IMPLANTS[id];
    if (id === 'accel') { if (!myTurn() || ui.pick || ui.cast || ui.placing) toast('Уколоться можно только в свой ход.'); else inject(c); return; }
    if (stunned(c)) { toast('⚠ Перегруз: импланты отключены ещё ходов — ' + G.psyT[c].off + '.'); return; }
    if (id === 'camo' && cloaked(c)) { toast('Маскировка уже включена: ' + G.cloak[c] + '.'); return; }
    if (id === 'sandevistan' && kingHacked(G.state.board, c)) { toast('Короля взломали — ускорение не запускается.'); return; }
    if (G.sand && !['camo', 'deck'].includes(id) && !(G.sand.id === 'psy' && G.sand.left === 2)) { toast('Сначала закончи ходы королём: осталось ' + G.sand.left + '.'); return; }
    if (!myTurn() || ui.pick || ui.cast || ui.placing) { toast('Имплант включается только в твой ход.'); return; }
    const k = findKing(G.state.board, c);
    if (k < 0 || (d.moves && !canFinish(G.state.board, k, c, d.moves))) { toast('Нельзя включить: королю некуда закончить ход.'); return; }
    const cd = im.cd[id] || 0, fire = over => {
      if (id === 'deck') openDeck(sq => { if (over) im.load++; hack(c, sq); });
      else { if (over) im.load++; if (id === 'camo') startCloak(c); else startSand(c, k, id); }
    };
    if (!cd) { fire(); return; }
    if (im.load >= psyCap(c)) { toast('Киберимпланты забиты под завязку. Жди перезарядку: ' + cd + '.'); return; }
    const game = G.id;
    modal('<h3>⚠ Разгон</h3><p>Перезарядка: ещё ходов ' + cd + '. Включить сейчас?<br>Это займёт 1 ячейку (станет ' + (im.load + 1) + ' из ' + psyCap(c) + ').</p><div class="btns"><button class="btn ghost" id="sNo">Нет</button><button class="btn" id="sYes">Разогнать</button></div>', (box, close) => {
      box.querySelector('#sNo').onclick = close;
      box.querySelector('#sYes').onclick = () => { close(); if (G && G.id === game && myTurn()) fire(true); };
    });
  }
  function startSand(c, k, id) {
    G.sand = { c, id, left: IMPLANTS[id].moves, sq: k, path: [k], mv: G.sand ? G.sand.mv : G.moves.length }; ui.premove = null;
    G.legal = computeLegal(G.state);
    sandSound(true); toast('⚡ САНДЕВИСТАН! Три хода королём.');
    renderAll(); selectSq(k);
  }
  function sandSound(on) {
    const a = window.Roulette && Roulette.audio(); if (!a || a.state !== 'running') return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(on ? 900 : 90, t); o.frequency.exponentialRampToValueAtTime(on ? 70 : 1200, t + .7);
    g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.001, t + .75); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + .8);
  }
  /* след: копии короля каждые 0.3 клетки */
  function trail(from, to, piece, delay, life) {
    const a = dispOf(from), b = dispOf(to), dist = Math.hypot(b.col - a.col, b.row - a.row), n = Math.ceil(dist / .3);
    for (let i = 0; i < n; i++) {
      const e = document.createElement('img'), f = i * .3 / dist;
      e.className = 'sghost'; e.alt = ''; e.src = pimg(piece);
      e.style.left = (a.col + (b.col - a.col) * f) * 12.5 + '%'; e.style.top = (a.row + (b.row - a.row) * f) * 12.5 + '%';
      e.style.filter = 'sepia(1) saturate(9) hue-rotate(' + (i * 47 + 130) + 'deg) brightness(.85) drop-shadow(0 0 5px #2ff3d0)';
      bwrap.appendChild(e);
      e.animate([{ opacity: 0 }, { opacity: .75, offset: .15 }, { opacity: life ? 0 : .45 }], { duration: life || 500, delay: delay + i * 45, fill: 'both' });
      if (life) setTimeout(() => e.remove(), delay + i * 45 + life);
    }
    return n * 45;
  }
  const clearGhosts = () => { for (const e of document.querySelectorAll('.sghost')) e.remove(); };
  function sandStep(m) {
    const c = G.sand.c, s = G.state, nb = shifted(s.board, m.from, m.to);
    let castle = s.castle & (c === 1 ? ~3 : ~12);
    for (const [bit, sq] of [[1, 63], [2, 56], [4, 7], [8, 0]]) if (m.to === sq) castle &= ~bit;
    if (m.captured && Math.sign(m.captured) === c) {                       // псих съел своего
      if (G.pending[c] && G.pending[c].sq === m.to) G.pending[c] = null;
      G.sand.ate = true; toast('🩸 Король сожрал свою фигуру.'); if (axolotl(c)) G.sand.axo = true;
    } else if (m.captured) {
      const pd = G.pending[-c]; if (pd && pd.sq === m.to) G.pending[-c] = null;
      G.hand.push({ id: ++G.uid, piece: m.captured, by: c }); G.popId = G.uid;
      earn(c, valueOf(m.captured) * _RULES.captureReward + capBonus(c)); G.sand.ate = true;
      if (axolotl(c)) G.sand.axo = true;
    }
    G.cosmic = G.cosmic.filter(x => x !== m.to && x !== m.from);
    G.hp[m.from] = 0; G.hp[m.to] = 0;
    if (G.pending[c] && G.pending[c].sq === m.from) G.pending[c].sq = m.to;
    G.state = Object.assign({}, s, { board: nb, ep: -1, castle }); G.keys[G.keys.length - 1] = posKey(G.state);
    G.last = { from: m.from, to: m.to }; G.sand.sq = m.to; G.sand.path.push(m.to); G.sand.left--;
    collectCoin(c, m.to); if (!unseen(c)) burst(m.to, m.captured ? 'red' : 'metal', m.captured ? 18 : 8);
    if (!unseen(c)) trail(m.from, m.to, c * 6, 0, 0);
    ui.sel = -1; ui.targetSet = new Set();
    if (G.sand.left > 0) { sandCheck(); return; }
    finishSand();
  }
  /* после шага или навыка: продолжить или, если ходить некуда, аккуратно закончить */
  function sandCheck() {
    G.legal = computeLegal(G.state); renderAll();
    if (G.legal.length) { if (!G.hot && G.sand.c !== G.player) botSand(); else selectSq(G.legal[0].from); return; }
    const c = G.sand.c, k = findKing(G.state.board, c);
    if (k >= 0 && isAttacked(G.state.board, k, -c)) {
      const safe = G.sand.path.slice().reverse().find(t => !G.state.board[t] && !isAttacked(shifted(G.state.board, k, t), t, -c));
      if (safe != null) { G.state = Object.assign({}, G.state, { board: shifted(G.state.board, k, safe) }); G.sand.path.push(safe); }
    }
    finishSand();
  }
  async function finishSand() {
    const sd = G.sand, c = sd.c, s = G.state, d = IMPLANTS[sd.id], id = G.id;
    const ns = { board: s.board, turn: -c, castle: s.castle, ep: -1, half: sd.ate ? 0 : s.half + 1, full: s.full + (c === -1 ? 1 : 0) };
    const path = sd.path;
    G.sand = null; G.busy = true;
    G.state = ns; G.keys.push(posKey(ns));
    const used = G.moves.splice(sd.mv); G.moves.push([(d ? '⚡К' : '🤯К') + sqName(path[path.length - 1])].concat(used).join(' '));   // всё ускорение — одна запись в списке ходов
    G.last = { from: path[0], to: path[path.length - 1] };
    afterPly(c);                                              // перезарядки тикают один раз, как за один обычный ход
    const im = implOf(c); if (d && !sd.axo) im.cd[sd.id] = d.cd;                // Аксолотль: взятие во время ускорения обнуляет и его перезарядку
    if (inCheck(ns.board, ns.turn)) earn(c, _RULES.checkReward);
    G.legal = computeLegal(ns); ui.sel = -1; ui.targetSet = new Set();
    renderAll();
    await sleep(350); if (!G || G.id !== id) return;
    clearGhosts(); sandSound(false);
    let t = 0; for (let i = 1; !cloaked(c) && i < path.length; i++) t += trail(path[i - 1], path[i], c * 6, t, 420);   // как это видит соперник: быстрый росчерк
    await sleep(t + 450); if (!G || G.id !== id) return;
    G.busy = false; afterMove(getStatus(ns, G.legal, G.keys));
  }
  /* кнопки R / T рядом с навыками */
  function renderImplants() {
    const box = $('#myImpl'); if (!box || !G) return;
    const im = G.impl ? implOf(G.player) : null;
    const show = im && im.list.length && G.state.turn === G.player && !G.over;
    box.classList.toggle('hidden', !show);
    document.body.classList.toggle('sand', !!G.sand && G.sand.id === 'sandevistan'); psyFx();
    if (!G.sand && !G.busy) clearGhosts();
    if (!show) return;
    const act = activeImpl(G.player);
    box.innerHTML = im.list.slice().sort((a, b) => (IMPLANTS[a].passive ? 2 : IMPLANTS[a].y ? 1 : 0) - (IMPLANTS[b].passive ? 2 : IMPLANTS[b].y ? 1 : 0)).map(id => { const d = IMPLANTS[id], cd = im.cd[id] || 0, on = G.sand && G.sand.id === id, i = act.indexOf(id);
      if (d.passive) return '<button class="ibtn pass"' + tipAttr(d.name, d.desc, cd ? 'Пассивный · перезарядка: ' + cd : 'Пассивный · готов') + '>' + d.ic + '<i>' + (cd || '') + '</i></button>';
      const key = d.y ? 'Y' : 'RT'[i];
      return '<button class="ibtn' + (on ? ' on' : '') + (cd ? ' cool' : '') + '" data-id="' + id + '"' + tipAttr(d.name, d.desc, 'Клавиша ' + key + (cd ? ' · перезарядка: ' + cd + ' (можно разогнать за ячейку)' : '')) + '><b>' + key + '</b>' + d.ic + '<i>' + (on ? G.sand.left : id === 'camo' && cloaked(G.player) ? '👁' + G.cloak[G.player] : cd || '') + '</i></button>'; }).join('');
  }
  /* подсказка на короле: импланты видят все, шкалу — только хозяин */
  function kingTip(el, p, sq) {
    const c = Math.sign(p), im = p && Math.abs(p) === 6 && G.impl && c !== G.player ? implOf(c) : null;   // своего короля смотрят в панели (зажатие)
    if (!im || !im.list.length || unseen(c) || (G.dn && isNight() && c !== G.player)) { if (el.dataset.tn) { delete el.dataset.tn; delete el.dataset.td; delete el.dataset.tl; } return; }
    el.dataset.tn = 'Король с имплантами';
    el.dataset.td = im.list.map(id => IMPLANTS[id].ic + ' ' + IMPLANTS[id].name).join(', ');
    el.dataset.tl = c === G.player ? 'Киберимпланты: ' + '▰'.repeat(Math.min(im.load, psyCap(c))) + '▱'.repeat(Math.max(0, psyCap(c) - im.load)) + ' ' + Math.min(im.load, psyCap(c)) + '/' + psyCap(c) : '';
  }
  function installImplant(c, id) {
    const im = implOf(c); if (im.list.includes(id) || !slotFree(c, id)) return false;
    im.list.push(id); im.load += IMPLANTS[id].load; return true;
  }
  $('#myImpl').addEventListener('click', e => { const b = e.target.closest('.ibtn[data-id]'); if (b) useImplant(b.dataset.id); });
  window.addEventListener('keydown', e => {
    if (!G || G.over || e.repeat || promoOpen || !$('#modal').classList.contains('hidden') || (e.target && e.target.tagName === 'INPUT')) return;
    const i = e.code === 'KeyR' ? 0 : e.code === 'KeyT' ? 1 : -1;
    if (e.ctrlKey || e.metaKey || !G.impl) return;
    if (e.code === 'KeyY') useImplant(implOf(G.player).list.includes('accel') ? 'accel' : null); else if (i >= 0) useImplant(activeImpl(G.player)[i]);
  });

  /* ---- киберпсихоз: 5 ходов буйства, потом перегруз на 7 ходов ---- */
  const PSY_RAGE = 5, PSY_STUN = 7;
  const psyT = c => { if (!G.psyT) G.psyT = { 1: { on: 0, off: 0 }, '-1': { on: 0, off: 0 } }; return G.psyT[c]; };
  function stunned(c) { return psycho(c) && !!(G.psyT && G.psyT[c].off > 0); }
  function rampage(c) { return psycho(c) && !stunned(c); }
  function banner(title, sub) {
    const b = document.createElement('div'); b.className = 'psybig';
    b.innerHTML = '<b>' + title + '</b><small>' + sub + '</small>';
    document.body.appendChild(b); setTimeout(() => b.remove(), 3000);
  }
  function psyTick(c) {                                                   // конец хода стороны c
    if (!psycho(c)) return;
    const t = psyT(c);
    if (t.off > 0) { if (!--t.off) toast('🤯 Перегруз прошёл: король снова в психозе.'); }
    else if (++t.on >= PSY_RAGE) {
      t.on = 0; t.off = PSY_STUN; if (G.cloak) G.cloak[c] = 0;
      banner('ПЕРЕГРУЗ', (c === G.player ? 'твой король' : 'король соперника') + ' застыл на ' + PSY_STUN + ' ходов');
    }
  }
  /* застывшему королю не нужен пат; псих, перебивший всех врагов, — ничья */
  function getStatus(s, legal, keys) {
    let skip = false;                                                     // ходы отняты взломом или перегрузом — это не мат и не пат
    if (G && !legal.length && legalMoves(s).length) skip = kingHacked(s.board, s.turn) || !inCheck(s.board, s.turn);
    else if (G && !legal.length) skip = kingHacked(s.board, s.turn);
    const st = skip ? null : window.getStatus(s, legal, keys);
    if (st && st.type === 'checkmate') return st;
    if (G) for (const c of [1, -1]) if (psycho(c) && !s.board.some(p => Math.sign(p) === -c && Math.abs(p) !== 6)) return { type: 'psydraw', winner: 0 };
    return st;
  }
  /* ходить совсем нечем, пока король в перегрузе: пропуск хода */
  function passTurn() {
    const id = G.id; toast('⏸ Ходить нечем: пропуск хода.');
    const last = G.moves.length - 1; if (last >= 0) G.moves[last] = G.moves[last].replace('#', '+'); renderMoves();   // взломанному королю это шах, а не мат
    setTimeout(() => {
      if (!G || G.id !== id || G.over || G.legal.length) return;
      const s = G.state, c = s.turn, ns = { board: s.board, turn: -c, castle: s.castle, ep: -1, half: s.half + 1, full: s.full + (c === -1 ? 1 : 0) };
      afterPly(c); G.state = ns; G.keys.push(posKey(ns)); G.moves.push('⏸'); G.legal = computeLegal(ns);
      afterMove(getStatus(ns, G.legal, G.keys));
    }, 900);
  }

  /* ---------- кибердек: взлом фигур; акселератор: укол от психоза ---------- */
  const psyCap = c => (G.cap && G.cap[c]) || IR.cells;                    // сколько ячеек нужно для психоза
  const hackAt = sq => (G.hacked || []).find(h => h.sq === sq && h.left > 0 && G.state.board[sq] === h.p);
  const isHacked = sq => !!hackAt(sq);
  const kingHacked = (b, c) => (G.hacked || []).some(h => h.left > 0 && h.p === c * 6 && b[h.sq] === h.p);
  const frozenMove = (st, m) => {
    const hk = sq => Math.sign(st.board[sq]) === st.turn && ((G.hacked || []).some(h => h.left > 0 && h.sq === sq && st.board[sq] === h.p) || (G.fx || []).some(f => f.t === 'frozen' && f.left > 0 && f.sq === sq && f.p === st.board[sq]));
    return hk(m.from) || (Math.abs(m.piece) === 6 && Math.abs(m.to - m.from) === 2 && hk(m.to > m.from ? m.from + 3 : m.from - 4));
  };
  const PN = ['', 'пешка', 'конь', 'слон', 'ладья', 'ферзь', 'король'];
  function openDeck(done) {
    const c = G.player, game = G.id, b = G.state.board, night = G.dn && isNight();
    const list = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (Math.sign(p) !== -c || isHacked(sq) || (Math.abs(p) === 6 && unseen(-c))) continue;
      if (night && !(NR.lightRevealsEnemy && !blizzard() && litSq(sq))) continue;
      list.push(sq);
    }
    if (!list.length) { toast('Некого взламывать: врагов не видно.'); return; }
    list.sort((x, y) => Math.abs(b[y]) - Math.abs(b[x]));
    modal('<div class="deck"><h3>&gt; КИБЕРДЕК_</h3><p>Цель не сможет ходить 2 хода соперника.</p><div class="dgrid">' +
      list.map(sq => '<button data-sq="' + sq + '"><img alt="" src="' + pimg(b[sq]) + '"><span>' + PN[Math.abs(b[sq])] + ' ' + sqName(sq) + '</span></button>').join('') +
      '</div><div class="btns"><button class="btn ghost" id="dNo">Отмена</button></div></div>', (box, close) => {
      box.querySelector('#dNo').onclick = close;
      box.querySelector('.dgrid').onclick = e => {
        const t = e.target.closest('[data-sq]'); if (!t) return;
        close(); const sq = +t.dataset.sq;
        if (!G || G.id !== game || !myTurn() || Math.sign(G.state.board[sq]) !== -c) return;
        done(sq);
      };
    });
  }
  function hack(c, sq) {
    G.hacked = (G.hacked || []).filter(h => h.left > 0);
    G.hacked.push({ sq, p: G.state.board[sq], left: 2 });
    implOf(c).cd.deck = IMPLANTS.deck.cd;
    sandSound(true); burst(sq, 'metal', 22); toast('💻 Взлом: ' + PN[Math.abs(G.state.board[sq])] + ' ' + sqName(sq) + ' зависает на 2 хода.');
    G.legal = computeLegal(G.state); renderAll();
  }
  function inject(c) {
    const im = implOf(c);
    if (stunned(c)) { toast('⚠ Во время перегруза укол не сделать.'); return; }
    if (im.load <= 0) { toast('Колоть нечего: ячейки и так пустые.'); return; }
    const cap = psyCap(c);
    if (cap <= 1) { toast('Организм больше не выдержит.'); return; }
    im.load = Math.max(0, Math.min(im.load, cap) - 2);
    G.cap = G.cap || {}; G.cap[c] = cap - 1;
    if (!psycho(c)) { if (G.psyT) G.psyT[c] = { on: 0, off: 0 }; if (G.psyShown) G.psyShown[c] = false; if (G.sand && G.sand.id === 'psy' && G.sand.c === c && G.sand.left === 2) G.sand = null; }
    sandSound(false); try { VFX.screenFlash(); } catch (e) {}
    toast('💉 Укол: ' + im.load + ' ячеек занято, психоз теперь на ' + G.cap[c] + '.');
    G.legal = computeLegal(G.state); renderAll();
  }

  /* ---------- оптическая маскировка и киберпсихоз ---------- */
  const cloaked = c => !!(G.cloak && G.cloak[c] > 0);
  const unseen = c => cloaked(c) && c !== G.player;                       // смотрящий не видит этого короля
  function startCloak(c) {
    if (!G.cloak) G.cloak = { 1: 0, '-1': 0 };
    G.cloak[c] = IMPLANTS.camo.turns; G.cloakMv = G.cloakMv || {}; G.cloakMv[c] = G.moves.length;
    G.seen = G.seen || {}; G.seen[c] = findKing(G.state.board, c);          // бот запоминает, где видел короля в последний раз
    implOf(c).cd.camo = IMPLANTS.camo.cd;
    burst(G.seen[c], 'metal', 16); toast('👻 Маскировка: соперник не видит короля ' + IMPLANTS.camo.turns + ' своих ходов.');
    renderAll();
  }
  /* бот играет так, будто король всё ещё там, где пропал */
  function blindPick(list) {
    const c = G.player, s = G.state, k = findKing(s.board, c);
    let at = G.seen && G.seen[c] != null ? G.seen[c] : k;
    const b = s.board.slice(); b[k] = 0;
    if (b[at]) at = [...b.keys()].filter(i => !b[i]).sort((x, y) => cheb(x, at) - cheb(y, at))[0];
    b[at] = c * 6;
    const ph = Object.assign({}, s, { board: b }), fake = legalMoves(ph);
    const both = list.filter(m => fake.some(f => f.from === m.from && f.to === m.to));
    return both.length ? pickBotMove(ph, both) : rnd(list);
  }
  function beginPsy(c) { const k = findKing(G.state.board, c); G.sand = { c, id: 'psy', left: 2, sq: k, path: [k], mv: G.moves.length }; ui.premove = null; }
  function botSand() {
    const id = G.id;
    setTimeout(() => {
      if (!G || G.id !== id || !G.sand || G.busy || G.over) return;
      const m = psyPick(G.sand.c); if (m) playMove(m);
    }, 550);
  }
  function psyPick(c) {
    const enemy = G.legal.filter(m => Math.sign(m.captured) === -c), calm = G.legal.filter(m => !m.captured);
    return rnd(enemy.length ? enemy : calm.length ? calm : G.legal);
  }
  /* картинка: глюки на 9 ячейках, «всё плывёт» и толпа копий короля на 10 */
  function psyFx() {
    const mine = !G.over && G.impl ? implOf(G.player).load : 0, on = mine >= psyCap(G.player) && rampage(G.player);
    document.body.classList.toggle('glitch9', mine === psyCap(G.player) - 1);
    document.body.classList.toggle('psy', on);
    let fxp = $('#psyfx');
    if (on && !fxp) {
      fxp = document.createElement('div'); fxp.id = 'psyfx';
      fxp.innerHTML = '<i class="pa"></i><i class="pb"></i><i class="pl"></i>' + ['ERR_0x10', 'КТО Я', 'УБЕЙ УБЕЙ', 'SYNC LOST', '▓▒░', 'ОНИ СМОТРЯТ'].map((t, i) => '<span style="left:' + [6, 74, 12, 68, 44, 30][i] + '%;top:' + [14, 24, 72, 80, 6, 46][i] + '%;animation-delay:' + i * .7 + 's">' + t + '</span>').join('');
      document.body.appendChild(fxp);
    } else if (!on && fxp) fxp.remove();
    for (const c of [1, -1]) {                                             // копии видны всем, кроме случая маскировки
      let g = [...bwrap.querySelectorAll('.pghost[data-c="' + c + '"]')];
      const k = !G.over && rampage(c) && !unseen(c) ? findKing(G.state.board, c) : -1;
      if (k < 0) { g.forEach(e => e.remove()); continue; }
      if (!g.length) g = Array.from({ length: 7 }, (_, i) => {
        const e = document.createElement('img'); e.className = 'pghost ' + (i % 2 ? 'gr' : 'or'); e.alt = ''; e.dataset.c = c; e.src = pimg(c * 6);
        e.style.transitionDuration = (.14 + i * .11) + 's'; e.style.animationDelay = -i * .19 + 's'; e.style.setProperty('--r', (18 + i * 11) + '%'); e.style.setProperty('--a', i * 51 + 'deg');
        bwrap.appendChild(e); return e; });
      const d = dispOf(k); g.forEach(e => { e.style.left = d.col * 12.5 + '%'; e.style.top = d.row * 12.5 + '%'; });
    }
    for (const c of [1, -1]) {
      if (!psycho(c)) continue;
      G.psyShown = G.psyShown || {};
      if (G.psyShown[c]) continue;
      G.psyShown[c] = true;
      const b = document.createElement('div'); b.className = 'psybig'; b.innerHTML = '<b data-t="КИБЕРПСИХОЗ">КИБЕРПСИХОЗ</b><small>' + (c === G.player ? 'твой король сорвался' : 'король соперника сорвался') + '</small>';
      document.body.appendChild(b); setTimeout(() => b.remove(), 3000);
      sandSound(true); setTimeout(() => sandSound(false), 500); try { VFX.shake(bwrap, 16, 900); } catch (e) {}
    }
  }
  function clearPsy() { for (const e of document.querySelectorAll('.pghost,#psyfx,.psybig')) e.remove(); document.body.classList.remove('psy', 'glitch9'); }

  /* ---------- рулетка ---------- */
  const SPIN_COST = 10, SPIN_SHARDS = 3;
  let rPay = 'money', rSide = 0, rBusy = false, rBotBusy = false;
  const other = c => -c;
  const pick1 = a => a[Math.floor(Math.random() * a.length)];
  const piecesOf = (c, f) => { const out = []; G.state.board.forEach((p, i) => { if (p && Math.sign(p) === c && (!f || f(Math.abs(p)))) out.push(i); }); return out; };
  const addMoney = (c, n) => { G.money[c] = Math.max(0, r2(G.money[c] + n)); };
  const addShards = (c, n) => { G.shards[c] = Math.max(0, r2(G.shards[c] + n)); };
  function setBoard(b) { G.state = Object.assign({}, G.state, { board: b }); G.keys[G.keys.length - 1] = posKey(G.state); dnDirty = true; }
  function spawnPiece(c, type) {                     // новая фигура на своей половине, без внезапного шаха кому-либо
    const b = G.state.board, ok = [];
    for (let sq = 0; sq < 64; sq++) {
      if (b[sq] || potAt(sq) || G.bees.includes(sq) || G.lamps.some(l => l === sq || l.sq === sq) || G.puddles.includes(sq) || G.piles.includes(sq)) continue;
      if (c === 1 ? (sq >> 3) < 4 : (sq >> 3) > 3) continue;
      const nb = b.slice(); nb[sq] = c * type;
      if ([1, -1].some(k => inCheck(nb, k) && !inCheck(b, k))) continue;
      if (type === 6 && isAttacked(nb, sq, -c)) continue;
      ok.push(sq);
    }
    if (!ok.length) return -1;
    const sq = pick1(ok), nb = b.slice(); nb[sq] = c * type; setBoard(nb);
    G.hp[sq] = maxHp(c * type); G.coins = G.coins.filter(x => x !== sq); burst(sq, 'metal', 22);
    return sq;
  }
  function loseCoins(c, n) { addMoney(c, -n); return '−' + n + (n === 1 ? ' монета' : n < 5 ? ' монеты' : ' монет'); }
  /* t — подпись на колесе, w — вес (шанс), lv — насколько хорошо; run возвращает, что случилось */
  const WHEEL = [
    { ic: '💸', t: '−2 монеты', w: 7, lv: 'bad', run: c => loseCoins(c, 2) },
    { ic: '👑', t: '2-й король', w: .4, lv: 'jack', run: c => spawnPiece(c, 6) >= 0 ? 'ВТОРОЙ КОРОЛЬ!' : (addMoney(c, 25), 'Королю нет места: +25 монет') },
    { ic: '💧', t: 'Лужи', w: 6, lv: 'bad', run: c => {
      if (!G.dn) return loseCoins(c, 2);
      const b = G.state.board, near = [], mine = piecesOf(c);
      for (let i = 0; i < 64; i++) if (!b[i] && !G.puddles.includes(i) && mine.some(m => cheb(m, i) === 1)) near.push(i);
      for (let n = 0; n < 4 && near.length; n++) { const sq = near.splice(Math.floor(Math.random() * near.length), 1)[0]; G.puddles.push(sq); G.coins = G.coins.filter(x => x !== sq); }
      G.dry = Math.max(G.dry, 8); return 'Лужи рядом с твоими фигурами';
    } },
    { ic: '🪙', t: '+1 монета', w: 8, lv: 'mid', run: c => { addMoney(c, 1); return '+1 монета'; } },
    { ic: '⏳', t: 'КД навыка', w: 5, lv: 'bad', run: c => {
      const sl = G.inv[c].skills.filter(Boolean); if (!sl.length) return loseCoins(c, 1);
      const x = pick1(sl); x.cd = Math.max(x.cd, 4); return ((SK(x.id) || {}).name || 'Навык') + ': перезарядка 4';
    } },
    { ic: '🎟', t: '+3 спина', w: 2.2, lv: 'good', run: c => { G.spins[c] += 3; return '+3 фриспина'; } },
    { ic: '⚔', t: 'Шах!', w: 5, lv: 'bad', run: c => { G.forced[c] = true; return 'ШАХ! Ходи королём'; } },
    { ic: '💜', t: '+0.5 крист.', w: 6, lv: 'mid', run: c => { addShards(c, .5); return '+0.5 кристалла'; } },
    { ic: '💀', t: '−пешка', w: 4, lv: 'bad', run: c => {
      const l = piecesOf(c, t => t === 1); while (l.length) { const sq = l.splice(Math.floor(Math.random() * l.length), 1)[0]; if (dnKill(sq)) { burst(sq, 'red', 18); return 'Твоя пешка пропала'; } }
      return loseCoins(c, 3);
    } },
    { ic: '💰', t: '−5 монет', w: 4, lv: 'bad', run: c => loseCoins(c, 5) },
    { ic: '⚡', t: 'Молния!', w: 2.5, lv: 'good', run: c => {
      const l = piecesOf(other(c), t => t !== 6); if (!l.length) { addMoney(c, 8); return 'Бить некого: +8 монет'; }
      const sq = pick1(l); boltFx(sq); dnDamage(sq, 3, 'blue'); return 'Молния бьёт врага на ' + sqName(sq);
    } },
    { ic: '🔁', t: 'Фриспин', w: 6, lv: 'mid', run: c => { G.spins[c]++; return '+1 фриспин'; } },
    { ic: '💔', t: '−1 здоровье', w: 5, lv: 'bad', run: c => {
      const l = piecesOf(c, t => t !== 6); if (!l.length) return loseCoins(c, 2);
      const sq = pick1(l); dnDamage(sq, 1, 'red'); return 'Урон твоей фигуре на ' + sqName(sq);
    } },
    { ic: '🕯', t: 'Свеча', w: 5, lv: 'mid', run: c => { giveItem(c, 'candle', 1); return 'Свечка 🕯'; } },
    { ic: '🌬', t: 'Задуло', w: 4, lv: 'bad', run: c => {
      const own = G.candles.filter(sq => Math.sign(G.state.board[sq]) === c);
      if (!own.length && !itemCount(c, 'candle')) return loseCoins(c, 1);
      G.candles = G.candles.filter(sq => !own.includes(sq)); G.inv[c].items = G.inv[c].items.filter(x => x.id !== 'candle'); return 'Все твои свечи задуло';
    } },
    { ic: '🫥', t: 'Пусто', w: 6, lv: 'bad', run: () => 'Пусто. Совсем.' },
    { ic: '🎰', t: 'ДЖЕКПОТ', w: .9, lv: 'jack', run: c => { addMoney(c, 30); addShards(c, 3); return '+30 монет и +3 кристалла'; } },
    { ic: '🎁', t: 'Врагу +3', w: 5, lv: 'bad', run: c => { addMoney(other(c), 3); return 'Соперник получает 3 монеты'; } },
    { ic: '💎', t: '−1 крист.', w: 4, lv: 'bad', run: c => G.shards[c] >= 1 ? (addShards(c, -1), '−1 кристалл') : loseCoins(c, 2) },
    { ic: '🤑', t: '+3 монеты', w: 3, lv: 'mid', run: c => { addMoney(c, 3); return '+3 монеты'; } },
    { ic: '♛', t: '2-й ферзь', w: .4, lv: 'jack', run: c => spawnPiece(c, 5) >= 0 ? 'ВТОРОЙ ФЕРЗЬ!' : (addMoney(c, 15), 'Ферзю нет места: +15 монет') },
    { ic: '🧊', t: 'КД вещей', w: 4, lv: 'bad', run: c => {
      const l = G.inv[c].items.filter(x => (IT(x.id) || {}).kind === 'active'); if (!l.length) return loseCoins(c, 1);
      for (const x of l) x.cd = Math.max(x.cd || 0, 4); return 'Предметы замёрзли на перезарядку';
    } },
    { ic: '🚫', t: 'Без покупок', w: 4, lv: 'bad', run: c => { G.bought[c] = true; return 'Покупки в этот ход закрыты'; } },
    { ic: '💚', t: 'Лечение', w: 3, lv: 'mid', run: c => { for (const sq of piecesOf(c, t => t !== 6)) G.hp[sq] = maxHp(G.state.board[sq]); return 'Все твои фигуры здоровы'; } }
  ];
  const rollWheel = () => { let r = Math.random() * WHEEL.reduce((a, x) => a + x.w, 0); for (let i = 0; i < WHEEL.length; i++) { r -= WHEEL[i].w; if (r <= 0) return i; } return 0; };
  const sideName = c => G.hot ? (c === 1 ? 'Белые' : 'Чёрные') : (c === G.player ? 'Ты' : 'Соперник');
  const spinSide = () => G.hot ? (rSide || G.player) : G.player;
  function payFor(c, kind) {
    if (G.spins[c] > 0) { G.spins[c]--; return true; }
    if (kind === 'money' && G.money[c] >= SPIN_COST) { addMoney(c, -SPIN_COST); return true; }
    if (kind === 'shards' && G.shards[c] >= SPIN_SHARDS) { addShards(c, -SPIN_SHARDS); return true; }
    return false;
  }
  /* приз применяется, когда на доске ничего не анимируется */
  async function applyPrize(c, i, id) {
    while (G && G.id === id && !G.over && (G.busy || G.waitWheel)) await new Promise(r => setTimeout(r, 120));
    if (!G || G.id !== id || G.over) return null;
    const x = WHEEL[i], msg = x.run(c);
    G.rlog.unshift(sideName(c) + ': ' + x.ic + ' ' + msg); G.rlog.length = Math.min(G.rlog.length, 5);
    if (x.run.length && c === G.state.turn) { clearSel(false); ui.pick = null; ui.cast = null; if (ui.placing) ui.placing = false; }
    G.legal = computeLegal(G.state);
    const st = dnPending() || getStatus(G.state, G.legal, G.keys);
    renderAll(); if (st) endGame(st);
    return msg;
  }
  async function userSpin() {
    if (rBusy || !G || G.over || G.waitWheel) return;
    if (G.online && !myTurn()) { toast('Крутить можно только в свой ход.'); return; }
    const c = spinSide(), id = G.id;
    Roulette.audio();
    if (blockedBuy(c)) { toast('🔒 Диагностика платежей: рулетка закрыта.'); return; }
    if (!payFor(c, rPay)) { toast('Не хватает: спин стоит ' + SPIN_COST + ' монет или ' + SPIN_SHARDS + ' кристалла.'); return; }
    rBusy = true; renderAll();
    const i = rollWheel();
    await Roulette.spin($('#rwheel'), i, WHEEL.length, 4200, true);
    const msg = G && G.id === id ? await applyPrize(c, i, id) : null;
    rBusy = false;
    if (msg != null) Roulette.result(WHEEL[i].lv, (G.hot ? sideName(c) + ': ' : '') + msg, true);
    if (G) renderRoulette();
  }
  /* бот крутит сам, его колесо видно в маленьком окошке */
  async function botSpin() {
    if (rBotBusy || !G || G.over || G.hot || G.online || blockedBuy(-G.player)) return;
    const c = -G.player, kind = G.money[c] >= SPIN_COST ? 'money' : 'shards';
    if (!(G.spins[c] > 0) && (Math.random() > .18 || (G.money[c] < SPIN_COST && G.shards[c] < SPIN_SHARDS))) return;
    if (!payFor(c, kind)) return;
    rBotBusy = true; const id = G.id, i = rollWheel();
    const box = document.createElement('div'); box.id = 'rmini'; box.innerHTML = '<div>🎰 Соперник крутит…</div><div class="rwheelbox"><canvas width="300" height="300"></canvas></div>';
    $('#game').appendChild(box); const cv = box.querySelector('canvas'); Roulette.draw(cv, WHEEL);
    await Roulette.spin(cv, i, WHEEL.length, 3000, false);
    const msg = G && G.id === id ? await applyPrize(c, i, id) : null;
    if (msg != null) { box.firstChild.textContent = WHEEL[i].ic + ' Соперник: ' + msg; Roulette.result(WHEEL[i].lv, msg, false); }
    setTimeout(() => box.remove(), msg != null ? 2800 : 0); rBotBusy = false;
  }
  function renderRoulette() {
    const tab = $('#rtab'), pan = $('#rpanel'); if (!tab || !G) return;
    tab.classList.remove('hidden');
    const c = spinSide(), free = G.spins[c];
    $('#rbal').textContent = sideName(c) + ': 🪙 ' + fmt(G.money[c]) + (G.dn ? ' · 💜 ' + fmt(G.shards[c]) : '') + (free ? ' · 🎟 ' + free : '');
    $('#rsides').classList.toggle('hidden', !G.hot);
    for (const b of document.querySelectorAll('#rsides button')) b.classList.toggle('on', +b.dataset.c === c);
    for (const b of document.querySelectorAll('#rpays button')) b.classList.toggle('on', b.dataset.p === rPay);
    $('#rpays').classList.toggle('hidden', free > 0);
    const spin = $('#rspin'); spin.disabled = rBusy || G.over; spin.textContent = free > 0 ? 'СПИН 🎟' : 'СПИН';
    $('#rlog').innerHTML = G.rlog.map(t => '<div>' + esc(t) + '</div>').join('');
  }
  $('#rtab').onclick = () => { $('#rpanel').classList.add('open'); Roulette.draw($('#rwheel'), WHEEL); renderRoulette(); };
  $('#rclose').onclick = () => $('#rpanel').classList.remove('open');
  $('#rspin').onclick = userSpin;
  $('#rpays').onclick = e => { const b = e.target.closest('button'); if (b) { rPay = b.dataset.p; renderRoulette(); } };
  $('#rsides').onclick = e => { const b = e.target.closest('button'); if (b && !rBusy) { rSide = +b.dataset.c; renderRoulette(); } };
  $('#roddsBtn').onclick = () => {
    const el = $('#rodds'), sum = WHEEL.reduce((a, x) => a + x.w, 0);
    el.innerHTML = WHEEL.map(x => '<div>' + x.ic + ' ' + x.t + ' — ' + (Math.round(x.w / sum * 1000) / 10) + '%</div>').join('');
    el.classList.toggle('hidden');
  };

  /* ---------- отладка: выдать что угодно (включается в настройках, онлайн выключена) ---------- */
  let dbgColor = 1;
  function openDebug() {
    if (!G || G.over || G.busy || G.online) return;
    const btn = (a, v, t) => '<button class="btn small ghost" data-a="' + a + '" data-v="' + v + '">' + t + '</button>';
    const group = (t, h) => '<h4>' + t + '</h4><div class="dbgrow">' + h + '</div>';
    const draw = note => modal('<h3>🛠 Отладка</h3><div class="dbg">' +
      group('Кому выдавать', [1, -1].map(c => btn('side', c, (dbgColor === c ? '✔ ' : '') + (c === 1 ? 'Белые' : 'Чёрные'))).join('')) +
      group('Валюта', btn('money', 10, '+10 монет') + btn('money', 100, '+100 монет') + btn('shards', 10, '+10 осколков')) +
      group('Предметы', _ITEMS.map(x => btn('item', x.id, esc(x.name) + (itemCount(dbgColor, x.id) ? ' (' + itemCount(dbgColor, x.id) + ')' : ''))).join('')) +
      group('Навыки', _SKILLS.map(x => btn('skill', x.id, (hasSkill(dbgColor, x.id) ? '✔ ' : '') + esc(x.name))).join('')) +
      group('Прочее', btn('spins', 3, '+3 спина') + ['sandevistan', 'axolotl', 'camo', 'deck', 'accel'].map(id => btn('impl', id, (implOf(dbgColor).list.includes(id) ? 'Убрать ' : 'Поставить ') + IMPLANTS[id].name)).join('') + btn('load', 1, '+1 ячейка') + btn('load', -1, '−1 ячейка') + (G.dn ? btn('insp', 1, inspected(dbgColor) ? 'Прогнать проверку' : 'Вызвать проверку') + (inspected(dbgColor) ? btn('diag', 1, 'Диагностика платежей') : '') : '') + (G.dn ? btn('hunger', 1, 'Заморить голодом') + btn('hunger', HR.max, 'Накормить') : '') + btn('cd', 0, 'Сбросить перезарядки') + btn('clear', 0, 'Очистить инвентарь') + (G.dn ? btn('phase', 0, isNight() ? 'Сделать день' : 'Сделать ночь') : '')) +
      (G.dn ? group('Свет', btn('black', '1', '💡 Отключить свет')) + group('Время года', SEASON_LIST.map(k => btn('season', k, (G.season === k ? '✔ ' : '') + SEASONS[k].ic + ' ' + SEASONS[k].n)).join('')) : '') +
      '</div><p class="shnote">' + (note || 'Нажми на то, что выдать.') + '</p><div class="btns"><button class="btn" id="dbgClose">Закрыть</button></div>', (box, close) => {
        box.querySelector('#dbgClose').onclick = close;
        box.querySelector('.dbg').onclick = e => {
          const b = e.target.closest('[data-a]'); if (!b) return;
          const y = box.querySelector('.dbg').scrollTop, msg = dbgDo(b.dataset.a, b.dataset.v);
          renderAll(); draw(msg); $('#mbox .dbg').scrollTop = y;
        };
      });
    draw();
  }
  function dbgDo(a, v) {
    const c = dbgColor, inv = G.inv[c];
    if (a === 'side') { dbgColor = +v; return; }
    if (a === 'money') { G.money[c] += +v; return 'Монеты выданы.'; }
    if (a === 'shards') { G.shards[c] += +v; return 'Осколки выданы.'; }
    if (a === 'item') { const d = IT(v); if (d.unique && itemCount(c, v)) return 'Этот предмет уже есть, он не складывается.'; giveItem(c, v, d.qty); return 'Выдано: ' + d.name; }
    if (a === 'skill') {
      if (hasSkill(c, v)) { inv.skills[inv.skills.findIndex(x => x && x.id === v)] = null; return 'Навык убран.'; }
      const i = inv.skills.indexOf(null); if (i < 0) return 'Слоты заняты: нажми на отмеченный ✔ навык, чтобы убрать его.';
      inv.skills[i] = { id: v, cd: 0 }; return 'Навык выдан.';
    }
    if (a === 'hunger') { G.food[c] = +v; G.starve[c] = 0; return 'Сытость: ' + v; }
    if (a === 'insp') { if (inspected(c)) { inspEnd(c); return 'Проверка ушла.'; } inspArrive(c, G.money[c] >= PR.bigLimit); return 'Проверка пришла.'; }
    if (a === 'diag') { G.diag[c] = PR.diagTurns; return 'Диагностика платежей запущена.'; }
    if (a === 'load') { const im = implOf(c); im.load = Math.max(0, Math.min(IR.cells, im.load + +v)); if (G.psyShown) G.psyShown[c] = false; if (G.psyT) G.psyT[c] = { on: 0, off: 0 }; if (G.cap) delete G.cap[c]; G.sand = null; G.legal = computeLegal(G.state); return 'Ячеек занято: ' + im.load + '/' + IR.cells; }
    if (a === 'impl') { const im = implOf(c); if (im.list.includes(v)) { im.list = im.list.filter(x => x !== v); im.load = Math.max(0, im.load - IMPLANTS[v].load); delete im.cd[v]; return 'Имплант снят.'; } if (!installImplant(c, v)) return 'Слоты R и T заняты: сначала убери другой активный имплант.'; G.legal = computeLegal(G.state); return IMPLANTS[v].name + ' установлен.'; }
    if (a === 'spins') { G.spins[c] += +v; return 'Спины выданы.'; }
    if (a === 'cd') { for (const x of inv.skills.concat(inv.items)) if (x) x.cd = 0; G.bought[c] = false; return 'Перезарядки сброшены, покупать снова можно.'; }
    if (a === 'clear') { inv.items = []; inv.skills = inv.skills.map(() => null); return 'Инвентарь пуст.'; }
    if (a === 'phase') { const was = isNight(); while (isNight() === was) G.tick++; if (was) G.crystals = []; else G.bees = []; return was ? 'Теперь день.' : 'Теперь ночь.'; }
    if (a === 'black') { startBlackout(); return 'Свет выключен'; }
    if (a === 'season') { G.season = v; G.bees = []; G.bliz = { warn: 0, left: 0 }; G.shop = null; rollShop(); return 'Сезон: ' + SEASONS[v].n; }
  }
  $('#btnDebug').onclick = openDebug;
  function renderInv() {
    $('#btnDebug').classList.toggle('hidden', !SETTINGS.debug || !!G.online);
    renderRoulette(); Internet.render(); renderImplants(); renderMagic(); Mail.render();
    if (!G || !$('#myItems')) return;
    for (const [who, color] of [['my', G.player], ['bot', -G.player]]) {
      const mine = who === 'my', inv = G.inv[color];
      $('#' + who + 'Items').innerHTML = inv.items.length ? inv.items.map(it => {
        const d = IT(it.id) || { name: it.id, desc: '', icon: '', kind: 'passive' };
        return '<div class="slot' + (mine ? ' mine' : '') + '" data-item="' + esc(it.id) + '"' + tipAttr(d.name, d.desc, d.kind === 'passive' ? 'Пассивный эффект' : (mine ? 'Нажми — использовать' : 'Использует соперник')) + '><img alt="" src="' + esc(d.icon) + '">' + (it.n > 1 ? '<span class="cnt">' + it.n + '</span>' : '') + (it.cd > 0 ? '<span class="cd">' + it.cd + '</span>' : '') + '</div>';
      }).join('') : '<span class="shnote" style="margin:0">нет предметов</span>';
      $('#' + who + 'Skills').innerHTML = inv.skills.map((sl, i) => {
        if (!sl) return '<div class="slot empty">' + (mine ? '<span class="num">' + (i + 1) + '</span>' : '') + '</div>';
        const d = SK(sl.id) || { name: sl.id, desc: '', icon: '' };
        return '<div class="slot' + (mine ? ' mine' : '') + (mine && ui.cast && ui.cast.i === i ? ' armed' : '') + '" data-skill="' + i + '"' + tipAttr(d.name, d.desc, mine ? 'Нажми или клавиша ' + (i + 1) : '') + '>' +
          (mine ? '<span class="num">' + (i + 1) + '</span>' : '') + '<img alt="" src="' + esc(d.icon) + '">' + (sl.cd > 0 ? '<span class="cd">' + sl.cd + '</span>' : '') + '</div>';
      }).join('');
    }
  }
  $('#myItems').addEventListener('click', e => { const s = e.target.closest('[data-item]'); if (s) clickItem(s.dataset.item); });
  $('#mySkills').addEventListener('click', e => { const s = e.target.closest('[data-skill]'); if (s) clickSkill(+s.dataset.skill); });
  /* подсказки при наведении */
  const tipEl = $('#tip');
  let lastTouch = 0, lpT = 0, lpFired = 0, lpXY = null;
  const tipHtml = t => '<b>' + esc(t.dataset.tn) + '</b>' + esc(t.dataset.td) + (t.dataset.tl ? '<i>' + esc(t.dataset.tl) + '</i>' : '');
  /* телефон: описание показывается только пока палец ЗАЖАТ на навыке/предмете (тап его не вызывает и экран не закрывает) */
  document.addEventListener('touchstart', e => {
    lastTouch = Date.now(); clearTimeout(lpT);
    const t = e.target.closest && e.target.closest('[data-tn]'); if (!t) return;
    const tc = e.touches[0]; lpXY = { x: tc.clientX, y: tc.clientY };
    lpT = setTimeout(() => {
      lpFired = Date.now();
      tipEl.innerHTML = tipHtml(t); tipEl.classList.remove('hidden');
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight, r = t.getBoundingClientRect();
      tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
      tipEl.style.top = (r.top - h - 10 > 6 ? r.top - h - 10 : Math.min(innerHeight - h - 6, r.bottom + 10)) + 'px';
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {}
    }, 420);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!lpXY) return; const tc = e.touches[0];
    if (Math.abs(tc.clientX - lpXY.x) + Math.abs(tc.clientY - lpXY.y) > 12) clearTimeout(lpT);
  }, { passive: true });
  const lpEnd = () => { clearTimeout(lpT); lastTouch = Date.now(); if (lpFired) { tipEl.classList.add('hidden'); lpFired = Date.now(); } };
  document.addEventListener('touchend', lpEnd, { passive: true });
  document.addEventListener('touchcancel', lpEnd, { passive: true });
  document.addEventListener('click', e => { if (lpFired && Date.now() - lpFired < 450 && e.target.closest && e.target.closest('[data-tn]')) { e.stopPropagation(); e.preventDefault(); lpFired = 0; } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-tn]')) e.preventDefault(); });
  document.addEventListener('mouseover', e => {
    if (Date.now() - lastTouch < 900) return;                 // эмуляция мыши после касания — игнорируем
    const t = e.target.closest && e.target.closest('[data-tn]');
    if (!t) { tipEl.classList.add('hidden'); return; }
    tipEl.innerHTML = tipHtml(t);
    tipEl.classList.remove('hidden');
  });
  document.addEventListener('mousemove', e => {
    if (Date.now() - lastTouch < 900) return;
    if (tipEl.classList.contains('hidden')) return;
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, e.clientX + 14)) + 'px';
    tipEl.style.top = (e.clientY + 18 + h > innerHeight ? e.clientY - h - 12 : e.clientY + 18) + 'px';
  });

  /* ---- покупка ---- */
  const priceHtml = c => '<span class="pr"><img alt="" src="' + PNG + 'money.png">' + fmt(c) + '</span>';
  function shopCard(kind, d) {
    const own = kind === 'skill' ? hasSkill(G.player, d.id) : false;
    return '<div class="card' + (own || G.money[G.player] < d.cost ? ' dim' : '') + '" data-k="' + kind + '" data-id="' + esc(d.id) + '"' + tipAttr(d.name, d.desc, kind === 'skill' ? 'Навык' + (own ? ' · уже есть' : '') : 'Предмет') + '><img class="ic" alt="" src="' + esc(d.icon) + '">' + esc(d.name) + priceHtml(d.cost) + '</div>';
  }
  function openShop() {
    if (!G || G.over) return;
    if (blockedBuy(G.player)) { diagToast(); return; }
    rollShop();
    const shelf = (title, kind, ids, find) => '<div class="shelfT">' + title + '</div><div class="shelf">' + (ids.map(find).filter(Boolean).map(d => shopCard(kind, d)).join('') || '<span class="shnote">Пусто</span>') + '</div>';
    const left = Math.max(0, _SR.refreshFullMoves - (G.state.full - G.shop.at));
    modal('<h3>Магазин</h3>' + shelf('Предметы', 'item', G.shop.items.filter(i => !(IT(i) || {}).food), IT) + (G.dn && HR.enabled ? (netOn() ? '<p class="shnote">🍗 Еда теперь только в доставке: 🌐 → eda-dron.com, оплата картой.</p>' : shelf('Еда', 'item', G.shop.items.filter(i => (IT(i) || {}).food), IT)) : '') + shelf('Навыки', 'skill', G.shop.skills, SK) +
      '<p class="shnote">Один товар за твой ход (ход не тратится). Деньги: ' + fmt(G.money[G.player]) + '. Витрина обновится через ' + left + ' ход.</p><div class="btns"><button class="btn ghost" id="mClose">Закрыть</button></div>', (box, close) => {
      box.classList.add('wide');
      box.querySelector('#mClose').onclick = () => { box.classList.remove('wide'); tipEl.classList.add('hidden'); close(); };
      box.onclick = e => {
        const c = e.target.closest('.card'); if (!c) return;
        tipEl.classList.add('hidden');
        buyShop(c.dataset.k, c.dataset.id, () => { box.classList.remove('wide'); box.onclick = null; close(); });
      };
    });
  }
  const netOn = () => !(typeof NET_RULES !== 'undefined' && NET_RULES.enabled === false) && !!(G && G.dn);
  const foodList = () => HR.enabled ? _ITEMS.filter(x => x.food && !x.loot && (!x.season || x.season === G.season)) : [];
  function canBuy(d) {
    if (blockedBuy(G.player)) { diagToast(); return false; }
    if (!myTurn()) { toast('Покупать можно только в свой ход.'); return false; }
    if (G.bought[G.player]) { toast('В этот ход ты уже купил одну вещь.'); return false; }
    if (G.money[G.player] < d.cost) { toast('Не хватает денег: ' + fmt(d.cost) + '.'); return false; }
    return true;
  }
  function pay(c, d) { G.money[c] = Math.round((G.money[c] - d.cost) * 100) / 100; G.bought[c] = true; }
  function buyShop(kind, id, done) {
    const c = G.player;
    if (kind === 'item') {
      const d = IT(id); if (!d || !canBuy(d)) return;
      if (itemCount(c, id) >= _SR.itemStackMax) { toast('Больше таких предметов не унести.'); return; }
      if (d.unique && itemCount(c, id)) { toast('Это у тебя уже есть.'); return; }
      pay(c, d); giveItem(c, id, d.qty); done(); renderAll(); toast('Куплено: ' + d.name + (d.qty > 1 ? ' ×' + d.qty : '')); return;
    }
    const d = SK(id); if (!d || !canBuy(d)) return;
    if (hasSkill(c, id)) { toast('Этот навык у тебя уже есть.'); return; }
    const sk = G.inv[c].skills, free = sk.indexOf(null);
    const put = i => { pay(c, d); sk[i] = { id, cd: sk[i] ? sk[i].cd : 0 }; /* перезарядка принадлежит ячейке, а не навыку */ renderAll(); toast('Куплено: ' + d.name); };
    if (free >= 0) { put(free); done(); return; }
    modal('<h3>Нет места</h3><p>Выбери навык, который заменить на «' + esc(d.name) + '». Перезарядка ячейки сохраняется:</p><div class="shelf" style="justify-content:center">' + sk.map((s, i) => {
      const o = SK(s.id) || { name: s.id, icon: '', desc: '' };
      return '<div class="slot mine" data-r="' + i + '"' + tipAttr(o.name, o.desc, 'Заменить этот навык' + (s.cd > 0 ? ' · ячейка на перезарядке ' + s.cd + ' — новый навык её унаследует' : '')) + '><span class="num">' + (i + 1) + '</span><img alt="" src="' + esc(o.icon) + '">' + (s.cd > 0 ? '<span class="cd">' + s.cd + '</span>' : '') + '</div>';
    }).join('') + '</div><div class="btns"><button class="btn ghost" id="mNo">Отмена</button></div>', (box, close) => {
      box.querySelector('#mNo').onclick = () => { tipEl.classList.add('hidden'); close(); };
      box.onclick = e => { const s = e.target.closest('[data-r]'); if (!s) return; tipEl.classList.add('hidden'); box.onclick = null; close(); put(+s.dataset.r); };
    });
    done = null;
  }
  $('#btnShop').onclick = openShop;

  /* ---- бот в магазине ---- */
  const hasRun = id => !!(ABIL[id] && ABIL[id].run);
  function botShop() {
    const col = -G.player;
    if (G.bought[col] || G.over || blockedBuy(col) || Math.random() >= _SR.botShopChance) return;
    const opts = [], m = G.money[col];
    if (G.inv[col].skills.includes(null))
      for (const id of G.shop.skills) { const d = SK(id); if (d && hasRun(id) && !hasSkill(col, id) && m >= d.cost) opts.push({ skill: d }); }
    const th = IT('tooth'); if (th && G.shop.items.includes('tooth') && m >= th.cost && itemCount(col, 'tooth') < _SR.itemStackMax) opts.push({ item: th });
    if (!opts.length) return;
    const o = rnd(opts), d = o.skill || o.item;
    G.money[col] = Math.round((m - d.cost) * 100) / 100; G.bought[col] = true;
    if (o.skill) G.inv[col].skills[G.inv[col].skills.indexOf(null)] = { id: d.id, cd: 0 }; else giveItem(col, d.id);
    renderAll();
  }
  /* Бот сравнивает навык с лучшим обычным ходом: после навыка соперник тоже отвечает (поиск как у обычных ходов),
     поэтому бот не будет жечь навык, когда под боем его ферзь. Оценка в сотых долях пешки. */
  function botEval(col, list, bonus) {
    const b = G.state.board, sim = simDamage(list), s = G.state;
    const ns = { board: sim.b, turn: -col, castle: s.castle, ep: -1, half: 0, full: s.full };
    let v = -negamax(ns, 1, -Infinity, Infinity, 1);
    for (const { sq, n } of list) {                       // часть урона, которая не убила, — тоже польза (своим — вред)
      const p = b[sq]; if (!p || Math.abs(p) === 6 || sim.kills.some(k => k.sq === sq)) continue;
      v += (Math.sign(p) === -col ? 35 : -42) * valueOf(p) * Math.min(1, n / (maxHp(p) || 1));
    }
    return v + (bonus || 0);
  }
  function botCast() {
    const col = -G.player, b = G.state.board, s = G.state;
    if (!G.legal.length) return false;
    let normal = -Infinity;
    for (const m of G.legal) normal = Math.max(normal, -negamax(applyMove(s, m), 1, -Infinity, Infinity, 1));
    let best = null, bv = 30;                             // навык должен быть заметно лучше лучшего обычного хода
    G.inv[col].skills.forEach((sl, i) => {
      if (!sl || sl.cd > 0 || !hasRun(sl.id)) return;
      const def = SK(sl.id); if (!def) return;
      for (let sq = 0; sq < 64; sq++) if (b[sq] && Math.sign(b[sq]) === col && !isHacked(sq)) {
        for (const t of ABIL[sl.id].targets(col, sq)) {
          let v;
          if (sl.id === 'red') v = botEval(col, redList(def, t));
          else if (sl.id === 'balls') v = botEval(col, ballList(col, def, t));
          else if (sl.id === 'fist') v = .65 * botEval(col, [{ sq: t, n: def.damage || 2 }]) + .35 * botEval(col, [{ sq: t, n: def.successDamage || 3 }]);
          else if (sl.id === 'blue') v = botEval(col, [{ sq: t, n: def.damage || 2 }], 25);
          else if (sl.id === 'rage') v = botEval(col, [{ sq: t, n: 2 }], 20);
          else if (sl.id === 'slash') v = slashBest(col, def, sq, t).v;
          else if (sl.id === 'sfire') v = botEval(col, fireShots(def, sq, t).filter(x => x.sq >= 0));
          else v = -Infinity;
          v += Math.random() * 15 - normal;
          if (v > bv) { bv = v; best = { sq, t, i, def }; }
        }
      }
    });
    if (!best || Math.random() >= .9) return false;
    performAbility(col, best.def, best.sq, best.t, best.i);
    return true;
  }

  /* ---------- СЦЕНКА ВЗЯТИЯ ---------- */
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  function pickPhrase(kind, piece) {
    const t = 'PNBRQK'[Math.abs(piece) - 1];
    const pool = (_PH[kind].any || []).concat(_PH[kind][t] || []);
    return pool.length ? rnd(pool) : '';
  }
  function sleep(ms) {
    return new Promise(r => {
      if (!G || G.skip || ms <= 0) return r();
      const g = G, t = setTimeout(() => { g._wake = null; r(); }, ms);
      g._wake = () => { clearTimeout(t); g._wake = null; r(); };
    });
  }
  function resetFx() {
    cam.style.transition = 'none'; cam.style.transform = ''; fx.innerHTML = '';
    for (const b of document.querySelectorAll('.bubble,.asteroid,#kingfall,.screenflash')) b.remove();
  }
  /* Фраза живёт поверх всей страницы (может выходить за рамку доски) и следует за фигурой */
  function bubble(sq, text, kind) {
    const el = document.createElement('div');
    el.className = 'bubble ' + kind; el.textContent = text;
    document.body.appendChild(el);
    const cell = cells[dispOf(sq).d];
    const place = () => {
      if (!el.isConnected) return;
      const r = cell.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
      el.style.fontSize = Math.max(13, Math.min(26, r.width * .26)) + 'px';
      el.style.maxWidth = Math.min(vw - 16, Math.max(180, r.width * 4)) + 'px';
      const bw = el.offsetWidth, bh = el.offsetHeight, cx = r.left + r.width / 2;
      const below = r.top + r.height * .12 - bh - 14 < 8;
      const left = Math.min(Math.max(cx - bw / 2, 8), Math.max(8, vw - bw - 8));
      let top = below ? r.bottom - r.height * .12 + 14 : r.top + r.height * .12 - bh - 14;
      top = Math.min(Math.max(top, 8), Math.max(8, vh - bh - 8));
      el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.setProperty('--tx', Math.min(Math.max((cx - left) / bw * 100, 12), 88) + '%');
      el.classList.toggle('below', below);
      requestAnimationFrame(place);
    };
    place();
    return el;
  }
  function shake(el, px = 7) {
    el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px / 2}px)` }, { transform: `translate(${px}px,${-px / 2}px)` },
      { transform: `translate(${-px / 2}px,0)` }, { transform: 'translate(0,0)' }], { duration: 380, easing: 'ease-out' });
  }
  async function runCutscene(m) {
    const id = G.id;
    try { await runCutsceneInner(m); }
    catch (e) {                                   // что бы ни сломалось — ход всё равно делается, игра не зависает
      console.error('Ошибка сценки взятия:', e);
      resetFx();
      if (G && G.id === id) {
        G.busy = false; G.skip = false;
        afterMove(m._applied ? m._st : applyAndRecord(m));
      }
    }
  }
  async function runCutsceneInner(m) {
    const id = G.id, alive = () => G && G.id === id;
    G.busy = true; G.skip = false;
    const vsq = m.flag === 'ep' ? m.to + (m.piece > 0 ? 8 : -8) : m.to;
    const A = dispOf(m.from), V = dispOf(vsq), T = dispOf(m.to);
    clearSel(false); render();
    // 1. камера приближается: окно подбирается так, чтобы обе фигуры поместились в кадр
    const need = Math.max(Math.abs(A.col - V.col), Math.abs(A.row - V.row)) * 12.5 + 12.5 + 25;
    const z = Math.max(1, Math.min(_CS.zoom, 100 / need)), size = 100 / z;
    const win = (a, b) => Math.min(Math.max(((a + b) / 2 + .5) * 12.5 - size / 2, 0), 100 - size);
    const view = { sx: win(A.col, V.col), sy: win(A.row, V.row) };
    const org = s0 => z > 1.001 ? s0 * z / (z - 1) : 50;
    cam.style.transformOrigin = org(view.sx) + '% ' + org(view.sy) + '%';
    cam.style.transition = 'transform ' + _CS.zoomMs + 'ms ease';
    cam.style.transform = 'scale(' + z + ')';
    await sleep(_CS.zoomMs); if (!alive()) return resetFx();
    // 2. фразы
    if (SETTINGS.phrases) {
      let b = bubble(m.from, pickPhrase('win', m.piece), 'win');
      await sleep(_CS.phraseMs); b.remove(); if (!alive()) return resetFx();
      b = bubble(vsq, pickPhrase('lose', m.captured), 'lose');
      const vi = cells[V.d].querySelector('.pc'); if (vi) shake(vi, 4);
      await sleep(_CS.phraseMs); b.remove(); if (!alive()) return resetFx();
    } else await sleep(250);
    // 3. фигура налетает на другую
    const aImg = cells[A.d].querySelector('.pc'), vImg = cells[V.d].querySelector('.pc');
    const clone = document.createElement('img');
    clone.className = 'fpc'; clone.src = pimg(m.piece); clone.alt = '';
    clone.style.left = A.col * 12.5 + '%'; clone.style.top = A.row * 12.5 + '%';
    fx.appendChild(clone); if (aImg) aImg.style.visibility = 'hidden';
    const dx = (T.col - A.col) * 100, dy = (T.row - A.row) * 100;
    const slide = clone.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: 'translate(0,0) scale(1.2)', offset: .22 },
      { transform: `translate(${dx}%,${dy}%) scale(1.2)` }
    ], { duration: G.skip ? 0 : _CS.slideMs, easing: 'ease-in', fill: 'forwards' });
    await slide.finished.catch(() => {}); if (!alive()) return resetFx();
    if (vImg) vImg.animate([{ transform: 'scale(1) rotate(0)', opacity: 1 }, { transform: 'scale(.1) rotate(60deg)', opacity: 0 }], { duration: 200, fill: 'forwards' });
    shake(bwrap, 9);
    const st = applyAndRecord(m); m._applied = true; m._st = st; render(); clone.remove();
    // 4. случайные эффекты
    await runEffects(m.to); if (!alive()) return resetFx();
    await sleep(_CS.afterMs); if (!alive()) return resetFx();
    // 5. камера отъезжает
    cam.style.transition = 'transform ' + _CS.zoomMs + 'ms ease'; cam.style.transform = 'scale(1)';
    await sleep(_CS.zoomMs); if (!alive()) return resetFx();
    resetFx(); G.busy = false; G.skip = false;
    afterMove(st);
  }

  /* ---------- случайные эффекты ---------- */
  async function runEffects(sq) {
    if (!SETTINGS.effects) return;
    const waits = [];
    for (const e of _FX) {
      if (Math.random() >= e.chance) continue;
      if (e.kind === 'explosion') waits.push(explosion(sq));
      else if (e.kind === 'sound') playSound(e.file);
      else if (e.kind === 'video') waits.push(playVideo(e.file, sq));
    }
    await Promise.all(waits);
  }
  function playSound(file) { try { const a = new Audio(file); a.volume = .9; a.play().catch(() => {}); } catch (e) {} }
  function playVideo(file, sq) {
    return new Promise(res => {
      const v = document.createElement('video');
      v.className = 'fxv'; v.src = file; v.playsInline = true; v.autoplay = true;
      let done = false;
      const fin = fallback => { if (done) return; done = true; v.remove(); if (fallback) explosion(sq).then(res); else res(); };
      v.onended = () => fin(false); v.onerror = () => fin(true);
      setTimeout(() => fin(false), 4500);
      fx.appendChild(v);
      v.play().catch(() => fin(true));
    });
  }
  function boomSound() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const n = actx.sampleRate * .7, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.5);
      const src = actx.createBufferSource(); src.buffer = buf;
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      const g = actx.createGain(); g.gain.value = .9;
      src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
    } catch (e) {}
  }
  function explosion(sq, blue) {      // blue: false — оранжевый, true — синий, 'red' — красный
    const { row, col } = dispOf(sq), cx = (col + .5) * 12.5, cy = (row + .5) * 12.5, W = bwrap.offsetWidth;
    const mk = css => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;pointer-events:none;z-index:7;border-radius:50%;' + css; fx.appendChild(e); return e; };
    boomSound(); shake(bwrap, 14);
    mk(`left:${cx}%;top:${cy}%;width:30%;height:30%;margin:-15% 0 0 -15%;background:${blue === 'red' ? 'radial-gradient(circle,#fff 0%,#ff9a9a 28%,#e01010 58%,rgba(120,0,0,0) 72%)' : blue ? 'radial-gradient(circle,#fff 0%,#a8e4ff 30%,#2f78ff 60%,rgba(30,60,255,0) 72%)' : 'radial-gradient(circle,#fff 0%,#ffe27a 30%,#ff7b00 60%,rgba(255,60,0,0) 72%)'}`)
      .animate([{ transform: 'scale(.1)', opacity: 1 }, { transform: 'scale(1.8)', opacity: .9, offset: .5 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 700, easing: 'ease-out', fill: 'forwards' });
    const colors = blue === 'red' ? ['#ff8a8a', '#e01010', '#7a0000', '#fff0f0'] : blue ? ['#9fe0ff', '#2f78ff', '#c9a6ff', '#ffffff'] : ['#ffd23f', '#ff7b00', '#ff3d00', '#fff2b0'];
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2, dist = (14 + Math.random() * 30) * W / 100;
      mk(`left:${cx}%;top:${cy}%;width:2.4%;height:2.4%;margin:-1.2% 0 0 -1.2%;background:${rnd(colors)}`)
        .animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * dist}px,${Math.sin(a) * dist}px) scale(.2)`, opacity: 0 }],
          { duration: 600 + Math.random() * 300, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    }
    return new Promise(r => setTimeout(r, 850));
  }

  /* ---------- конец партии ---------- */
  function endGame(st) {
    if (G.over) return;
    if (G.online && NET.replaying && !st.remote) return;          // конец партии объявляет тот, кто ходил
    if (G.online && !st.remote) { netPoll(true); Net.send('end', { st }); }
    G.over = true; G.endSt = st; ui.premove = null; clearSel(false); Internet.reset();
    renderAll();
    const w = st.winner, me = G.hot ? w : G.player, side = w === 1 ? 'белые' : 'чёрные';
    let title, text;
    switch (st.type) {
      case 'police': title = w === me ? 'Победа! 🏆' : 'Арест 🚓'; text = 'Полиция отследила платёж на тёмном маркете — победили ' + side + '.'; break;
      case 'checkmate': title = w === me ? 'Победа! 🏆' : 'Поражение'; text = 'Мат — победили ' + side + '.'; break;
      case 'resign': title = w === me ? 'Победа! 🏆' : 'Поражение'; text = w === me ? 'Соперник сдался.' : 'Ты сдался.'; break;
      case 'timeout': title = w === me ? 'Победа! 🏆' : 'Поражение'; text = 'Минута на ход вышла — победили ' + side + '.'; break;
      case 'psydraw': title = 'Ничья 🤯'; text = 'Король с киберпсихозом перебил всех врагов.'; break;
      case 'stalemate': title = 'Ничья'; text = 'Пат — у стороны на ходу нет ходов, но нет и шаха.'; break;
      case 'insufficient': title = 'Ничья'; text = 'Недостаточно материала для мата.'; break;
      case 'fifty': title = 'Ничья'; text = 'Правило 50 ходов.'; break;
      case 'threefold': title = 'Ничья'; text = 'Троекратное повторение позиции.'; break;
    }
    const id = G.id;
    setTimeout(() => {
      if (!G || G.id !== id) return;
      modal('<h3>' + title + '</h3><p>' + text + '</p><div class="btns"><button class="btn ghost" id="mMenu">В меню</button><button class="btn" id="mAgain">Ещё партию</button></div>', (box, close) => {
        box.querySelector('#mMenu').onclick = () => { close(); leaveGame(); show('menu'); };
        box.querySelector('#mAgain').onclick = () => { close(); leaveGame(); show('setup'); };
      });
    }, 500);
  }

  /* ---------- сохранение партии при обновлении страницы ---------- */
  function snap() {
    try {
      window.claude && window.claude.hot && window.claude.hot.snapshot(() =>
        G && !G.over && !G.online ? { g: { state: G.state, keys: G.keys, moves: G.moves, last: G.last, player: G.player, hot: G.hot, hand: G.hand, money: G.money, cosmic: G.cosmic, coins: G.coins, inv: G.inv, bought: G.bought, shop: G.shop, hp: G.hp, pending: G.pending, shards: G.shards, crystals: G.crystals, candles: G.candles, ex: G.ex, tick: G.tick, dn: G.dn, season: G.season, bliz: G.bliz, bees: G.bees, lamps: G.lamps, marks: G.marks, honey: G.honey, rain: G.rain, wet: G.wet, dry: G.dry, puddles: G.puddles, piles: G.piles, boots: G.boots, sink: G.sink, spins: G.spins, forced: G.forced, rlog: G.rlog, food: G.food, starve: G.starve, pots: G.pots, hn: G.hn, insp: G.insp, inspCd: G.inspCd, inspBig: G.inspBig, diag: G.diag, diagWait: G.diagWait, net: G.net, impl: G.impl, sand: G.sand, cloak: G.cloak, cloakMv: G.cloakMv, seen: G.seen, psyShown: G.psyShown, psyT: G.psyT, cap: G.cap, hacked: G.hacked, magic: G.magic, fx: G.fx, black: G.black, edu: G.edu, mood: G.mood, mail: G.mail } } : {});
    } catch (e) {}
  }
  function boot(data) {
    if (data && data.g) {
      const d = data.g, sp = $('#splash'); if (sp) sp.remove();
      G = applyExtra(newGameObj(d.player, d.state, d.keys, d.moves, d.last, d.hand, d.money, d.cosmic, d.coins), d);
      if (G.dn) { initDN(); if (!G.season) G.season = 'autumn'; }
      G.legal = computeLegal(G.state); ensureHp(); rollShop(true);
      show('game'); buildBoard(); renderAll();
      if (G.state.turn !== G.player) scheduleBot();
    } else { show('menu'); runSplash(); }
  }
  /* ---- пауза и минута на ход (1 на 1: вдвоём и по сети) ---- */
  const onScreen = () => !!G && !G.over && !$('#game').classList.contains('hidden');
  Pause.mode({
    live: onScreen, can: () => !G.spec,
    who: () => G.online ? (NET.isHost ? 1 : 2) : G.hot && G.state.turn !== 1 ? 2 : 1,
    send: d => { if (G.online) Net.send('pause', d); },
    exit: () => { leaveGame(); show('menu'); },
    clock: () => onScreen() && (G.online || G.hot) && !G.spec && !(G.online && !NET.started)
      ? { key: 'c' + G.id + ':' + G.state.turn + ':' + G.state.full, run: !G.busy && !G.waitWheel && !NET.replaying } : null,
    lose: () => { const c = G.state.turn; if (G.online && c !== G.player) return; endGame({ type: 'timeout', winner: -c }); }
  });
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
