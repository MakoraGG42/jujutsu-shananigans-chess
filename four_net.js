/* =====================================================================
   ИНТЕРНЕТ в режиме «на четверых»: телефон с порядочностью, банком
   (карта и кредит), чатиком, ТикТаком и joke.com. Всё состояние лежит в
   S.web, поэтому по сети синхронизируется вместе с партией.
   ===================================================================== */
window.FourNet = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, clearInterval = Pause.clearInterval || window.clearInterval.bind(window);
  const R = {
    start: 10000, max: 10000, swear: 800, kill: 300, late: 2000, stillLate: 300, calm: 50,   // порядочность
    good: 7000, great: 9000, term: 8,                                                       // кредит: порог и срок в своих ходах
    loans: [{ get: 10, back: 13, need: 7000 }, { get: 20, back: 25, need: 9000 }],
    pturns: 3, satPrice: 5, satTurns: 3, pay: 2,                                             // спутник, зарплата за подработку
    bookTurns: 5, shift: 3,                                                                   // трудовая книжка и смены
    every: 5, bonus: 2                                                                         // раз в 5 своих ходов: пособие или низкий приоритет
  };
  const FOOD = [{ name: 'Бургер', ic: '🍔', price: 3, food: 6 }, { name: 'Королевский пир', ic: '🍗', price: 6, food: 99 }];
  const PRANKS = {
    zum:   { name: 'Звонки в «Зум-Зум»', ic: '📹', price: 2, note: 'настоящие видеозвонки: взял трубку — слушай до конца' },
    vib:   { name: 'Атака через «Вайбир»', ic: '🌷', price: 1, note: 'звонки и открытки от тёти Любы' },
    tg:    { name: 'Чат в «Тележке»', ic: '✈️', price: 2, note: 'беседа, где все пишут одновременно' },
    pizza: { name: 'Курьер с пиццей', ic: '🍕', price: 3, note: 'звонит в дверь и не уходит' }
  };
  const BOT_LINES = ['кто съел мою пешку', 'ребята, давайте жить дружно', 'я не бот, честно', 'гг будет скоро', 'у меня лаги', 'красивый ход был', 'кто-нибудь видел мои мины?', 'пойду посмотрю тиктоки'];
  const URLS = { home: 'gorod.net', rep: 'poryadochnost.gov', bank: 'belybank.com', chat: 'chatik.su', work: 'podrabotka.ru', food: 'eda-dron.com', sat: 'dron-svet.ru', tok: 'tiktak.tv', joke: 'joke.com', live: 'tvichok.tv', dunat: 'dunat.me' };

  /* маты: сравниваем начало каждого слова, чтобы «корабль» и «оскорблять» не считались */
  const BAD = new RegExp('^(' + [
    '(на|по|о|а|за|от|у|до|пере|вы|съ|разъ|отъ|въ|подъ)?ху[йеяюиё]', '[а-яіїєґ]{0,6}пизд', '[а-яіїєґ]{0,6}[пз]ізд',
    '(за|на|у|вы|отъ|от|по|про|разъ|съ|въ|объ|подъ|долбо|до|пере)?[её]б(а|о|у|л|н|ы|т|и|$)', '(з|від|по|на|ви)?їб', 'бля([дт]ь?|х)?', 'сук(а|и|у|ой|ин)?$', 'суч(к|ар|ьи)',
    'муда[кчц]', 'мудил', 'гандон', 'гондон', 'залуп', 'п[иі]д[оа]р', 'пид[рл]', 'шлюх', 'дроч', 'ублюд', 'курв',
    'fuck', 'motherf', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick'
  ].join('|') + ')', 'i');
  const WORD = /[A-Za-zА-Яа-яЁёІіЇїЄєҐґ]+/g;
  const censor = text => {
    let n = 0;
    const out = text.replace(WORD, w => { if (!BAD.test(w.replace(/ё/gi, 'е'))) return w; n++; return w[0] + '*'.repeat(w.length - 1); });
    return { out, n };
  };

  let A = null, el = null, page = 'home', sig = '', pTimer = null, ringer = null, call = null, pKind = 0;
  const G = () => A && A.state();
  const web = () => {
    const S = G();
    if (!S.web) S.web = { sc: [R.start, R.start, R.start, R.start], card: [0, 0, 0, 0], bank: [0, 0, 0, 0], loan: [null, null, null, null], chat: [], pr: [[], [], [], []] };
    S.web.sat = S.web.sat || [0, 0, 0, 0]; S.web.book = S.web.book || [0, 0, 0, 0]; S.web.next = S.web.next || [0, 0, 0, 0];
    return S.web;
  };
  const me = () => G().human;
  const score = o => web().sc[o];
  const rank = v => v >= R.great ? 'отличная' : v >= R.good ? 'хорошая' : v >= 4000 ? 'так себе' : 'ужасная';
  const lower = (o, n) => {
    const w = web(); w.sc[o] = Math.max(0, w.sc[o] - n);
    if (w.sc[o] <= R.good && w.book[o]) {                     // плохая порядочность: трудовую забирают
      w.book[o] = 0; A.say('📕 ' + A.SIDE[o].name + ': трудовую книжку забрали');
      if (o === me()) A.toast('📕 Трудовую книжку забрали');
    }
  };
  const active = o => (web().pr[o] || []).filter(x => x.left > 0);
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- то, что сообщает сама игра ---------- */
  function killed(by) { if (by != null) { lower(by, R.kill); hype(by, 10); } }
  const reward = (o, n) => { const w = web(); w.sc[o] = Math.min(R.max, w.sc[o] + n); };
  const cardMoney = o => web().bank[o];
  function moveCard(a, b, n) { const w = web(); w.bank[a] -= n; w.bank[b] += n; w.card[b] = 1; }
  const sat = o => !!(G() && G().web && G().web.sat && G().web.sat[o] > 0);
  function died(o) { const w = web(); if (w.loan[o]) { collect(o); w.loan[o] = null; } w.pr[o] = []; w.sat[o] = 0; if (w.live) w.live[o].on = 0; if (G().checks) G().checks[o] = null; }   // долги вычитаются из наследства
  /* забрать долг: сначала с карты, потом монетами */
  function collect(o) {
    const w = web(), S = G(), l = w.loan[o];
    const c = Math.min(l.owe, w.bank[o]); w.bank[o] -= c; l.owe -= c;
    const m = Math.min(l.owe, S.money[o]); S.money[o] -= m; l.owe -= m;
    if (l.owe <= 0) w.loan[o] = null;
    return c + m;
  }
  function seize(o) {                                          // все деньги разом, остаток долга остаётся
    const w = web(), S = G(), l = w.loan[o];
    l.owe -= w.bank[o] + S.money[o]; w.bank[o] = 0; S.money[o] = 0;
    if (l.owe <= 0) w.loan[o] = null;
    A.say('🏦 ' + A.SIDE[o].name + ': банк изъял все деньги');
  }
  /* ---------- трансляция и «Дунат» ----------
     Интерес падает каждый ход, растёт от событий. Выше половины — донаты.
     Всё лежит в S.web.live, поэтому по сети идёт вместе с партией. */
  const L = { start: 40, decay: 1, boostDecay: 0, move: 3, cost: 8, boost: 5, half: 50 };
  const DONORS = ['Толик_228', 'Бабушка Зина', 'xX_Пешка_Xx', 'mr. HandSon✌', 'Кирюха', 'тётя Люба', 'ShadowKing', 'Вася из 7Б', 'Курьер с пиццей', 'Анонимус', 'КотБорис', 'Сосед снизу'];
  const PICS = ['🤑', '🐸', '😎', '🔥', '👑', '🐱', '🎉', '🦄', '💎', '🍕', '🤡', '🚀'];
  const SAYS = ['красиво ходишь!', 'это тебе на новую пешку', 'сделай что-нибудь интересное', 'привет маме', 'ставлю на коня', 'лови, чемпион', 'не скучай', 'а расширение будет?'];
  const CHAT_LOW = ['скучно…', 'он там уснул?', 'опять пешкой', 'пойду посплю', 'это математика или шахматы?'];
  const CHAT_MID = ['норм', 'ну давай уже бери кого-нибудь', 'го тикток посмотрим', 'а пранки будут?'];
  const CHAT_HIGH = ['АААА КАКОЙ ХОД', 'это надо в нарезки', 'донат полетел', 'ЖЕСТЬ', 'лучший стрим года'];
  const any = a => a[Math.floor(Math.random() * a.length)];
  const lives = () => { const w = web(); return w.live || (w.live = [0, 1, 2, 3].map(() => ({ on: 0, i: L.start, v: 0, card: 0, link: 0, boost: 0, got: 0 }))); };
  const liveOf = o => (G() && G().web && G().web.live && G().web.live[o]) || null;
  function hype(o, n) {                                        // что-то случилось: интерес меняется
    if (o == null || !liveOf(o) || !liveOf(o).on) return;
    const s = lives()[o];
    s.i = Math.max(0, Math.min(100, Math.round(s.i + (n > 0 ? n * (s.boost ? 2 : 1.5) : n))));
  }
  function liveTick(o) {                                       // после хода любого игрока
    if (!G().web || !G().web.live) return;
    const S = G(), w = web();
    lives().forEach((s, k) => {
      if (!s.on || !S.alive[k]) return;
      s.i = Math.max(0, s.i - (s.boost ? L.boostDecay : L.decay));
      if (k === o) { s.i = Math.min(100, s.i + L.move); if (s.boost) s.boost--; }   // сам походил — зрителям уже интереснее
      const target = (4 + s.i * s.i / 25) * (s.boost ? 3 : 1);
      s.v = Math.max(0, Math.round(s.v + (target - s.v) * .4 + Math.random() * 4 - 2));
      if (s.card && s.link && s.i > L.half && Math.random() < .05 + (s.i - L.half) / 50 * .2) {
        const sum = Math.random() < (s.i - L.half) / 50 ? 2 : 1;
        w.bank[k] += sum; s.got += sum; w.dn = (w.dn || 0) + 1;
        w.don = (w.don || []).concat({ id: w.dn, o: k, name: any(DONORS), pic: any(PICS), msg: any(SAYS), sum }).slice(-8);
      }
    });
  }
  /* ---- на экране: плашка эфира и донаты ---- */
  let donSeen = 0, donGame = 0, donQueue = [], donBox = null, donClock = 0, watched = 0, watcher = null, audio = null;
  function chime() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
      [784, 988, 1175, 1568].forEach((f, k) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + k * .11;
        o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .5);
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + .55);
      });
    } catch (e) {}
  }
  /* свои файлы: png/donat.png и sounds/donat.mp3. Пока их нет — смайлик и сигнал из браузера */
  function donSound() {
    try { const a = new Audio('sounds/donat.mp3'); a.play().catch(chime); } catch (e) { chime(); }
  }
  /* озвучка доната голосом самого устройства, на выбранном языке игры */
  const VOICE = { ru: ['ru-RU', 'монета', 'монеты'], uk: ['uk-UA', 'монета', 'монети'], en: ['en-US', 'coin', 'coins'] };
  function speak(box, sum) {
    const tts = window.speechSynthesis; if (!tts || !box.isConnected) return;
    let lang = 'en'; try { lang = (localStorage.getItem('spgLang') || 'en').slice(0, 2); } catch (e) {}
    const [code, one, many] = VOICE[lang] || VOICE.en;
    const name = box.querySelector('span').textContent.replace(/_/g, ' ');
    const u = new SpeechSynthesisUtterance(name + ', ' + sum + ' ' + (sum === 1 ? one : many) + '. ' + box.querySelector('small').textContent);
    u.lang = code; const v = tts.getVoices().find(x => x.lang.replace('_', '-').startsWith(code.slice(0, 2))); if (v) u.voice = v;
    tts.cancel(); tts.speak(u);
  }
  function nextDon() {
    if (donBox || !donQueue.length) return;
    const d = donQueue.shift();
    donBox = document.createElement('div'); donBox.id = 'fdon';
    donBox.innerHTML = '<img alt="" src="png/donat.png"><b><span data-noi18n>' + esc(d.name) + '</span> — ' + d.sum + ' 🪙</b><small>' + d.msg + '</small>';
    donBox.querySelector('img').onerror = function () { const i = document.createElement('i'); i.textContent = d.pic; this.replaceWith(i); };
    document.body.appendChild(donBox); donSound();
    const box = donBox; setTimeout(() => speak(box, d.sum), 1200);   // сначала звук, потом голос
    donClock = setTimeout(() => { donBox.remove(); donBox = null; nextDon(); }, 9000);
  }
  const shown = () => { const s = G() && liveOf(me()); return s ? Math.min(100, s.i + watched) : 0; };
  function hud() {
    let e = document.getElementById('flive');
    const s = G() && !G().over && G().alive[me()] && liveOf(me());
    if (!s || !s.on) { if (e) e.remove(); return; }
    if (!e) {
      e = document.createElement('button'); e.id = 'flive'; document.body.appendChild(e);
      e.onclick = () => { if (!el) build(); el.classList.add('open'); go('live'); };
    }
    const v = shown();
    e.className = v > L.half ? 'hot' : v < 20 ? 'cold' : '';
    e.innerHTML = '<b>🔴 LIVE</b><span>👁 ' + s.v + '</span><em><i style="width:' + v + '%"></i></em><span>' + v + '%</span>';
  }
  function liveSync() {
    const S = G(), w = S.web;
    if (donGame !== S.id) { donGame = S.id; donSeen = (w && w.dn) || 0; donQueue = []; watched = 0; }
    for (const d of (w && w.don) || []) if (d.id > donSeen && d.o === me()) donQueue.push(d);
    donSeen = (w && w.dn) || 0; nextDon();
    if (watched && A.myTurn()) { const n = watched, o = me(); watched = 0; setTimeout(() => { if (G() === S) { hype(o, n); A.save(); A.render(); } }, 0); }
    if (!watcher) watcher = setInterval(() => {                // реакции на тиктоки в чужой ход
      const s = G() && liveOf(me());
      if (!s || !s.on || page !== 'tok' || !el || !el.classList.contains('open') || A.myTurn() || G().over) return;
      watched = Math.min(20, watched + 2); hud();
    }, 1000);
    hud();
  }
  function liveClose() {
    clearInterval(watcher); watcher = null; clearTimeout(donClock); donQueue = []; watched = 0; if (window.speechSynthesis) speechSynthesis.cancel();
    for (const id of ['fdon', 'flive']) { const e = document.getElementById(id); if (e) e.remove(); }
    donBox = null; donGame = 0;
  }
  function turnEnd(o) {
    liveTick(o);
    const w = web(), S = G(), l = w.loan[o];
    w.sc[o] = Math.min(R.max, w.sc[o] + R.calm);
    w.pr[o] = active(o).map(x => ({ id: x.id, left: x.left - 1 })).filter(x => x.left > 0);
    if (w.sat[o] > 0) w.sat[o]--;
    if (w.book[o] > 0 && --w.book[o] === 0) { w.book[o] = -1; if (o === me()) A.toast('📗 Трудовая книжка готова!'); }
    if (S.hn[o] % R.every === 0) {                             // порядочность влияет на жизнь
      if (w.sc[o] >= R.great) { if (w.card[o]) w.bank[o] += R.bonus; else S.money[o] += R.bonus; if (o === me()) A.toast('⭐ Пособие за порядочность: +2'); }
      else if (w.sc[o] < 4000) { S.mana[o] = Math.max(0, S.mana[o] - 1); if (o === me()) A.toast('⭐ Низкий приоритет: −1 мана'); }
    }
    if (l) {
      if (l.late) { lower(o, R.stillLate); collect(o); }
      else if (--l.left <= 0) {
        l.late = 1; lower(o, R.late);
        if (S.chars && S.chars[o] === 'higuruma') seize(o); else collect(o);   // порядочность у него не падает — банк забирает всё
        A.say('🏦 ' + A.SIDE[o].name + ': кредит не отдан вовремя, порядочность падает');
        if (o === me()) A.toast('🏦 Кредит просрочен!');
      }
    }
    if (!A.isH(o)) {                                           // боты изредка пишут в чат и пранкуют людей
      if (Math.random() < .04) post(o, BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)], true);
      const people = [0, 1, 2, 3].filter(k => k !== o && S.alive[k] && A.isH(k) && !active(k).length);
      const id = Object.keys(PRANKS)[Math.floor(Math.random() * 4)];
      if (people.length && S.ply > 12 && S.money[o] >= PRANKS[id].price + 8 && Math.random() < .04) { S.money[o] -= PRANKS[id].price; w.pr[people[0]] = [{ id, left: 2 }]; hype(people[0], 8); }
    }
  }
  const distracted = o => active(o).length > 0;
  function post(o, t, bot) { const w = web(); w.chat.push({ o, t, b: bot ? 1 : 0 }); if (w.chat.length > 30) w.chat.shift(); }

  /* ---------- действия игрока ---------- */
  function done(msg) { if (msg) A.toast(msg); A.save(); A.render(); refresh(true); }
  const can = () => { if (A.myTurn()) return true; A.toast('В интернете можно действовать только в свой ход.'); return false; };
  function act(a) {
    const [k, v] = a.split(':');
    if (k === 'go') return go(v);
    if (!can()) return;
    const w = web(), S = G(), o = me();
    if (k === 'book') {
      if (w.book[o] || w.sc[o] < R.great) return;
      w.book[o] = R.bookTurns;
      return done('📝 Заявление принято');
    }
    if (k === 'job') {
      if (w.book[o] !== -1) return A.toast('Без трудовой книжки на работу не берут.');
      if (!w.card[o]) return A.toast('Зарплата приходит на карту. Оформи её в Белом Банке.');
      if (shiftIn(o)) return;
      const right = task().answer;
      w.next[o] = S.hn[o] + R.shift;
      hype(o, -8);                                           // математика — скучно
      if (+v !== right) return done('❌ Неверно. Начальник недоволен.');
      w.bank[o] += R.pay; return done('✅ Зарплата на карте: +2');
    }
    if (k === 'food') {
      const f = FOOD[+v];
      if (!w.card[o] || w.bank[o] < f.price) return A.toast('На карте не хватает денег.');
      if (S.food[o] >= A.food) return A.toast('Король сыт.');
      w.bank[o] -= f.price; S.food[o] = Math.min(A.food, S.food[o] + f.food); S.starve[o] = 0;
      return done('🛸 Дрон привёз еду');
    }
    if (k === 'sat') {
      if (!w.card[o] || w.bank[o] < R.satPrice) return A.toast('На карте не хватает денег.');
      if (w.sat[o]) return A.toast('Дрон уже летает.');
      w.bank[o] -= R.satPrice; w.sat[o] = R.satTurns; return done('🛸 Дрон взлетел');
    }
    if (k === 'card') { if (!w.card[o]) { w.card[o] = 1; done('💳 Карта оформлена!'); } return; }
    if (k === 'put') { const n = Math.min(5, S.money[o]); if (!w.card[o] || !n) return A.toast('Нет монет.'); S.money[o] -= n; w.bank[o] += n; return done(); }
    if (k === 'take') { const n = w.bank[o]; if (!n) return A.toast('На карте пусто.'); w.bank[o] = 0; S.money[o] += n; return done(); }
    if (k === 'loan') {
      const L = R.loans[+v];
      if (!w.card[o]) return A.toast('Сначала оформи карту.');
      if (w.loan[o]) return A.toast('Сначала отдай старый кредит.');
      if (w.sc[o] < L.need) return A.toast('❌ Отказано: порядочность слишком низкая.');
      w.bank[o] += L.get; w.loan[o] = { owe: L.back, left: R.term, late: 0 };
      A.say('🏦 ' + A.SIDE[o].name + ' взяли кредит');
      return done('✅ Кредит одобрен, деньги на карте');
    }
    if (k === 'pay') {
      const l = w.loan[o]; if (!l) return;
      if (w.bank[o] + S.money[o] < l.owe) return A.toast('Не хватает денег, чтобы отдать всё.');
      collect(o); return done('🤝 Кредит закрыт!');
    }
    if (k === 'live') {
      const s = lives()[o];
      if (v === 'on') { s.on = s.on ? 0 : 1; s.v = s.on ? 3 : 0; s.i = s.on ? L.start : s.i; s.boost = 0; if (s.on) A.say('🔴 ' + A.SIDE[o].name + ': трансляция началась'); return done(s.on ? '🔴 Ты в эфире!' : 'Эфир окончен'); }
      if (v === 'card') { if (!w.card[o]) return A.toast('Сначала оформи карту в Белом Банке.'); s.card = 1; return done('💳 Карта подключена к Дунату'); }
      if (v === 'link') { if (!s.card) return A.toast('Сначала подключи карту в Дунате.'); s.link = 1; return done('🔗 Дунат подключён к трансляции'); }
      if (v === 'boost') {
        if (!s.on || s.boost) return;
        if (!w.card[o] || w.bank[o] < L.cost) return A.toast('На карте не хватает денег.');
        w.bank[o] -= L.cost; s.boost = L.boost; s.v = s.v * 3 + 20; return done('📈 Онлайн накручен');
      }
      return;
    }
    if (k === 'prank') {
      const [, id, t] = a.split(':'), p = PRANKS[id], to = +t;
      if (!w.card[o]) return A.toast('Нужна карта. Оформи в Белом Банке.');
      if (!S.alive[to] || active(to).some(x => x.id === id)) return A.toast('Этот пранк уже заказан.');
      if (w.bank[o] < p.price) return A.toast('На карте не хватает денег.');
      w.bank[o] -= p.price; w.pr[to] = active(to).concat({ id, left: R.pturns }); hype(o, 12); hype(to, 8);
      return done('😈 Заказ принят');
    }
  }
  function send(text) {
    if (!can()) return false;
    const t = text.trim().slice(0, 120); if (!t) return false;
    const o = me(), c = censor(t);
    post(o, c.out);
    if (c.n) lower(o, R.swear);
    done(c.n ? '🤬 За маты порядочность снижена' : '');
    return true;
  }

  /* ---------- страницы ---------- */
  /* ---- трудовая книжка и задачи на подработке ---- */
  const bookState = o => web().book[o];                        // 0 — нет, >0 — ещё оформляется столько ходов, -1 — на руках
  const shiftIn = o => Math.max(0, web().next[o] - G().hn[o]);
  /* задача зависит только от партии, игрока и номера смены: перерисовкой её не перебрать */
  function task() {
    const o = me();
    let seed = (G().id % 2147483647) ^ (G().hn[o] * 2654435761 + o * 97 + 13);
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const sg = n => (n < 0 ? ' − ' + -n : ' + ' + n);
    const k = (n, x) => (n ? (n < 0 ? ' − ' : ' + ') + (Math.abs(n) === 1 ? '' : Math.abs(n)) + x : '');
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const make = (level, text, right, wrong) => {
      const list = [String(right)];
      for (const w of wrong) if (list.length < 4 && !list.includes(String(w))) list.push(String(w));
      for (let n = 1; list.length < 4; n++) if (!list.includes(String(right + n * 3))) list.push(String(right + n * 3));
      shuffle(list);
      return { level, text, list, answer: list.indexOf(String(right)) };
    };
    const num = (level, text, v) => make(level, text, v, shuffle([v + int(1, 4), v - int(1, 4), v + 10, v - 10, v * 2]));
    const roll = rnd(), level = roll < .35 ? 1 : roll < .7 ? 2 : 3;
    if (level === 1) {
      const a = int(6, 19), b = int(3, 12), c = int(2, 9);
      return int(0, 1) ? num(1, a + ' × ' + b + ' = ?', a * b) : num(1, (a * 3) + ' + ' + b + ' × ' + c + ' = ?', a * 3 + b * c);
    }
    if (level === 2) {
      const type = int(0, 2);
      if (type === 0) { const p = int(1, 19) * 5, n = int(2, 24) * 20; return num(2, p + '% от ' + n + ' = ?', p * n / 100); }
      if (type === 1) { const x = int(-9, 12) || 4, a = int(3, 9), b = int(-30, 30) || 7; return num(2, 'Найди x: ' + a + 'x' + sg(b) + ' = ' + (a * x + b), x); }
      const a = int(12, 25), b = int(4, 11), c = int(2, 9);
      return num(2, a + '² − ' + b + ' × ' + c + ' = ?', a * a - b * c);
    }
    const type = int(0, 4);
    if (type <= 1) {                                            // квадратное уравнение через дискриминант
      const x1 = int(-9, 6), x2 = x1 + int(1, 9), a = int(1, 3), bb = -a * (x1 + x2), cc = a * x1 * x2;
      const eq = (a > 1 ? a : '') + 'x²' + k(bb, 'x') + (cc ? sg(cc) : '') + ' = 0';
      const pair = (p, q) => Math.min(p, q) + ' ; ' + Math.max(p, q);
      return make(3, 'Найди x₁ и x₂: ' + eq, pair(x1, x2), shuffle([pair(-x1, -x2), pair(x1 - 1, x2 + 1), pair(x1, -x2), pair(x1 + 1, x2 + 1), pair(-x1, x2 + 2)]));
    }
    if (type === 2) { const a = int(2, 5), b = int(-6, 6) || 2, c = int(-9, 9) || 3, x = int(-3, 4) || 2; return num(3, 'f(x) = ' + a + 'x³' + k(b, 'x²') + k(c, 'x') + '. Найди f′(' + x + ')', 3 * a * x * x + 2 * b * x + c); }
    if (type === 3) { const x = int(-7, 9), y = int(-7, 9), a = int(2, 5), b = int(2, 5), c = a + int(1, 3); return make(3, a + 'x + ' + b + 'y = ' + (a * x + b * y) + ' и ' + c + 'x − ' + b + 'y = ' + (c * x - b * y) + '. Найди x ; y', x + ' ; ' + y, shuffle([y + ' ; ' + x, (x + 1) + ' ; ' + (y - 1), -x + ' ; ' + y, x + ' ; ' + (y + 2), (x - 2) + ' ; ' + y])); }
    const n = int(3, 8), m = int(4, 7);
    return num(3, 'log₂ ' + (2 ** n) + ' + ' + m + '! / ' + (m - 2) + '! = ?', n + m * (m - 1));
  }
  const link = (p, t) => '<a data-w="go:' + p + '">' + t + '</a>';
  const b = (a, t, off) => '<button data-w="' + a + '"' + (off ? ' disabled' : '') + '>' + t + '</button>';
  const repHead = o => '<div class="wrep r' + (score(o) >= R.great ? 3 : score(o) >= R.good ? 2 : score(o) >= 4000 ? 1 : 0) + '"><b>' + score(o) + '</b><small>порядочность: ' + rank(score(o)) + '</small></div>';
  let prankTo = -1;
  const PAGES = {
    home: o => '<h2>🌐 Городская сеть</h2>' + repHead(o) + '<div class="wtiles">' +
      [['live', '📺', 'Твичок'], ['dunat', '💸', 'Дунат'], ['bank', '🏦', 'Белый Банк'], ['work', '💼', 'Подработка'], ['food', '🍔', 'ЕдаДрон'], ['sat', '🛸', 'Дрон'], ['chat', '💬', 'Чатик'], ['tok', '🎵', 'ТикТак'], ['joke', '🤡', 'joke.com'], ['rep', '⭐', 'Порядочность']].map(([p, ic, n]) => '<button data-w="go:' + p + '"><i>' + ic + '</i><span>' + n + '</span></button>').join('') + '</div>',
    live: o => {
      const s = lives()[o], mt = A.myTurn(), w = web();
      let h = '<h2>📺 Твичок</h2><p>Интерес понемногу падает. Ходи, бей фигуры, колдуй — и он растёт. Выше половины — зрители донатят.</p>';
      if (!s.on) return h + b('live:on', '🔴 Начать трансляцию', !mt) + '<p class="whint">' + (s.link ? 'Дунат подключён.' : 'Чтобы получать донаты: карта → ' + link('dunat', 'Дунат') + ' → трансляция.') + '</p>';
      const v = shown(), pool = v > L.half ? CHAT_HIGH : v > 20 ? CHAT_MID : CHAT_LOW, seed = (G().ply || 0) + o;
      h += '<div class="lscreen"><b>🔴 LIVE</b><span>👁 ' + s.v + '</span>' + [0, 1, 2].map(k => '<p><i>' + DONORS[(seed + k * 5) % DONORS.length] + '</i> ' + pool[(seed + k) % pool.length] + '</p>').join('') + '</div>' +
        '<div class="lbar' + (v > L.half ? ' hot' : '') + '"><i style="width:' + v + '%"></i></div><p>Интерес: <b>' + v + '%</b> · онлайн: <b>' + s.v + '</b> · донатов всего: <b>' + s.got + '</b></p>' +
        '<ul><li>твой ход +3, урон по врагу ещё +9, взятие фигуры ещё +15</li><li>ульта, пранки, магия, казино — интерес растёт</li><li>тиктоки в чужой ход — потихоньку растёт</li><li>подработка — падает</li></ul>';
      h += s.link ? '<p>💸 Дунат подключён.</p>' : b('live:link', '🔗 Подключить Дунат', !mt || !s.card) + (s.card ? '' : '<p class="whint">Сначала карта в ' + link('dunat', 'Дунате') + '.</p>');
      h += s.boost ? '<p>📈 Накрутка работает ещё ходов: <b>' + s.boost + '</b></p>' : b('live:boost', '📈 Накрутить онлайн за ' + L.cost + ' 💳', !mt || w.bank[o] < L.cost);
      return h + b('live:on', 'Закончить эфир', !mt);
    },
    dunat: o => {
      const s = lives()[o], mt = A.myTurn(), w = web();
      let h = '<h2>💸 Дунат</h2><p>Принимай донаты от зрителей. Деньги приходят на карту.</p>';
      h += s.card ? '<p>✅ Карта подключена · получено: <b>' + s.got + '</b></p>' : w.card[o] ? b('live:card', '💳 Подключить карту', !mt) : '<p>Сначала оформи карту: ' + link('bank', 'Белый Банк') + '.</p>';
      h += s.link ? '<p>✅ Подключён к Твичку</p>' : '<p>Осталось подключить на сайте ' + link('live', 'Твичок') + '.</p>';
      return h;
    },
    rep: o => '<h2>⭐ Порядочность</h2>' + repHead(o) +
      '<ul><li>маты в чатике: −' + R.swear + '</li><li>убийство фигуры: −' + R.kill + '</li><li>кредит не отдан вовремя: −' + R.late + ', потом −' + R.stillLate + ' каждый ход</li><li>спокойный ход: +' + R.calm + '</li></ul>' +
      '<p>От ' + R.great + ': пособие ' + R.bonus + ' раз в ' + R.every + ' своих ходов. Ниже 4000: низкий приоритет, −1 мана раз в ' + R.every + ' ходов.</p><p>Кредит дают только от ' + R.good + '. Большой кредит — от ' + R.great + '.</p><h3>У всех</h3>' +
      '<ul>' + [0, 1, 2, 3].filter(k => G().alive[k]).map(k => '<li>' + A.SIDE[k].name + ': <b>' + score(k) + '</b></li>').join('') + '</ul>',
    bank: o => {
      const w = web(), l = w.loan[o], mt = A.myTurn(), money = G().money[o];
      let h = '<h2>🏦 Белый Банк</h2>';
      if (!w.card[o]) return h + '<p>Чтобы взять кредит или заказать что-то на сайтах, нужна карта. Оформление бесплатное.</p>' + b('card', '💳 Оформить карту', !mt);
      h += '<div class="wcard"><small>БЕЛЫЙ БАНК</small><b>' + w.bank[o] + ' 🪙</b><span>•••• •••• •••• ' + (1000 + (G().id + o * 1234) % 9000) + '</span></div>' +
        '<div class="wrow">' + b('put', 'Положить 5', !mt || !money) + b('take', 'Снять всё', !mt || !w.bank[o]) + '</div><p>Монет в кармане: ' + money + '</p><h3>Кредит</h3>';
      if (l) return h + '<p>' + (l.late ? '<b class="wbad">Кредит просрочен!</b> Банк сам забирает деньги, порядочность падает.' : 'Отдать за ходов: <b>' + l.left + '</b>') + '</p><p>Долг: <b>' + l.owe + '</b></p>' + b('pay', '🤝 Отдать кредит', !mt || w.bank[o] + money < l.owe);
      if (score(o) < R.good) return h + '<p class="wbad">❌ Кредит не одобрен: порядочность ниже ' + R.good + '.</p>';
      return h + R.loans.map((L, n) => '<div class="wjl"><i>💰</i><span><b>Взять ' + L.get + '</b><small>вернуть ' + L.back + ' за ' + R.term + ' своих ходов' + (score(o) < L.need ? ' · нужна порядочность ' + L.need : '') + '</small></span>' + b('loan:' + n, 'Взять', !mt || score(o) < L.need) + '</div>').join('');
    },
    work: o => {
      const w = web(), st = bookState(o), v = score(o), mt = A.myTurn();
      let h = '<h2>💼 Подработка</h2>';
      if (st !== -1) {
        h += '<div class="wbook off"><b>📕 Трудовая книжка</b><small>' + (st > 0 ? 'оформляется' : 'не оформлена') + '</small></div><p>Без трудовой книжки на работу не берут. Её оформляют ' + R.bookTurns + ' своих ходов и только при порядочности от ' + R.great + '. Упадёт до ' + R.good + ' — заберут.</p>';
        if (st > 0) return h + '<p>Будет готова через ходов: <b>' + st + '</b></p>';
        if (v < R.great) return h + '<p class="wbad">❌ Не оформляют: порядочность ' + v + ', нужно ' + R.great + '.</p>';
        return h + b('book', '📝 Подать на трудовую', !mt);
      }
      h += '<div class="wbook"><b>📗 Трудовая книжка</b><small>на руках · заберут, если порядочность ' + R.good + ' или ниже</small></div>';
      if (!w.card[o]) return h + '<p>Сначала карта: ' + link('bank', 'Белый Банк') + '.</p>';
      h += '<p>Смена раз в ' + R.shift + ' своих хода. Верный ответ: ' + R.pay + ' 🪙 на карту.</p>';
      if (shiftIn(o)) return h + '<p>Следующая смена через ходов: <b>' + shiftIn(o) + '</b></p><p>На карте: <b>' + w.bank[o] + '</b></p>';
      const t = task();
      return h + '<p class="wlvl">' + ['', '🟢 Задача простая', '🟡 Задача средняя', '🔴 Задача жёсткая'][t.level] + '</p><div class="wtask">' + t.text + '</div><div class="wans">' + t.list.map((x, n) => b('job:' + n, x, !mt)).join('') + '</div><p class="whint">Одна попытка: ошибся — смена пропала.</p>';
    },
    food: o => '<h2>🍔 ЕдаДрон</h2><p>Дрон кормит короля прямо на поле. Ход не тратится.</p><p>Сытость: <b>' + G().food[o] + '/' + A.food + '</b> · на карте: <b>' + web().bank[o] + '</b></p>' +
      FOOD.map((f, n) => '<div class="wjl"><i>' + f.ic + '</i><span><b>' + f.name + '</b><small>' + (f.food > 50 ? 'полная сытость' : 'сытость +' + f.food) + '</small></span>' + b('food:' + n, f.price + ' 💳', !A.myTurn() || web().bank[o] < f.price) + '</div>').join(''),
    sat: o => '<h2>🛸 Дрон-прожектор</h2><p>Дрон ' + R.satTurns + ' своих хода летает над полем и подсвечивает ночью: видно чужие фигуры и мины.</p><p>На карте: <b>' + web().bank[o] + '</b></p>' +
      (web().sat[o] ? '<p>Летает ещё ходов: <b>' + web().sat[o] + '</b></p>' : b('sat', 'Запустить за ' + R.satPrice + ' 💳', !A.myTurn() || web().bank[o] < R.satPrice)),
    chat: () => '<h2>💬 Чатик</h2><p class="whint">Пиши всем игрокам. За маты падает порядочность.</p><div class="wlist"></div><form class="wform"><input maxlength="120" autocomplete="off" placeholder="Сообщение…"><button aria-label="Отправить">➤</button></form>',
    joke: o => {
      const w = web(), others = [0, 1, 2, 3].filter(k => k !== o && G().alive[k]);
      if (!others.includes(prankTo)) prankTo = others[0];
      return '<h2>🤡 joke.com</h2><p>Официальный сервис розыгрышей. Друзья будут в восторге (нет).</p>' +
        (w.card[o] ? '<p>На карте: <b>' + w.bank[o] + '</b></p>' : '<p>Оплата только картой: оформи в ' + link('bank', 'Белом Банке') + '.</p>') +
        '<p>Кого разыграть:</p><div class="wrow">' + others.map(k => '<button data-to="' + k + '"' + (k === prankTo ? ' class="on"' : '') + '>' + A.SIDE[k].name + '</button>').join('') + '</div>' +
        Object.entries(PRANKS).map(([id, p]) => '<div class="wjl"><i>' + p.ic + '</i><span><b>' + p.name + '</b><small>' + p.note + '</small></span>' +
          (active(prankTo).some(x => x.id === id) ? '<em>идёт</em>' : b('prank:' + id + ':' + prankTo, p.price + ' 💳', !A.myTurn())) + '</div>').join('') +
        '<p class="whint">Пранк длится ' + R.pturns + ' хода соперника. Бот от такого начинает путаться в ходах.</p>';
    }
  };
  function chatList() {
    const box = el.querySelector('.wlist'); if (!box) return;
    const list = web().chat;
    box.innerHTML = list.length ? list.map(m => '<div class="wmsg' + (m.o === me() ? ' my' : '') + '" style="--c:' + A.SIDE[m.o].col + '"><b>' + A.SIDE[m.o].name + '</b><span' + (m.b ? '' : ' data-noi18n') + '>' + esc(m.t) + '</span></div>').join('') : '<p class="whint">Пока тихо.</p>';
    box.scrollTop = box.scrollHeight;
  }
  const stamp = () => JSON.stringify([page, G().id, G().money[me()], web(), A.myTurn(), G().alive, prankTo]);
  function refresh(force) {
    if (!el || !el.classList.contains('open') || page === 'tok') return;
    const s = stamp(); if (!force && s === sig) return; sig = s;
    if (page === 'chat') return chatList();                    // поле ввода не перерисовываем
    const v = el.querySelector('.wview'), y = v.scrollTop;
    v.innerHTML = PAGES[page](me()); v.scrollTop = y;
  }
  function go(p) {
    page = p;
    const v = el.querySelector('.wview');
    el.querySelector('.wurl').textContent = URLS[p];
    v.classList.toggle('tokmode', p === 'tok'); v.scrollTop = 0;
    if (window.TikTok) TikTok.stop();
    if (p === 'tok') { if (window.TikTok) TikTok.mount(v); return; }
    v.innerHTML = PAGES[p](me()); sig = stamp();
    if (p === 'chat') {
      chatList();
      const form = v.querySelector('form'), input = form.querySelector('input');
      form.onsubmit = e => { e.preventDefault(); if (send(input.value)) input.value = ''; };
      input.onkeydown = e => { if (!/^F\d/.test(e.key)) e.stopPropagation(); };
    }
  }
  function build() {
    el = document.createElement('div'); el.id = 'fphone';
    el.innerHTML = '<div class="pbody"><div class="nbar"><button data-n="back" aria-label="Назад">‹</button><button data-n="home" aria-label="Домой">⌂</button><span class="wurl"></span><button data-n="close" aria-label="Закрыть">✕</button></div><div class="wview"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const n = e.target.closest('[data-n]'); if (n) return n.dataset.n === 'close' ? shut() : go('home');
      const to = e.target.closest('[data-to]'); if (to) { prankTo = +to.dataset.to; return refresh(true); }
      const a = e.target.closest('[data-w]'); if (a) act(a.dataset.w);
    });
  }
  function shut() { if (el) el.classList.remove('open'); if (window.TikTok) TikTok.stop(); }
  function toggle() {
    if (!el) build();
    if (el.classList.contains('open')) return shut();
    el.classList.add('open'); go(page);
  }

  /* ---------- пранки на экране того, кого разыграли ---------- */
  const callers = () => window.PrankCallers || {};
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function ring(on) {
    if (!on) { if (ringer) { ringer.pause(); ringer = null; } return; }
    if (ringer) return;
    try { ringer = new Audio('sounds/ring.mp3'); ringer.loop = true; ringer.play().catch(() => {}); } catch (e) {}
  }
  function endCall() {
    if (!call) return;
    const c = call; call = null; clearTimeout(c.fall);
    if (c.audio) { c.audio.onended = c.audio.onerror = null; c.audio.pause(); }
    c.el.remove();
  }
  function answer(key, app) {
    if (call) return;
    const who = callers()[key], box = document.getElementById('wpranks');
    if (box) for (const e of box.querySelectorAll('.vc')) e.remove();
    ring(false);
    const d = document.createElement('div'); d.id = 'call';
    d.innerHTML = '<div class="cbox ' + app + '"><i>' + who.ic + '</i><div class="cinfo"><b>' + who.name + '</b><small>' + (app === 'zum' ? 'Зум-Зум' : 'Вайбир') + '</small></div><div class="cbtns"><button class="hang" aria-label="Сбросить">📞</button></div><p></p></div>';
    document.body.appendChild(d);
    const c = (call = { el: d, audio: null });
    d.querySelector('.hang').onclick = () => { d.querySelector('p').textContent = 'Кнопка «сбросить» не отвечает 🙃'; };
    const silent = () => {
      if (call !== c || c.fall) return;
      d.querySelector('p').textContent = who.text;
      c.fall = setTimeout(() => { if (call === c) endCall(); }, Math.max(6000, Math.min(20000, who.text.length * 65)));
    };
    try { c.audio = new Audio('sounds/' + key + '.mp3'); c.audio.onended = () => { if (call === c) endCall(); }; c.audio.onerror = silent; c.audio.play().catch(silent); } catch (e) { silent(); }
  }
  function stopPranks() { clearInterval(pTimer); pTimer = null; const x = document.getElementById('wpranks'); if (x) x.remove(); ring(false); endCall(); }
  function popPrank() {
    if (!pTimer || !G() || G().over || !A.myTurn()) return stopPranks();
    const list = active(me()); if (!list.length) return stopPranks();
    let box = document.getElementById('wpranks');
    if (!box) { box = document.createElement('div'); box.id = 'wpranks'; document.body.appendChild(box); }
    const id = list[pKind++ % list.length].id, keys = Object.keys(callers());
    const isCall = keys.length > 0 && (id === 'zum' || (id === 'vib' && pKind % 3 === 0));
    if (isCall && (call || box.querySelectorAll('.vc').length >= 2)) return;
    const old = box.querySelectorAll('.prk:not(.vc)'); if (box.children.length >= 9 && old.length) old[0].remove();
    const e = document.createElement('div'), x = '<button class="px" aria-label="Закрыть">✕</button>';
    if (isCall) {
      const key = pick(keys), c = callers()[key];
      e.className = 'prk vc ' + id; e.dataset.c = key;
      e.innerHTML = '<small>' + (id === 'zum' ? 'Зум-Зум' : 'Вайбир') + ' · входящий</small><i>' + c.ic + '</i><b>' + c.name + '</b><div><button class="no">Отклонить</button><button class="yes">Принять</button></div>';
      ring(true);
      setTimeout(() => { if (e.isConnected) { e.remove(); if (!box.querySelector('.vc')) ring(false); } }, 9000);
    } else if (id === 'vib') {
      e.className = 'prk vib';
      e.innerHTML = x + '<small>Вайбир · тётя Люба</small><i>' + pick(['🌷☕', '🐱🌞', '💐✨', '🕊️🌼']) + '</i><b>' + pick(['Доброго утречка!!!', 'Отправь это 10 друзьям', 'Хорошего четверга', 'Ты почему не отвечаешь?']) + '</b>';
    } else if (id === 'tg') {
      e.className = 'prk tg';
      e.innerHTML = x + '<small>Тележка · чат «Двор и соседи»</small><b>' + pick(['Ира', 'Саня', 'Вадим', 'Бабушка']) + '</b><span>' + pick(['кто взял мою дрель', 'АУ', 'скиньте домашку', 'смотрите какой кот', 'ты тут?', 'ответь срочно']) + '</span>';
    } else {
      e.className = 'prk pizza';
      e.innerHTML = x + '<i>🍕</i><b>' + pick(['ДИНЬ-ДОН!', 'Доставка! Откройте!', 'Вы заказывали 14 пицц?']) + '</b>';
    }
    e.style.width = '170px';
    e.style.left = Math.random() * Math.max(10, window.innerWidth - 180) + 'px';
    e.style.top = 40 + Math.random() * Math.max(10, window.innerHeight - 220) + 'px';
    e.onclick = ev => {
      if (ev.target.closest('.yes')) return answer(e.dataset.c, id);
      if (ev.target.closest('.px, .no')) { e.remove(); if (!box.querySelector('.vc')) ring(false); }
    };
    box.appendChild(e);
  }

  /* вызывается после каждой перерисовки доски */
  function sync() {
    if (!G()) return;
    liveSync(); refresh();
    const live = !G().over && A.myTurn() && active(me()).length;
    if (!live) { if (pTimer) stopPranks(); return; }
    if (pTimer) return;
    pTimer = setInterval(popPrank, 1400);
    for (let k = 0; k < 3; k++) setTimeout(popPrank, 300 + k * 200);
  }
  function close() { shut(); stopPranks(); liveClose(); page = 'home'; sig = ''; }
  return { init: api => { A = api; }, fine: lower, reward, cardMoney, moveCard, sat, died, toggle, sync, close, killed, turnEnd, distracted, score, censor, hype, R };
})();
