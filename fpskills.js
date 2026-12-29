/* =====================================================================
   СКИЛЛЫ В РЕЖИМЕ «ОТ ПЕРВОГО ЛИЦА»
   Те же девять навыков, что в обычной игре: названия, цены, урон и перезарядки
   берутся из shop.js. Здесь только механика для этой доски (8×8 и крест) и эффекты в 3D.
   Каждый навык сначала считается на копии доски (plan), потом применяется (apply),
   поэтому оставить своего короля под шахом навыком нельзя.
   ===================================================================== */
window.FPSkills = function (H) {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const DEF = id => SHOP_SKILLS.find(s => s.id === id);
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const SLOTS = 4, COLOR = { red: '#ff3b30', blue: '#3f9bff', fist: '#6fb4ff', balls: '#cfd3d8', rage: '#ff8a1f', soul: '#c77dff', sfire: '#3dff7a', thrust: '#b04cff', slash: '#ff6fb8' };
  const G = () => H.G();
  const rc = i => H.rc(i);
  const off = (i, dr, dc) => { const [r, c] = rc(i); return H.valid(r + dr, c + dc) ? H.at(r + dr, c + dc) : -1; };
  const cheb = (a, b) => { const [r, c] = rc(a), [y, x] = rc(b); return Math.max(Math.abs(r - y), Math.abs(c - x)); };
  const dirOf = (a, b) => { const [r, c] = rc(a), [y, x] = rc(b); return [Math.sign(y - r), Math.sign(x - c)]; };
  const cells = () => G().b.map((p, i) => i).filter(i => { const [r, c] = rc(i); return H.valid(r, c); });
  const pawnBad = (i, p) => { if (!p || p.t !== 'P') return false; const [r, c] = rc(i), n = G().n; return H.promo(p.o, r, c) || (p.o % 2 ? c === 0 || c === n - 1 : r === 0 || r === n - 1); };
  const sim = () => ({ b: G().b.map(p => p && { ...p }), hits: [], kills: [], moved: [], fx: [] });
  const canHurt = p => p && p.t !== 'K' && !p.shield;
  function hit(pl, i, n) {
    const p = pl.b[i]; if (!canHurt(p) || n <= 0) return false;
    p.hp -= n; pl.hits.push({ i, n });
    if (p.hp <= 0) { pl.kills.push({ i, p }); pl.b[i] = null; return true; }
    return false;
  }
  function shift(pl, from, to) {
    if (from === to) return;
    const p = pl.b[from]; pl.b[to] = p; pl.b[from] = null; p.moved = true; p.sink = 0; pl.moved.push({ from, to, p });
  }
  const safe = (pl, o) => !H.inCheck(pl.b, o);
  const foes = (o, from, range, seen) => cells().filter(i => { const p = G().b[i]; return canHurt(p) && p.o !== o && cheb(from, i) <= range && (!seen || H.lit(i)); });
  const mine = o => cells().filter(i => G().b[i] && G().b[i].o === o);
  const walk = (b, from, dr, dc) => { for (let k = 1; ; k++) { const i = off(from, dr * k, dc * k); if (i < 0) return -1; if (b[i]) return i; } };

  /* ---------- расчёт каждого навыка ---------- */
  function ballBounce(o, def, t) {
    let best = -1, bd = 99;
    for (const i of cells()) { const p = G().b[i]; if (i === t || !canHurt(p) || p.o === o) continue; const d = cheb(t, i); if (d > def.bounceRange) continue; if (d + Math.random() * .1 < bd) { bd = d; best = i; } }
    return best;
  }
  function rageFront(o, caster) {                               // клетка «вперёд»
    const p = G().b[caster]; if (!p || p.t === 'K') return null;
    const [dr, dc] = H.DIR[o], i = off(caster, dr, dc); if (i < 0) return null;
    const q = G().b[i];
    if (!q) { if (p.t === 'P' && pawnBad(i, p)) return null; const pl = sim(); shift(pl, caster, i); return safe(pl, o) ? { i, victim: false } : null; }
    return q.o !== o && canHurt(q) && !H.inCheck(G().b, o) ? { i, victim: true } : null;
  }
  const rageDmg = (def, n) => { let d = 1; for (const [th, v] of def.damageSteps) if (n >= th) d = v; const top = def.damageSteps[def.damageSteps.length - 1][0]; if (n > top) d += Math.floor((n - top) / def.extraEvery); return d; };
  function ragePlan(o, def, caster, pts, px, py) {              // px, py — где отпустили (в клетках доски)
    const f = rageFront(o, caster); if (!f) return null;
    const pl = sim(), P = pl.b[caster], V = pl.b[f.i], dmg = rageDmg(def, pts);
    pl.b[caster] = null; pl.b[f.i] = null;
    const dist = i => { const [r, c] = rc(i); return Math.hypot(c + .5 - px, r + .5 - py); };
    const free = cells().filter(i => !pl.b[i]).sort((a, b) => dist(a) - dist(b));
    let dies = V.hp - dmg <= 0;
    for (const c of free.filter(i => !pawnBad(i, P)).slice(0, 16)) {
      pl.b[c] = P;
      let v = -1;
      if (!dies) { v = free.filter(i => i !== c && !pl.b[i] && !pawnBad(i, V)).sort((a, b) => cheb(c, a) - cheb(c, b))[0]; if (v == null) { pl.b[c] = null; continue; } pl.b[v] = V; }
      if (H.inCheck(pl.b, o)) { pl.b[c] = null; if (v >= 0) pl.b[v] = null; continue; }
      P.moved = true; pl.moved.push({ from: caster, to: c, p: P });
      pl.hits.push({ i: dies ? f.i : v, n: dmg });
      if (dies) pl.kills.push({ i: f.i, p: V }); else { V.hp -= dmg; V.moved = true; }
      pl.fx.push(['burst', c], ['burst', dies ? f.i : v]); pl.last = [caster, c];
      return pl;
    }
    return null;
  }
  const PLAN = {
    red(o, d, caster, t) {
      const pl = sim(); hit(pl, t, d.damage);
      for (const [dr, dc] of ORTH) { const i = off(t, dr, dc); if (i >= 0) hit(pl, i, d.splash); }
      pl.fx.push(['orb', caster, t], ['burst', t]); return pl;
    },
    blue(o, d, caster, t, dest) {
      const pl = sim(), p = pl.b[t];
      pl.fx.push(['orb', caster, t]);
      if (p.hp <= d.damage) hit(pl, t, d.damage);
      else { if (dest == null) return null; shift(pl, t, dest); hit(pl, dest, d.damage); pl.fx.push(['orb', t, dest], ['burst', dest]); }
      return pl;
    },
    fist(o, d, caster, t, ok) {
      const pl = sim(); hit(pl, t, ok ? d.successDamage : d.damage);
      pl.fx.push(ok ? ['bolt', caster, t] : ['burst', t]); pl.cd = ok ? 0 : d.cooldown; return pl;
    },
    balls(o, d, caster, t) {
      const pl = sim(), two = ballBounce(o, d, t); hit(pl, t, d.damage); pl.fx.push(['orb', caster, t], ['burst', t]);
      if (two >= 0) { hit(pl, two, d.damage); pl.fx.push(['orb', t, two], ['burst', two]); }
      return pl;
    },
    sfire(o, d, caster, t) {
      const pl = sim(), [dr, dc] = dirOf(caster, t);
      const a = walk(pl.b, caster, dr, dc); if (a < 0) return null;
      pl.fx.push(['orb', caster, a], ['burst', a]); hit(pl, a, d.damage);
      const b = walk(pl.b, caster, dr, dc);
      if (b >= 0) { pl.fx.push(['orb', caster, b, '#b04cff'], ['burst', b, '#b04cff']); hit(pl, b, d.lastDamage); }
      return pl;
    },
    thrust(o, d, caster, t) { const pl = sim(); hit(pl, t, d.damage); pl.fx.push(['burst', t]); return pl; },
    slash(o, d, caster, first, second) {
      const pl = sim(), to = second == null ? first : second, dir = dirOf(second == null ? caster : first, to);
      shift(pl, caster, to);
      const v = off(to, dir[0], dir[1]), black = second != null;
      pl.fx.push(['orb', caster, to]);
      if (v >= 0 && pl.b[v]) { pl.fx.push(black ? ['bolt', to, v] : ['burst', v]); hit(pl, v, black ? d.blackDamage : d.damage); }
      pl.last = [caster, to]; return pl;
    }
  };
  /* Soul Strike: удар приходит позже, от того места, где фигура будет стоять */
  function strikePlan(o, d, from, ur, uc) {
    const pl = sim(), P = pl.b[from], t = off(from, ur, uc); if (t < 0) return null;
    const V = pl.b[t];
    let free = !V;
    if (V) {
      pl.fx.push(['burst', t]);
      if (hit(pl, t, d.hitDamage)) free = true;
      else {
        let cur = t, wall = false;
        for (let k = 1; k <= d.knockback; k++) { const i = off(t, ur * k, uc * k); if (i < 0 || pawnBad(i, V)) { wall = true; break; } cur = i; }
        pl.b[t] = null; free = cur !== t;
        let dead = false;
        if (wall && canHurt(V)) { V.hp -= d.wallDamage; pl.hits.push({ i: cur, n: d.wallDamage }); if (V.hp <= 0) { dead = true; pl.kills.push({ i: cur, p: V }); } }
        if (!dead) {
          const seen = new Set([cur]);
          for (let n = 0; n < 8 && pl.b[cur]; n++) {             // упал на фигуру — ей урон, сам отскакивает дальше
            hit(pl, cur, d.fallDamage);
            if (!pl.b[cur]) break;
            const near = DIRS.map(([r, c]) => off(cur, r, c)).filter(i => i >= 0 && !seen.has(i) && i !== t && i !== from && !pawnBad(i, V));
            const next = near.find(i => !pl.b[i]); const go = next != null ? next : near[0]; if (go == null) break;
            cur = go; seen.add(cur);
          }
          if (pl.b[cur]) return null;
          pl.b[cur] = V; if (cur !== t) pl.moved.push({ from: t, to: cur, p: V });
          V.moved = true; pl.fx.push(['orb', t, cur], ['burst', cur]);
        }
      }
    }
    if (free && !pl.b[t] && !pawnBad(t, P)) { shift(pl, from, t); pl.last = [from, t]; }
    return pl;
  }

  /* ---------- кого можно выбрать ---------- */
  function targets(o, id, caster, seen) {
    const d = DEF(id), p = G().b[caster]; if (!p || p.o !== o) return [];
    const legal = pl => pl && safe(pl, o);
    if (id === 'red' || id === 'balls') return foes(o, caster, d.range, seen).filter(t => legal(PLAN[id](o, d, caster, t)));
    if (id === 'blue') return foes(o, caster, d.range, seen).filter(t => G().b[t].hp <= d.damage ? legal(PLAN.blue(o, d, caster, t)) : blueDests(o, d, caster, t).length > 0);
    if (id === 'fist') return foes(o, caster, d.range, seen).filter(t => legal(PLAN.fist(o, d, caster, t, true)) && legal(PLAN.fist(o, d, caster, t, false)));
    if (id === 'thrust') return foes(o, caster, 1, seen).filter(t => legal(PLAN.thrust(o, d, caster, t)));
    const ring = DIRS.map(([r, c]) => off(caster, r, c)).filter(i => i >= 0);
    if (id === 'sfire') return ring.filter(t => legal(PLAN.sfire(o, d, caster, t)));
    if (id === 'soul') return G().soul[o] ? [] : ring;
    if (id === 'slash') return ring.filter(t => !G().b[t] && !pawnBad(t, p) && legal(PLAN.slash(o, d, caster, t)));
    if (id === 'rage') { const f = rageFront(o, caster); return f ? [f.i] : []; }
    return [];
  }
  const blueDests = (o, d, caster, t) => cells().filter(i => !G().b[i] && cheb(caster, i) <= d.throwRange && !pawnBad(i, G().b[t]) && safe(PLAN.blue(o, d, caster, t, i), o));
  const slashSecond = (o, d, caster, first) => DIRS.map(([r, c]) => off(first, r, c)).filter(i => i >= 0 && i !== caster && !G().b[i] && !pawnBad(i, G().b[caster]) && safe(PLAN.slash(o, d, caster, first, i), o));

  /* ---------- применение ---------- */
  function fxPlay(o, id, list) {
    const now = Pause.now(); let t = now;
    for (const [kind, a, b, col] of list) {
      const color = (kind === 'burst' ? b : col) || COLOR[id];
      if (kind === 'orb') { G().fxs.push({ kind, a, b, color, t0: t, dur: 420 }); t += 300; }
      else if (kind === 'burst') G().fxs.push({ kind, a, color, t0: t, dur: 650 });
      else if (kind === 'bolt') H.bolt(a, b);
    }
    return t;
  }
  function apply(o, id, pl, label) {
    const g = G(), at = fxPlay(o, id, pl.fx);
    g.b = pl.b; g.ep = null;
    for (const h of pl.hits) g.fxs.push({ kind: 'num', a: h.i, text: '-' + h.n, color: COLOR[id], t0: at, dur: 1200 });
    H.say(DEF(id).name + ' — ' + H.SIDE[o].name + (label ? ' ' + label : ''));
    for (const { p } of pl.kills) { H.bury(p); if (p.o !== o) g.money[o] += Math.round(H.VAL[p.t]); H.say('💀 ' + H.SIDE[p.o].name + ': ' + H.PNAME[p.t] + ' уничтожен(а)'); }
    for (const m of pl.moved) if (g.b[m.to]) H.land(m.to, m.p.o);
    if (pl.last) g.last = pl.last;
  }
  /* cast: всё выбрано — тратим перезарядку и, если навык тратит ход, передаём ход */
  function cast(o, slot, pl, label) {
    const g = G(), sl = g.skills[o][slot], d = DEF(sl.id), cd = pl.cd != null ? pl.cd : d.cooldown;
    g.use = null; g.sel = -1; g.targets = []; if (H.isHuman(o)) H.closeBoard();
    if (d.endsTurn) sl.fresh = cd; else sl.cd = cd;
    g.anim = null; apply(o, sl.id, pl, label);
    H.toast(d.name + '!');
    if (d.endsTurn) { g.order = null; g.pending = true; g.quiet = pl.kills.length ? 0 : g.quiet + 1; if (!pl.last) g.last = null; H.finish(o, 1500); }
    else H.hud();
  }
  function endTurn(o) {                                         // конец хода стороны o: перезарядки и отложенный удар
    const g = G();
    for (const sl of g.skills[o]) { if (!sl) continue; if (sl.fresh != null) { sl.cd = sl.fresh; delete sl.fresh; } else if (sl.cd > 0) sl.cd--; }
    const s = g.soul[o]; if (!s || --s.turns > 0) return;
    g.soul[o] = null;
    const from = g.b.findIndex(p => p && p.o === o && p.soul);
    if (from < 0) return;
    delete g.b[from].soul;
    const pl = strikePlan(o, DEF('soul'), from, s.ur, s.uc);
    if (!pl || !safe(pl, o)) return H.say('Soul Strike сорвался');
    apply(o, 'soul', pl); H.toast('Soul Strike!'); H.shake(12);
  }

  /* ---------- человек выбирает на доске ---------- */
  const casters = (o, id) => mine(o).filter(i => targets(o, id, i, true).length);
  function start(slot) {
    const g = G(), o = g.turn, sl = g.skills[o][slot];
    if (!sl) return H.toast('Слот пуст — купи навык в лавке.');
    if (H.hungry(o)) return H.toast('Король голодает — навыки не работают. Накорми его!');
    if (sl.cd > 0) return H.toast('Перезарядка: ещё ' + sl.cd);
    const list = casters(o, sl.id);
    if (!list.length) return H.toast(DEF(sl.id).name + ': сейчас применить некому.');
    g.use = { skill: sl.id, slot, step: 'caster', cells: list };
    H.openBoard();
  }
  function title() {
    const u = G().use, n = DEF(u.skill).name;
    return n + ': ' + ({ caster: 'кем?', target: u.skill === 'soul' || u.skill === 'sfire' ? 'в какую сторону?' : u.skill === 'slash' ? 'куда прыгнуть?' : 'в кого?', dest: 'куда бросить?', second: 'ЕЩЁ РАЗ — чёрная молния!' })[u.step];
  }
  function pick(i) {
    const g = G(), u = g.use, o = g.turn; if (!u || !u.skill || !u.cells.includes(i)) return;
    const d = DEF(u.skill), id = u.skill, slot = u.slot;
    if (u.step === 'caster') {
      if (id === 'rage') return rageGo(o, slot, i);
      u.caster = i; u.step = 'target'; u.cells = targets(o, id, i, true); u.mark = i; return H.hud();
    }
    if (u.step === 'target') {
      const c = u.caster;
      if (id === 'blue' && g.b[i].hp > d.damage) { u.target = i; u.step = 'dest'; u.cells = blueDests(o, d, c, i); u.mark = i; return H.hud(); }
      if (id === 'fist') return fistGo(o, slot, c, i);
      if (id === 'soul') {
        const [ur, uc] = dirOf(c, i), sl = g.skills[o][slot];
        g.b[c].soul = 1; g.soul[o] = { turns: 2, ur, uc }; sl.cd = d.cooldown; g.use = null; H.closeBoard();
        H.say('Soul Strike — ' + H.SIDE[o].name + ': замах, удар после второго хода'); H.toast('Замах! Удар после второго хода.');
        g.fxs.push({ kind: 'burst', a: c, color: COLOR.soul, t0: Pause.now(), dur: 650 }); return H.hud();
      }
      if (id === 'slash') {
        const more = slashSecond(o, d, c, i);
        if (more.length) {
          u.first = i; u.step = 'second'; u.cells = more; u.mark = i; H.hud();
          u.timer = setTimeout(() => { if (G() === g && g.use === u) cast(o, slot, PLAN.slash(o, d, c, i)); }, d.windowMs);
          return;
        }
      }
      return cast(o, slot, PLAN[id](o, d, c, i));
    }
    if (u.step === 'dest') return cast(o, slot, PLAN.blue(o, d, u.caster, u.target, i));
    if (u.step === 'second') { clearTimeout(u.timer); return cast(o, slot, PLAN.slash(o, d, u.caster, u.first, i)); }
  }
  function cancel() {                                           // «Закрыть» на доске; после первого прыжка отменить уже нельзя
    const g = G(), u = g && g.use;
    if (u && u.skill && u.step === 'second') { clearTimeout(u.timer); cast(g.turn, u.slot, PLAN.slash(g.turn, DEF('slash'), u.caster, u.first)); return true; }
    return false;
  }

  /* ---------- мини-игры ---------- */
  function fistGo(o, slot, caster, t) {
    const g = G(), d = DEF('fist');
    g.use = null; H.closeBoard(); g.busy = true; H.hud();
    const box = document.createElement('div'); box.className = 'pfist';
    box.innerHTML = '<p>Divergent Fist: нажми один раз — появится кольцо. Нажми ещё раз, когда оно совпадёт с кругом.</p><div class="pfc"><i class="ring"></i></div>';
    H.root.appendChild(box);
    let stage = 0, t0 = 0, timer = 0;
    const ring = box.querySelector('.ring');
    const done = ok => {
      stage = 9; clearTimeout(timer);
      box.querySelector('p').textContent = ok ? '⚡ ЧЁРНАЯ ВСПЫШКА ⚡' : 'Мимо…';
      setTimeout(() => { box.remove(); if (G() !== g) return; g.busy = false; cast(o, slot, PLAN.fist(o, d, caster, t, ok)); }, 500);
    };
    box.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (stage === 0) {
        stage = 1; t0 = Pause.now(); ring.style.display = 'block';
        ring.animate([{ transform: 'scale(3)', opacity: .2 }, { transform: 'scale(1)', opacity: 1 }], { duration: d.ringMs, easing: 'linear', fill: 'forwards' });
        timer = setTimeout(() => done(false), d.ringMs + d.windowMs / 2);
      } else if (stage === 1) done(Math.abs(Pause.now() - t0 - d.ringMs) <= d.windowMs / 2);
    });
  }
  function rageGo(o, slot, caster) {
    const g = G(), d = DEF('rage'), f = rageFront(o, caster); if (!f) return;
    g.use = null; H.closeBoard();
    if (!f.victim) { const pl = sim(); shift(pl, caster, f.i); pl.fx.push(['burst', f.i]); pl.last = [caster, f.i]; return cast(o, slot, pl); }
    g.busy = true; H.hud();
    const n = g.n, box = document.createElement('div'); box.className = 'prage';
    const src = p => 'png/' + H.SIDE[p.o].sp + p.t + '.png';
    const pos = i => { const [r, c] = rc(i); return { x: c + .5, y: r + .5 }; };
    const style = (x, y) => 'left:' + (x - .5) / n * 100 + '%;top:' + (y - .5) / n * 100 + '%;width:' + 100 / n + '%';
    let h = '';
    for (const i of cells()) { const q = pos(i), p = g.b[i]; h += '<i class="' + (rc(i)[0] + rc(i)[1]) % 2 + '" style="' + style(q.x, q.y) + '"></i>'; if (p && i !== caster && i !== f.i && !H.hidden(i)) h += '<img data-h="' + i + '" alt="" src="' + src(p) + '" style="' + style(q.x, q.y) + '">'; }
    const A = pos(caster), V = pos(f.i);
    h += '<img class="fly v" alt="" src="' + src(g.b[f.i]) + '" style="' + style(V.x, V.y) + '"><img class="fly" alt="" src="' + src(g.b[caster]) + '" style="' + style(A.x, A.y) + '">';
    box.innerHTML = '<h3>Води пальцем — сшибай фигуры!</h3><div class="pr">' + h + '</div><b class="pts">ЯРОСТЬ ×0 · урон ' + rageDmg(d, 0) + '</b><div class="rbar"><i></i></div>';
    H.root.appendChild(box);
    const field = box.querySelector('.pr'), [me, vic] = [box.querySelector('.fly:not(.v)'), box.querySelector('.fly.v')], bar = box.querySelector('.rbar i');
    let p = { x: V.x, y: V.y }, to = { x: V.x, y: V.y }, pts = 0, began = 0, last = Pause.now(); const born = last, hitAt = {};
    const move = e => { e.preventDefault(); const r = field.getBoundingClientRect(); to = { x: Math.max(.5, Math.min(n - .5, (e.clientX - r.left) / r.width * n)), y: Math.max(.5, Math.min(n - .5, (e.clientY - r.top) / r.height * n)) }; if (!began) began = Pause.now(); };
    box.addEventListener('pointerdown', move); box.addEventListener('pointermove', move);
    const frame = now => {
      if (G() !== g) return box.remove();
      if (!began && now - born > 2500) began = now;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const k = 1 - Math.exp(-dt * 14), px = p.x, py = p.y; p = { x: p.x + (to.x - p.x) * k, y: p.y + (to.y - p.y) * k };
      me.style.left = (p.x - .5) / n * 100 + '%'; me.style.top = (p.y - .5) / n * 100 + '%';
      vic.style.left = (px - (p.x - px) * 3 - .5) / n * 100 + '%'; vic.style.top = (py - (p.y - py) * 3 - .5) / n * 100 + '%';
      vic.style.transform = 'rotate(' + (now / 3) % 360 + 'deg)';
      if (began) {
        for (const i of cells()) {
          if (!g.b[i] || i === caster || i === f.i) continue;
          const q = pos(i);
          if (Math.hypot(q.x - p.x, q.y - p.y) > .75 || now - (hitAt[i] || -1e9) < d.hitCooldownMs) continue;
          hitAt[i] = now; pts++; VFX.hitSound(1 + Math.min(1.5, pts * .08)); VFX.shake(field, 4 + Math.min(6, pts), 200);
          const im = field.querySelector('[data-h="' + i + '"]'); if (im) im.animate([{ transform: 'scale(1.5) rotate(25deg)' }, { transform: 'none' }], { duration: 300 });
          box.querySelector('.pts').textContent = 'ЯРОСТЬ ×' + pts + ' · урон ' + rageDmg(d, pts);
        }
        bar.style.width = Math.max(0, 100 - (now - began) / d.flightMs * 100) + '%';
        if (now - began >= d.flightMs) {
          box.remove(); g.busy = false;
          const pl = ragePlan(o, d, caster, pts, p.x, p.y);
          if (!pl) { H.toast('Blind Rage сорвался.'); return H.hud(); }
          H.shake(14); return cast(o, slot, pl, '×' + pts);
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ---------- сток лавки: 4 навыка, меняются каждые несколько ходов ---------- */
  const offers = () => G().stock.map(DEF);
  function restock() {
    const g = G(), ids = SHOP_SKILLS.map(s => s.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [ids[i], ids[j]] = [ids[j], ids[i]]; }
    g.stock = ids.slice(0, 4); g.replace = null; g.stockAt = g.ply + SHOP_RULES.refreshFullMoves * g.seats.length;
  }

  /* ---------- боты ---------- */
  function score(o, pl) {
    let v = 0;
    for (const h of pl.hits) { const p = G().b[h.i] || (pl.moved.find(m => m.to === h.i) || {}).p; if (p) v += (p.o === o ? -1.5 : 1) * H.VAL[p.t] * Math.min(1, h.n / p.hp) * .7; }
    for (const { p } of pl.kills) v += (p.o === o ? -1.5 : 1) * H.VAL[p.t];
    return v;
  }
  function bot(o) {                                             // true — ход потрачен на навык
    const g = G(), slots = g.skills[o];
    const free = slots.indexOf(null);
    if (free >= 0 && Math.random() < .25) { const can = offers().filter(s => g.money[o] >= s.cost && !slots.some(x => x && x.id === s.id)); if (can.length) { const s = H.pick(can); g.money[o] = Math.round((g.money[o] - s.cost) * 2) / 2; slots[free] = { id: s.id, cd: 0 }; H.say('🛒 ' + H.SIDE[o].name + ' купили навык'); } }
    if (H.hungry(o)) return false;
    for (let slot = 0; slot < SLOTS; slot++) {
      const sl = slots[slot]; if (!sl || sl.cd > 0 || Math.random() > .7) continue;
      const id = sl.id, d = DEF(id); let best = null, bv = d.endsTurn ? 1.2 : .25;
      for (const c of mine(o)) for (const t of targets(o, id, c)) {
        if (id === 'soul') { const q = g.b[t]; if (q && q.o !== o && q.t !== 'K' && H.VAL[q.t] * .5 > bv) { bv = H.VAL[q.t] * .5; best = { c, t }; } continue; }
        const pts = Math.floor(Math.random() * 7), [y, x] = rc(c);
        const dest = id === 'blue' && g.b[t].hp > d.damage ? H.pick(blueDests(o, d, c, t)) : undefined;
        const pl = id === 'rage' ? (g.b[t] ? ragePlan(o, d, c, pts, x + .5, y + .5) : null) : id === 'fist' ? PLAN.fist(o, d, c, t, Math.random() < .35) : PLAN[id](o, d, c, t, dest);
        if (!pl || !safe(pl, o)) continue;
        const v = score(o, pl) + Math.random() * .2; if (v > bv) { bv = v; best = { c, t, pl }; }
      }
      if (!best) continue;
      if (id === 'soul') { const [ur, uc] = dirOf(best.c, best.t); g.b[best.c].soul = 1; g.soul[o] = { turns: 2, ur, uc }; sl.cd = d.cooldown; H.say(H.SIDE[o].name + ' замахиваются…'); continue; }
      cast(o, slot, best.pl);
      if (d.endsTurn) return true;
    }
    return false;
  }

  /* ---------- лавка и панель ---------- */
  const icon = d => '<img alt="" src="' + d.icon + '">';
  function barHtml(o) {
    return G().skills[o].map((sl, i) => {
      if (!sl) return '<button data-p="sk:' + i + '" class="empty"><span>+</span><small>пусто</small></button>';
      const d = DEF(sl.id);
      return '<button data-p="sk:' + i + '"' + (sl.cd > 0 ? ' class="cool"' : '') + '>' + icon(d) + '<small>' + (sl.cd > 0 ? '⏳' + sl.cd : d.short) + '</small></button>';
    }).join('');
  }
  function shopHtml(o) {
    const g = G(), coin = ' <img class="ic" alt="" src="png/money.png">';
    if (g.replace) { const d = DEF(g.replace); return '<h4>Вместо какого навыка взять ' + d.name + '?</h4>' + g.skills[o].map((sl, i) => '<button class="frow" data-p="rep:' + i + '">' + icon(DEF(sl.id)) + '<span><b>' + DEF(sl.id).name + '</b><small>' + (sl.cd ? 'перезарядка слота останется: ' + sl.cd : 'заменить') + '</small></span></button>').join('') + '<button class="frow" data-p="rep:no">Отмена</button>'; }
    const left = Math.max(1, Math.ceil((g.stockAt - g.ply) / g.seats.length));
    return '<h4>Навыки (один за ход, до 4)' + (g.boughtSk ? ' — уже взят' : '') + '</h4><p>Сток сменится через ходов: ' + left + '</p>' + offers().map(d => {
      const have = g.skills[o].some(x => x && x.id === d.id);
      return '<button class="frow skl" data-p="learn:' + d.id + '"' + (have || g.boughtSk || g.money[o] < d.cost ? ' disabled' : '') + '>' + icon(d) + '<span><b>' + d.name + '</b><small>' + d.desc + '</small></span><em>' + (have ? 'есть' : d.cost + coin) + '</em></button>';
    }).join('');
  }
  function learn(id, slot) {
    const g = G(), o = g.turn, d = DEF(id);
    if (!d || !g.stock.includes(id) || g.boughtSk || g.money[o] < d.cost || g.skills[o].some(x => x && x.id === id)) return false;
    let i = slot != null ? slot : g.skills[o].indexOf(null);
    if (i < 0) { g.replace = id; return true; }
    g.money[o] = Math.round((g.money[o] - d.cost) * 2) / 2; g.boughtSk = true; g.replace = null;
    g.skills[o][i] = { id, cd: g.skills[o][i] ? g.skills[o][i].cd : 0 };   // перезарядка принадлежит слоту
    H.toast(d.name + ' — в слоте ' + (i + 1)); return true;
  }

  return { DEF, restock, start, pick, cancel, title, endTurn, bot, barHtml, shopHtml, learn, targets, casters, COLOR };
};
