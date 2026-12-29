/* =====================================================================
   Делает способность та фигура, чьими глазами смотришь; цель выбирается прямо в 3D.
   СПОСОБНОСТИ ИСПОЛНИТЕЛЯ («От первого лица», командные режимы)
   Применяются без приказа короля, ход не тратят, у каждой своя перезарядка
   (в ходах своей команды). Числа — в LIST, реплики — в TALK.
   ===================================================================== */
window.FPAbilities = function (H) {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const LIST = {
    step: { ic: '👣', n: 'Шажок', cd: 6, ask: 'куда шагнуть?' },
    stone: { ic: '🪨', n: 'Камень', cd: 2, ask: 'в кого кинуть?' },
    talk: { ic: '💬', n: 'Поболтать', cd: 3, ask: 'с кем?' },
    swap: { ic: '🔁', n: 'Рокировочка', cd: 8, ask: 'с кем поменяться?' },
    heal: { ic: '🩹', n: 'Подлатать', cd: 5, ask: 'кого подлатать?' }
  };
  /* по реплике на каждого: первая, ответ, ещё один ответ */
  const TALK = {
    pawns: [
      ['Ты тоже только вперёд ходишь?', 'А что, можно было назад?!', 'Нельзя. Я узнавал.'],
      ['Дойдём до конца — стану ферзём.', 'А меня с собой возьмёшь?', 'Ферзям друзья не положены… шучу.'],
      ['Мне страшно.', 'Держись за мной.', 'Мы же стоим рядом, а не друг за другом.'],
      ['Что король сказал?', 'Я не слушал.', 'Отлично, я тоже.'],
      ['У тебя выходные бывают?', 'Когда съедят.', 'Мечты, мечты…']
    ],
    enemy: [
      ['Эй, сосед! Может, разойдёмся миром?', 'У меня приказ.', 'У меня тоже. Но давай медленно.'],
      ['Как там у вашего короля?', 'Орёт. А у вашего?', 'Муху гоняет.'],
      ['Ты меня сейчас съешь?', 'Пока не приказали.', 'Фух. Тогда здравствуй.'],
      ['Переходи к нам.', 'А кормят?', 'Картошкой. Иногда.'],
      ['Красивая у тебя клетка.', 'Не подлизывайся.', 'Всё равно красивая.']
    ],
    other: [
      ['Как жизнь на клетке?', 'Квадратная.', 'Понимаю.'],
      ['Прикрой меня, если что.', 'А если не что?', 'Тогда просто стой красиво.'],
      ['Ты мне должен монету.', 'Король забрал все.', 'Опять на лавку потратит.'],
      ['Видел ту муху?', 'Двадцать килограмм!', 'Хорошо, что она к королю.'],
      ['Мы команда?', 'Команда.', 'Тогда ты идёшь первым.']
    ]
  };
  const G = () => H.G(), rc = i => H.rc(i);
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ring = i => { const [r, c] = rc(i); return DIRS.map(([a, b]) => H.valid(r + a, c + b) ? H.at(r + a, c + b) : -1).filter(x => x >= 0); };
  const all = () => G().b.map((p, i) => i);
  const mine = o => all().filter(i => { const p = G().b[i]; return p && p.o === o && p.t !== 'K'; });
  const pawnBad = (i, p) => { if (p.t !== 'P') return false; const [r, c] = rc(i), n = G().n; return H.promo(p.o, r, c) || (p.o % 2 ? c === 0 || c === n - 1 : r === 0 || r === n - 1); };
  const safeSwap = (o, a, b) => { const nb = G().b.slice(); [nb[a], nb[b]] = [nb[b], nb[a]]; return !H.inCheck(nb, o); };
  function targets(o, id, i) {
    const p = G().b[i]; if (!p) return [];
    if (id === 'step') return ring(i).filter(j => !G().b[j] && !pawnBad(j, p) && safeSwap(o, i, j));
    if (id === 'stone') return all().filter(j => { const q = G().b[j]; return q && q.o !== o && H.lit(j); });
    if (id === 'talk') return ring(i).filter(j => { const q = G().b[j]; return q && (q.o === o || H.lit(j)); });   // и свои, и чужие по соседству
    if (id === 'swap') return ring(i).filter(j => { const q = G().b[j]; return q && q.o === o && q.t !== 'K' && !pawnBad(j, p) && !pawnBad(i, q) && safeSwap(o, i, j); });
    if (id === 'heal') return ring(i).filter(j => { const q = G().b[j]; return q && q.o === o && q.t !== 'K' && q.hp < window.Four.rules.hp[q.t]; });
    return [];
  }
  /* делает та фигура, чьими глазами смотришь; остаётся выбрать только цель */
  function start(id) {
    const g = G(), o = g.turn;
    if (g.aimAb && g.aimAb.ab === id) return cancel();
    if (g.acd[o][id] > 0) return H.toast(LIST[id].n + ': перезарядка ещё ' + g.acd[o][id]);
    const from = H.eyeSq(), p = g.b[from];
    if (!p || p.t === 'K') return H.toast('Королём нельзя — переключись на другую фигуру кнопками ◀ ▶');
    const cells = targets(o, id, from);
    if (!cells.length) return H.toast(LIST[id].n + ': этой фигуре сейчас не с кем и некуда.');
    g.aimAb = { ab: id, from, cells }; g.sel = from; g.targets = cells;
    H.face(cells); H.hud(); H.toast(LIST[id].ic + ' ' + LIST[id].ask + ' Нажми прямо на поле.');
  }
  function cancel() { const g = G(); if (!g.aimAb) return; g.aimAb = null; H.reselect(); H.hud(); }
  const title = () => { const u = G().aimAb; return LIST[u.ab].ic + ' ' + LIST[u.ab].ask; };
  const fx = f => G().fxs.push(Object.assign({ t0: Pause.now() }, f));
  const bubble = (a, text, delay) => G().fxs.push({ kind: 'say', a, text, t0: Pause.now() + delay, dur: 2000 });
  function pick(i) {
    const g = G(), u = g.aimAb, o = g.turn; if (!u || !u.cells.includes(i)) return;
    const id = u.ab, a = u.from; g.aimAb = null;
    g.acd[o][id] = LIST[id].cd;
    if (id === 'step') {
      g.b[i] = g.b[a]; g.b[a] = null; g.b[i].moved = true; g.b[i].sink = 0; g.ep = null; g.anim = { from: a, to: i, t0: Pause.now() };
      H.land(i, o);
    } else if (id === 'swap') { [g.b[a], g.b[i]] = [g.b[i], g.b[a]]; g.b[a].moved = g.b[i].moved = true; g.ep = null; g.anim = { from: a, to: i, t0: Pause.now() }; }
    else if (id === 'stone') {
      fx({ kind: 'orb', a, b: i, color: '#9a9a9a', dur: 500 });
      g.fxs.push({ kind: 'num', a: i, text: '-0.0002', color: '#ddd', t0: Pause.now() + 500, dur: 1300 });
      bubble(i, H.pick(PHRASES.lose.any), 500);
    } else if (id === 'talk') {
      const lines = H.pick(TALK[g.b[i].o !== o ? 'enemy' : g.b[a].t === 'P' && g.b[i].t === 'P' ? 'pawns' : 'other']);
      lines.forEach((t, k) => bubble(k % 2 ? i : a, t, k * 2000));
    } else { g.b[i] = Object.assign({}, g.b[i], { hp: g.b[i].hp + 1 }); fx({ kind: 'burst', a: i, color: '#4cd137', dur: 700 }); g.fxs.push({ kind: 'num', a: i, text: '+1', color: '#4cd137', t0: Pause.now(), dur: 1200 }); }
    if (id === 'step' || id === 'swap') g.eye = i;                 // остаёшься той же фигурой, уже на новой клетке
    H.reselect();
    H.say(LIST[id].ic + ' ' + H.SIDE[o].name + ': ' + LIST[id].n);
    H.hud();
  }
  function barHtml(o) {
    return Object.entries(LIST).map(([id, a]) => { const cd = G().acd[o][id] || 0; return '<button data-p="ab:' + id + '"' + (G().aimAb && G().aimAb.ab === id ? ' class="on"' : cd ? ' class="cool"' : '') + '><span>' + a.ic + '</span><small>' + (cd ? '⏳' + cd : a.n) + '</small></button>'; }).join('');
  }
  return { LIST, start, pick, cancel, title, barHtml, targets };
};
