/* =====================================================================
   РЕЖИМ «НА ЧЕТВЕРЫХ»: поле крестом 14×14, боты на пустых местах.
   Отдельный от обычной игры движок. Все числа — в RULES ниже.
   ===================================================================== */
window.Four = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const RULES = {
    money: 6, mana: 6, manaMax: 10,
    hp: { P: 3, N: 5, B: 5, R: 7, Q: 10, G: 10 }, value: { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 12, G: 8 },
    coinChance: .6, coinMax: 8, coinValue: 2, crystalChance: .3, crystalMax: 5,
    golemTurns: 10,
    mobCost: 6, mobWait: 3, mobMax: 3, eliteCost: 4, manaCry: 1,                       // мобилизация: цена, ходов до парашюта, контрактов сразу
    minerMax: 4, coinEvery: 3, crystalEvery: 5,              // шахтёр: монета раз в 3 твоих хода, кристалл раз в 5
    missileChance: .08, missileFrom: 8, missileRounds: 2,    // ракета: шанс за ход, с какого хода, через сколько кругов упадёт
    casino: 3,
    seasonLen: 50,                                            // ходов (любых игроков) на одно время года
    seasons: { autumn: { day: 16, night: 8 }, winter: { day: 10, night: 14 }, spring: { day: 16, night: 8 }, summer: { day: 18, night: 6 } },
    coldEvery: 12, blizzardChance: .3, blizzardLen: 6,         // зима: раз в сколько ходов ночью мёрзнут; шанс и длина метели
    lampRadius: 2,
    piles: 7, pilesMax: 12, rainChance: .5, puddles: 7, drown: 8,   // осень
    bees: 5, beesMax: 8, honeyChance: .35,                    // весна
    food: 15, hungerEvery: 2, desertEvery: 4,
    redeem: { N: 3, B: 3, R: 5, Q: 8 }, botRedeem: .5           // выкуп из общего банка, в кристаллах (как в основной игре)                  // голод короля (в своих ходах)
  };
  const SEASONS = { autumn: { n: 'Осень', ic: '🍂', info: 'Кучи листьев с находками и дожди с лужами: пешка тонет сразу, конь, слон и ладья через пару кругов.' },
    winter: { n: 'Зима', ic: '❄️', info: 'Длинные ночи со снегом и метелями. Без лампы рядом фигуры мёрзнут.' },
    spring: { n: 'Весна', ic: '🌸', info: 'Всё цветёт, летают пчёлы: наступишь на пчелу — 1 урон.' },
    summer: { n: 'Лето', ic: '🌻', info: 'День длинный, ночь короткая. Отдыхаем.' } };
  const ORDER = ['autumn', 'winter', 'spring', 'summer'];
  const ITEMS = {                                             // лавка; покупка и использование ход не тратят
    candle:   { ic: 'candle',   name: 'Свечи ×3',     price: 1, qty: 3, note: 'ночью фигура со свечой видит всё рядом' },
    lamp:     { ic: 'lamp',     name: 'Лампа',        price: 2, note: 'светит и греет на 2 клетки' },
    boots:    { ic: 'boots',    name: 'Башмачки ×2',  price: 3, qty: 2, note: 'фигура не утонет в луже' },
    rake:     { ic: 'rake',     name: 'Грабли',       price: 5, tool: true, note: 'сгрести кучу рядом со своей фигурой, без уколов' },
    syringe:  { ic: 'syringe',  name: 'Шприц',        price: 0, tool: true, loot: true, note: 'из листьев: 1 урон врагу в 2 клетках по прямой' },
    potato:   { ic: 'potato',   name: 'Картошка',     price: 2, food: 4, note: '+4 сытости королю' },
    mushroom: { ic: 'mushroom', name: 'Грибы',        price: 3, food: 6, note: '+6 сытости' },
    meat:     { ic: 'meat',     name: 'Мясо',         price: 4, food: 9, note: '+9 сытости' },
    chicken:  { ic: 'chicken',  name: 'Жареная курица', price: 5, food: 14, note: '+14 сытости' }
  };
  const SPELLS = {
    spark: { ic: '⚡', name: 'Искра',         price: 5,  mana: 2, dmg: 1, el: 'bolt',  note: '1 урона' },
    water: { ic: '💧', name: 'Водяной шар',   price: 5,  mana: 2, dmg: 0, el: 'water', area: 1, note: '3×3: мочит на 2 хода' },
    cold:  { ic: '❄️', name: 'Посох холода',  price: 14, mana: 4, dmg: 1, el: 'cold',  area: 1, note: '3×3: 1 урона, мокрым 2 и заморозка' },
    flame: { ic: '🔥', name: 'Посох пламени', price: 12, mana: 5, dmg: 1, el: 'fire',  area: 1, note: '3×3: 1 урона и ещё 1 от огня' },
    storm: { ic: '🌩️', name: 'Посох грозы',   price: 16, mana: 6, dmg: 4, el: 'bolt',  note: '4 урона одной фигуре' },
    heal:  { ic: '💚', name: 'Лечение',       price: 6,  mana: 3, dmg: 3, el: 'heal',  note: '+3 здоровья своей' }
  };
  const WISHES = {                                            // mr. HandSon✌
    money:  { ic: '🪙', name: 'Подкинь монет (+8)',            need: 30, cost: 15 },
    pawn:   { ic: '🪂', name: 'Пришли пешку на парашюте',      need: 45, cost: 20 },
    mana:   { ic: '💠', name: 'Наполни ману',                  need: 25, cost: 10 },
    strike: { ic: '⚔️', name: 'Убери вражескую пешку или коня', need: 65, cost: 40 }
  };
  /* ---------- вещи из Dota 2: меняющийся прилавок за монеты ---------- */
  const DOTA = {                                              // skill — способность
    eul:     { ic: '🌪️', name: 'Еул (веер)', price: 4,  mana: 3, cd: 6, note: 'любая фигура до 3 клеток от твоих 2 хода висит над клеткой. Под неё можно встать. Урон от способностей она получает' },
    blink:   { ic: '🗡️', name: 'Блинк',      price: 10, mana: 2, cd: 6, note: 'прыжок своей фигуры на пустую клетку до 3 клеток (вместо хода)' },
    flask:   { ic: '🧪', name: 'Фласки ×2',  price: 4,  mana: 0, cd: 0, qty: 2, note: '+2 здоровья своей фигуре' },
    dagon:   { ic: '🪄', name: 'Дагон',      price: 12, mana: 3, cd: 5, note: '2 урона вражеской фигуре' },
    midas:   { ic: '✋', name: 'Мидас',      price: 9,  mana: 0, cd: 8, turn: true, note: 'вражеская пешка в радиусе 3 от твоих превращается в 5 монет · тратит ход' },
    requiem: { ic: '👻', name: 'Реквием',    price: 15, mana: 5, cd: 20, skill: true, note: 'заряди фигуру и ходи: после хода из неё по кругу летят до 20 душ на 3 клетки, каждая — 1 урон' },
    thirst:    { ic: '🩸', name: 'Thirst',     price: 3, mana: 0, cd: 0, skill: true, passive: true, note: 'пассивно: враги с 1–2 здоровья всегда видны тебе в темноте' },
    manabreak: { ic: '💥', name: 'Mana Break', price: 3, mana: 0, cd: 0, skill: true, passive: true, note: 'пассивно: берёшь фигуру — её хозяин теряет 1 ману' },
    hook:    { ic: '🪝', name: 'Хук Пуджа',   price: 3.5, mana: 3, cd: 4, skill: true, note: 'целишься сам на 6 клеток: первая фигура на пути получает 2 урона и притягивается вплотную. Своих тянет без урона' },
    charge:  { ic: '🐂', name: 'Разгон Баратрума', price: 5, mana: 3, cd: 6, skill: true, note: 'своя фигура несётся через всё поле к врагу: 1 урон, отталкивает на клетку и оглушает на ход' },
    counter: { ic: '🔰', name: 'Counterspell', price: 5, mana: 2, cd: 5, skill: true, note: 'щит своей фигуре на 2 хода: нацеленное заклинание отражается в того, кто колдовал, и щит тратится' },
    frost:   { ic: '❄️', name: 'Заморозка ЦМ', price: 6, mana: 2, cd: 4, skill: true, note: 'враг в 3 клетках от твоей фигуры 2 хода скован льдом: не ходит, но способности на него и от него действуют' },
    bind:    { ic: '⛓️', name: 'Цепь Гримстроука', price: 8, mana: 4, cd: 8, skill: true, note: 'связывает двух врагов (до 2 клеток друг от друга) на 4 хода: урон одному получает и второй. Если один умер — второй получает 1 урон' },
    solar:   { ic: '☀️', name: 'Solar Guardian', price: 8, mana: 4, cd: 8, skill: true, note: 'фигура отмечает точку не на чужой стороне: там свет. В начале твоего хода она прыгает туда и бьёт всех врагов в зоне на 1. Сбить: сдвинуть, оглушить, заморозить или убить заклинателя' },
    arena:   { ic: '🔱', name: 'Арена Марса', price: 8, mana: 4, cd: 8, skill: true, note: 'арена вокруг соседней с фигурой клетки на 4 хода: обычным ходом не войти, не выйти и не пройти сквозь. Королям можно' },
    remnant: { ic: '🔥', name: 'Fire Remnant', price: 9, mana: 2, cd: 1, skill: true, note: 'огненный клон короля в 3 клетках от фигуры, по одному за ход (не тратя ход), до 3 штук. В комплекте Activate Fire Remnant' },
    infest:  { ic: '🪱', name: 'Infest', price: 10, mana: 4, cd: 10, skill: true, note: 'фигура залезает в соседнюю и лечится на 1 за ход. Выход не тратит ход: 2 урона, а при остатке в 1 хп разрывает' },
    sunder:  { ic: '🔄', name: 'Sunder', price: 8, mana: 4, cd: 6, skill: true, note: 'своя фигура меняется процентом здоровья с любой фигурой в 2 клетках' },
    spellsteal:{ ic: '🎭', name: 'Spell Steal', price: 13, mana: 1, cd: 8, skill: true, note: 'крадёт у вражеского короля последнюю способность его цвета на 10 твоих ходов. Мана и отдых как у оригинала, украденная одна' },
    bomb:    { ic: '💣', name: 'Мина Течиса', price: 11, mana: 1, cd: 4, skill: true, note: 'невидимая мина в 2 клетках от фигуры, ход не тратит. Враг шагнул в 2 клетках от неё: 1 урон всем врагам вокруг. 3 заряда' },
    tempest: { ic: '🌩️', name: 'Tempest Double', price: 14, mana: 4, cd: 12, skill: true, note: 'теневая копия своей фигуры на 7 твоих ходов. Ходит как оригинал, но не дальше 5 клеток от него' },
    fist:    { ic: '🤜', name: 'Fist of Death', price: 17, mana: 4, cd: 10, skill: true, note: 'огненная молния по врагу в 2 клетках от твоей фигуры. 1 урон (отдых растёт вместе с уроном); добил — урон растёт до конца партии (после 3 нужно по два добивания на +1)' },
    culling: { ic: '🪓', name: 'Culling Blade', price: 17, mana: 3, cd: 10, skill: true, note: 'топор по врагу на 1–2 клетки по прямой или диагонали: пешке 2 урона, остальным 3. Добил — отдыха нет' },
    chaos:   { ic: '☄️', name: 'Chaotic Offering', price: 16, mana: 5, cd: 20, skill: true, note: 'фигура чертит круг рядом, в начале твоего следующего хода там встаёт огненный голем (10 здоровья, ходит как король, берёт его только король). Сбить: сдвинуть, оглушить или убить заклинателя. Отдых начинается, когда голем погиб Голем живёт 10 твоих ходов и догорает.' },
    echo:    { ic: '🌋', name: 'Echo Slam', price: 20, mana: 5, cd: 22, skill: true, note: 'удар по земле вокруг своей фигуры (радиус 3): каждый враг в круге получает от 1 до 5 урона — чем их больше, тем сильнее' },
    activate:{ ic: '☄️', name: 'Activate Remnant', price: 0, mana: 3, cd: 4, skill: true, hidden: true, note: 'фигура летит по клонам и взрывает их: 2 урона вокруг, после каждого можно остаться. Тратит ход' }
  };
  const MINE = { max: 3, regen: 4, range: 2 };
  const STOCK = { midas: 3, every: 16, skills: 4, air: 2, range: 3, souls: 20, hit: .55, hook: 6 };
  const SIDE = [
    { name: 'Белые', sp: 'w', col: '#f3efe2' }, { name: 'Красные', sp: 'r', col: '#e8463c' },
    { name: 'Чёрные', sp: 'b', col: '#8a8f9c' }, { name: 'Фиолетовые', sp: 'v', col: '#a660eb' }
  ];
  const N = 14, KEY = 'spg-four-v4';
  const BASE = SIDE.map(s => ({ name: s.name, col: s.col, sp: s.sp }));
  const ULT = { gojo: { every: 33, souls: 6, left: 5 }, sukuna: { every: 33, souls: 6, left: 5 }, mahito: { every: 36, souls: 8, left: 4 }, higuruma: { every: 40, souls: 4, left: 7 }, yuta: { every: 20, souls: 6, left: 6 } };
  const YUTA = { cd: 8, after: 4, fast: 3, range: 4, push: 3, seal: 5, swords: 3, every: 2 };
  const TECH = { gojo: 'Бесконечность', sukuna: 'Разрез', mahito: 'Праздная трансфигурация', higuruma: 'Конфискация' };
  const COURT = { reach: 4, need: 3, perPoint: 5, swordCd: 4, fineMin: 1, fineMax: 200, fineCd: 3 };
  const PLEAS = ['Покорбить', 'Молчание', 'Отрицание'];
  const FINES = ['Конь припаркован в неположенном месте', 'Убийство пешки без лицензии', 'Переход доски по диагонали на красный', 'Неуплата налога на слона', 'Шум ладьёй после отбоя', 'Оскорбление короля взглядом', 'Мусор на клетке e4'];
  const STUN = 5, MUT = { mv: 4, hit: 2 };                      // радиус 0.2 у Годжо; клетки мутанта
  let biting = false;                                          // разрез гробницы бьёт сквозь купол
  const DIR = [[-1, 0], [0, 1], [1, 0], [0, -1]];            // куда ходят пешки каждого цвета
  const rc = i => [Math.floor(i / N), i % N], at = (r, c) => r * N + c;
  const valid = (r, c) => r >= 0 && c >= 0 && r < N && c < N && ((r >= 2 && r <= 11 && c >= 2 && c <= 11) || ((r < 2 || r > 11) && c >= 3 && c <= 10) || ((c < 2 || c > 11) && r >= 3 && r <= 10));
  const CELLS = []; for (let i = 0; i < N * N; i++) if (valid(...rc(i))) CELLS.push(i);
  const pawnLine = o => Array.from({ length: 8 }, (_, k) => o === 0 ? at(12, 3 + k) : o === 2 ? at(1, 3 + k) : o === 1 ? at(3 + k, 1) : at(3 + k, 12));
  const startPawn = (o, r, c) => o === 0 ? r === 12 : o === 1 ? c === 1 : o === 2 ? r === 1 : c === 12;
  const promo = (o, r, c) => o === 0 ? r <= 2 : o === 1 ? c >= 11 : o === 2 ? r >= 11 : c <= 2;
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(ORTH);

  /* вместо смайликов — те же картинки монет и кристаллов, что и в основной игре */
  const ic = t => String(t).replace(/🪙/g, '<img class="ic" alt="монет" src="png/money.png">').replace(/💜/g, '<img class="ic" alt="кристаллов" src="png/shard.png">');
  let net = null;                                             // сетевая партия: {p, host, spec}
  const isH = k => (S.humans || [S.human]).includes(k);
  const botsHere = () => !net || net.host;
  let S = null, sel = -1, targets = [], aim = null, timer = 0, root = null, sheet = null, startSeason = 0, fineAt = -1, courtAt = 0, morphFor = null;
  const $ = s => root.querySelector(s);
  const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];

  /* ---------- ходы ---------- */
  /* поле 5×5 без углов: арена и Solar Guardian */
  const inField = (c, i) => { const [r, x] = rc(c), [y, z] = rc(i), dr = Math.abs(r - y), dc = Math.abs(x - z); return dr <= 2 && dc <= 2 && !(dr === 2 && dc === 2); };
  function fenced(i, to) {                                    // стены арены: не войти, не выйти, не пройти сквозь
    const [r, c] = rc(i), [y, x] = rc(to), dr = y - r, dc = x - c, line = !dr || !dc || Math.abs(dr) === Math.abs(dc);
    return S.arenas.some(a => {
      const start = inField(a.i, i), n = line ? Math.max(Math.abs(dr), Math.abs(dc)) : 1;
      for (let k = 1; k <= n; k++) if (inField(a.i, line ? at(r + Math.sign(dr) * k, c + Math.sign(dc) * k) : to) !== start) return true;
      return false;
    });
  }
  /* ---- домены (расширение территории): номер домена, в котором лежит клетка, или -1 ---- */
  const dom = i => { const a = S && S.domain; if (a) for (let k = 0; k < a.length; k++) if (inField(a[k].i, i)) return k; return -1; };
  const shut = i => !!(S && S.domain && S.domain.length) && dom(i) >= 0;
  function blocked(i, to) {                                   // снаружи купол — стена: не войти и не пройти сквозь
    const [r, c] = rc(i), [y, x] = rc(to), dr = y - r, dc = x - c, line = !dr || !dc || Math.abs(dr) === Math.abs(dc), n = line ? Math.max(Math.abs(dr), Math.abs(dc)) : 1;
    for (let k = 1; k <= n; k++) if (dom(line ? at(r + Math.sign(dr) * k, c + Math.sign(dc) * k) : to) >= 0) return true;
    return false;
  }
  function moves(b, i, attackOnly) {
    if (S && S.domain && S.domain.length) {
      const z = dom(i);
      if (z >= 0) {                                           // только у Годжо все, кроме королей, замирают
        if (kindAt(i) !== 'gojo') return boardMoves(b, i, attackOnly).filter(to => dom(to) === z);
        return b[i].t !== 'K' ? [] : freeMoves(b, i, attackOnly).filter(to => dom(to) === z);
      }
      return boardMoves(b, i, attackOnly).filter(to => !blocked(i, to));
    }
    return boardMoves(b, i, attackOnly);
  }
  function boardMoves(b, i, attackOnly) {
    const out = freeMoves(b, i, attackOnly);
    const res = S && S.arenas && S.arenas.length && b[i].t !== 'K' ? out.filter(to => !fenced(i, to)) : out;
    if (b[i].t !== 'K') for (let k = res.length - 1; k >= 0; k--) if (b[res[k]] && b[res[k]].t === 'G') res.splice(k, 1);   // голема берёт только король
    if (!b[i].tw) return res;                                  // копия и оригинал не расходятся дальше 5 клеток
    const j = CELLS.find(k => k !== i && b[k] && b[k].tw === b[i].tw);
    return j == null ? res : res.filter(to => apart(to, j) <= TETHER);
  }
  const TETHER = 5, apart = (a, b) => { const [r, c] = rc(a), [y, x] = rc(b); return Math.hypot(r - y, c - x); };
  function freeMoves(b, i, attackOnly) {
    const p = b[i], [r, c] = rc(i), out = [];
    const free = (y, x) => valid(y, x) && !b[at(y, x)];
    const foe = (y, x) => valid(y, x) && b[at(y, x)] && b[at(y, x)].o !== p.o;
    if (p.t === 'P' && p.mv) {                                 // мутант Махито: свои клетки хода и взятия
      for (const [y, x] of p.mv) if (!attackOnly && free(r + y, c + x)) out.push(at(r + y, c + x));
      for (const [y, x] of p.hit) if (attackOnly ? valid(r + y, c + x) : foe(r + y, c + x)) out.push(at(r + y, c + x));
      return out;
    }
    if (p.t === 'P') {
      const [dr, dc] = DIR[p.o], side = dr ? [0, 1] : [1, 0];
      for (const s of [1, -1]) { const y = r + dr + side[0] * s, x = c + dc + side[1] * s; if (attackOnly ? valid(y, x) : foe(y, x)) out.push(at(y, x)); }
      if (!attackOnly && free(r + dr, c + dc)) {
        out.push(at(r + dr, c + dc));
        if (startPawn(p.o, r, c) && free(r + 2 * dr, c + 2 * dc)) out.push(at(r + 2 * dr, c + 2 * dc));
      }
      return out;
    }
    const slide = p.t === 'B' ? DIAG : p.t === 'R' ? ORTH : p.t === 'Q' ? ALL : null;
    if (slide) { for (const [dr, dc] of slide) for (let k = 1; ; k++) { const y = r + dr * k, x = c + dc * k; if (!valid(y, x)) break; const q = b[at(y, x)]; if (!q) { out.push(at(y, x)); continue; } if (q.o !== p.o) out.push(at(y, x)); break; } return out; }
    for (const [dr, dc] of p.t === 'N' ? KNIGHT : ALL) { const y = r + dr, x = c + dc; if (free(y, x) || foe(y, x)) out.push(at(y, x)); }
    return out;
  }
  const golems = {};                                          // голема рисуем сами: камни, огонь и глаза цвета хозяина
  const art = (o, t) => t !== 'G' ? 'png/' + SIDE[o].sp + t + '.png' + (SIDE[o].tint ? '#' + SIDE[o].tint : '') : golems[SIDE[o].col] || (golems[SIDE[o].col] = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M22 34C14 18 26 14 28 4c8 8 6 14 12 14 2-8 8-10 10-18 6 8 4 14 12 18 6-2 4-10 10-14 0 10 14 16 6 32z" fill="#ff7a00"/><path d="M32 30c0-8 6-10 8-18 4 6 6 8 10 2 2 8 8 6 12 2-2 8 6 10 4 16z" fill="#ffd23a"/>' +
    '<g fill="#3a2420" stroke="' + SIDE[o].col + '" stroke-width="3" stroke-linejoin="round"><path d="M34 26l16-6 16 6 4 18-10 10H40L30 44z"/><path d="M28 52l22 4 22-4 6 18-12 14H34L22 70z"/><path d="M26 40L10 46 4 66l8 14 14-4-4-12 10-12zM74 40l16 6 6 20-8 14-14-4 4-12-10-12z"/><path d="M36 84l-6 14h16l4-12zM64 84l6 14H54l-4-12z"/></g>' +
    '<path d="M38 36l9 4-9 3zM62 36l-9 4 9 3z" fill="#ffe94a"/><path d="M41 48l5-3 4 4 4-4 5 3M36 64l10 6 4-8 6 12 9-8M16 60l6 6M84 60l-6 6" fill="none" stroke="#ff8a1c" stroke-width="3" stroke-linecap="round"/></svg>'));
  const kingAt = (b, o) => CELLS.find(i => b[i] && b[i].o === o && b[i].t === 'K');
  const threatened = (b, sq, o) => CELLS.some(i => b[i] && b[i].o !== o && moves(b, i, true).includes(sq));
  const inCheck = (b, o) => {
    const k = kingAt(b, o); if (k == null) return false;
    if (S && S.domain && S.domain.length && (dom(k) >= 0) !== !!S.dphase) return false;   // шах из другой «комнаты» решается в свою фазу
    return threatened(b, k, o);
  };
  function legalFrom(i) {
    const b = S.b, p = b[i]; if (!p || p.frozen > 0 || S.free != null) return [];
    if (shut(i) !== !!S.dphase) return [];                     // сначала ход на доске, потом в домене
    if (S.dphase && (p.o !== S.turn || courtPending(p.o))) return [];   // в суде не ходят, а отвечают
    return moves(b, i).filter(to => { const nb = b.slice(); nb[to] = nb[i]; nb[i] = null; return !inCheck(nb, p.o); });
  }
  const kindAt = i => { const z = shut(i) ? dom(i) : -1; return z < 0 ? '' : S.domain[z].k || 'gojo'; };
  const inShrine = o => CELLS.some(i => S.b[i] && S.b[i].o === o && kindAt(i) === 'sukuna');
  const inDomain = o => { if (S.alive[o] && courtPending(o)) return true; if (!S.domain || !S.domain.length || !S.alive[o]) return false; if (CELLS.some(i => S.b[i] && S.b[i].o === o && shut(i) && kindAt(i) !== 'gojo')) return true; const k = kingAt(S.b, o); return k != null && dom(k) >= 0 && !(S.b[k].frozen > 0); };
  const courtRole = o => !S.court ? -1 : S.court.o === o ? 0 : S.court.t === o ? 1 : -1;
  const courtPending = o => { const r = courtRole(o); return r >= 0 && S.court.pick[r] == null; };
  const sealed = o => !!(S.seal && S.seal[o] > 0);
  const allLegal = o => { const out = []; for (const i of CELLS) if (S.b[i] && S.b[i].o === o) for (const to of legalFrom(i)) out.push([i, to]); return out; };

  /* ---------- новая партия ---------- */
  const piece = (o, t) => ({ o, t, candle: 0, boots: 0, sink: 0, hp: RULES.hp[t] || 0, frozen: 0, wet: 0, burn: 0, warm: 0 });
  function newGame(human, humans) {
    FourNet.close(); FourGhost.close();
    const b = Array(N * N).fill(null), back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    for (let k = 0; k < 8; k++) {
      b[at(13, 3 + k)] = piece(0, back[k]); b[at(0, 3 + k)] = piece(2, back[7 - k]);
      b[at(3 + k, 0)] = piece(1, back[k]); b[at(3 + k, 13)] = piece(3, back[7 - k]);
    }
    for (let o = 0; o < 4; o++) for (const i of pawnLine(o)) b[i] = piece(o, 'P');
    const four = v => [v, v, v, v];
    S = { id: Date.now(), human, humans: humans || [human], b, turn: 0, ply: 0, alive: four(true), money: four(RULES.money), cry: four(0), mana: four(RULES.mana), own: [[], [], [], []],
      contracts: [], miners: [], coins: [], crystals: [], missile: null, favor: four(10), flight: four(null), bank: [], flies: [], fresh: [],
      start: startSeason, pick: { got: [null, null, null, null] }, chars: [null, null, null, null], ult: four(0), domain: [], dphase: false, cut: null, free: null, blocked: false, mfx: [], court: null, seal: four(0), sword: four(null), fines: [[], [], [], []], fineCd: four(0), yk: four(null), blades: [], blade: four(null), piles: [], puddles: [], bees: [], lamps: [], rain: 0, bliz: 0, honey: 0, food: four(RULES.food), hn: four(0), starve: four(0), inv: [{}, {}, {}, {}], cd: [{}, {}, {}, {}], letters: [[], [], [], []], spells: four(null), stolen: four(null), fod: four(1), chan: [], golem: four(0), rise: null, mines: [], mn: four(null), trail: [], blast: null, souls: four(0), dota: [{}, {}, {}, {}], stock: null, fx: null, air: [], armed: null, bonds: [], arenas: [], solar: [], rem: [], dive: null, log: [], last: null, over: null };
    restock(true);
    for (let i = 0; i < 4; i++) { spawn('coins'); }
    startOfSeason();
    sel = -1; aim = null; applySides(); say('Выбор персонажей.'); FourChar.reset(); save(); render(); next(false);
  }
  /* ---------- персонажи ---------- */
  function applySides() {                                     // цвет игрока зависит от персонажа
    const n = {}, ch = (S && S.chars) || [];
    SIDE.forEach((s, o) => {
      Object.assign(s, BASE[o], { tint: '' });
      const c = ch[o]; if (!c) return;
      const k = n[c] || 0; n[c] = k + 1; Object.assign(s, FourChar.looks(c)[k], { sp: 'w' });
    });
  }
  function pickChar(o, ch) {
    if (!S || !S.pick || !FourChar.has(ch) || S.pick.got[o] || S.pick.got.includes(ch) || !S.humans.includes(o)) return;
    S.pick.got[o] = ch; if (!beginMatch()) { save(); render(); }
  }
  function beginMatch() {                                     // все люди выбрали — начинаем
    if (!S || !S.pick || S.humans.some(k => k >= 0 && !S.pick.got[k])) return false;
    S.chars = S.pick.got.slice(); S.pick = null;
    const spare = FourChar.ids().filter(id => !S.chars.includes(id)).sort(() => Math.random() - .5), bots = [];
    for (let o = 0; o < 4; o++) if (!S.chars[o]) { S.chars[o] = spare.shift() || null; if (S.chars[o]) bots.push(o); }   // боты берут после людей, без повторов
    applySides(); for (const o of bots) say('🤖 Бот берёт: ' + FourChar.charName(S.chars[o]) + ' — ' + SIDE[o].name.toLowerCase()); pin(); say('Партия началась. Первыми ходят ' + SIDE[0].name.toLowerCase() + '.'); save(); render(); next(false); return true;
  }
  /* ---------- ульта Годжо ---------- */
  const ownDomain = o => (S.domain || []).find(a => a.o === o);
  function ultWhy(o) {                                        // почему нельзя (пусто — можно)
    const ch = S.chars && S.chars[o]; if (!ch) return 'нет персонажа';
    if (sealed(o)) return 'техника отобрана';
    const u = ULT[ch], d = ownDomain(o), k = kingAt(S.b, o);
    if (ch === 'higuruma' && S.court) return 'суд уже идёт';
    if (ch === 'yuta' && !d && yk(o).after > 0) return 'ульта ещё идёт';
    if (S.free != null) return 'сначала выбери фигуру';
    if (d) return ch === 'sukuna' || ch === 'yuta' ? 'домен уже открыт' : ch === 'mahito' && d.left < u.left ? '0.2 только в первый ход домена' : '';
    if (S.ult[o] < u.every) return 'заряд ' + S.ult[o] + '/' + u.every;
    if (S.souls[o] < u.souls) return 'нужно душ: ' + u.souls;
    if (k == null || S.b[k].frozen > 0) return 'король не может';
    if (S.dphase) return 'сначала закончи ход в домене';
    if (shut(k) || S.domain.some(a => CELLS.some(c => inField(a.i, c) && inField(k, c)))) return 'рядом уже есть домен';
    if (inCheck(S.b, o)) return 'сначала уйди из-под шаха';
    if (ch === 'higuruma' && !nearFoes(o).length) return 'в 4 клетках от короля нет фигур врага';
    if (ch === 'higuruma' && !courtTargets(o).length) return 'сначала выпиши штраф тому, чья фигура рядом';
    return '';
  }
  function useUlt(o) {
    if (S.turn !== o || S.pick || ultWhy(o)) return;
    if (S.chars[o] === 'higuruma') {
      if (isH(o)) { sel = -1; aim = aim === 'court' ? null : 'court'; targets = aim ? courtCells(o) : []; if (aim) toast('Выбери фигуру врага рядом с королём'); return render(); }
      const t = pick(courtTargets(o)); return openCourt(o, t, rnd(S.fines[t].length)); }
    const ch = S.chars[o], d = ownDomain(o), k = kingAt(S.b, o);
    sel = -1; targets = []; aim = null;
    if (d) {                                                  // 0.2: закрыть домен
      S.domain.splice(S.domain.indexOf(d), 1);
      S.cut = { id: S.id + ':' + S.ply + ':c' + o, k: 'close', o, ch };
      if (ch === 'mahito') {                                  // теперь можно переделать любую фигуру на доске
        S.free = o; say('🫳 ' + SIDE[o].name + ': 0.2 домейн — выбери любую фигуру на доске'); save(); return render();
      }
      for (const i of CELLS) { const p = S.b[i]; if (!p || i === k || k == null || !near(k, i, STUN)) continue; p.frozen = Math.max(p.frozen || 0, p.o === o ? 2 : 1); p.stun = 1; p.root = 0; }
      say('🤞 ' + SIDE[o].name + ': 0.2 домейн — все рядом с королём оглушены');
      return endTurn();
    }
    S.souls[o] -= ULT[ch].souls; S.ult[o] = 0;
    S.domain.push({ o, i: k, left: ULT[ch].left, k: ch });
    S.cut = { id: S.id + ':' + S.ply + ':o' + o, k: 'open', o, ch };
    say('🌌 ' + SIDE[o].name + ': расширение территории — ' + FourChar.ultName(ch)); FourNet.hype(o, 25);
    if (ch === 'yuta') { yk(o).cd = 0; yk(o).after = 0; S.blade[o] = null; S.domain[S.domain.length - 1].t = 0; spawnBlades(o, 2); }
    endTurn();
  }
  /* ---------- Хигурума: штрафы, суд, клинок ---------- */
  function pin() {                                            // пассивка: порядочность всегда 10000
    if (S && S.chars) S.chars.forEach((c, o) => { if (c === 'higuruma' && !sealed(o)) { FourNet.score(o); S.web.sc[o] = 10000; } });
  }
  const canFine = o => !!S.chars && S.chars[o] === 'higuruma' && !sealed(o) && !(S.fineCd[o] > 0) && S.alive[o] && !S.court;
  const clean = text => FourNet.censor(String(text || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)).out;
  function doFine(o, t, text, sum) {
    const why = clean(text), n = Math.round(+sum);
    if (!canFine(o) || S.turn !== o || t === o || !S.alive[t] || !why || S.fines[t].length >= 5) return false;
    if (!(n >= COURT.fineMin && n <= COURT.fineMax)) return false;
    S.fines[t].push(why); S.fineCd[o] = COURT.fineCd + 1; FourNet.fine(t, n); FourNet.hype(o, 6); FourNet.hype(t, 6);
    say('🧾 ' + SIDE[t].name + ': штраф −' + n + ' — ' + why); mfx({ k: 'fine', i: CELLS[0], t, n }); pin(); save(); render();
    return true;
  }
  /* враг подходит под суд: есть штраф, его король на доске и не в куполе, а его фигура в 4 клетках от твоего короля */
  const nearFoes = o => { const k = kingAt(S.b, o); return k == null ? [] : CELLS.filter(i => S.b[i] && S.b[i].o !== o && !shut(i) && near(k, i, COURT.reach)); };
  const triable = t => { if (!S.alive[t] || !(S.fines[t] || []).length) return false; const kt = kingAt(S.b, t); return kt != null && !shut(kt); };
  const courtCells = o => nearFoes(o).filter(i => triable(S.b[i].o));   // фигуры, по которым можно вызвать в суд их короля
  const courtTargets = o => [...new Set(courtCells(o).map(i => S.b[i].o))];
  function openCourt(o, t, f) {
    if (S.turn !== o || ultWhy(o) || !courtTargets(o).includes(t) || !S.fines[t][f]) return;
    const kj = kingAt(S.b, o), kt = kingAt(S.b, t);
    S.souls[o] -= ULT.higuruma.souls; S.ult[o] = 0; sheet = null; FourNet.hype(o, 25); FourNet.hype(t, 15);
    S.court = { o, t, left: ULT.higuruma.left, score: 0, fine: S.fines[t].splice(f, 1)[0], pick: [null, null], kj: { i: kj, p: S.b[kj] }, kt: { i: kt, p: S.b[kt] } };
    if (S.armed && (S.armed.i === kj || S.armed.i === kt)) S.armed = null;
    S.b[kj] = null; S.b[kt] = null;
    S.cut = { id: S.id + ':' + S.ply + ':o' + o, k: 'open', o, ch: 'higuruma' };
    say('⚖️ ' + SIDE[o].name + ': расширение территории — суд. Подсудимый: ' + SIDE[t].name);
    endTurn();
  }
  function returnKing(k) {                                    // король возвращается из суда: на своё место или рядом, не под удар
    if (!k || !S.alive[k.p.o]) return;
    const [r, c] = rc(k.i), far = i => { const [y, x] = rc(i); return Math.hypot(y - r, x - c); };
    const free = CELLS.filter(i => !S.b[i] && !airAt(i) && !shut(i)).sort((a, b) => far(a) - far(b));
    const safe = free.find(i => { const nb = S.b.slice(); nb[i] = k.p; return !threatened(nb, i, k.p.o); });
    const to = safe != null ? safe : free[0]; S.b[to] = k.p; k.p.sink = 0; collect(to, k.p.o);
  }
  function plead(o, x) {
    if (!courtPending(o) || S.turn !== o || !S.dphase || !PLEAS[x]) return;
    const c = S.court; c.pick[courtRole(o)] = x;
    const [j, d] = c.pick;
    if (j != null && d != null) {
      if (j === d) c.score = j === 0 ? COURT.need : c.score + 1;
      c.left--; c.pick = [null, null];
      mfx({ k: 'verdict', i: CELLS[0], j, d, score: c.score, left: c.left, o: c.o, t: c.t });
      say('⚖️ Суд: ' + PLEAS[j] + ' / ' + PLEAS[d] + (j === d ? ' — совпало' : ' — мимо') + ' (' + c.score + '/' + COURT.need + ')');
      if (c.score >= COURT.need || c.left <= 0) closeCourt(c.score >= COURT.need);
    }
    endTurn();
  }
  function closeCourt(win) {
    const c = S.court; S.court = null;
    returnKing(c.kj); returnKing(c.kt);
    if (!win) return say('⚖️ Суд распался: приговора нет');
    const turns = COURT.perPoint * c.score;
    S.seal[c.t] = turns + (S.turn === c.t ? 1 : 0);
    S.domain = S.domain.filter(a => a.o !== c.t); tidy();
    S.sword[c.o] = { left: turns + (S.turn === c.o ? 1 : 0), cd: 0 };
    say('⚖️ Виновен! ' + SIDE[c.t].name + ': техника отобрана на ' + turns + ' ходов');
  }
  const swordTargets = o => !(S.sword && S.sword[o]) || S.sword[o].cd > 0 ? [] : CELLS.filter(k => {
    const p = S.b[k]; if (!p || p.o === o || shut(k) || (isH(o) && hidden(k))) return false;
    if (!CELLS.some(m => S.b[m] && S.b[m].o === o && near(m, k, 1))) return false;
    const nb = S.b.slice(); nb[k] = null; return !inCheck(nb, o);
  });
  function swing(o, i) {
    if (S.turn !== o || !swordTargets(o).includes(i)) return;
    S.sword[o].cd = COURT.swordCd + 1; sel = -1; targets = []; aim = null;
    mfx({ k: 'sword', i }); say('🗡 ' + SIDE[o].name + ': клинок правосудия'); S.last = [i];
    kill(i, o, 'клинок правосудия'); endTurn();
  }
  /* ---------- Юта: копирование и катаны ---------- */
  const yk = o => { S.yk = S.yk || [null, null, null, null]; return S.yk[o] || (S.yk[o] = { got: [], last: null, sel: null, cd: YUTA.cd }); };
  const isYuta = o => !!(S.chars && S.chars[o] === 'yuta');
  const yutaDome = o => { const d = ownDomain(o); return d && d.k === 'yuta' ? d : null; };
  const boosted = o => isYuta(o) && !sealed(o) && (!!yutaDome(o) || yk(o).after > 0);   // ульта: домен, а потом ещё несколько ходов без купола
  const tech = o => (boosted(o) && yk(o).sel) || yk(o).last;
  function learn(by, p) {                                     // убил фигуру чужого короля — запомнил его технику
    if (by == null || by === p.o || !isYuta(by)) return;
    const ch = S.chars[p.o]; if (!TECH[ch]) return;
    const m = yk(by); m.last = m.sel = ch;
    if (m.got.includes(ch)) return;
    m.got.push(ch);
    const k = kingAt(S.b, by); mfx({ k: 'learn', i: k == null ? CELLS[0] : k, o: by, ch });
    say('💗 ' + SIDE[by].name + ': скопирована техника — ' + TECH[ch]);
  }
  function copyWhy(o) {
    if (!isYuta(o)) return 'нет персонажа';
    if (sealed(o)) return 'техника отобрана';
    if (!tech(o)) return 'сначала убей фигуру чужого короля';
    if (yk(o).cd > 0) return 'отдых ' + yk(o).cd;
    if (S.free != null || courtPending(o)) return 'сейчас нельзя';
    return '';
  }
  const spent = o => { FourNet.hype(o, 6); yk(o).cd = (boosted(o) ? YUTA.fast : YUTA.cd) + 1; };
  const here = i => shut(i) === !!S.dphase;                    // на доске бьём по доске, в домене — по домену
  const vacant = (j, t) => valid(...rc(j)) && !S.b[j] && !airAt(j) && shut(j) === shut(t);
  function pullTo(from, t) {                                   // Синий: вплотную к тому, кто кастует
    if (near(from, t, 1)) return t;
    const [r, c] = rc(t), far = j => { const [y, x] = rc(j); return Math.hypot(y - r, x - c); };
    const free = CELLS.filter(j => near(from, j, 1) && vacant(j, t)).sort((x, y) => far(x) - far(y));
    return free.length ? free[0] : t;
  }
  function pushTo(from, t, max) {                              // отброс по прямой, пока свободно
    const [r, c] = rc(from), [y, x] = rc(t), dr = Math.sign(y - r), dc = Math.sign(x - c);
    let to = t;
    if (dr || dc) for (let k = 1; k <= max; k++) { const a = y + dr * k, b = x + dc * k; if (!valid(a, b) || !vacant(at(a, b), t)) break; to = at(a, b); }
    return to;
  }
  const copyDest = (m, from, t) => m === 'b' ? pullTo(from, t) : pushTo(from, t, m === 's' ? N : YUTA.push);
  const safeShift = (o, t, to, dmg) => { const nb = S.b.slice(), p = nb[t]; nb[t] = null; if (p.hp > dmg) nb[to] = p; return !inCheck(nb, o); };
  const copyTargets = (o, m, from) => CELLS.filter(t => enemy(o, t) && here(t) && !(isH(o) && hidden(t)) && near(from, t, m === 's' ? 1 : YUTA.range) && safeShift(o, t, copyDest(m, from, t), m === 's' ? 4 : 2));
  const casters = (o, m) => CELLS.filter(i => { const p = S.b[i]; return p && p.o === o && here(i) && !(p.frozen > 0) && (m === 'm' ? p.t === 'P' : copyTargets(o, m, i).length > 0); });
  function shove(t, to, dmg, o) {                              // сдвинуть и ранить
    const p = S.b[t]; if (to !== t) { S.b[to] = p; S.b[t] = null; if (S.armed && S.armed.i === t) S.armed.i = to; p.sink = 0; collect(to, p.o); }
    if (S.b[to] !== p) return;
    biting = true; hurt(to, dmg, o); biting = false;
  }
  function copyHit(o, m, from, t) {
    const need = m === 's' ? 'sukuna' : 'gojo';
    if (S.turn !== o || copyWhy(o) || tech(o) !== need || !casters(o, m).includes(from) || !copyTargets(o, m, from).includes(t)) return;
    const to = copyDest(m, from, t); spent(o); sel = -1; targets = []; aim = null; S.last = [from, to];
    mfx({ k: m === 'b' ? 'blue' : m === 'r' ? 'red' : 'cleave', i: to });
    say('💗 ' + SIDE[o].name + ': ' + (m === 'b' ? 'Синий' : m === 'r' ? 'Красный' : TECH.sukuna));
    shove(t, to, m === 's' ? 4 : 2, o); endTurn();
  }
  function confiscate(o, t, n, why) {                          // отобрать технику на 5 ходов
    S.seal[t] = Math.max(S.seal[t], YUTA.seal + (S.turn === t ? 1 : 0));
    S.domain = S.domain.filter(a => a.o !== t); tidy(); if (isYuta(t)) yk(t).after = 0;
    if (n) { FourNet.fine(t, n); mfx({ k: 'fine', i: CELLS[0], t, n }); say('🧾 ' + SIDE[t].name + ': штраф −' + n + ' — ' + why); }
    say('⚖️ ' + SIDE[t].name + ': техника отобрана на ' + YUTA.seal + ' ходов'); pin();
  }
  function copyFine(o, t, text, sum) {
    const why = clean(text), n = Math.round(+sum);
    if (S.turn !== o || copyWhy(o) || tech(o) !== 'higuruma' || t === o || !S.alive[t] || !why || !(n >= COURT.fineMin && n <= COURT.fineMax)) return false;
    spent(o); sheet = null; confiscate(o, t, n, why); endTurn();
    return true;
  }
  /* ---- катаны: лежат в домене, берёт только хозяин, по одной ---- */
  function tidy() {                                            // домен кончился — мечи пропадают
    const live = o => (S.domain || []).some(a => a.o === o && a.k === 'yuta');
    S.blades = (S.blades || []).filter(x => live(x.o));
    S.blade = (S.blade || [null, null, null, null]).map((k, o) => live(o) ? k : null);
  }
  function spawnBlades(o, n) {
    const d = yutaDome(o); if (!d) return;
    S.blades = S.blades || [];
    for (let k = 0; k < n && S.blades.length < YUTA.swords; k++) {
      const free = CELLS.filter(i => inField(d.i, i) && !S.b[i] && !airAt(i) && !S.blades.some(x => x.i === i));
      if (!free.length) return;
      S.blades.push({ o, i: pick(free), k: pick(Object.keys(TECH)) });
    }
  }
  function grab(i) {
    const p = S.b[i], k = (S.blades || []).findIndex(x => x.i === i);
    if (!p || k < 0 || S.blades[k].o !== p.o || (S.blade && S.blade[p.o])) return;
    S.blade = S.blade || [null, null, null, null]; S.blade[p.o] = S.blades.splice(k, 1)[0].k;
    say('🗡 ' + SIDE[p.o].name + ' подобрали катану: ' + TECH[S.blade[p.o]]);
  }
  const bladeFrom = (o, d) => { const k = kingAt(S.b, o); return k != null && inField(d.i, k) ? k : d.i; };
  function bladeTargets(o) {
    const d = yutaDome(o), kind = S.blade && S.blade[o]; if (!d || !kind || !S.dphase || S.turn !== o || courtPending(o)) return [];
    return CELLS.filter(i => {
      const p = S.b[i]; if (!p || !inField(d.i, i)) return false;
      if (kind === 'higuruma') return p.o !== o;
      if (kind === 'gojo') return enemy(o, i) && safeShift(o, i, pushTo(bladeFrom(o, d), i, YUTA.push), 2);
      if (p.t === 'K') return false;
      if (kind === 'mahito') return p.t !== 'G';
      const nb = S.b.slice(); if (p.hp <= 2) nb[i] = null; return !inCheck(nb, o);
    });
  }
  function useBlade(o, i) {                                    // i < 0 — приговор на себя
    const d = yutaDome(o), kind = S.blade && S.blade[o]; if (!d || !kind || S.turn !== o || !S.dphase) return;
    if (i < 0 ? kind !== 'higuruma' : !bladeTargets(o).includes(i)) return;
    if (kind === 'mahito') { morphFor = { i, by: 'blade' }; FourChar.morphOpen(i); return render(); }
    S.blade[o] = null; sel = -1; targets = []; aim = null; FourNet.hype(o, 8);
    say('🗡 ' + SIDE[o].name + ': удар катаной — ' + TECH[kind]);
    if (i < 0) { FourNet.score(o); S.web.sc[o] = 10000; say('⭐ ' + SIDE[o].name + ': порядочность максимальная'); return endTurn(); }
    S.last = [i]; mfx({ k: 'sword', i });
    if (kind === 'higuruma') confiscate(o, S.b[i].o);
    else if (kind === 'gojo') shove(i, pushTo(bladeFrom(o, d), i, YUTA.push), 2, o);
    else { biting = true; hurt(i, 2, o); biting = false; }
    endTurn();
  }
  function botYuta(o) {                                        // true — бот сделал ход
    if (!isYuta(o)) return false;
    const val = i => S.b[i].t === 'K' ? 99 : RULES.value[S.b[i].t], best = a => a.sort((x, y) => val(y) - val(x))[0];
    if (S.dphase && S.blade && S.blade[o]) {
      const kind = S.blade[o], all = bladeTargets(o), foes = all.filter(i => S.b[i].o !== o);
      if (foes.length) {
        if (kind !== 'mahito') { useBlade(o, best(foes)); return true; }
        const big = foes.filter(i => S.b[i].t !== 'P'); if (big.length) { S.blade[o] = null; reshape(best(big), 'P'); return true; }
      }
      if (kind === 'higuruma') { useBlade(o, -1); return true; }
    }
    if (S.dphase) { const m = allLegal(o).filter(x => !(S.blade && S.blade[o]) && (S.blades || []).some(b => b.o === o && b.i === x[1])); if (m.length && !inCheck(S.b, o)) { doMove(m[0][0], m[0][1]); return true; } }
    if (copyWhy(o) || inCheck(S.b, o)) return false;
    const t = tech(o);
    if (t === 'higuruma') { const f = [0, 1, 2, 3].filter(e => e !== o && S.alive[e] && !sealed(e)); return f.length > 0 && Math.random() < .5 && copyFine(o, pick(f), pick(FINES), 1 + rnd(COURT.fineMax)); }
    if (t === 'mahito') { const p = casters(o, 'm').filter(i => !S.b[i].mv); if (!p.length || Math.random() < .6) return false; spent(o); const [r, c] = DIR[o]; reshape(pick(p), 'P', [[r, c], [2 * r, 2 * c], [r + c, c + r], [r - c, c - r]], [[r + c, c + r], [r - c, c - r]]); return true; }
    const m = t === 'sukuna' ? 's' : 'r', from = casters(o, m); if (!from.length) return false;
    let shot = null; for (const a of from) for (const b of copyTargets(o, m, a)) if (!shot || val(b) > val(shot[1])) shot = [a, b];
    copyHit(o, m, shot[0], shot[1]); return true;
  }
  /* ---------- превращения Махито ---------- */
  const morphable = i => { const p = S.b[i], o = S.turn; if (!p || p.t === 'K' || p.t === 'G' || !myTurn()) return false; if (S.free === o) return true; if (morphFor && morphFor.i === i) return morphFor.by === 'blade' ? bladeTargets(o).includes(i) : !copyWhy(o) && tech(o) === 'mahito' && casters(o, 'm').includes(i); return !!S.dphase && kindAt(i) === 'mahito' && S.domain[dom(i)].o === o; };
  function morph(i, t, mv, hit) {
    if (!morphable(i)) return;
    const f = morphFor && morphFor.i === i ? morphFor : null; morphFor = null;
    if (f && f.by === 'blade') S.blade[S.turn] = null; else if (f) { if (!mv) return; spent(S.turn); }
    reshape(i, t, mv, hit);
  }
  function reshape(i, t, mv, hit) {
    const p = S.b[i], o = S.turn, was = p.t;
    mfx({ k: 'flesh', i, o: p.o, from: was, to: t });
    delete p.mv; delete p.hit;
    if (mv) { p.mv = mv.slice(0, MUT.mv); p.hit = hit.slice(0, MUT.hit); say('🧬 ' + SIDE[o].name + ': пешка мутировала'); }
    else { p.t = t; p.hp = RULES.hp[t]; say('🫳 ' + SIDE[o].name + ': фигура перекроена'); }
    S.free = null; sel = -1; targets = []; S.last = [i]; endTurn();
  }
  function skipDomain() {                                     // «не ходить»; в гробнице это блок
    if (!myTurn()) return;
    if (S.free === S.turn) { S.free = null; return endTurn(); }
    if (!S.dphase) return;
    const o = S.turn;
    if (inShrine(o)) { if (inCheck(S.b, o) && allLegal(o).length) return toast('Сначала уйди из-под шаха.'); S.blocked = true; }
    endTurn();
  }
  const save = () => { if (net) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (!s || !s.b || s.over) return null; if (!s.stock) Object.assign(s, { souls: [0, 0, 0, 0], dota: [{}, {}, {}, {}], fx: null, air: [], armed: null, stock: { skills: ['requiem', 'hook', 'charge', 'counter'], at: s.ply } }); return s; } catch (e) { return null; } };
  const say = t => { S.log.unshift(t); S.log.length = Math.min(S.log.length, 30); };

  /* ---------- урон, гибель, выбывание ---------- */
  function boom(i, ic) {
    const el = root.querySelector('[data-i="' + i + '"]'); if (!el) return;
    const r = el.getBoundingClientRect(), e = document.createElement('div');
    e.className = 'fpop'; e.textContent = ic; e.style.left = r.left + r.width / 2 + 'px'; e.style.top = r.top + r.height / 2 + 'px';
    document.body.appendChild(e); setTimeout(() => e.remove(), 900);
  }
  const bury = p => { if (RULES.redeem[p.t] && !p.clone) S.bank.push(p.t); };        // пешки и короли не выкупаются
  /* стартовые клетки фигуры этого цвета и пустые соседние */
  function homeSpots(o, t) {
    const set = new Set(), back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    for (let k = 0; k < 8; k++) {
      if (back[o > 1 ? 7 - k : k] !== t) continue;
      const [r, c] = rc(o === 0 ? at(13, 3 + k) : o === 2 ? at(0, 3 + k) : o === 1 ? at(3 + k, 0) : at(3 + k, 13));
      for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (valid(y, x) && !S.b[at(y, x)]) set.add(at(y, x));
    }
    if (!set.size) {                                          // всё занято — ставим на линию пешек или прямо перед ней
      const [dr, dc] = DIR[o];
      for (const i of pawnLine(o)) { const [r, c] = rc(i); for (const j of [i, at(r + dr, c + dc)]) if (!S.b[j]) set.add(j); }
    }
    return [...set].filter(i => { const nb = S.b.slice(); nb[i] = piece(o, t); return !inCheck(nb, o); });
  }
  function redeem(o, t, i) {
    const k = S.bank.indexOf(t); if (k < 0 || S.cry[o] < RULES.redeem[t]) return;
    S.cry[o] -= RULES.redeem[t]; S.bank.splice(k, 1); S.b[i] = piece(o, t); collect(i, o);
    say('⚰ ' + SIDE[o].name + ' выкупили фигуру из банка'); S.summon = i; S.last = [i]; endTurn();
  }
  function summonFx(i) {                                      // крылья и свет, как при выкупе в основной игре
    const el = root.querySelector('.fc[data-i="' + i + '"]'); if (!el) return;
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, W = r.width;
    const mk = (tag, css) => { const e = document.createElement(tag); e.style.cssText = 'position:fixed;pointer-events:none;z-index:96;' + css; document.body.appendChild(e); setTimeout(() => e.remove(), 1600); return e; };
    mk('div', `left:${cx - W * .7}px;top:${cy - W * 6}px;width:${W * 1.4}px;height:${W * 6.5}px;background:linear-gradient(rgba(255,244,170,0),rgba(255,244,170,.75));filter:blur(3px)`).animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: 1250, fill: 'forwards' });
    const w = mk('img', `left:${cx - W * 2}px;top:${cy - W}px;width:${W * 4}px;opacity:0`); w.src = 'png/wings.png';
    w.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(.92)', opacity: 1, offset: .5 }, { transform: 'scale(1.12)', opacity: 1, offset: .72 }, { transform: 'scale(1.35)', opacity: 0 }], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
  }
  function flyFx() {                                          // монетка и кристалл летят к тому, кто их подобрал
    for (const f of S.flies.splice(0)) {
      const el = root.querySelector('.fc[data-i="' + f.i + '"]'), chip = $('#fplayers').children[f.o]; if (!el || !chip) continue;
      const a = el.getBoundingClientRect(), z = chip.getBoundingClientRect(), sz = a.width * .8, im = document.createElement('img');
      im.className = 'flycoin'; im.src = 'png/' + f.k + '.png'; im.style.width = im.style.height = sz + 'px'; document.body.appendChild(im);
      const x0 = a.left, y0 = a.top, x1 = z.right - sz - 20, y1 = z.top + z.height / 2 - sz / 2;
      im.animate([{ transform: `translate(${x0}px,${y0}px) scale(1)` }, { transform: `translate(${x0}px,${y0 - 30}px) scale(1.4)`, offset: .25 }, { transform: `translate(${x1}px,${y1}px) scale(.5)` }], { duration: 800, easing: 'ease-in-out' }).onfinish = () => im.remove();
    }
  }
  function eliminate(o, why) {
    if (!S.alive[o]) return;
    S.alive[o] = false;
    if (S.domain) { S.domain = S.domain.filter(a => a.o !== o); tidy(); }
    if (courtRole(o) >= 0) { const c = S.court; S.court = null; returnKing(o === c.o ? c.kt : c.kj); }
    const hosts = [];
    for (const h of everyone()) if (h.guest && h.guest.o === o) h.guest = null;
    for (const a of S.air) if (a.p.o === o) hosts.push([a.p, a.i]);
    for (const i of CELLS) if (S.b[i] && S.b[i].o === o) { hosts.push([S.b[i], i]); bury(S.b[i]); S.b[i] = null; }
    for (const a of S.air.filter(a => a.p.o === o)) bury(a.p);
    S.air = S.air.filter(a => a.p.o !== o); if (S.armed && S.armed.o === o) S.armed = null;
    for (const [h, i] of hosts) release(h, i);
    S.mines = (S.mines || []).filter(m => m.o !== o);
    for (const a of S.air.filter(a => a.by === o)) land(a);
    S.contracts = S.contracts.filter(x => x.o !== o); S.miners = S.miners.filter(x => x.o !== o);
    FourNet.died(o);
    say('☠ ' + SIDE[o].name + ' выбыли: ' + why); toast('☠ ' + SIDE[o].name + ' выбыли!');
    const left = [0, 1, 2, 3].filter(k => S.alive[k]);
    const people = S.humans.filter(k => k >= 0);
    if (left.length === 1) S.over = people.length > 1 ? 'Победили ' + SIDE[left[0]].name.toLowerCase() + '!' : people.includes(left[0]) ? 'Победа! Остался только ты.' : S.ghost ? 'Победили ' + SIDE[left[0]].name.toLowerCase() + '!' : 'Твой король пал.';
    else if (!S.ghost && !people.some(k => S.alive[k])) { S.over = 'Твой король пал.'; S.canGhost = !net; }
  }
  function mfx(o) { S.mfx = (S.mfx || []).filter(x => x.ply >= S.ply - 1); o.id = S.id + ':' + S.ply + ':' + Math.random().toString(36).slice(2, 7); o.ply = S.ply; S.mfx.push(o); }
  function soul(by, i) {                                      // пассивка Махито: 25% две души, 15% ни одной
    if (S.chars && S.chars[by] === 'mahito' && !sealed(by)) {
      const x = Math.random();
      if (x < .25) { S.souls[by] += 2; mfx({ k: 'two', i }); return say('🫳 ' + SIDE[by].name + ': двойная душа (+2)'); }
      if (x < .4) { mfx({ k: 'none', i }); return say('🫳 ' + SIDE[by].name + ': душа ускользнула'); }
    }
    S.souls[by]++;
  }
  function manaBreak(by, p) { if (by != null && by !== p.o && S.dota[by].manabreak) S.mana[p.o] = Math.max(0, S.mana[p.o] - 1); }
  function kill(i, by, why) {
    const p = S.b[i]; if (!p || (shut(i) && !S.dphase && !biting)) return;      // купол не пробить снаружи
    if (p.guest && p.guest.o !== p.o) by = p.guest.o;           // убийство носителя засчитывается тому, кто внутри
    S.b[i] = null; bury(p); manaBreak(by, p); learn(by, p);
    release(p, i);
    if (by != null && by !== p.o) { S.money[by] += RULES.value[p.t]; soul(by, i); FourNet.killed(by); }      // одно убийство — одна душа
    unbond(p, by);
    if (p.t === 'K') eliminate(p.o, why || 'король убит');
  }
  function hurt(i, n, by) {
    const p = S.b[i]; if (!p || p.t === 'K' || !n || (shut(i) && !biting)) return;
    p.hp -= n; boom(i, '-' + n); if (by != null && by !== p.o) FourNet.hype(by, 6);
    const q = partner(p); if (q) rawHurt(q, n, by);            // связка: второй получает столько же
    if (S.b[i] === p && p.hp <= 0) kill(i, by);
  }
  /* ---- цепь Гримстроука ---- */
  const everyone = () => CELLS.map(k => S.b[k]).concat(S.air.map(a => a.p)).filter(Boolean);
  const partner = p => p.bond ? everyone().find(q => q !== p && q.bond === p.bond) : null;
  const whereIs = p => { const i = CELLS.find(k => S.b[k] === p); if (i != null) return { i }; const a = S.air.find(a => a.p === p); return a ? { i: a.i, a } : null; };
  function rawHurt(q, n, by) {                                 // урон без повторного отражения по цепи
    const w = whereIs(q); if (!w || q.t === 'K') return;
    q.hp -= n; boom(w.i, '-' + n); if (q.hp > 0) return;
    if (w.a) airKill(w.a, by); else kill(w.i, by);
  }
  function airKill(a, by) {
    if (a.p.guest && a.p.guest.o !== a.p.o) by = a.p.guest.o;
    S.air.splice(S.air.indexOf(a), 1); learn(by, a.p); bury(a.p); manaBreak(by, a.p); release(a.p, a.i);
    if (by != null && by !== a.p.o) { S.money[by] += RULES.value[a.p.t]; soul(by, a.i); FourNet.killed(by); }
    unbond(a.p, by);
  }
  function unbond(p, by) {                                     // один из связки умер: цепь рвётся, второму 1 урон
    if (!p.bond) return;
    const q = partner(p), id = p.bond; p.bond = 0; S.bonds = (S.bonds || []).filter(x => x.id !== id);
    if (!q) return;
    q.bond = 0; const w = whereIs(q); if (w) boom(w.i, '⛓️');
    rawHurt(q, 1, by);
  }
  function bondTick(o) {                                       // сама по себе цепь спадает без урона
    S.bonds = (S.bonds || []).filter(x => {
      const two = everyone().filter(q => q.bond === x.id);
      if (x.o === o) x.left--;
      if (two.length === 2 && x.left > 0 && S.alive[x.o]) return true;
      for (const q of two) q.bond = 0; return false;
    });
  }
  const bindable = (o, i) => enemy(o, i) && !hidden(i) && !S.b[i].bond;
  const bindWith = (o, i) => CELLS.filter(k => k !== i && bindable(o, k) && near(i, k, 2));
  function doBind(o, i, j) {
    let a = i, b = j;
    const shielded = [i, j].filter(k => S.b[k] && S.b[k].shield > 0);
    if (shielded.length) {                                     // щит: цепь достаётся двум фигурам колдовавшего
      for (const k of shielded) S.b[k].shield = 0;
      const [r, c] = rc(shielded[0]), far = k => { const [y, x] = rc(k); return Math.hypot(y - r, x - c); };
      const mine = CELLS.filter(k => S.b[k] && S.b[k].o === o && S.b[k].t !== 'K' && !S.b[k].bond).sort((x, y) => far(x) - far(y));
      say('🔰 ' + SIDE[S.b[shielded[0]].o].name + ': заклинание отражено');
      if (mine.length < 2) return; [a, b] = mine;
    }
    const id = S.ply * 4 + o + 1;
    S.b[a].bond = S.b[b].bond = id; (S.bonds = S.bonds || []).push({ id, o, left: 5 });
    S.act = { id: S.id + ':' + S.ply, k: 'bind', from: a, hit: b };
  }

  /* ---------- времена года, день и ночь ---------- */
  const seasonAt = ply => ORDER[(S.start + Math.floor(ply / RULES.seasonLen)) % 4];
  const season = () => seasonAt(S.ply);
  const nightAt = ply => { const c = RULES.seasons[seasonAt(ply)]; return (ply % RULES.seasonLen) % (c.day + c.night) >= c.day; };
  const isNight = () => nightAt(S.ply);
  const snowing = () => season() === 'winter' && isNight();
  const near = (a, b, d) => { const [r, c] = rc(a), [y, x] = rc(b); return Math.max(Math.abs(r - y), Math.abs(c - x)) <= d; };
  const warm = i => S.lamps.some(l => near(l, i, RULES.lampRadius));
  const canDrown = p => 'PNBR'.includes(p.t);
  const emptyCells = () => CELLS.filter(i => !S.b[i] && !S.coins.includes(i) && !S.crystals.includes(i) && !S.piles.includes(i) && !S.puddles.includes(i) && !S.bees.includes(i) && !S.lamps.includes(i) && !shut(i));
  function scatter(list, n, max) { const free = emptyCells(); while (n-- > 0 && free.length && list.length < max) list.push(free.splice(rnd(free.length), 1)[0]); }
  function lit(i) {                                           // видно ли клетку человеку ночью
    if (!S.alive[S.human] || FourNet.sat(S.human)) return true;              // дрон и призрак видят всё
    if (S.lamps.some(l => near(l, i, 1))) return true;
    if ((S.solar || []).some(x => inField(x.i, i)) || (S.rem || []).some(x => x.i === i)) return true;      // солнечный свет и огонь видно всем
    if (S.bliz > 0) return false;                             // в метель свечи не помогают
    return CELLS.some(k => S.b[k] && S.b[k].o === S.human && S.b[k].candle && near(k, i, 1));
  }
  const thirsty = p => !!p && !!S.dota[S.human].thirst && p.o !== S.human && p.t !== 'K' && p.hp <= 2;   // пассивка Thirst
  const hidden = i => isNight() && S.b[i] && S.b[i].o !== S.human && !lit(i) && !thirsty(S.b[i]);
  function startOfSeason() {
    const sn = season(); S.piles = []; S.puddles = []; S.bees = []; S.rain = 0; S.bliz = 0; S.honey = 0;
    if (sn !== 'winter') S.lamps = [];
    for (const i of CELLS) if (S.b[i]) S.b[i].sink = 0;
    say(SEASONS[sn].ic + ' Наступила ' + (sn === 'summer' ? 'пора лета' : SEASONS[sn].n.toLowerCase()) + '. ' + SEASONS[sn].info);
    if (sn === 'autumn') scatter(S.piles, RULES.piles, RULES.pilesMax);
    if (sn === 'spring') scatter(S.bees, RULES.bees, RULES.beesMax);
    S.banner = SEASONS[sn].ic + ' ' + SEASONS[sn].n;
  }
  function puddle() { scatter(S.puddles, RULES.puddles, RULES.puddles + 3); say('🌧 Ливень! Появились лужи — в них можно утонуть'); }
  function world() {                                          // после каждого хода
    if (S.ply % RULES.seasonLen === 0) { startOfSeason(); return; }
    const sn = season(), night = isNight(), turned = night !== nightAt(S.ply - 1);
    if (S.bliz > 0) S.bliz--;
    if (S.rain > 0 && --S.rain === 0) { S.puddles = []; for (const i of CELLS) if (S.b[i]) S.b[i].sink = 0; say('🌤 Лужи высохли'); }
    if (turned) say(night ? '🌙 Наступила ночь' : '☀️ Рассвет');
    if (sn === 'autumn' && turned) {
      if (!night) scatter(S.piles, RULES.piles, RULES.pilesMax);
      if (!S.rain && Math.random() < RULES.rainChance) { S.rain = 10; puddle(); }
    }
    if (sn === 'winter' && night) {
      if (turned && Math.random() < RULES.blizzardChance) { S.bliz = RULES.blizzardLen; say('🌨 Метель! Свечи не видно, мороз крепчает'); toast('🌨 Метель!'); }
      if (S.ply % RULES.coldEvery === 0) for (const i of CELLS) if (S.b[i] && !warm(i)) hurt(i, S.bliz > 0 ? 2 : 1, null);
    }
    if (sn === 'spring') {
      if (turned && !night) { if (Math.random() < RULES.honeyChance) { S.honey = 1; say('🍯 Медовые дни: пчёл очень много!'); const e = document.createElement('div'); e.className = 'honeyban'; e.innerHTML = '🍯 Медовые дни! 🍯<small>сладко, пыльца и очень много пчёл</small>'; document.body.appendChild(e); setTimeout(() => e.remove(), 3200); } else S.honey = 0; }
      if (!night && Math.random() < (S.honey ? .7 : .25)) scatter(S.bees, 1, S.honey ? RULES.beesMax * 2 : RULES.beesMax);
    }
    if (S.puddles.length) for (const i of S.puddles) {
      const p = S.b[i]; if (!p || !canDrown(p) || p.boots) continue;
      p.sink++; if (p.t === 'P' || p.sink > RULES.drown) { boom(i, '💧'); say('💧 ' + SIDE[p.o].name + ': фигура утонула'); kill(i, null); }
    }
  }
  function openPile(i, o, raked) {
    S.piles.splice(S.piles.indexOf(i), 1);
    const x = Math.random(), inv = S.inv[o]; let t;
    const give = (k, n) => { inv[k] = (inv[k] || 0) + n; };
    if (x < .12 && !raked) { t = 'укололся!'; hurt(i, 1, null); }
    else if (x < .34) { S.money[o] += 3; t = '+3 монеты'; }
    else if (x < .46) { S.cry[o] += 1; t = '+1 кристалл'; }
    else if (x < .60) { give('mushroom', 1); t = 'грибы'; }
    else if (x < .72) { give('candle', 2); t = '2 свечи'; }
    else if (x < .80) { give('boots', 1); t = 'башмачок'; }
    else if (x < .84 && !inv.syringe) { inv.syringe = 1; t = 'ЛЕГЕНДАРНЫЙ шприц!'; }
    else t = 'только листья';
    say('🍂 ' + SIDE[o].name + ': ' + t); if (o === S.human) toast('🍂 ' + t);
  }
  /* цели для предмета */
  function itemTargets(id, o) {
    const mine = CELLS.filter(i => S.b[i] && S.b[i].o === o);
    if (id === 'candle') return mine.filter(i => !S.b[i].candle);
    if (id === 'boots') return mine.filter(i => !S.b[i].boots && canDrown(S.b[i]));
    if (id === 'lamp') return CELLS.filter(i => !S.b[i] && !S.lamps.includes(i) && mine.some(k => near(k, i, 1)));
    if (id === 'rake') return S.piles.filter(i => mine.some(k => near(k, i, 1)));
    if (id === 'syringe') return CELLS.filter(i => S.b[i] && S.b[i].o !== o && S.b[i].t !== 'K' && !hidden(i) && mine.some(k => { const [r, c] = rc(k), [y, x] = rc(i), a = Math.abs(r - y), d = Math.abs(c - x); return Math.max(a, d) <= 2 && (!a || !d || a === d); }));
    return [];
  }
  function useItem(id, o, i) {
    const inv = S.inv[o], it = ITEMS[id];
    if (!inv[id]) return;
    if (id === 'candle') S.b[i].candle = 1;
    else if (id === 'boots') { S.b[i].boots = 1; S.b[i].sink = 0; }
    else if (id === 'lamp') S.lamps.push(i);
    else if (id === 'rake') { openPile(i, o, true); S.cd[o].rake = 3; }
    else if (id === 'syringe') { hurt(i, 1, o); S.cd[o].syringe = 4; }
    if (!it.tool) inv[id]--;
  }
  function buyItem(id, o) {
    const it = ITEMS[id]; if (it.loot || S.money[o] < it.price || (it.tool && S.inv[o][id])) return false;
    S.money[o] -= it.price; S.inv[o][id] = (S.inv[o][id] || 0) + (it.qty || 1); return true;
  }
  function eat(id, o) {
    if (!S.inv[o][id] || S.food[o] >= RULES.food) return false;
    S.inv[o][id]--; S.food[o] = Math.min(RULES.food, S.food[o] + ITEMS[id].food); S.starve[o] = 0; return true;
  }
  const hungry = o => S.food[o] <= 0;

  /* ---------- действия ---------- */
  function collect(i, o) {
    if (S.mines && S.mines.length) (S.trail = S.trail || []).push(i);   // мины заметят это после действия
    const a = S.coins.indexOf(i); if (a >= 0) { S.coins.splice(a, 1); S.money[o] += RULES.coinValue; S.flies.push({ i, o, k: 'money' }); }
    const b = S.crystals.indexOf(i); if (b >= 0) { S.crystals.splice(b, 1); S.cry[o] += 1; S.flies.push({ i, o, k: 'shard' }); }
    S.lamps = S.lamps.filter(x => x !== i);
    const k = S.bees.indexOf(i); if (k >= 0) { S.bees.splice(k, 1); hurt(i, 1, null); say('🐝 ' + SIDE[o].name + ': пчела ужалила'); }
    if (S.piles.includes(i) && S.b[i]) openPile(i, o, false);
  }
  function doMove(from, to) {
    const p = S.b[from], cap = S.b[to];
    if (cap) { reserved = to; kill(to, p.o, SIDE[p.o].name + ' взяли короля'); reserved = -1; }
    if (S.b[from] !== p) { S.last = [from, to]; return endTurn(); }
    S.b[to] = p; S.b[from] = null; if (S.armed && S.armed.i === from) S.armed.i = to; p.sink = 0; collect(to, p.o); grab(to);
    if (S.b[to] === p && p.t === 'P' && promo(p.o, ...rc(to))) { p.t = 'Q'; p.hp = RULES.hp.Q; say('👑 ' + SIDE[p.o].name + ': пешка стала ферзём'); }
    S.last = [from, to]; endTurn();
  }
  const zone = (i, big) => { if (!big) return [i]; const [r, c] = rc(i), out = []; for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (valid(y, x)) out.push(at(y, x)); return out; };
  function cast(o, id, target) {
    const s = SPELLS[id]; if (S.mana[o] < s.mana || hungry(o)) return;
    S.mana[o] -= s.mana; say(s.ic + ' ' + SIDE[o].name + ': ' + s.name); FourNet.hype(o, 5);
    let by = o;
    if (!s.area && s.el !== 'heal') { const g = guard(o, target); target = g.i; by = g.by; }
    for (const i of target < 0 ? [] : zone(target, s.area)) {
      boom(i, s.ic);
      const up = airAt(i); if (up && up.p.o !== by && s.el !== 'heal') hurtAir(up, s.dmg, by);
      const p = S.b[i]; if (!p) continue;
      if (s.el === 'heal') { if (i === target && p.o === o) p.hp = Math.min(RULES.hp[p.t], p.hp + s.dmg); continue; }
      if (p.o === by || p.t === 'K') continue;
      let n = s.dmg;
      if (s.el === 'water') { p.burn = 0; p.wet = 2; }
      else if (s.el === 'cold') { p.burn = 0; if (p.wet) { n *= 2; p.wet = 0; if (!p.warm) { p.frozen = 1; p.stun = 0; p.warm = 3; } } }
      else if (s.el === 'fire') { if (p.frozen) { n *= 2; p.frozen = 0; p.wet = 2; } else if (p.wet) p.wet = 0; else { p.burn = 1; p.burnBy = by; } }
      else { if (p.frozen) { n += 2; p.frozen = 0; } else if (p.wet) { n += 1; p.wet = 0; for (const t of zone(i, 1)) if (t !== i && S.b[t] && S.b[t].o !== by && S.b[t].wet) hurt(t, 1, by); } }
      hurt(i, n, by);
    }
    endTurn();
  }
  function mobilize(o, elite) {                             // elite — конь-контрактник за кристаллы
    const bank = elite ? S.cry : S.money, cost = elite ? RULES.eliteCost : RULES.mobCost;
    if (hungry(o) || bank[o] < cost || S.contracts.filter(x => x.o === o).length >= RULES.mobMax) return false;
    bank[o] -= cost; S.contracts.push({ o, left: RULES.mobWait, t: elite ? 'N' : 'P' }); say('📝 ' + SIDE[o].name + ' подписали контракт' + (elite ? ' с конём' : '')); return true;
  }
  function drop(o, type) {
    let free = pawnLine(o).filter(i => !S.b[i] && !shut(i));
    if (!free.length) { const [dr, dc] = DIR[o]; free = pawnLine(o).map(i => { const [r, c] = rc(i); return at(r + dr, c + dc); }).filter(i => !S.b[i]); }
    if (!free.length) return false;
    const i = pick(free); S.b[i] = piece(o, type || 'P'); collect(i, o); S.dropped = i; say('🪂 ' + SIDE[o].name + ': новобранец приземлился'); return true;
  }
  function toMine(o, i) {
    const p = S.b[i]; S.b[i] = null; S.miners.push({ o, hp: p.hp, t: 0 }); say('⛏ ' + SIDE[o].name + ': пешка ушла в шахту');
  }
  function recall(o) {
    const k = S.miners.findIndex(x => x.o === o), free = pawnLine(o).filter(i => !S.b[i]);
    if (k < 0 || !free.length) return false;
    const i = pick(free), p = piece(o, 'P'); p.hp = S.miners[k].hp; S.b[i] = p; S.miners.splice(k, 1); return true;
  }

  /* ---------- конец хода ---------- */
  function spawn(kind) {
    const list = S[kind], max = kind === 'coins' ? RULES.coinMax : RULES.crystalMax; if (list.length >= max) return;
    const free = CELLS.filter(i => !S.b[i] && !S.coins.includes(i) && !S.crystals.includes(i)); if (free.length) { const i = pick(free); list.push(i); S.fresh.push(i); }
  }
  function upkeep(o) {                                        // всё, что происходит в конце хода игрока o
    for (const i of CELLS) {
      const p = S.b[i]; if (!p || p.o !== o) continue;
      if (p.burn > 0) { p.burn--; hurt(i, 1, p.burnBy); if (!S.b[i]) continue; }
      for (const k of ['frozen', 'wet', 'warm', 'shield']) if (p[k] > 0) p[k]--;
      if (!p.frozen) p.stun = p.root = 0;
    }
    bondTick(o);
    if (S.arenas) S.arenas = S.arenas.filter(a => (a.o !== o || --a.left > 0) && S.alive[a.o]);
    if (S.chars && S.chars[o] && !sealed(o) && !ownDomain(o) && courtRole(o) !== 0) S.ult[o] = Math.min(ULT[S.chars[o]].every, S.ult[o] + 1);
    if (sealed(o)) S.seal[o]--;
    if (S.fineCd && S.fineCd[o] > 0) S.fineCd[o]--;
    const sw = S.sword && S.sword[o]; if (sw) { if (sw.cd > 0) sw.cd--; if (--sw.left <= 0) { S.sword[o] = null; say('⚖️ ' + SIDE[o].name + ': клинок правосудия погас'); } }
    pin();
    shrineCuts(o);
    if (isYuta(o) && !sealed(o) && yk(o).cd > 0) yk(o).cd--;
    const wasDome = !!yutaDome(o); if (!wasDome && isYuta(o) && yk(o).after > 0) yk(o).after--;
    if (S.domain) S.domain = S.domain.filter(a => (a.o !== o || --a.left > 0) && S.alive[a.o]);
    if (wasDome && !yutaDome(o) && S.alive[o] && !sealed(o)) {
      yk(o).after = YUTA.after; const k = kingAt(S.b, o); if (k != null) mfx({ k: 'aura', i: k });
      say('💗 ' + SIDE[o].name + ': купол спал, ульта идёт ещё ' + YUTA.after + ' хода');
    }
    tidy(); const yd = yutaDome(o); if (yd && ++yd.t % YUTA.every === 0) spawnBlades(o, 1);
    if (!S.alive[o]) return;
    for (const h of everyone()) if (h.guest && h.guest.o === o) h.guest.hp = Math.min(RULES.hp[h.guest.t], h.guest.hp + 1);   // Infest лечит сидящего
    for (const a of S.air.filter(a => a.by === o)) if (--a.left <= 0) land(a);
    S.mana[o] = Math.min(RULES.manaMax, S.mana[o] + 1);
    for (const k in S.cd[o]) if (S.cd[o][k] > 0) S.cd[o][k]--;
    const m = S.dota[o].bomb && S.mn && S.mn[o];               // заряды мин копятся, пока их меньше трёх
    if (m && m.n < MINE.max && --m.t <= 0) { m.n++; m.t = m.n < MINE.max ? MINE.regen : 0; }
    for (const q of everyone()) {
      if (q.t === 'G' && q.o === o) { if (q.left == null) q.left = RULES.golemTurns; if (--q.left <= 0) vanish(q, 'голем догорел'); }
      else if (q.guest && q.guest.t === 'G' && q.guest.o === o) { if (q.guest.left == null) q.guest.left = RULES.golemTurns; if (--q.guest.left <= 0) { q.guest = null; say('🌩️ ' + SIDE[o].name + ': голем догорел'); } }
      else if (q.clone && q.o === o && --q.left <= 0) vanish(q);
      else if (q.guest && q.guest.clone && q.guest.o === o && --q.guest.left <= 0) q.guest = null;
    }
    const loot = S.stolen && S.stolen[o];                       // сидя внутри через краденый Infest, сперва надо вылезти
    if (loot && --loot.left <= 0 && !(loot.id === 'infest' && insideOf(o))) dropStolen(o);
    if (++S.hn[o] % RULES.hungerEvery === 0) S.food[o] = Math.max(0, S.food[o] - 1);
    if (hungry(o) && ++S.starve[o] % RULES.desertEvery === 0) { const pawns = CELLS.filter(i => S.b[i] && S.b[i].o === o && S.b[i].t === 'P'); if (pawns.length) { const i = pick(pawns); boom(i, '🏃'); const run = S.b[i]; S.b[i] = null; unbond(run, null); release(run, i); say('🍗 ' + SIDE[o].name + ': голодная пешка сбежала'); } }
    for (const m of S.miners) if (m.o === o) { m.t++; if (m.t % RULES.coinEvery === 0) S.money[o]++; if (m.t % RULES.crystalEvery === 0) S.cry[o]++; }
    for (const c of S.contracts.slice()) if (c.o === o && --c.left <= 0) { if (drop(o, c.t)) S.contracts.splice(S.contracts.indexOf(c), 1); else c.left = 1; }
    if (S.flight[o] && --S.flight[o].left <= 0) henson(o);
    FourNet.turnEnd(o); pin();
  }
  function shrineCuts(o) {                                    // гробница: фигуры хозяина хода режет на 1; в блоке — на половину
    const block = !!S.blocked; S.blocked = false;
    if (!S.domain || !S.domain.length) return;
    const hit = new Set();
    for (const i of CELLS) {
      const p = S.b[i]; if (!p || p.o !== o || p.t === 'K' || kindAt(i) !== 'sukuna') continue;
      const d = S.domain[dom(i)]; hit.add(d.i);
      if (block) { p.cuts = (p.cuts || 0) + 1; if (p.cuts < 2) continue; p.cuts = 0; }
      p.hp--;
      if (p.hp <= 0) { biting = true; kill(i, d.o === p.o ? null : d.o); biting = false; }
    }
    for (const i of hit) mfx({ k: 'cut', i });
  }
  function missiles() {
    const m = S.missile;
    if (m) {
      if (--m.left > 0) return;
      S.missile = null; say('💥 Ракета упала!'); siren(true);
      for (const i of m.cells) { boom(i, '💥'); kill(i, null, 'ракета'); S.coins = S.coins.filter(x => x !== i); S.crystals = S.crystals.filter(x => x !== i); }
    } else if (S.ply >= RULES.missileFrom && Math.random() < RULES.missileChance * (S.ply > 200 ? 2.5 : 1)) {
      const r = 3 + rnd(7), c = 3 + rnd(7), alive = S.alive.filter(Boolean).length;
      S.missile = { cells: [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)], left: alive * RULES.missileRounds };
      say('🚨 Воздушная тревога! Ракета через ' + RULES.missileRounds + ' круга'); siren(false); toast('🚨 ВОЗДУШНАЯ ТРЕВОГА!');
    }
  }
  function endTurn() {
    morphFor = null; sel = -1; targets = []; aim = null; S.dive = null;
    if (!S.dphase && !S.over && inDomain(S.turn)) {        // ход на доске сделан — теперь ход внутри домена
      S.dphase = true; settle(); save(); render(); botLater(); return;
    }
    S.dphase = false;
    const o = S.turn; S.ply++;
    settle(); fireRequiem(o); upkeep(o); missiles(); world(); settle();
    if (Math.random() < RULES.coinChance) spawn('coins');
    if (Math.random() < RULES.crystalChance * (isNight() ? 1.8 : 1)) spawn('crystals');
    if (S.ply - S.stock.at >= STOCK.every) restock();
    next(true);
  }
  /* передаёт ход следующему живому; advance=false — проверить того, чей ход сейчас */
  function botLater(ms) {
    clearTimeout(timer);
    if (!S.over && !S.pick && !isH(S.turn) && botsHere()) { const id = S.id; timer = setTimeout(() => { if (S && S.id === id && !root.classList.contains('hidden')) bot(); }, ms || (FourChar.busy(S) ? 3400 : 900)); }
  }
  function next(advance) {
    clearTimeout(timer);
    if (S.pick || (S.free != null && S.free === S.turn && !advance)) { save(); render(); return; }
    for (let guard = 0; guard < 8 && !S.over; guard++) {
      if (advance) { do S.turn = (S.turn + 1) % 4; while (!S.alive[S.turn]); startTurn(S.turn); if (S.over) break; }
      advance = true;
      const o = S.turn;
      if (S.dphase && !inDomain(o)) S.dphase = false;
      if (S.dphase || allLegal(o).length) break;
      if (inDomain(o) && !inCheck(S.b, o)) { S.dphase = true; break; }
      if (inCheck(S.b, o)) { eliminate(o, 'мат'); continue; }
      say('⏭ ' + SIDE[o].name + ' пропускают ход'); fireRequiem(o); upkeep(o);
    }
    const landed = S.dropped != null, acted = [S.act, S.sfx, S.blast, S.rise].some(f => f && !seenAct.has(f.id));
    const cutting = FourChar.busy(S);
    save(); render();
    if (!S.over && !isH(S.turn) && botsHere()) { const id = S.id; timer = setTimeout(() => { if (S && S.id === id && !root.classList.contains('hidden')) bot(); }, cutting ? 3400 : acted ? 2400 : landed ? 1700 : 550); }
  }

  /* ---------- дота: прилавок, предметы, способности ---------- */
  const dotaPool = skill => Object.keys(DOTA).filter(id => !DOTA[id].hidden && !!DOTA[id].skill === skill);
  const rotating = () => dotaPool(true).length > STOCK.skills;  // менять товар есть смысл, когда способностей больше, чем мест
  const onSale = skill => !skill ? dotaPool(false) : rotating() ? S.stock.skills.filter(id => DOTA[id]) : dotaPool(true);   // предметы продаются всегда все
  function restock(first) {
    const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pool = mix(dotaPool(true));
    const pinned = ['chaos', 'echo', 'fist', 'culling'];         // в начале партии эти есть сразу
    S.stock = { skills: (first ? pinned.concat(pool.filter(id => !pinned.includes(id))) : pool).slice(0, STOCK.skills), at: S.ply };
    if (!first && rotating()) say('🛒 В дота-лавку завезли новый товар');
  }
  function give(o, id) {
    S.dota[o][id] = DOTA[id].qty ? (S.dota[o][id] || 0) + DOTA[id].qty : 1;
    if (id === 'remnant') S.dota[o].activate = 1;
    if (id === 'bomb') (S.mn = S.mn || [null, null, null, null])[o] = { n: MINE.max, t: 0 };
  }
  function buyDota(id, o) {
    const d = DOTA[id];
    if (!d || !onSale(!!d.skill).includes(id) || S.money[o] < d.price || (!d.qty && S.dota[o][id] && !isStolen(o, id))) return false;
    if (isStolen(o, id)) S.stolen[o] = null;
    S.money[o] -= d.price; give(o, id); return true;
  }
  const dotaReady = (id, o) => { const d = DOTA[id]; if (id === 'infest' && S.dota[o].infest && insideOf(o)) return true; return !d.passive && !(id === 'requiem' && S.armed) && !!S.dota[o][id] && !S.cd[o][id] && S.mana[o] >= d.mana && !(id === 'bomb' && !(S.mn && S.mn[o] && S.mn[o].n)) && !(id === 'chaos' && golemBusy(o)) && !(d.skill && hungry(o)) && !(id === 'requiem' && !S.souls[o]) && !(id === 'remnant' && remnants(o).length >= 3) && !(id === 'activate' && !remnants(o).length); };
  /* ---- фигуры в воздухе: они не на доске, а над клеткой ---- */
  const airAt = i => S.air.find(a => a.i === i);
  const enemyAir = (o, i) => { const a = airAt(i); return !!a && a.p.o !== o && a.p.t !== 'K'; };
  const enemy = (o, i) => !!S.b[i] && S.b[i].o !== o && S.b[i].t !== 'K';
  function hurtAir(a, n, by) {
    if (a.p.t === 'K' || !n) return;
    a.p.hp -= n; boom(a.i, '-' + n);
    const q = partner(a.p); if (q) rawHurt(q, n, by);
    if (S.air.includes(a) && a.p.hp <= 0) airKill(a, by);
  }
  function strike(i, n, o) {                                  // урон врагу и на клетке, и над ней
    const up = airAt(i);
    if (enemy(o, i)) hurt(i, n, o);
    if (up && up.p.o !== o) hurtAir(up, n, o);
  }
  function land(a) {                                          // опускаем на свою клетку, а если занята — на ближайшую свободную
    const [r, c] = rc(a.i), far = i => { const [y, x] = rc(i); return Math.hypot(y - r, x - c); };
    const spot = S.b[a.i] ? CELLS.filter(i => !S.b[i]).sort((x, y) => far(x) - far(y))[0] : a.i;
    if (spot == null) { a.left = 1; return; }
    S.air.splice(S.air.indexOf(a), 1); S.b[spot] = a.p; boom(spot, '💨'); collect(spot, a.p.o);
  }
  /* сколько душ заденет каждую клетку: души — снаряды, разлетаются по кругу на 3 клетки */
  function soulHits(from, n) {
    const [r, c] = rc(from), out = {};
    for (const i of CELLS) {
      const [y, x] = rc(i), dy = y - r, dx = x - c;
      let k = 0;
      for (let j = 0; j < n; j++) {
        const g = 2 * Math.PI * j / n - Math.PI / 2, uy = Math.sin(g), ux = Math.cos(g);
        const t = Math.max(0, Math.min(STOCK.range, dy * uy + dx * ux));   // ближайшая точка пути души к клетке
        if (Math.hypot(dy - uy * t, dx - ux * t) <= STOCK.hit) k++;
      }
      if (k) out[i] = k;
    }
    return out;
  }
  function fireRequiem(o) {                                   // заряженный реквием срабатывает в конце хода
    const m = S.armed; if (!m || m.o !== o) return;
    S.armed = null;
    const p = S.b[m.i], n = Math.min(STOCK.souls, S.souls[o]);
    if (!p || p.o !== o || !n) { S.mana[o] = Math.min(RULES.manaMax, S.mana[o] + DOTA.requiem.mana); return; }
    const hits = soulHits(m.i, n);
    remember(o, 'requiem');
    S.souls[o] -= n; S.cd[o].requiem = DOTA.requiem.cd + 1; S.fx = { id: S.id + ':' + S.ply, i: m.i, n };
    say('👻 ' + SIDE[o].name + ': ' + DOTA.requiem.name);
    for (const k in hits) strike(+k, hits[k], o);             // свои и короли урона не получают
  }
  function disarm(o) { if (S.armed && S.armed.o === o) { S.armed = null; S.mana[o] = Math.min(RULES.manaMax, S.mana[o] + DOTA.requiem.mana); return true; } return false; }
  function dotaTargets(id, o) {
    const mine = CELLS.filter(i => S.b[i] && S.b[i].o === o);
    if (id === 'eul') return CELLS.filter(i => S.b[i] && !airAt(i) && !hidden(i) && mine.some(k => near(k, i, 3)));
    if (id === 'blink') return mine.filter(i => S.b[i].t !== 'K' && !S.b[i].frozen && blinkTo(i).length);
    if (id === 'flask') return mine.filter(i => S.b[i].t !== 'K' && S.b[i].hp < RULES.hp[S.b[i].t]);
    if (id === 'dagon') return CELLS.filter(i => (enemy(o, i) && !hidden(i)) || enemyAir(o, i));
    if (id === 'midas') return CELLS.filter(i => enemy(o, i) && !hidden(i) && S.b[i].t === 'P' && mine.some(k => near(k, i, STOCK.midas)));
    if (id === 'infest') return mine.filter(i => S.b[i].t !== 'K' && !S.b[i].frozen && !S.b[i].guest && hostsFor(i).length);
    if (id === 'sunder') return mine.filter(i => S.b[i].t !== 'K' && sunderWith(i).length);
    if (id === 'solar' || id === 'arena') return mine.filter(i => S.b[i].t !== 'K');
    if (id === 'remnant') return mine;
    if (id === 'chaos') return mine.filter(i => S.b[i].t !== 'K' && S.b[i].t !== 'G' && !S.b[i].frozen && tempestSpots(i).length);
    if (id === 'echo') return mine.filter(i => echoHits(o, i).length);
    if (id === 'fist' || id === 'culling') return CELLS.filter(i => ((enemy(o, i) && !hidden(i)) || enemyAir(o, i)) && casterFor(id, o, i) != null);
    if (id === 'bomb') return mine.filter(i => mineSpots(o, i).length);
    if (id === 'tempest') return mine.filter(i => S.b[i].t !== 'K' && S.b[i].t !== 'G' && !S.b[i].clone && !S.b[i].frozen && tempestSpots(i).length);
    if (id === 'activate') return mine.filter(i => S.b[i].t !== 'K' && !S.b[i].frozen);
    if (id === 'frost') return CELLS.filter(i => enemy(o, i) && !hidden(i) && !S.b[i].frozen && mine.some(k => near(k, i, 3)));
    if (id === 'bind') return CELLS.filter(i => bindable(o, i) && bindWith(o, i).length);
    if (id === 'charge') return mine.filter(i => S.b[i].t !== 'K' && !S.b[i].frozen && chargeTo(i).length);
    return mine;                                              // реквием, Зевс, прилив — выбираем, кто кастует
  }
  const mineSpots = (o, i) => CELLS.filter(k => near(i, k, MINE.range) && !S.b[k] && !airAt(k) && !(S.mines || []).some(m => m.o === o && m.i === k));
  function blinkTo(from) {
    const p = S.b[from];
    return CELLS.filter(i => { if (S.b[i] || !near(from, i, 3) || strays(p, i)) return false; const nb = S.b.slice(); nb[i] = p; nb[from] = null; return !inCheck(nb, p.o); });
  }
  /* ---- Counterspell: нацеленное заклинание возвращается тому, кто колдовал ---- */
  function guard(o, i) {                                      // { i: куда попадёт, by: от чьего имени }
    const p = S.b[i]; if (!p || p.o === o || !(p.shield > 0)) return { i, by: o };
    p.shield = 0; boom(i, '🔰'); say('🔰 ' + SIDE[p.o].name + ': заклинание отражено');
    const [r, c] = rc(i), far = k => { const [y, x] = rc(k); return Math.hypot(y - r, x - c); };
    const back = CELLS.filter(k => S.b[k] && S.b[k].o === o && S.b[k].t !== 'K').sort((x, y) => far(x) - far(y))[0];
    return { i: back == null ? -1 : back, by: p.o };
  }
  /* ---- хук: летит по прямой под любым углом, цепляет первую фигуру ---- */
  function hookTrace(from, dr, dc, seen) {
    const [r, c] = rc(from); let best = -1, bt = STOCK.hook + .3;
    for (const i of CELLS) {
      if (i === from || shut(i) || !(S.b[i] || airAt(i)) || (seen && S.b[i] && hidden(i))) continue;
      const [y, x] = rc(i), t = (y - r) * dr + (x - c) * dc;
      if (t > 0 && t < bt && Math.abs((y - r) * dc - (x - c) * dr) <= .5) { best = i; bt = t; }
    }
    return { i: best, t: best < 0 ? STOCK.hook : bt };
  }
  function doHook(o, from, dir) {
    const [r, c] = rc(from), [dr, dc] = dir, hit = hookTrace(from, dr, dc).i;
    const fx = { id: S.id + ':' + S.ply, k: 'hook', from, end: [r + dr * STOCK.hook, c + dc * STOCK.hook], hit };
    S.act = fx;
    if (hit < 0) return say('🪝 ' + SIDE[o].name + ': хук мимо');
    const up = S.b[hit] ? null : airAt(hit), p = up ? up.p : S.b[hit];
    fx.p = { o: p.o, t: p.t }; boom(hit, '🪝');
    if (p.t === 'K') return say('🪝 ' + SIDE[o].name + ': хук отскочил от короля');
    if (p.o !== o) strike(hit, 2, o);
    if (up ? !S.air.includes(up) : S.b[hit] !== p) { fx.dead = 1; return; }
    if (near(from, hit, 1)) return;
    const gy = r + dr * 1.2, gx = c + dc * 1.2;               // клетка вплотную со стороны полёта
    const spot = CELLS.filter(k => !S.b[k] && !airAt(k) && k !== from && near(from, k, 1))
      .sort((x, y) => Math.hypot(rc(x)[0] - gy, rc(x)[1] - gx) - Math.hypot(rc(y)[0] - gy, rc(y)[1] - gx))[0];
    if (spot == null) return;
    fx.to = spot;
    if (S.armed && S.armed.i === hit) disarm(S.armed.o);
    if (up) up.i = spot; else { S.b[spot] = p; S.b[hit] = null; p.sink = 0; collect(spot, p.o); }
  }
  /* ---- разгон Баратрума ---- */
  function chargePlan(from, t) {
    const [r, c] = rc(from), [y, x] = rc(t), d = Math.hypot(y - r, x - c), by = y + Math.round((y - r) / d), bx = x + Math.round((x - c) / d);
    if (valid(by, bx) && at(by, bx) !== from && !S.b[at(by, bx)] && !airAt(at(by, bx))) return { stop: t, push: at(by, bx) };
    const far = k => { const [a, b] = rc(k); return Math.hypot(a - r, b - c); };
    const stop = CELLS.filter(k => (!S.b[k] || k === from) && !airAt(k) && near(t, k, 1) && k !== t).sort((a, b) => far(a) - far(b))[0];
    return stop == null ? null : { stop, push: null };
  }
  function chargeTo(from) {
    const p = S.b[from];
    return CELLS.filter(t => {
      if (!enemy(p.o, t) || hidden(t)) return false;
      const pl = chargePlan(from, t); if (!pl) return false;
      const nb = S.b.slice(); nb[from] = null; if (pl.push != null) { nb[pl.push] = nb[t]; nb[t] = null; } nb[pl.stop] = p;
      return !inCheck(nb, p.o);
    });
  }
  function doCharge(o, from, t) {
    const p = S.b[from], g = guard(o, t), foe = S.b[t], pl = chargePlan(from, t); if (!pl) return;
    const fx = { id: S.id + ':' + S.ply, k: 'charge', from, hit: t, stop: pl.stop, to: pl.push, p: { o: p.o, t: p.t }, q: { o: foe.o, t: foe.t } };
    S.act = fx;
    if (g.by !== o) {                                         // врезался в щит: урон и стан получает сам бегун
      const [r, c] = rc(t), far = k => { const [a, b] = rc(k); return Math.hypot(a - rc(from)[0], b - rc(from)[1]); };
      const stop = CELLS.filter(k => (!S.b[k] || k === from) && !airAt(k) && near(t, k, 1) && Math.max(Math.abs(rc(k)[0] - r), Math.abs(rc(k)[1] - c)) === 1).sort((a, b) => far(a) - far(b))[0];
      fx.to = null; fx.back = 1; fx.stop = stop == null ? from : stop;
      S.b[from] = null; S.b[fx.stop] = p; p.sink = 0; collect(fx.stop, o);
      if (S.b[fx.stop] === p) { p.frozen = 2; p.stun = 1; hurt(fx.stop, 1, g.by); }
      return;
    }
    if (S.armed && S.armed.i === t) disarm(S.armed.o);
    let now = t;
    if (pl.push != null) { now = pl.push; S.b[now] = foe; S.b[t] = null; foe.sink = 0; collect(now, foe.o); }
    S.b[from] = null; S.b[pl.stop] = p; p.sink = 0; if (S.armed && S.armed.i === from) S.armed.i = pl.stop; collect(pl.stop, o);
    if (p.t === 'P' && promo(o, ...rc(pl.stop))) { p.t = 'Q'; p.hp = RULES.hp.Q; }
    boom(now, '💥');
    if (S.b[now] === foe) { foe.frozen = 1; foe.stun = 1; hurt(now, 1, o); }
  }
  const remnants = o => (S.rem || []).filter(x => x.o === o);
  const foreign = (o, i) => { const [r, c] = rc(i); return (o !== 2 && S.alive[2] && r < 2) || (o !== 0 && S.alive[0] && r > 11) || (o !== 1 && S.alive[1] && c < 2) || (o !== 3 && S.alive[3] && c > 11); };
  const nearestFree = (to, self) => {                        // reserved — клетка, которую сейчас займёт берущая фигура
    const [r, c] = rc(to), far = k => { const [y, x] = rc(k); return Math.hypot(y - r, x - c); }; return CELLS.filter(k => k === self || (k !== reserved && !S.b[k] && !airAt(k) && !shut(k))).sort((a, b) => far(a) - far(b))[0]; };
  function jump(p, from, spot) { if (spot !== from) { if (S.armed && S.armed.i === from) S.armed.i = spot; S.b[from] = null; S.b[spot] = p; p.sink = 0; collect(spot, p.o); } }
  function startTurn(o) {                                     // Solar Guardian приземляется в начале хода, ход не тратя
    chanCheck();
    for (const x of (S.solar || []).filter(x => x.o === o)) {
      S.solar.splice(S.solar.indexOf(x), 1);
      const from = CELLS.find(k => S.b[k] && S.b[k].solar === x.id); if (from == null) continue;
      const p = S.b[from]; p.solar = 0;
      say('☀️ ' + SIDE[o].name + ': Solar Guardian приземлился');
      for (const k of CELLS) if (inField(x.i, k) && (enemy(o, k) || enemyAir(o, k))) strike(k, 1, o);
      if (S.b[from] !== p) continue;
      const spot = nearestFree(x.i, from);
      S.sfx = { id: S.id + ':' + S.ply + ':s' + o, k: 'land', from, hit: x.i, to: spot, p: { o: p.o, t: p.t } };
      jump(p, from, spot);
    }
    summonGolems(o);
    settle();
  }
  /* ---- Infest ---- */
  let reserved = -1;
  const insideOf = o => everyone().find(p => p.guest && p.guest.o === o);
  const hostsFor = i => { const p = S.b[i]; return CELLS.filter(k => k !== i && near(i, k, 1) && S.b[k] && S.b[k].t !== 'K' && !S.b[k].guest && !hidden(k)).filter(() => { const nb = S.b.slice(); nb[i] = null; return !inCheck(nb, p.o); }); };
  function release(host, i) {                                  // носитель пропал: сидящий выпадает рядом
    const g = host.guest; if (!g) return; host.guest = null;
    S.sfx = { id: S.id + ':' + S.ply + ':m' + i, k: 'mist', from: i, hit: i };
    if (!S.alive[g.o]) return;
    const spot = nearestFree(i, null); if (spot == null) return;
    S.b[spot] = g; g.sink = 0; collect(spot, g.o); S.cd[g.o].infest = DOTA.infest.cd + 1;
  }
  function doInfest(o, i, to) {
    if (guard(o, to).by !== o) { S.cd[o].infest = DOTA.infest.cd + 1; return; }     // щит: заклинание пропадает
    const p = S.b[i]; if (S.armed && S.armed.i === i) disarm(S.armed.o);
    S.b[i] = null;
    Object.assign(p, { frozen: 0, burn: 0, stun: 0, root: 0, wet: 0, sink: 0, shield: 0, bond: 0, solar: 0, dive: 0 });
    S.b[to].guest = p;
    S.act = { id: S.id + ':' + S.ply, k: 'infest', from: i, hit: to, p: { o: p.o, t: p.t } };
  }
  function exitHost(o) {                                       // выход не тратит ход
    const i = CELLS.find(k => S.b[k] && S.b[k].guest && S.b[k].guest.o === o);
    if (i == null) return toast('Носитель сейчас в воздухе.');
    const host = S.b[i], g = host.guest, foe = host.o !== o, rip = foe && host.hp - 2 <= 1;
    host.guest = null; S.cd[o].infest = DOTA.infest.cd + 1;
    say('🪱 ' + SIDE[o].name + ': фигура вылезла из носителя');
    if (isStolen(o, 'infest') && S.stolen[o].left <= 0) dropStolen(o);
    if (rip) kill(i, o); else if (foe) hurt(i, 2, o);
    const spot = nearestFree(i, null);
    if (spot != null && S.alive[o]) { S.b[spot] = g; g.sink = 0; collect(spot, o); }
    S.act = { id: S.id + ':' + S.ply + ':x' + o, k: 'exit', from: i, hit: i, to: spot, p: { o: g.o, t: g.t }, rip };
    settle();
    sel = -1; targets = []; aim = null;
    if (S.over || !allLegal(o).length) return next(false);
    save(); render();
  }
  /* ---- Chaotic Offering: круг на земле, в начале своего хода там встаёт голем ---- */
  const golemAlive = o => everyone().some(p => (p.t === 'G' && p.o === o) || (p.guest && p.guest.t === 'G' && p.guest.o === o));
  const golemBusy = o => (S.chan || []).some(x => x.o === o) || golemAlive(o);
  function golemCheck() {                                     // голем погиб — только теперь пошёл отдых
    for (let o = 0; o < 4; o++) if (S.golem && S.golem[o] && !golemAlive(o)) {
      S.golem[o] = 0;
      if (S.alive[o] && S.dota[o].chaos) S.cd[o].chaos = DOTA.chaos.cd + (S.turn === o ? 1 : 0);
    }
  }
  function doChaos(o, i, to) {
    const key = S.ply * 4 + o + 1; S.b[i].chan = key;
    (S.chan = S.chan || []).push({ o, id: key, at: i, i: to });
    S.act = { id: S.id + ':' + S.ply, k: 'chaos', from: i, hit: to };
  }
  function chanCheck() {                                      // сдвинули, оглушили или убили — ритуал сорван
    for (const x of (S.solar || []).slice()) {                // с Solar Guardian то же самое
      const at = CELLS.find(k => S.b[k] && S.b[k].solar === x.id);
      if (at != null && (x.at == null || at === x.at) && !(S.b[at].frozen > 0) && S.alive[x.o]) continue;
      S.solar.splice(S.solar.indexOf(x), 1);
      for (const q of everyone()) if (q.solar === x.id) q.solar = 0;
      if (S.alive[x.o]) say('☀️ ' + SIDE[x.o].name + ': Solar Guardian сбит');
    }
    for (const x of (S.chan || []).slice()) {
      const p = S.b[x.at];
      if (p && p.chan === x.id && !(p.frozen > 0) && S.alive[x.o]) continue;
      S.chan.splice(S.chan.indexOf(x), 1);
      for (const q of everyone()) if (q.chan === x.id) q.chan = 0;
      if (!S.alive[x.o]) continue;
      if (S.dota[x.o].chaos) S.cd[x.o].chaos = S.turn === x.o ? 5 : 4;
      say('☄️ ' + SIDE[x.o].name + ': Chaotic Offering сбит');
    }
  }
  function summonGolems(o) {
    chanCheck();
    for (const x of (S.chan || []).filter(x => x.o === o)) {
      S.chan.splice(S.chan.indexOf(x), 1); S.b[x.at].chan = 0;
      for (const q of everyone().filter(q => q.t === 'G' && q.o === o)) vanish(q, 'старый голем рассыпался');
      const spot = nearestFree(x.i, null); if (spot == null) continue;
      S.b[spot] = Object.assign(piece(o, 'G'), { frozen: 1, stun: 1, left: RULES.golemTurns });   // первый ход приходит в себя; потом догорает
      (S.golem = S.golem || [0, 0, 0, 0])[o] = 1;
      S.rise = { id: S.id + ':' + S.ply + ':g' + o, k: 'golem', from: spot, p: { o, t: 'G' } };
      say('🔥 ' + SIDE[o].name + ': огненный голем явился');
      collect(spot, o);
    }
  }
  /* ---- Echo Slam ---- */
  const ECHO = 3.2;
  const echoHits = (o, i) => CELLS.filter(k => apart(i, k) <= ECHO && (enemy(o, k) || enemyAir(o, k)));
  const echoPower = n => Math.min(5, 1 + Math.floor(n / 2));   // 1 враг — 1, 2–3 — 2, 4–5 — 3, 6–7 — 4, 8+ — 5
  function doEcho(o, i) {
    const hits = echoHits(o, i), n = echoPower(hits.length);
    S.act = { id: S.id + ':' + S.ply, k: 'echo', from: i, hits, n };
    say('🌋 ' + SIDE[o].name + ': задето врагов ' + hits.length + ', урон ' + n);
    for (const k of hits) strike(k, n, o);
  }
  /* ---- Fist of Death и Culling Blade ---- */
  const reaches = (id, from, to) => {                          // топор бьёт только по восьми прямым, «ход коня» мимо
    const [r, c] = rc(from), [y, x] = rc(to), dr = Math.abs(r - y), dc = Math.abs(c - x);
    return from !== to && Math.max(dr, dc) <= 2 && (id !== 'culling' || !dr || !dc || dr === dc);
  };
  const casterFor = (id, o, to) => CELLS.filter(k => S.b[k] && S.b[k].o === o && !S.b[k].frozen && reaches(id, k, to))
    .sort((a, b) => apart(a, to) - apart(b, to))[0];
  const fistPower = o => Math.floor((S.fod && S.fod[o]) || 1);
  const cdOf = (id, o) => id === 'fist' ? 2 + 2 * fistPower(o) : DOTA[id].cd;   // палец: урон 1 → отдых 4, 2 → 6, 3 → 8
  function doFinisher(o, id, i, by, from) {                   // by ≠ o — щит отразил заклинание
    const p = S.b[i] || (airAt(i) || {}).p; if (!p) return;
    const n = id === 'fist' ? fistPower(o) : p.t === 'P' ? 2 : 3;
    const fx = S.act = { id: S.id + ':' + S.ply, k: id, from, hit: i, n };
    strike(i, n, by);
    if (whereIs(p)) return;
    fx.dead = 1;
    if (by !== o) return;
    if (id === 'culling') { delete S.cd[o].culling; say('🪓 ' + SIDE[o].name + ': добивание, топор снова готов'); return; }
    const before = fistPower(o);
    S.fod = S.fod || [1, 1, 1, 1];
    S.fod[o] += S.fod[o] < 3 ? 1 : .5;
    if (fistPower(o) > before) say('🤜 ' + SIDE[o].name + ': сила Fist of Death растёт, урон ' + fistPower(o));
  }
  /* ---- мины Течиса: видит их только хозяин ---- */
  function doMine(o, to) {
    const m = S.mn[o]; m.n--; if (!m.t) m.t = MINE.regen + 1;
    (S.mines = S.mines || []).push({ o, i: to });
    if (o === S.human) boom(to, '💣');
  }
  function tripMines() {
    const trail = S.trail || []; S.trail = [];
    const blown = [];
    while (trail.length) {
      const i = trail.shift(), p = S.b[i]; if (!p) continue;
      for (const m of (S.mines || []).filter(m => m.o !== p.o && S.alive[p.o])) {
        if (!S.mines.includes(m)) continue;
        if (m.i === i) { S.mines.splice(S.mines.indexOf(m), 1); say('💣 ' + SIDE[p.o].name + ': мина обезврежена'); continue; }   // встали прямо на неё
        if (!near(m.i, i, MINE.range) || S.b[i] !== p || p.t === 'K') continue;
        S.mines.splice(S.mines.indexOf(m), 1); blown.push(m.i);
        say('💥 ' + SIDE[m.o].name + ': мина взорвалась');
        for (const k of CELLS) if (near(m.i, k, MINE.range) && (enemy(m.o, k) || enemyAir(m.o, k))) strike(k, 1, m.o);
      }
      if (S.trail.length) trail.push(...S.trail.splice(0));
    }
    if (blown.length) S.blast = { id: S.id + ':' + S.ply + ':b' + blown.join('.'), k: 'mine', cells: blown };
  }
  /* ---- Tempest Double ---- */
  const twinOf = p => p.tw && everyone().find(q => q !== p && q.tw === p.tw);
  const strays = (p, to) => { const q = twinOf(p), w = q && whereIs(q); return !!w && apart(to, w.i) > TETHER; };
  function vanish(q, why) {                                        // копия рассеивается без награды и банка
    const w = whereIs(q); if (!w) return;
    if (w.a) S.air.splice(S.air.indexOf(w.a), 1); else { S.b[w.i] = null; release(q, w.i); }
    if (S.armed && S.armed.i === w.i) disarm(S.armed.o);
    unbond(q, null); boom(w.i, '⚡'); say('🌩️ ' + SIDE[q.o].name + ': ' + (why || 'копия рассеялась'));
  }
  function settle() {                                         // после любого действия: разорванная связь и мины
    for (const q of everyone().filter(q => q.clone)) { const w = whereIs(q), t = twinOf(q), v = t && whereIs(t); if (w && v && apart(w.i, v.i) > TETHER) vanish(q); }
    tripMines();
    chanCheck();
    golemCheck();
  }
  const tempestSpots = i => CELLS.filter(k => near(i, k, 1) && !S.b[k] && !airAt(k));
  function doTempest(o, i, to) {
    const p = S.b[i];
    for (const q of everyone().filter(q => q.clone && q.o === o)) vanish(q);
    p.tw = S.ply * 4 + o + 1;
    S.b[to] = Object.assign(piece(o, p.t), { hp: p.hp, tw: p.tw, clone: 1, left: 8 });
    S.act = { id: S.id + ':' + S.ply, k: 'tempest', from: i, hit: to };
    collect(to, o);
  }
  /* ---- Spell Steal ---- */
  const remember = (o, id) => { (S.spells = S.spells || [null, null, null, null])[o] = id === 'activate' ? 'remnant' : id; };
  const isStolen = (o, id) => !!(S.stolen && S.stolen[o] && S.stolen[o].id === id);
  /* у кого есть что украсть: живой чужой король, чья последняя способность тебе ещё не принадлежит */
  const stealFrom = o => [0, 1, 2, 3].filter(k => {
    const id = k !== o && S.alive[k] && S.spells && S.spells[k];
    return !!DOTA[id] && (!S.dota[o][id] || isStolen(o, id)) && !(isStolen(o, 'infest') && insideOf(o));
  });
  function dropStolen(o) {                                     // украденное пропало, остаток отдыха переходит на Spell Steal
    const s = S.stolen && S.stolen[o]; if (!s) return;
    S.stolen[o] = null;
    let left = S.cd[o][s.id] || 0; delete S.dota[o][s.id]; delete S.cd[o][s.id];
    if (s.id === 'remnant') { left = Math.max(left, S.cd[o].activate || 0); delete S.dota[o].activate; delete S.cd[o].activate; S.rem = (S.rem || []).filter(x => x.o !== o); }
    if (s.id === 'requiem') disarm(o);
    if (s.id === 'bomb' && S.mn && S.mn[o]) { if (!S.mn[o].n) left = Math.max(left, S.mn[o].t); S.mn[o] = null; }
    if (left > (S.cd[o].spellsteal || 0)) S.cd[o].spellsteal = left;
    say('🎭 ' + SIDE[o].name + ': украденная способность пропала');
  }
  function doSteal(o, k) {
    const king = c => CELLS.find(i => S.b[i] && S.b[i].o === c && S.b[i].t === 'K'), from = king(k), me = king(o), id = S.spells[k];
    if (from != null && guard(o, from).by !== o) return;        // щит на короле: кража сорвалась
    if (!isStolen(o, id)) { dropStolen(o); give(o, id); }
    (S.stolen = S.stolen || [null, null, null, null])[o] = { id, left: 11 };
    say('🎭 ' + SIDE[o].name + ' украли: ' + DOTA[id].name);
    if (from != null && me != null) S.act = { id: S.id + ':' + S.ply, k: 'steal', from: me, hit: from, ic: DOTA[id].ic };
  }
  /* ---- Sunder ---- */
  const sunderWith = i => CELLS.filter(k => k !== i && near(i, k, 2) && S.b[k] && S.b[k].t !== 'K' && !hidden(k));
  function doSunder(o, i, j) {
    if (guard(o, j).by !== o) return;
    const a = S.b[i], b = S.b[j], pct = x => Math.floor(x.hp * 100 / RULES.hp[x.t]), pa = pct(a), pb = pct(b);
    a.hp = Math.max(1, Math.floor(RULES.hp[a.t] * pb / 100)); b.hp = Math.max(1, Math.floor(RULES.hp[b.t] * pa / 100));
    boom(i, '🔄'); boom(j, '🔄');
    S.act = { id: S.id + ':' + S.ply, k: 'sunder', from: i, hit: j };
  }
  function diveStep(o) {                                      // полёт к следующему огненному клону
    const d = S.dive; if (!d || d.o !== o) return;
    const from = CELLS.find(k => S.b[k] && S.b[k].dive === d.id), m = remnants(o)[0];
    if (from == null || !m) return endTurn();
    const p = S.b[from]; S.rem.splice(S.rem.indexOf(m), 1);
    for (const k of CELLS) if (near(m.i, k, 1) && (enemy(o, k) || enemyAir(o, k))) strike(k, 2, o);
    const alive = S.b[from] === p, spot = alive ? nearestFree(m.i, from) : from;
    S.act = { id: S.id + ':' + S.ply + ':f' + remnants(o).length, k: 'fire', from, hit: m.i, to: spot, p: { o: p.o, t: p.t }, dead: !alive };
    if (alive) jump(p, from, spot);
    settle();
    if (!alive || S.over || !remnants(o).length || !CELLS.some(k => S.b[k] === p)) return endTurn();
    sel = -1; targets = []; aim = null; save(); render();
  }
  function useDota(id, o, i, to) {
    if (!dotaReady(id, o)) return;
    if (id === 'infest' && insideOf(o)) return exitHost(o);
    if (id === 'spellsteal' && !stealFrom(o).includes(i)) return;
    if ((id === 'fist' || id === 'culling') && casterFor(id, o, i) == null) return;
    if (id === 'bomb' && (S.mines || []).some(m => m.i === to)) return toast('Тут уже лежит мина.');
    const d = DOTA[id];
    S.mana[o] -= d.mana;
    if (d.skill && id !== 'requiem' && id !== 'spellsteal') remember(o, id);
    if (id === 'requiem') { S.armed = { o, i }; if (o === S.human) toast('👻 Реквием заряжен. Теперь сделай ход.'); sel = -1; targets = []; save(); return render(); }
    if (d.cd && id !== 'infest' && id !== 'bomb' && id !== 'chaos') S.cd[o][id] = id === 'remnant' ? 1 : cdOf(id, o) + 1;   // клон Эмбера: по одному за ход
    if (d.qty) S.dota[o][id]--;
    say(d.ic + ' ' + SIDE[o].name + ': ' + d.name);
    if (id === 'blink') { boom(i, '✨'); return doMove(i, to); }
    if (id === 'activate') { const key = S.ply * 4 + o + 1; S.b[i].dive = key; S.dive = { o, id: key }; return diveStep(o); }
    if (id === 'hook') doHook(o, i, to);
    else if (id === 'charge') doCharge(o, i, to);
    else if (id === 'bind') doBind(o, i, to);
    else if (id === 'infest') doInfest(o, i, to);
    else if (id === 'sunder') doSunder(o, i, to);
    else if (id === 'bomb') doMine(o, to);
    else if (id === 'tempest') doTempest(o, i, to);
    else if (id === 'chaos') doChaos(o, i, to);
    else if (id === 'echo') doEcho(o, i);
    else if (id === 'spellsteal') doSteal(o, i);                       // здесь i — цвет короля
    else if (id === 'solar') { const key = S.ply * 4 + o + 1; S.b[i].solar = key; (S.solar = S.solar || []).push({ o, id: key, at: i, i: to }); S.act = { id: S.id + ':' + S.ply, k: 'sun', from: i, hit: to }; }
    else if (id === 'arena') { (S.arenas = S.arenas || []).push({ o, i: to, left: 5 }); S.act = { id: S.id + ':' + S.ply, k: 'arena', from: i, hit: to }; }
    else if (id === 'remnant') { (S.rem = S.rem || []).push({ o, i: to }); S.act = { id: S.id + ':' + S.ply + ':r' + o, k: 'spawn', from: i, hit: to }; }
    else if (id === 'counter') { boom(i, d.ic); S.b[i].shield = 3; S.act = { id: S.id + ':' + S.ply, k: 'shield', from: i }; }
    else boom(i, d.ic);
    let by = o;
    const from = id === 'fist' || id === 'culling' ? casterFor(id, o, i) : null;
    if (id === 'eul' || id === 'dagon' || id === 'midas' || id === 'frost' || id === 'fist' || id === 'culling') { const g = guard(o, i); by = g.by; if (g.i < 0 || (by !== o && ((id === 'midas' && S.b[g.i].t !== 'P')))) i = -1; else i = g.i; }
    if (i < 0) {}
    else if (id === 'eul') { const p = S.b[i]; if (S.armed && S.armed.i === i) disarm(S.armed.o); p.burn = 0; p.sink = 0; S.air.push({ p, i, by: o, left: STOCK.air }); S.b[i] = null; }
    else if (id === 'frost') { const p = S.b[i]; p.frozen = 2; p.root = 1; p.stun = 0; S.act = { id: S.id + ':' + S.ply, k: 'frost', from: i }; }
    else if (id === 'flask') S.b[i].hp = Math.min(RULES.hp[S.b[i].t], S.b[i].hp + 2);
    else if (id === 'fist' || id === 'culling') doFinisher(o, id, i, by, from);
    else if (id === 'dagon') strike(i, 2, by);
    else if (id === 'midas') { kill(i, by); S.money[by] += 5; }
    if ((d.skill || d.turn) && id !== 'remnant' && id !== 'bomb') return endTurn();   // клон и мина не тратят ход
    sel = -1; targets = [];
    settle();
    if (S.over || !allLegal(o).length) return next(false);    // предмет оставил без ходов
    save(); render();
  }
  let seenFx = '';
  function playFx() {                                         // разлёт душ: видно всем игрокам
    const f = S.fx; if (!f || f.id === seenFx) return; seenFx = f.id;
    const el = root.querySelector('.fc[data-i="' + f.i + '"]'); if (!el) return;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, len = r.width * STOCK.range;
    const mk = (cls, size) => { const e = document.createElement('div'); e.className = cls; e.style.left = x + 'px'; e.style.top = y + 'px'; if (size) e.style.width = e.style.height = size; document.body.appendChild(e); return e; };
    const hole = mk('rvortex', len * 2 + 'px');
    hole.animate([{ transform: 'translate(-50%,-50%) scale(.1) rotate(0deg)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'translate(-50%,-50%) scale(1.15) rotate(160deg)', opacity: 0 }], { duration: 1500, easing: 'ease-out' }).onfinish = () => hole.remove();
    for (let j = 0; j < f.n; j++) {
      const a = 2 * Math.PI * j / f.n - Math.PI / 2 - S.human * Math.PI / 2, e = mk('soul');
      const at_ = (d, k) => `translate(-85%,-50%) translate(${Math.cos(a) * len * d}px,${Math.sin(a) * len * d}px) rotate(${a}rad) scale(${k})`;
      e.animate([{ transform: at_(0, .3), opacity: 0 }, { transform: at_(.2, 1), opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { transform: at_(1, 1.15), opacity: 0 }], { duration: 1200, delay: 120, easing: 'cubic-bezier(.3,.6,.6,1)', fill: 'backwards' }).onfinish = () => e.remove();
    }
  }
  /* ---- прицел хука ---- */
  let hookDir = [-1, 0];
  function drawHook() {
    const wrap = $('.fwrap'); let svg = wrap.querySelector('.haim');
    const on = !!(aim && aim.startsWith('hk:') && myTurn());
    $('#fboard').classList.toggle('aiming', on);
    if (!on) { if (svg) svg.remove(); return; }
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'haim'); svg.setAttribute('viewBox', '0 0 14 14'); wrap.appendChild(svg); }
    const from = +aim.slice(3), [r, c] = rc(from), [dr, dc] = hookDir, h = hookTrace(from, dr, dc, true);
    let [vy, vx] = hookDir; for (let k = 0; k < S.human; k++) [vy, vx] = [-vx, vy];
    const [vr, vc] = view(from), x = vc + .5, y = vr + .5, ex = x + vx * h.t, ey = y + vy * h.t;
    let mark = '';
    if (h.i >= 0) { const [a, b] = view(h.i); mark = '<circle class="hmark" cx="' + (b + .5) + '" cy="' + (a + .5) + '" r=".55"/>'; }
    svg.innerHTML = '<circle class="hring" cx="' + x + '" cy="' + y + '" r="' + STOCK.hook + '"/><line class="hline" x1="' + x + '" y1="' + y + '" x2="' + ex + '" y2="' + ey + '"/><circle class="htip" cx="' + ex + '" cy="' + ey + '" r=".22"/>' + mark;
  }
  /* ---- стены арены и солнечная печать ---- */
  function drawFields() {
    const wrap = $('.fwrap'); let svg = wrap.querySelector('.hfield');
    const arenas = S.arenas || [], suns = S.solar || [];
    if (!arenas.length && !suns.length) { if (svg) svg.remove(); return; }
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'hfield'); svg.setAttribute('viewBox', '0 0 14 14'); wrap.appendChild(svg); }
    const SHAPE = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) < 2 || Math.abs(y) < 2) SHAPE.push([y, x]);
    const edges = c => {                                       // наружные стороны поля: [середина, наружу]
      const [cr, cc] = view(c), has = new Set(CELLS.filter(k => inField(c, k)).map(k => view(k).join()));
      const out = [];
      for (const [y, x] of SHAPE) { const r = cr + y, q = cc + x; if (!has.has(r + ',' + q)) continue;
        for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has.has((r + dy) + ',' + (q + dx))) out.push([q + .5 + dx * .5, r + .5 + dy * .5, dx, dy]); }
      return out;
    };
    const line = (x, y, dx, dy, cls) => '<line class="' + cls + '" x1="' + (x - dy * .5) + '" y1="' + (y - dx * .5) + '" x2="' + (x + dy * .5) + '" y2="' + (y + dx * .5) + '"/>';
    let h = '';
    for (const a of arenas) {
      for (const [x, y, dx, dy] of edges(a.i)) h += line(x, y, dx, dy, 'wall') + line(x, y, dx, dy, 'trim') +
        '<line class="spear" x1="' + (x + dy * .28 - dx * .15) + '" y1="' + (y + dx * .28 - dy * .15) + '" x2="' + (x + dy * .28 + dx * .42) + '" y2="' + (y + dx * .28 + dy * .42) + '"/>' +
        '<path class="tip" d="M' + (x + dy * .28 + dx * .6) + ' ' + (y + dx * .28 + dy * .6) + 'L' + (x + dy * .36 + dx * .38) + ' ' + (y + dx * .36 + dy * .38) + 'L' + (x + dy * .2 + dx * .38) + ' ' + (y + dx * .2 + dy * .38) + 'Z"/>' +
        '<circle class="shield" cx="' + (x - dy * .14) + '" cy="' + (y - dx * .14) + '" r=".2"/><circle class="boss" cx="' + (x - dy * .14) + '" cy="' + (y - dx * .14) + '" r=".06"/>';
      const [r, c] = view(a.i); h += '<text class="left" x="' + (c + .5) + '" y="' + (r - 1.55) + '">🔱 ' + Math.min(4, a.left) + '</text>';
    }
    for (const s of suns) {
      for (const [x, y, dx, dy] of edges(s.i)) h += line(x, y, dx, dy, 'sunwall');
      const [r, c] = view(s.i), x = c + .5, y = r + .5;
      let rays = ''; for (let k = 0; k < 12; k++) { const an = k * Math.PI / 6; rays += '<line x1="' + Math.cos(an) * .62 + '" y1="' + Math.sin(an) * .62 + '" x2="' + Math.cos(an) * (k % 2 ? 1.1 : 1.5) + '" y2="' + Math.sin(an) * (k % 2 ? 1.1 : 1.5) + '"/>'; }
      h += '<g transform="translate(' + x + ' ' + y + ')"><g class="seal" stroke="' + SIDE[s.o].col + '"><g class="rays">' + rays + '</g><circle r=".55"/></g></g>';
    }
    svg.innerHTML = h;
  }
  /* ---- живая рисованая цепь между связанными ---- */
  function drawBonds() {
    const wrap = $('.fwrap'); let svg = wrap.querySelector('.hbond');
    const list = (S.bonds || []).map(x => ({ x, at: CELLS.filter(i => (S.b[i] && S.b[i].bond === x.id && !hidden(i)) || (airAt(i) && airAt(i).p.bond === x.id)) })).filter(b => b.at.length === 2);
    if (!list.length) { if (svg) svg.remove(); return; }
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'hbond'); svg.setAttribute('viewBox', '0 0 14 14'); wrap.appendChild(svg); }
    let h = '<defs><filter id="rough" x="-30%" y="-30%" width="160%" height="160%" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="1.7" numOctaves="2" seed="1"><animate attributeName="seed" values="1;5;9;13;17" dur=".5s" calcMode="discrete" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" scale=".16"/></filter></defs>';
    for (const { x, at } of list) {
      const [a, b] = at.map(i => { const [r, c] = view(i); return [c + .5, r + .72]; });
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + .45;
      const n = Math.max(5, Math.round(len / .26));
      let links = '';
      for (let k = 0; k <= n; k++) {
        const t = k / n, u = 1 - t, px = u * u * a[0] + 2 * u * t * mx + t * t * b[0], py = u * u * a[1] + 2 * u * t * my + t * t * b[1];
        const an = Math.atan2(2 * u * (my - a[1]) + 2 * t * (b[1] - my), 2 * u * (mx - a[0]) + 2 * t * (b[0] - mx)) * 180 / Math.PI;
        links += '<g transform="translate(' + px + ' ' + py + ') rotate(' + an + ')"><ellipse class="ln' + (k % 2 ? ' thin' : '') + '" style="animation-delay:' + (-k * .09) + 's" rx=".2" ry="' + (k % 2 ? .045 : .12) + '"/></g>';
      }
      const path = 'M' + a + ' Q' + mx + ' ' + my + ' ' + b;
      h += '<g filter="url(#rough)"><path class="bglow" d="' + path + '"/><path class="bblue" d="' + path + '"/>' + links + '</g>' +
        '<text class="bleft" x="' + mx + '" y="' + (my - .05) + '">' + Math.min(4, x.left) + '</text>';
    }
    svg.innerHTML = h;
  }
  /* ---- хук и разгон: видно всем ---- */
  const seenAct = new Set(); let actUntil = 0;
  const veil = new Set();
  function playAct() {
    const f = [S.act, S.sfx, S.blast, S.rise].find(x => x && !seenAct.has(x.id)); if (!f) return; seenAct.add(f.id); setTimeout(playAct, 0);
    const board = $('#fboard'), q = board.getBoundingClientRect(), u = q.width / N; if (!u) return;
    const toView = (r, c) => { for (let k = 0; k < S.human; k++) [r, c] = [N - 1 - c, r]; return [q.left + (c + .5) * u, q.top + (r + .5) * u]; };
    const xy = i => toView(...rc(i)), mv = (p, k) => 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-50%) ' + (k || '');
    const mk = (cls, inner, size) => { const e = document.createElement('div'); e.className = 'act ' + cls; if (size) e.style.width = e.style.height = size + 'px'; if (inner) e.innerHTML = inner; document.body.appendChild(e); return e; };
    const fig = p => mk('afig', '<img alt="" src="' + art(p.o, p.t) + '">', u);
    const hide = i => { veil.add(i); const el = board.querySelector('.fc[data-i="' + i + '"]'); if (el) el.classList.add('acthide'); return () => { veil.delete(i); const n = board.querySelector('.fc[data-i="' + i + '"]'); if (n) n.classList.remove('acthide'); }; };
    actUntil = Date.now() + 2300;
    const go = (e, frames, opt) => e.animate(frames, Object.assign({ fill: 'forwards' }, opt));
    const bang = (at_, txt, delay) => { const e = mk('abang', txt); e.style.fontSize = u * 1.1 + 'px'; go(e, [{ transform: mv(at_, 'scale(.2)'), opacity: 0 }, { transform: mv(at_, 'scale(1.5)'), opacity: 1, offset: .3 }, { transform: mv(at_, 'scale(1)'), opacity: 0 }], { duration: 600, delay, fill: 'both' }).onfinish = () => e.remove(); };
    if (f.k === 'shield') { const e = mk('ashield', '', u * 1.5), p = xy(f.from); go(e, [{ transform: mv(p, 'scale(2.2) rotate(-90deg)'), opacity: 0 }, { transform: mv(p, 'scale(1) rotate(0deg)'), opacity: 1, offset: .5 }, { transform: mv(p, 'scale(1.1) rotate(30deg)'), opacity: 0 }], { duration: 1000 }).onfinish = () => e.remove(); return; }
    const a = xy(f.from);
    const mist = (at_, big, delay) => {                         // кровяной туман
      for (let j = 0; j < (big ? 34 : 12); j++) { const e = mk('ablood', '', u * (.08 + Math.random() * .16)), an = Math.random() * 7, d = u * (.3 + Math.random() * (big ? 1.9 : .8)), to_ = [at_[0] + Math.cos(an) * d, at_[1] + Math.sin(an) * d];
        go(e, [{ transform: mv(at_, 'scale(1)'), opacity: 1 }, { transform: mv(to_, 'scale(1.1)'), opacity: .9, offset: .55 }, { transform: mv([to_[0], to_[1] + u * .7], 'scale(.4)'), opacity: 0 }], { duration: 700 + Math.random() * 600, delay, easing: 'ease-out', fill: 'both' }).onfinish = () => e.remove(); }
      for (let j = 0; j < (big ? 7 : 2); j++) { const e = mk('amist', '', u * (1.2 + Math.random())), p = [at_[0] + (Math.random() - .5) * u, at_[1] + (Math.random() - .5) * u];
        go(e, [{ transform: mv(at_, 'scale(.2)'), opacity: 0 }, { transform: mv(p, 'scale(1)'), opacity: .95, offset: .25 }, { transform: mv([p[0], p[1] - u * .6], 'scale(1.8)'), opacity: 0 }], { duration: big ? 1700 : 900, delay: delay + j * 60, fill: 'both' }).onfinish = () => e.remove(); }
    };
    if (f.k === 'mist') { mist(a, true, 0); return; }
    if (f.k === 'infest') {                                     // фигура ныряет в носителя
      const b = xy(f.hit), me = fig(f.p);
      go(me, [{ transform: mv(a, 'scale(1)'), opacity: 1 }, { transform: mv([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - u], 'scale(1.2)'), opacity: 1 }, { transform: mv(b, 'scale(.1) rotate(540deg)'), opacity: .3 }], { duration: 700, easing: 'ease-in' }).onfinish = () => me.remove();
      mist(b, false, 650); return;
    }
    if (f.k === 'exit') {                                       // вылезает наружу
      mist(a, f.rip, 0);
      if (f.rip) { bang(a, '🩸', 0); board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,5px)' }, { transform: 'translate(7px,-6px)' }, { transform: 'translate(-5px,-3px)' }, { transform: 'translate(0,0)' }], { duration: 400 }); }
      if (f.to != null) { const b = xy(f.to), show = hide(f.to), me = fig(f.p); go(me, [{ transform: mv(a, 'scale(.1) rotate(-360deg)') }, { transform: mv([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - u], 'scale(1.35)') }, { transform: mv(b, 'scale(1)') }], { duration: 650, easing: 'ease-out' }).onfinish = () => { show(); me.remove(); }; }
      return;
    }
    if (f.k === 'fist') {                                      // мгновенная жидкая огненная молния, расширяется и гаснет
      const b = xy(f.hit), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const jag = amp => { const pts = [a]; for (let k = 1; k < 6; k++) { const t = k / 6, w = (k % 2 ? 1 : -1) * (.3 + Math.random() * .7) * u * amp / 2; pts.push([a[0] + dx * t + nx * w, a[1] + dy * t + ny * w]); } pts.push(b); return pts.map(p => p.map(Math.round).join(',')).join(' '); };
      const line = (pts, col, w) => '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
      const main = jag(.7);
      let body = line(main, '#b30000', u * .75) + line(main, '#ff5a00', u * .42) + line(main, '#ffd23a', u * .2) + line(main, '#fff', u * .07);
      for (let j = 0; j < 4; j++) { const br = jag(1.2 + j * .35); body += line(br, '#ff3300', u * .13) + line(br, '#ffe08a', u * .04); }
      const e = mk('afist', '<svg width="100%" height="100%">' + body + '</svg>');
      go(e, [{ opacity: 0 }, { opacity: 1, offset: .07 }, { opacity: .35, offset: .14 }, { opacity: 1, offset: .22 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 850 });
      e.querySelectorAll('polyline').forEach(l => { const w = +l.getAttribute('stroke-width'); l.animate([{ strokeWidth: w * .3 }, { strokeWidth: w * 1.15, offset: .3 }, { strokeWidth: w * 1.9 }], { duration: 850, fill: 'forwards', easing: 'ease-out' }); });
      setTimeout(() => e.remove(), 950);
      const big = f.dead ? 1.35 : 1;
      for (const [sz, d] of [[3.2, 80], [4.6, 200]]) { const r = mk('afire', '', u * sz * big); go(r, [{ transform: mv(b, 'scale(.1)'), opacity: 1 }, { transform: mv(b, 'scale(1)'), opacity: 0 }], { duration: 800, delay: d, fill: 'both', easing: 'ease-out' }); setTimeout(() => r.remove(), 1400); }
      for (let j = 0; j < 30 * big; j++) { const d = mk('adrop', '', u * (.1 + Math.random() * .2)), an = Math.random() * 7, far = u * (.4 + Math.random() * 1.8) * big, to_ = [b[0] + Math.cos(an) * far, b[1] + Math.sin(an) * far]; go(d, [{ transform: mv(b), opacity: 1 }, { transform: mv(to_, 'scale(1)'), opacity: 1, offset: .5 }, { transform: mv([to_[0], to_[1] + u * .9], 'scale(.3, 1.6)'), opacity: 0 }], { duration: 700 + Math.random() * 500, delay: 90, fill: 'both', easing: 'ease-out' }); setTimeout(() => d.remove(), 1600); }
      bang(b, '-' + f.n, 150); if (f.dead) bang(b, '☠️', 600);
      board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,3px)' }, { transform: 'translate(5px,-4px)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(0,0)' }], { duration: 320, delay: 90 });
      return;
    }
    if (f.k === 'culling') {                                   // огромный топор рубит сверху, кровь во все стороны
      const b = xy(f.hit), hit = 420, big = f.dead ? 1.5 : 1;
      const axe = mk('aaxe', '<svg viewBox="0 0 100 100" width="100%" height="100%"><rect x="46" y="8" width="8" height="90" rx="3" fill="#5a3418" stroke="#1d0d04" stroke-width="2"/><path d="M46 14C26 2 8 14 4 34c-2 12 3 22 10 28 4-16 16-22 32-18z" fill="#cfd4da" stroke="#2a2d33" stroke-width="3"/><path d="M54 14c20-12 38 0 42 20 2 12-3 22-10 28-4-16-16-22-32-18z" fill="#cfd4da" stroke="#2a2d33" stroke-width="3"/><path d="M4 34c-2 12 3 22 10 28 2-8 6-13 11-16C14 46 7 42 4 34zM96 34c2 12-3 22-10 28-2-8-6-13-11-16 11 0 18-4 21-12z" fill="#c00d14"/><circle cx="50" cy="29" r="9" fill="#8e1016" stroke="#2a2d33" stroke-width="3"/></svg>', u * 3);
      go(axe, [{ transform: mv([b[0] - u * .4, b[1] - u * 3.4], 'rotate(-110deg) scale(.6)'), opacity: 0 }, { transform: mv([b[0] - u * .6, b[1] - u * 2.8], 'rotate(-75deg) scale(1.15)'), opacity: 1, offset: .5 }, { transform: mv([b[0], b[1] - u * .7], 'rotate(55deg) scale(1.1)'), opacity: 1, offset: .72, easing: 'ease-in' }, { transform: mv([b[0], b[1] - u * .6], 'rotate(48deg) scale(1.1)'), opacity: 1, offset: .9 }, { transform: mv([b[0], b[1] - u * .6], 'rotate(48deg) scale(1)'), opacity: 0 }], { duration: 580 / .9 });
      setTimeout(() => axe.remove(), 1200);
      for (const [rot, d] of [[35, hit], [-40, hit + 90]]) { const sl = mk('aslash'); sl.style.width = u * 4 * big + 'px'; sl.style.height = u * .24 + 'px'; go(sl, [{ transform: mv(b, 'rotate(' + rot + 'deg) scale(.05,1)'), opacity: 1 }, { transform: mv(b, 'rotate(' + rot + 'deg) scale(1,1.3)'), opacity: 1, offset: .4 }, { transform: mv(b, 'rotate(' + rot + 'deg) scale(1.1,.1)'), opacity: 0 }], { duration: 520, delay: d, fill: 'both' }); setTimeout(() => sl.remove(), 1500); }
      mist(b, f.dead, hit);
      for (let j = 0; j < 46 * big; j++) { const d = mk('ablood', '', u * (.07 + Math.random() * .22)), an = Math.random() * 7, far = u * (.5 + Math.random() * 2.4) * big, to_ = [b[0] + Math.cos(an) * far, b[1] + Math.sin(an) * far - u * .5]; go(d, [{ transform: mv(b), opacity: 0 }, { opacity: 1, offset: .05 }, { transform: mv(to_, 'rotate(' + an + 'rad) scale(1.8,.8)'), opacity: 1, offset: .5 }, { transform: mv([to_[0], to_[1] + u * 1.4], 'scale(.6,1.4)'), opacity: 0 }], { duration: 800 + Math.random() * 600, delay: hit, fill: 'both', easing: 'ease-out' }); setTimeout(() => d.remove(), 2300); }
      for (let j = 0; j < 8 * big; j++) { const d = mk('asplat', '', u * (.3 + Math.random() * .6)), p = [b[0] + (Math.random() - .5) * u * 3 * big, b[1] + (Math.random() - .5) * u * 3 * big]; go(d, [{ transform: mv(p, 'scale(.1)'), opacity: 0 }, { transform: mv(p, 'scale(1.1)'), opacity: .95, offset: .1 }, { transform: mv(p, 'scale(1)'), opacity: .8, offset: .75 }, { transform: mv([p[0], p[1] + u * .3], 'scale(1,1.3)'), opacity: 0 }], { duration: 1500, delay: hit + j * 15, fill: 'both' }); setTimeout(() => d.remove(), 2400); }
      bang(b, '-' + f.n, hit + 80); if (f.dead) bang(b, '☠️', hit + 500);
      board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(3px,10px)' }, { transform: 'translate(-7px,-5px)' }, { transform: 'translate(5px,3px)' }, { transform: 'translate(0,0)' }], { duration: 380, delay: hit });
      return;
    }
    if (f.k === 'echo') {                                      // удар о землю, волна, потом жёлтые сферы со следом
      const slam = 340, d7 = u * 7.4;
      const me = mk('aquake2', '', u * 1.4); go(me, [{ transform: mv([a[0], a[1] - u * 2], 'scale(1.6)'), opacity: 0 }, { opacity: 1, offset: .5 }, { transform: mv(a, 'scale(.8)'), opacity: 1 }], { duration: slam, easing: 'ease-in', fill: 'both' }); setTimeout(() => me.remove(), slam);
      const area = mk('aarea', '', d7); go(area, [{ transform: mv(a, 'scale(.05)'), opacity: 0 }, { opacity: 1, offset: .08 }, { transform: mv(a, 'scale(1)'), opacity: 1, offset: .3 }, { transform: mv(a, 'scale(1)'), opacity: .8, offset: .75 }, { transform: mv(a, 'scale(1.04)'), opacity: 0 }], { duration: 1700, delay: slam, fill: 'both', easing: 'ease-out' }); setTimeout(() => area.remove(), 2500);
      for (let j = 0; j < 3; j++) { const r = mk('awave', '', d7 * 1.08); go(r, [{ transform: mv(a, 'scale(.05)'), opacity: 1 }, { transform: mv(a, 'scale(1)'), opacity: 0 }], { duration: 650, delay: slam + j * 130, fill: 'both', easing: 'ease-out' }); setTimeout(() => r.remove(), 1900); }
      let cr = ''; for (let j = 0; j < 14; j++) { let an = j * Math.PI / 7 + Math.random() * .3, x = 50, y = 50, pts = '50,50'; for (let k = 1; k <= 4; k++) { an += (Math.random() - .5) * .7; x += Math.cos(an) * 12; y += Math.sin(an) * 12; pts += ' ' + x.toFixed(1) + ',' + y.toFixed(1); } cr += '<polyline points="' + pts + '" fill="none" stroke="#3a2200" stroke-width="1.8"/><polyline points="' + pts + '" fill="none" stroke="#ffd21a" stroke-width=".7"/>'; }
      const crack = mk('acrack', '<svg viewBox="0 0 100 100" width="100%" height="100%">' + cr + '</svg>', d7); go(crack, [{ transform: mv(a, 'scale(.1)'), opacity: 0 }, { transform: mv(a, 'scale(1)'), opacity: 1, offset: .15 }, { opacity: 1, offset: .7 }, { transform: mv(a, 'scale(1)'), opacity: 0 }], { duration: 1900, delay: slam, fill: 'both' }); setTimeout(() => crack.remove(), 2600);
      for (let j = 0; j < 44; j++) { const e = mk('arock', '', u * (.1 + Math.random() * .2)), an = Math.random() * 7, far = u * (.6 + Math.random() * 3), to_ = [a[0] + Math.cos(an) * far, a[1] + Math.sin(an) * far]; go(e, [{ transform: mv(a), opacity: 1 }, { transform: mv([(a[0] + to_[0]) / 2, (a[1] + to_[1]) / 2 - u * (1 + Math.random())], 'rotate(200deg)'), opacity: 1, offset: .5 }, { transform: mv(to_, 'rotate(420deg)'), opacity: 0 }], { duration: 600 + Math.random() * 400, delay: slam, fill: 'both' }); setTimeout(() => e.remove(), 1900); }
      board.animate([0, 1, 2, 3, 4, 5, 6, 7].map(k => ({ transform: k % 7 ? 'translate(' + (Math.random() - .5) * 24 + 'px,' + (Math.random() - .5) * 24 + 'px)' : 'translate(0,0)' })), { duration: 520, delay: slam });
      bang(a, '💥', slam);
      f.hits.forEach((c, n) => {
        const b = xy(c), mx = (a[0] + b[0]) / 2 + (n % 2 ? 1 : -1) * u * .8, my = (a[1] + b[1]) / 2 - u * 1.3, start = slam + 420 + n * 70;
        for (let j = 0; j < 7; j++) { const e = mk('aorb', '', u * (.75 - j * .085)), fr = []; for (let k = 0; k <= 8; k++) { const t = k / 8, q = 1 - t; fr.push({ transform: mv([q * q * a[0] + 2 * q * t * mx + t * t * b[0], q * q * a[1] + 2 * q * t * my + t * t * b[1]]), opacity: k === 8 ? 0 : 1 - j * .12 }); } go(e, fr, { duration: 520, delay: start + j * 34, fill: 'both', easing: 'ease-in' }); setTimeout(() => e.remove(), start + 900); }
        const hitR = mk('awave', '', u * 2.2); go(hitR, [{ transform: mv(b, 'scale(.1)'), opacity: 1 }, { transform: mv(b, 'scale(1)'), opacity: 0 }], { duration: 420, delay: start + 500, fill: 'both' }); setTimeout(() => hitR.remove(), start + 1100);
        bang(b, '-' + f.n, start + 500);
      });
      actUntil = Date.now() + 2600;
      return;
    }
    if (f.k === 'chaos') {                                     // ритуал начат: искры стягиваются в круг
      const b = xy(f.hit);
      for (let j = 0; j < 22; j++) { const e = mk('adrop', '', u * (.1 + Math.random() * .16)), an = j * .57, p = [b[0] + Math.cos(an) * u * 2, b[1] + Math.sin(an) * u * 2]; go(e, [{ transform: mv(p), opacity: 0 }, { opacity: 1, offset: .3 }, { transform: mv(b, 'scale(.3)'), opacity: 0 }], { duration: 700, delay: j * 40, fill: 'both', easing: 'ease-in' }); setTimeout(() => e.remove(), 1800); }
      return;
    }
    if (f.k === 'golem') {                                     // адский коллапс и голем
      const hit = 650, show = hide(f.from), me = fig(f.p);
      const met = mk('afire', '', u * 2); go(met, [{ transform: mv([a[0] + u * 3, a[1] - u * 7], 'scale(.5)'), opacity: 1 }, { transform: mv(a, 'scale(1.3)'), opacity: 1 }], { duration: hit, fill: 'both', easing: 'ease-in' }); setTimeout(() => met.remove(), hit);
      for (let j = 0; j < 26; j++) { const e = mk('adrop', '', u * (.12 + Math.random() * .22)), an = Math.random() * 7, p = [a[0] + Math.cos(an) * u * 3, a[1] + Math.sin(an) * u * 3]; go(e, [{ transform: mv(p), opacity: 0 }, { opacity: 1, offset: .3 }, { transform: mv(a, 'scale(.4)'), opacity: 0 }], { duration: hit, delay: Math.random() * 120, fill: 'both', easing: 'ease-in' }); setTimeout(() => e.remove(), hit + 300); }
      for (const [sz, d] of [[3, hit], [6, hit + 110]]) { const r = mk('afire', '', u * sz); go(r, [{ transform: mv(a, 'scale(.1)'), opacity: 1 }, { transform: mv(a, 'scale(1)'), opacity: 0 }], { duration: 800, delay: d, fill: 'both', easing: 'ease-out' }); setTimeout(() => r.remove(), 2200); }
      for (let j = 0; j < 30; j++) { const e = mk('arock', '', u * (.1 + Math.random() * .24)), an = Math.random() * 7, far = u * (.8 + Math.random() * 2), to_ = [a[0] + Math.cos(an) * far, a[1] + Math.sin(an) * far]; go(e, [{ transform: mv(a), opacity: 1 }, { transform: mv(to_, 'rotate(500deg)'), opacity: 0 }], { duration: 700, delay: hit, fill: 'both', easing: 'ease-out' }); setTimeout(() => e.remove(), 1800); }
      go(me, [{ transform: mv(a, 'scale(.1)'), opacity: 0 }, { transform: mv(a, 'scale(.1)'), opacity: 0, offset: .45 }, { transform: mv(a, 'scale(2)'), opacity: 1, offset: .75 }, { transform: mv(a, 'scale(1)'), opacity: 1 }], { duration: 1600 });
      board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-9px,7px)' }, { transform: 'translate(8px,-6px)' }, { transform: 'translate(-4px,3px)' }, { transform: 'translate(0,0)' }], { duration: 450, delay: hit });
      setTimeout(() => { me.remove(); show(); }, 1620);
      return;
    }
    if (f.k === 'mine') {
      f.cells.forEach((c, n) => {
        const p = xy(c), d = n * 140, r = mk('aboom', '', u * 5);
        go(r, [{ transform: mv(p, 'scale(.1)'), opacity: 1 }, { transform: mv(p, 'scale(1)'), opacity: 0 }], { duration: 750, delay: d, fill: 'both' }); setTimeout(() => r.remove(), 1500 + d);
        for (let j = 0; j < 14; j++) { const e = mk('aspark', '', u * (.12 + Math.random() * .16)), an = j * Math.PI / 7, far = u * (1 + Math.random() * 1.5); go(e, [{ transform: mv(p), opacity: 1 }, { transform: mv([p[0] + Math.cos(an) * far, p[1] + Math.sin(an) * far], 'scale(.3)'), opacity: 0 }], { duration: 600 + Math.random() * 300, delay: d, fill: 'both', easing: 'ease-out' }); setTimeout(() => e.remove(), 1500 + d); }
        bang(p, '💥', d);
      });
      return;
    }
    if (f.k === 'tempest') {
      const b = xy(f.hit), dx = b[0] - a[0], dy = b[1] - a[1];
      for (const p of [a, b]) { const r = mk('atemp', '', u * 1.8); go(r, [{ transform: mv(p, 'scale(.2) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { transform: mv(p, 'scale(1.1) rotate(900deg)'), opacity: 0 }], { duration: 1500, fill: 'both' }); setTimeout(() => r.remove(), 2000); }
      for (let j = 0; j < 18; j++) { const e = mk('azap', '⚡'), t = j / 17, p = [a[0] + dx * t + (Math.random() - .5) * u * .8, a[1] + dy * t + (Math.random() - .5) * u * .8]; e.style.fontSize = u * (.35 + Math.random() * .35) + 'px'; go(e, [{ transform: mv(p, 'scale(.3)'), opacity: 0 }, { transform: mv(p, 'scale(1.3)'), opacity: 1, offset: .4 }, { transform: mv(p, 'scale(.6)'), opacity: 0 }], { duration: 500, delay: j * 45, fill: 'both' }); setTimeout(() => e.remove(), 1800); }
      return;
    }
    if (f.k === 'steal') {                                      // зелёные нити Рубика тянут способность к вору
      const b = xy(f.hit);
      for (const p of [b, a]) { const r = mk('asteal', '', u * 1.7); go(r, [{ transform: mv(p, 'scale(.3) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { transform: mv(p, 'scale(1.15) rotate(-720deg)'), opacity: 0 }], { duration: 1800, delay: p === a ? 500 : 0, fill: 'both' }); setTimeout(() => r.remove(), 2400); }
      const dx = a[0] - b[0], dy = a[1] - b[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let j = 0; j < 16; j++) {
        const e = mk('agreen', '', u * (.5 - j * .018)), bow = u * (j % 2 ? .9 : -.9), frames = [];
        for (let k = 0; k <= 8; k++) { const t = k / 8, w = Math.sin(Math.PI * t) * bow; frames.push({ transform: mv([b[0] + dx * t + nx * w, b[1] + dy * t + ny * w]), opacity: k === 0 || k === 8 ? 0 : 1 }); }
        go(e, frames, { duration: 1000, delay: 250 + j * 40, fill: 'both' }); setTimeout(() => e.remove(), 2400);
      }
      const orb = mk('aloot', f.ic, u * .9); orb.style.fontSize = u * .6 + 'px';
      go(orb, [{ transform: mv(b, 'scale(.3)'), opacity: 0 }, { transform: mv(b, 'scale(1.4)'), opacity: 1, offset: .2 }, { transform: mv([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - u * 1.5], 'scale(1.2)'), opacity: 1, offset: .55 }, { transform: mv(a, 'scale(1)'), opacity: 1, offset: .85 }, { transform: mv(a, 'scale(.2)'), opacity: 0 }], { duration: 2000 });
      setTimeout(() => orb.remove(), 2200);
      return;
    }
    if (f.k === 'sunder') {                                     // обмен душами: два встречных потока и вихри
      const b = xy(f.hit), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (const p of [a, b]) { const r = mk('asunder', '', u * 1.7); go(r, [{ transform: mv(p, 'scale(.3) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .8 }, { transform: mv(p, 'scale(1.15) rotate(720deg)'), opacity: 0 }], { duration: 1900 }).onfinish = () => r.remove(); }
      for (const [from_, to_, side, cls] of [[a, b, 1, 'asoul red'], [b, a, 1, 'asoul blue']]) {
        const sx = from_ === a ? nx : -nx, sy = from_ === a ? ny : -ny;
        for (let j = 0; j < 16; j++) {
          const e = mk(cls, '', u * (.55 - j * .025)), bow = u * (1.1 + (j % 3) * .12) * side;
          const frames = []; for (let k = 0; k <= 8; k++) { const t = k / 8; frames.push({ transform: mv([from_[0] + (to_[0] - from_[0]) * t + sx * Math.sin(Math.PI * t) * bow, from_[1] + (to_[1] - from_[1]) * t + sy * Math.sin(Math.PI * t) * bow]), opacity: k === 8 ? 0 : 1 - j * .045 }); }
          go(e, frames, { duration: 950, delay: 250 + j * 38, easing: 'ease-in-out', fill: 'both' }).onfinish = () => e.remove();
        }
      }
      bang(a, '💠', 1300); bang(b, '♦️', 1300); return;
    }
    if (f.k === 'sun' || f.k === 'spawn' || f.k === 'arena') {
      const b = xy(f.hit), ring = mk(f.k === 'sun' ? 'asun' : f.k === 'spawn' ? 'aboom' : 'aquake', '', u * (f.k === 'spawn' ? 1.6 : 5));
      go(ring, [{ transform: mv(b, 'scale(.15) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .25 }, { transform: mv(b, 'scale(1.1) rotate(50deg)'), opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => ring.remove();
      bang(b, f.k === 'sun' ? '☀️' : f.k === 'spawn' ? '🔥' : '🔱', 200);
      if (f.k === 'arena') board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,5px)' }, { transform: 'translate(5px,-4px)' }, { transform: 'translate(0,0)' }], { duration: 350, delay: 150 });
      return;
    }
    if (f.k === 'fire' || f.k === 'land') {                     // огненный полёт или прыжок с неба
      const fire = f.k === 'fire', hit = xy(f.hit), end = xy(f.to), show = f.dead ? () => {} : hide(f.to), me = fig(f.p), fly = fire ? 380 : 650;
      me.classList.add(fire ? 'blaze' : 'holy');
      const mid = [(a[0] + hit[0]) / 2, Math.min(a[1], hit[1]) - u * (fire ? .3 : 5)];
      go(me, [{ transform: mv(a, 'scale(1)') }, { transform: mv(mid, 'scale(' + (fire ? 1.2 : 2) + ')') }, { transform: mv(hit, 'scale(1.1)') }], { duration: fly, easing: 'ease-in' });
      if (fire) for (let j = 1; j <= 9; j++) { const k = j / 10, t = mk('aflame', '', u * .8), p = [a[0] + (hit[0] - a[0]) * k, a[1] + (hit[1] - a[1]) * k]; go(t, [{ transform: mv(p, 'scale(1)'), opacity: .95 }, { transform: mv([p[0], p[1] - u * .4], 'scale(.2)'), opacity: 0 }], { duration: 500, delay: fly * k, fill: 'both' }).onfinish = () => t.remove(); }
      setTimeout(() => {
        const boomEl = mk(fire ? 'aboom' : 'asun', '', u * (fire ? 3.2 : 5));
        go(boomEl, [{ transform: mv(hit, 'scale(.15)'), opacity: 1 }, { transform: mv(hit, 'scale(1.15) rotate(40deg)'), opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => boomEl.remove();
        bang(hit, fire ? '💥' : '☀️', 0);
        board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,4px)' }, { transform: 'translate(5px,-5px)' }, { transform: 'translate(0,0)' }], { duration: 250 });
        go(me, [{ transform: mv(hit, 'scale(1.1)') }, { transform: mv(end, 'scale(1)') }], { duration: 250 }).onfinish = () => { show(); me.remove(); };
      }, fly);
      return;
    }
    if (f.k === 'frost') {                                      // осколки льда слетаются на цель
      for (let j = 0; j < 10; j++) { const an = j * Math.PI / 5, far = [a[0] + Math.cos(an) * u * 1.9, a[1] + Math.sin(an) * u * 1.9], e = mk('ashard', '', u * .42); go(e, [{ transform: mv(far, 'rotate(' + (an * 180 / Math.PI - 90) + 'deg) scale(.4)'), opacity: 0 }, { opacity: 1, offset: .3 }, { transform: mv(a, 'rotate(' + (an * 180 / Math.PI - 90) + 'deg) scale(1)'), opacity: .9 }], { duration: 550, delay: j * 25, easing: 'ease-in', fill: 'both' }).onfinish = () => e.remove(); }
      bang(a, '❄️', 600); return;
    }
    if (f.k === 'bind') {                                       // красная вспышка на обеих и бросок цепи
      const b = xy(f.hit), line = mk('athrow'); line.style.left = a[0] + 'px'; line.style.top = a[1] - 3 + 'px';
      const an = 'rotate(' + Math.atan2(b[1] - a[1], b[0] - a[0]) + 'rad)', len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 'px';
      go(line, [{ width: '0px', transform: an, opacity: 1 }, { width: len, transform: an, opacity: 1, offset: .6 }, { width: len, transform: an, opacity: 0 }], { duration: 700 }).onfinish = () => line.remove();
      for (const [p, d] of [[a, 0], [b, 380]]) { const s = mk('asplash', '', u * 1.6); go(s, [{ transform: mv(p, 'scale(.2) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .25 }, { transform: mv(p, 'scale(1.2) rotate(80deg)'), opacity: 0 }], { duration: 700, delay: d, fill: 'both' }).onfinish = () => s.remove(); }
      return;
    }
    if (f.k === 'hook') {
      const tip = f.hit >= 0 ? xy(f.hit) : toView(...f.end), len = Math.hypot(tip[0] - a[0], tip[1] - a[1]), ang = Math.atan2(tip[1] - a[1], tip[0] - a[0]);
      const out = 120 + len / u * 55, chain = mk('achain'), head = mk('ahook', '<svg viewBox="0 0 40 40"><path d="M2 20H24C37 20 37 4 26 5C20 6 19 11 21 14" fill="none" stroke="#2b1a12" stroke-width="8" stroke-linecap="round"/><path d="M2 20H24C37 20 37 4 26 5C20 6 19 11 21 14" fill="none" stroke="#d9d2c4" stroke-width="4" stroke-linecap="round"/><path d="M21 14l-4-6 8 2z" fill="#b5251c"/></svg>', u * .9);
      chain.style.left = a[0] + 'px'; chain.style.top = a[1] - u * .09 + 'px'; chain.style.height = u * .18 + 'px';
      const back = f.to != null ? xy(f.to) : null, backLen = back ? Math.hypot(back[0] - a[0], back[1] - a[1]) : 0, backAng = back ? Math.atan2(back[1] - a[1], back[0] - a[0]) : ang;
      const headT = (p, an) => 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-50%) rotate(' + an + 'rad)';
      const show = f.to != null ? hide(f.to) : () => {};
      let g = null;
      if (f.hit >= 0 && f.p && (f.to != null || f.dead)) { g = fig(f.p); g.style.opacity = 0; }
      go(chain, [{ width: '0px', transform: 'rotate(' + ang + 'rad)' }, { width: len + 'px', transform: 'rotate(' + ang + 'rad)' }], { duration: out });
      go(head, [{ transform: headT(a, ang) }, { transform: headT(tip, ang) }], { duration: out }).onfinish = () => {
        if (f.hit >= 0) bang(tip, f.p && f.p.t === 'K' ? '🛡' : '🩸', 0);
        const t2 = 480, end = back || a;
        go(chain, [{ width: len + 'px', transform: 'rotate(' + ang + 'rad)' }, { width: backLen + 'px', transform: 'rotate(' + backAng + 'rad)' }], { duration: t2, easing: 'ease-in' });
        if (g) go(g, f.dead ? [{ transform: mv(tip), opacity: 1 }, { transform: mv(tip, 'rotate(200deg) scale(0)'), opacity: 0 }] : [{ transform: mv(tip), opacity: 1 }, { transform: mv(end), opacity: 1 }], { duration: t2, easing: 'ease-in' });
        go(head, [{ transform: headT(tip, ang) }, { transform: headT(end, backAng) }], { duration: t2, easing: 'ease-in' }).onfinish = () => { show(); chain.remove(); head.remove(); if (g) g.remove(); };
      };
      return;
    }
    /* разгон: метка над целью, тёмный бегун со шлейфом, таран */
    const t = xy(f.hit), stop = xy(f.stop), run = 500 + Math.hypot(t[0] - a[0], t[1] - a[1]) / u * 70, wind = 450;
    const shows = [hide(f.stop)].concat(f.to != null ? [hide(f.to)] : []);
    const mark = mk('amark', '', u * 1.2), me = fig(f.p), foe = f.to != null ? fig(f.q) : null;
    me.classList.add('dash');
    go(mark, [{ transform: mv(t, 'scale(2.4) rotate(0deg)'), opacity: 0 }, { opacity: 1, offset: .2 }, { transform: mv(t, 'scale(.8) rotate(900deg)'), opacity: 1 }], { duration: wind + run }).onfinish = () => mark.remove();
    if (foe) go(foe, [{ transform: mv(t) }, { transform: mv(t) }], { duration: wind + run });
    const hitAt = [t[0] + (a[0] - t[0]) * u * .6 / (Math.hypot(a[0] - t[0], a[1] - t[1]) || 1), t[1] + (a[1] - t[1]) * u * .6 / (Math.hypot(a[0] - t[0], a[1] - t[1]) || 1)];
    const flip = t[0] < a[0] ? ' scaleX(-1)' : '';
    go(me, [{ transform: mv(a, 'scale(1)') }, { transform: mv(a, 'scale(1.35) rotate(' + (flip ? 14 : -14) + 'deg)'), offset: wind / (wind + run) * .9 }, { transform: mv(a, 'scale(1.35)'), offset: wind / (wind + run), easing: 'cubic-bezier(.45,0,1,1)' }, { transform: mv(hitAt, 'scale(1.5) rotate(' + (flip ? -20 : 20) + 'deg)') }], { duration: wind + run });
    for (let j = 1; j <= 12; j++) {                           // шлейф тьмы и пыль
      const k = j / 13, p = [a[0] + (hitAt[0] - a[0]) * k * k, a[1] + (hitAt[1] - a[1]) * k * k], trail = mk('atrail', '', u * (1.1 - j % 3 * .18));
      go(trail, [{ transform: mv(p, 'scale(.6)'), opacity: 0 }, { transform: mv(p, 'scale(1)'), opacity: .9, offset: .15 }, { transform: mv([p[0], p[1] - u * .5], 'scale(1.7)'), opacity: 0 }], { duration: 700, delay: wind + run * k, fill: 'both' }).onfinish = () => trail.remove();
    }
    bang(t, f.back ? '🔰' : '💥', wind + run);
    setTimeout(() => {
      board.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-7px,4px)' }, { transform: 'translate(6px,-5px)' }, { transform: 'translate(-4px,-3px)' }, { transform: 'translate(0,0)' }], { duration: 300 });
      if (foe) go(foe, [{ transform: mv(t) }, { transform: mv(xy(f.to), 'rotate(360deg)') }], { duration: 350, easing: 'ease-out' });
      me.classList.remove('dash');
      go(me, [{ transform: mv(hitAt, 'scale(1.5)') }, { transform: mv(stop, 'scale(1)') }], { duration: 350, easing: 'ease-out' }).onfinish = () => { shows.forEach(x => x()); me.remove(); if (foe) foe.remove(); };
    }, wind + run);
  }
  function botDota(o) {                                       // true — бот потратил на это ход
    for (const id of onSale(true).concat('eul')) if (S.money[o] >= DOTA[id].price + 3 && buyDota(id, o)) say('🛒 ' + SIDE[o].name + ' купили: ' + DOTA[id].name);
    const foes = CELLS.filter(i => enemy(o, i)), val = i => RULES.value[S.b[i].t];
    if (dotaReady('eul', o) && Math.random() < .5) { const t = dotaTargets('eul', o).filter(i => enemy(o, i) && val(i) >= 5); if (t.length) useDota('eul', o, pick(t)); }
    if (dotaReady('echo', o)) { const t = dotaTargets('echo', o).sort((a, b) => echoHits(o, b).length - echoHits(o, a).length)[0]; if (t != null && echoHits(o, t).length >= 2) { useDota('echo', o, t); return true; } }
    if (dotaReady('chaos', o) && Math.random() < .5) { const t = dotaTargets('chaos', o).filter(i => !threatened(S.b, i, o)); if (t.length) { const i = pick(t); useDota('chaos', o, i, pick(tempestSpots(i))); return true; } }
    for (const id of ['culling', 'fist']) if (dotaReady(id, o)) {
      const hpAt = i => (S.b[i] || airAt(i).p).hp, dmg = i => id === 'fist' ? fistPower(o) : (S.b[i] || airAt(i).p).t === 'P' ? 2 : 3;
      const t = dotaTargets(id, o), sure = t.filter(i => hpAt(i) <= dmg(i)), go = sure.length ? sure : Math.random() < .3 ? t : [];
      if (go.length) { useDota(id, o, go.sort((a, b) => val(b) - val(a))[0]); return true; }
    }
    while (dotaReady('bomb', o) && Math.random() < .4) {
      const t = dotaTargets('bomb', o).flatMap(i => mineSpots(o, i).filter(k => !(S.mines || []).some(m => m.i === k) && CELLS.some(e => enemy(o, e) && !hidden(e) && !near(k, e, 0) && near(k, e, 3))).map(k => [i, k]));
      if (!t.length) break; const [i, k] = pick(t); useDota('bomb', o, i, k);
    }
    if (dotaReady('tempest', o) && Math.random() < .35) { const t = dotaTargets('tempest', o).sort((a, b) => val(b) - val(a)); if (t.length) { useDota('tempest', o, t[0], pick(tempestSpots(t[0]))); return true; } }
    if (dotaReady('spellsteal', o) && stealFrom(o).length && Math.random() < .5) { useDota('spellsteal', o, pick(stealFrom(o))); return true; }
    if (dotaReady('requiem', o)) {
      let best = null, bs = 3;
      for (const i of dotaTargets('requiem', o)) { const h = soulHits(i, Math.min(STOCK.souls, S.souls[o])); let v = 0; for (const k in h) if (enemy(o, +k)) v += Math.min(h[k], S.b[k].hp); if (v > bs) { bs = v; best = i; } }
      if (best != null) useDota('requiem', o, best);            // выстрелит после хода
    }
    if (inCheck(S.b, o)) return false;
    if (dotaReady('charge', o)) for (const i of dotaTargets('charge', o)) { const t = chargeTo(i).filter(k => val(k) >= 3 && !(S.b[k].shield > 0) && !threatened(S.b, k, o)); if (t.length && Math.random() < .35) { useDota('charge', o, i, pick(t)); return true; } }
    if (dotaReady('hook', o)) for (const i of dotaTargets('hook', o)) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, dir = [Math.sin(a), Math.cos(a)], h = hookTrace(i, dir[0], dir[1], true).i; if (h >= 0 && enemy(o, h) && !hidden(h) && Math.random() < (val(h) >= 3 ? .4 : .03)) { useDota('hook', o, i, dir); return true; } }
    if (dotaReady('counter', o) && Math.random() < .3) { const t = dotaTargets('counter', o).filter(i => !(S.b[i].shield > 0) && RULES.value[S.b[i].t] >= 5 && threatened(S.b, i, o)); if (t.length) { useDota('counter', o, pick(t)); return true; } }
    { const h = S.dota[o].infest && insideOf(o); if (h && h.o !== o && (h.hp <= 3 || Math.random() < .12) && CELLS.some(k => S.b[k] === h)) exitHost(o); }
    if (dotaReady('infest', o) && !insideOf(o) && Math.random() < .3) for (const i of dotaTargets('infest', o)) { const t = hostsFor(i).filter(k => enemy(o, k)); if (RULES.value[S.b[i].t] <= 5 && t.length) { useDota('infest', o, i, pick(t)); return true; } }
    if (dotaReady('sunder', o)) for (const i of dotaTargets('sunder', o)) { const low = x => x.hp / RULES.hp[x.t]; if (RULES.value[S.b[i].t] >= 5 && low(S.b[i]) < .5) { const t = sunderWith(i).filter(k => low(S.b[k]) > .9 && (enemy(o, k) || S.b[k].t === 'P')); if (t.length) { useDota('sunder', o, i, pick(t)); return true; } } }
    if (dotaReady('activate', o)) { const worth = remnants(o).filter(m => CELLS.some(k => enemy(o, k) && near(m.i, k, 1))), t = dotaTargets('activate', o).filter(i => RULES.value[S.b[i].t] <= 5); if (worth.length && t.length) { useDota('activate', o, pick(t)); for (let n = 0; n < 2 && S.dive && S.dive.o === o; n++) diveStep(o); return true; } }
    if (dotaReady('remnant', o) && Math.random() < .35) for (const i of dotaTargets('remnant', o)) { const t = CELLS.filter(k => enemy(o, k) && !hidden(k) && near(i, k, 3) && !remnants(o).some(m => m.i === k)); if (t.length) { useDota('remnant', o, i, pick(t)); break; } }
    if (dotaReady('solar', o) && Math.random() < .4) { const spots = CELLS.filter(c => !foreign(o, c) && CELLS.filter(k => enemy(o, k) && !hidden(k) && inField(c, k)).length >= 2), t = dotaTargets('solar', o).filter(i => RULES.value[S.b[i].t] <= 5); if (spots.length && t.length) { useDota('solar', o, pick(t), pick(spots)); return true; } }
    if (dotaReady('arena', o) && Math.random() < .2) for (const i of dotaTargets('arena', o)) { const spots = CELLS.filter(c => near(i, c, 1) && c !== i && CELLS.some(k => enemy(o, k) && S.b[k].t === 'Q' && inField(c, k))); if (spots.length) { useDota('arena', o, i, pick(spots)); return true; } }
    if (dotaReady('bind', o) && Math.random() < .4) { const t = dotaTargets('bind', o).filter(i => val(i) >= 3); if (t.length) { const i = pick(t); useDota('bind', o, i, pick(bindWith(o, i))); return true; } }
    if (dotaReady('frost', o) && Math.random() < .3) { const t = dotaTargets('frost', o).filter(i => val(i) >= 5); if (t.length) { useDota('frost', o, pick(t)); return true; } }
    return false;
  }

  /* ---------- боты ---------- */
  const mated = (b, e) => !CELLS.some(i => b[i] && b[i].o === e && !b[i].frozen && moves(b, i).some(to => { const nb = b.slice(); nb[to] = nb[i]; nb[i] = null; return !inCheck(nb, e); }));
  function bot() {
    const o = S.turn, b = S.b;
    if (S.dphase) {                                           // ход бота внутри домена: берёт, если может; в гробнице иногда блокирует
      if (courtPending(o)) return plead(o, rnd(3));
      if (botYuta(o)) return;
      const mine = ownDomain(o);
      if (mine && mine.k === 'mahito' && Math.random() < .6) {
        const inside = CELLS.filter(i => inField(mine.i, i) && b[i] && b[i].t !== 'K' && b[i].t !== 'G');
        const foe = inside.filter(i => b[i].o !== o && b[i].t !== 'P').sort((x, y) => RULES.value[b[y].t] - RULES.value[b[x].t])[0], own = inside.find(i => b[i].o === o && b[i].t === 'P');
        if (foe != null) return reshape(foe, 'P'); if (own != null) return reshape(own, 'Q');
      }
      const mv = allLegal(o), eat = mv.filter(m => b[m[1]]), check = inCheck(b, o);
      if (!mv.length || (!eat.length && !check && Math.random() < .35)) { S.blocked = inShrine(o); return endTurn(); }
      const m = eat.length ? pick(eat) : pick(mv); return doMove(m[0], m[1]);
    }
    if (botYuta(o)) return;
    if (canFine(o)) { const t = [0, 1, 2, 3].filter(e => e !== o && S.alive[e] && S.fines[e].length < 2); if (t.length && Math.random() < .5) doFine(o, pick(t), pick(FINES), 1 + rnd(COURT.fineMax)); }
    const blade = swordTargets(o); if (blade.length) { const worth = i => b[i].t === 'K' ? 99 : RULES.value[b[i].t]; return swing(o, blade.sort((x, y) => worth(y) - worth(x))[0]); }
    if (ownDomain(o) && ownDomain(o).k === 'gojo' && Math.random() < .12 && !ultWhy(o)) return useUlt(o);
    if (!ownDomain(o) && !ultWhy(o)) return useUlt(o);
    if (Math.random() < RULES.botRedeem) for (const t of ['Q', 'R', 'B', 'N']) if (S.bank.includes(t) && S.cry[o] >= RULES.redeem[t]) { const spots = homeSpots(o, t); if (spots.length) return redeem(o, t, pick(spots)); }
    if (S.food[o] <= 5) { const id = ['chicken', 'meat', 'mushroom', 'potato'].find(k => S.inv[o][k] || S.money[o] >= ITEMS[k].price); if (id && (S.inv[o][id] || buyItem(id, o))) eat(id, o); }
    if (snowing() && Math.random() < .3 && (S.inv[o].lamp || buyItem('lamp', o))) { const cold = CELLS.filter(i => b[i] && b[i].o === o && !warm(i)); const spots = itemTargets('lamp', o).filter(t => cold.some(k => near(k, t, 1))); if (spots.length) useItem('lamp', o, pick(spots)); }
    if (S.money[o] >= 8) mobilize(o);
    if (S.cry[o] >= RULES.eliteCost) mobilize(o, true);
    if (S.cry[o] > 6 && S.mana[o] < 6) { S.cry[o] -= RULES.manaCry; S.mana[o] = Math.min(RULES.manaMax, S.mana[o] + 5); }
    if (S.money[o] >= 20 && !S.own[o].includes('storm')) { S.money[o] -= SPELLS.storm.price; S.own[o].push('storm'); say('🧙 ' + SIDE[o].name + ' купили посох грозы'); }
    if (!hungry(o) && S.own[o].includes('storm') && S.mana[o] >= SPELLS.storm.mana && Math.random() < .8) {
      const t = CELLS.filter(i => b[i] && b[i].o !== o && b[i].t !== 'K').sort((x, y) => RULES.value[b[y].t] - RULES.value[b[x].t]).find(i => b[i].hp <= 4 && !shut(i));
      if (t != null && !inCheck(b, o)) return cast(o, 'storm', t);
    }
    if (!(S.domain && S.domain.length) && botDota(o)) return;
    if (S.over || !allLegal(o).length) return next(false);
    const mine = S.miners.filter(x => x.o === o).length;
    if (mine < 2 && S.ply > 8 && Math.random() < .07 && !inCheck(b, o)) {
      const pawns = CELLS.filter(i => b[i] && b[i].o === o && b[i].t === 'P' && startPawn(o, ...rc(i)));
      for (const i of pawns) { const nb = b.slice(); nb[i] = null; if (!inCheck(nb, o)) { toMine(o, i); return endTurn(); } }
    }
    let best = null, bs = -1e9;
    const danger = S.missile ? S.missile.cells : [];
    // кого добивать: у кого меньше всего войск, тот и цель
    const power = e => CELLS.reduce((s, i) => s + (b[i] && b[i].o === e ? RULES.value[b[i].t] : 0), 0);
    const prey = [0, 1, 2, 3].filter(e => e !== o && S.alive[e]).sort((x, y) => power(x) - power(y))[0], pk = kingAt(b, prey);
    const dist = i => { const [r, c] = rc(i), [y, x] = rc(pk); return Math.max(Math.abs(r - y), Math.abs(c - x)); };
    const back = (S.prev || [])[o];
    for (const [from, to] of allLegal(o)) {
      const p = b[from], cap = b[to], nb = b.slice(); nb[to] = p; nb[from] = null;
      let v = Math.random() * .9;
      if (cap) v += RULES.value[cap.t] * 10;
      if (p.chan || p.solar) v -= 6;                                        // не бросать ритуал
      if (threatened(nb, to, o)) v -= RULES.value[p.t] * 8;
      if (p.t !== 'K' && threatened(b, from, o)) v += RULES.value[p.t] * 6;
      if (S.bees.includes(to)) v -= 4; if (S.puddles.includes(to) && !p.boots && canDrown(p)) v -= RULES.value[p.t] * 8;
      if (S.puddles.includes(from) && canDrown(p)) v += 6; if (snowing() && warm(to) && !warm(from)) v += 2;
      if (S.piles.includes(to)) v += 2;
      if (S.coins.includes(to)) v += 6; if (S.crystals.includes(to)) v += 5;
      if (danger.includes(from)) v += RULES.value[p.t] * 7; if (danger.includes(to)) v -= RULES.value[p.t] * 9;
      if (p.t === 'P') v += .5; if (p.t === 'K') v -= 1.5;
      for (let e = 0; e < 4; e++) if (e !== o && S.alive[e] && inCheck(nb, e)) v += mated(nb, e) ? 500 : 3;
      if (pk != null && p.t !== 'K') v += (dist(from) - dist(to)) * (S.ply > 60 ? 1.3 : .4);
      if (back && back[0] === to && back[1] === from) v -= 5;
      const [r, c] = rc(to); v += (7 - Math.abs(r - 6.5) - Math.abs(c - 6.5) / 2) * .08;
      if (v > bs) { bs = v; best = [from, to]; }
    }
    if (FourNet.distracted(o) && Math.random() < .5) { const any = allLegal(o); if (any.length) best = pick(any); }   // пранки сбивают бота
    if (best) { (S.prev = S.prev || [])[o] = best; doMove(...best); } else endTurn();
  }

  /* ---------- mr. HandSon✌ и казино ---------- */
  function henson(o) {
    const f = S.flight[o], w = WISHES[f.wish]; S.flight[o] = null;
    const ok = S.favor[o] >= w.need && Math.random() < Math.min(.95, .55 + (S.favor[o] - w.need) / 100);
    let text = ok ? 'Уважил. Держи.' : S.favor[o] < w.need ? 'Мы ещё не настолько дружим.' : 'Подумал. Нет.';
    if (ok) {
      if (f.wish === 'money') S.money[o] += 8;
      else if (f.wish === 'mana') S.mana[o] = RULES.manaMax;
      else if (f.wish === 'pawn') { if (!drop(o)) { text = 'Парашюту некуда сесть.'; } }
      else { const t = CELLS.filter(i => S.b[i] && S.b[i].o !== o && 'PN'.includes(S.b[i].t)); if (t.length) { const i = pick(t); boom(i, '⚔️'); kill(i, null); } }
      S.favor[o] = Math.max(0, S.favor[o] - w.cost);
    }
    S.letters[o].unshift(text); S.letters[o].length = Math.min(S.letters[o].length, 6); if (o === S.human) { pigeon(); toast('🕊️ mr. HandSon✌: ' + text); }
  }
  const debugOn = () => !net && !!(window.gameSettings && window.gameSettings.debug);
  let dbgSide = 0, dbgNote = '';
  function debugDo(a, v) {
    if (!debugOn() || !S || S.over) return;
    if (a === 'side') { dbgSide = +v; dbgNote = ''; return; }
    const o = dbgSide; if (!S.alive[o]) return void (dbgNote = 'Эта сторона уже выбыла.');
    dbgNote = 'Готово.';
    if (a === 'money') S.money[o] += 50;
    else if (a === 'cry') S.cry[o] += 10;
    else if (a === 'mana') S.mana[o] = RULES.manaMax;
    else if (a === 'souls') S.souls[o] += 20;
    else if (a === 'ult') { const u = ULT[S.chars && S.chars[o]]; if (!u) return void (dbgNote = 'У этой стороны нет персонажа.'); S.ult[o] = u.every; S.souls[o] = Math.max(S.souls[o], u.souls); }
    else if (a === 'food') { S.food[o] = RULES.food; S.starve[o] = 0; }
    else if (a === 'cd') for (const k in S.cd[o]) S.cd[o][k] = 0;
    else if (a === 'dota') { if (isStolen(o, v)) S.stolen[o] = null; give(o, v); }
    else if (a === 'item') S.inv[o][v] = ITEMS[v].tool ? 1 : (S.inv[o][v] || 0) + (ITEMS[v].qty || 1);
    else if (a === 'spell') { if (!S.own[o].includes(v)) S.own[o].push(v); }
    else if (a === 'clear') { if (S.stolen) S.stolen[o] = null; S.dota[o] = {}; S.inv[o] = {}; S.own[o] = []; if (S.armed && S.armed.o === o) S.armed = null; }
  }
  function debugHtml() {
    const b = (a, label, on) => '<button data-a="dbg:' + a + '"' + (on ? ' class="on"' : '') + '>' + label + '</button>';
    return '<h3>🛠 Отладка</h3><p>Кому выдавать:</p><div class="fdbg">' + SIDE.map((s, k) => b('side:' + k, s.name, k === dbgSide)).join('') + '</div>' +
      '<p class="fhelp">' + ic('🪙' + S.money[dbgSide] + ' · 💜' + S.cry[dbgSide]) + ' · 💠' + S.mana[dbgSide] + ' · <i class="bsoul"></i>' + S.souls[dbgSide] + '</p>' +
      '<div class="fdbg">' + b('money', '+50 монет') + b('cry', '+10 кристаллов') + b('mana', 'Полная мана') + b('souls', '+20 душ') + b('ult', 'Зарядить ульту') + b('food', 'Накормить') + b('cd', 'Сбросить перезарядки') + '</div>' +
      '<h4>Дота</h4><div class="fdbg">' + Object.keys(DOTA).map(id => b('dota:' + id, DOTA[id].ic + ' ' + DOTA[id].name)).join('') + '</div>' +
      '<h4>Лавка</h4><div class="fdbg">' + Object.keys(ITEMS).map(id => b('item:' + id, ITEMS[id].name)).join('') + '</div>' +
      '<h4>Магия</h4><div class="fdbg">' + Object.keys(SPELLS).map(id => b('spell:' + id, SPELLS[id].ic + ' ' + SPELLS[id].name)).join('') + '</div>' +
      '<div class="fdbg">' + b('clear', 'Очистить инвентарь') + '</div>' + (dbgNote ? '<p>' + dbgNote + '</p>' : '');
  }
  function casino() {
    const o = S.human; if (S.money[o] < RULES.casino) return toast('Нужно ' + RULES.casino + ' монеты.');
    S.money[o] -= RULES.casino; FourNet.hype(o, 6);
    const x = Math.random(); let t;
    if (x < .3) t = '💨 Пусто';
    else if (x < .55) { S.money[o] += 5; t = '🪙 +5 монет'; }
    else if (x < .7) { S.cry[o] += 2; t = '💜 +2 кристалла'; }
    else if (x < .82) { S.mana[o] = RULES.manaMax; t = '💠 Полная мана'; }
    else if (x < .9) { S.money[o] += 12; t = '💰 ДЖЕКПОТ +12'; }
    else if (x < .96) t = drop(o) ? '🪂 Бесплатный новобранец' : '🪂 Некуда приземлиться';
    else { const foes = CELLS.filter(i => { const [r, c] = rc(i); return S.b[i] && S.b[i].o !== o && r >= 2 && r <= 10 && c >= 2 && c <= 10; }); if (!S.missile && foes.length) { const [r, c] = rc(pick(foes)); S.missile = { cells: [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)], left: S.alive.filter(Boolean).length }; siren(false); t = '🚀 Ты вызвал ракету!'; } else t = '💨 Ракеты заняты'; }
    say('🎰 ' + t); S.spin = t; save(); render();
  }

  /* ---------- звук и эффекты ---------- */
  let ac = null;
  function siren(hit) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.connect(g); g.connect(ac.destination);
      if (hit) { o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(30, t + .7); g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .8); o.start(t); o.stop(t + .8); }
      else { o.type = 'triangle'; o.frequency.setValueAtTime(400, t); for (let i = 0; i < 3; i++) { o.frequency.linearRampToValueAtTime(820, t + i + .5); o.frequency.linearRampToValueAtTime(400, t + i + 1); } g.gain.setValueAtTime(.12, t); g.gain.setValueAtTime(.12, t + 2.8); g.gain.linearRampToValueAtTime(0, t + 3); o.start(t); o.stop(t + 3); }
    } catch (e) {}
  }
  function pigeon() { const e = document.createElement('div'); e.className = 'pigeon'; e.innerHTML = '<span>🕊️</span><i>✉️</i>'; e.style.top = '30%'; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }
  function toast(t) { const e = $('#ftoast'); e.innerHTML = ic(t); e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2200); }

  /* ---------- экран ---------- */
  const myTurn = () => S && !S.over && !S.pick && S.turn === S.human && !(net && net.spec);
  /* пунктир от того, кто кастует, до точки, куда */
  function castLines() {
    const mid = i => { const [r, c] = view(i); return [c + .5, r + .5]; };
    let h = '';
    for (const [list, mark, col] of [[S.chan || [], 'chan', '#ff8a00'], [S.solar || [], 'solar', '#fff27a']]) for (const x of list) {
      const at = CELLS.find(k => S.b[k] && S.b[k][mark] === x.id); if (at == null || hidden(at)) continue;
      const [x1, y1] = mid(at), [x2, y2] = mid(x.i), line = (w, c, extra) => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"' + extra + '/>';
      h += line(.2, SIDE[S.b[at].o].col, ' opacity=".9"') + line(.09, col, ' stroke-dasharray=".25 .2"') + '<circle cx="' + x2 + '" cy="' + y2 + '" r=".18" fill="' + col + '"/>';
    }
    return h ? '<svg class="fcastl" viewBox="0 0 14 14">' + h + '</svg>' : '';
  }
  const view = i => { let [r, c] = rc(i); for (let k = 0; k < S.human; k++) [r, c] = [N - 1 - c, r]; return [r, c]; };   // своя сторона всегда внизу
  function mineBox(o) {
    const n = S.miners.filter(x => x.o === o).length, slot = (o - S.human + 4) % 4;
    return '<div class="fmine m' + slot + '" style="--c:' + SIDE[o].col + '">' + (S.alive[o] ? '<b>⛏ шахта</b><span>' + '♟'.repeat(n) + '</span><small>' + SIDE[o].name + '</small>' : '<b>☠</b>') + '</div>';
  }
  function render() {
    if (!S || root.classList.contains('hidden')) return;
    applySides(); pin();
    const o = S.human, mt = myTurn(), danger = S.missile ? S.missile.cells : [];
    $('#fplayers').innerHTML = SIDE.map((s, k) => '<div class="fp' + (boosted(k) ? ' yon' : '') + (S.turn === k && !S.over ? ' on' : '') + (S.alive[k] ? '' : ' dead') + '" style="--c:' + s.col + '"><b>' + (k === o && !(net && net.spec) ? 'Ты' : isH(k) ? '👤' : '🤖') + ' · ' + s.name + '</b><span>' + ic('<i class="bsoul"></i>' + S.souls[k] + ' 🪙' + S.money[k] + ' 💜' + S.cry[k]) + '</span></div>').join('');
    let h = '';
    for (const i of CELLS) {
      const [r, c] = rc(i), [vr, vc] = view(i), p = S.b[i];
      let cls = 'fc ' + ((r + c) % 2 ? 'd' : 'l');
      if (i === sel) cls += ' sel'; if (targets.includes(i)) cls += ' tg'; if (S.last && S.last.includes(i)) cls += ' last'; if (danger.includes(i)) cls += ' danger';
      if (shut(i)) { h += '<div class="fc void" data-i="' + i + '" style="grid-row:' + (vr + 1) + ';grid-column:' + (vc + 1) + '"></div>'; continue; }
      let in_ = '';
      const night = isNight();
      if (night && !lit(i)) cls += ' dk';
      if (night && S.last && S.last.includes(i) && !lit(i)) cls = cls.replace(' last', '');
      if ((S.arenas || []).some(a => inField(a.i, i))) cls += ' arenaf';
      if ((S.solar || []).some(x => inField(x.i, i))) cls += ' solarf';
      if (S.puddles.includes(i)) in_ += '<i class="pud"></i>';
      for (const m of S.rem || []) if (m.i === i) in_ += '<span class="remn" style="--c:' + SIDE[m.o].col + '"><img alt="" src="png/' + SIDE[m.o].sp + 'K.png"></span>';
      if (p && S.puddles.includes(i) && !p.boots && canDrown(p) && !hidden(i)) cls += ' sink' + Math.min(3, 1 + Math.floor(p.sink / 3));
      if (p && p.o === S.human && !S.over) cls += ' own';
      if (S.piles.includes(i) && !p) in_ += '<img class="pile" alt="" src="png/leafpile.png">';
      if (S.lamps.includes(i)) in_ += '<img class="lamp" alt="" src="png/shop/lamp.png">';
      if (S.bees.includes(i)) in_ += '<span class="bee">🐝</span>';
      if (S.coins.includes(i)) in_ += '<img class="fco coin' + (S.fresh.includes(i) ? ' spawn' : '') + '" alt="" src="png/money.png">';
      if (S.crystals.includes(i)) in_ += '<img class="fco crystal' + (S.fresh.includes(i) ? ' spawn' : '') + '" alt="" src="png/shard.png">';
      if ((S.chan || []).some(x => x.i === i)) { cls += ' chaos'; in_ += '<i class="fchaos"></i>'; }
      if (p && p.chan && !hidden(i)) cls += ' chanting';
      if ((S.solar || []).some(x => x.i === i)) in_ += '<b class="fcastt">☀️</b>';
      if (p && (p.chan || p.solar) && !hidden(i)) { cls += ' casting'; in_ += '<b class="fcastb" style="--c:' + SIDE[p.o].col + '">' + (p.chan ? '☄️' : '☀️') + '</b>'; }
      if ((S.mines || []).some(m => m.i === i && (m.o === S.human || FourNet.sat(S.human)))) in_ += '<i class="fbomb">💣</i>';   // свои мины видно только себе
      if (p && !hidden(i)) {
        if (p.clone && p.o === S.human) { cls += ' clone'; in_ += '<span class="cleft">' + p.left + '</span>'; }
        if (p.t === 'G' && p.left) in_ += '<span class="cleft gol">' + p.left + '</span>';
        if (p.candle) in_ += '<span class="candle"><i></i></span>';
        if (p.boots) in_ += '<img class="boot" alt="" src="png/shop/boots.png">';
        in_ += '<img class="fpc' + (S.dropped === i ? ' chute' : '') + (p.frozen && !p.stun && !p.root ? ' ice' : '') + '" alt="" draggable="false" src="' + art(p.o, p.t) + '">';
        if (p.t !== 'K' && p.hp < RULES.hp[p.t]) in_ += '<u><i style="width:' + p.hp / RULES.hp[p.t] * 100 + '%"></i></u>';
        if (boosted(p.o)) {                                // Юта в ульте: аура на всех фигурах, у короля катаны и значок техники
          cls += ' yaura';
          if (p.t === 'K') in_ += '<span class="yhalo"><i></i><i></i><i></i></span>' + (tech(p.o) ? '<b class="ytech">' + { gojo: '♾️', sukuna: '🔪', mahito: '✋', higuruma: '⚖️' }[tech(p.o)] + '</b>' : '');
        }
        if (p.shield > 0) cls += ' shield';
        if (veil.has(i)) cls += ' acthide';
        if (p.root && p.frozen) in_ += '<i class="frost"></i>';
        if (p.bond) in_ += '<i class="bground"></i>';
        if (p.guest) { cls += ' infested'; in_ += '<span class="guest" style="--c:' + SIDE[p.guest.o].col + '">' + (p.guest.o === S.human ? '<img alt="" src="' + art(p.guest.o, p.guest.t) + '">' : '🩸') + '</span>'; }
        if (S.sword && S.sword[p.o]) cls += ' aura';
        if (p.mv) { cls += ' freak'; in_ += '<i class="stitch"></i>'; }
        if (p.stun && p.frozen) in_ += '<span class="stars"><i>⭐</i><i>⭐</i><i>⭐</i></span>';
        const st = (p.frozen && !p.stun && !p.root ? '🧊' : '') + (p.wet ? '💧' : '') + (p.burn ? '🔥' : ''); if (st) in_ += '<em>' + st + '</em>';
      }
      const up = airAt(i);
      if (night && (thirsty(p) || (up && thirsty(up.p)))) cls += ' thirst';
      if (up && (up.p.o === S.human || !night || lit(i) || thirsty(up.p))) in_ += '<img class="fair" alt="" draggable="false" src="' + art(up.p.o, up.p.t) + '"><span class="torn">🌪️<b>' + up.left + '</b></span>' + (up.p.hp < RULES.hp[up.p.t] ? '<u class="hi"><i style="width:' + up.p.hp / RULES.hp[up.p.t] * 100 + '%"></i></u>' : '');
      if (S.armed && S.armed.i === i && !hidden(i)) cls += ' armed';
      if (S.dropped === i) in_ += '<b class="para">🪂</b>';
      if (danger.includes(i)) in_ += '<s>' + Math.ceil(S.missile.left / Math.max(1, S.alive.filter(Boolean).length)) + '</s>';
      h += '<div class="' + cls + '" data-i="' + i + '" style="grid-row:' + (vr + 1) + ';grid-column:' + (vc + 1) + '">' + in_ + '</div>';
    }
    $('#fboard').innerHTML = h + [0, 1, 2, 3].map(mineBox).join('') + castLines() + FourChar.domes();
    S.dropped = null; S.fresh = [];
    flyFx(); playFx(); playAct(); drawHook(); drawBonds(); drawFields(); if (S.summon != null) { summonFx(S.summon); S.summon = null; }
    paintNight();
    const sn = season(), night = isNight();
    let left = 1; while (nightAt(S.ply + left) === night && left < 30) left++;
    $('#fboard').dataset.season = sn; root.classList.toggle('night', night);
    const wx = night && sn === 'winter' ? 'snow' : S.rain > 0 ? 'rain' : sn === 'spring' ? (S.honey && !night ? 'honey' : 'petals') : sn === 'autumn' && !night ? 'leaves' : '';
    if (window.pfxSet) window.pfxSet(wx, S.bliz > 0, $('#fwx'));
    const wrap = $('.fwrap'); wrap.dataset.season = sn; wrap.classList.toggle('honey', !!S.honey && !night); wrap.classList.toggle('flood', S.rain > 0); wrap.classList.toggle('raining', S.rain > 0);
    $('#fseason').textContent = SEASONS[sn].ic + ' ' + SEASONS[sn].n + ' · ' + (night ? '🌙 ночь' + (S.alive[S.human] && FourNet.sat(S.human) ? ' · 🛸 светит дрон' : '') : '☀️ день') + ' (ещё ' + left + ') · смена через ' + (RULES.seasonLen - S.ply % RULES.seasonLen);
    if (S.banner) { toast(S.banner); S.banner = null; }
    $('#falarm').classList.toggle('hidden', !S.missile);
    $('#fstatus').textContent = S.over ? S.over : S.dive && mt ? 'Бум! Лететь дальше или остаться?' : mt ? (aim ? (aim === 'court' ? 'Выбери фигуру врага рядом с королём' : aim === 'sword' ? 'Выбери фигуру для клинка' : aim === 'ym' ? 'Копирование: выбери свою пешку' : aim === 'blade' ? 'Выбери цель для катаны' : aim.startsWith('yt:') ? 'Копирование: выбери цель' : aim[0] === 'y' ? 'Копирование: выбери, кто кастует' : aim.startsWith('red:') ? 'Выбери, где поставить фигуру' : aim.startsWith('dt:') ? DOTA[aim.slice(3)].name + (DOTA[aim.slice(3)].skill && !['dt:fist', 'dt:culling', 'dt:frost'].includes(aim) ? ': выбери, кто кастует' : ': выбери фигуру') : aim.startsWith('bl:') ? 'Блинк: выбери, куда прыгнуть' : aim.startsWith('hk:') ? 'Хук: прицелься и отпусти' : aim.startsWith('ch:') ? 'Разгон: выбери, в кого врезаться' : aim.startsWith('bd:') ? 'Цепь: выбери вторую фигуру' : aim.startsWith('so:') ? 'Solar Guardian: куда прыгнуть' : aim.startsWith('ar:') ? 'Арена: выбери соседнюю клетку' : aim.startsWith('rm:') ? 'Remnant: где поставить клона' : aim.startsWith('in:') ? 'Infest: в кого залезть' : aim.startsWith('su:') ? 'Sunder: с кем обменяться' : aim.startsWith('mi:') ? 'Мина: куда поставить' : aim.startsWith('tp:') ? 'Tempest: где появится копия' : aim.startsWith('cx:') ? 'Chaotic Offering: где встанет голем' : aim.startsWith('it:') ? ITEMS[aim.slice(3)].name + ': выбери клетку' : aim === 'mine' ? 'Выбери пешку для шахты' : SPELLS[aim].area ? SPELLS[aim].name + ': выбери центр 3×3' : SPELLS[aim].name + ': выбери цель') : hungry(o) ? '🍗 Король голодает! Покорми его' : inCheck(S.b, o) ? '⚠ Твой ход — шах!' : 'Твой ход') : 'Ходят ' + SIDE[S.turn].name.toLowerCase() + '…';
    const myC = S.contracts.filter(x => x.o === o), myM = S.miners.filter(x => x.o === o).length;
    const btn = (a, label, off, on) => '<button data-a="' + a + '"' + (off ? ' disabled' : '') + (on ? ' class="on"' : '') + '>' + label + '</button>';
    $('#fbar').innerHTML = ic('<div class="fres">🪙 ' + S.money[o] + ' · 💜 ' + S.cry[o] + ' · 💠 ' + S.mana[o] + '/' + RULES.manaMax + (myC.length ? ' · 🪂 через ' + myC.map(x => x.left).join(', ') : '') + '</div>' +
      '<div class="ffood' + (S.food[o] <= 4 ? ' low' : '') + '"><span>🍗</span><div><i style="width:' + S.food[o] / RULES.food * 100 + '%"></i></div><b>' + S.food[o] + '/' + RULES.food + '</b></div>' +
      '<div class="fside"><div class="fbtns">' + btn('mob', '📝 Мобилизация<small>' + RULES.mobCost + ' 🪙</small>', !mt || S.money[o] < RULES.mobCost || myC.length >= RULES.mobMax) +
      btn('mine', '⛏ В шахту<small>' + myM + '/' + RULES.minerMax + '</small>', !mt || myM >= RULES.minerMax, aim === 'mine') + btn('recall', '↩ Из шахты', !mt || !myM) +
      btn('bank', '<img class="ic" alt="" src="png/wings.png"> Выкуп<small>в банке: ' + S.bank.length + '</small>', false) + btn('shop', '<img class="ic" alt="" src="png/shop/candle.png"> Лавка', false) + btn('magic', '🧙 Магия', false) + btn('web', '📱 Интернет<small>⭐ ' + FourNet.score(o) + '</small>', false) + btn('casino', '🎰 Казино<small>' + RULES.casino + ' 🪙</small>', !mt) + btn('mail', '📮 mr. HandSon✌', false) + btn('dota', '🛒 Дота-лавка<small>душ: ' + S.souls[o] + '</small>', false) + (debugOn() ? btn('debug', '🛠 Отладка', false) : '') + (window.innerWidth >= 700 ? btn('view', isPc() ? '📱 Вид как на телефоне' : '🖥 Вид для компьютера', false) : '') + '</div>' +
      '<div class="flog">' + S.log.slice(0, 6).map(t => '<div>' + t + '</div>').join('') + '</div></div>' +
      invHtml(o, mt, btn) + skillsHtml(o, mt, btn) + (S.dive && mt ? '<div class="fdive">' + btn('fly:go', '☄️ Лететь дальше', false) + btn('fly:stop', '✋ Остаться здесь', false) + '</div>' : '') +
      '<div class="fver">версия 02.01 · 32</div>');
    if (FourGhost.isGhost()) $('#fbar').innerHTML = ic(FourGhost.panel() + '<div class="fside"><div class="flog">' + S.log.slice(0, 6).map(t => '<div>' + t + '</div>').join('') + '</div></div>');
    applyView();
    renderSheet();
    FourNet.sync(); FourGhost.sync();
    FourChar.sync({ sel, targets, sheet, net, season: SEASONS[sn].ic + ' ' + SEASONS[sn].n });
    if (S.over) openSheet('over');
  }
  /* вид для компьютера: сам включается на широком окне, кнопкой можно переключить вручную */
  const isPc = () => { let v = null; try { v = localStorage.getItem('spgView'); } catch (e) {} return v ? v === 'pc' : window.innerWidth >= 900 && window.innerHeight >= 480; };
  const applyView = () => root && root.classList.toggle('wdesk', window.innerWidth >= 700 && isPc());
  window.addEventListener('resize', () => { applyView(); if (S && root && !root.classList.contains('hidden')) render(); });
  /* инвентарь (предметы) и полоска способностей: на телефоне идут подряд, на компьютере — слева и под доской */
  function invHtml(o, mt, btn) {
    const dota = Object.keys(DOTA).filter(id => !DOTA[id].skill && S.dota[o][id]).map(id => { const d = DOTA[id];
      return btn('dt:' + id, '<span>' + d.ic + '</span><b>' + d.name + '</b><small>' + (S.cd[o][id] ? '⏳' + S.cd[o][id] : d.qty ? '×' + S.dota[o][id] : d.mana ? d.mana + '💠' : '∞') + '</small>', !mt || !dotaReady(id, o), aim === 'dt:' + id); }).join('');
    const own = Object.entries(ITEMS).filter(([id]) => S.inv[o][id]).map(([id, it]) => btn('it:' + id, '<img alt="" src="png/shop/' + it.ic + '.png"><b>' + it.name + '</b><small>' + (it.tool ? (S.cd[o][id] ? '⏳' + S.cd[o][id] : '∞') : '×' + S.inv[o][id]) + '</small>', !mt || (it.tool && S.cd[o][id] > 0), aim === 'it:' + id)).join('');
    return '<div class="finv">' + FourChar.panel() + '<h4>🎒 Инвентарь</h4>' + (dota ? '<div class="fitems">' + dota + '</div>' : '') + '<div class="fitems">' + own + '</div>' + (dota || own ? '' : '<p>пусто</p>') + '</div>';
  }
  function skillsHtml(o, mt, btn) {
    const dota = Object.keys(DOTA).filter(id => DOTA[id].skill && S.dota[o][id]).map(id => { const d = DOTA[id], on = id === 'requiem' && !!S.armed;
      if (d.passive) return btn('dt:' + id, '<span>' + d.ic + '</span><b>' + d.name + '</b><small>пассив</small>', false, false).replace('<button', '<button data-p="1"');
      const inside = id === 'infest' && !!insideOf(o);
      if (id === 'bomb') {
        const m = (S.mn && S.mn[o]) || { n: 0, t: 0 };
        const html = btn('dt:' + id, '<span>' + d.ic + '</span><b>' + d.name + '</b><small>×' + m.n + (m.t ? ' ⏳' + m.t : ' · ' + d.mana + '💠') + '</small>', !mt || !dotaReady(id, o), aim === 'dt:' + id || (aim || '').startsWith('mi:'));
        return isStolen(o, id) ? html.replace('<button', '<button data-s="1"').replace('<span>', '<em class="fstl">ходов: ' + S.stolen[o].left + '</em><span>') : html; }
      const power = id === 'fist' ? '⚔' + fistPower(o) + ' · ' : '';
      const html = btn('dt:' + id, '<span>' + (inside ? '🩸' : d.ic) + '</span><b>' + (inside ? 'Вылезти' : d.name) + '</b><small>' + (inside ? 'выйти' : S.cd[o][id] ? '⏳' + S.cd[o][id] : id === 'chaos' && golemBusy(o) ? (golemAlive(o) ? 'голем жив' : 'ритуал') : power + d.mana + '💠') + '</small>', !mt || (!dotaReady(id, o) && !on), aim === 'dt:' + id || on || inside);
      if (!isStolen(o, id)) return html;
      const n = S.stolen[o].left;                              // краденая: над кнопкой — сколько ходов осталось
      return html.replace('<button', '<button data-s="1"').replace('<span>', '<em class="fstl">' + (n > 0 ? 'ходов: ' + n : 'вылезай') + '</em><span>'); }).join('');
    const spells = S.own[o].map(id => btn('sp:' + id, '<span>' + SPELLS[id].ic + '</span><b>' + SPELLS[id].name + '</b><small>' + SPELLS[id].mana + '💠</small>', !mt || hungry(o) || S.mana[o] < SPELLS[id].mana, aim === id)).join('');
    return '<div class="fskills"><div class="fmana"><i style="width:' + S.mana[o] / RULES.manaMax * 100 + '%"></i><b>💠 ' + S.mana[o] + '/' + RULES.manaMax + '</b></div>' +
      (dota ? '<div class="fitems">' + dota + '</div>' : '') + (spells ? '<div class="fspells">' + spells + '</div>' : '') + '</div>';
  }
  /* дрон летает над доской и водит прожектором */
  function droneFx(on) {
    const wrap = $('.fwrap'); let d = wrap.querySelector('.fdrone');
    if (!on) { if (d) d.remove(); return; }
    if (d) return;
    d = document.createElement('div'); d.className = 'fdrone';
    d.innerHTML = '<div class="dfly"><i class="dlight"></i><b>🛸</b></div><span>🛸 Светит дрон</span>';
    wrap.appendChild(d);
    const at_ = (x, y) => ({ left: x + '%', top: y + '%' });
    d.firstChild.animate([at_(22, 24), at_(74, 30), at_(64, 72), at_(30, 66), at_(50, 45), at_(22, 24)], { duration: 11000, iterations: Infinity, easing: 'ease-in-out' });
  }
  /* ночь: тьма с круглыми мягкими пятнами света и тёплое свечение поверх */
  function paintNight() {
    const dark = $('#fdark'), glow = $('#fglow'), night = isNight();
    const ghost = !S.alive[S.human], drone = night && !ghost && FourNet.sat(S.human), seer = ghost || drone;   // призрак и дрон видят всё, но ночь остаётся ночью
    droneFx(drone);
    dark.style.display = glow.style.display = night ? '' : 'none';
    if (!night) return;
    const size = dark.clientWidth; if (!size) return;
    const k = window.devicePixelRatio || 1, u = size / N;
    const ctx = cv => { cv.width = cv.height = Math.round(size * k); const g = cv.getContext('2d'); g.scale(k, k); return g; };
    const d = ctx(dark), w = ctx(glow), mid = i => { const [r, c] = view(i); return [(c + .5) * u, (r + .5) * u]; };
    const spot = (g, x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [at_, col] of stops) gr.addColorStop(at_, col); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    d.fillStyle = seer ? 'rgba(3,8,30,.5)' : 'rgba(3,6,22,.9)';
    for (const i of CELLS) { const [r, c] = view(i), x = Math.floor(c * u), y = Math.floor(r * u); d.fillRect(x, y, Math.floor((c + 1) * u) - x, Math.floor((r + 1) * u) - y); }
    const lamps = S.lamps, candles = S.bliz > 0 ? [] : CELLS.filter(i => S.b[i] && S.b[i].o === S.human && S.b[i].candle);
    d.globalCompositeOperation = 'destination-out';
    for (const i of lamps.concat(candles)) { const [x, y] = mid(i); spot(d, x, y, u * 2.3, [[0, '#000'], [.5, 'rgba(0,0,0,.96)'], [.68, 'rgba(0,0,0,.7)'], [1, 'rgba(0,0,0,0)']]); }
    for (const i of S.coins.concat(S.crystals)) { const [x, y] = mid(i); spot(d, x, y, u * .7, [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]); }
    const prey = CELLS.filter(i => thirsty(S.b[i]) || S.air.some(a => a.i === i && thirsty(a.p)));
    for (const i of prey) { const [x, y] = mid(i); spot(d, x, y, u * .8, [[0, '#000'], [.6, 'rgba(0,0,0,.85)'], [1, 'rgba(0,0,0,0)']]); }
    for (const i of CELLS) if ((S.solar || []).some(x => inField(x.i, i))) { const [r, c] = view(i), x = Math.floor(c * u), y = Math.floor(r * u); d.fillStyle = '#000'; d.fillRect(x, y, Math.floor((c + 1) * u) - x, Math.floor((r + 1) * u) - y); }
    d.globalCompositeOperation = 'source-over';
    w.globalCompositeOperation = 'lighter';
    for (const i of prey) { const [x, y] = mid(i); spot(w, x, y, u * .9, [[0, 'rgba(255,20,20,.55)'], [.55, 'rgba(200,0,0,.3)'], [1, 'rgba(160,0,0,0)']]); }
    for (const i of candles) { const [x, y] = mid(i); spot(w, x, y - u * .2, u * 1.9, [[0, 'rgba(255,170,60,.34)'], [.45, 'rgba(255,120,30,.14)'], [1, 'rgba(255,90,0,0)']]); }
    for (const i of lamps) { const [x, y] = mid(i); spot(w, x, y, u * 2.2, [[0, 'rgba(255,196,90,.42)'], [.45, 'rgba(255,140,40,.17)'], [1, 'rgba(255,100,0,0)']]); }
    if (drone) for (const i of CELLS) if (S.b[i] && S.b[i].o !== S.human) { const [x, y] = mid(i); spot(w, x, y, u * .75, [[0, 'rgba(90,255,170,.34)'], [.7, 'rgba(60,230,150,.2)'], [1, 'rgba(0,200,120,0)']]); }
    for (const i of targets) { const [x, y] = mid(i); w.fillStyle = 'rgba(61,242,122,.6)'; w.beginPath(); w.arc(x, y, u * .17, 0, 7); w.fill(); }
    if (S.missile) for (const i of S.missile.cells) { const [x, y] = mid(i); spot(w, x, y, u * .8, [[0, 'rgba(255,40,30,.8)'], [1, 'rgba(255,0,0,0)']]); }
  }
  function openSheet(name) { sheet = name; renderSheet(); }
  function renderSheet() {
    const box = $('#fsheet'); box.classList.toggle('hidden', !sheet); if (!sheet) return;
    const o = S.human, mt = myTurn(); let h = '';
    const row = (a, ic, name, note, label, off) => '<button class="frow" data-a="' + a + '"' + (off ? ' disabled' : '') + '><i>' + ic + '</i><span><b>' + name + '</b><small>' + note + '</small></span><em>' + label + '</em></button>';
    if (sheet === 'bank') h = '<h3>Общий банк погибших</h3><p>Здесь павшие фигуры всех цветов. Выкупленная станет твоей и встанет у своего стартового места. Тратит ход. 💜 у тебя: ' + S.cry[o] + '.</p>' +
      (S.bank.length ? ['Q', 'R', 'B', 'N'].filter(t => S.bank.includes(t)).map(t => row('red:' + t, '<img alt="" src="' + art(o, t) + '">', { Q: 'Ферзь', R: 'Ладья', B: 'Слон', N: 'Конь' }[t], 'в банке: ' + S.bank.filter(x => x === t).length, RULES.redeem[t] + ' 💜', !mt || S.cry[o] < RULES.redeem[t])).join('') : '<p><b>Пока пусто.</b> Пешки и короли сюда не попадают.</p>');
    if (sheet === 'shop') h = '<h3>🕯 Лавка</h3><p>Монет: ' + S.money[o] + ' · сытость ' + S.food[o] + '/' + RULES.food + '. Ход не тратится; купленное появится под кнопками.</p>' +
      Object.entries(ITEMS).filter(([, it]) => !it.loot).map(([id, it]) => row('item:' + id, '<img alt="" src="png/shop/' + it.ic + '.png">', it.name, it.note + (S.inv[o][id] && !it.tool ? ' · есть ' + S.inv[o][id] : ''), it.tool && S.inv[o][id] ? 'есть' : it.price + ' 🪙', !mt || S.money[o] < it.price || (it.tool && S.inv[o][id]))).join('');
    if (sheet === 'dota') { const list = ids => ids.map(id => { const d = DOTA[id], have = !d.qty && S.dota[o][id] && !isStolen(o, id); return row('dbuy:' + id, d.ic, d.name, d.note + (d.mana ? ' · ' + d.mana + ' маны' : '') + (d.cd ? ' · отдых ' + cdOf(id, o) : '') + (d.qty && S.dota[o][id] ? ' · есть ' + S.dota[o][id] : ''), have ? 'есть' : d.price + ' 🪙', !mt || have || S.money[o] < d.price); }).join('');
      h = '<h3>🛒 Дота-лавка</h3><p>Монет: ' + S.money[o] + ' · чёрных душ: ' + S.souls[o] + (rotating() ? '. Новый товар через ходов: ' + Math.max(1, STOCK.every - (S.ply - S.stock.at)) : '') + '.</p><h4>Предметы</h4>' + list(onSale(false)) + '<h4>Способности</h4>' + list(onSale(true)) + '<p class="fhelp">Купленное остаётся у тебя. Предметы и Реквием не тратят ход (кроме Блинка), остальные способности тратят. Чёрные души дают за убийства.</p>'; }
    if (sheet === 'steal') { const can = stealFrom(o);
      h = '<h3>🎭 Spell Steal</h3><p>Выбери короля. Украсть можно последнюю способность его цвета.</p>' + [0, 1, 2, 3].filter(k => k !== o && S.alive[k]).map(k => { const id = S.spells && S.spells[k], d = id && DOTA[id];
        return row('steal:' + k, '<img alt="" src="' + art(k, 'K') + '">', SIDE[k].name, !d ? 'ещё ничего не колдовали' : d.ic + ' ' + d.name + (can.includes(k) ? ' · ' + d.mana + ' маны' : ' · эта способность у тебя уже есть'), d ? d.ic : '—', !mt || !can.includes(k)); }).join(''); }
    if (sheet === 'fine') h = '<h3>🧾 Выписать штраф</h3>' + (fineAt < 0 ? '<p>Кому? Ход не тратится.</p>' +
      [0, 1, 2, 3].filter(t => t !== o && S.alive[t]).map(t => row('fineT:' + t, '<img alt="" src="' + art(t, 'K') + '">', SIDE[t].name, 'штрафов на нём: ' + S.fines[t].length, '→', !mt || S.fines[t].length >= 5)).join('')
      : '<form class="fineform"><p>Кому: <b>' + SIDE[fineAt].name + '</b></p><label>За что?<input name="why" maxlength="60" autocomplete="off" placeholder="напиши причину"></label>' +
        '<label>Сколько порядочности снять (' + COURT.fineMin + '–' + COURT.fineMax + ')<input name="sum" type="number" inputmode="numeric" min="' + COURT.fineMin + '" max="' + COURT.fineMax + '" step="1" value="50"></label><button class="frow" type="submit"><i>🧾</i><span><b>Выписать</b></span></button></form>');
    if (sheet === 'yfine') h = '<h3>⚖️ Конфискация</h3>' + (fineAt < 0 ? '<p>У кого отобрать технику на ' + YUTA.seal + ' ходов? Тратит ход.</p>' +
      [0, 1, 2, 3].filter(t => t !== o && S.alive[t]).map(t => row('fineT:' + t, '<img alt="" src="' + art(t, 'K') + '">', SIDE[t].name, 'штраф и конфискация', '→', !mt)).join('')
      : '<form class="fineform"><p>Кому: <b>' + SIDE[fineAt].name + '</b></p><label>За что?<input name="why" maxlength="60" autocomplete="off" placeholder="напиши причину"></label>' +
        '<label>Сколько порядочности снять (' + COURT.fineMin + '–' + COURT.fineMax + ')<input name="sum" type="number" inputmode="numeric" min="' + COURT.fineMin + '" max="' + COURT.fineMax + '" step="1" value="50"></label><button class="frow" type="submit"><i>🧾</i><span><b>Конфисковать и оштрафовать</b></span></button></form>');
    if (sheet === 'court') h = '<h3>⚖️ В суд вызывается: ' + SIDE[courtAt].name + '</h3><p>Какое обвинение предъявить их королю?</p>' +
      (S.fines[courtAt] || []).map((f, n) => row('try:' + courtAt + '_' + n, '<img alt="" src="' + art(courtAt, 'K') + '">', '<span data-noi18n>' + f + '</span>', '', '⚖️', !mt)).join('');
    if (sheet === 'debug') h = debugHtml();
    if (sheet === 'gmsg' || sheet === 'gcheck' || sheet === 'will') h = FourGhost.sheet(sheet);
    if (sheet === 'magic') h = '<h3>🧙 Лавка Мерлина</h3><p>Монет: ' + S.money[o] + '. Купленное появится под кнопками, колдовство тратит ход.</p>' +
      row('mana', '💠', '+5 маны', 'за кристалл', RULES.manaCry + ' 💜', !mt || S.cry[o] < RULES.manaCry || S.mana[o] >= RULES.manaMax) +
      row('elite', '🐴', 'Конь-контрактник', 'прыгнет на парашюте через ' + RULES.mobWait + ' хода', RULES.eliteCost + ' 💜', !mt || S.cry[o] < RULES.eliteCost || S.contracts.filter(x => x.o === o).length >= RULES.mobMax) +
      Object.entries(SPELLS).map(([id, s]) => row('buy:' + id, s.ic, s.name, s.mana + ' маны · ' + s.note, S.own[o].includes(id) ? 'есть' : s.price + ' 🪙', !mt || S.own[o].includes(id) || S.money[o] < s.price)).join('');
    if (sheet === 'casino') h = '<h3>🎰 Казино</h3><p class="fbig">' + (S.spin || 'Крути!') + '</p><p>Монет: ' + S.money[o] + '</p>' + row('spin', '🎰', 'Крутить', 'монеты, кристаллы, мана, новобранец, ракета…', RULES.casino + ' 🪙', !mt || S.money[o] < RULES.casino);
    if (sheet === 'mail') h = '<h3>📮 mr. HandSon✌ 🧢</h3><p>Дружба: ' + '♥'.repeat(Math.ceil(S.favor[o] / 20)) + '♡'.repeat(5 - Math.ceil(S.favor[o] / 20)) + '</p>' +
      (S.flight[o] ? '<p>🕊️ Голубь в пути, ответ через ходов: ' + S.flight[o].left + '</p>' : Object.entries(WISHES).map(([id, w]) => row('wish:' + id, w.ic, w.name, 'нужна дружба ' + '♥'.repeat(Math.ceil(w.need / 20)), '🕊️', !mt)).join('')) +
      '<h4>Подношения</h4>' + row('give:coins', '🪙', 'Дать денег', '+ дружба', '5 🪙', !mt || S.money[o] < 5) + row('give:cry', '💜', 'Кристаллы', '+ дружба', '3 💜', !mt || S.cry[o] < 3) +
      (S.letters[o].length ? '<h4>Письма</h4>' + S.letters[o].map(t => '<div class="fletter">' + t + '</div>').join('') : '');
    if (sheet === 'menu' && net) h = '<h3>На четверых</h3><button class="frow" data-a="resume"><i>▶</i><span><b>Продолжить партию</b></span></button><button class="frow" data-a="exit"><i>←</i><span><b>Выйти из сетевой игры</b></span></button>';
    else if (sheet === 'menu') h = '<h3>На четверых</h3><button class="frow" data-a="net"><i>🌐</i><span><b>Играть по сети</b></span></button><p>Выбери цвет. Остальные три стороны займут боты.</p>' + BASE.map((s, k) => '<button class="frow" data-a="new:' + k + '"><img alt="" src="png/' + s.sp + 'K.png"><span><b>' + s.name + '</b></span></button>').join('') +
      '<p>С какого времени года начать (дальше по кругу каждые ' + RULES.seasonLen + ' ходов):</p><div class="fsn">' + ORDER.map((k, n) => '<button data-a="season:' + n + '"' + (n === startSeason ? ' class="on"' : '') + '>' + SEASONS[k].ic + '<small>' + SEASONS[k].n + '</small></button>').join('') + '</div><p class="fhelp">Проигрываешь, если тебе поставили мат или убили короля. Побеждает последний. Мобилизация: пешка прыгает на парашюте через ' + RULES.mobWait + ' хода. Шахта: пешка уходит с поля и приносит монеты и кристаллы. Мигающий квадрат 2×2 — туда летит ракета.</p>' + (S && !S.over ? '<button class="frow" data-a="resume"><i>▶</i><span><b>Продолжить партию</b></span></button>' : '') + '<button class="frow" data-a="exit"><i>←</i><span><b>В главное меню</b></span></button>';
    if (sheet === 'over') h = '<h3>' + S.over + '</h3><button class="frow' + (net && !net.host ? ' hidden' : '') + '" data-a="again"><i>⟲</i><span><b>Новая партия</b></span></button>' + (S.canGhost && !net ? '<button class="frow" data-a="ghost"><i>👻</i><span><b>Остаться призраком</b><small>смотреть, троллить и раздать наследство</small></span></button>' : '') + '<button class="frow" data-a="exit"><i>←</i><span><b>В главное меню</b></span></button>';
    if (sheet !== 'menu' && sheet !== 'over') h += '<button class="frow" data-a="close"><i>✕</i><span><b>Закрыть</b></span></button>';
    if (box.firstChild._h !== h) { box.firstChild._h = h; box.firstChild.innerHTML = ic(h); }   // не стираем поле ввода каждый ход бота
    const fine = box.querySelector('.fineform');
    if (fine) {
      for (const f of fine.querySelectorAll('input')) f.onkeydown = e => { if (!/^F\d/.test(e.key)) e.stopPropagation(); };
      fine.onsubmit = e => {
        e.preventDefault(); const why = fine.elements.why.value, sum = +fine.elements.sum.value;
        if (!clean(why)) return toast('Напиши причину штрафа.');
        if (!(Number.isInteger(sum) && sum >= COURT.fineMin && sum <= COURT.fineMax)) return toast('Сумма — целое число от 1 до 200.');
        const yuta = sheet === 'yfine'; sheet = null; renderSheet(); if (myTurn()) (yuta ? copyFine : doFine)(S.human, fineAt, why, sum);
      };
    }
    const form = box.querySelector('.gform');
    if (form) {
      const f = form.querySelector('input');
      f.onkeydown = e => { if (!/^F\d/.test(e.key)) e.stopPropagation(); };
      form.onsubmit = e => { e.preventDefault(); if (FourGhost.typed(f.value)) { sheet = null; renderSheet(); } };
    }
  }
  function act(a) {
    const [k, v] = a.split(':');
    if (k === 'net') { sheet = null; renderSheet(); return Party.open('four'); }
    if (k === 'exit') { FourNet.close(); FourGhost.close(); if (net) return Party.leave(); clearTimeout(timer); sheet = null; if (window.pfxSet) window.pfxSet('', false, $('#fwx')); root.classList.add('hidden'); document.getElementById('menu').classList.remove('hidden'); return; }
    if (k === 'new') { sheet = null; return newGame(+v); }
    if (k === 'resume') { sheet = null; if (net) return renderSheet(); render(); return next(false); }
    if (k === 'again') { if (net) { sheet = null; return Party.restart(); } sheet = 'menu'; return renderSheet(); }
    if (k === 'season') { startSeason = +v; return renderSheet(); }
    if (k === 'close') { sheet = null; return renderSheet(); }
    if (k === 'menu') { if (!net) clearTimeout(timer); return openSheet('menu'); }
    if (!S) return;
    const o = S.human;
    if (k === 'pickc') { FourChar.choose(v); return render(); }
    if (k === 'pickok') {
      const ch = FourChar.chosen(); if (!S.pick || !ch || (net && net.spec)) return;
      if (net && !net.host) { FourChar.sent(); Party.sendEvent({ k: 'pick', o, ch }); return render(); }
      return pickChar(o, ch);
    }
    if (k === 'ult') {
      if (!myTurn() || S.dive) return;
      if (ultWhy(o)) return toast('Ульта: ' + ultWhy(o));
      if (ownDomain(o) && !FourChar.sure()) return render();   // закрытие домена — вторым нажатием
      return useUlt(o);
    }
    if (k === 'dc') return tap(+v);
    if (k === 'dskip') return skipDomain();
    if (k === 'court') { if (myTurn()) plead(o, +v); return; }
    if (k === 'mh') { if (v === 'mode') { sel = -1; targets = []; } const c = FourChar.morphAct(v); if (c) return morph(c.i, c.t, c.mv, c.hit); return render(); }
    if (S.free != null && !/^(view|menu|resume|close|web|debug|dbg|exit|new|season|again)$/.test(k)) return toast('Сначала выбери фигуру для превращения.');
    if (S.pick && !/^(debug|dbg|web)$/.test(k)) return;
    if (S.dphase && /^(mob|mine|recall|dt|it|sp|wish|give|spin|elite|mana|buy|red|item|dbuy|steal)$/.test(k)) return toast('В домене можно только ходить королём.');
    if (k === 'fine') { if (!myTurn() || !canFine(o)) return; fineAt = -1; return openSheet('fine'); }
    if (k === 'fineT') { fineAt = +v; return renderSheet(); }
    if (k === 'yk') { if (!myTurn() || !boosted(o) || !yk(o).got.includes(v)) return; yk(o).sel = v; sel = -1; aim = null; targets = []; morphFor = null; save(); return render(); }
    if (k === 'copy') {
      if (!myTurn() || S.dive) return; if (copyWhy(o)) return toast('Копирование: ' + copyWhy(o));
      if (v === 'h') { fineAt = -1; return openSheet('yfine'); }
      sel = -1; aim = aim === 'y' + v ? null : 'y' + v; targets = aim ? casters(o, v) : []; if (aim && !targets.length) { aim = null; toast('Некуда применить.'); } return render();
    }
    if (k === 'blade') { if (!myTurn()) return; if (v === 'self') return useBlade(o, -1); sel = -1; aim = aim === 'blade' ? null : 'blade'; targets = aim ? bladeTargets(o) : []; if (aim && !targets.length) { aim = null; toast('Некуда применить.'); } return render(); }
    if (k === 'try') { const [t, f] = v.split('_').map(Number); sheet = null; renderSheet(); if (myTurn()) openCourt(o, t, f); return; }
    if (k === 'sword') { if (!myTurn() || S.dphase) return; sel = -1; aim = aim === 'sword' ? null : 'sword'; targets = aim ? swordTargets(o) : []; if (aim && !targets.length) { aim = null; toast('Некуда применить.'); } return render(); }
    if (k === 'ghost') { if (!S.canGhost) return; S.canGhost = false; S.ghost = true; S.over = null; sheet = null; say('👻 ' + SIDE[o].name + ' теперь призрак'); return next(true); }
    if (k === 'gh') { const [, x, y, z] = a.split(':'); if (FourGhost.act(x, y, z)) { sheet = null; renderSheet(); } return; }
    if (k === 'view') { try { localStorage.setItem('spgView', isPc() ? 'phone' : 'pc'); } catch (e) {} return render(); }
    if (k === 'web') return FourNet.toggle();
    if (k === 'debug') { if (!debugOn()) return; dbgSide = o; dbgNote = ''; return openSheet(k); }
    if (k === 'dbg') { debugDo(v, a.split(':')[2]); save(); return render(); }
    if (k === 'magic' || k === 'casino' || k === 'mail' || k === 'shop' || k === 'bank' || k === 'dota') return openSheet(k);
    if (!myTurn()) return toast('Сейчас не твой ход.');
    if (k === 'fly') { if (!S.dive) return; sheet = null; return v === 'go' ? diveStep(o) : endTurn(); }
    if (S.dive) return toast('Сначала долети или останься.');
    if (k === 'steal') { sheet = null; renderSheet(); if (inCheck(S.b, o)) return toast('Сначала уйди из-под шаха.'); return useDota('spellsteal', o, +v); }
    if (['recall', 'mine', 'sp'].includes(k) && inCheck(S.b, o)) return toast('Сначала уйди из-под шаха.');
    if (k === 'mob') { if (!mobilize(o) && hungry(o)) toast('Король голодает — никто не идёт служить.'); }
    else if (k === 'red') {
      const spots = homeSpots(o, v); if (!spots.length) return toast('У стартового места нет свободной клетки.');
      sheet = null; sel = -1; aim = a; targets = spots;
    }
    else if (k === 'item') { if (buyItem(v, o)) toast(ITEMS[v].name + ' куплено'); }
    else if (k === 'it') {
      const id = v; sel = -1;
      if (ITEMS[id].food) { if (!eat(id, o)) toast('Король сыт.'); aim = null; targets = []; }
      else { aim = aim === a ? null : a; targets = aim ? itemTargets(id, o) : []; if (aim && !targets.length) { aim = null; toast(id === 'rake' ? 'Рядом нет куч листьев.' : 'Некуда применить.'); } }
    }
    else if (k === 'dbuy') { if (buyDota(v, o)) toast(DOTA[v].name + ' куплено'); }
    else if (k === 'dt') {
      if (DOTA[v].passive) return toast('Пассивная способность: работает сама.');
      if (v === 'requiem' && disarm(o)) { save(); return render(); }
      if (v === 'infest' && insideOf(o)) return useDota('infest', o);
      if ((DOTA[v].skill || DOTA[v].turn) && v !== 'requiem' && inCheck(S.b, o)) return toast('Сначала уйди из-под шаха.');
      if (v === 'spellsteal') { aim = null; targets = []; sel = -1; if (!dotaReady(v, o)) return; render(); return openSheet('steal'); }
      if (aim && ((v === 'hook' && aim.startsWith('hk:')) || (v === 'charge' && aim.startsWith('ch:')) || (v === 'bind' && aim.startsWith('bd:')) || (v === 'solar' && aim.startsWith('so:')) || (v === 'arena' && aim.startsWith('ar:')) || (v === 'remnant' && aim.startsWith('rm:')) || (v === 'infest' && aim.startsWith('in:')) || (v === 'sunder' && aim.startsWith('su:')) || (v === 'bomb' && aim.startsWith('mi:')) || (v === 'tempest' && aim.startsWith('tp:')) || (v === 'chaos' && aim.startsWith('cx:')))) { aim = null; targets = []; return render(); }
      sel = -1; aim = aim === a ? null : a; targets = aim && dotaReady(v, o) ? dotaTargets(v, o) : [];
      if (aim && !targets.length) { aim = null; toast('Некуда применить.'); }
    }
    else if (k === 'elite') { if (mobilize(o, true)) toast('Конь в пути'); }
    else if (k === 'mana') { if (S.cry[o] >= RULES.manaCry && S.mana[o] < RULES.manaMax) { S.cry[o] -= RULES.manaCry; S.mana[o] = Math.min(RULES.manaMax, S.mana[o] + 5); } }
    else if (k === 'mine') { aim = aim === 'mine' ? null : 'mine'; sel = -1; targets = aim ? CELLS.filter(i => { const p = S.b[i]; if (!p || p.o !== o || p.t !== 'P' || p.guest || p.clone) return false; const nb = S.b.slice(); nb[i] = null; return !inCheck(nb, o); }) : []; }
    else if (k === 'recall') { if (!recall(o)) return toast('Линия пешек занята.'); sheet = null; return endTurn(); }
    else if (k === 'sp') { sel = -1; aim = aim === v ? null : v; const s = SPELLS[v]; targets = !aim ? [] : CELLS.filter(i => s.area || (S.b[i] && S.b[i].t !== 'K' && (s.el === 'heal') === (S.b[i].o === o)) || (s.el !== 'heal' && enemyAir(o, i))); }
    else if (k === 'buy') { const s = SPELLS[v]; if (S.money[o] >= s.price && !S.own[o].includes(v)) { S.money[o] -= s.price; S.own[o].push(v); toast(s.name + ' куплено'); } }
    else if (k === 'spin') return casino();
    else if (k === 'wish') { if (!S.flight[o]) { S.flight[o] = { wish: v, left: 2 }; pigeon(); } }
    else if (k === 'give') { if (v === 'coins' && S.money[o] >= 5) { S.money[o] -= 5; S.favor[o] = Math.min(100, S.favor[o] + 10); pigeon(); } if (v === 'cry' && S.cry[o] >= 3) { S.cry[o] -= 3; S.favor[o] = Math.min(100, S.favor[o] + 12); pigeon(); } }
    save(); render();
  }
  function tap(i) {
    if (!myTurn() || S.dive) return;
    if (S.free === S.turn) { if (morphable(i)) FourChar.morphOpen(i); return render(); }
    if (shut(i) && !S.dphase) { sel = -1; targets = []; aim = null; return render(); }
    if (S.dphase && FourChar.morphing() && morphable(i)) { sel = -1; targets = []; FourChar.morphOpen(i); return render(); }
    if (S.dphase && i === sel) { sel = -1; targets = []; return render(); }
    if (aim) {
      const a = aim, ok = targets.includes(i); aim = null; targets = [];
      if (!ok) return render();
      if (a === 'yb' || a === 'yr' || a === 'ys') { aim = 'yt:' + a[1] + ':' + i; targets = copyTargets(S.turn, a[1], i); return render(); }
      if (a.startsWith('yt:')) { const [, m, from] = a.split(':'); return copyHit(S.turn, m, +from, i); }
      if (a === 'ym') { morphFor = { i, by: 'copy' }; FourChar.morphOpen(i, true); return render(); }
      if (a === 'blade') return useBlade(S.turn, i);
      if (a === 'dt:blink') { aim = 'bl:' + i; targets = blinkTo(i); return render(); }
      if (a.startsWith('bl:')) return useDota('blink', S.turn, +a.slice(3), i);
      if (a === 'dt:hook') { aim = 'hk:' + i; const [dr, dc] = DIR[S.b[i].o]; hookDir = [dr, dc]; return render(); }
      if (a === 'dt:charge') { aim = 'ch:' + i; targets = chargeTo(i); return render(); }
      if (a.startsWith('ch:')) return useDota('charge', S.turn, +a.slice(3), i);
      if (a === 'dt:bind') { aim = 'bd:' + i; targets = bindWith(S.turn, i); return render(); }
      if (a.startsWith('bd:')) return useDota('bind', S.turn, +a.slice(3), i);
      if (a === 'dt:infest') { aim = 'in:' + i; targets = hostsFor(i); return render(); }
      if (a === 'dt:sunder') { aim = 'su:' + i; targets = sunderWith(i); return render(); }
      if (a === 'dt:bomb') { aim = 'mi:' + i; targets = mineSpots(S.turn, i); return render(); }
      if (a.startsWith('mi:')) return useDota('bomb', S.turn, +a.slice(3), i);
      if (a === 'dt:tempest') { aim = 'tp:' + i; targets = tempestSpots(i); return render(); }
      if (a.startsWith('tp:')) return useDota('tempest', S.turn, +a.slice(3), i);
      if (a === 'dt:chaos') { aim = 'cx:' + i; targets = tempestSpots(i); return render(); }
      if (a.startsWith('cx:')) return useDota('chaos', S.turn, +a.slice(3), i);
      if (a.startsWith('in:')) return useDota('infest', S.turn, +a.slice(3), i);
      if (a.startsWith('su:')) return useDota('sunder', S.turn, +a.slice(3), i);
      if (a === 'dt:solar') { aim = 'so:' + i; targets = CELLS.filter(k => !foreign(S.turn, k)); return render(); }
      if (a === 'dt:arena') { aim = 'ar:' + i; targets = CELLS.filter(k => k !== i && near(i, k, 1)); return render(); }
      if (a === 'dt:remnant') { aim = 'rm:' + i; targets = CELLS.filter(k => near(i, k, 3) && !remnants(S.turn).some(m => m.i === k)); return render(); }
      if (a.startsWith('so:')) return useDota('solar', S.turn, +a.slice(3), i);
      if (a.startsWith('ar:')) return useDota('arena', S.turn, +a.slice(3), i);
      if (a.startsWith('rm:')) return useDota('remnant', S.turn, +a.slice(3), i);
      if (a.startsWith('dt:')) return useDota(a.slice(3), S.turn, i);
      if (a.startsWith('red:')) return redeem(S.turn, a.slice(4), i);
      if (a.startsWith('it:')) { useItem(a.slice(3), S.turn, i); save(); return render(); }
      if (a === 'mine') { toMine(S.turn, i); return endTurn(); }
      if (a === 'sword') return swing(S.turn, i);
      if (a === 'court') { courtAt = S.b[i].o; render(); return openSheet('court'); }
      return cast(S.turn, a, i);
    }
    if (sel >= 0 && targets.includes(i)) return doMove(sel, i);
    if (S.b[i] && S.b[i].o === S.human) { sel = i; targets = legalFrom(i); if (S.dphase && !targets.length) toast('Этой фигуре некуда шагнуть внутри купола.'); } else { sel = -1; targets = []; }
    render();
  }
  function open() {
    for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
    root.classList.remove('hidden'); S = load() || S;
    if (!S) { newGame(0); }
    sheet = 'menu'; clearTimeout(timer); render();
  }
  function init() {
    root = document.getElementById('four'); if (!root) return;
    FourNet.init({ state: () => S, myTurn, save, render, toast, say, SIDE, isH, food: RULES.food });
    FourGhost.init({ state: () => S, myTurn, save, render, toast, say, SIDE, isH, DOTA, net: () => net, spec: () => !!(net && net.spec), writer: () => !!net && !net.spec && Math.max(1, S.humans.indexOf(S.turn) + 1) === net.p, open: openSheet, refresh: renderSheet });
    document.getElementById('btnFour').onclick = open;
    window.addEventListener('resize', () => { if (S && !root.classList.contains('hidden')) paintNight(); });
    root.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (a) return act(a.dataset.a);
    });
    const board = $('#fboard'); let drag = null;
    const cellAt = (x, y) => { const c = document.elementFromPoint(x, y); const f = c && c.closest('#fboard .fc'); return f ? +f.dataset.i : -1; };
    const mark = () => { for (const c of board.querySelectorAll('.fc')) { const i = +c.dataset.i; c.classList.toggle('sel', i === sel); c.classList.toggle('tg', targets.includes(i)); } paintNight(); };
    const stop = () => { if (!drag) return; if (drag.ghost) drag.ghost.remove(); if (drag.img) drag.img.style.opacity = ''; drag = null; };
    let aiming = false;
    const hooking = () => !!(aim && aim.startsWith('hk:') && myTurn());
    const point = e => {                                      // угол от фигуры к курсору
      const from = +aim.slice(3), q = board.getBoundingClientRect(), [vr, vc] = view(from);
      let y = (e.clientY - q.top) / q.height * N - vr - .5, x = (e.clientX - q.left) / q.width * N - vc - .5;
      const len = Math.hypot(y, x); if (len < .6) return false;
      for (let k = 0; k < S.human; k++) [y, x] = [x, -y];
      hookDir = [y / len, x / len]; drawHook(); return true;
    };
    board.addEventListener('pointerdown', e => {
      if (hooking()) { stop(); aiming = true; e.preventDefault(); point(e); return; }
      const c = e.target.closest('.fc'); stop(); if (!c || !S || S.dive || e.button > 0) return;
      const i = +c.dataset.i, own = myTurn() && !aim && S.b[i] && S.b[i].o === S.human;
      drag = { i, x: e.clientX, y: e.clientY, own, was: sel === i, moved: false, img: own ? c.querySelector('.fpc') : null, w: c.offsetWidth };
      if (own) { sel = i; targets = legalFrom(i); mark(); }
    });
    window.addEventListener('pointermove', e => {
      if (hooking()) return void point(e);
      if (!drag || !drag.own) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      if (!drag.ghost && drag.img) { const g = drag.ghost = document.createElement('img'); g.src = drag.img.src; g.className = 'fghost'; g.style.width = g.style.height = drag.w * 1.6 + 'px'; document.body.appendChild(g); drag.img.style.opacity = '.3'; }
      if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY - (e.pointerType === 'touch' ? drag.w : 0) + 'px'; }
    });
    window.addEventListener('pointerup', e => {
      if (aiming) { aiming = false; if (hooking() && point(e)) { const from = +aim.slice(3), dir = hookDir; aim = null; useDota('hook', S.turn, from, dir); render(); } return; }
      if (!drag) return;
      const d = drag, to = cellAt(e.clientX, e.clientY); stop();
      if (!d.own) { if (to === d.i) tap(to); return; }
      if (d.moved && to !== d.i) { if (targets.includes(to) && myTurn()) doMove(d.i, to); return; }
      if (d.was) { sel = -1; targets = []; mark(); }           // повторный тап снимает выделение
    });
    window.addEventListener('pointercancel', () => { aiming = false; stop(); });
  }
  /* ---------- сеть ---------- */
  const LOCAL = ['human', 'fresh', 'flies', 'dropped', 'summon', 'banner', 'spin'];
  const colorsFor = k => k === 2 ? [0, 2] : k === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  function show() { for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); root.classList.remove('hidden'); }
  function kick() { clearTimeout(timer); if (S && !S.over && !S.pick && !isH(S.turn) && botsHere()) { const id = S.id; timer = setTimeout(() => { if (S && S.id === id && net) bot(); }, Math.max(700, actUntil - Date.now())); } }
  Party.register('four', {
    get() { if (!net || !S || !S.net) return null; const s = {}; for (const k in S) if (!LOCAL.includes(k)) s[k] = S[k]; return { s }; },
    writer(s) { const i = s.humans.indexOf(s.turn); return i < 0 ? 1 : i + 1; },
    start(k, opts, who) {
      net = who; show(); sheet = null; const c = colorsFor(k);
      S = null; newGame(c[0], c); S.net = true; render();
    },
    apply(m, who) {
      net = who; const s = m.s, fresh = !S || S.id !== s.id;
      if (fresh) FourChar.reset();
      if (fresh) { S = { fresh: [], flies: [], dropped: null, summon: null, banner: null, spin: null }; sheet = null; show(); }
      const turn = S.turn, rocket = !!S.missile, last = S.log && S.log[0];
      Object.assign(S, s);
      S.human = who.spec ? 0 : s.humans[who.p - 1];
      if (fresh || turn !== S.turn) { sel = -1; targets = []; aim = null; if (sheet && sheet !== 'menu') sheet = null; }
      render();
      if (!fresh && rocket !== !!S.missile) siren(rocket);
      if (!fresh && S.log[0] !== last && !S.over) toast(S.log[0]);
      kick();
    },
    drop(p) {
      if (!S) return null;
      const color = S.humans[p - 1], id = S.id; S.humans[p - 1] = -1; if (!beginMatch()) { render(); kick(); }
      return () => { if (S && S.id === id) { S.humans[p - 1] = color; clearTimeout(timer); render(); kick(); } };
    },
    back() { sheet = 'menu'; renderSheet(); },
    event(d) {
      if (d.k !== 'pick') return FourGhost.event(d);
      if (net && net.host && S && S.humans[d.p - 1] === d.o) pickChar(d.o, d.ch);
    },
    leave() { FourGhost.close(); FourNet.close(); net = null; clearTimeout(timer); sheet = null; S = null; if (window.pfxSet) window.pfxSet('', false, $('#fwx')); root.classList.add('hidden'); document.getElementById('menu').classList.remove('hidden'); }
  });
  Pause.mode({
    live: () => !!S && !!root && !S.over && !root.classList.contains('hidden') && (!!net || sheet !== 'menu'),
    can: () => !(net && net.spec), who: () => net ? net.p : 1,
    send: d => { if (net) Party.sendPause(d); }, exit: () => act('exit')
  });
  FourChar.init({ state: () => S, myTurn, boosted, copyWhy, tech, yk, TECH, canGo: i => myTurn() && S.dphase && !!S.b[i] && S.b[i].o === S.turn && legalFrom(i).length > 0,
    drag: (from, to) => { if (myTurn() && S.dphase && S.b[from] && S.b[from].o === S.turn && legalFrom(from).includes(to)) doMove(from, to); }, SIDE, ULT, MUT, COURT, PLEAS, canFine, courtPending, sealed, CELLS, N, inField, view, art, ultWhy, inShrine, rc, at, valid, morphable, root: () => document.getElementById('four'), piece: i => S.b[i] });
  init();
  return { open, state: () => S, newGame, rules: RULES, items: ITEMS, seasons: SEASONS, dota: DOTA };
})();
