/* Интернет в разбитом телефоне: поисковик «Гугол», «Шахпедия», банк, «ХакАтак» и тёмный маркет.
   Все «сайты» — обычные экраны внутри одной страницы (без фреймов), поэтому ничего не тормозит.
   app.js отдаёт сюда доступ к партии через Internet.init(api). */
window.Internet = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const R = Object.assign({ enabled: true, rate: 5, every: 5, hackCost: 3, hackCd: 5, steal: .3, botBlock: .45, botAttack: .12, candleCoins: 1, candleChess: 1, implantCoins: 10, implantChess: 3, axoCoins: 7, axoChess: 2, camoCoins: 12, camoChess: 3, deckCoins: 8, deckChess: 2, accelCoins: 12, accelChess: 3, vpnPrice: 4, vpnOn: 1, repair: 3, vpnDrop: .3, rigCoins: 6, rigChess: 2, mineRate: .04 },
    typeof NET_RULES !== 'undefined' ? NET_RULES : {});
  let A = null, page = 'wiki', hist = [], timers = [], zoom = null;
  const $ = s => document.querySelector(s);
  const G = () => A.G();
  const fresh = () => ({ bank: { 1: 0, '-1': 0 }, turns: { 1: 0, '-1': 0 }, cd: { 1: 0, '-1': 0 }, card: { 1: false, '-1': false }, pr: { 1: [], '-1': [] }, vpn: { 1: { own: false, on: false }, '-1': { own: false, on: false } }, farm: { 1: { rig: false, gpus: [], buf: 0 }, '-1': { rig: false, gpus: [], buf: 0 } } });
  const N = () => {
    const n = G().net || (G().net = fresh());
    if (!n.card) n.card = { 1: n.bank[1] > 0, '-1': n.bank[-1] > 0 };
    if (!n.pr) n.pr = { 1: [], '-1': [] };
    if (!n.vpn) n.vpn = fresh().vpn;
    if (!n.farm) n.farm = fresh().farm;
    if (!n.hk) n.hk = mkHk();
    return n;
  };
  const me = () => G().player;
  const two = () => G().hot || G().online;                 // соперник — живой человек
  const on = () => !!(R.enabled && G() && G().dn && !G().over);
  const cost_ = (c, p) => A.r2(p * (1 - A.disc(c)));
  const who = c => G().hot ? (c === 1 ? 'белых' : 'чёрных') : c === me() ? 'твой' : 'соперника';
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const sound = (f, at, len, type, vol) => {
    const a = window.Roulette && Roulette.audio(); if (!a || a.state !== 'running') return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len);
  };

  /* ---------- joke.com: пранки на соперника (платятся с карты) ---------- */
  const PRANKS = {
    zum:   { name: 'Звонки в «Зум-Зум»', ic: '📹', price: 2, note: 'настоящие видеозвонки: взял трубку — слушай до конца' },
    vib:   { name: 'Атака через «Вайбир»', ic: '🌷', price: 1, note: 'звонки и открытки от тёти Любы' },
    tg:    { name: 'Чат в «Тележке»', ic: '✈️', price: 1.5, note: 'беседа, где все пишут одновременно' },
    pizza: { name: 'Курьер с пиццей', ic: '🍕', price: 3, note: 'звонит в дверь и не уходит' }
  };
  const PTURNS = 5, CARD_GIFT = 10;
  let pTimer = null, pKind = 0;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const active = c => (N().pr[c] || []).filter(x => x.left > 0);
  const dark = () => !!(G() && G().black && G().black.left > 0);
  const distracted = c => !!(A && on() && active(c).length);
  function order(id) {
    if (!allowed(true)) return;
    const c = me(), n = N(), p = PRANKS[id];
    if (!n.card[c]) { A.toast('Нужна карта. Оформи в Белом Банке.'); return; }
    if (active(-c).some(x => x.id === id)) { A.toast('Этот пранк уже заказан.'); return; }
    if (n.bank[c] < p.price) { A.toast('На карте не хватает денег: нужно ' + p.price + '.'); return; }
    n.bank[c] = A.r2(n.bank[c] - p.price); n.pr[-c] = active(-c).concat({ id, left: PTURNS });
    sound(988, 0, .1); sound(1319, .1, .25);
    A.toast('😈 Заказ принят: ' + p.name + ' на ' + PTURNS + ' ходов соперника.'); A.renderAll();
  }
  /* ---- звонки: записи лежат в sounds/ (ring.mp3 и по файлу на человека) ---- */
  const CALLERS = {
    boss: { name: 'Начальник', ic: '👨‍💼', text: 'Алло! Ты где? Отчёт должен был лежать у меня ещё вчера. Что значит «играю в шахматы»? Ты на работе! Значит так: чтобы через пять минут всё было. И в субботу выходишь. И в воскресенье тоже. Алло?.. Алло, я с кем разговариваю?!' },
    granny: { name: 'Бабушка', ic: '👵', text: 'Алло, внучек? Это бабушка. Ты кушал? А что кушал? Это разве еда... Я тебе пирожков напекла. И носки связала, шерстяные. Ты в шапке ходишь? А почему голос такой, заболел? Погоди, я тебе сейчас расскажу про соседку Зинаиду...' },
    cousin: { name: 'Двоюродный брат', ic: '🧢', text: 'Здарова, братан! Это я. Слушай, тема есть. Займи пятьсот до пятницы. Не, до той пятницы. Да отдам я, чё ты начинаешь. Ещё приставку дай на недельку. И это, я у тебя переночую. С другом. И с его собакой.' },
    business: { name: 'Артур, по бизнесу', ic: '💼', text: 'Добрый день, это Артур, по бизнесу. Есть предложение на миллион. Открываем доставку шаурмы дронами. Вложения минимальные, прибыль максимальная. От тебя только деньги, от меня идея. Думать некогда, инвесторы уже в очереди. Ну что, по рукам?' },
    ad: { name: 'Реклама', ic: '📢', text: 'Здравствуйте! Вам одобрен кредит на любую сумму! Только сегодня окна со скидкой девяносто процентов! Вы выиграли пылесос! Чтобы отказаться, нажмите один. Чтобы согласиться, ничего не нажимайте. Спасибо, вы согласились!' },
    class: { name: 'Классный чат', ic: '🎒', text: 'Алло! Алло, меня слышно? Кто сделал домашку? Скиньте! Марья Ивановна сказала, завтра контрольная. Какая контрольная?! Ребята, кто взял мою сменку? Выключите кто-нибудь микрофон, там телевизор орёт! Сдаём по триста на шторы!' }
  };
  window.PrankCallers = CALLERS;                             // теми же звонящими пользуется режим на четверых
  let ringer = null, call = null, lastMiss = 0, boxN = 0;
  const callApp = k => k === 'zum' ? 'Зум-Зум' : 'Вайбир';
  function ring(on_) {
    if (!on_) { if (ringer) { ringer.pause(); ringer = null; } return; }
    if (ringer) return;
    const synth = () => { for (let k = 0; k < 4; k++) { sound(740, k * .22, .18); sound(590, k * .22 + .11, .18); } };
    try { ringer = new Audio('sounds/ring.mp3'); ringer.loop = true; ringer.onerror = synth; ringer.play().catch(synth); } catch (e) { synth(); }
  }
  const ringing = () => document.querySelectorAll('#pranks .prk.vc');
  const hushIfQuiet = () => { if (!ringing().length) ring(false); };
  function missed(name) {
    for (const old of document.querySelectorAll('.missed')) old.remove();          // одна плашка за раз, чтобы не закрывать всю доску
    const m = document.createElement('div'); m.className = 'missed';
    m.innerHTML = '<b>📵 Вам поступил пропущенный вызов</b><span>' + name + '</span>';
    m.style.top = (18 + Math.random() * 55) + '%';
    document.body.appendChild(m); sound(400, 0, .12); sound(300, .14, .2); setTimeout(() => m.remove(), 2200);
  }
  function endCall() {
    if (!call) return;
    const c = call; call = null; clearInterval(c.clock); clearTimeout(c.fall);
    if (c.audio) { c.audio.onended = c.audio.onerror = null; c.audio.pause(); }
    c.el.remove();
  }
  function answer(key, app) {
    if (call) return;
    const who_ = CALLERS[key];
    for (const e of ringing()) { if (e.dataset.c !== key) missed(CALLERS[e.dataset.c].name); e.remove(); }
    ring(false);
    const el = document.createElement('div'); el.id = 'call';
    el.innerHTML = '<div class="cbox ' + app + '"><i>' + who_.ic + '</i><div class="cinfo"><b>' + who_.name + '</b><small>' + callApp(app) + ' · <time>0:00</time></small></div>' +
      '<div class="cbtns"><button disabled aria-label="Камера">📷</button><button disabled aria-label="Микрофон">🎤</button><button class="hang" aria-label="Сбросить">📞</button></div><p></p></div>';
    document.body.appendChild(el);
    const c = (call = { el, audio: null }), t0 = Pause.date();
    c.clock = setInterval(() => { const s = Math.floor((Pause.date() - t0) / 1000); el.querySelector('time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 500);
    el.querySelector('.hang').onclick = () => { const p = el.querySelector('p'), was = p.textContent; p.textContent = 'Кнопка «сбросить» не отвечает 🙃'; clearTimeout(c.hint); c.hint = setTimeout(() => { p.textContent = c.fall ? who_.text : ''; }, 1800); const b = el.querySelector('.cbox'); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); sound(180, 0, .2, 'square'); };
    const silent = () => {                                   // записи нет — показываем текст и держим окно столько, сколько его читать
      if (call !== c || c.fall) return;
      el.querySelector('p').textContent = who_.text;
      c.fall = setTimeout(() => { if (call === c) endCall(); }, Math.max(6000, Math.min(20000, who_.text.length * 65)));
    };
    try { c.audio = new Audio('sounds/' + key + '.mp3'); c.audio.onended = () => { if (call === c) endCall(); }; c.audio.onerror = silent; c.audio.play().catch(silent); } catch (e) { silent(); }
  }
  function stopPranks() { clearInterval(pTimer); pTimer = null; const b = $('#pranks'); if (b) b.remove(); ring(false); }
  function syncPranks() {
    const live = G() && on() && !dark() && G().state.turn === me() && active(me()).length;
    if (!live) { if (pTimer || $('#pranks')) stopPranks(); return; }
    if (pTimer) return;
    pTimer = setInterval(() => { popPrank(); popPrank(); }, 1300);
    for (let i = 0; i < 7; i++) later(popPrank, 300 + i * 160);          // стартовый залп
  }
  function popPrank() {
    if (!pTimer || !G() || G().over) return stopPranks();
    const list = active(me()); if (!list.length) return stopPranks();
    let box = $('#pranks'); if (!box) { box = document.createElement('div'); box.id = 'pranks'; document.body.appendChild(box); }
    const n = pKind++, id = list[n % list.length].id, isCall = id === 'zum' || (id === 'vib' && boxN++ % 3 === 0);
    if (isCall && call) { if (Pause.date() - lastMiss > 3500) { lastMiss = Pause.date(); missed(CALLERS[pick(Object.keys(CALLERS))].name); } return; }
    if (isCall && ringing().length >= 3) return;
    const msgs = box.querySelectorAll('.prk:not(.vc)'); if (box.children.length >= 18 && msgs.length) msgs[0].remove();
    const e = document.createElement('div');
    const x = '<button class="px" aria-label="Закрыть">✕</button>';
    if (isCall) {
      const key = pick(Object.keys(CALLERS)), c = CALLERS[key];
      e.className = 'prk vc ' + id; e.dataset.c = key;
      e.innerHTML = '<small>' + callApp(id) + ' · входящий</small><i>' + c.ic + '</i><b>' + c.name + '</b><div><button class="no">Отклонить</button><button class="yes">Принять</button></div>';
      ring(true);
      later(() => { if (e.isConnected) { e.remove(); missed(c.name); hushIfQuiet(); } }, 9000);
    } else if (id === 'vib') {
      e.className = 'prk vib';
      e.innerHTML = x + '<small>Вайбир · тётя Люба</small><i>' + pick(['🌷☕', '🐱🌞', '💐✨', '🕊️🌼']) + '</i><b>' + pick(['Доброго утречка!!!', 'Отправь это 10 друзьям', 'Хорошего четверга', 'Ты почему не отвечаешь?']) + '</b>';
      sound(1046, 0, .1); sound(1568, .09, .14);
    } else if (id === 'tg') {
      e.className = 'prk tg';
      e.innerHTML = x + '<small>✈️ Пацаны с района · ' + (12 + Math.floor(Math.random() * 90)) + ' новых</small><b>' + pick(['ты где', 'го в доту', 'кто взял мою зарядку', 'АХАХАХАХ смотри', '@all срочно!!!', 'скинь домашку', 'го катку, нам пятого не хватает', 'мид мой', 'ну всё, рошана забрали']) + '</b>';
      sound(1400, 0, .07, 'triangle');
    } else {
      e.className = 'prk pizza';
      e.innerHTML = '<small>🔔 Домофон</small><i>🍕</i><b>' + pick(['Ваши 14 пицц приехали!', 'Откройте, остывает!', 'С вас наличными…', 'Я вижу, что вы дома']) + '</b><div><button class="no">Меня нет дома</button></div>';
      sound(659, 0, .35); sound(523, .3, .5);
    }
    const w = id === 'tg' ? 230 : 190;
    e.style.width = w + 'px';
    e.style.left = Math.max(4, Math.random() * (innerWidth - w - 8)) + 'px';
    e.style.top = Math.max(4, Math.random() * (innerHeight - 190)) + 'px';
    e.onclick = ev => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.className === 'yes') answer(e.dataset.c, id); else { e.remove(); hushIfQuiet(); }
    };
    box.appendChild(e);
  }

  /* ---------- карта и доставка еды ---------- */
  let cart = { 1: {}, '-1': {} };
  function issueCard(c) { const n = N(); if (n.card[c]) return false; n.card[c] = true; n.bank[c] = A.r2(n.bank[c] + CARD_GIFT); return true; }
  const cartList = c => A.foods().filter(f => cart[c][f.id] > 0).map(f => ({ f, n: cart[c][f.id] }));
  const cartSum = c => A.r2(cartList(c).reduce((s, x) => s + x.f.cost * x.n, 0));
  function cartAdd(id, d) {
    const c = me(), n = (cart[c][id] || 0) + d;
    if (n < 0) return;
    if (d > 0 && A.count(c, id) + n > A.stackMax()) { A.toast('Больше столько не унести.'); return; }
    cart[c][id] = n; sound(700 + d * 120, 0, .06); render();
  }
  function orderFood() {
    if (!allowed(true)) return;
    const c = me(), n = N(), list = cartList(c), sum = cartSum(c);
    if (!list.length) return;
    if (!n.card[c]) { A.toast('Оплата только картой. Оформи её в Белом Банке.'); return; }
    if (A.bought(c)) { A.toast('В этот ход ты уже сделал покупку.'); return; }
    if (n.bank[c] < sum) { A.toast('На карте не хватает: нужно ' + A.fmt(sum) + '. Пополни в банке.'); return; }
    n.bank[c] = A.r2(n.bank[c] - cost_(c, sum)); A.setBought(c); cart[c] = {}; sound(988, 0, .1); sound(1319, .1, .25);
    A.renderAll(); drone(c, null, list);
  }
  /* бот тоже заводит карту и платит ею */
  const botFunds = c => N().card[c] ? N().bank[c] : CARD_GIFT;
  function botPay(c, cost) {
    issueCard(c);
    const n = N(), lack = A.r2(cost - n.bank[c]);
    if (lack > 0) { if (G().money[c] < lack) return false; G().money[c] = A.r2(G().money[c] - lack); n.bank[c] = A.r2(n.bank[c] + lack); }
    n.bank[c] = A.r2(n.bank[c] - cost); return true;
  }

  /* ---------- ОСИИФКК: обмен космо коинов и снаряжение ---------- */
  const COSMO = { sachok: 2, locator: 1 };
  const kc = c => (G().ex && G().ex.hold[c].kc) || 0;
  const rate = () => (G().ex && G().ex.kc.p) || 0;
  function cosmoSell(v) {
    if (!allowed(true)) return;
    const c = me(), n = N(), x = v === 'all' ? kc(c) : Math.min(1, kc(c));
    if (!n.card[c]) { A.toast('Деньги приходят на карту. Оформи её в Белом Банке.'); return; }
    if (!(x > 0)) { A.toast('Космо коинов нет. Они покупаются на бирже за осколки.'); return; }
    const sum = A.r2(x * rate()); G().ex.hold[c].kc = A.r2(kc(c) - x); n.bank[c] = A.r2(n.bank[c] + sum);
    sound(880, 0, .1); sound(1320, .1, .2); A.toast('🔮 Обмен: ' + A.fmt(x) + ' КК → ' + A.fmt(sum) + ' монет на карту.'); A.renderAll();
  }
  function cosmoBuy(id) {
    if (!allowed(true)) return;
    const c = me(), price = COSMO[id];
    if (A.count(c, id)) return;
    if (kc(c) < price) { A.toast('Нужно космо коинов: ' + price + '.'); return; }
    G().ex.hold[c].kc = A.r2(kc(c) - price); A.renderAll();
    drone(c, null, [{ f: { id }, n: 1 }], '🚁 Дрон из ОСИИФКК привёз посылку: ' + A.item(id).name + '.');
  }

  /* ---------- VPN: прячет оплату монетами на тёмном маркете, но сам иногда отваливается ---------- */
  const vpnOf = c => N().vpn[c];
  function vpnBuy() {
    if (!allowed(true)) return;
    const c = me(), n = N(), v = vpnOf(c);
    if (v.own) return;
    if (!n.card[c]) { A.toast('Оплата картой. Оформи её в Белом Банке.'); return; }
    if (n.bank[c] < cost_(c, R.vpnPrice)) { A.toast('На карте не хватает: нужно ' + cost_(c, R.vpnPrice) + '.'); return; }
    n.bank[c] = A.r2(n.bank[c] - cost_(c, R.vpnPrice)); v.own = true; sound(880, 0, .1); sound(1175, .1, .2);
    A.toast('🛡 VPN куплен. Не забудь включить.'); A.renderAll();
  }
  function vpnSwitch() {
    if (!allowed(true)) return;
    const c = me(), n = N(), v = vpnOf(c);
    if (!v.own || v.on) return;
    if (n.bank[c] < R.vpnOn) { A.toast('Включение стоит ' + R.vpnOn + ' монету с карты.'); return; }
    n.bank[c] = A.r2(n.bank[c] - cost_(c, R.vpnOn)); v.on = true; sound(660, 0, .08); sound(990, .08, .16); A.renderAll();
  }
  /* ---------- барахолка видеокарт и майнинг-ферма ---------- */
  const GPUS = [
    { id: 'g1', name: 'ЖиФорс GT 210', price: 2, gb: 1, mhz: 590, fans: 1, wear: .9, note: 'Тянет пасьянс. Иногда.' },
    { id: 'g2', name: 'ЖиФорс 750 Ti', price: 4, gb: 2, mhz: 1085, fans: 1, wear: .85, note: 'Стояла у бабушки, только одноклассники.' },
    { id: 'g3', name: 'Радик RX 580', price: 5, gb: 8, mhz: 1340, fans: 2, wear: .55, note: 'НЕ МАЙНИЛА!!! (пахнет гарью)' },
    { id: 'g4', name: 'ЖиФорс 1660', price: 8, gb: 6, mhz: 1785, fans: 2, wear: .8, note: 'Торг уместен, но я не торгуюсь.' },
    { id: 'g5', name: 'ЖиФорс 3070', price: 13, gb: 8, mhz: 1725, fans: 3, wear: .9, note: 'Продаю, потому что жена нашла чек.' },
    { id: 'g6', name: 'ЖиФорс 4090', price: 22, gb: 24, mhz: 2520, fans: 3, wear: .75, note: 'Коробка в подарок. Кабель не в подарок.' }
  ];
  const RIG_SLOTS = 4;
  const gpu = id => GPUS.find(g => g.id === id);
  /* скрытая сила карты: считается из характеристик, игроку не показывается */
  const power = g => (Math.sqrt(g.gb) * g.mhz / 1000 + g.fans * .5) * (.4 + g.wear * .6);
  const farmOf = c => N().farm[c];
  const income = c => farmOf(c).rig && !farmOf(c).broken ? farmOf(c).gpus.reduce((s, id) => s + power(gpu(id)) * R.mineRate, 0) * (1 + A.farmBoost(c)) : 0;
  function gpuBuy(id) {
    if (!allowed(true)) return;
    const c = me(), n = N(), f = farmOf(c), g = gpu(id);
    if (!n.card[c]) { A.toast('Оплата картой. Оформи её в Белом Банке.'); return; }
    if (f.gpus.length >= RIG_SLOTS) { A.toast('Больше ' + RIG_SLOTS + ' карт не поставить: сначала сдай одну.'); return; }
    if (n.bank[c] < cost_(c, g.price)) { A.toast('На карте не хватает: нужно ' + cost_(c, g.price) + '.'); return; }
    n.bank[c] = A.r2(n.bank[c] - cost_(c, g.price)); f.gpus.push(id); sound(988, 0, .1); sound(1319, .1, .25);
    A.toast('📦 ' + g.name + (f.rig ? ' уже крутится в ферме.' : ' куплена. Для фермы нужен корпус (тёмный маркет).')); A.renderAll();
  }
  function gpuSell(i) {
    if (!allowed(true)) return;
    const c = me(), n = N(), f = farmOf(c), g = gpu(f.gpus[i]); if (!g) return;
    f.gpus.splice(i, 1); n.bank[c] = A.r2(n.bank[c] + g.price / 2); A.toast('Сдал ' + g.name + ' за полцены: +' + A.fmt(g.price / 2)); A.renderAll();
  }
  function repair() {
    if (!allowed(true)) return;
    const c = me(), n = N(), f = farmOf(c);
    if (!f.broken) return;
    if (!n.card[c] || n.bank[c] < R.repair) { A.toast('Починка стоит ' + R.repair + ' с карты.'); return; }
    n.bank[c] = A.r2(n.bank[c] - cost_(c, R.repair)); f.broken = false; sound(523, 0, .1); sound(784, .1, .2); A.toast('🔧 Ферма снова крутится.'); A.renderAll();
  }
  /* свет выключили: звонки обрываются, VPN падает, фермы с картами ломаются */
  function powerCut() {
    const n = N();
    for (const c of [1, -1]) { n.vpn[c].on = false; const f = n.farm[c]; if (f.rig && f.gpus.length) f.broken = true; }
    stopPranks(); endCall(); const ph = $('#phone'); if (ph) ph.classList.remove('open');
  }
  /* в конце хода: ферма капает в копилку, целые монеты уходят на карту */
  function mine(c) {
    const n = N(), f = farmOf(c), add = income(c);
    if (!add) return;
    f.buf += add;
    const whole = Math.floor(f.buf + 1e-9);
    if (whole >= 1) { f.buf -= whole; n.bank[c] = A.r2(n.bank[c] + whole); if (c === me()) A.toast('⛏ Ферма намайнила ' + whole + ' на карту.'); }
  }

  /* ---------- сайты ---------- */
  const URLS = { wiki: 'shahpedia.org', bank: 'belybank.com', hack: 'hack-attack.su', onion: 'onion3://market', joke: 'joke.com', food: 'eda-dron.com', cosmos: 'osiifkk.space', vpn: 'nesledi-vpn.net', gpu: 'baraholka-gpu.ru', magic: 'lavka-merlina.net', uni: 'nachalnik.ua', tok: 'tiktak.video' };
  const link = (p, t) => '<a data-go="' + p + '">' + t + '</a>';
  const lot = (c, id, ic, name, note, coins, chess) => '<div class="lot"><span class="ichip">' + ic + '</span><b>' + name + '</b><small>' + note + '</small>' +
    (A.hasImplant(c, id) ? '<i>уже вживлён</i>' : !A.slotFree(c, id) ? '<i>слоты R и T уже заняты</i>' : '<button data-buy="card" data-item="' + id + '">' + coins + ' 💳</button><button data-buy="chess" data-item="' + id + '">' + chess + ' Ческоина</button>') + '</div>';
  const SITES = {
    wiki: () => '<div class="wiki"><h2>Шахпедия</h2><small>Свободная энциклопедия, которую никто не проверял</small>' +
      '<h3>Шахматное королевство</h3><p><b>Шахматы</b> — государство на 64 клетках. Монеты здесь хранят в ' + link('bank', 'Белом Банке') + ', а кое-кто пытается их оттуда достать через сайт ' + link('hack', 'ХакАтак') + '.</p>' +
      '<h3>Популярные статьи</h3><ul><li>' + link('bank', '🏦 Белый Банк — вклады под проценты') + '</li><li>' + link('cosmos', '🔮 ОСИИФКК — всё о космо-кристаллах') + '</li><li>' + link('tok', '🎵 ТикТак — ролики для скучающего короля') + '</li><li>' + link('uni', '🎓 nachalnik.ua — учёба для пешек') + '</li><li>' + link('magic', '🧙 Лавка Мерлина') + '</li><li>' + link('vpn', '🛡 НеСледи VPN') + '</li><li>' + link('gpu', '🖥 Барахолка видеокарт') + '</li><li>' + link('food', '🍗 eda-dron.com — доставка еды') + '</li><li>' + link('joke', '🤡 joke.com — пранки на заказ, официально') + '</li><li>' + link('hack', '💻 ХакАтак — «проверка безопасности» чужих вкладов') + '</li></ul>' +
      '<h3>Факты</h3><ul><li>Конь ходит буквой «Г», потому что так короче к кормушке.</li><li>Голодный король — плохой король.</li></ul></div>',
    bank: () => {
      const c = me(), n = N(), left = R.every - n.turns[c] % R.every;
      if (!n.card[c]) return '<div class="bank"><h2>🏦 Белый Банк</h2><p>Чтобы открыть счёт, нужна карта. Выпускаем бесплатно и сразу.</p><p><b>Акция: ' + CARD_GIFT + ' монет на новой карте!</b></p><div class="row"><button data-card>💳 Оформить карту</button></div></div>';
      return '<div class="bank"><h2>🏦 Белый Банк</h2><div class="pcard"><b>Белый Банк</b><span>•••• ' + (c === 1 ? '1111' : '2222') + '</span></div><p class="bsum">' + A.fmt(n.bank[c]) + ' <span>монет на карте</span></p>' +
        '<p>+' + R.rate + '% на всю сумму каждые ' + R.every + ' твоих ходов. Следующее начисление через ' + left + '.</p>' +
        '<p>В кармане: <b>' + A.fmt(G().money[c]) + '</b></p><h3>Положить</h3><div class="row"><button data-dep="1">1</button><button data-dep="5">5</button><button data-dep="10">10</button><button data-dep="all">Всё</button></div>' +
        '<h3>Снять</h3><div class="row"><button data-wd="1">1</button><button data-wd="5">5</button><button data-wd="10">10</button><button data-wd="all">Всё</button></div>' +
        '<small>Ваши деньги под надёжной защитой. Ну, почти.</small></div>';
    },
    hack: () => {
      const c = me(), n = N(), h = n.hk;
      const tabs = '<div class="htabs"><button data-htab="ping" class="' + (hackTab === 'ping' ? 'on' : '') + '">1 · ЧЕКНУТЬ</button><button data-htab="atk" class="' + (hackTab === 'atk' ? 'on' : '') + '">2 · ВЗЛОМАТЬ</button></div>';
      let body;
      if (hackTab === 'ping') {
        const used = h.pingAt[c] === n.turns[c];
        body = '<p>$ scan: ' + h.list[c].length + ' хостов, один из них — жертва.<br>' + (used ? 'пинг на этот ход потрачен' : 'доступен 1 пинг') + '</p>' +
          h.list[c].map(ip => '<div class="iprow"><button class="ip" data-ping="' + ip + '"' + (used ? ' disabled' : '') + '>' + ip + '</button><span>' + (h.log[c][ip] || '') + '</span><button class="star" data-save="' + ip + '">' + (h.saved[c].includes(ip) ? '★' : '☆') + '</button></div>').join('') +
          '<p class="dim">обычные хосты отвечают мусором. жертва отвечает просто «ping», если не успеет отменить. ☆ — сохранить адрес</p>';
      } else {
        const off = n.cd[c] > 0;
        body = '<p>цена атаки: ' + R.hackCost + ' монеты · добыча: ' + Math.round(R.steal * 100) + '% вклада</p><input id="hkip" placeholder="введи IP жертвы" autocomplete="off" value="' + hackIp + '">' +
          '<div class="saved">' + (h.saved[c].length ? h.saved[c].map(ip => '<button data-use="' + ip + '">★ ' + ip + '</button>').join('') : '<span class="dim">сохранённых адресов нет</span>') + '</div>' +
          '<button data-hack' + (off ? ' disabled' : '') + '>' + (off ? '[ перезарядка: ' + n.cd[c] + ' ]' : '[ ВЗЛОМАТЬ ]') + '</button><p class="dim">неверный адрес — деньги впустую. дальше код, а жертва отбивается</p>';
      }
      return '<div class="hack"><h2>&gt; HACK_ATTACK_</h2>' + tabs + body + '<p class="olink">' + link('onion', 'onion3') + '</p></div>';
    },
    cosmos: () => {
      const c = me(), n = N();
      const goods = Object.entries(COSMO).map(([id, price]) => { const d = A.item(id); return '<div class="jl"><img alt="" src="' + d.icon + '"><span><b>' + d.name + '</b><small>' + d.desc + '</small></span>' +
        (A.count(c, id) ? '<em>есть</em>' : '<button data-cbuy="' + id + '">' + price + ' КК</button>') + '</div>'; }).join('');
      return '<div class="osm"><h2>ОСИИФКК</h2><small>Официальный сайт исследователей и фанатов космо-кристаллов</small>' +
        '<div class="obox"><b>🔁 Обмен космо коинов на деньги</b><p>У тебя: <b>' + A.fmt(kc(c)) + ' КК</b> · курс: 1 КК = <b>' + A.fmt(rate()) + '</b> монет</p>' +
        (n.card[c] ? '<p>На карте: ' + A.fmt(n.bank[c]) + '</p><div class="row"><button data-csell="1">Обменять 1</button><button data-csell="all">Всё</button></div>' : '<p>Нужна карта: оформи в ' + link('bank', 'Белом Банке') + '.</p>') + '</div>' +
        '<h3>✨ Снаряжение искателя</h3>' + goods +
        '<h3>📜 Что известно о кристаллах</h3>' +
        '<p>Первые осколки упали в ночь, когда звезда Ферзя раскололась над доской. С тех пор они приходят только в темноте: небо роняет то, что не смогло удержать.</p>' +
        '<p>Старые пешки уверяют, что кристалл тихо звенит, если рядом никто не врёт. Учёные проверяли и ни разу не услышали звона. Выводы делайте сами.</p>' +
        '<p>Короли, евшие кристаллы, не замечены. Короли, пытавшиеся, ходят к зубному.</p>' +
        '<p>Главная загадка: кто чеканит космо коины и почему на них отпечаток лошадиного копыта. Совет ОСИИФКК обсуждает это с прошлой зимы.</p></div>';
    },
    tok: () => '',
    uni: () => {
      const c = me(), n = N(), E = window.__EDU, st = A.edu(c);
      return '<div class="uni"><h2>🎓 nachalnik.ua</h2><p>Отправь пешку учиться — вернётся с профессией. Чем лучше заведение, тем дольше учёба и сильнее специалист.</p>' +
        '<p>Мест: <b>' + st.count + '/' + E.limit + '</b> · ' + (n.card[c] ? 'на карте <b>' + A.fmt(n.bank[c]) + '</b>' : 'только карта: ' + link('bank', 'Белый Банк')) + '</p>' +
        st.study.map(x => '<div class="stud">📚 учится на: ' + E.profs[x.prof].name + ' · ещё ходов ' + x.left + '</div>').join('') +
        Object.entries(E.schools).map(([sid, s]) => '<div class="school"><b>' + s.ic + ' ' + s.name + '</b><small>' + s.price + ' 💳 · ' + s.turns + ' ходов · уровень ' + s.level + '</small>' +
          Object.entries(E.profs).map(([pid, p]) => '<button data-study="' + sid + ':' + pid + '"><i>' + p.ic + '</i><span><b>' + p.name + '</b><small>' + p.notes[s.level - 1] + '</small></span></button>').join('') + '</div>').join('') + '</div>';
    },
    magic: () => {
      const c = me(), n = N(), m = A.mage(c), M = window.MAGIC_RULES;
      const row = (id, ic, name, note, price, has) => '<div class="ware"><i>' + ic + '</i><span><b>' + name + '</b><small>' + note + '</small></span>' + (has ? '<em>есть</em>' : '<button data-mbuy="' + id + '">' + price + ' 💳</button>') + '</div>';
      return '<div class="merlin"><h2>🧙 Лавка Мерлина</h2><p>Мана: <b>' + m.v + '/' + m.max + '</b> · ' + (n.card[c] ? 'на карте <b>' + A.fmt(n.bank[c]) + '</b>' : 'только карта: ' + link('bank', 'Белый Банк')) + '</p>' +
        '<h4>Заклинания и посохи</h4>' + Object.entries(M.spells).map(([id, s]) => row(id, s.ic, s.name, s.mana + ' маны · ' + s.note, s.price, m.own.includes(id))).join('') +
        '<h4>Для маны</h4>' + Object.entries(M.potions).map(([id, p]) => row(id, p.ic, p.name + (m.pot[id] ? ' (у тебя ' + m.pot[id] + ')' : ''), p.add > 50 ? 'вся мана' : '+' + p.add + ' маны', p.price, false)).join('') +
        row('amulet', '🔮', 'Амулет архимага', '+' + M.amulet.max + ' к запасу и +' + M.amulet.regen + ' за ход, навсегда', M.amulet.price, m.amulet) +
        '<h4>Реакции</h4><small>💧+❄ заморозка и двойной урон · 💧+⚡ разряд по соседним мокрым · 🧊+⚡ раскол (+2) · 🧊+🔥 таяние (двойной урон) · 💧+🔥 пар, без поджога<br>Мокрыми считаются и фигуры в луже или под дождём.</small></div>';
    },
    vpn: () => {
      const c = me(), n = N(), v = vpnOf(c);
      return '<div class="vpn"><h2>🛡 НеСледи VPN</h2><p>Платишь монетами на тёмном маркете, а полиция видит только туман.</p>' +
        (!v.own ? '<div class="vbig off">не куплен</div><button data-vbuy>Купить за ' + R.vpnPrice + ' 💳</button>'
          : '<div class="vbig ' + (v.on ? 'on">ВКЛЮЧЁН' : 'off">ВЫКЛЮЧЕН') + '</div>' + (v.on ? '' : '<button data-von>Включить за ' + R.vpnOn + ' 💳</button>')) +
        (n.card[c] ? '<p>На карте: <b>' + A.fmt(n.bank[c]) + '</b></p>' : '<p>Нужна карта: ' + link('bank', 'Белый Банк') + '.</p>') +
        '<small>Мелким шрифтом: сервис иногда отваливается и никого не предупреждает. Перед покупкой загляни сюда и проверь.</small></div>';
    },
    gpu: () => {
      const c = me(), n = N(), f = farmOf(c), per = income(c);
      const slots = Array.from({ length: RIG_SLOTS }, (_, i) => f.gpus[i] ? '<div class="slotg full"><b>' + gpu(f.gpus[i]).name + '</b><button data-gsell="' + i + '">сдать за ' + A.fmt(gpu(f.gpus[i]).price / 2) + '</button></div>' : '<div class="slotg">пусто</div>').join('');
      return '<div class="gpu"><h2>🖥 Барахолка «Б/У Видюха»</h2>' + (n.card[c] ? '<p>На карте: <b>' + A.fmt(n.bank[c]) + '</b></p>' : '<p>Только карта: ' + link('bank', 'Белый Банк') + '.</p>') +
        '<div class="rig ' + (f.rig && f.gpus.length && !f.broken ? 'run' : '') + '"><b>⛏ Моя ферма</b>' + (f.rig ? '' : '<p>Корпуса нет. Говорят, его продают на ' + link('onion', 'тёмном маркете') + '.</p>') +
        (f.broken ? '<p>⚠ Аварийное отключение: без света всё встало.</p><button class="fix" data-repair>🔧 Починить за ' + R.repair + ' 💳</button>' : '') +
        '<div class="slots">' + slots + '</div>' + (f.rig ? '<p>Капает ~' + per.toFixed(2) + ' за ход · в копилке ' + f.buf.toFixed(2) + '</p>' : '') + '</div>' +
        GPUS.map(g => '<div class="ad"><div class="gimg">' + '<i></i>'.repeat(g.fans) + '</div><span><b>' + g.name + '</b><small>' + g.gb + ' ГБ · ' + g.mhz + ' МГц · вентиляторов: ' + g.fans + ' · состояние ' + Math.round(g.wear * 100) + '%</small><small>«' + g.note + '»</small></span><button data-gbuy="' + g.id + '">' + g.price + ' 💳</button></div>').join('') + '</div>';
    },
    food: () => {
      const c = me(), n = N(), foods = A.foods(), list = cartList(c), sum = cartSum(c);
      if (!foods.length) return '<div class="eda"><h2>🍗 eda-dron</h2><p>Сейчас никто не голоден, доставка закрыта.</p></div>';
      return '<div class="eda"><h2>🍗 eda-dron</h2><p>Дрон с горячей едой. ' + (n.card[c] ? 'На карте: <b>' + A.fmt(n.bank[c]) + '</b>' : 'Оплата только картой: оформи в ' + link('bank', 'Белом Банке') + ' (+' + CARD_GIFT + ' в подарок).') + '</p>' +
        foods.map(f => '<div class="jl"><img alt="" src="' + f.icon + '"><span><b>' + f.name + '</b><small>+' + f.food + ' сытости · ' + A.fmt(f.cost) + ' монет</small></span>' +
          '<div class="qty"><button data-cart="' + f.id + '" data-d="-1">−</button><em>' + (cart[c][f.id] || 0) + '</em><button data-cart="' + f.id + '" data-d="1">+</button></div></div>').join('') +
        '<div class="cart"><b>🛒 Корзина</b>' + (list.length ? list.map(x => '<div>' + x.f.name + ' × ' + x.n + '<span>' + A.fmt(A.r2(x.f.cost * x.n)) + '</span></div>').join('') + '<div class="sum">Итого<span>' + A.fmt(sum) + '</span></div><button data-order>💳 Оплатить картой</button>' : '<div>пусто</div>') + '</div>' +
        '<small>Один заказ за ход, в корзине сколько угодно еды.</small></div>';
    },
    joke: () => {
      const c = me(), n = N();
      return '<div class="joke"><h2>🤡 joke.com</h2><p>Официальный сервис розыгрышей. Друзья будут в восторге (нет).</p>' +
        (n.card[c] ? '<p>На карте: <b>' + A.fmt(n.bank[c]) + '</b></p>' : '<p>Оплата только картой: оформи в ' + link('bank', 'Белом Банке') + '.</p>') +
        Object.entries(PRANKS).map(([id, p]) => '<div class="jl"><i>' + p.ic + '</i><span><b>' + p.name + '</b><small>' + p.note + '</small></span>' +
          (active(-c).some(x => x.id === id) ? '<em>идёт</em>' : '<button data-prank="' + id + '">' + p.price + ' 💳</button>') + '</div>').join('') +
        '<small>Пранк длится ' + PTURNS + ' ходов соперника. Бот от такого начинает путаться в ходах.</small></div>';
    },
    onion: () => {
      const c = me(), cc = (G().ex.hold[c] || {}).cc || 0;
      return '<div class="onion"><h2>🧅 Тёмный маркет</h2><p>Доставка дроном. Вопросов не задаём.</p><div class="lot"><img alt="" src="png/shop/candle.png"><b>Свеча, 1 шт.</b>' +
        '<button data-buy="coins">' + R.candleCoins + ' монета</button><button data-buy="chess">' + R.candleChess + ' Ческоин</button></div>' +
        '<div class="lot"><span class="ichip">⚡</span><b>Имплант «Сандевистан»</b><small>только королю · 3 хода подряд · занимает 4 из 10 ячеек</small>' +
        (A.hasImplant(c, 'sandevistan') ? '<i>уже вживлён</i>' : !A.slotFree(c, 'sandevistan') ? '<i>слоты R и T уже заняты</i>' : '<button data-buy="card" data-item="sandevistan">' + R.implantCoins + ' 💳</button><button data-buy="chess" data-item="sandevistan">' + R.implantChess + ' Ческоина</button>') + '</div><div class="lot"><span class="ichip">🦎</span><b>Имплант «Аксолотль»</b><small>пассивный · взятие королём сбрасывает перезарядки · занимает 3 ячейки</small>' +
        (A.hasImplant(c, 'axolotl') ? '<i>уже вживлён</i>' : '<button data-buy="card" data-item="axolotl">' + R.axoCoins + ' 💳</button><button data-buy="chess" data-item="axolotl">' + R.axoChess + ' Ческоина</button>') + '</div><div class="lot"><span class="ichip">👻</span><b>Имплант «Оптическая маскировка»</b><small>активный · враг 5 ходов не видит короля · занимает 4 ячейки</small>' +
        (A.hasImplant(c, 'camo') ? '<i>уже вживлён</i>' : !A.slotFree(c, 'camo') ? '<i>слоты R и T уже заняты</i>' : '<button data-buy="card" data-item="camo">' + R.camoCoins + ' 💳</button><button data-buy="chess" data-item="camo">' + R.camoChess + ' Ческоина</button>') + '</div>' +
        lot(c, 'deck', '💻', 'Имплант «Кибердек»', 'активный · фигура врага не ходит 2 хода · 3 ячейки', R.deckCoins, R.deckChess) +
        lot(c, 'accel', '💉', 'Имплант «Акселератор»', 'кнопка Y · укол: −2 ячейки, но психоз раньше на 1', R.accelCoins, R.accelChess) +
        '<div class="lot"><span class="ichip">🗄</span><b>Корпус майнинг-фермы</b><small>на 4 видеокарты (карты продаются на барахолке)</small>' + (farmOf(c).rig ? '<i>уже стоит</i>' : '<button data-buy="coins" data-item="rig">' + R.rigCoins + ' монет</button><button data-buy="chess" data-item="rig">' + R.rigChess + ' Ческоина</button>') + '</div>' + '<p>Твои Ческоины: <b>' + cc + '</b> (покупаются на бирже)</p><p class="fine">обычные монеты полиция умеет отслеживать</p></div>';
    }
  };
  function go(p, back) {
    if (!back && p !== page) hist.push(page);
    page = p; render(); const v = $('#pview'); if (v) v.scrollTop = 0;
  }
  function render() {
    const ph = $('#phone'); if (!ph || !A) return;
    const show = on(); $('#netBtn').classList.toggle('hidden', !show);
    syncPranks();
    $('#netBtn').classList.toggle('dead', dark());
    if (!show || dark()) { ph.classList.remove('open'); return; }
    if (!ph.classList.contains('open')) return;
    if (page === 'tok') {                                 // ленту не перерисовываем, иначе ролик начинается заново
      $('#purl').textContent = URLS.tok; const v = $('#pview'); v.className = 'p-tok';
      if (!TikTok.running()) TikTok.mount(v, () => { if (on() && !dark()) A.watch(); });
      return;
    }
    TikTok.stop();
    $('#purl').textContent = URLS[page]; $('#pview').innerHTML = (A.disc(me()) && /gpu|vpn|onion|magic|food|uni/.test(page) ? '<div class="discb">🧮 Экономист: спишется на ' + Math.round(A.disc(me()) * 100) + '% меньше</div>' : '') + SITES[page](); $('#pview').className = 'p-' + page;
  }
  function allowed(spending) {
    if (!A.myTurn()) { A.toast('Интернет работает только в твой ход.'); return false; }
    if (spending && A.blocked(me())) { A.toast('🔒 Диагностика платежей: платить сейчас нельзя.'); return false; }
    return true;
  }
  function bankMove(v, dir) {
    if (!allowed(dir > 0)) return;
    if (!N().card[me()]) return;
    const c = me(), n = N(), from = dir > 0 ? G().money[c] : n.bank[c], x = v === 'all' ? from : +v;
    if (x <= 0 || x > from) { A.toast(dir > 0 ? 'Столько монет нет.' : 'На вкладе столько нет.'); return; }
    G().money[c] = A.r2(G().money[c] - dir * x); n.bank[c] = A.r2(n.bank[c] + dir * x);
    sound(880, 0, .12); sound(1320, .1, .18); A.renderAll();
  }

  /* ---------- IP-адреса и пинги ---------- */
  let hackTab = 'ping', hackIp = '';
  const octet = () => 2 + Math.floor(Math.random() * 252);
  const newIp = () => [octet(), octet(), octet(), octet()].join('.');
  function mkHk() {
    const ip = { 1: newIp(), '-1': newIp() }, list = {};
    for (const c of [1, -1]) { const l = Array.from({ length: 7 }, newIp); l.splice(Math.floor(Math.random() * 8), 0, ip[-c]); list[c] = l; }
    return { ip, list, log: { 1: {}, '-1': {} }, saved: { 1: [], '-1': [] }, pingAt: { 1: -1, '-1': -1 }, botKnows: false, wait: null };
  }
  const junk = () => { const a = 'ыщлвжафпйцу'; return Array.from({ length: 6 + Math.floor(Math.random() * 7) }, () => a[Math.floor(Math.random() * a.length)]).join(''); };
  /* маленькое окошко у жертвы: 3 секунды на «Отменить» */
  function pingWindow(done) {
    closePing();
    const e = document.createElement('div'); e.id = 'pingwin';
    e.innerHTML = '<span>📶 Входящий пинг · <b>3</b></span><button>Отменить</button>';
    e.style.left = (10 + Math.random() * 50) + '%'; e.style.top = (15 + Math.random() * 60) + '%';
    document.body.appendChild(e); sound(1500, 0, .05, 'square', .06);
    const id = G().id; let left = 3;
    const end = cancelled => { if (!e.isConnected) return; closePing(); if (G() && G().id === id && !G().over) done(cancelled); };
    const t = setInterval(() => { if (!e.isConnected) return clearInterval(t); if (--left <= 0) { clearInterval(t); end(false); } else e.querySelector('b').textContent = left; }, 1000);
    e.querySelector('button').onclick = () => { clearInterval(t); end(true); };
  }
  function closePing() { const e = $('#pingwin'); if (e) e.remove(); }
  function ping(ip) {
    if (!allowed(false)) return;
    const c = me(), n = N(), h = n.hk, id = G().id;
    if (h.pingAt[c] === n.turns[c]) { A.toast('Один пинг за ход.'); return; }
    h.pingAt[c] = n.turns[c]; h.log[c][ip] = '…'; sound(900, 0, .06, 'square', .05);
    const reply = txt => { if (!G() || G().id !== id) return; N().hk.log[c][ip] = txt; if (txt === 'ping') sound(1200, 0, .2); render(); };
    if (ip !== h.ip[-c]) later(() => reply(junk()), 1200);
    else if (G().online) { h.log[c][ip] = 'ждём ответа…'; A.send({ k: 'ping', from: c, ip }); }
    else if (G().hot) { h.wait = { from: c, ip }; h.log[c][ip] = 'ждём ответа…'; }          // вдвоём: окошко увидит соперник в свой ход
    else later(() => reply(Math.random() < .4 ? junk() : 'ping'), 3200);                      // бот успевает отменить в 40% случаев
    render();
  }
  function toggleSave(ip) { const s = N().hk.saved[me()], i = s.indexOf(ip); if (i < 0) s.push(ip); else s.splice(i, 1); A.renderAll(); }

  /* ---------- окна поверх всего: взлом и защита ---------- */
  function overlay(cls, html) {
    closeOverlay(); const o = document.createElement('div'); o.id = 'nover'; o.className = cls; o.innerHTML = '<div>' + html + '</div>'; document.body.appendChild(o); return o;
  }
  function closeOverlay() { const o = $('#nover'); if (o) o.remove(); }
  function hackGame() {
    const c = me(), n = N();
    if (!allowed(true)) return;
    if (n.cd[c] > 0) return;
    const ip = hackIp.trim();
    if (!ip) { A.toast('Впиши IP-адрес.'); return; }
    if (!n.card[c]) { A.toast('Добычу некуда вывести: сначала оформи карту в банке.'); return; }
    if (G().money[c] < R.hackCost) { A.toast('Атака стоит ' + R.hackCost + ' монеты.'); return; }
    if (ip !== n.hk.ip[-c]) { G().money[c] = A.r2(G().money[c] - R.hackCost); n.cd[c] = 2; A.toast('❌ За этим адресом нет твоей жертвы. Деньги ушли в никуда.'); A.renderAll(); return; }
    if (n.bank[-c] < 1) { A.toast('Адрес верный, но на вкладе жертвы пусто.'); return; }
    G().money[c] = A.r2(G().money[c] - R.hackCost); n.cd[c] = R.hackCd; A.renderAll();
    const id = G().id, code = Array.from({ length: 4 }, () => Math.floor(Math.random() * 10)).join('');
    const o = overlay('hk', '<h3>&gt; перехват кода…</h3><p class="code">' + code + '</p>');
    sound(1200, 0, .08, 'square'); sound(900, .12, .08, 'square');
    later(() => {
      if (!G() || G().id !== id || !o.isConnected) return;
      let typed = '';
      o.firstChild.innerHTML = '<h3>&gt; введи код</h3><p class="code">____</p><div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(k => '<button data-k="' + k + '">' + k + '</button>').join('') + '</div>';
      o.onclick = e => {
        const k = e.target.dataset.k; if (k == null) return;
        typed += k; sound(600 + 60 * k, 0, .07, 'square');
        o.querySelector('.code').textContent = (typed + '____').slice(0, 4);
        if (typed.length < 4) return;
        o.onclick = null; closeOverlay();
        if (typed !== code) { A.toast('❌ Неверный код. Атака сорвалась.'); render(); return; }
        attack(c);
      };
    }, 2200);
  }
  /* атака дошла до банка: защитник отбивается */
  function attack(from) {
    const to = -from;
    if (G().online && to !== me()) { A.toast('📡 Атака отправлена, соперник отбивается…'); A.send({ k: 'hack', from }); }
    else if (!two() && to !== me()) {                    // защищается бот
      A.toast('📡 Атака отправлена…');
      const id = G().id; later(() => { if (G() && G().id === id && !G().over) finish(from, Math.random() < R.botBlock); }, 1500);
    } else defend(from);
  }
  function defend(from) {
    const to = -from, id = G().id;
    const o = overlay('alarm', '<h2>🚨 ВЗЛОМ!</h2><p>Атакуют вклад ' + who(to) + '.' + (G().hot ? '<br>Передай устройство защитнику.' : '') + '</p><p>Поймай 6 вирусов за 7 секунд.</p><button data-start>ОТБИВАТЬСЯ</button>');
    for (let i = 0; i < 3; i++) { sound(880, i * .4, .2, 'sawtooth'); sound(660, i * .4 + .2, .2, 'sawtooth'); }
    o.querySelector('[data-start]').onclick = () => {
      if (!G() || G().id !== id) return closeOverlay();
      let got = 0, done = false, t0 = Pause.date();
      o.firstChild.innerHTML = '<h3>Поймано: <b>0</b>/6 · <i>7</i> с</h3><div class="grid">' + '<button></button>'.repeat(9) + '</div>';
      const cells = [...o.querySelectorAll('.grid button')];
      let cur = -1;
      const put = () => { let i; do { i = Math.floor(Math.random() * 9); } while (i === cur); cells.forEach(x => (x.textContent = '')); cur = i; cells[i].textContent = '🦠'; };
      const end = ok => { if (done) return; done = true; clearInterval(tick); closeOverlay(); if (!G() || G().id !== id || G().over) return;
        if (G().online && from !== me()) { A.send({ k: 'hackres', from, ok }); A.toast(ok ? '🛡 Атака отбита!' : '💸 Тебя взломали.'); } else finish(from, ok); };
      const tick = setInterval(() => {
        if (!o.isConnected || !G() || G().id !== id) { clearInterval(tick); return; }
        const left = 7 - (Pause.date() - t0) / 1000; o.querySelector('i').textContent = Math.max(0, Math.ceil(left));
        if (left <= 0) end(false);
      }, 100);
      cells.forEach((b, i) => (b.onpointerdown = () => {
        if (i !== cur) return;
        got++; sound(500 + got * 120, 0, .1, 'square'); o.querySelector('h3 b').textContent = got;
        if (got >= 6) end(true); else put();
      }));
      put();
    };
  }
  function finish(from, blocked) {
    const to = -from, n = N();
    if (blocked) { A.toast('🛡 Атака отбита! Вклад цел.'); sound(523, 0, .15); sound(784, .15, .3); }
    else {
      const loot = A.r2(n.bank[to] * R.steal); n.bank[to] = A.r2(n.bank[to] - loot); n.bank[from] = A.r2(n.bank[from] + loot);
      A.toast('💸 Взлом удался: ' + A.fmt(loot) + ' монет перетекли на вклад ' + who(from) + '.'); sound(200, 0, .5, 'sawtooth', .2);
    }
    A.renderAll();
  }

  /* ---------- тёмный маркет: дрон и полиция ---------- */
  function buy(pay, item) {
    if (!allowed(true)) return;
    const c = me(), hold = G().ex.hold[c];
    if (item === 'rig' && farmOf(c).rig) return;
    const cost = item === 'rig' ? [R.rigCoins, R.rigChess] : item === 'deck' ? [R.deckCoins, R.deckChess] : item === 'accel' ? [R.accelCoins, R.accelChess] : item === 'camo' ? [R.camoCoins, R.camoChess] : item === 'axolotl' ? [R.axoCoins, R.axoChess] : item ? [R.implantCoins, R.implantChess] : [R.candleCoins, R.candleChess];
    if (item && item !== 'rig' && (A.hasImplant(c, item) || !A.slotFree(c, item))) return;
    if (pay === 'chess') {
      const price = cost[1];
      if (!(hold.cc >= price)) { A.toast('Не хватает Ческоинов: нужно ' + price + '. Купи на бирже.'); return; }
      hold.cc -= price; A.renderAll(); drone(c, item);
    } else if (pay === 'card') {
      const price = cost_(c, cost[0]), n = N();
      if (!n.card[c]) { A.toast('Нужна карта. Оформи в Белом Банке.'); return; }
      if (n.bank[c] < price) { A.toast('На карте не хватает: нужно ' + price + '.'); return; }
      n.bank[c] = A.r2(n.bank[c] - price);
      if (vpnOf(c).on) { A.renderAll(); drone(c, item); } else police(c);      // карту без VPN отслеживают
    } else {
      const price = cost[0];
      if (G().money[c] < price) { A.toast('Не хватает монет.'); return; }
      G().money[c] = A.r2(G().money[c] - price);
      if (vpnOf(c).on) { A.renderAll(); drone(c, item); } else police(c);      // VPN включён — оплату не видно
    }
  }
  function drone(c, item, food, msg) {
    const id = G().id;
    $('#phone').classList.remove('open');
    const d = document.createElement('div'); d.className = 'drone'; d.innerHTML = '<span class="rot">✚</span><span class="rot r2">✚</span><b></b><i>📦</i>'; document.body.appendChild(d);
    const b = $('#board').getBoundingClientRect(), x = b.left + b.width / 2 - 40, y = b.top + b.height / 2 - 40;
    d.animate([{ transform: `translate(${innerWidth}px,-100px)` }, { transform: `translate(${x}px,${y}px)`, offset: .45 }, { transform: `translate(${x}px,${y}px)`, offset: .65 }, { transform: `translate(-140px,-140px)` }], { duration: 3600, easing: 'ease-in-out', fill: 'forwards' });
    for (let i = 0; i < 70; i++) sound(i % 2 ? 190 : 230, i * .05, .06, 'sawtooth', .05);
    later(() => { d.querySelector('i').style.visibility = 'hidden'; if (G() && G().id === id && !G().over) { if (item === 'rig') { farmOf(c).rig = true; A.toast('🚁 Дрон привёз корпус. Карты к нему — на барахолке.'); } else if (food) { for (const x of food) A.give(c, x.f.id, x.n); A.toast(msg || '🚁 Дрон привёз еду. Нажми на неё в инвентаре, чтобы накормить короля.'); } else if (item) { A.implant(c, item); A.toast('🦾 Дрон привёз имплант, король уже с ним.' + (item === 'accel' ? ' Кнопка Y.' : item !== 'axolotl' ? ' Кнопка R/T.' : '')); } else { A.give(c, 'candle', 1); A.toast('🚁 Дрон привёз свечу.'); } A.renderAll(); } }, 2100);
    later(() => d.remove(), 3700);
  }
  /* арест: приближение к королю → бобик с мигалками → две пешки пинают короля друг другу → красно-синее сообщение */
  const VAN = '<svg viewBox="0 0 200 120" aria-hidden="true"><rect class="l1" x="62" y="4" width="28" height="13" rx="5"/><rect class="l2" x="92" y="4" width="28" height="13" rx="5"/>' +
    '<path d="M14 92V30q0-14 14-14h100q10 0 16 9l18 27 24 6q8 2 8 11v23z" fill="#3d5a3a" stroke="#111" stroke-width="4"/>' +
    '<path d="M24 28h34v26H24zM68 28h34v26H68zM112 28h18l18 26h-36z" fill="#bfe3ff" stroke="#111" stroke-width="3"/>' +
    '<rect x="14" y="62" width="180" height="14" fill="#1d4ed8"/><text x="84" y="73" font-size="12" font-weight="900" fill="#fff" text-anchor="middle" font-family="sans-serif">ПОЛИЦИЯ</text>' +
    '<g fill="#222" stroke="#999" stroke-width="7"><circle cx="50" cy="96" r="17"/><circle cx="158" cy="96" r="17"/></g></svg>';
  const siren = sec => { for (let i = 0, t = 0; t < sec; i++, t += .38) sound(i % 2 ? 950 : 650, t, .36, 'square', .07); };
  const thud = () => { sound(95, 0, .22, 'sine', .7); sound(55, 0, .28, 'triangle', .6); sound(170, 0, .05, 'square', .25); };
  function police(c) {
    const id = G().id, alive = () => G() && G().id === id && !G().over;
    $('#phone').classList.remove('open');
    A.lock(true);
    const sq = G().state.board.indexOf(6 * c), cell = sq >= 0 ? A.cell(sq) : null, board = $('#board');
    if (cell && board.animate) {                          // камера наезжает на короля
      const bb = board.getBoundingClientRect(), k = cell.getBoundingClientRect();
      board.scrollIntoView({ block: 'nearest' });
      board.style.transformOrigin = (k.left + k.width / 2 - bb.left) + 'px ' + (k.top + k.height / 2 - bb.top) + 'px';
      zoom = board.animate([{ transform: 'scale(1)' }, { transform: 'scale(3.2)' }], { duration: 1200, easing: 'ease-in', fill: 'forwards' });
    }
    later(() => { if (alive()) scene(c, alive); }, 1250);
  }
  function scene(c, alive) {
    const cop = side => '<div class="arcop ' + side + '"><img alt="" src="' + A.img(1) + '"><span></span></div>';
    const o = overlay('arrest', '<div class="arst"><img class="arking" alt="" src="' + A.img(6 * c) + '">' + cop('cl') + cop('cr') + '<div class="arvan">' + VAN + '</div><b class="arbam">БАМ!</b></div>');
    const king = o.querySelector('.arking'), van = o.querySelector('.arvan'), cl = o.querySelector('.cl'), cr = o.querySelector('.cr'), bam = o.querySelector('.arbam');
    const move = (el, frames, ms) => el.animate(frames, { duration: ms, easing: 'ease-out', fill: 'forwards' });
    siren(2.4);
    move(van, [{ transform: 'translateX(170%)' }, { transform: 'translateX(0)' }], 1100);
    later(() => {                                         // пешки выходят из машины и встают по бокам
      move(cl, [{ left: '62%', opacity: 0 }, { left: '12%', opacity: 1 }], 800);
      move(cr, [{ left: '62%', opacity: 0 }, { left: '68%', opacity: 1 }], 600);
    }, 1200);
    const KICKS = 8;
    for (let i = 0; i < KICKS; i++) {
      const toRight = i % 2 === 0;
      later(() => {                                       // замах, удар — и король летит к напарнику
        move(toRight ? cl : cr, [{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(' + (toRight ? 45 : -45) + '%) rotate(' + (toRight ? 22 : -22) + 'deg)', offset: .4 }, { transform: 'translateX(0) rotate(0)' }], 330);
        later(() => {
          thud(); shake(o.firstChild);
          bam.style.left = (toRight ? 24 : 58) + '%'; move(bam, [{ opacity: 1, scale: .6 }, { opacity: 1, scale: 1.25, offset: .5 }, { opacity: 0, scale: 1 }], 320);
          const from = i === 0 ? '40%' : toRight ? '28%' : '52%', to = toRight ? '52%' : '28%';
          move(king, [{ left: from, bottom: '8%', rotate: '0deg' }, { left: '40%', bottom: '30%', offset: .5 }, { left: to, bottom: '8%', rotate: (toRight ? 360 : -360) + 'deg' }], 420);
        }, 130);
      }, 2300 + i * 620);
    }
    later(() => { if (alive()) verdict(c, alive); }, 2300 + KICKS * 620 + 300);
  }
  const shake = el => el.animate([{ translate: '0 0' }, { translate: '-7px 3px' }, { translate: '6px -2px' }, { translate: '0 0' }], { duration: 180 });
  function verdict(c, alive) {
    overlay('police', '<h2>🚓 ВЫ ЗАДЕРЖАНЫ!</h2><p>Платёж отследили.<br>' + (G().hot ? (c === 1 ? 'Белый король' : 'Чёрный король') : c === me() ? 'Твой король' : 'Король соперника') + ' под арестом, партия проиграна.</p>');
    siren(3);
    later(() => { closeOverlay(); unzoom(); if (alive()) { A.lock(false); A.lose(c); } }, 3400);
  }
  function unzoom() { if (zoom) { zoom.cancel(); zoom = null; } }

  /* вызывается один раз за каждый сделанный ход */
  function step(mover) {
    if (!R.enabled) return;
    const n = N();
    n.pr[mover] = active(mover).map(x => ({ id: x.id, left: x.left - 1 })).filter(x => x.left > 0);
    mine(mover);
    const v = n.vpn[mover]; if (v.on && Math.random() < R.vpnDrop) v.on = false;      // отваливается молча
    if (n.cd[mover] > 0) n.cd[mover]--;
    if (++n.turns[mover] % R.every === 0 && n.bank[mover] > 0) {
      const add = A.r2(n.bank[mover] * R.rate / 100); n.bank[mover] = A.r2(n.bank[mover] + add);
      if (mover === me()) A.toast('🏦 Банк начислил +' + A.fmt(add));
    }
    const w = n.hk.wait;
    if (G().hot && w && w.from === mover) {
      n.hk.wait = null; const id_ = G().id;
      later(() => { if (G() && G().id === id_ && !G().over) pingWindow(cancelled => { N().hk.log[w.from][w.ip] = cancelled ? junk() : 'ping'; }); }, 900);
    }
    if (two() || mover === me()) return;
    if (n.turns[mover] >= 2 && issueCard(mover)) A.toast('🏦 Бот оформил банковскую карту.');
    /* бот: копит во вкладе и иногда атакует твой */
    if (G().money[mover] >= 9 && Math.random() < .3) { G().money[mover] = A.r2(G().money[mover] - 5); n.bank[mover] = A.r2(n.bank[mover] + 5); n.card[mover] = true; }
    const id = G().id;
    if (!dark() && !n.hk.botKnows && n.bank[-mover] >= 5 && Math.random() < .2)
      later(() => { if (G() && G().id === id && !G().over) pingWindow(cancelled => { if (!cancelled) { N().hk.botKnows = true; A.toast('⚠ Твой ответ ушёл: соперник узнал твой IP!'); } else A.toast('🛡 Пинг отменён.'); }); }, 900);
    if (!dark() && n.hk.botKnows && n.bank[-mover] >= 5 && !n.cd[mover] && G().money[mover] >= R.hackCost && Math.random() < R.botAttack) {
      G().money[mover] = A.r2(G().money[mover] - R.hackCost); n.cd[mover] = R.hackCd; n.card[mover] = true;
      later(() => { if (G() && G().id === id && !G().over) defend(mover); }, 900);
    }
  }
  function reset() {
    cart = { 1: {}, '-1': {} }; for (const t of timers) clearTimeout(t); timers = []; stopPranks(); endCall(); closePing(); if (window.TikTok) TikTok.stop(); hackTab = 'ping'; hackIp = ''; for (const e of document.querySelectorAll('.missed')) e.remove(); closeOverlay(); unzoom(); hist = []; page = 'wiki';
    for (const e of document.querySelectorAll('.drone')) e.remove();
    const ph = $('#phone'); if (ph) ph.classList.remove('open');
  }
  function init(api) {
    A = api;
    $('#netBtn').onclick = () => { if (dark()) { A.toast('🔌 Света нет — телефон не работает.'); return; } if (window.Roulette) Roulette.audio(); $('#rpanel').classList.remove('open'); $('#phone').classList.toggle('open'); render(); };
    $('#pview').addEventListener('input', e => { if (e.target.id === 'hkip') hackIp = e.target.value; });
    $('#pclose').onclick = () => $('#phone').classList.remove('open');
    $('#pback').onclick = () => go(hist.pop() || 'wiki', true);
    $('#phome').onclick = () => go('wiki');
    $('#psearch').onsubmit = e => {
      e.preventDefault(); const q = $('#pq').value.toLowerCase(); $('#pq').value = '';
      go(/банк|bank/.test(q) ? 'bank' : /хак|взлом|злам|hack/.test(q) ? 'hack' : /пранк|шутк|joke/.test(q) ? 'joke' : /еда|еду|їж|харч|food|eda|пицц|піц|достав|deliver/.test(q) ? 'food' : /осиифкк|космо|крист|osiifkk|сачок|локатор/.test(q) ? 'cosmos' : /тикт|тик ток|видос|ролик|видео с|tik/.test(q) ? 'tok' : /учеб|учёб|навчан|універ|универ|uni|study|оксфорд|гарвард|пту|начальник|nachalnik|професс/.test(q) ? 'uni' : /маг|чар|волшеб|мерлин|мерлін|посох|мана|зель|зілл|magic|potion|staff/.test(q) ? 'magic' : /впн|vpn/.test(q) ? 'vpn' : /видюх|видео|майн|ферм|gpu|барах/.test(q) ? 'gpu' : 'wiki');
    };
    $('#pview').onclick = e => {
      const t = e.target.closest('[data-go],[data-dep],[data-wd],[data-hack],[data-buy],[data-card],[data-prank],[data-cart],[data-order],[data-csell],[data-cbuy],[data-vbuy],[data-von],[data-gbuy],[data-gsell],[data-mbuy],[data-repair],[data-htab],[data-ping],[data-save],[data-use],[data-study]'); if (!t || !on() || dark()) return;
      const d = t.dataset;
      if ('card' in d) { if (!allowed(false)) return; if (issueCard(me())) { sound(880, 0, .1); sound(1175, .1, .2); A.toast('💳 Карта оформлена. Подарок: ' + CARD_GIFT + ' монет.'); A.renderAll(); } }
      else if ('vbuy' in d) vpnBuy();
      else if ('von' in d) vpnSwitch();
      else if (d.gbuy) gpuBuy(d.gbuy);
      else if (d.gsell) gpuSell(+d.gsell);
      else if ('repair' in d) repair();
      else if (d.htab) { hackTab = d.htab; render(); }
      else if (d.ping) ping(d.ping);
      else if (d.save) toggleSave(d.save);
      else if (d.use) { hackIp = d.use; render(); }
      else if (d.study) { if (!allowed(true)) return; const [s_, p_] = d.study.split(':'); $('#phone').classList.remove('open'); if (!A.studyPick(s_, p_)) { $('#phone').classList.add('open'); render(); } }
      else if (d.mbuy) { if (allowed(true)) A.magicBuy(me(), d.mbuy); }
      else if (d.csell) cosmoSell(d.csell);
      else if (d.cbuy) cosmoBuy(d.cbuy);
      else if (d.cart) cartAdd(d.cart, +d.d);
      else if ('order' in d) orderFood();
      else if (d.prank) order(d.prank);
      else if (d.go) go(d.go); else if (d.dep) bankMove(d.dep, 1); else if (d.wd) bankMove(d.wd, -1); else if ('hack' in d) hackGame(); else buy(d.buy, d.item);
    };
  }
  /* сообщения от телефона соперника */
  function remote(d) {
    if (!on()) return;
    if (d.k === 'ping') pingWindow(cancelled => A.send({ k: 'pong', from: d.from, ip: d.ip, cancelled }));
    else if (d.k === 'pong') { N().hk.log[d.from][d.ip] = d.cancelled ? junk() : 'ping'; render(); }
    else if (d.k === 'hack') defend(d.from);
    else if (d.k === 'hackres') finish(d.from, d.ok);
  }
  return { init, remote, powerCut, step, render, reset, distracted, botPay, botFunds };
})();
