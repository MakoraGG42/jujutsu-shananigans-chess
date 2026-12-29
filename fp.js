/* =====================================================================
   РЕЖИМ «ОТ ПЕРВОГО ЛИЦА»: ты стоишь на клетке своего короля и командуешь.
   1–4 человека на одном устройстве, остальные места — боты.
   2 стороны — доска 8×8, 3–4 стороны или команды — крест 14×14.
   ===================================================================== */
window.FP = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const SIDE = [
    { name: 'Белые', sp: 'w', col: '#f3efe2' }, { name: 'Красные', sp: 'r', col: '#e8463c' },
    { name: 'Чёрные', sp: 'b', col: '#8a8f9c' }, { name: 'Фиолетовые', sp: 'v', col: '#a660eb' }
  ];
  const VAL = { P: 1, N: 3, B: 3.2, R: 5, Q: 9, K: 100 }, HEIGHT = { P: .9, N: 1.15, B: 1.3, R: 1.15, Q: 1.55, K: 1.7 };
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(ORTH);
  const DIR = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  const cfg = { humans: 1, mode: 'duo', color: 0,
    seatsOf: n => [[0, 'king'], [0, 'hand'], [2, 'king'], [2, 'hand']].slice(0, n) };   // места в командных режимах
  const PRICE = { pawn: 6, shield: 3, bolt: 12 }, OBEY = .85;   // цены магазина; как часто бот-«рука» слушается
  const money = new Image(); money.src = 'png/money.png';
  const shard = new Image(); shard.src = 'png/shard.png';
  const CRY = '<img class="ic" alt="кристаллов" src="png/shard.png">';
  let spinning = false, spinT = 0;
  let net = null;                                             // сетевая партия: {p, host, spec, color}
  let G = null, root, cv, ctx, raf = 0, timer = 0, W = 0, H = 0, imgs = {}, rec = null;
  const $ = s => root.querySelector(s);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  const mk = (o, t, moved) => ({ o, t, moved: !!moved, hp: window.Four.rules.hp[t] || 0, candle: 0, boots: 0, sink: 0, shield: 0 });

  /* ---------- доска ---------- */
  const rc = i => [Math.floor(i / G.n), i % G.n], at = (r, c) => r * G.n + c;
  const valid = (r, c) => r >= 0 && c >= 0 && r < G.n && c < G.n && (G.n === 8 || (r >= 2 && r <= 11 && c >= 2 && c <= 11) || ((r < 2 || r > 11) && c >= 3 && c <= 10) || ((c < 2 || c > 11) && r >= 3 && r <= 10));
  const name = i => { const [r, c] = rc(i); return 'abcdefghijklmn'[c] + (G.n - r); };
  const ally = (a, b) => a === b;
  const pawnStart = (o, r, c) => o === 0 ? r === G.n - 2 : o === 2 ? r === 1 : o === 1 ? c === 1 : c === 12;
  const promo = (o, r, c) => G.n === 8 ? r === (o === 0 ? 0 : 7) : o === 0 ? r <= 2 : o === 1 ? c >= 11 : o === 2 ? r >= 11 : c <= 2;

  function pseudo(b, i, attack) {
    const p = b[i], [r, c] = rc(i), out = [];
    const free = (y, x) => valid(y, x) && !b[at(y, x)];
    const foe = (y, x) => valid(y, x) && b[at(y, x)] && !ally(p.o, b[at(y, x)].o) && !b[at(y, x)].shield;
    if (p.t === 'P') {
      const [dr, dc] = DIR[p.o], side = dr ? [0, 1] : [1, 0];
      for (const s of [1, -1]) { const y = r + dr + side[0] * s, x = c + dc + side[1] * s; if (attack ? valid(y, x) : foe(y, x) || (G.ep && G.ep.sq === at(y, x) && !ally(p.o, G.ep.o))) out.push(at(y, x)); }
      if (!attack && free(r + dr, c + dc)) { out.push(at(r + dr, c + dc)); if (pawnStart(p.o, r, c) && free(r + 2 * dr, c + 2 * dc)) out.push(at(r + 2 * dr, c + 2 * dc)); }
      return out;
    }
    const slide = p.t === 'B' ? DIAG : p.t === 'R' ? ORTH : p.t === 'Q' ? ALL : null;
    if (slide) { for (const [dr, dc] of slide) for (let k = 1; ; k++) { const y = r + dr * k, x = c + dc * k; if (!valid(y, x)) break; const q = b[at(y, x)]; if (!q) { out.push(at(y, x)); continue; } if (!ally(p.o, q.o) && !q.shield) out.push(at(y, x)); break; } return out; }
    for (const [dr, dc] of p.t === 'N' ? KNIGHT : ALL) { const y = r + dr, x = c + dc; if (free(y, x) || foe(y, x)) out.push(at(y, x)); }
    return out;
  }
  const kingAt = (b, o) => b.findIndex(p => p && p.o === o && p.t === 'K');
  const threatened = (b, sq, o) => b.some((p, i) => p && !ally(p.o, o) && pseudo(b, i, true).includes(sq));
  const inCheck = (b, o) => { const k = kingAt(b, o); return k >= 0 && threatened(b, k, o); };
  /* доска после хода (вместе с рокировкой, взятием на проходе и превращением) */
  function after(b, from, to) {
    const nb = b.slice(), p = nb[from], [r, c] = rc(from), [y, x] = rc(to);
    if (p.t === 'P' && G.ep && to === G.ep.sq && !nb[to]) nb[G.ep.pawn] = null;
    const up = p.t === 'P' && promo(p.o, y, x);
    nb[to] = { ...p, t: up ? 'Q' : p.t, hp: up ? window.Four.rules.hp.Q : p.hp, moved: true, sink: 0, shield: 0 }; nb[from] = null;
    if (p.t === 'K' && G.n === 8 && Math.abs(x - c) === 2) { const rf = at(r, x > c ? 7 : 0), rt = at(r, x > c ? 5 : 3); nb[rt] = { ...nb[rf], moved: true }; nb[rf] = null; }
    return nb;
  }
  function legalFrom(i) {
    const b = G.b, p = b[i]; if (!p) return [];
    const out = pseudo(b, i).filter(to => !inCheck(after(b, i, to), p.o));
    if (p.t === 'K' && G.n === 8 && !p.moved && !inCheck(b, p.o)) {
      const [r] = rc(i);
      for (const [rc_, path, to, pass] of [[7, [5, 6], 6, 5], [0, [1, 2, 3], 2, 3]]) {
        const rook = b[at(r, rc_)];
        if (rook && rook.t === 'R' && rook.o === p.o && !rook.moved && path.every(c => !b[at(r, c)]) && !threatened(b, at(r, pass), p.o) && !threatened(b, at(r, to), p.o)) out.push(at(r, to));
      }
    }
    return out;
  }
  const allLegal = o => { const out = []; G.b.forEach((p, i) => { if (p && p.o === o) for (const to of legalFrom(i)) out.push([i, to]); }); return out; };

  /* ---------- новая партия ---------- */
  function newGame(season, roles) {
    if (!window.Four.seasons[season]) season = pick(Object.keys(window.Four.seasons));
    const n = cfg.humans, duo = n > 1 && cfg.mode === 'duo';   // duo — в команде «король» и «рука»
    const humans = n === 1 ? [cfg.color] : duo ? (n === 2 ? [0] : [0, 2]) : n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    const four = !duo && n > 2;
    const who = {};                                             // кто из людей кем играет: who['0king'] = 1
    if (duo) cfg.seatsOf(n).forEach(([o, r], i) => who[o + r] = roles && roles[o + r] ? roles[o + r] : i + 1);
    const size = four ? 14 : 8, seats = four ? [0, 1, 2, 3] : [0, 2];
    G = { id: Date.now(), n: size, seats, humans, duo: duo ? { 0: 'two', 2: n === 4 ? 'two' : n === 3 ? 'bot' : null } : {},
      alive: [0, 1, 2, 3].map(o => seats.includes(o)), b: Array(size * size).fill(null), turn: 0, ep: null, log: [], last: null, over: null, sel: -1, targets: [],
      viewer: humans[0], yaw: 0, pitch: 0, cam: null, anim: null, map: true, pass: false, quiet: 0,
      money: [0, 0, 0, 0], season, stock: [], stockAt: 0, acd: [{}, {}, {}, {}], fly: null, flyAt: 0, who, ply: 0, skills: [0, 1, 2, 3].map(() => [null, null, null, null]), soul: [null, null, null, null], fxs: [], boughtSk: false, replace: null, busy: false, crystals: [], fell: {}, cry: [0, 0, 0, 0], lost: [[], [], [], []], piles: [], puddles: [], bees: [], lamps: [], rain: 0, bliz: 0, honey: 0,
      inv: [{}, {}, {}, {}], cd: [{}, {}, {}, {}], food: [15, 15, 15, 15], hn: [0, 0, 0, 0], starve: [0, 0, 0, 0], use: null, pre: null, board: false, coins: [], phase: 'move', order: null, eye: null, shop: false, aim: null, bought: false, pending: false, peek: false };
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    const put = (i, o, t) => G.b[i] = mk(o, t);
    for (let k = 0; k < 8; k++) {
      if (!four) { put(at(7, k), 0, back[k]); put(at(6, k), 0, 'P'); put(at(0, k), 2, back[k]); put(at(1, k), 2, 'P'); continue; }
      put(at(13, 3 + k), 0, back[k]); put(at(12, 3 + k), 0, 'P'); put(at(0, 3 + k), 2, back[7 - k]); put(at(1, 3 + k), 2, 'P');
      put(at(3 + k, 0), 1, back[k]); put(at(3 + k, 1), 1, 'P'); put(at(3 + k, 13), 3, back[7 - k]); put(at(3 + k, 12), 3, 'P');
    }
    if (net) { G.net = true; G.pl = {}; if (!duo) humans.forEach((c, i) => G.pl[c] = i + 1); net.color = colorOf(G, net.p); look(net.color); }
    say('Партия началась. Первыми ходят белые.');
    if (G.season === 'autumn') scatter(G.piles, small() ? 4 : 7, 8);
    if (G.season === 'spring') scatter(G.bees, small() ? 3 : 5, 6);
    SK.restock(); setup(); ready();
  }
  const bury = p => { if (RULES().redeem[p.t]) G.lost[p.o].push(p.t); };   // пешки и короли не выкупаются
  function collect(i, o) {                                      // фигура встала на клетку с кристаллом
    const k = G.crystals.indexOf(i); if (k < 0) return;
    G.crystals.splice(k, 1); G.cry[o]++; delete G.fell[i];
    if (isHuman(o)) toast('💜 Кристалл твой! Всего: ' + G.cry[o]);
  }
  function fall() {                                             // ночью с неба падают кристаллы
    const R = RULES(); if (!isNight() || G.crystals.length >= (small() ? 3 : R.crystalMax) || Math.random() >= (small() ? .55 : R.crystalChance + .2)) return;
    const free = emptyCells(); if (!free.length) return;
    const i = pick(free); G.crystals.push(i); G.fell[i] = Pause.now();
  }
  const say = t => { G.log.unshift(t); G.log.length = Math.min(G.log.length, 20); };
  const isHuman = o => G.humans.includes(o);

  /* камера: «глаза» — это клетка своего короля, а у «руки» — выбранная фигура */
  const eyeSq = () => G.eye != null && G.b[G.eye] && G.b[G.eye].o === G.viewer ? G.eye : kingAt(G.b, G.viewer);
  const camPos = () => { const k = eyeSq(); if (k < 0) return { x: G.n / 2, z: G.n / 2 }; const [r, c] = rc(k); return { x: c + .5, z: r + .5 }; };
  const homeYaw = o => [0, Math.PI / 2, Math.PI, -Math.PI / 2][o];      // 0 — смотрим вверх по доске
  function look(o) { G.viewer = o; G.eye = null; G.yaw = homeYaw(o); G.pitch = 0; G.cam = camPos(); }
  /* вместо экрана «передай телефон» — короткая подсказка, кто сейчас действует */
  const whoIs = (o, r) => G.who[o + r] ? ' (Игрок ' + G.who[o + r] + ')' : '';
  function banner() {
    const o = G.turn; if (G.humans.length < 2 && !G.duo[o]) return;
    if (!isHuman(o)) return;
    toast(G.duo[o] === 'two' ? (G.phase === 'hand' ? '✋ Исполнитель' + whoIs(o, 'hand') : '👑 Король' + whoIs(o, 'king')) + ' · ' + SIDE[o].name : 'Ходят ' + SIDE[o].name.toLowerCase());
  }

  /* исполнитель смотрит глазами фигуры; лицом — туда, куда ей приказано */
  function setEye(i) {
    G.aimAb = null; G.eye = i; G.sel = i; G.targets = legalFrom(i); G.pitch = 0; G.yaw = homeYaw(G.viewer);
    const m = G.order && G.order.mv;
    if (m && m[0] === i && m[1] != null && m[1] !== i) { const [r, c] = rc(i), [y, x] = rc(m[1]); G.yaw = Math.atan2(x - c, -(y - r)); }
  }
  function reselect() { const i = eyeSq(); G.sel = i; G.targets = i >= 0 ? legalFrom(i) : []; }
  function face(cells) {                                        // если ни одной цели не видно — поворачиваемся к ближайшей по взгляду
    const [r, c] = rc(eyeSq()), diff = i => { const [y, x] = rc(i), a = Math.atan2(x - c, -(y - r)) - G.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const best = cells.map(diff).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (Math.abs(best) > .65) G.yaw += best;
    G.pitch = 0;
  }
  const movable = o => G.b.map((p, i) => p && p.o === o && legalFrom(i).length ? i : -1).filter(i => i >= 0);
  function handEye() {                                          // чьими глазами начинать: той, кому приказано
    const o = G.turn, m = G.order && G.order.mv;
    if (m && m[0] != null && G.b[m[0]] && G.b[m[0]].o === o) return setEye(m[0]);
    const list = movable(o), i = list.find(k => G.b[k].t !== 'K');
    if (i != null || list.length) setEye(i != null ? i : list[0]);
  }
  function cycleEye(step) {
    const list = G.b.map((p, i) => p && p.o === G.turn ? i : -1).filter(i => i >= 0);
    setEye(list[(list.indexOf(eyeSq()) + step + list.length) % list.length]);
  }

  function setup() {                                            // начало хода
    const o = G.turn;
    G.sel = -1; G.targets = []; G.aim = null; G.use = null; G.aimAb = null; G.order = null; G.shop = false; G.bought = false; G.boughtSk = false; G.replace = null; G.busy = false; G.eye = null; G.pending = false;
    for (const p of G.b) if (p && p.o === o) p.shield = 0;       // щит держится до твоего следующего хода
    G.phase = isHuman(o) && G.duo[o] ? 'king' : 'move';
    if (net) { look(net.color); G.pass = false; if (isHuman(o) && local()) { banner(); spawnFly(o); } }
    else if (isHuman(o)) { look(o); G.pass = false; banner(); spawnFly(o); }
    else if (!G.cam) look(G.viewer);
  }
  function schedule() {                                         // ходы ботов
    clearTimeout(timer);
    if (G.over || (net && !net.host)) return;
    const id = G.id, go = f => timer = setTimeout(() => { if (G && G.id === id && !root.classList.contains('hidden')) f(); }, 700);
    if (!isHuman(G.turn)) go(bot); else if (G.phase === 'bot') go(botHand);
  }
  function ready() {                                            // чей ход — проверяем мат и запускаем бота
    clearTimeout(timer);
    for (let guard = 0; guard < 8 && !G.over; guard++) {
      const o = G.turn;
      if (allLegal(o).length) break;
      if (inCheck(G.b, o)) { out(o, 'мат'); if (!G.over) advance(); continue; }
      if (G.seats.length === 2) { G.over = 'Пат — ничья.'; break; }
      say('⏭ ' + SIDE[o].name + ' пропускают ход'); advance();
    }
    setup(); hud(); schedule();
    if (G.pre && G.pre.o === G.turn && !G.over) { const id = G.id; setTimeout(() => { if (G && G.id === id && !root.classList.contains('hidden') && !$('#psheet [data-p^="start"]')) runPre(); }, 450); }
  }
  const advance = () => { do G.turn = (G.turn + 1) % 4; while (!G.alive[G.turn]); };
  function out(o, why) {
    G.alive[o] = false;
    G.b.forEach((p, i) => { if (p && p.o === o) G.b[i] = null; });
    say('☠ ' + SIDE[o].name + ' выбыли: ' + why); toast('☠ ' + SIDE[o].name + ' выбыли!');
    const left = G.seats.filter(k => G.alive[k]);
    if (left.length === 1) G.over = 'Победили ' + SIDE[left[0]].name.toLowerCase() + '!';
    else if (!left.some(isHuman)) G.over = 'Твой король пал.';
  }

  /* ---------- ход ---------- */
  function move(from, to) {
    const p = G.b[from], o = p.o, [r] = rc(from), [y] = rc(to), [, c] = rc(from), [, x] = rc(to);
    const taken = G.b[to] || (p.t === 'P' && G.ep && to === G.ep.sq ? G.b[G.ep.pawn] : null);
    const order = G.order && G.order.mv;
    const full = order && order[0] != null && order[1] != null;
    const possible = full && G.b[order[0]] && G.b[order[0]].o === o && legalFrom(order[0]).includes(order[1]);
    if (taken) { G.money[o] += Math.round(VAL[taken.t === 'K' ? 'Q' : taken.t]); bury(taken); }
    const coin = G.coins.indexOf(to); if (coin >= 0) { G.coins.splice(coin, 1); G.money[o] += 2; }
    collect(to, o);
    const nb = after(G.b, from, to);
    const ep = p.t === 'P' && (Math.abs(y - r) === 2 || Math.abs(x - c) === 2) ? { sq: at((r + y) / 2, (c + x) / 2), pawn: to, o } : null;
    G.anim = { to, from, t0: Pause.now() }; G.b = nb; G.ep = ep; G.last = [from, to]; G.quiet = taken || p.t === 'P' ? 0 : G.quiet + 1;
    const dark = isNight() && !isHuman(o) && !lit(to) || isNight() && G.humans.length > 1;
    say(SIDE[o].name + (dark ? ': ход в темноте' : ': ' + PNAME[p.t] + ' ' + name(from) + ' → ' + name(to)) + (taken ? ', взят(а) ' + PNAME[taken.t] : ''));
    if (full && !possible) { say('🤷 Приказ был невозможным'); toast('🤷 Приказ был невозможным'); }
    else if (full) { const ok = order[0] === from && order[1] === to; say(ok ? '✅ Приказ выполнен' : '✋ Исполнитель ослушался короля!'); toast(ok ? '✅ Приказ выполнен' : '✋ Исполнитель ослушался!'); }
    if (G.eye === from) G.eye = to;
    G.sel = -1; G.targets = []; G.pending = true;
    if (G.coins.length < 3 && Math.random() < .25) { const free = G.b.map((q, i) => { const [y2, x2] = rc(i); return !q && valid(y2, x2) && !G.coins.includes(i) && !G.crystals.includes(i) ? i : -1; }).filter(i => i >= 0); if (free.length) G.coins.push(pick(free)); }
    if (taken && taken.t === 'K') out(taken.o, 'король убит');
    step(to, o); finish(o);
  }
  function finish(o, wait) {                                    // всё, что происходит после хода (выкупа или навыка)
    SK.endTurn(o); for (const k in G.acd[o]) if (G.acd[o][k] > 0) G.acd[o][k]--; hunger(o); world(); fall(); if (!G.over && G.ply >= G.stockAt) { SK.restock(); toast('🛒 В лавке новые навыки'); }
    if (G.seats.some(k => G.alive[k] && inCheck(G.b, k))) toast('⚠ Шах!');
    if (!G.over && G.seats.length === 2 && G.quiet >= 100) G.over = 'Ничья: 50 ходов без взятий.';
    if (!G.over) advance();
    hud();
    const id = G.id; clearTimeout(timer);
    timer = setTimeout(() => { if (G && G.id === id && !root.classList.contains('hidden')) ready(); }, wait || (isHuman(o) ? 900 : 500));
  }
  const PNAME = { P: 'пешка', N: 'конь', B: 'слон', R: 'ладья', Q: 'ферзь', K: 'король' };

  /* ---------- сезон (один на партию), день и ночь — как в режиме на четверых ---------- */
  const nightAt = ply => { const c = RULES().seasons[G.season]; return ply % (c.day + c.night) >= c.day; };
  const RULES = () => window.Four.rules;
  const isNight = () => nightAt(G.ply);
  const near = (a, b, d) => { const [r, c] = rc(a), [y, x] = rc(b); return Math.max(Math.abs(r - y), Math.abs(c - x)) <= d; };
  const warm = i => G.lamps.some(l => near(l, i, RULES().lampRadius));
  const canDrown = p => 'PNBR'.includes(p.t);
  const emptyCells = () => G.b.map((q, i) => i).filter(i => { const [r, c] = rc(i); return !G.b[i] && valid(r, c) && !G.coins.includes(i) && !G.crystals.includes(i) && !G.piles.includes(i) && !G.puddles.includes(i) && !G.bees.includes(i) && !G.lamps.includes(i); });
  function scatter(list, n, max) { const free = emptyCells(); while (n-- > 0 && free.length && list.length < max) list.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]); }
  const candles = () => G.bliz > 0 ? [] : G.b.map((p, i) => p && p.o === G.viewer && p.candle ? i : -1).filter(i => i >= 0);
  const lit = i => !isNight() || G.lamps.some(l => near(l, i, 1)) || candles().some(k => near(k, i, 1));
  const hidden = i => G.b[i] && G.b[i].o !== G.viewer && !lit(i);
  const small = () => G.n === 8;
  function harm(i, n, why) {                                    // урон от погоды, пчёл и шприца; короли не получают
    const p = G.b[i]; if (!p || p.t === 'K') return;
    p.hp -= n;
    if (p.hp <= 0) { G.b[i] = null; bury(p); say('💀 ' + SIDE[p.o].name + ': ' + PNAME[p.t] + (lit(i) ? ' на ' + name(i) : '') + ' — ' + why); }
  }
  function puddle() { scatter(G.puddles, small() ? 4 : 7, small() ? 6 : 10); say('🌧 Ливень! Появились лужи — в них можно утонуть'); }
  function world() {                                            // после каждого хода
    G.ply++;
    const R = RULES(), sn = G.season, night = isNight(), turned = night !== nightAt(G.ply - 1);
    if (G.bliz > 0) G.bliz--;
    if (G.rain > 0 && --G.rain === 0) { G.puddles = []; for (const p of G.b) if (p) p.sink = 0; say('🌤 Лужи высохли'); }
    if (turned) { say(night ? '🌙 Наступила ночь' : '☀️ Рассвет'); toast(night ? '🌙 Ночь' : '☀️ Рассвет'); }
    if (sn === 'autumn' && turned) {
      if (!night) scatter(G.piles, small() ? 4 : R.piles, small() ? 6 : R.pilesMax);
      if (!G.rain && Math.random() < R.rainChance) { G.rain = 10; puddle(); }
    }
    if (sn === 'winter' && night) {
      if (turned && Math.random() < R.blizzardChance) { G.bliz = R.blizzardLen; say('🌨 Метель! Свечи не видно, мороз крепчает'); toast('🌨 Метель!'); }
      if (G.ply % R.coldEvery === 0) G.b.forEach((p, i) => { if (p && !warm(i)) harm(i, G.bliz > 0 ? 2 : 1, 'замёрз(ла)'); });
    }
    if (sn === 'spring') {
      const max = small() ? 4 : R.beesMax;
      if (turned && !night) { G.honey = Math.random() < R.honeyChance ? 1 : 0; if (G.honey) { say('🍯 Медовые дни: пчёл очень много!'); toast('🍯 Медовые дни!'); } }
      if (!night && Math.random() < (G.honey ? .7 : .25)) scatter(G.bees, 1, G.honey ? max * 2 : max);
    }
    for (const i of G.puddles) {
      const p = G.b[i]; if (!p || !canDrown(p) || p.boots) continue;
      p.sink++; if (p.t === 'P' || p.sink > R.drown) harm(i, 99, 'утонул(а)');
    }
  }
  function openPile(i, o, raked) {
    G.piles.splice(G.piles.indexOf(i), 1);
    const x = Math.random(), inv = G.inv[o]; let t;
    const give = (k, n) => { inv[k] = (inv[k] || 0) + n; };
    if (x < .12 && !raked) { t = 'укололся!'; harm(i, 1, 'укол в листьях'); }
    else if (x < .40) { G.money[o] += 3; t = '+3 монеты'; }
    else if (x < .60) { give('mushroom', 1); t = 'грибы'; }
    else if (x < .72) { give('candle', 2); t = '2 свечи'; }
    else if (x < .80) { give('boots', 1); t = 'башмачок'; }
    else if (x < .86 && !inv.syringe) { inv.syringe = 1; t = 'ЛЕГЕНДАРНЫЙ шприц!'; }
    else t = 'только листья';
    say('🍂 ' + SIDE[o].name + ': ' + t); if (isHuman(o)) toast('🍂 ' + t);
  }
  function step(i, o) {                                         // фигура пришла на клетку
    G.lamps = G.lamps.filter(x => x !== i);
    const k = G.bees.indexOf(i); if (k >= 0) { G.bees.splice(k, 1); say('🐝 ' + SIDE[o].name + ': пчела ужалила'); harm(i, 1, 'пчёлы'); }
    if (G.piles.includes(i) && G.b[i]) openPile(i, o, false);
  }
  const ITEMS = () => window.Four.items;
  function itemTargets(id, o) {
    const mine = G.b.map((p, i) => p && p.o === o ? i : -1).filter(i => i >= 0);
    if (id === 'candle') return mine.filter(i => !G.b[i].candle);
    if (id === 'boots') return mine.filter(i => !G.b[i].boots && canDrown(G.b[i]));
    if (id === 'lamp') return G.b.map((p, i) => i).filter(i => { const [r, c] = rc(i); return valid(r, c) && !G.b[i] && !G.lamps.includes(i) && mine.some(k => near(k, i, 1)); });
    if (id === 'rake') return G.piles.filter(i => mine.some(k => near(k, i, 1)));
    if (id === 'syringe') return G.b.map((p, i) => i).filter(i => G.b[i] && G.b[i].o !== o && G.b[i].t !== 'K' && lit(i) && mine.some(k => { const [r, c] = rc(k), [y, x] = rc(i), a = Math.abs(r - y), d = Math.abs(c - x); return Math.max(a, d) <= 2 && (!a || !d || a === d); }));
    return [];
  }
  function useItem(id, o, i) {
    const inv = G.inv[o]; if (!inv[id]) return;
    if (id === 'candle') G.b[i].candle = 1;
    else if (id === 'boots') { G.b[i].boots = 1; G.b[i].sink = 0; }
    else if (id === 'lamp') G.lamps.push(i);
    else if (id === 'rake') { openPile(i, o, true); G.cd[o].rake = 3; }
    else if (id === 'syringe') { harm(i, 1, 'шприц'); G.cd[o].syringe = 4; }
    if (!ITEMS()[id].tool) inv[id]--;
  }
  function buySupply(id, o) {
    const it = ITEMS()[id]; if (it.loot || G.money[o] < it.price || (it.tool && G.inv[o][id])) return false;
    G.money[o] -= it.price; G.inv[o][id] = (G.inv[o][id] || 0) + (it.qty || 1); return true;
  }
  function eat(id, o) {
    if (!G.inv[o][id] || G.food[o] >= RULES().food) return false;
    G.inv[o][id]--; G.food[o] = Math.min(RULES().food, G.food[o] + ITEMS()[id].food); G.starve[o] = 0; return true;
  }
  const hungry = o => G.food[o] <= 0;
  function hunger(o) {                                          // в конце своего хода
    for (const k in G.cd[o]) if (G.cd[o][k] > 0) G.cd[o][k]--;
    if (++G.hn[o] % RULES().hungerEvery === 0) G.food[o] = Math.max(0, G.food[o] - 1);
    if (hungry(o) && ++G.starve[o] % RULES().desertEvery === 0) { const pawns = G.b.map((p, i) => p && p.o === o && p.t === 'P' ? i : -1).filter(i => i >= 0); if (pawns.length) { G.b[pick(pawns)] = null; say('🍗 ' + SIDE[o].name + ': голодная пешка сбежала'); } }
  }

  /* ---------- боты ---------- */
  function evalFor(b, o) {
    let v = 0;
    b.forEach((p, i) => { if (!p) return; const [r, c] = rc(i), m = (G.n - 1) / 2; let s = VAL[p.t] + (p.t === 'K' ? 0 : (m - Math.max(Math.abs(r - m), Math.abs(c - m))) * .04); if (p.t === 'P') s += (p.o === 0 ? G.n - 2 - r : p.o === 2 ? r - 1 : p.o === 1 ? c - 1 : 12 - c) * .05; v += ally(p.o, o) ? s : -s / (G.n === 8 ? 1 : 2.5); });
    return v;
  }
  function search(b, o, depth, alpha, beta) {                    // только для дуэли 8×8
    if (!depth) return evalFor(b, o);
    const mv = [];
    b.forEach((p, i) => { if (p && p.o === o) for (const to of pseudo(b, i)) mv.push([i, to, b[to] ? VAL[b[to].t] * 10 - VAL[p.t] : 0]); });
    mv.sort((a, z) => z[2] - a[2]);
    for (const [f, t] of mv) {
      if (b[t] && b[t].t === 'K') return 1000 + depth;
      const v = -search(after(b, f, t), 2 - o, depth - 1, -beta, -alpha);
      if (v > alpha) { alpha = v; if (alpha >= beta) break; }
    }
    return alpha;
  }
  function bot() {
    const o = G.turn;
    if (!isHuman(o)) {
      if (G.food[o] <= 5) { const id = ['chicken', 'meat', 'mushroom', 'potato'].find(k => G.inv[o][k] || G.money[o] >= ITEMS()[k].price); if (id && (G.inv[o][id] || buySupply(id, o))) eat(id, o); }
      if (G.season === 'winter' && isNight() && Math.random() < .3 && (G.inv[o].lamp || buySupply('lamp', o))) { const spots = itemTargets('lamp', o); if (spots.length) useItem('lamp', o, pick(spots)); }
      if (!G.bought && G.money[o] >= 9 && Math.random() < .5) buy('pawn');
      if (Math.random() < RULES().botRedeem) for (const t of ['Q', 'R', 'B', 'N']) if (G.lost[o].includes(t) && G.cry[o] >= RULES().redeem[t]) { const spots = homeSpots(o, t); if (spots.length) return redeem(t, pick(spots)); }
    }
    if (!isHuman(o) && SK.bot(o)) return;
    const list = allLegal(o); if (!list.length) return ready();
    let best = null, bs = -1e9;
    const enemies = G.seats.filter(e => G.alive[e] && !ally(e, o));
    for (const [f, t] of list) {
      const p = G.b[f], cap = G.b[t], nb = after(G.b, f, t); let v;
      if (G.n === 8) v = -search(nb, 2 - o, 2, -1e9, 1e9) + Math.random() * .25;
      else {
        v = Math.random() * .8 + (cap ? VAL[cap.t] * 10 : 0);
        if (threatened(nb, t, o)) v -= VAL[p.t === 'K' ? 'Q' : p.t] * 8;
        if (p.t !== 'K' && threatened(G.b, f, o)) v += VAL[p.t] * 6;
        for (const e of enemies) if (inCheck(nb, e)) v += 3;
        const k = kingAt(G.b, enemies[0]);
        if (k >= 0 && p.t !== 'K') { const [y, x] = rc(k), d = i => { const [r, c] = rc(i); return Math.max(Math.abs(r - y), Math.abs(c - x)); }; v += (d(f) - d(t)) * .7; }
        if (p.t === 'P') v += .4; if (p.t === 'K') v -= 1.5;
      }
      if (G.bees.includes(t)) v -= 2; if (G.puddles.includes(t) && !p.boots && canDrown(p)) v -= VAL[p.t] * 8; if (G.puddles.includes(f) && canDrown(p)) v += 4;
      if (G.season === 'winter' && isNight() && warm(t) && !warm(f)) v += .6; if (G.piles.includes(t)) v += .5; if (G.coins.includes(t)) v += 1; if (G.crystals.includes(t)) v += 1.4;
      if (G.last && G.prev && G.prev[o] && G.prev[o][0] === t && G.prev[o][1] === f) v -= .6;
      if (v > bs) { bs = v; best = [f, t]; }
    }
    (G.prev = G.prev || {})[o] = best; move(...best);
  }

  function botHand() {                                          // бот исполняет приказ… обычно
    const m = G.order && G.order.mv, o = G.turn;
    G.phase = 'move';
    if (m && m[0] != null && G.b[m[0]] && G.b[m[0]].o === o && Math.random() < OBEY) {
      const list = legalFrom(m[0]);
      if (list.includes(m[1])) return move(m[0], m[1]);
      if (list.length && m[1] != null) {                        // так нельзя — идёт настолько близко, насколько может
        const [y, x] = rc(m[1]), d = i => { const [r, c] = rc(i); return Math.hypot(r - y, c - x); };
        return move(m[0], list.slice().sort((p, q) => d(p) - d(q))[0]);
      }
    }
    bot();
  }

  /* ---------- магазин: только для короля ---------- */
  const king = () => G && local() && !G.over && !G.pass && isHuman(G.turn) && (G.phase === 'king' || !G.duo[G.turn]);
  const homeFree = (o, rows) => G.b.map((q, i) => i).filter(i => {
    const [r, c] = rc(i); if (G.b[i] || !valid(r, c)) return false;
    if (G.n === 8) return rows.includes(o === 0 ? 7 - r : r);
    const d = o === 0 ? 13 - r : o === 2 ? r : o === 1 ? c : 13 - c, along = o % 2 ? r : c; return rows.includes(d) && along >= 3 && along <= 10;
  });
  function buy(what, sq) {
    const o = G.turn; if (G.bought || hungry(o) || G.money[o] < PRICE[what]) return false;
    if (what === 'pawn') { const f = homeFree(o, [1]).length ? homeFree(o, [1]) : homeFree(o, [2]); if (!f.length) return false; G.b[pick(f)] = mk(o, 'P'); say('🪖 ' + SIDE[o].name + ': пришёл новобранец'); }
    else if (what === 'shield') { if (!G.b[sq] || G.b[sq].o !== o || G.b[sq].t === 'K') return false; G.b[sq].shield = 1; say('🛡 ' + SIDE[o].name + ': щит на ' + name(sq)); }
    else if (what === 'bolt') { const p = G.b[sq]; if (!p || p.o === o || p.t !== 'P' || p.shield) return false; const nb = G.b.slice(); nb[sq] = null; if (inCheck(nb, p.o)) return false; G.b[sq] = null; say('⚡ ' + SIDE[o].name + ': молния сожгла пешку на ' + name(sq)); }
    else return false;
    G.money[o] -= PRICE[what]; G.bought = true; return true;
  }
  /* выкуп своей съеденной фигуры за кристаллы: встаёт у своего дома и тратит ход — как в обычной игре */
  function homeSpots(o, t) {
    const set = new Set(), back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'], n = G.n;
    for (let k = 0; k < 8; k++) {
      if (back[n === 14 && o > 1 ? 7 - k : k] !== t) continue;
      const home = n === 8 ? at(o === 0 ? 7 : 0, k) : o === 0 ? at(13, 3 + k) : o === 2 ? at(0, 3 + k) : o === 1 ? at(3 + k, 0) : at(3 + k, 13), [r, c] = rc(home);
      for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (valid(y, x) && !G.b[at(y, x)]) set.add(at(y, x));
    }
    if (!set.size) for (const i of homeFree(o, [1]).concat(homeFree(o, [2]))) set.add(i);   // у дома всё занято
    return [...set].filter(i => { const nb = G.b.slice(); nb[i] = mk(o, t); return !inCheck(nb, o); });
  }
  function redeem(t, i) {
    const o = G.turn, k = G.lost[o].indexOf(t), cost = RULES().redeem[t];
    if (k < 0 || G.cry[o] < cost || hungry(o) || !homeSpots(o, t).includes(i)) return false;
    G.cry[o] -= cost; G.lost[o].splice(k, 1); G.b[i] = mk(o, t, true); collect(i, o);
    G.ep = null; G.last = [i]; G.anim = null; G.order = null; G.sel = -1; G.targets = []; G.shop = false; G.pending = true; G.quiet = 0;
    say('⚰ ' + SIDE[o].name + ': выкуплен(а) ' + PNAME[t] + (isNight() && !lit(i) ? ' (где-то в темноте)' : ' на ' + name(i))); toast('⚰ Фигура вернулась в строй');
    finish(o); return true;
  }
  function shopHtml() {
    const o = G.turn, can = w => !G.bought && !hungry(o) && G.money[o] >= PRICE[w];
    const supplies = '<h4>Припасы</h4>' + Object.entries(ITEMS()).filter(([, it]) => !it.loot).map(([id, it]) => '<button class="frow" data-p="get:' + id + '"' + (G.money[o] < it.price || (it.tool && G.inv[o][id]) ? ' disabled' : '') + '><img alt="" src="png/shop/' + it.ic + '.png"><span><b>' + it.name + '</b><small>' + it.note + (G.inv[o][id] && !it.tool ? ' · есть ' + G.inv[o][id] : '') + '</small></span><em>' + (it.tool && G.inv[o][id] ? 'есть' : it.price + ' <img class="ic" alt="" src="png/money.png">') + '</em></button>').join('');
    const row = (w, ic, title, note) => '<button class="frow" data-p="buy:' + w + '"' + (can(w) ? '' : ' disabled') + '>' + ic + '<span><b>' + title + '</b><small>' + note + '</small></span><em>' + PRICE[w] + ' <img class="ic" alt="" src="png/money.png"></em></button>';
    const img = f => '<img alt="" src="png/' + f + '.png">';
    return '<div><button class="pclose" data-p="close" aria-label="Закрыть">✕</button><h3>Королевская лавка</h3><p>У тебя ' + G.money[o] + ' <img class="ic" alt="" src="png/money.png"> и ' + G.cry[o] + ' ' + CRY + '. Покупки ход не тратят, выкуп — тратит.' + (hungry(o) ? ' <b>Король голоден: войска не слушают.</b>' : '') + '</p>' + supplies + '<h4>Войска (одно за ход)' + (G.bought ? ' — уже взято' : '') + '</h4>' +
      row('pawn', img(SIDE[o].sp + 'P'), 'Новобранец', 'пешка на второй линии') + row('shield', '<i>🛡</i>', 'Щит', 'свою фигуру нельзя съесть один круг') + row('bolt', '<i>⚡</i>', 'Молния', 'сжечь вражескую пешку') +
      '<h4><img class="ic" alt="" src="png/wings.png"> Выкуп своих павших — за кристаллы</h4>' + (G.lost[o].length ? ['Q', 'R', 'B', 'N'].filter(t => G.lost[o].includes(t)).map(t => { const cost = RULES().redeem[t], k = G.lost[o].filter(x => x === t).length; return '<button class="frow" data-p="red:' + t + '"' + (G.cry[o] < cost || hungry(o) ? ' disabled' : '') + '>' + img(SIDE[o].sp + t) + '<span><b>' + PNAME[t] + (k > 1 ? ' ×' + k : '') + '</b><small>встанет у дома · тратит ход</small></span><em>' + cost + ' ' + CRY + '</em></button>'; }).join('') : '<p>Пока никого не забрали. Кристаллы падают ночью — встань на клетку, чтобы подобрать.</p>') +
      SK.shopHtml(o) + '</div>';
  }
  /* приказ короля: рука увидит его, но ходить может как угодно */
  function order(text, mv) {
    const o = G.turn; G.order = { text, mv }; G.sel = -1; G.targets = []; G.aim = null; G.shop = false;
    say('👑 ' + SIDE[o].name + (isNight() ? ': приказ отдан' : ': приказ «' + text + '»'));
    if (G.duo[o] === 'two') { G.phase = 'hand'; guard = Pause.now(); handEye(); banner(); } else { G.phase = 'bot'; }
    $('#pinput').value = ''; hud(); schedule();
  }

  /* ---------- муха: 20 килограммов, мешает королю, пока не лопнет ---------- */
  const flyBlock = () => G && G.fly && (G.phase === 'king' || !G.duo[G.turn]) ? (toast('🪰 Сначала прогони муху! Жми по ней.'), true) : false;
  function spawnFly(o) {
    if (G.fly || G.phase === 'hand' || G.ply < 4 || G.ply < G.flyAt || Math.random() > .22) return;
    G.fly = { o, hp: 8 }; G.flyAt = G.ply + 10; say('🪰 Прилетела 20-килограммовая муха!');
  }
  const FLY = '<svg viewBox="0 0 120 100"><g class="wl"><ellipse cx="34" cy="30" rx="32" ry="17" transform="rotate(25 34 30)" fill="#cfe6ff" opacity=".75" stroke="#567" stroke-width="2"/></g><g class="wr"><ellipse cx="86" cy="30" rx="32" ry="17" transform="rotate(-25 86 30)" fill="#cfe6ff" opacity=".75" stroke="#567" stroke-width="2"/></g>' +
    '<g stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"><path d="M42 62 L18 66 L12 80M44 72 L28 84 L28 96M76 72 L92 84 L92 96M78 62 L102 66 L108 80"/></g><ellipse cx="60" cy="64" rx="25" ry="29" fill="#2b3128"/><path d="M38 60h44M39 72h42M45 83h30" stroke="#6b7a52" stroke-width="4"/><circle cx="60" cy="33" r="17" fill="#1d211b"/><circle cx="49" cy="29" r="10" fill="#c3261f"/><circle cx="71" cy="29" r="10" fill="#c3261f"/><circle cx="46" cy="26" r="3" fill="#fff"/><circle cx="68" cy="26" r="3" fill="#fff"/></svg>';
  let flyEl = null, flyTimer = 0;
  function flyMove() {
    if (!flyEl) return;
    flyEl.style.left = 6 + Math.random() * Math.max(10, window.innerWidth - 140) + 'px';
    flyEl.style.top = 70 + Math.random() * Math.max(10, window.innerHeight - 250) + 'px';
    flyTimer = setTimeout(flyMove, 750);
  }
  function flyHide() { clearTimeout(flyTimer); if (flyEl) flyEl.remove(); flyEl = null; }
  function flyShow() {
    const on = G && local() && G.fly && !G.over && G.turn === G.fly.o && G.phase !== 'hand' && !root.classList.contains('hidden');
    if (!on) return flyHide();
    if (flyEl) return;
    flyEl = document.createElement('div'); flyEl.className = 'pfly'; flyEl.innerHTML = FLY + '<b>20 КГ</b><u><i></i></u>';
    flyEl.style.left = '-130px'; flyEl.style.top = '40%';
    root.appendChild(flyEl);
    flyEl.querySelector('i').style.width = G.fly.hp / 8 * 100 + '%';
    flyEl.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!G.fly) return;
      G.fly.hp--; VFX.hitSound(.6 + (8 - G.fly.hp) * .1); guard = Pause.now();
      const svg = flyEl.querySelector('svg'), k = 1 + (8 - G.fly.hp) * .06;   // раздувается перед тем, как лопнуть
      svg.style.transform = 'scale(' + k + ')'; VFX.shake(svg.parentNode, 9, 220);
      flyEl.querySelector('i').style.width = G.fly.hp / 8 * 100 + '%';
      if (G.fly.hp > 0) { clearTimeout(flyTimer); return flyMove(); }
      const box = flyEl.getBoundingClientRect(), splat = document.createElement('div');
      splat.className = 'psplat'; splat.style.left = box.left + box.width / 2 + 'px'; splat.style.top = box.top + box.height / 2 + 'px'; splat.textContent = 'ЛОПНУЛА!';
      root.appendChild(splat); setTimeout(() => splat.remove(), 900);
      G.fly = null; flyHide(); say('💥 Муха лопнула'); hud(); runPre();
    });
    requestAnimationFrame(flyMove);
  }

  /* ---------- доска для приказа: нажать или перетащить; в чужой ход — премув ---------- */
  let bsel = -1, btg = [], drag = null, guard = -1000;           // guard: тот же тап не должен нажать кнопку на новом экране
  const canPre = () => G && !net && !G.over && !G.pass && G.humans.length === 1 && isHuman(G.viewer) && G.alive[G.viewer] && (G.turn !== G.viewer || G.pending);
  function preTargets(i) {                                      // куда фигура в принципе может пойти (позиция ещё изменится)
    const p = G.b[i], solo = Array(G.b.length).fill(null); solo[i] = p;
    const set = new Set(pseudo(solo, i)); if (p.t === 'P') for (const t of pseudo(solo, i, true)) set.add(t);
    if (p.t === 'K' && G.n === 8 && !p.moved) for (const d of [-2, 2]) set.add(i + d);
    return [...set];
  }
  const anyMove = () => myTurn() && G.phase === 'king';            // приказ может быть каким угодно
  const boardTargets = i => myTurn() ? legalFrom(i) : preTargets(i);
  function openUse(id) { const cells = itemTargets(id, G.turn); if (!cells.length) return toast(id === 'rake' ? 'Рядом нет куч листьев.' : 'Некуда применить.'); G.use = { id, cells }; G.board = true; G.shop = false; G.sel = -1; G.targets = []; bsel = -1; btg = []; hud(); }
  const mineAt = i => i >= 0 && G.b[i] && G.b[i].o === (myTurn() ? G.turn : G.viewer);
  function openBoard() {
    if (!myTurn() && !canPre()) return toast('Подожди своего хода.');
    G.board = true; G.shop = false; G.aim = null; G.aimAb = null; G.sel = -1; G.targets = []; bsel = -1; btg = []; hud();
  }
  function closeBoard() { stopDrag(); if (G) { G.board = false; G.use = null; } $('#pboard').classList.add('hidden'); }
  function renderBoard() {
    const box = $('#pboard');
    if (!G.board || G.pass || G.over || (!myTurn() && !canPre())) { stopDrag(); box.classList.add('hidden'); return; }
    if (drag) return;                                           // не перерисовываем из-под пальца
    box.classList.remove('hidden');
    if (bsel >= 0 && !mineAt(bsel)) { bsel = -1; }
    btg = G.use ? G.use.cells : bsel >= 0 ? boardTargets(bsel) : [];
    const night = isNight();
    const me = G.viewer, view = i => { let [r, c] = rc(i); for (let k = 0; k < me; k++) [r, c] = [G.n - 1 - c, r]; return [r, c]; };
    let h = '';
    for (let i = 0; i < G.b.length; i++) {
      const [r, c] = rc(i); if (!valid(r, c)) continue;
      const [vr, vc] = view(i), q = hidden(i) ? null : G.b[i];
      let cls = 'bc ' + ((r + c) % 2 ? 'd' : 'l');
      if (G.last && G.last.includes(i) && lit(i)) cls += ' last';
      if (night && !lit(i)) cls += ' dk';
      if (G.pre && (G.pre.from === i || G.pre.to === i)) cls += ' pre';
      if (i === bsel || (G.use && G.use.mark === i)) cls += ' sel';
      const om = showOrder(); if (om && om[0] === i) cls += ' ofrom'; if (om && om[1] === i) cls += ' oto'; if (btg.includes(i)) cls += ' tg'; if (!G.use && mineAt(i)) cls += ' own';
      h += '<div class="' + cls + '" data-b="' + i + '" style="grid-row:' + (vr + 1) + ';grid-column:' + (vc + 1) + '">' +
        (G.coins.includes(i) && !q ? '<img class="bco" alt="" src="png/money.png">' : '') +
        (G.crystals.includes(i) && !q ? '<img class="bco bcry" alt="" src="png/shard.png">' : '') +
        (G.puddles.includes(i) ? '<i class="pud"></i>' : '') + (G.piles.includes(i) && !q ? '<img class="bpl" alt="" src="png/leafpile.png">' : '') +
        (G.lamps.includes(i) ? '<img class="bpl" alt="" src="png/shop/lamp.png">' : '') + (G.bees.includes(i) ? '<span class="bbee">🐝</span>' : '') +
        (q ? '<img class="bpc" alt="" draggable="false" src="png/' + SIDE[q.o].sp + q.t + '.png">' : '') +
        (q && q.candle ? '<span class="bcd">🕯</span>' : '') + (q && q.boots ? '<img class="bbt" alt="" src="png/shop/boots.png">' : '') +
        (q && q.t !== 'K' && q.hp < RULES().hp[q.t] ? '<u><i style="width:' + q.hp / RULES().hp[q.t] * 100 + '%"></i></u>' : '') + '<small>' + name(i) + '</small></div>';
    }
    const live = myTurn();
    $('#pbtitle').textContent = G.use ? (G.use.skill ? SK.title() : (G.use.red ? 'Выкуп: ' + PNAME[G.use.red] : ITEMS()[G.use.id].name) + ': выбери клетку') : !live ? '⏳ Премув: сработает в твой ход' : G.phase === 'king' ? '📜 Приказывай — можно и невозможное' : '♟ Сделай ход';
    const grid = $('#pgrid'); grid.style.setProperty('--n', G.n); grid.innerHTML = h;
    $('#pbcancel').classList.toggle('hidden', !G.pre);
  }
  function choose(from, to) {
    guard = Pause.now();
    bsel = -1; btg = [];
    if (myTurn()) {
      if (flyBlock()) return closeBoard();
      if (from === to || (!anyMove() && !legalFrom(from).includes(to))) return;
      closeBoard();
      if (G.phase === 'king') return order(PNAME[G.b[from].t] + ' ' + name(from) + ' → ' + name(to), [from, to]);
      return move(from, to);
    }
    if (!canPre()) return;
    G.pre = { from, to, o: G.viewer }; closeBoard(); toast('⏳ Премув: ' + name(from) + ' → ' + name(to)); hud();
  }
  function runPre() {                                           // наступил твой ход — выполняем заготовленное
    const pre = G.pre; if (!pre || pre.o !== G.turn || !isHuman(G.turn) || G.fly) return;
    G.pre = null;
    if (!G.b[pre.from] || G.b[pre.from].o !== G.turn || !legalFrom(pre.from).includes(pre.to)) { toast('Премув отменён: так уже нельзя.'); return hud(); }
    G.pass = false; closeBoard();
    if (G.phase === 'king') order(PNAME[G.b[pre.from].t] + ' ' + name(pre.from) + ' → ' + name(pre.to), [pre.from, pre.to]); else move(pre.from, pre.to);
  }
  function stopDrag() { if (!drag) return; if (drag.ghost) drag.ghost.remove(); if (drag.img) drag.img.style.opacity = ''; drag = null; }
  function bindBoard() {
    const grid = $('#pgrid');
    const cellAt = (x, y) => { const e = document.elementFromPoint(x, y), c = e && e.closest('#pgrid .bc'); return c ? +c.dataset.b : -1; };
    const mark = () => { for (const c of grid.querySelectorAll('.bc')) { const i = +c.dataset.b; c.classList.toggle('sel', i === bsel); c.classList.toggle('tg', btg.includes(i)); } };
    grid.addEventListener('pointerdown', e => {
      const c = e.target.closest('.bc'); stopDrag(); if (!c || !G || e.button > 0) return;
      const i = +c.dataset.b, own = !G.use && mineAt(i);
      drag = { i, x: e.clientX, y: e.clientY, own, was: bsel === i, moved: false, img: own ? c.querySelector('.bpc') : null, w: c.offsetWidth };
      if (own) { bsel = i; btg = boardTargets(i); if (G.phase === 'hand' && myTurn()) { setEye(i); } mark(); }
    });
    window.addEventListener('pointermove', e => {
      if (!drag || !drag.own) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      if (!drag.ghost && drag.img) { const g = drag.ghost = document.createElement('img'); g.src = drag.img.src; g.className = 'fghost'; g.style.width = g.style.height = drag.w * 1.6 + 'px'; document.body.appendChild(g); drag.img.style.opacity = '.3'; }
      if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY - (e.pointerType === 'touch' ? drag.w : 0) + 'px'; }
    });
    window.addEventListener('pointerup', e => {
      if (!drag) return;
      const d = drag, to = cellAt(e.clientX, e.clientY); stopDrag();
      if (!G || !G.board) return;
      if (G.use) { if (to === d.i && G.use.cells.includes(to) && myTurn()) { const u = G.use; guard = Pause.now(); if (!u.skill) closeBoard(); if (u.skill) SK.pick(to); else if (u.red) redeem(u.red, to); else { useItem(u.id, G.turn, to); hud(); } } return; }
      if (!d.own) { if (to === d.i && bsel >= 0 && (btg.includes(to) || anyMove())) choose(bsel, to); else { bsel = -1; renderBoard(); } return; }
      if (d.moved && to !== d.i) { if (btg.includes(to) || (to >= 0 && anyMove())) choose(d.i, to); else renderBoard(); return; }
      if (d.was) { bsel = -1; btg = []; mark(); }
    });
    window.addEventListener('pointercancel', stopDrag);
  }

  /* ---------- команды словами ---------- */
  const PIECE_WORDS = [['P', /пешк|пішак|пішк|pawn/], ['N', /кон[ьяюе]|лошад|кін[ьь]|коня|knight|horse/], ['B', /слон|офицер|офіцер|bishop/], ['R', /лад[ьи]|тур[ауи]|rook/], ['Q', /ферз|королев|королів|queen/], ['K', /корол(ь|я|ю|ем|ем)(?![а-яіїє])|(^| )я( |$)|king/]];
  const LETTER = { 'эйч': 'h', 'аш': 'h', 'ха': 'h', 'эф': 'f', 'джи': 'g', 'же': 'g', 'жэ': 'g', 'гэ': 'g', 'дэ': 'd', 'де': 'd', 'ди': 'd', 'цэ': 'c', 'це': 'c', 'си': 'c', 'бэ': 'b', 'бе': 'b', 'би': 'b', 'эй': 'a', 'эль': 'l', 'эм': 'm', 'эн': 'n', 'джей': 'j', 'кей': 'k', 'ай': 'i', 'а': 'a', 'б': 'b', 'ц': 'c', 'с': 'c', 'д': 'd', 'е': 'e', 'э': 'e', 'ф': 'f', 'г': 'g', 'ж': 'g', 'х': 'h', 'и': 'i', 'й': 'j', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n' };
  const NUM = { 'один': 1, 'чотири': 4, 'п’ять': 5, "п'ять": 5, 'шість': 6, 'сім': 7, 'вісім': 8, 'дев’ять': 9, "дев'ять": 9, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'один': 1, 'раз': 1, 'два': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'одиннадцать': 11, 'двенадцать': 12, 'тринадцать': 13, 'четырнадцать': 14 };
  function parse(text) {
    let t = ' ' + String(text).toLowerCase().replace(/ё/g, 'е').replace(/[.,!?—–\-→:x×]+/g, ' ') + ' ';
    if (/рокиров|castl|0 0|o o/.test(t)) return { castle: /длинн|довг|long|0 0 0|o o o/.test(t) ? 2 : 6 };
    let piece = null;
    for (const [k, re] of PIECE_WORDS) if (re.test(t)) { piece = k; t = t.replace(re, ' '); break; }
    const words = t.split(/\s+/).filter(Boolean).map(w => NUM[w] != null ? String(NUM[w]) : LETTER[w] || w);
    const squares = (words.join(' ').match(/(?<![a-zа-я])[a-n] ?(1[0-4]|[1-9])(?!\d)/g) || []).map(s => s.replace(' ', ''));
    return { piece, squares };
  }
  function intent(q, o) {                                       // [откуда, куда] из слов короля; чего не понял — null
    const idx = t => { const c = 'abcdefghijklmn'.indexOf(t[0]), r = G.n - +t.slice(1); return valid(r, c) ? at(r, c) : null; };
    if (q.castle) { const k = kingAt(G.b, o), [r] = rc(k); return [k, at(r, q.castle)]; }
    const sq = q.squares.map(idx);
    if (sq.length > 1) return [sq[0], sq[1]];
    const to = sq.length ? sq[0] : null;
    let list = G.b.map((p, i) => p && p.o === o && (!q.piece || p.t === q.piece) ? i : -1).filter(i => i >= 0);
    if (to != null) {
      const legal = list.filter(i => legalFrom(i).includes(to)), pawns = list.filter(i => G.b[i].t === 'P');
      if (legal.length) list = legal; else if (!q.piece && pawns.length) list = pawns;
      const [y, x] = rc(to), d = i => { const [r, c] = rc(i); return Math.abs(c - x) * 10 + Math.abs(r - y); };
      list.sort((a, b) => d(a) - d(b));
    } else if (!q.piece) return null;
    return list.length ? [list[0], to] : [null, to];
  }
  function command(text) {
    if (!myTurn()) return toast('Подожди своего хода.');
    if (flyBlock()) return;
    const q = parse(text), o = G.turn, asKing = G.phase === 'king';
    let list = allLegal(o), err = '';
    if (q.castle) { const k = kingAt(G.b, o), [r] = rc(k); list = list.filter(([f, t]) => f === k && t === at(r, q.castle) && Math.abs(rc(f)[1] - q.castle) === 2); }
    else {
      const idx = s => { const c = 'abcdefghijklmn'.indexOf(s[0]), r = G.n - +s.slice(1); return valid(r, c) ? at(r, c) : -1; };
      const sq = q.squares.map(idx);
      if (!sq.length) err = 'Не понял. Скажи, например: «конь f3» или «e2 e4».';
      else if (sq.length > 1) list = list.filter(([f, t]) => f === sq[0] && t === sq[1]);
      else {
        list = list.filter(([, t]) => t === sq[0]);
        if (q.piece) list = list.filter(([f]) => G.b[f].t === q.piece);
        else if (list.some(([f]) => G.b[f].t === 'P')) list = list.filter(([f]) => G.b[f].t === 'P');
      }
    }
    if (!err && !list.length) err = 'Так ходить нельзя.';
    if (!err && list.length > 1) err = 'Так могут несколько: ' + list.map(([f]) => PNAME[G.b[f].t] + ' ' + name(f)).join(', ') + '. Назови обе клетки.';
    if (asKing) { const t = String(text).trim().replace(/[<>&]/g, ''); return t ? order(t, err ? intent(q, o) : list[0]) : toast('Напиши приказ или нажми «Сказал вслух».'); }   // королю можно приказать что угодно, даже невозможное
    if (err) return toast(err);
    $('#pinput').value = ''; move(...list[0]);
  }
  function voice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast('Этот браузер не умеет распознавать голос. Напиши ход текстом.');
    try {
      if (rec) rec.abort();
      rec = new SR(); rec.lang = { uk: 'uk-UA', en: 'en-GB' }[LANG] || 'ru-RU'; rec.maxAlternatives = 1;
      rec.onresult = e => { const t = e.results[0][0].transcript; $('#pinput').value = t; command(t); };
      rec.onerror = () => toast('Микрофон тут недоступен. Напиши ход текстом.');
      rec.onend = () => $('#pmic').classList.remove('on');
      rec.start(); $('#pmic').classList.add('on'); toast('🎤 Говори ход…');
    } catch (e) { toast('Микрофон тут недоступен. Напиши ход текстом.'); }
  }

  /* ---------- 3D ---------- */
  const EYE = { P: .85, N: 1.1, B: 1.3, R: 1.2, Q: 1.48, K: 1.6 }, NEAR = .15;   // высота глаз зависит от роста фигуры
  let eye = EYE.K;
  const view = () => { const f = W * .6; return { f, cx: W / 2, hz: H * (.34 + G.pitch) }; };
  function toCam(x, z) {                                        // координаты доски → вправо / вперёд
    const dx = x - G.cam.x, dz = z - G.cam.z, s = Math.sin(G.yaw), c = Math.cos(G.yaw);
    return { X: dx * c + dz * s, Z: dx * s - dz * c };
  }
  const project = (p, y, v) => ({ x: v.cx + v.f * p.X / p.Z, y: v.hz + v.f * (eye - y) / p.Z });
  function clip(poly) {                                         // отрезаем всё, что за спиной
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a.Z >= NEAR) out.push(a);
      if ((a.Z >= NEAR) !== (b.Z >= NEAR)) { const k = (NEAR - a.Z) / (b.Z - a.Z); out.push({ X: a.X + (b.X - a.X) * k, Z: NEAR }); }
    }
    return out;
  }
  let hits = [];
  const FLOOR = { autumn: ['#d9801c', '#3a2112'], winter: ['#b9dcf2', '#27455f'], spring: ['#f3a6c8', '#33572f'], summer: ['#f4c430', '#2f5a1e'] };
  const leaf = new Image(), lampImg = new Image(), bootImg = new Image(); leaf.src = 'png/leafpile.png'; lampImg.src = 'png/shop/lamp.png'; bootImg.src = 'png/shop/boots.png';
  const dim = document.createElement('canvas');
  function sources() {                                          // что светит: лампы и свечи своих фигур
    return G.lamps.map(i => { const [r, c] = rc(i); return { x: c + .5, z: r + .5, a: .8, b: 2.3 }; }).concat(candles().map(i => { const [r, c] = rc(i); return { x: c + .5, z: r + .5, a: .55, b: 2.0 }; }));
  }
  function glowAt(x, z, src) {
    let L = 0;
    for (const s of src) { const d = Math.hypot(x - s.x, z - s.z); if (d >= s.b) continue; const t = d <= s.a ? 1 : (s.b - d) / (s.b - s.a); L = Math.max(L, t * t * (3 - 2 * t)); }
    return L;
  }
  function darkness(v, src, now) {                              // тьма на полу с круглыми тёплыми пятнами света, с учётом перспективы
    const q = 3, hz = Math.max(0, v.hz), w = Math.ceil(W / q), h = Math.ceil((H - hz) / q);
    if (w < 1 || h < 1) return;
    if (dim.width !== w || dim.height !== h) { dim.width = w; dim.height = h; }
    const g = dim.getContext('2d'), img = g.createImageData(w, h), d = img.data, s = Math.sin(G.yaw), c = Math.cos(G.yaw);
    const flick = .94 + .04 * Math.sin(now / 130) + .025 * Math.sin(now / 47);
    for (let py = 0, n = 0; py < h; py++) {
      const Z = v.f * eye / Math.max(1, hz + (py + .5) * q - v.hz);
      for (let px = 0; px < w; px++, n += 4) {
        const X = ((px + .5) * q - v.cx) * Z / v.f, L = glowAt(G.cam.x + X * c + Z * s, G.cam.z + X * s - Z * c, src) * flick;
        d[n] = 3 + 252 * L; d[n + 1] = 6 + 134 * L; d[n + 2] = 22 + 14 * L; d[n + 3] = 255 * (.9 * (1 - L) + .17 * L);
      }
    }
    g.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(dim, 0, hz, w * q, h * q);
  }
  function draw() {
    raf = 0; if (!G || root.classList.contains('hidden')) return;
    const k = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    W = w; H = h; ctx.setTransform(k, 0, 0, k, 0, 0);
    const v = view(), now = Pause.now(), me = G.viewer;
    const self = G.b[eyeSq()]; eye += ((EYE[self && self.t] || EYE.K) - eye) * .12;
    const target = camPos(); G.cam.x += (target.x - G.cam.x) * .12; G.cam.z += (target.z - G.cam.z) * .12;
    const night = isNight(), src = night ? sources() : [];
    let g = ctx.createLinearGradient(0, 0, 0, Math.max(1, v.hz)); g.addColorStop(0, night ? '#02030a' : '#4f86c6'); g.addColorStop(1, night ? '#111a38' : '#cfe3f5'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, v.hz, 0, H); g.addColorStop(0, night ? '#05060d' : '#2c2418'); g.addColorStop(1, night ? '#020206' : '#120d08'); ctx.fillStyle = g; ctx.fillRect(0, v.hz, W, H - v.hz);
    if (night) { ctx.fillStyle = '#fff'; for (let n = 0; n < 40; n++) { const x = ((n * 97.3 - G.yaw * 160) % W + W) % W, y = (n * 53.7) % Math.max(1, v.hz - 6); ctx.globalAlpha = .35 + .35 * Math.sin(now / 500 + n); ctx.fillRect(x, y, 1.6, 1.6); } ctx.globalAlpha = 1; }
    const cells = [];
    for (let i = 0; i < G.b.length; i++) {
      const [r, c] = rc(i); if (!valid(r, c)) continue;
      const poly = clip([[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]].map(([x, z]) => toCam(x, z)));
      if (poly.length > 2) cells.push({ i, r, c, poly, mid: toCam(c + .5, r + .5) });
    }
    cells.sort((a, b) => b.mid.Z - a.mid.Z);
    const shown = G.sel >= 0 ? G.targets : [];
    for (const q of cells) {
      ctx.beginPath(); q.poly.forEach((p, n) => { const s = project(p, 0, v); n ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath();
      ctx.fillStyle = FLOOR[G.season][(q.r + q.c) % 2]; ctx.fill();
      const paint = col => { ctx.fillStyle = col; ctx.fill(); };
      if (G.last && G.last.includes(q.i) && lit(q.i)) paint('rgba(255,225,60,.45)');
      if (q.i === G.sel) paint('rgba(61,242,122,.6)');
      if (shown.includes(q.i)) paint('rgba(61,242,122,.45)');
      if (G.b[q.i] && G.b[q.i].t === 'K' && lit(q.i) && inCheck(G.b, G.b[q.i].o)) paint('rgba(230,40,30,.65)');
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.stroke();
      if (q.mid.Z > .7 && q.mid.Z < 9) {                        // названия клеток прямо на полу
        const s = project(q.mid, 0, v), size = Math.min(22, v.f * .16 / q.mid.Z);
        if (size > 6) { ctx.font = '800 ' + size + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = (q.r + q.c) % 2 ? 'rgba(255,255,255,.6)' : 'rgba(60,35,10,.65)'; ctx.fillText(name(q.i), s.x, s.y); }
      }
    }
    for (const i of G.puddles) {                                 // лужи лежат на полу
      const [r, c] = rc(i), poly = clip(Array.from({ length: 16 }, (_, k) => { const a = k / 16 * 6.283, rr = .4 + .05 * Math.sin(a * 3 + i); return toCam(c + .5 + Math.cos(a) * rr, r + .5 + Math.sin(a) * rr); }));
      if (poly.length < 3) continue;
      ctx.beginPath(); poly.forEach((p, n) => { const s = project(p, 0, v); n ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.fillStyle = 'rgba(80,150,225,.75)'; ctx.fill(); ctx.strokeStyle = 'rgba(220,240,255,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (night) darkness(v, src, now);
    orderFloor(v, now);
    if (night && shown.length) for (const q of cells) if (shown.includes(q.i)) { const s = project(q.mid, 0, v); if (q.mid.Z > .3) { ctx.fillStyle = 'rgba(61,242,122,.8)'; ctx.beginPath(); ctx.arc(s.x, s.y, Math.min(9, v.f * .08 / q.mid.Z), 0, 7); ctx.fill(); } }
    hits = [];
    const list = [];
    for (const [kind, arr] of [['pile', G.piles], ['lamp', G.lamps], ['bee', G.bees]]) for (const i of arr) { const [r, c] = rc(i), m = toCam(c + .5, r + .5); if (m.Z > .35) list.push({ i, kind, m, x: c + .5, z: r + .5 }); }
    for (let i = 0; i < G.b.length; i++) {
      const p = G.b[i]; if (!p || i === eyeSq()) continue;                       // это ты сам
      let [r, c] = rc(i);
      if (G.anim && G.anim.to === i) { const t = Math.min(1, (now - G.anim.t0) / 450); if (t < 1) { const [fr, fc] = rc(G.anim.from); r = fr + (r - fr) * t; c = fc + (c - fc) * t; } }
      const m = toCam(c + .5, r + .5); if (m.Z > .35 && !hidden(i)) list.push({ i, p, m, x: c + .5, z: r + .5 });
    }
    for (const i of G.coins) { const [r, c] = rc(i), m = toCam(c + .5, r + .5); if (m.Z > .35) list.push({ i, coin: true, m, x: c + .5, z: r + .5 }); }
    for (const i of G.crystals) { const [r, c] = rc(i), m = toCam(c + .5, r + .5); if (m.Z > .35) list.push({ i, gem: true, m, x: c + .5, z: r + .5 }); }
    list.sort((a, b) => b.m.Z - a.m.Z);
    for (const { i, p, m, coin, gem, kind, x, z: wz } of list) {
      const light = night ? glowAt(x, wz, src) : 1;
      if (kind) {
        const q = project(m, 0, v);
        if (kind === 'pile') { const z = v.f * .8 / m.Z; ctx.globalAlpha = .25 + .75 * light; if (leaf.complete) ctx.drawImage(leaf, q.x - z / 2, q.y - z * .8, z, z); }
        else if (kind === 'lamp') { const z = v.f * .75 / m.Z; flare(q.x, q.y - z * .45, z * 1.1, night ? .55 : .18, now + i); if (lampImg.complete) ctx.drawImage(lampImg, q.x - z / 2, q.y - z * .9, z, z); }
        else { const z = v.f * .34 / m.Z; ctx.globalAlpha = .3 + .7 * light; ctx.font = z + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🐝', q.x + Math.sin(now / 210 + i) * z * .4, q.y - z * 1.4 + Math.cos(now / 160 + i) * z * .25); }
        ctx.globalAlpha = 1; continue;
      }
      if (gem) { gemAt(i, m, v, now); continue; }
      if (coin) { const q = project(m, 0, v), z = v.f * .42 / m.Z; if (money.complete) ctx.drawImage(money, q.x - z / 2, q.y - z * (1.1 + .12 * Math.sin(now / 300 + i)), z, z); continue; }
      const s = project(m, 0, v), size = v.f * HEIGHT[p.t] / m.Z, img = imgs[SIDE[p.o].sp + p.t];
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, size * .34, size * .1, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = SIDE[p.o].col; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = (m.Z < 1.2 ? .75 : 1) * (.3 + .7 * light);
      if (img && img.complete && img.naturalWidth) { ctx.shadowColor = p.o === 2 ? '#fff9' : '#000a'; ctx.shadowBlur = 6; const sunk = G.puddles.includes(i) && !p.boots && canDrown(p) ? Math.min(.6, .18 + p.sink * .05) : 0;
        ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * (1 - sunk), s.x - size / 2, s.y - size * (.93 - sunk), size, size * (1 - sunk)); ctx.shadowBlur = 0; }
      ctx.globalAlpha = 1;
      if (p.t !== 'K' && p.hp < RULES().hp[p.t]) { ctx.fillStyle = '#000c'; ctx.fillRect(s.x - size * .25, s.y + 2, size * .5, 4); ctx.fillStyle = '#4cd137'; ctx.fillRect(s.x - size * .25, s.y + 2, size * .5 * p.hp / RULES().hp[p.t], 4); }
      if (p.boots && bootImg.complete) ctx.drawImage(bootImg, s.x - size * .2, s.y - size * .2, size * .4, size * .24);
      if (p.candle && p.o === me) candleAt(s.x + size * .3, s.y - size * .08, size, now + i);
      if (p.shield) { ctx.font = size * .28 + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🛡', s.x + size * .25, s.y - size * .6); }
      hits.push({ i, x0: s.x - size * .32, x1: s.x + size * .32, y0: s.y - size * .9, y1: s.y + size * .05 });
    }
    orderMarks(v, now);
    if (inCheck(G.b, me) && G.alive[me]) { g = ctx.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, 'rgba(220,0,0,' + (.45 + .2 * Math.sin(now / 160)) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (G.map) minimap();
    effects(v, now);                                              // реплики и вспышки поверх миникарты
    raf = requestAnimationFrame(draw);
  }
  function gemAt(i, m, v, now) {                               // кристалл: светится в темноте, при падении летит сверху с хвостом
    const q = project(m, 0, v), z = v.f * .46 / m.Z, k = Math.min(1, (now - (G.fell[i] || 0)) / 950), drop = (1 - k * k) * (q.y + z);
    const y = q.y - z * (1.05 + .12 * Math.sin(now / 300 + i)) - drop;
    if (k < 1) { const g = ctx.createLinearGradient(0, y - H * .5, 0, y + z / 2); g.addColorStop(0, 'rgba(190,150,255,0)'); g.addColorStop(1, 'rgba(215,190,255,.95)'); ctx.fillStyle = g; ctx.fillRect(q.x - z * .09, y - H * .5, z * .18, H * .5 + z / 2); }
    ctx.globalCompositeOperation = 'lighter';
    const h = ctx.createRadialGradient(q.x, y + z / 2, 0, q.x, y + z / 2, z); h.addColorStop(0, 'rgba(180,130,255,.55)'); h.addColorStop(1, 'rgba(120,60,255,0)');
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(q.x, y + z / 2, z, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    if (shard.complete && shard.naturalWidth) ctx.drawImage(shard, q.x - z / 2, y, z, z);
  }
  const showOrder = () => G.order && G.order.mv && !G.pending && G.phase !== 'move' && !G.over ? G.order.mv : null;
  function floorCell(i, v, inset) {                             // контур клетки на полу; false — за спиной
    const [r, c] = rc(i), a = inset, b = 1 - inset, poly = clip([[c + a, r + a], [c + b, r + a], [c + b, r + b], [c + a, r + b]].map(([x, z]) => toCam(x, z)));
    if (poly.length < 3) return false;
    ctx.beginPath(); poly.forEach((p, n) => { const s = project(p, 0, v); n ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath(); return true;
  }
  function orderFloor(v, now) {                                 // откуда и куда: светится и ночью
    const m = showOrder(); if (!m) return;
    const k = .5 + .5 * Math.sin(now / 220);
    ctx.save(); ctx.lineJoin = 'round';
    for (const [i, rgb] of [[m[0], '60,170,255'], [m[1], '255,190,20']]) {
      if (i == null || !floorCell(i, v, .04)) continue;
      ctx.fillStyle = 'rgba(' + rgb + ',' + (.45 + .25 * k) + ')'; ctx.fill(); ctx.lineWidth = 3 + 2 * k; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    if (m[0] != null && m[1] != null) {                          // стрелка по полу
      const [r, c] = rc(m[0]), [y, x] = rc(m[1]);
      let a = toCam(c + .5, r + .5), b = toCam(x + .5, y + .5);
      if (a.Z >= NEAR || b.Z >= NEAR) {
        const cut = (p, q) => p.Z >= NEAR ? p : { X: p.X + (q.X - p.X) * (NEAR - p.Z) / (q.Z - p.Z), Z: NEAR };
        const p = project(cut(a, b), 0, v), q = project(cut(b, a), 0, v), ang = Math.atan2(q.y - p.y, q.x - p.x);
        ctx.strokeStyle = 'rgba(255,190,20,.95)'; ctx.lineWidth = 6; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -now / 30;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
        if (b.Z >= NEAR) { ctx.fillStyle = '#ffbe14'; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - 20 * Math.cos(ang - .5), q.y - 20 * Math.sin(ang - .5)); ctx.lineTo(q.x - 20 * Math.cos(ang + .5), q.y - 20 * Math.sin(ang + .5)); ctx.fill(); }
      }
    }
    ctx.restore();
  }
  function orderMarks(v, now) {                                 // указатели над фигурой и целью, стрелки к тому, что за кадром
    const m = showOrder(); if (!m) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    const label = (t, x, y, col) => { ctx.font = '900 15px system-ui'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); };
    let row = 0;
    for (const [i, word, col] of [[m[0], 'ЭТОЙ', '#7cc4ff'], [m[1], 'СЮДА', '#ffd84a']]) {
      if (i == null) continue;
      const [r, c] = rc(i), q = toCam(c + .5, r + .5), self = i === eyeSq();
      const x = q.Z > .35 ? v.cx + v.f * q.X / q.Z : null;
      if (!self && x != null && x > 24 && x < W - 24) {
        const h = G.b[i] ? HEIGHT[G.b[i].t] : .7, y = Math.max(34, Math.min(H - 30, v.hz + v.f * (eye - h) / q.Z - 24)) + 4 * Math.sin(now / 160);
        label(word, x, y - 8, col); label('▼', x, y + 9, col);
      } else {
        const y = H - 22 - 22 * row++;
        if (self) label(word === 'ЭТОЙ' ? '👁 приказано тебе' : '⬇ цель под тобой', W / 2, y, col);
        else if (q.X < 0) label('◀ ' + word + ' ' + name(i), 70, y, col); else label(word + ' ' + name(i) + ' ▶', W - 70, y, col);
      }
    }
    ctx.restore();
  }
  const spot = (i, h, v) => {                                  // точка на экране над клеткой; то, что за спиной, — внизу экрана
    const [r, c] = rc(i), m = toCam(c + .5, r + .5);
    if (i === eyeSq() || m.Z < .5) return { x: W / 2 + Math.max(-W / 2, Math.min(W / 2, m.X * v.f * .4)), y: H * .9, k: 1.4 };
    const q = project(m, h, v); return { x: q.x, y: q.y, k: Math.min(2, 2.6 / m.Z) };
  };
  function effects(v, now) {                                    // снаряды, вспышки и цифры урона от навыков
    G.fxs = G.fxs.filter(f => now < f.t0 + f.dur);
    for (const f of G.fxs) {
      const t = (now - f.t0) / f.dur; if (t < 0) continue;
      ctx.save();
      if (f.kind === 'orb') { const a = spot(f.a, .8, v), b = spot(f.b, .8, v), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 30, r = 26 * (a.k + (b.k - a.k) * t); ball(x, y, r, f.color, 1); }
      else if (f.kind === 'burst') { const a = spot(f.a, .7, v), r = (20 + 70 * t) * a.k; ball(a.x, a.y, r, f.color, 1 - t); ctx.globalAlpha = 1 - t; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.x, a.y, r * .8, 0, 7); ctx.stroke(); }
      else if (f.kind === 'say') bubble(spot(f.a, HEIGHT[(G.b[f.a] || {}).t] || 1.2, v), f.text);
      else { const a = spot(f.a, 1.3, v); ctx.globalAlpha = Math.min(1, 2 - t * 2); ctx.font = '900 ' + Math.max(18, 26 * a.k) + 'px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, a.x, a.y - 40 * t); ctx.fillStyle = f.color; ctx.fillText(f.text, a.x, a.y - 40 * t); }
      ctx.restore();
    }
    G.b.forEach((p, i) => { if (p && p.soul && !hidden(i)) { const a = spot(i, .9, v); ctx.save(); ball(a.x, a.y, (30 + 5 * Math.sin(now / 90)) * a.k, '#c77dff', .5); ctx.restore(); } });
  }
  function bubble(a, text) {                                   // реплика над фигурой
    ctx.font = '800 14px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const words = text.split(' '), lines = [''];
    for (const w of words) { const l = lines[lines.length - 1], t = l ? l + ' ' + w : w; if (ctx.measureText(t).width > 150 && l) lines.push(w); else lines[lines.length - 1] = t; }
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 18, h = lines.length * 17 + 10;
    const x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, a.x)), y = Math.max(4, Math.min(H - h - 14, a.y - h - 12));
    ctx.fillStyle = '#fffdf4'; ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y, w, h, 10); else ctx.rect(x - w / 2, y, w, h); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 6, y + h); ctx.lineTo(x, y + h + 9); ctx.lineTo(x + 6, y + h); ctx.fill();
    ctx.fillStyle = '#1b1b1b'; lines.forEach((l, i) => ctx.fillText(l, x, y + 14 + i * 17));
  }
  function ball(x, y, r, col, a) {
    ctx.globalAlpha = Math.max(0, a); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); g.addColorStop(0, '#fff'); g.addColorStop(.3, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const shake = px => VFX.shake($('.pwrap'), px, 450);
  function bolt(a, b) {                                         // чёрная молния — та же, что в обычной игре
    const v = view(), pc = q => ({ x: q.x / W * 100, y: q.y / H * 100 }), layer = $('#pfxl');
    VFX.screenFlash(); VFX.thunderSound(); shake(16);
    VFX.blackLightning(layer, { from: pc(spot(a, .8, v)), to: pc(spot(b, .8, v)), bolts: 3 });
    VFX.blackLightning(layer, { from: { x: 50, y: -8 }, to: pc(spot(b, .8, v)), bolts: 2, power: 1.3 });
  }
  function flare(x, y, r, a, t) {                             // мягкий ореол огня
    const k = .9 + .1 * Math.sin(t / 110) * Math.sin(t / 53), g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r * k));
    g.addColorStop(0, 'rgba(255,190,80,' + a + ')'); g.addColorStop(.4, 'rgba(255,130,30,' + a * .4 + ')'); g.addColorStop(1, 'rgba(255,90,0,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r * k), 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }
  function candleAt(x, y, size, t) {
    const h = size * .24, w = size * .07, sway = Math.sin(t / 90) * w * .3;
    ctx.fillStyle = '#f3e7c4'; ctx.fillRect(x - w / 2, y - h, w, h);
    flare(x, y - h - w, size * (isNight() ? .5 : .22), isNight() ? .5 : .3, t);
    ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.ellipse(x + sway, y - h - w, w * .55, w * 1.1, 0, 0, 7); ctx.fill();
  }
  function minimap() {
    const size = Math.min(150, W * .36), u = size / G.n, x0 = W - size - 6, y0 = 6, me = G.viewer;
    const turn = i => { let [r, c] = rc(i); for (let k = 0; k < me; k++) [r, c] = [G.n - 1 - c, r]; return [x0 + c * u, y0 + r * u]; };
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0 - 3, y0 - 3, size + 6, size + 6);
    for (let i = 0; i < G.b.length; i++) {
      const [r, c] = rc(i); if (!valid(r, c)) continue; const [x, y] = turn(i), p = G.b[i];
      ctx.fillStyle = G.targets.includes(i) ? '#3df27a' : (r + c) % 2 ? '#7a5634' : '#cdb080'; ctx.fillRect(x, y, u + .5, u + .5);
      if (G.puddles.includes(i)) { ctx.fillStyle = '#4f94dd'; ctx.fillRect(x + u * .15, y + u * .15, u * .7, u * .7); }
      if (G.piles.includes(i) && leaf.complete) ctx.drawImage(leaf, x, y, u, u);
      if (G.lamps.includes(i) && lampImg.complete) ctx.drawImage(lampImg, x, y, u, u);
      if (isNight() && !lit(i)) { ctx.fillStyle = 'rgba(3,6,22,.72)'; ctx.fillRect(x, y, u + .5, u + .5); }
      if (G.coins.includes(i) && money.complete) ctx.drawImage(money, x + u * .15, y + u * .15, u * .7, u * .7);
      if (G.crystals.includes(i) && shard.complete) ctx.drawImage(shard, x + u * .08, y + u * .08, u * .84, u * .84);
      const om = showOrder(); if (om && (om[0] === i || om[1] === i)) { ctx.fillStyle = om[0] === i ? 'rgba(60,170,255,.9)' : 'rgba(255,190,20,.9)'; ctx.fillRect(x, y, u, u); }
      if (p && !hidden(i)) { const img = imgs[SIDE[p.o].sp + p.t]; if (img && img.complete) ctx.drawImage(img, x, y, u, u); if (i === eyeSq()) { ctx.strokeStyle = '#3df27a'; ctx.lineWidth = 2; ctx.strokeRect(x, y, u, u); } }
    }
  }
  /* что под пальцем: сначала фигуры (ближние важнее), потом пол */
  function under(sx, sy) {
    for (let k = hits.length - 1; k >= 0; k--) { const h = hits[k]; if (sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1) return h.i; }
    const v = view(); if (sy <= v.hz + 2) return -1;
    const Z = v.f * eye / (sy - v.hz), X = (sx - v.cx) * Z / v.f, s = Math.sin(G.yaw), c = Math.cos(G.yaw);
    const x = G.cam.x + X * c + Z * s, z = G.cam.z + X * s - Z * c, r = Math.floor(z), col = Math.floor(x);
    return valid(r, col) ? at(r, col) : -1;
  }
  const myTurn = () => G && local() && !G.over && !G.pass && !G.pending && !G.busy && G.phase !== 'bot' && isHuman(G.turn) && G.viewer === G.turn && G.alive[G.turn];
  function tap(sx, sy) {
    if (!myTurn() || flyBlock()) return;
    let i = under(sx, sy);
    const wanted = G.aim ? G.aim.cells : G.sel >= 0 ? G.targets : [];
    if (wanted.length && !wanted.includes(i) && hits.some(h => h.i === i)) { const saved = hits; hits = []; const floor = under(sx, sy); hits = saved; if (wanted.includes(floor)) i = floor; }
    if (G.aimAb) return G.aimAb.cells.includes(i) ? AB.pick(i) : AB.cancel();   // цель способности выбирается прямо в 3D
    if (G.aim) { const a = G.aim; G.aim = null; G.targets = []; if (a.cells.includes(i) && !buy(a.what, i)) toast('Не получилось.'); return hud(); }
    if (G.sel >= 0 && G.targets.includes(i)) {
      if (G.phase === 'king') return order(PNAME[G.b[G.sel].t] + ' ' + name(G.sel) + ' → ' + name(i), [G.sel, i]);
      return move(G.sel, i);
    }
    if (G.phase === 'king' && G.sel >= 0 && i >= 0 && i !== G.sel && !(G.b[i] && G.b[i].o === G.turn))   // невозможный приказ нажатием
      return order(PNAME[G.b[G.sel].t] + ' ' + name(G.sel) + ' → ' + name(i), [G.sel, i]);
    if (i >= 0 && G.b[i] && G.b[i].o === G.turn) { if (G.phase === 'hand') setEye(i); else { G.sel = i; G.targets = legalFrom(i); } }
    else {
      G.sel = -1; G.targets = [];
      const k = eyeSq(); if (sy > H * .9 && k >= 0) { G.sel = k; G.targets = legalFrom(k); toast('Ты выбрал себя (' + name(k) + ')'); }
    }
    hud();
  }

  /* ---------- интерфейс ---------- */
  function toast(t) { const e = $('#ptoast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2600); }
  function hud() {
    if (!G) return;
    const o = G.turn, mine = isHuman(o) && !G.over && local(), duo = G.duo[o];
    const role = G.phase === 'king' ? '👑 король' + whoIs(o, 'king') + ', отдай приказ' : G.phase === 'hand' ? '✋ исполнитель' + whoIs(o, 'hand') + ', ходи' : G.phase === 'bot' ? '— исполнитель-бот думает…' : mine ? '— командуй, твоё величество' : 'думают…';
    const waits = net && !local() && isHuman(o) && G.phase !== 'bot';
    $('#pstatus').innerHTML = G.over ? G.over : '<span style="color:' + SIDE[o].col + '">● ' + SIDE[o].name + '</span> ' + (waits ? (G.phase === 'king' && G.duo[o] === 'two' ? '— король друга думает…' : G.phase === 'hand' ? '— исполнитель ходит…' : '— ходит друг…') : role) + (mine && inCheck(G.b, o) ? ' · ШАХ!' : '');
    const k = kingAt(G.b, G.viewer), e = eyeSq();
    $('#pwhere').textContent = k < 0 ? 'Твой король пал' : e === k ? 'Ты на ' + name(k) : 'Ты — ' + PNAME[G.b[e].t] + ' ' + name(e);
    $('#plog').innerHTML = G.log.slice(0, 3).map(t => '<div>' + t + '</div>').join('');
    const hand = G.phase === 'hand';
    $('#porder').classList.toggle('hidden', !(G.order && hand));
    $('#porder').textContent = G.order ? '👑 Король приказал: «' + G.order.text + '»' : '';
    $('#pform').classList.toggle('hidden', hand || !mine);
    $('#pshop').classList.toggle('hidden', !king());
    $('#pshop').innerHTML = 'Лавка · ' + G.money[o] + ' <img class="ic" alt="" src="png/money.png"> ' + G.cry[o] + ' ' + CRY;
    $('#paloud').classList.toggle('hidden', !(mine && G.phase === 'king' && duo === 'two' && !G.pass && !G.over));
    const c = RULES().seasons[G.season], night = isNight(), SN = window.Four.seasons[G.season];
    let left = 1; while (nightAt(G.ply + left) === night && left < c.day + c.night) left++;
    $('#pseason').textContent = SN.ic + ' ' + SN.n + ' · ' + (night ? '🌙 ночь' : '☀️ день') + ' (ещё ' + left + ')';
    $('#pseason').insertAdjacentHTML('beforeend', ' · ' + CRY + ' ' + G.cry[G.viewer]);
    if (window.pfxSet) window.pfxSet(night && G.season === 'winter' ? 'snow' : G.rain > 0 ? 'rain' : G.season === 'spring' ? (G.honey && !night ? 'honey' : 'petals') : G.season === 'autumn' && !night ? 'leaves' : '', G.bliz > 0, $('#pwx'));
    const vo = G.viewer, asKing = king();
    $('#pfood').classList.toggle('low', G.food[vo] <= 4);
    $('#pfood').innerHTML = '<span>🍗</span><div><i style="width:' + G.food[vo] / RULES().food * 100 + '%"></i></div><b>' + G.food[vo] + '/' + RULES().food + '</b>';
    $('#pitems').innerHTML = asKing ? Object.entries(ITEMS()).filter(([id]) => G.inv[G.turn][id]).map(([id, it]) => '<button data-p="it:' + id + '"' + (it.tool && G.cd[G.turn][id] > 0 ? ' disabled' : '') + '><img alt="" src="png/shop/' + it.ic + '.png"><small>' + (it.tool ? (G.cd[G.turn][id] ? '⏳' + G.cd[G.turn][id] : '∞') : '×' + G.inv[G.turn][id]) + '</small></button>').join('') : '';
    const eyes = $('#peyes'), see = hand && myTurn() && eyeSq() >= 0; eyes.classList.toggle('hidden', !see);
    if (see) { const i = eyeSq(), m = G.order && G.order.mv; $('#peyename').textContent = G.aimAb ? AB.title() : '👁 ' + PNAME[G.b[i].t] + ' ' + name(i); $('#pback').classList.toggle('hidden', !(m && m[0] != null && m[0] !== i && G.b[m[0]] && G.b[m[0]].o === G.turn)); }
    const sb = $('#pskills'), asHand = hand && myTurn(); sb.classList.toggle('hidden', !asKing && !asHand); sb.classList.toggle('abil', !!asHand); sb.innerHTML = asKing ? SK.barHtml(G.turn) : asHand ? AB.barHtml(G.turn) : '';
    const pre = canPre(), pb = $('#pord');
    pb.classList.toggle('hidden', !(myTurn() || pre));
    pb.textContent = pre ? (G.pre ? '⏳ Премув: ' + name(G.pre.from) + '→' + name(G.pre.to) : '⏳ Премув') : G.phase === 'hand' ? '♟ Ход по доске' : '📜 Приказ';
    renderBoard(); flyShow();
    const sheet = $('#psheet'); let html = '';
    if (G.over) html = G.peek ? '' : '<div><h3>' + G.over + '</h3><button class="frow' + (net && !net.host ? ' hidden' : '') + '" data-p="again">⟲ Новая партия</button><button class="frow" data-p="look">👀 Посмотреть на поле</button><button class="frow" data-p="exit">← В главное меню</button></div>';
    else if (G.pass) html = '<div><h3>Передай телефон</h3><p style="color:' + SIDE[o].col + ';font-size:22px;font-weight:900">' + SIDE[o].name + (duo ? (G.phase === 'hand' ? ' · РУКА' : ' · КОРОЛЬ') : '') + '</p>' + (G.phase === 'hand' ? '<p>Ходить можно как угодно, даже не по приказу. Лавки у тебя нет.</p>' : '') + '<button class="frow" data-p="go">' + (G.phase === 'hand' ? '✋ Я рука, хожу' : '👑 Я король, поехали') + '</button><button class="frow" data-p="menu">☰ Меню</button></div>';
    else if (G.shop) html = shopHtml();
    const top = sheet.firstElementChild ? sheet.firstElementChild.scrollTop : 0;
    sheet.innerHTML = html; if (G.shop && sheet.firstElementChild) sheet.firstElementChild.scrollTop = top;
    sheet.classList.toggle('hidden', !html);
    sheet.classList.toggle('solid', G.pass && !G.over);
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function menu() {
    if (net) {                                                  // по сети партия не ставится на паузу
      closeBoard(); $('#psheet').innerHTML = '<div><h3>От первого лица</h3><button class="frow" data-p="resume">↩ Продолжить партию</button><button class="frow" data-p="exit">← Выйти из сетевой игры</button></div>';
      return $('#psheet').classList.remove('hidden', 'solid');
    }
    clearTimeout(timer); closeBoard(); flyHide(); picks = null;
    const b = (k, v, label, on) => '<button data-p="' + k + ':' + v + '"' + (on ? ' class="on"' : '') + '>' + label + '</button>';
    const n = cfg.humans;
    const DUO = { 2: ['Король + Исполнитель', 'Друг против друга', 'Двое в одной команде против бота.', 'Два короля играют дуэль.'],
      3: ['2 против 1', 'Каждый за себя', 'Двое — король и исполнитель белых. Третий играет за чёрных, его исполнитель — бот.', 'Три короля и бот на поле крестом.'],
      4: ['2 на 2', 'Каждый за себя', 'Две команды: в каждой король и исполнитель.', 'Четыре короля на поле крестом.'] }[n];
    $('#psheet').innerHTML = '<div><h3>От первого лица</h3><p>Ты стоишь на клетке своего короля. Называй ход («конь f3», «e2 e4», «рокировка») или нажимай на фигуру и клетку.</p>' +
      '<h4>Сколько людей</h4><div class="pch">' + [1, 2, 3, 4].map(v => b('n', v, v, n === v)).join('') + '</div>' +
      (DUO ? '<h4>Как играем</h4><div class="pch">' + b('mode', 'duo', DUO[0], cfg.mode === 'duo') + b('mode', 'ffa', DUO[1], cfg.mode === 'ffa') + '</div><p>' + (cfg.mode === 'duo' ? DUO[2] + ' Король отдаёт приказ и ходит в лавку, исполнитель делает ход — и может не послушаться. У исполнителя есть свои способности.' : DUO[3]) + '</p>'
        : '<h4>Цвет</h4><div class="pch">' + b('c', 0, 'Белые', cfg.color === 0) + b('c', 2, 'Чёрные', cfg.color === 2) + '</div>') +
      '<p>Время года на всю партию выберет колесо. Ночью падают кристаллы — за них выкупают своих павших.</p>' +
      '<button class="frow go" data-p="start">🎡 Крутить колесо и начать</button><button class="frow" data-p="net">🌐 Играть по сети</button>' + (G && !G.over ? '<button class="frow" data-p="resume">↩ Продолжить партию</button>' : '') + '<button class="frow" data-p="exit">← В главное меню</button></div>';
    $('#psheet').classList.remove('hidden', 'solid');
  }
  /* колесо времён года — то же, что в обычной игре. Результат уходит в newGame(season), так его можно будет передать и по сети */
  function spin(roles) {
    if (spinning) return;
    spinning = true; clearTimeout(timer); closeBoard(); $('#psheet').classList.add('hidden');
    const keys = Object.keys(window.Four.seasons), SN = window.Four.seasons, cols = { autumn: '#c96a1b', winter: '#5aa9d6', spring: '#d96f9e', summer: '#d9a514' };
    const info = { autumn: 'Кучи листьев и ливни с лужами.', winter: 'Долгие ночи, мороз и метели. Грейся у ламп.', spring: 'Пчёлы и медовые дни.', summer: 'Долгие дни и короткие ночи.' };
    const w = document.getElementById('wheel'), svg = document.getElementById('wsvg'), msg = document.getElementById('wmsg'), btns = document.getElementById('wbtns'), quit = document.getElementById('wquit');
    const step = 360 / keys.length, pt = (a, r) => [(r * Math.sin(a * Math.PI / 180)).toFixed(2), (-r * Math.cos(a * Math.PI / 180)).toFixed(2)];
    svg.innerHTML = '<g id="wrot">' + keys.map((k, i) => { const a = pt(i * step - step / 2, 96), z = pt(i * step + step / 2, 96), t = pt(i * step, 62); return '<path d="M0 0 L' + a.join(' ') + ' A96 96 0 0 1 ' + z.join(' ') + ' Z" fill="' + cols[k] + '" stroke="#2b2417" stroke-width="3"/><text x="' + t[0] + '" y="' + (+t[1] + 9).toFixed(1) + '" text-anchor="middle" font-size="26">' + SN[k].ic + '</text>'; }).join('') + '</g><circle r="9" fill="#2b2417"/>';
    const rot = document.getElementById('wrot'), idx = Math.floor(Math.random() * keys.length), season = keys[idx];
    btns.innerHTML = ''; msg.textContent = 'Крутится…'; w.classList.remove('hidden'); quit.textContent = 'Отмена';
    const done = () => { spinning = false; clearTimeout(spinT); w.classList.add('hidden'); quit.textContent = 'В меню'; quit.onclick = oldQuit; };
    const oldQuit = quit.onclick; quit.onclick = () => { done(); menu(); };
    rot.style.transition = 'none'; rot.style.transform = 'rotate(0deg)'; rot.getBoundingClientRect();
    rot.style.transition = 'transform 4s cubic-bezier(.12,.6,.12,1)'; rot.style.transform = 'rotate(' + (360 * 5 + (360 - idx * step) % 360 + (Math.random() * 50 - 25)) + 'deg)';
    spinT = setTimeout(() => {
      msg.innerHTML = '<b style="color:' + cols[season] + ';font-size:26px">' + SN[season].ic + ' ' + SN[season].n + '</b><br>' + info[season];
      spinT = setTimeout(() => { done(); newGame(season, roles); toast(SN[season].ic + ' ' + SN[season].n); }, 1900);
    }, 4200);
  }
  let picks = null;
  function roleScreen(done) {                                   // роли выбираются один раз перед партией
    const seats = cfg.seatsOf(cfg.humans), who = Object.keys(picks).length + 1;
    const label = (o, r) => (r === 'king' ? '👑 Король' : '✋ Исполнитель') + ' · ' + SIDE[o].name.toLowerCase();
    $('#psheet').innerHTML = '<div><h3>' + (done ? 'Роли выбраны' : 'Игрок ' + who + ', кто ты?') + '</h3><p>' + (done ? 'Роли на всю партию.' : 'Король приказывает и ходит в лавку. Исполнитель ходит фигурами и имеет свои способности.') + '</p>' +
      seats.map(([o, r]) => '<button class="frow" data-p="role:' + o + r + '"' + (done || picks[o + r] ? ' disabled' : '') + '>' + label(o, r) + (picks[o + r] ? ' — Игрок ' + picks[o + r] : '') + '</button>').join('') +
      (done ? '<button class="frow go" data-p="spin">🎡 Крутить колесо и начать</button>' : '') + '<button class="frow" data-p="menu">← Назад</button></div>';
  }
  function act(a) {
    const [k, v] = a.split(':');
    if (k === 'net') { closeBoard(); return Party.open('fp'); }
    if (net) {
      if (k === 'resume') return hud();
      if (k === 'again') return Party.restart();
      if (k === 'exit') return Party.leave();
    }
    if (k === 'n') { cfg.humans = +v; return menu(); }
    if (k === 'mode') { cfg.mode = v; return menu(); }
    if (k === 'c') { cfg.color = +v; return menu(); }
    if (k === 'start') { if (cfg.humans > 1 && cfg.mode === 'duo') { picks = {}; return roleScreen(); } return spin(); }
    if (k === 'role') { const n = Object.keys(picks).length + 1; if (!picks[v]) picks[v] = n;
      const free = cfg.seatsOf(cfg.humans).map(([o, r]) => o + r).filter(x => !picks[x]);
      if (free.length === 1) picks[free[0]] = n + 1;
      return free.length > 1 ? roleScreen() : roleScreen(true); }
    if (k === 'spin') return spin(picks);
    if (k === 'resume') { if (G.pending) return ready(); G.shop = false; hud(); schedule(); return runPre(); }
    if (k === 'again') return menu();
    if (k === 'menu') return menu();
    if (k === 'exit') { clearTimeout(timer); closeBoard(); flyHide(); if (window.pfxSet) window.pfxSet('', false, $('#pwx')); cancelAnimationFrame(raf); raf = 0; if (rec) try { rec.abort(); } catch (e) {} root.classList.add('hidden'); document.getElementById('menu').classList.remove('hidden'); return; }
    if (!G) return;
    if (k === 'order') { G.use = null; return openBoard(); }
    if (k === 'get') { if (king() && buySupply(v, G.turn)) toast(ITEMS()[v].name + ' куплено'); return hud(); }
    if (k === 'it') { if (!king()) return; if (ITEMS()[v].food) { if (!eat(v, G.turn)) toast('Король сыт.'); return hud(); } return openUse(v); }
    if (k === 'bclose') { if (SK.cancel()) return; closeBoard(); return hud(); }
    if (k === 'eye') { if (myTurn() && G.phase === 'hand') { if (v === 'order') handEye(); else cycleEye(+v); hud(); } return; }
    if (k === 'ab') { if (myTurn() && G.phase === 'hand') AB.start(v); return; }
    if (k === 'sk') { if (!king() || !myTurn() || flyBlock()) return; if (!G.skills[G.turn][+v]) { G.shop = true; return hud(); } return SK.start(+v); }
    if (k === 'learn') { if (king() && !SK.learn(v)) toast('Не получилось.'); return hud(); }
    if (k === 'rep') { if (v === 'no') G.replace = null; else if (king() && G.replace) SK.learn(G.replace, +v); return hud(); }
    if (k === 'bcancel') { G.pre = null; closeBoard(); return hud(); }
    if (k === 'look') { G.peek = true; return hud(); }
    if (k === 'go') { G.pass = false; return hud(); }
    if (k === 'shop') { if (king()) { G.shop = true; G.aim = null; G.sel = -1; G.targets = []; hud(); } return; }
    if (k === 'close') { G.shop = false; G.replace = null; return hud(); }
    if (k === 'aloud') { if (myTurn() && G.phase === 'king' && !flyBlock()) order('(сказано вслух)', null); return; }
    if (k === 'red') {
      if (!king() || flyBlock()) return;
      const cells = homeSpots(G.turn, v); if (!cells.length) return toast('Некуда приземлиться — кристаллы целы.');
      G.use = { red: v, cells }; G.board = true; G.shop = false; G.sel = -1; G.targets = []; bsel = -1; btg = []; return hud();
    }
    if (k === 'buy') {
      if (!king()) return;
      const o = G.turn;
      if (v === 'shield' || v === 'bolt') {
        const cells = G.b.map((p, i) => p && (v === 'shield' ? p.o === o && p.t !== 'K' : p.o !== o && p.t === 'P') ? i : -1).filter(i => i >= 0);
        G.shop = false; G.aim = { what: v, cells }; G.targets = cells; hud(); return toast(v === 'shield' ? 'Нажми на свою фигуру. Не видно — поверни взгляд.' : 'Нажми на вражескую пешку');
      }
      if (!buy(v)) toast('Некуда поставить.'); else G.shop = false;
      return hud();
    }
    if (k === 'left') G.yaw -= Math.PI / 6;
    if (k === 'right') G.yaw += Math.PI / 6;
    if (k === 'front') { G.yaw = homeYaw(G.viewer); G.pitch = 0; }
    if (k === 'map') G.map = !G.map;
    if (k === 'mic') voice();
  }
  /* ---------- сеть ---------- */
  const LOCAL = ['sel', 'targets', 'viewer', 'yaw', 'pitch', 'cam', 'anim', 'map', 'pass', 'shop', 'aim', 'use', 'pre', 'board', 'eye', 'aimAb', 'peek', 'replace', 'busy', 'pending', 'fly', 'flyAt', 'fell', 'fxs', 'prev'];
  /* кто сейчас меняет партию: номер игрока 1..4 (за ботов — хозяин) */
  function writerOf(s) {
    const t = s.turn;
    if (s.over || !s.humans.includes(t) || s.phase === 'bot') return 1;
    return (s.duo[t] ? s.who[t + (s.phase === 'hand' ? 'hand' : 'king')] : s.pl[t]) || 1;
  }
  function colorOf(s, p) {
    for (const k in s.who) if (s.who[k] === p) return +k[0];
    for (const c in s.pl) if (s.pl[c] === p) return +c;
    return s.humans.length ? s.humans[0] : 0;
  }
  const local = () => !net || (!net.spec && writerOf(G) === net.p);
  const rolesFor = (k, opts) => {                               // роли игроков по порядку, со сдвигом
    const seats = cfg.seatsOf(k), m = seats.length;
    return Array.from({ length: m }, (_, i) => seats[(i + opts.shift) % m]);
  };
  function show() { for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); document.getElementById('wheel').classList.add('hidden'); root.classList.remove('hidden'); }
  function blank() { return { sel: -1, targets: [], viewer: 0, yaw: 0, pitch: 0, cam: null, anim: null, map: true, pass: false, shop: false, aim: null, use: null, pre: null, board: false, eye: null, aimAb: null, peek: false, replace: null, busy: false, pending: false, fly: null, flyAt: 0, fell: {}, fxs: [] }; }
  Party.register('fp', {
    roles(k, opts) {
      if (opts.duo !== 'duo') return null;
      return rolesFor(k, opts).map(([o, r]) => (r === 'king' ? '👑 Король' : '✋ Исполнитель') + ' · ' + SIDE[o].name.toLowerCase());
    },
    get() {
      if (!net || !G || !G.net || G.pending || G.busy) return null;
      const s = {}; for (const k in G) if (!LOCAL.includes(k)) s[k] = G[k];
      const now = Pause.now();
      return { s, fx: G.fxs.filter(f => f.t0 + f.dur > now).map(f => Object.assign({}, f, { t0: f.t0 - now })) };
    },
    writer: writerOf,
    start(k, opts, who) {
      net = who; show(); clearTimeout(timer); closeBoard(); flyHide();
      cfg.humans = k; cfg.mode = opts.duo;
      let roles = null;
      if (opts.duo === 'duo') { roles = {}; rolesFor(k, opts).forEach(([o, r], i) => roles[o + r] = i + 1); }
      $('#psheet').classList.add('hidden');
      newGame(null, roles);
      const SN = window.Four.seasons[G.season]; toast(SN.ic + ' ' + SN.n);
      if (!raf) raf = requestAnimationFrame(draw);
    },
    apply(m, who) {
      net = who; const s = m.s, fresh = !G || G.id !== s.id;
      if (fresh) { closeBoard(); flyHide(); clearTimeout(timer); G = blank(); show(); }
      const turn = G.turn, phase = G.phase, last = G.log && G.log[0], moved = String(G.last), had = G.crystals || [];
      Object.assign(G, s);
      const now = Pause.now();
      G.fxs = (m.fx || []).map(f => Object.assign({}, f, { t0: now + f.t0 }));
      for (const i of G.crystals) if (!had.includes(i)) G.fell[i] = now;
      if (!fresh && String(G.last) !== moved && G.last && G.last.length === 2) G.anim = { from: G.last[0], to: G.last[1], t0: now };
      net.color = colorOf(G, who.p);
      if (fresh || turn !== G.turn || phase !== G.phase) {
        closeBoard(); G.sel = -1; G.targets = []; G.shop = false; G.aim = null; G.use = null; G.replace = null; G.aimAb = null; G.peek = false;
        if (fresh || turn !== G.turn) look(net.color);
        if (G.phase === 'hand' && local() && !G.over) handEye();
        if (!G.over && local() && isHuman(G.turn)) { banner(); if (G.phase !== 'hand') spawnFly(G.turn); }
      }
      if (!G.cam) look(net.color);
      hud(); if (!fresh && G.log[0] !== last && !G.over) toast(G.log[0]);
      schedule();
      if (!raf) raf = requestAnimationFrame(draw);
    },
    drop(p) {
      if (!G) return null;
      const id = G.id, was = JSON.parse(JSON.stringify({ who: G.who, humans: G.humans, pl: G.pl, duo: G.duo }));
      const mine = Object.keys(G.who).filter(k => G.who[k] === p), color = colorOf(G, p);
      const mate = Object.keys(G.who).find(k => +k[0] === color && G.who[k] !== p);
      if (mine.length && mate) for (const k of mine) G.who[k] = G.who[mate];   // напарник берёт обе роли
      else {
        for (const k of mine) delete G.who[k];
        G.humans = G.humans.filter(c => c !== color); delete G.pl[color]; G.duo[color] = null;
        if (G.turn === color) G.phase = 'move';
      }
      hud(); schedule();
      return () => { if (!G || G.id !== id) return; Object.assign(G, was); clearTimeout(timer); if (G.phase === 'bot' && G.duo[G.turn] === 'two') G.phase = 'hand'; hud(); schedule(); };
    },
    back() { menu(); },
    leave() { net = null; clearTimeout(timer); closeBoard(); flyHide(); if (window.pfxSet) window.pfxSet('', false, $('#pwx')); cancelAnimationFrame(raf); raf = 0; G = null; root.classList.add('hidden'); document.getElementById('menu').classList.remove('hidden'); }
  });
  function open() {
    for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
    root.classList.remove('hidden'); menu(); if (G && !raf) raf = requestAnimationFrame(draw);
  }
  function init() {
    root = document.getElementById('fp'); if (!root) return;
    cv = $('#pcv'); ctx = cv.getContext('2d');
    for (const s of SIDE) for (const t of 'PNBRQK') { const im = new Image(); im.src = 'png/' + s.sp + t + '.png'; imgs[s.sp + t] = im; }
    document.getElementById('btnFp').onclick = open;
    root.addEventListener('click', e => { if (Pause.now() - guard < 350) return; const a = e.target.closest('[data-p]'); if (a) act(a.dataset.p); });
    $('#pform').addEventListener('submit', e => { e.preventDefault(); command($('#pinput').value); });
    $('#pinput').addEventListener('keydown', e => e.stopPropagation());
    let d = null;                                               // тащим по экрану — крутим головой
    cv.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, yaw: G ? G.yaw : 0, pitch: G ? G.pitch : 0, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (er) {} });
    cv.addEventListener('pointermove', e => { if (!d || !G) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 7) d.moved = true; if (d.moved) { G.yaw = d.yaw - dx / W * 2.4; G.pitch = Math.max(-.2, Math.min(.3, d.pitch + dy / H)); } });
    cv.addEventListener('pointerup', e => { if (d && !d.moved && G) { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, m = Math.min(150, W * .36); if (G.map && x > W - m - 10 && y < m + 10) openBoard(); else tap(x, y); guard = Pause.now(); } d = null; });
    bindBoard();
    cv.addEventListener('pointercancel', () => d = null);
  }
  const SK = window.FPSkills({
    G: () => G, rc, at, valid, promo, DIR, mk, inCheck, isHuman, lit, hidden, say, toast, bury, pick, hungry, VAL, PNAME, SIDE, finish, hud, bolt, shake,
    openBoard: () => openBoard(), closeBoard: () => closeBoard(),
    land: (i, o) => { const k = G.coins.indexOf(i); if (k >= 0) { G.coins.splice(k, 1); G.money[o] += 2; } collect(i, o); step(i, o); },
    get root() { return root; }
  });
  const AB = window.FPAbilities({
    G: () => G, rc, at, valid, promo, mk, inCheck, lit, eyeSq, face, reselect, say, toast, pick, hud, PNAME, SIDE,
    openBoard: () => openBoard(), closeBoard: () => closeBoard(),
    land: (i, o) => { const k = G.coins.indexOf(i); if (k >= 0) { G.coins.splice(k, 1); G.money[o] += 2; } collect(i, o); step(i, o); }
  });
  /* ---- пауза и минута на ход: у короля и у исполнителя своя ---- */
  const onScreen = () => !!G && !!root && !G.over && !root.classList.contains('hidden') && !$('#psheet:not(.hidden) [data-p^="start"]');
  Pause.mode({
    live: onScreen, can: () => !(net && net.spec), who: () => net ? net.p : 1,
    send: d => { if (net) Party.sendPause(d); },
    exit: () => { if (net) Party.leave(); else act('exit'); },
    clock: () => onScreen() && isHuman(G.turn) && G.phase !== 'bot' ? { key: 'f' + G.id + ':' + G.turn + ':' + G.phase + ':' + G.ply, run: !G.busy && !G.pending } : null,
    lose: () => {
      if (!local()) return;                                   // по сети минуту считает тот, чей сейчас ход
      const o = G.turn; SK.cancel(); closeBoard(); flyHide(); G.sel = -1; G.targets = []; G.aim = null; G.shop = false; G.pre = null;
      out(o, 'минута на ход вышла'); if (!G.over) advance(); ready();
    }
  });
  init();
  return { abilities: AB, skills: SK, open, state: () => G, cfg, newGame, command, parse };
})();
