/* =====================================================================
   ГОЛУБИНАЯ ПОЧТА и mr. HandSon✌ — король в кепочке, которого нет на доске.
   Числа ниже можно менять: need — какая дружба нужна (0..100), cost — сколько дружбы тратится
   ===================================================================== */
window.Mail = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const RULES = { start: 10, decay: .5, flight: 2, randomLetter: .07 };
  const WISHES = {
    money:  { ic: '🪙', name: 'Подкинь монет',            need: 30, cost: 15 },
    food:   { ic: '🍗', name: 'Накорми меня',             need: 20, cost: 10 },
    mood:   { ic: '🎉', name: 'Развесели, скучно',        need: 15, cost: 8 },
    mana:   { ic: '💠', name: 'Наполни ману',             need: 25, cost: 10 },
    light:  { ic: '💡', name: 'Включи свет',              need: 25, cost: 10 },
    heal:   { ic: '💚', name: 'Вылечи мои фигуры',        need: 35, cost: 18 },
    strike: { ic: '⚔️', name: 'Убери вражескую фигуру',   need: 60, cost: 35 },
    revive: { ic: '✨', name: 'Верни мою павшую фигуру',  need: 75, cost: 45 }
  };
  const GIFTS = {
    sushki:  { ic: '🥨', name: 'Связка сушек',       price: 3,  favor: 4 },
    tea:     { ic: '🫖', name: 'Чай с малиной',      price: 6,  favor: 9 },
    cap:     { ic: '🧢', name: 'Новая кепочка',      price: 12, favor: 18, once: true },
    sneaker: { ic: '👟', name: 'Золотые кроссовки',  price: 20, favor: 28, once: true }
  };
  const YES = ['Ладно, уважил. Делаю.', 'Для своих не жалко. Держи.', 'Кепку поправил — и готово.'];
  const NO = ['Сегодня настроения нет. Загляни с сушками.', 'Я подумал. Нет.', 'Голубь твой хороший, а просьба — не очень.'];
  const RANDOM = [
    ['mr. HandSon✌', 'Как сам? Я тут кепку стирал. Пиши, не пропадай.'],
    ['mr. HandSon✌', 'Слышал, у тебя пешки без дела стоят. Я бы одну принял…'],
    ['Бабушка', 'Внучек, поел? Голубя тоже покорми.'],
    ['Реклама', 'ГОЛУБИ ОПТОМ. Купи двух — третий улетит сам.'],
    ['Неизвестный', 'Перепиши это письмо 7 раз, иначе ладья обидится.']
  ];
  let A = null, tab = 'in', wish = 'mood', note = '';
  const $ = s => document.querySelector(s);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const box = c => { const g = A.G(); if (!g.mail) g.mail = {}; return g.mail[c] || (g.mail[c] = { favor: RULES.start, letters: [], flight: null, gifts: {} }); };
  const favor = (c, d) => { const m = box(c); m.favor = Math.max(0, Math.min(100, m.favor + d)); };
  const level = v => v >= 75 ? 'лучший друг' : v >= 60 ? 'кореш' : v >= 35 ? 'приятель' : v >= 15 ? 'знакомый' : 'кто ты вообще?';
  const hearts = v => { const n = Math.min(5, Math.ceil(v / 20)); return '♥'.repeat(n) + '♡'.repeat(5 - n); };
  const open = () => $('#mpanel').classList.contains('open');

  function pigeon() {
    const e = document.createElement('div'); e.className = 'pigeon'; e.innerHTML = '<span>🕊️</span><i>✉️</i>';
    e.style.top = (12 + Math.random() * 35) + '%'; document.body.appendChild(e); setTimeout(() => e.remove(), 2600);
  }
  /* любое письмо игроку приносит голубь */
  function deliver(c, from, text) {
    const m = box(c); m.letters.unshift({ from, text, unread: true }); if (m.letters.length > 20) m.letters.pop();
    if (c === A.G().player) pigeon();
  }
  function send() {
    if (!A.myTurn()) { A.toast('Голубя отправляют в свой ход.'); return; }
    const c = A.G().player, m = box(c);
    if (m.flight) { A.toast('Голубь ещё в пути.'); return; }
    m.flight = { wish, left: RULES.flight, note: note.trim().slice(0, 140) }; note = '';
    pigeon(); A.toast('🕊️ Письмо улетело. Ответ через ' + RULES.flight + ' хода.'); A.renderAll();
  }
  function answer(c) {
    const m = box(c), f = m.flight, w = WISHES[f.wish]; m.flight = null;
    const chance = m.favor < w.need ? 0 : Math.min(.95, .55 + (m.favor - w.need) / 100);
    if (Math.random() >= chance) { favor(c, -2); deliver(c, 'mr. HandSon✌', (m.favor < w.need ? 'Мы ещё не настолько дружим. ' : '') + pick(NO)); return; }
    const done = A.wish(f.wish, c);
    if (done === true) { favor(c, -w.cost); deliver(c, 'mr. HandSon✌', pick(YES) + ' (' + w.name.toLowerCase() + ')'); }
    else deliver(c, 'mr. HandSon✌', done);                       // выполнять нечего: дружба не тратится
  }
  /* в конце хода игрока color */
  function step(color) {
    if (!A.on()) return;
    const m = box(color); favor(color, -RULES.decay);
    if (m.flight && --m.flight.left <= 0) answer(color);
    else if (Math.random() < RULES.randomLetter) { const [from, text] = pick(RANDOM); deliver(color, from, text); }
  }
  function offer(kind, id) {
    if (!A.myTurn()) { A.toast('Подношения — в свой ход.'); return; }
    const g = A.G(), c = g.player, m = box(c);
    if (kind === 'coins') { if (g.money[c] < 5) return A.toast('Нужно 5 монет.'); g.money[c] = A.r2(g.money[c] - 5); favor(c, 8); }
    if (kind === 'shards') { if (g.shards[c] < 3) return A.toast('Нужно 3 кристалла.'); g.shards[c] = A.r2(g.shards[c] - 3); favor(c, 7); }
    if (kind === 'gift') {
      const x = GIFTS[id]; if (x.once && m.gifts[id]) return;
      if (g.money[c] < x.price) return A.toast('Не хватает монет: нужно ' + x.price + '.');
      g.money[c] = A.r2(g.money[c] - x.price); m.gifts[id] = true; favor(c, x.favor);
    }
    if (kind === 'pawn') { $('#mpanel').classList.remove('open'); if (!A.sacrifice()) $('#mpanel').classList.add('open'); return; }
    pigeon(); A.toast('🕊️ Подарок отправлен mr. HandSon✌.'); A.renderAll();
  }
  function pawnDone(c) { favor(c, 18); deliver(c, 'mr. HandSon✌', 'Пешка дошла. Пристроил к делу. Уважаю.'); }

  function body(c) {
    const m = box(c);
    if (tab === 'in') return m.letters.length ? m.letters.map(l => '<div class="letter' + (l.unread ? ' new' : '') + '"><b>' + esc(l.from) + '</b><p>' + esc(l.text) + '</p></div>').join('') : '<p class="mdim">Ящик пуст. Голуби пока не прилетали.</p>';
    if (tab === 'write') {
      if (m.flight) return '<p>🕊️ Голубь в пути: «' + WISHES[m.flight.wish].name + '». Ответ через ходов: <b>' + m.flight.left + '</b></p>';
      return '<div class="paper"><p>Уважаемый mr. HandSon✌!</p>' + Object.entries(WISHES).map(([id, w]) => '<button class="wish' + (wish === id ? ' on' : '') + '" data-wish="' + id + '"><i>' + w.ic + '</i><span>' + w.name + '<small>нужна дружба ' + hearts(w.need) + '</small></span></button>').join('') +
        '<textarea id="mnote" maxlength="140" placeholder="приписка от себя (по желанию)">' + esc(note) + '</textarea><button class="msend" data-send>🕊️ Отправить</button></div>';
    }
    const off = (kind, ic, name, sub, id) => '<button class="wish" data-offer="' + kind + '"' + (id ? ' data-id="' + id + '"' : '') + '><i>' + ic + '</i><span>' + name + '<small>' + sub + '</small></span></button>';
    return off('coins', '🪙', 'Дать деньги', '5 монет') + off('shards', '💜', 'Скинуть кристаллы', '3 кристалла') + off('pawn', '♟', 'Принести пешку в жертву', 'уходит с доски навсегда, тратит ход') +
      '<h4>Подарки</h4>' + Object.entries(GIFTS).map(([id, x]) => x.once && m.gifts[id] ? '<div class="mdim">' + x.ic + ' ' + x.name + ' — уже подарено</div>' : off('gift', x.ic, x.name, x.price + ' монет', id)).join('');
  }
  function render() {
    const btn = $('#mtab'), pan = $('#mpanel'), g = A.G();
    const live = !!g && A.on();
    btn.classList.toggle('hidden', !live); if (!live) { pan.classList.remove('open'); return; }
    const c = g.player, m = box(c), n = m.letters.filter(l => l.unread).length;
    btn.innerHTML = '📮 ПОЧТА' + (n ? '<em>' + n + '</em>' : '');
    if (!open()) return;
    if (tab === 'in') n && setTimeout(() => m.letters.forEach(l => { l.unread = false; }), 0);
    const typing = document.activeElement && document.activeElement.id === 'mnote';
    if (typing) return;
    const png = A.png + (c === 1 ? 'b' : 'w') + 'K.png';                  // mr. HandSon✌ — из чужой масти, чтобы не путать со своим
    $('#mbody').innerHTML = '<div class="hen"><div class="hking"><img alt="" src="' + png + '"><span>🧢</span></div><div><b>mr. HandSon✌</b><small>' + level(m.favor) + '</small><div class="fbar"><i style="width:' + m.favor + '%"></i></div><small class="hh">' + hearts(m.favor) + '</small></div></div>' +
      '<div class="mtabs">' + [['in', 'Ящик' + (n ? ' (' + n + ')' : '')], ['write', 'Написать'], ['gift', 'Подношения']].map(([id, t]) => '<button data-mtab="' + id + '" class="' + (tab === id ? 'on' : '') + '">' + t + '</button>').join('') + '</div>' + body(c);
  }
  function init(api) {
    A = api;
    $('#mtab').onclick = () => { $('#mpanel').classList.add('open'); tab = box(A.G().player).letters.some(l => l.unread) ? 'in' : tab; render(); };
    $('#mclose').onclick = () => { $('#mpanel').classList.remove('open'); render(); };
    $('#mbody').addEventListener('input', e => { if (e.target.id === 'mnote') note = e.target.value; });
    $('#mbody').addEventListener('click', e => {
      const t = e.target.closest('[data-mtab],[data-wish],[data-send],[data-offer]'); if (!t || A.G().over) return;
      const d = t.dataset;
      if (d.mtab) tab = d.mtab; else if (d.wish) wish = d.wish; else if (d.offer) return offer(d.offer, d.id); else return send();
      render();
    });
  }
  return { init, render, step, pawnDone, deliver, close: () => $('#mpanel').classList.remove('open') };
})();
