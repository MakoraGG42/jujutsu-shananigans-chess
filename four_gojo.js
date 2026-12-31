/* Персонажи «на четверых»: стадия пика, панель ульты, купол, вид внутри домена, заставка.
   Правила (ходы, урон, заряд) лежат в four.js — здесь только то, что видно. */
window.FourChar = (() => {
  const CHARS = {
    gojo: { name: 'Годжо', ult: 'Бесконечная пустота', passive: 'нет',
      note: 'Раз в 33 своих хода за 6 душ король раскрывает домен на 5 ходов. Внутри ходят только короли, снаружи — чёрный купол. Второе нажатие закрывает домен и оглушает всех в 5 клетках от короля.',
      looks: [{ name: 'Голубые', col: '#6fd3ff', tint: 't0' }, { name: 'Синие', col: '#4f86ff', tint: 't1' }, { name: 'Бирюзовые', col: '#3fe0c5', tint: 't2' }, { name: 'Лазурные', col: '#bfe9ff', tint: 't3' }] }
  };
  let A = null, chosen = null, waiting = false, armed = 0;
  const seen = new Set();
  const mine = () => { const S = A.state(); return S && S.chars && S.chars[S.human] ? CHARS[S.chars[S.human]] : null; };

  /* ---- панель ульты ---- */
  function ultButton() {
    const S = A.state(), o = S.human, open = (S.domain || []).some(a => a.o === o), why = A.ultWhy(o), off = !A.myTurn() || !!why;
    const label = open ? (Date.now() < armed ? 'Нажми ещё раз' : '0.2 домейн') : 'Бесконечная пустота';
    return '<button class="ultb' + (off ? '' : ' ready') + (open ? ' close' : '') + '" data-a="ult"' + (off ? ' disabled' : '') + '><i style="height:' + Math.round(S.ult[o] / A.ULT.every * 100) + '%"></i><b>' + label + '</b></button>';
  }
  function panel() {
    const S = A.state(), c = mine(); if (!c || !S.alive[S.human]) return '';
    const o = S.human, d = (S.domain || []).find(a => a.o === o), why = A.ultWhy(o);
    return '<div class="fult" style="--c:' + A.SIDE[o].col + '"><h4>' + c.name + '</h4><small>Пассивка: ' + c.passive + '</small>' + ultButton() +
      '<small>' + (d ? 'Домен открыт, ходов осталось: ' + d.left : 'Заряд ' + S.ult[o] + '/' + A.ULT.every + ' · души ' + Math.min(S.souls[o], A.ULT.souls) + '/' + A.ULT.souls + (why && S.ult[o] >= A.ULT.every && S.souls[o] >= A.ULT.souls ? ' · ' + why : '')) + '</small></div>';
  }

  /* ---- купол на общей доске ---- */
  function domes() {
    const S = A.state(); if (!S.domain || !S.domain.length) return '';
    let h = '';
    for (const a of S.domain) {
      const [r, c] = A.view(a.i), x = c + .5, y = r + .5, col = A.SIDE[a.o].col;
      h += '<circle cx="' + x + '" cy="' + y + '" r="2.55" fill="#02030a" fill-opacity=".9" stroke="' + col + '" stroke-width=".09"/>' +
        '<ellipse cx="' + (x - .6) + '" cy="' + (y - 1.2) + '" rx="1" ry=".42" fill="#fff" opacity=".07" transform="rotate(-24 ' + (x - .6) + ' ' + (y - 1.2) + ')"/>' +
        '<ellipse cx="' + x + '" cy="' + y + '" rx="2.55" ry=".7" fill="none" stroke="' + col + '" stroke-width=".03" opacity=".35"/>' +
        '<text x="' + x + '" y="' + (y + .2) + '" text-anchor="middle" font-size=".55" font-weight="900" fill="' + col + '">🌌 ' + a.left + '</text>';
    }
    return '<svg class="fdome" viewBox="0 0 14 14">' + h + '</svg>';
  }

  /* ---- внутри домена: космос и поле 5×5 без углов ---- */
  const stars = (() => { let s = 7, h = ''; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 90; k++) h += '<circle cx="' + (rnd() * 100).toFixed(1) + '" cy="' + (rnd() * 100).toFixed(1) + '" r="' + (.15 + rnd() * rnd() * 1.1).toFixed(2) + '" fill="#fff" opacity="' + (.35 + rnd() * .65).toFixed(2) + '"/>';
    return '<svg class="dstars" viewBox="0 0 100 100" preserveAspectRatio="none">' + h + '</svg>'; })();
  function inside(ui) {
    const S = A.state(), wrap = A.root().querySelector('.fwrap'); let box = wrap.querySelector('.fdomv');
    const o = S.human, king = A.CELLS.find(i => S.b[i] && S.b[i].o === o && S.b[i].t === 'K');
    const d = A.myTurn() && S.dphase && king != null ? S.domain.find(a => A.inField(a.i, king)) : null;
    if (!d) { if (box) box.remove(); return; }
    const born = !box; if (born) { box = document.createElement('div'); box.className = 'fdomv'; wrap.appendChild(box); }
    const [cr, cc] = A.view(d.i);
    let cells = '';
    for (const i of A.CELLS) {
      if (!A.inField(d.i, i)) continue;
      const [r, c] = A.view(i), p = S.b[i];
      cells += '<button class="dc' + (i === ui.sel ? ' sel' : '') + (ui.targets.includes(i) ? ' tg' : '') + (p && p.t !== 'K' ? ' still' : '') + '" data-a="dc:' + i + '" style="grid-row:' + (r - cr + 3) + ';grid-column:' + (c - cc + 3) + '">' +
        (p ? '<img alt="" draggable="false" src="' + A.art(p.o, p.t) + '">' + (p.stun && p.frozen ? '<em>⭐</em>' : '') : '') + '</button>';
    }
    const open = d.o === o;
    box.innerHTML = stars + '<div class="dhead">🌌 Внутри домена — ходят только короли</div><div class="dgrid">' + cells + '</div><div class="dbtns"><button data-a="dskip">⏸ Не ходить</button>' + (open ? ultButton() : '') + '</div>';
    if (born) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
  }

  /* ---- стадия пика ---- */
  function pickScreen(ui) {
    const S = A.state(), root = A.root(); let box = root.querySelector('#fpick');
    if (!S.pick || ui.sheet) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'fpick'; root.appendChild(box); }
    const o = S.human, spec = !!(ui.net && ui.net.spec), done = S.pick.got[o] || waiting;
    const card = (id, c) => '<button class="pcard' + (chosen === id ? ' on' : '') + '" data-a="pickc:' + id + '"' + (done || spec ? ' disabled' : '') + ' style="--c:' + c.looks[0].col + '"><img alt="" src="png/wK.png#t0"><b>' + c.name + '</b><small>Пассивка: ' + c.passive + '</small><small>Ульта: ' + c.ult + '</small></button>';
    const locked = '<div class="pcard lock"><i>?</i><b>Скоро</b></div>';
    const who = S.humans.filter(k => k >= 0).map(k => '<span>' + (k === o && !spec ? 'Ты' : '👤 ' + A.SIDE[k].name) + (S.pick.got[k] ? ' ✅' : ' ⏳') + '</span>').join('');
    const h = '<div class="pbox"><h3>Выбери персонажа</h3><p>' + ui.season + '</p><div class="pcards">' + card('gojo', CHARS.gojo) + locked + locked + locked + '</div>' +
      (chosen ? '<p class="pnote">' + CHARS[chosen].note + '</p>' : '') +
      (spec ? '<p>Игроки выбирают…</p>' : done ? '<p>Выбор подтверждён. Ждём остальных…</p>' : '<button class="pok" data-a="pickok"' + (chosen ? '' : ' disabled') + '>Подтвердить выбор</button>') +
      '<div class="pwho">' + who + '</div><button class="pexit" data-a="menu">☰ Меню</button></div>';
    if (box._h !== h) { box._h = h; box.innerHTML = h; }
  }

  /* ---- заставка для всех: по-английски на любом языке ---- */
  function cutIn(cut) {
    const S = A.state(), col = A.SIDE[cut.o].col, open = cut.k === 'open';
    const e = document.createElement('div'); e.className = 'fcut ' + cut.k; e.setAttribute('data-noi18n', ''); e.style.setProperty('--c', col);
    e.innerHTML = open ? '<div class="cband"><img alt="" src="' + A.art(cut.o, 'K') + '"><div><small>DOMAIN EXPANSION</small><b>UNLIMITED VOID</b></div></div>' : '<div class="cband"><div><b>0.2</b><small>DOMAIN EXPANSION</small></div></div>';
    document.body.appendChild(e);
    const band = e.firstChild, t = open ? 3000 : 2200;
    e.animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: t, fill: 'forwards' });
    band.animate([{ transform: 'translateX(-110%) skewY(-6deg)' }, { transform: 'translateX(0) skewY(-6deg)', offset: .16 }, { transform: 'translateX(3%) skewY(-6deg)', offset: .84 }, { transform: 'translateX(110%) skewY(-6deg)' }], { duration: t, fill: 'forwards', easing: 'ease-out' });
    setTimeout(() => e.remove(), t + 60);
    if (open) { try { const a = new Audio('domain.mp3'); a.volume = .9; const p = a.play(); if (p) p.catch(() => {}); } catch (x) {} }
  }

  return {
    init: api => { A = api; },
    has: id => !!CHARS[id], looks: id => CHARS[id].looks,
    reset: () => { chosen = null; waiting = false; armed = 0; },
    choose: id => { if (CHARS[id]) chosen = id; }, chosen: () => chosen, sent: () => { waiting = true; },
    sure: () => { if (Date.now() < armed) { armed = 0; return true; } armed = Date.now() + 3000; return false; },
    busy: S => !!(S.cut && !seen.has(S.cut.id)),
    panel, domes,
    sync(ui) {
      const S = A.state();
      pickScreen(ui); inside(ui);
      if (S.cut && !seen.has(S.cut.id)) { seen.add(S.cut.id); cutIn(S.cut); }
    }
  };
})();
