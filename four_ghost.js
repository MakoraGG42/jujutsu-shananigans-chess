/* =====================================================================
   ПРИЗРАК (режим «на четверых»): выбывший игрок иногда шлёт остальным
   смешные сообщения и проверки и раздаёт наследство.
   По сети партию меняет только тот, чья очередь, поэтому просьба призрака
   рассылается всем (Party.sendEvent), а выполняет её текущий «писатель».
   ===================================================================== */
window.FourGhost = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout;
  const COOL = 4, SEC = 11;                                   // пауза между проделками (в ходах всех игроков), секунды на проверку
  const LINES = ['Бууу! 👻', 'Выключи утюг!', 'Мама зовёт кушать!', 'Я бы так не ходил…', 'Твой конь смотрит на тебя странно', 'Король просил передать: ему страшно', 'Пешка увольняется по собственному желанию', 'Это был твой лучший ход. К сожалению.', 'Я всё вижу. Даже это.', 'Вам назначена пенсия: ноль монет'];
  const CHECKS = {
    captcha: { ic: '🤖', name: 'Капча: ты не робот?' },
    math:    { ic: '🧮', name: 'Контрольная по математике' },
    breath:  { ic: '👮', name: 'Проверка на трезвость' },
    tax:     { ic: '🧾', name: 'Налоговая проверка' }
  };
  let A = null, queue = [], seen = null, seenId = 0, to = -1, box = null, openId = '', clock = 0, raf = 0, shuffler = 0;
  const G = () => A.state();
  const me = () => G().human;
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const alive = () => [0, 1, 2, 3].filter(k => G().alive[k]);
  const isGhost = () => !!G() && !G().alive[me()] && !A.spec();
  const wait = () => Math.max(0, ((G().gcd || [])[me()] || 0) - G().ply);
  const items = o => Object.values(G().inv[o]).reduce((a, b) => a + b, 0) + Object.keys(G().dota[o]).filter(id => !A.DOTA[id].skill && G().dota[o][id]).length;
  const RES = [
    { k: 'money', ic: '🪙', name: 'Монеты', have: o => G().money[o] },
    { k: 'cry', ic: '💜', name: 'Кристаллы', have: o => G().cry[o] },
    { k: 'souls', ic: '👻', name: 'Души', have: o => G().souls[o] },
    { k: 'card', ic: '💳', name: 'Деньги на карте', have: o => FourNet.cardMoney(o) }
  ];

  /* ---------- выполнение (только у того, кто сейчас пишет партию) ---------- */
  function result(o, ok) {
    const S = G();
    if (ok) FourNet.reward(o, 100);
    else S.money[o] = Math.max(0, S.money[o] - 2);
    A.say('🧪 ' + A.SIDE[o].name + (ok ? ': проверка пройдена' : ': проверка провалена, штраф 2 монеты'));
  }
  function apply(d) {
    const S = G(); if (!S || S.over) return;
    S.gdone = (S.gdone || []).concat(d.id).slice(-40);
    if (S.alive[d.from] !== false) return;
    if (d.k === 'will') {
      if (!S.alive[d.to]) return;
      if (d.res === 'items') {
        for (const id in S.inv[d.from]) S.inv[d.to][id] = (S.inv[d.to][id] || 0) + S.inv[d.from][id];
        S.inv[d.from] = {};
        for (const id in S.dota[d.from]) if (!A.DOTA[id].skill && S.dota[d.from][id]) { S.dota[d.to][id] = (A.DOTA[id].qty ? (S.dota[d.to][id] || 0) : 0) + S.dota[d.from][id]; delete S.dota[d.from][id]; }
      } else {
        const r = RES.find(r => r.k === d.res); if (!r) return;
        const n = Math.max(0, Math.min(Math.floor(+d.n) || 0, Math.floor(r.have(d.from)))); if (!n) return;
        if (d.res === 'card') FourNet.moveCard(d.from, d.to, n); else { S[d.res][d.from] -= n; S[d.res][d.to] += n; }
      }
      A.say('📜 ' + A.SIDE[d.from].name + ' → ' + A.SIDE[d.to].name + ': наследство');
      return;
    }
    S.gcd = S.gcd || [0, 0, 0, 0];
    if (S.gcd[d.from] > S.ply || !S.alive[d.to]) return;
    S.gcd[d.from] = S.ply + COOL;
    if (d.k === 'msg') {
      const t = FourNet.censor(String(d.t || '').slice(0, 80)).out; if (!t) return;
      S.boo = { id: d.id, from: d.from, to: d.to, t, own: LINES.includes(t) ? 0 : 1 };
    } else if (d.k === 'check' && CHECKS[d.type]) {
      S.boo = { id: d.id, from: d.from, to: d.to, t: CHECKS[d.type].name, own: 0 }; FourNet.hype(d.to, 8);
      if (!A.isH(d.to)) result(d.to, Math.random() < .35);      // бот проходит как повезёт
      else { S.checks = S.checks || [null, null, null, null]; S.checks[d.to] = { id: d.id, type: d.type }; }
    }
  }
  function pump() {
    if (!A.net() || !G() || !queue.length) return;
    queue = queue.filter(d => !(G().gdone || []).includes(d.id));
    if (!queue.length || !A.writer()) return;
    for (const d of queue.splice(0)) apply(d);
    A.save(); A.render();
  }
  function request(d) {
    d.id = Date.now() + '-' + rnd(1e6); d.from = me(); d.game = G().id;
    if (!A.net()) { apply(d); A.save(); return A.render(); }
    Party.sendEvent(d); queue.push(d); pump();
  }
  /* просьба пришла по сети: верим только тому, кто правда выбыл и правда этот игрок */
  function event(d) {
    const S = G(); if (!S || !d || d.game !== S.id || S.humans[d.p - 1] !== d.from || S.alive[d.from]) return;
    queue.push(d); pump();
  }

  /* ---------- кнопки и листы призрака ---------- */
  function panel() {
    const w = wait(), b = (a, t, off) => '<button data-a="gh:' + a + '"' + (off ? ' disabled' : '') + '>' + t + '</button>';
    return '<div class="gpanel"><h4>👻 Ты призрак</h4><p>' + (w ? 'Следующая проделка через ходов: ' + w : 'Можно пошалить!') + '</p><div class="fbtns">' +
      b('open:gmsg', '😈 Сообщение', !!w) + b('open:gcheck', '🧪 Проверка', !!w) + b('open:will', '📜 Наследство') + b('web', '📱 Интернет') + '</div></div>';
  }
  const row = (a, ic, name, note) => '<button class="frow" data-a="gh:' + a + '"><i>' + ic + '</i><span><b>' + name + '</b><small>' + note + '</small></span></button>';
  function who(title) {
    const list = alive(); if (!list.includes(to)) to = list[0];
    return '<p>' + title + '</p><div class="fdbg">' + list.map(k => '<button data-a="gh:to:' + k + '"' + (k === to ? ' class="on"' : '') + '>' + A.SIDE[k].name + '</button>').join('') + '</div>';
  }
  function sheet(name) {
    if (name === 'gmsg') return '<h3>😈 Сообщение из загробного мира</h3>' + who('Кому:') + LINES.map((t, n) => row('msg:' + n, '💬', t, '')).join('') +
      '<form class="wform gform"><input maxlength="80" autocomplete="off" placeholder="Свой текст…"><button aria-label="Отправить">➤</button></form>';
    if (name === 'gcheck') return '<h3>🧪 Проверка</h3><p>Провалит — потеряет 2 монеты. Пройдёт — получит порядочность.</p>' + who('Кого проверить:') + Object.entries(CHECKS).map(([id, c]) => row('check:' + id, c.ic, c.name, '')).join('');
    const o = me(), have = RES.some(r => r.have(o) >= 1) || items(o);
    return '<h3>📜 Наследство</h3>' + (!have ? '<p>Раздавать уже нечего.</p>' : who('Наследник:') +
      RES.filter(r => r.have(o) >= 1).map(r => '<div class="gres"><span>' + r.ic + ' ' + r.name + ': <b>' + Math.floor(r.have(o)) + '</b></span>' + [1, 5].map(n => '<button data-a="gh:will:' + r.k + ':' + n + '">' + n + '</button>').join('') + '<button data-a="gh:will:' + r.k + ':9999">всё</button></div>').join('') +
      (items(o) ? '<div class="gres"><span>🎒 Предметы: <b>' + items(o) + '</b></span><button data-a="gh:will:items">всё</button></div>' : ''));
  }
  /* true — закрыть лист */
  function act(v, x, y) {
    if (!isGhost()) return false;
    if (v === 'open') A.open(x);
    else if (v === 'web') FourNet.toggle();
    else if (v === 'to') { to = +x; A.refresh(); }
    else if (v === 'msg') { request({ k: 'msg', to, t: LINES[+x] }); return true; }
    else if (v === 'check') { request({ k: 'check', to, type: x }); return true; }
    else if (v === 'will') { request({ k: 'will', to, res: x, n: +y || 0 }); A.refresh(); }
    return false;
  }
  function typed(text) { const t = text.trim(); if (!t || wait()) return false; request({ k: 'msg', to, t }); return true; }

  /* ---------- что видят живые ---------- */
  function banner(b) {
    for (const e of document.querySelectorAll('.gboo')) e.remove();
    const e = document.createElement('div'); e.className = 'gboo' + (b.to === me() ? ' mine' : '');
    e.innerHTML = '<small><span>👻 ' + A.SIDE[b.from].name + '</span> → <span>' + A.SIDE[b.to].name + '</span></small><b' + (b.own ? ' data-noi18n' : '') + '>' + esc(b.t) + '</b>';
    document.body.appendChild(e); setTimeout(() => e.remove(), 4500);
  }
  function hide() { clearInterval(shuffler); clearTimeout(clock); cancelAnimationFrame(raf); if (box) box.remove(); box = null; openId = ''; }
  function finish(ok) {
    const S = G(), o = me(); hide();
    if (!S || !S.checks || !S.checks[o] || !A.myTurn()) return;
    S.checks[o] = null; result(o, ok);
    A.toast(ok ? '✅ Проверка пройдена' : '❌ Проверка провалена'); A.save(); A.render();
  }
  function show(c) {
    hide(); openId = c.id;
    box = document.createElement('div'); box.id = 'gcheck';
    box.innerHTML = '<div><h3>' + CHECKS[c.type].ic + ' ' + CHECKS[c.type].name + '</h3><div class="gbody"></div><div class="gtime"><i></i></div></div>';
    document.body.appendChild(box);
    box.querySelector('.gtime i').animate([{ width: '100%' }, { width: '0%' }], { duration: SEC * 1000, fill: 'forwards' });
    const body = box.querySelector('.gbody');
    const answers = (list, right) => { const d = document.createElement('div'); d.className = 'gans'; for (const v of list) { const b = document.createElement('button'); b.textContent = v; b.onclick = () => finish(v === right); d.appendChild(b); } body.appendChild(d); };
    const mix = a => a.sort(() => Math.random() - .5);
    if (c.type === 'captcha') {
      body.innerHTML = '<p>Нажми на всех лягушек и подтверди. Они не сидят на месте!</p><div class="ggrid hard"></div><button class="gok">Я не робот</button>';
      const cells = mix(Array.from({ length: 16 }, (_, k) => k < 5 ? '🐸' : pick(['🐢', '🐊', '🐲', '🦎', '🤢'])));
      shuffler = setInterval(() => { const g = body.querySelector('.ggrid'); for (const b of mix([...g.children])) g.appendChild(b); }, 2200);
      for (const v of cells) { const b = document.createElement('button'); b.textContent = v; b.onclick = () => b.classList.toggle('on'); body.querySelector('.ggrid').appendChild(b); }
      body.querySelector('.gok').onclick = () => finish([...body.querySelectorAll('.ggrid button')].every(b => b.classList.contains('on') === (b.textContent === '🐸')));
    } else if (c.type === 'math') {
      const a = 12 + rnd(8), b = 6 + rnd(4), c = 3 + rnd(7), d = 11 + rnd(30), v = a * b + c * c - d;
      body.innerHTML = '<p class="gbig">' + a + ' × ' + b + ' + ' + c + '² − ' + d + ' = ?</p>';
      answers(mix([v, v + 10, v - 10, v + 2, v - 2, v + 12].slice(0, 6).map(String)), String(v));   // все на ту же цифру или рядом
    } else if (c.type === 'tax') {
      const v = G().money[me()];
      body.innerHTML = '<p>Гражданин! Не подглядывая: сколько у вас сейчас монет?</p>';
      box.classList.add('solid');                              // доску не видно, чтобы не подсмотреть
      answers(mix([v, v + 1, v + 2, v + 3, v > 0 ? v - 1 : v + 4, v > 1 ? v - 2 : v + 5].map(String)), String(v));
    } else {
      body.innerHTML = '<p>Дыхните! Останови бегунок в зелёной зоне.</p><div class="gbar"><em></em><i></i></div><button class="gok">СТОП</button>';
      const dot = body.querySelector('.gbar i'), t0 = performance.now(); let x = 0;
      const step = now => { x = 50 + 50 * Math.sin((now - t0) / 150 + Math.sin((now - t0) / 370) * 1.5); dot.style.left = x + '%'; raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
      body.querySelector('.gok').onclick = () => finish(x >= 43 && x <= 57);
    }
    clock = setTimeout(() => finish(false), SEC * 1000);
  }
  /* вызывается после каждой перерисовки доски */
  function sync() {
    const S = G(); if (!S) return;
    if (seenId !== S.id) { seenId = S.id; seen = S.boo ? S.boo.id : ''; }
    if (S.boo && S.boo.id !== seen) { seen = S.boo.id; if (!(S.boo.to === me() && S.checks && S.checks[me()])) banner(S.boo); }   // свою проверку плашка не заслоняет
    const c = !S.over && A.myTurn() && S.checks && S.checks[me()];
    if (!c) hide(); else if (c.id !== openId) show(c);
    pump();
  }
  function close() { hide(); queue = []; for (const e of document.querySelectorAll('.gboo')) e.remove(); }
  return { init: api => { A = api; }, isGhost, panel, sheet, act, typed, event, sync, close };
})();
