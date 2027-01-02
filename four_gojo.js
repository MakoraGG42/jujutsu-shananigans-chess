/* Персонажи «на четверых»: стадия пика, панель ульты, купол, вид внутри домена, заставка.
   Правила (ходы, урон, заряд) лежат в four.js — здесь только то, что видно. */
window.FourChar = (() => {
  const look = (name, col, tint) => ({ name, col, tint });
  const CHARS = {
    gojo: { name: 'Годжо', ult: 'Бесконечная пустота', passive: 'нет', title: 'UNLIMITED VOID', sound: 'domain.mp3',
      note: 'Раз в 33 своих хода за 6 душ король раскрывает домен на 5 ходов. Внутри ходят только короли, снаружи — чёрный купол. Второе нажатие закрывает домен и оглушает всех в 5 клетках от короля.',
      looks: [look('Голубые', '#6fd3ff', 't0'), look('Синие', '#4f86ff', 't1'), look('Бирюзовые', '#3fe0c5', 't2'), look('Лазурные', '#bfe9ff', 't3')] },
    sukuna: { name: 'Сукуна', ult: 'Гробница зла', passive: 'нет', title: 'MALEVOLENT SHRINE', sound: 'domain_sukuna.mp3',
      note: 'Раз в 33 своих хода за 6 душ: домен на 5 ходов. Внутри ходят все. Каждый ход разрезы снимают 1 HP со всех фигур, кроме королей, — и с твоих тоже. Кнопка «Блок»: фигуры стоят, а урон вдвое меньше.',
      looks: [look('Алые', '#ff2f3f', 's0'), look('Багровые', '#b3122a', 's1'), look('Малиновые', '#ff4f86', 's2'), look('Огненные', '#ff6a2a', 's3')] },
    mahito: { name: 'Махито', ult: 'Self-Embodiment of Perfection', passive: 'Perfection', about: 'При убийстве: 25% — две души, 15% — ни одной.', title: 'SELF-EMBODIMENT OF PERFECTION', sound: 'domain_mahito.mp3',
      note: 'Раз в 36 своих ходов за 8 душ: домен на 4 хода. Внутри ходят все. Вместо хода можно перекроить одну фигуру в любую (кроме королей) или мутировать свою пешку. В первый ход можно нажать 0.2: домен закроется, а переделать можно любую фигуру на доске.',
      looks: [look('Лиловые', '#c06bff', 'm0'), look('Сиреневые', '#e3b3ff', 'm1'), look('Сливовые', '#8a3fd1', 'm2'), look('Пурпурные', '#ff6be8', 'm3')] }
  ,
    higuruma: { name: 'Хигурума', ult: 'Смертный приговор', passive: 'Порядочность 10000', about: 'Порядочность всегда 10000, и ты можешь выписывать штрафы: причина и сумма от 1 до 200 — твои.', title: 'DEADLY SENTENCING', sound: 'domain_higuruma.mp3',
      note: 'Раз в 40 своих ходов за 4 души: выбери фигуру оштрафованного врага в 4 клетках от своего короля — и ты с королём её цвета уходите в зал суда. Каждый раунд оба тайно отвечают. Совпало — очко, оба «Покорбить» — сразу 3. Набери 3 за 7 раундов: враг на 15 ходов без техники, а ты с клинком правосудия.',
      looks: [look('Оранжевые', '#ffb12a', 'h0')] },
    yuta: { name: 'Юта', ult: 'Authentic Mutual Love', passive: 'Копия', about: 'Первое убийство фигуры чужого короля открывает его технику для «Копирования».', title: 'AUTHENTIC MUTUAL LOVE', sound: 'domain_yuta.mp3',
      note: 'Раз в 20 своих ходов за 6 душ: ульта на 10 ходов — сначала домен на 6, потом ещё 4 без купола. В домене ходят все и лежат катаны с техниками королей: берёт только Юта, по одной. «Копирование» отдыхает 8 ходов, ульта сбрасывает отдых и снижает его до 3, а технику можно выбирать самому.',
      looks: [look('Розовые', '#ff7ac6', 'y0')] }
  };
  const PIECES = { P: 'Пешка', N: 'Конь', B: 'Слон', R: 'Ладья', Q: 'Ферзь' };
  let A = null, chosen = null, waiting = false, armed = 0, mp = null, mm = false;
  const seen = new Set();
  const mine = () => { const S = A.state(); return S && S.chars && S.chars[S.human] ? CHARS[S.chars[S.human]] : null; };

  /* ---- панель ульты ---- */
  function ultButton() {
    const S = A.state(), o = S.human, ch = S.chars[o], c = CHARS[ch], open = (S.domain || []).some(a => a.o === o), why = A.ultWhy(o), off = !A.myTurn() || !!why;
    const close = open && ch !== 'sukuna' && ch !== 'yuta', label = close ? (Date.now() < armed ? 'Нажми ещё раз' : '0.2 домейн') : c.ult;
    return '<button class="ultb ' + ch + (off ? '' : ' ready') + (close ? ' close' : '') + '" style="--c:' + A.SIDE[o].col + '" data-a="ult"' + (off ? ' disabled' : '') + '><i style="height:' + Math.round(S.ult[o] / A.ULT[ch].every * 100) + '%"></i><b>' + label + '</b></button>';
  }
  function panel() {
    const S = A.state(), c = mine(); if (!c || !S.alive[S.human]) return '';
    const o = S.human, ch = S.chars[o], u = A.ULT[ch], d = (S.domain || []).find(a => a.o === o), why = A.ultWhy(o), lost = A.sealed(o), court = S.court, sw = S.sword && S.sword[o];
    let h = '<div class="fult" style="--c:' + A.SIDE[o].col + '"><h4>' + c.name + '</h4><small>Пассивка: ' + c.passive + '</small>' + (c.about ? '<small>' + c.about + '</small>' : '') + ultButton();
    h += '<small>' + (lost ? '⛓ Техника отобрана. Ходов осталось: ' + S.seal[o] : ch === 'yuta' && A.boosted(o) ? '' : d ? 'Домен открыт, ходов осталось: ' + d.left : court && court.o === o ? 'Идёт суд. Раундов осталось: ' + court.left : 'Заряд ' + S.ult[o] + '/' + u.every + ' · души ' + Math.min(S.souls[o], u.souls) + '/' + u.souls + (why && S.ult[o] >= u.every && S.souls[o] >= u.souls ? ' · ' + why : '')) + '</small>';
    if (ch === 'higuruma' && !lost) h += '<button class="sideb" data-a="fine"' + (A.myTurn() && A.canFine(o) ? '' : ' disabled') + '>🧾 Выписать штраф' + (S.fineCd[o] > 0 ? ' ⏳' + S.fineCd[o] : '') + '</button>';
    if (ch === 'yuta') h += copyPanel(o);
    if (sw) h += '<button class="sideb sword" data-a="sword"' + (A.myTurn() && !sw.cd && !S.dphase ? '' : ' disabled') + '>' + SWORD + '<span>Клинок правосудия' + (sw.cd ? ' ⏳' + sw.cd : '') + '</span></button><small>Клинок горит ходов: ' + sw.left + '</small>';
    if (S.free === o && A.myTurn()) h += '<small><b>Нажми на любую фигуру на доске</b></small><button data-a="dskip">Не превращать</button>';
    return h + '</div>';
  }

  function bladeButtons(o) {
    const S = A.state(), k = S.blade && S.blade[o]; if (!k) return '';
    const off = A.myTurn() && S.dphase ? '' : ' disabled';
    return '<button class="sideb blade" data-a="blade"' + off + '>🗡 Катана: ' + A.TECH[k] + '</button>' + (k === 'higuruma' ? '<button class="sideb blade" data-a="blade:self"' + off + '>⭐ Катана на себя</button>' : '');
  }
  function copyPanel(o) {
    const S = A.state(), m = A.yk(o), t = A.tech(o), d = (S.domain || []).find(a => a.o === o && a.k === 'yuta'), on = A.boosted(o), off = A.myTurn() && !A.copyWhy(o) ? '' : ' disabled';
    const wait = m.cd > 0 ? ' ⏳' + m.cd : '';
    const b = (v, label) => '<button class="sideb copy" data-a="copy:' + v + '"' + off + '>' + label + wait + '</button>';
    let h = '';
    if (on) {                                                  // шкала ульты: купол и ходы после него
      const u = A.ULT.yuta.left, after = 4, left = d ? d.left + after : m.after;
      h += '<div class="ybar">' + Array.from({ length: u + after }, (_, k) => '<i class="' + (k < u ? 'dome' : 'free') + (k >= u + after - left ? ' on' : '') + '"></i>').join('') + '</div><small class="ycap">' + (d ? '💗 Домен: ' + d.left + ' · потом ещё ' + after : '⚔️ Ульта без купола: ' + m.after) + '</small>';
    }
    h += '<small>' + (m.got.length ? 'Скопировано: ' + m.got.map(c => A.TECH[c]).join(', ') : 'Пока ничего не скопировано') + '</small>';
    h += !t ? b('x', '💗 Копирование') : t === 'gojo' ? b('b', '🔵 Синий') + b('r', '🔴 Красный') : b({ sukuna: 's', mahito: 'm', higuruma: 'h' }[t], '💗 Копирование: ' + A.TECH[t]);
    if (on && m.got.length) h += '<small>Выбор копирования (ход не тратит):</small><div class="ypick">' + m.got.map(c => '<button data-a="yk:' + c + '"' + (c === t ? ' class="on"' : '') + (A.myTurn() ? '' : ' disabled') + '>' + A.TECH[c] + '</button>').join('') + '</div>';
    return h + bladeButtons(o);
  }

  /* ---- клинок и зал суда ---- */
  const SWORD = '<svg class="jsword" viewBox="0 0 60 200"><path d="M30 2L46 30 40 140H20L14 30Z" fill="#fff6b8" stroke="#ffc400" stroke-width="5" stroke-linejoin="round"/><path d="M30 14V134" stroke="#ffd83a" stroke-width="5"/><path d="M4 140H56L48 154H12Z" fill="#ffc400" stroke="#7a4b00" stroke-width="2"/><rect x="24" y="154" width="12" height="30" fill="#7a4b00"/><circle cx="30" cy="190" r="9" fill="#ffc400" stroke="#7a4b00" stroke-width="2"/></svg>';
  const HALL = (() => {                                       // зал суда: лучи, колонны, весы, гильотина, кафедры
    let h = '<defs><radialGradient id="hl" cx="50%" cy="18%" r="80%"><stop offset="0" stop-color="#fff1b0"/><stop offset=".28" stop-color="#d98e1c"/><stop offset=".65" stop-color="#4a2405"/><stop offset="1" stop-color="#0d0602"/></radialGradient></defs><rect width="100" height="100" fill="url(#hl)"/>';
    for (let k = -4; k <= 4; k++) h += '<path d="M50 6L' + (50 + k * 17) + ' 100h9Z" fill="#ffe9a0" opacity=".07"/>';
    for (const x of [3, 14, 81, 92]) h += '<rect x="' + x + '" y="8" width="5" height="70" fill="#1c0d02"/><rect x="' + (x - 1) + '" y="8" width="7" height="3" fill="#6b4310"/>';
    h += '<g stroke="#180b02" stroke-width="1.2" fill="none"><path d="M50 9v22M33 14h34M33 14l-6 12M33 14l6 12M67 14l-6 12M67 14l6 12"/><path d="M26 26q7 6 14 0zM60 26q7 6 14 0z" fill="#180b02"/></g>';
    h += '<g fill="#140901" opacity=".9"><rect x="42" y="30" width="2" height="30"/><rect x="56" y="30" width="2" height="30"/><rect x="42" y="29" width="16" height="3"/><path d="M44 36h12v5l-12 5z" fill="#cfc6b4" opacity=".55"/></g>';
    h += '<path d="M28 62h44v14H28z" fill="#3a1c05" stroke="#b9832b" stroke-width=".8"/><path d="M0 78h100v22H0z" fill="#1a0b02"/>';
    for (let x = 2; x < 100; x += 6) h += '<rect x="' + x + '" y="74" width="2" height="10" fill="#6b4310"/>';
    h += '<path d="M0 74h100" stroke="#d9a441" stroke-width="1.5"/>';
    return '<svg class="dstars" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">' + h + '</svg>';
  })();
  function courtView() {
    const S = A.state(), wrap = A.root().querySelector('.fwrap'), o = S.human; let box = wrap.querySelector('.fcourt');
    if (!(S.court && A.myTurn() && S.dphase && A.courtPending(o))) { if (box) box.remove(); }
    else {
      const c = S.court, judge = c.o === o;
      if (!box) { box = document.createElement('div'); box.className = 'fcourt'; box.innerHTML = HALL + '<div class="cin"></div>'; wrap.appendChild(box); box.animate([{ opacity: 0, transform: 'scale(1.2)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 600 }); }
      const dots = '●'.repeat(c.score) + '○'.repeat(Math.max(0, A.COURT.need - c.score));
      const h = '<div class="chead"><b>⚖️ Зал суда</b><span>' + A.SIDE[c.o].name + ' vs ' + A.SIDE[c.t].name + '</span></div>' +
        '<div class="cfine"><small>Обвинение</small><b data-noi18n>' + c.fine + '</b></div>' +
        '<div class="cscore">' + dots + '<small>Раундов осталось: ' + c.left + '</small></div>' +
        '<div class="crole">' + (judge ? 'Ты обвинитель: угадай его ответ.' : 'Тебя судят: не дай совпасть.') + '</div>' +
        '<div class="cbtns">' + A.PLEAS.map((p, k) => '<button data-a="court:' + k + '">' + p + '</button>').join('') + '</div>';
      const inner = box.querySelector('.cin'); if (inner._h !== h) { inner._h = h; inner.innerHTML = h; }
    }
    let tag = wrap.querySelector('.ctag');                     // остальным видно, что идёт суд
    if (!S.court) { if (tag) tag.remove(); return; }
    if (!tag) { tag = document.createElement('div'); tag.className = 'ctag'; wrap.appendChild(tag); }
    tag.textContent = '⚖️ ' + A.SIDE[S.court.o].name + ' vs ' + A.SIDE[S.court.t].name + ' · ' + S.court.score + '/' + A.COURT.need;
  }

  /* ---- купол на общей доске ---- */
  function domes() {
    const S = A.state(); if (!S.domain || !S.domain.length) return '';
    let h = '';
    for (const a of S.domain) {
      const [r, c] = A.view(a.i), x = c + .5, y = r + .5, col = A.SIDE[a.o].col;
      const fill = { sukuna: '#1c0205', mahito: '#12041f', yuta: '#22041a' }[a.k] || '#02030a';
      const cuts = a.k === 'sukuna' ? [[-1.7, -.9, 1.2, .3], [-.6, 1.5, 1.8, -.7], [-1.9, .7, .4, 1.1]].map(([x1, y1, x2, y2]) => slashSvg(x + x1, y + y1, x + x2, y + y2, .2)).join('') : '';
      h += '<circle cx="' + x + '" cy="' + y + '" r="2.55" fill="' + fill + '" fill-opacity=".92" stroke="' + col + '" stroke-width=".09"/>' + cuts +
        '<ellipse cx="' + (x - .6) + '" cy="' + (y - 1.2) + '" rx="1" ry=".42" fill="#fff" opacity=".07" transform="rotate(-24 ' + (x - .6) + ' ' + (y - 1.2) + ')"/>' +
        '<ellipse cx="' + x + '" cy="' + y + '" rx="2.55" ry=".7" fill="none" stroke="' + col + '" stroke-width=".03" opacity=".35"/>' +
        '<text x="' + x + '" y="' + (y + .2) + '" text-anchor="middle" font-size=".55" font-weight="900" fill="' + col + '">🌌 ' + a.left + '</text>';
    }
    return '<svg class="fdome" viewBox="0 0 14 14">' + h + '</svg>';
  }

  /* ---- внутри домена: у каждого свой мир ---- */
  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const svg = (cls, h) => '<svg class="' + cls + '" viewBox="0 0 100 100" preserveAspectRatio="none">' + h + '</svg>';
  function slashSvg(x1, y1, x2, y2, w) {                      // белый разрез в толстой чёрной обводке, острый с концов
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const blade = k => 'M' + x1 + ' ' + y1 + 'L' + (mx + nx * w * k) + ' ' + (my + ny * w * k) + 'L' + x2 + ' ' + y2 + 'L' + (mx - nx * w * k) + ' ' + (my - ny * w * k) + 'Z';
    return '<path d="' + blade(.5) + '" fill="#fff" stroke="#000" stroke-width="' + w * .45 + '" stroke-linejoin="miter"/>';
  }
  const glyphs = (seed, n, chars, col, lo, hi) => { const r = seeded(seed); let h = ''; for (let k = 0; k < n; k++) h += '<text x="' + (r() * 100).toFixed(1) + '" y="' + (r() * 100).toFixed(1) + '" font-size="' + (3 + r() * 11).toFixed(1) + '" fill="' + col + '" opacity="' + (lo + r() * (hi - lo)).toFixed(2) + '" text-anchor="middle" transform-origin="center">' + chars[Math.floor(r() * chars.length)] + '</text>'; return h; };
  const BACK = {
    gojo: () => { const r = seeded(7); let h = ''; for (let k = 0; k < 90; k++) h += '<circle cx="' + (r() * 100).toFixed(1) + '" cy="' + (r() * 100).toFixed(1) + '" r="' + (.15 + r() * r() * 1.1).toFixed(2) + '" fill="#fff" opacity="' + (.35 + r() * .65).toFixed(2) + '"/>'; return svg('dstars', h); },
    sukuna: () => {                                            // алтарь из рогов, клыков и шахматных теней — всё в красном
      let teeth = ''; for (let x = 0; x < 100; x += 6) teeth += '<path d="M' + x + ' 0l3 ' + (6 + (x * 7) % 9) + 'l3 -' + (6 + (x * 7) % 9) + 'zM' + x + ' 100l3 -' + (5 + (x * 11) % 10) + 'l3 ' + (5 + (x * 11) % 10) + 'z" fill="#2a0004"/>';
      const shrine = '<g fill="#140002" opacity=".85"><path d="M18 34Q50 10 82 34L72 33Q50 20 28 33Z"/><path d="M26 42Q50 26 74 42L66 41Q50 33 34 41Z"/><rect x="31" y="40" width="5" height="48"/><rect x="64" y="40" width="5" height="48"/><path d="M14 36Q6 22 16 8Q15 22 24 30ZM86 36Q94 22 84 8Q85 22 76 30Z"/></g>';
      return svg('dstars', glyphs(13, 26, '♟♞♝♜♛', '#ff1a2a', .08, .3) + shrine + teeth);
    },
    mahito: () => svg('dstars', glyphs(29, 110, '♟♞♝♜♛♟♟', '#d9a6ff', .06, .45)),
    yuta: () => {                                             // поле воткнутых катан под розовым небом
      const r = seeded(41); let h = '';
      for (let k = 0; k < 34; k++) { const x = r() * 100, y = 8 + r() * 86, s = .5 + r() * 1.1; h += '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (r() * 50 - 25).toFixed(0) + ') scale(' + s.toFixed(2) + ')" opacity="' + (.18 + r() * .35).toFixed(2) + '"><path d="M0 -9L1 5H-1Z" fill="#ffe3f3"/><path d="M-2.4 5H2.4V6H-2.4ZM-.7 6H.7V10H-.7Z" fill="#ff7ac6"/></g>'; }
      return svg('dstars', h + glyphs(43, 40, '✦·', '#ffd1ec', .15, .6));
    }
  };
  const HEAD = { yuta: '💗 Взаимная любовь — ходят все', gojo: '🌌 Внутри домена — ходят только короли', sukuna: '⛩ Гробница зла — ходят все', mahito: '🫳 Твой домен — ходи или перекрои фигуру' };
  function slashes(box) {                                     // бесконечные разрезы поверх гробницы
    const layer = box.querySelector('.dcuts'), r = Math.random;
    for (let k = 0; k < 7; k++) {
      const s = document.createElement('div'); s.className = 'dslash'; s.innerHTML = svg('', slashSvg(2, 50, 98, 50, 16));
      s.style.left = (r() * 70 - 5) + '%'; s.style.top = r() * 90 + '%'; s.style.width = (35 + r() * 55) + '%';
      const turn = 'rotate(' + (r() * 140 - 70) + 'deg) ';
      layer.appendChild(s);
      s.animate([{ opacity: 0, transform: turn + 'scaleX(0)' }, { opacity: 1, transform: turn + 'scaleX(1)', offset: .07 }, { opacity: .9, transform: turn + 'scaleX(1.05)', offset: .2 }, { opacity: 0, transform: turn + 'scaleX(1.1)', offset: .32 }, { opacity: 0, transform: turn + 'scaleX(0)' }],
        { duration: 1300 + r() * 1500, delay: r() * 1400, iterations: Infinity });
    }
  }
  function inside(ui) {
    const S = A.state(), wrap = A.root().querySelector('.fwrap'); let box = wrap.querySelector('.fdomv');
    const o = S.human, king = A.CELLS.find(i => S.b[i] && S.b[i].o === o && S.b[i].t === 'K');
    let d = null;
    if (A.myTurn() && S.dphase && S.free == null && !A.courtPending(o)) { const has = a => A.CELLS.some(i => A.inField(a.i, i) && S.b[i] && S.b[i].o === o); d = S.domain.find(a => a.o === o && a.k === 'yuta' && has(a)) || S.domain.find(a => a.k === 'sukuna' && has(a)) || S.domain.find(a => a.k === 'mahito' && has(a)) || S.domain.find(a => a.k === 'yuta' && has(a)) || S.domain.find(a => king != null && A.inField(a.i, king)); }
    if (!d) { mm = false; if (box) box.remove(); return; }
    const kind = d.k || 'gojo';
    if (box && box.dataset.kind !== kind) { box.remove(); box = null; }
    if (!box) {
      box = document.createElement('div'); box.className = 'fdomv ' + kind; box.dataset.kind = kind;
      box.innerHTML = BACK[kind]() + '<div class="dhead"></div><div class="dgrid"></div><div class="dbtns"></div><div class="dcuts"></div>';
      wrap.appendChild(box); if (kind === 'sukuna') slashes(box);
      dragInside(box);
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    }
    const [cr, cc] = A.view(d.i);
    let cells = '';
    for (const i of A.CELLS) {
      if (!A.inField(d.i, i)) continue;
      const [r, c] = A.view(i), p = S.b[i];
      const still = p && p.t !== 'K' && kind === 'gojo';
      const sw = !p && (S.blades || []).find(x => x.i === i);
      cells += '<button class="dc' + (sw ? ' hasblade' : '') + (i === ui.sel ? ' sel' : '') + (ui.targets.includes(i) ? ' tg' : '') + (still ? ' still' : '') + (A.canGo(i) ? ' can' : '') + (p && p.mv ? ' freak' : '') + '" data-a="dc:' + i + '" style="grid-row:' + (r - cr + 3) + ';grid-column:' + (c - cc + 3) + '">' +
        (p ? '<img alt="" draggable="false" src="' + A.art(p.o, p.t) + '">' + (p.mv ? '<i class="stitch"></i>' : '') + (p.stun && p.frozen ? '<em>⭐</em>' : '') + ((kind === 'sukuna' || kind === 'yuta') && p.t !== 'K' ? '<u>' + p.hp + '</u>' : '') : sw ? KATANA + '<s>' + A.TECH[sw.k] + '</s>' : '') + '</button>';
    }
    const owner = d.o === o;
    if (!(owner && kind === 'mahito')) mm = false;
    box.querySelector('.dhead').textContent = kind !== 'mahito' ? HEAD[kind] : !owner ? '🫳 Чужой домен — ходят все' : mm ? '🫳 Нажми фигуру, которую перекроить' : HEAD.mahito;
    box.querySelector('.dgrid').innerHTML = cells;
    box.querySelector('.dbtns').innerHTML = '<button data-a="dskip">' + (A.inShrine(o) ? '🛡 Блок' : '⏸ Не ходить') + '</button>' + (owner && kind === 'mahito' ? '<button data-a="mh:mode"' + (mm ? ' class="on"' : '') + '>🫳 Перекроить</button>' : '') + (owner && kind !== 'sukuna' && kind !== 'yuta' ? ultButton() : '') + (owner && kind === 'yuta' ? bladeButtons(o) : '');
  }

  const KATANA = '<svg class="katana" viewBox="0 0 100 100"><path d="M84 8Q60 28 30 66l8 8Q70 40 84 8Z" fill="#fff" stroke="#ff7ac6" stroke-width="3"/><path d="M22 58L46 82" stroke="#ffd23a" stroke-width="7" stroke-linecap="round"/><path d="M31 73L14 90" stroke="#7a1250" stroke-width="10" stroke-linecap="round"/></svg>';
  function dragInside(box) {                                  // фигуры внутри можно не только нажимать, но и тащить
    const grid = box.querySelector('.dgrid');
    const cell = e => { const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest('.dc'); return c ? +c.dataset.a.split(':')[1] : -1; };
    let from = -1, ghost = null;
    const end = () => { from = -1; if (ghost) ghost.remove(); ghost = null; };
    const move = e => { if (ghost) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; } };
    grid.addEventListener('pointerdown', e => {
      const i = cell(e); end(); if (i < 0 || !A.canGo(i)) return;
      from = i;
      const img = grid.querySelector('[data-a="dc:' + i + '"] img'), w = img.getBoundingClientRect().width, x0 = e.clientX, y0 = e.clientY;
      const follow = ev => {
        if (from < 0) return;
        if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { ghost = document.createElement('img'); ghost.className = 'dghost'; ghost.src = img.getAttribute('src'); ghost.style.width = w + 'px'; document.body.appendChild(ghost); }
        move(ev);
      };
      const up = ev => {
        window.removeEventListener('pointermove', follow); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        const a = from, b = ev.type === 'pointerup' ? cell(ev) : -1; end();
        if (b >= 0 && b !== a) A.drag(a, b);                    // без сдвига сработает обычный тап
      };
      window.addEventListener('pointermove', follow); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }

  /* ---- превращение фигуры и конструктор мутанта ---- */
  function morphScreen() {
    const S = A.state(), root = A.root(); let box = root.querySelector('#fmorph');
    if (mp && !A.morphable(mp.i)) mp = null;
    if (!mp) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'fmorph'; root.appendChild(box); }
    const p = S.b[mp.i]; let h;
    if (!mp.edit) {
      h = '<h3>🫳 Во что превратить?</h3><div class="mrow">' + Object.keys(PIECES).filter(t => t !== p.t || p.mv).map(t => '<button data-a="mh:' + t + '"><img alt="" src="' + A.art(p.o, t) + '"><b>' + PIECES[t] + '</b></button>').join('') + '</div>' +
        (p.t === 'P' && p.o === S.turn ? '<button class="mbig" data-a="mh:edit">🧬 Мутировать пешку</button>' : '') + '<button class="mclose" data-a="mh:x">Отмена</button>';
    } else {
      let g = '';
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
        const key = y + '_' + x, mv = mp.mv.includes(key), hit = mp.hit.includes(key);
        g += !y && !x ? '<span class="me"><img alt="" src="' + A.art(p.o, 'P') + '"></span>' : '<button class="' + (mv ? 'mv ' : '') + (hit ? 'hit' : '') + '" data-a="mh:c_' + key + '">' + (mv ? '●' : '') + (hit ? '✖' : '') + '</button>';
      }
      h = '<h3>🧬 Мутация пешки</h3><div class="mtabs"><button data-a="mh:mv"' + (mp.tab === 'mv' ? ' class="on"' : '') + '>● Ход ' + mp.mv.length + '/' + A.MUT.mv + '</button><button data-a="mh:hit"' + (mp.tab === 'hit' ? ' class="on"' : '') + '>✖ Взятие ' + mp.hit.length + '/' + A.MUT.hit + '</button></div>' +
        '<div class="mgrid">' + g + '</div><p>Верх картинки — это верх твоего экрана.</p><button class="mbig" data-a="mh:ok"' + (mp.mv.length ? '' : ' disabled') + '>Сшить</button><button class="mclose" data-a="mh:x">Отмена</button>';
    }
    h = '<div class="mbox">' + h + '</div>';
    if (box._h !== h) { box._h = h; box.innerHTML = h; }
  }
  function morphAct(v) {                                       // возвращает, что сделать, или null
    if (v === 'mode') { mm = !mm; return null; }
    if (!mp) return null;
    if (v === 'x') mp = null;
    else if (PIECES[v]) { const c = { i: mp.i, t: v }; mp = null; return c; }
    else if (v === 'edit') mp.edit = true;
    else if (v === 'mv' || v === 'hit') mp.tab = v;
    else if (v.startsWith('c_')) {
      const key = v.slice(2), list = mp[mp.tab], k = list.indexOf(key);
      if (k >= 0) list.splice(k, 1); else if (list.length < A.MUT[mp.tab]) list.push(key);
    } else if (v === 'ok' && mp.mv.length) {
      const S = A.state();
      const turn = key => { let [y, x] = key.split('_').map(Number); for (let k = 0; k < S.human; k++) [y, x] = [x, -y]; return [y, x]; };   // из «как на экране» в координаты доски
      const c = { i: mp.i, t: 'P', mv: mp.mv.map(turn), hit: mp.hit.map(turn) }; mp = null; return c;
    }
    return null;
  }

  /* ---- мелкие эффекты: души, мясо, разрезы ---- */
  function effect(f) {
    const S = A.state(), board = A.root().querySelector('#fboard'), q = board.getBoundingClientRect(), u = q.width / A.N; if (!u) return;
    if (f.k === 'learn') {                                    // фиолетовая надпись у короля Юты, без рамок
      const [r, c] = A.view(f.i), e = document.createElement('div'); e.className = 'flearn'; e.textContent = A.TECH[f.ch];
      e.style.left = Math.max(90, Math.min(window.innerWidth - 90, q.left + (c + .5) * u)) + 'px'; e.style.top = q.top + r * u + 'px';
      document.body.appendChild(e);
      e.animate([{ transform: 'translate(-50%,0) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-60%) scale(1.15)', opacity: 1, offset: .15 }, { transform: 'translate(-50%,-110%)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-150%)', opacity: 0 }], { duration: 2600, fill: 'forwards' });
      setTimeout(() => e.remove(), 2650); return;
    }
    if (f.k === 'verdict' || f.k === 'fine') {
      const e = document.createElement('div'); e.className = 'fverd ' + f.k;
      e.innerHTML = f.k === 'fine' ? '<div class="stamp">🧾 ШТРАФ<small>' + A.SIDE[f.t].name + (f.n ? ' · −' + f.n : '') + '</small></div>'
        : '<div class="vbox"><div class="vrow"><span><small>' + A.SIDE[f.o].name + '</small><b>' + A.PLEAS[f.j] + '</b></span><i>' + (f.j === f.d ? '=' : '≠') + '</i><span><small>' + A.SIDE[f.t].name + '</small><b>' + A.PLEAS[f.d] + '</b></span></div><div class="vsum">' + (f.score >= A.COURT.need ? 'ВИНОВЕН' : f.left <= 0 ? 'СУД РАСПАЛСЯ' : f.score + '/' + A.COURT.need) + '</div></div>';
      document.body.appendChild(e); const t = f.k === 'fine' ? 1500 : 2300;
      e.animate([{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: t, fill: 'forwards' });
      e.firstChild.animate([{ transform: 'scale(2.4) rotate(-12deg)' }, { transform: 'scale(1) rotate(-4deg)', offset: .16 }, { transform: 'scale(1.04) rotate(-4deg)' }], { duration: t, fill: 'forwards' });
      setTimeout(() => e.remove(), t + 40); return;
    }
    const [r, c] = A.view(f.i), x = q.left + (c + .5) * u, y = q.top + (r + .5) * u;
    const make = (cls, inner, size) => { const e = document.createElement('div'); e.className = 'mfx ' + cls; e.style.left = x + 'px'; e.style.top = y + 'px'; if (size) e.style.width = e.style.height = size + 'px'; if (inner) e.innerHTML = inner; document.body.appendChild(e); return e; };
    const at = k => 'translate(-50%,-50%) ' + k;
    const run = (e, frames, ms) => { e.animate(frames, { duration: ms, fill: 'forwards' }); setTimeout(() => e.remove(), ms + 40); };
    if (f.k === 'aura') {
      run(make('orb aura', '', u * 3), [{ transform: at('scale(.3)'), opacity: 0 }, { transform: at('scale(1)'), opacity: 1, offset: .3 }, { transform: at('scale(2)'), opacity: 0 }], 1200);
    } else if (f.k === 'blue' || f.k === 'red' || f.k === 'cleave') {
      if (f.k === 'cleave') run(make('mcut', svg('', slashSvg(5, 25, 95, 70, 7) + slashSvg(10, 80, 85, 15, 6)), u * 4), [{ transform: at('scale(.5)'), opacity: 0 }, { transform: at('scale(1)'), opacity: 1, offset: .2 }, { transform: at('scale(1.15)'), opacity: 0 }], 800);
      else run(make('orb ' + f.k, '', u * 2.4), [{ transform: at('scale(' + (f.k === 'blue' ? 1.8 : .2) + ')'), opacity: 0 }, { transform: at('scale(1)'), opacity: 1, offset: .35 }, { transform: at('scale(' + (f.k === 'blue' ? .1 : 2.2) + ')'), opacity: 0 }], 900);
    } else if (f.k === 'two' || f.k === 'none') {
      const e = make('msoul ' + f.k, f.k === 'two' ? '<i class="bsoul"></i><i class="bsoul"></i><b>+2</b>' : '<i class="bsoul"></i><b>✖ 0</b>');
      run(e, [{ transform: at('scale(.3)'), opacity: 0 }, { transform: at('scale(1.5)'), opacity: 1, offset: .2 }, { transform: at('translateY(-' + u + 'px) scale(1.2)'), opacity: 1, offset: .75 }, { transform: at('translateY(-' + u * 1.8 + 'px)'), opacity: 0 }], 1800);
    } else if (f.k === 'cut') {
      const e = make('mcut', svg('', slashSvg(5, 25, 95, 70, 7) + slashSvg(10, 80, 85, 15, 6) + slashSvg(30, 8, 62, 96, 5)), u * 5);
      run(e, [{ transform: at('scale(.6)'), opacity: 0 }, { transform: at('scale(1)'), opacity: 1, offset: .12 }, { transform: at('scale(1.04)'), opacity: 1, offset: .5 }, { transform: at('scale(1.1)'), opacity: 0 }], 700);
    } else if (f.k === 'sword') {                              // огромный золотой клинок падает на фигуру
      run(make('mflash', '', u * 6), [{ transform: at('scale(.2)'), opacity: 0 }, { transform: at('scale(.2)'), opacity: 0, offset: .34 }, { transform: at('scale(1)'), opacity: 1, offset: .45 }, { transform: at('scale(1.4)'), opacity: 0 }], 1300);
      const s = make('msword', SWORD); s.style.width = u * 1.7 + 'px';
      run(s, [{ transform: 'translate(-50%,-220%) scale(1.6)', opacity: 0 }, { transform: 'translate(-50%,-190%) scale(1.6)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-86%) scale(1)', opacity: 1, offset: .38 }, { transform: 'translate(-50%,-86%) scale(1)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-80%) scale(1.05)', opacity: 0 }], 1300);
      run(make('mcut gold', svg('', slashSvg(0, 50, 100, 50, 7)), u * 5), [{ transform: at('scaleX(0)'), opacity: 0 }, { transform: at('scaleX(0)'), opacity: 0, offset: .36 }, { transform: at('scaleX(1)'), opacity: 1, offset: .48 }, { transform: at('scaleX(1.2)'), opacity: 0 }], 1300);
    } else if (f.k === 'flesh') {                               // наращивается комом и срастается в новую фигуру
      const lump = make('mflesh', '', u * 1.7); let h = '';
      const rnd = seeded(f.i + 11);
      for (let k = 0; k < 14; k++) { const b = document.createElement('i'); const a = rnd() * 6.3, d = rnd() * 32; b.style.left = 50 + Math.cos(a) * d + '%'; b.style.top = 50 + Math.sin(a) * d + '%'; b.style.width = b.style.height = 24 + rnd() * 30 + '%'; lump.appendChild(b);
        b.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%) scale(1.15)', offset: .45 }, { transform: 'translate(-50%,-50%) scale(.9)', offset: .65 }, { transform: 'translate(-50%,-50%) scale(0)' }], { duration: 1700, delay: rnd() * 180, fill: 'both' }); }
      setTimeout(() => lump.remove(), 2000);
      const show = (t, frames) => run(make('mfig', '<img alt="" src="' + A.art(f.o, t) + '">', u), frames, 1800);
      show(f.from, [{ transform: at('scale(1)'), opacity: 1 }, { transform: at('scale(1.5,.6) skewX(20deg)'), opacity: 1, offset: .25 }, { transform: at('scale(.3)'), opacity: 0, offset: .45 }, { transform: at('scale(.3)'), opacity: 0 }]);
      show(f.to, [{ transform: at('scale(.2)'), opacity: 0 }, { transform: at('scale(.2)'), opacity: 0, offset: .5 }, { transform: at('scale(.7,1.5) skewX(-18deg)'), opacity: 1, offset: .75 }, { transform: at('scale(1)'), opacity: 1 }]);
    }
  }

  /* ---- стадия пика ---- */
  function pickScreen(ui) {
    const S = A.state(), root = A.root(); let box = root.querySelector('#fpick');
    if (!S.pick || ui.sheet) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'fpick'; root.appendChild(box); }
    const o = S.human, spec = !!(ui.net && ui.net.spec), by = id => S.pick.got.indexOf(id);
    if (chosen && by(chosen) >= 0 && by(chosen) !== o) { chosen = null; waiting = false; }   // успели забрать
    const done = S.pick.got[o] || waiting;
    const card = (id, c) => '<button class="pcard' + (chosen === id ? ' on' : '') + '" data-a="pickc:' + id + '"' + (done || spec || by(id) >= 0 ? ' disabled' : '') + ' style="--c:' + c.looks[0].col + '"><img alt="" src="png/wK.png#' + c.looks[0].tint + '"><b>' + c.name + '</b><small>Пассивка: ' + c.passive + '</small><small>Ульта: ' + c.ult + '</small>' + (by(id) >= 0 && by(id) !== o ? '<em>Занят: ' + A.SIDE[by(id)].name + '</em>' : '') + '</button>';
    const who = S.humans.filter(k => k >= 0).map(k => '<span>' + (k === o && !spec ? 'Ты' : '👤 ' + A.SIDE[k].name) + (S.pick.got[k] ? ' ✅' : ' ⏳') + '</span>').join('');
    const h = '<div class="pbox"><h3>Выбери персонажа</h3><p>' + ui.season + '</p><div class="pcards">' + Object.keys(CHARS).map(id => card(id, CHARS[id])).join('') + '</div>' +
      (chosen ? '<p class="pnote">' + (CHARS[chosen].about ? '<b>' + CHARS[chosen].passive + '.</b> <span>' + CHARS[chosen].about + '</span> ' : '') + '<span>' + CHARS[chosen].note + '</span></p>' : '') +
      '<small>Боты выбирают после игроков.</small>' + (spec ? '<p>Игроки выбирают…</p>' : done ? '<p>Выбор подтверждён. Ждём остальных…</p>' : '<button class="pok" data-a="pickok"' + (chosen ? '' : ' disabled') + '>Подтвердить выбор</button>') +
      '<div class="pwho">' + who + '</div><button class="pexit" data-a="menu">☰ Меню</button></div>';
    if (box._h !== h) { box._h = h; box.innerHTML = h; }
  }

  /* ---- заставка для всех: по-английски на любом языке ---- */
  function cutIn(cut) {
    const S = A.state(), col = A.SIDE[cut.o].col, open = cut.k === 'open', who = CHARS[cut.ch || 'gojo'];
    const e = document.createElement('div'); e.className = 'fcut ' + cut.k + ' ' + (cut.ch || 'gojo'); e.setAttribute('data-noi18n', ''); e.style.setProperty('--c', col);
    e.innerHTML = open ? '<div class="cband"><img alt="" src="' + A.art(cut.o, 'K') + '"><div><small>DOMAIN EXPANSION</small><b>' + who.title + '</b></div></div>' : '<div class="cband"><div><b>0.2</b><small>DOMAIN EXPANSION</small></div></div>';
    document.body.appendChild(e);
    const band = e.firstChild, t = open ? 3000 : 2200;
    e.animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: t, fill: 'forwards' });
    band.animate([{ transform: 'translateX(-110%) skewY(-6deg)' }, { transform: 'translateX(0) skewY(-6deg)', offset: .16 }, { transform: 'translateX(3%) skewY(-6deg)', offset: .84 }, { transform: 'translateX(110%) skewY(-6deg)' }], { duration: t, fill: 'forwards', easing: 'ease-out' });
    setTimeout(() => e.remove(), t + 60);
    if (open) { try { const a = new Audio(who.sound); a.volume = .9; const p = a.play(); if (p) p.catch(() => {}); } catch (x) {} }
  }

  return {
    init: api => { A = api; },
    has: id => !!CHARS[id], ids: () => Object.keys(CHARS), charName: id => CHARS[id].name, looks: id => CHARS[id].looks, ultName: id => CHARS[id].ult,
    morphOpen: (i, only) => { mm = false; mp = { i, edit: !!only, only: !!only, tab: 'mv', mv: [], hit: [] }; }, morphAct, morphing: () => mm,
    reset: () => { chosen = null; waiting = false; armed = 0; mp = null; mm = false; },
    choose: id => { if (CHARS[id]) chosen = id; }, chosen: () => chosen, sent: () => { waiting = true; },
    sure: () => { if (Date.now() < armed) { armed = 0; return true; } armed = Date.now() + 3000; return false; },
    busy: S => !!(S.cut && !seen.has(S.cut.id)),
    panel, domes,
    sync(ui) {
      const S = A.state();
      pickScreen(ui); inside(ui); courtView(); morphScreen();
      for (const f of S.mfx || []) if (!seen.has(f.id)) { seen.add(f.id); if (f.ply >= S.ply - 1) effect(f); }
      if (S.cut && !seen.has(S.cut.id)) { seen.add(S.cut.id); cutIn(S.cut); }
    }
  };
})();
