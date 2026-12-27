'use strict';
/* =====================================================================
   БОТ «ГЕНИЙ»: быстрый перебор с отсечениями.
   Считает, пока есть время (итеративное углубление, таблица позиций,
   досчёт взятий). Правила те же, что в chess.js: несколько королей — это
   обычные фигуры. Всё внутри одной функции, чтобы запускать её в Worker.
   ===================================================================== */
function geniusEngine() {
  const VAL = [0, 100, 320, 335, 500, 950, 0];
  const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const BD = [[-1,-1],[-1,1],[1,-1],[1,1]], RD = [[-1,0],[1,0],[0,-1],[0,1]], KG = BD.concat(RD);
  const rays = dirs => Array.from({ length: 64 }, (_, i) => dirs.map(([dr, dc]) => { const out = []; for (let r = (i >> 3) + dr, c = (i & 7) + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) out.push(r * 8 + c); return out; }).filter(x => x.length));
  const hops = dirs => Array.from({ length: 64 }, (_, i) => dirs.map(([dr, dc]) => { const r = (i >> 3) + dr, c = (i & 7) + dc; return r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1; }).filter(x => x >= 0));
  const NH = hops(KN), KH = hops(KG), BR = rays(BD), RR = rays(RD);
  /* где фигуре хорошо стоять (для белых; для чёрных доска переворачивается) */
  const rows = s => s.split('|').flatMap(r => r.split(',').map(Number));
  const PST = [null,
    rows('0,0,0,0,0,0,0,0|80,80,80,80,80,80,80,80|30,30,40,50,50,40,30,30|10,10,20,35,35,20,10,10|0,0,10,28,28,0,0,0|5,-2,-8,5,5,-10,-2,5|5,10,10,-22,-22,10,10,5|0,0,0,0,0,0,0,0'),
    rows('-50,-40,-30,-30,-30,-30,-40,-50|-40,-20,0,0,0,0,-20,-40|-30,0,12,18,18,12,0,-30|-30,5,18,24,24,18,5,-30|-30,0,18,24,24,18,0,-30|-30,5,14,16,16,14,5,-30|-40,-20,0,5,5,0,-20,-40|-50,-30,-30,-30,-30,-30,-30,-50'),
    rows('-20,-10,-10,-10,-10,-10,-10,-20|-10,0,0,0,0,0,0,-10|-10,0,6,10,10,6,0,-10|-10,6,6,12,12,6,6,-10|-10,0,12,12,12,12,0,-10|-10,10,10,8,8,10,10,-10|-10,8,0,2,2,0,8,-10|-20,-10,-14,-10,-10,-14,-10,-20'),
    rows('0,0,0,0,0,0,0,0|10,18,18,18,18,18,18,10|-5,0,0,0,0,0,0,-5|-5,0,0,0,0,0,0,-5|-5,0,0,0,0,0,0,-5|-5,0,0,0,0,0,0,-5|-5,0,0,0,0,0,0,-5|0,0,4,10,10,6,0,0'),
    rows('-20,-10,-10,-5,-5,-10,-10,-20|-10,0,0,0,0,0,0,-10|-10,0,5,5,5,5,0,-10|-5,0,5,5,5,5,0,-5|0,0,5,5,5,5,0,-5|-10,5,5,5,5,5,0,-10|-10,0,5,0,0,0,0,-10|-20,-10,-10,0,-5,-10,-10,-20')];
  const KMID = rows('-30,-40,-40,-50,-50,-40,-40,-30|-30,-40,-40,-50,-50,-40,-40,-30|-30,-40,-40,-50,-50,-40,-40,-30|-30,-40,-40,-50,-50,-40,-40,-30|-20,-30,-30,-40,-40,-30,-30,-20|-10,-20,-20,-20,-20,-20,-20,-10|18,18,-4,-8,-8,-4,18,18|20,34,12,-6,0,-6,36,20');
  const KEND = rows('-50,-40,-30,-20,-20,-30,-40,-50|-30,-20,-10,0,0,-10,-20,-30|-30,-10,20,30,30,20,-10,-30|-30,-10,30,40,40,30,-10,-30|-30,-10,30,40,40,30,-10,-30|-30,-10,20,30,30,20,-10,-30|-30,-30,0,0,0,0,-30,-30|-50,-30,-30,-30,-30,-30,-30,-50');

  const b = new Int8Array(64);
  let turn = 1, castle = 0, ep = -1, nodes = 0, deadline = 0, stop = false, tt = new Map(), killers = [], hist = new Int32Array(8192);
  const kings = [0, 0], kpos = [-1, -1], side = c => c > 0 ? 0 : 1;

  function attacked(sq, by) {
    const r = sq >> 3, c = sq & 7, pr = by === 1 ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8 && ((c > 0 && b[pr * 8 + c - 1] === by) || (c < 7 && b[pr * 8 + c + 1] === by))) return true;
    for (const t of NH[sq]) if (b[t] === by * 2) return true;
    for (const t of KH[sq]) if (b[t] === by * 6) return true;
    for (const ray of BR[sq]) for (const t of ray) { const p = b[t]; if (p) { if (p === by * 3 || p === by * 5) return true; break; } }
    for (const ray of RR[sq]) for (const t of ray) { const p = b[t]; if (p) { if (p === by * 4 || p === by * 5) return true; break; } }
    return false;
  }
  const inCheck = c => kings[side(c)] === 1 && attacked(kpos[side(c)], -c);

  /* ход = число: откуда | куда << 6 | превращение << 12 | пометка << 15 (1 двойной, 2 на проходе, 3 короткая, 4 длинная) */
  function gen(capsOnly) {
    const out = [], t = turn;
    const add = (f, to, pr, fl) => out.push(f | to << 6 | (pr || 0) << 12 | (fl || 0) << 15);
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (p * t <= 0) continue;
      const type = p * t;
      if (type === 1) {
        const r = i >> 3, c = i & 7, r1 = r - t; if (r1 < 0 || r1 > 7) continue;
        const last = r1 === (t === 1 ? 0 : 7);
        const put = (to, fl) => { if (last) { add(i, to, 5); add(i, to, 2); if (!capsOnly) { add(i, to, 4); add(i, to, 3); } } else add(i, to, 0, fl); };
        if (!b[r1 * 8 + c] && (!capsOnly || last)) { put(r1 * 8 + c); if (r === (t === 1 ? 6 : 1) && !b[(r - 2 * t) * 8 + c]) add(i, (r - 2 * t) * 8 + c, 0, 1); }
        for (const dc of [-1, 1]) { const cc = c + dc; if (cc < 0 || cc > 7) continue; const to = r1 * 8 + cc; if (b[to] * t < 0) put(to); else if (!b[to] && to === ep) add(i, to, 0, 2); }
      } else if (type === 2 || type === 6) {
        for (const to of (type === 2 ? NH : KH)[i]) { const q = b[to] * t; if (q > 0 || (capsOnly && !q)) continue; add(i, to); }
        if (type === 6 && !capsOnly) {
          const home = t === 1 ? 60 : 4;
          if (i === home && !attacked(home, -t)) {
            if ((castle & (t === 1 ? 1 : 4)) && !b[home + 1] && !b[home + 2] && b[home + 3] === t * 4 && !attacked(home + 1, -t) && !attacked(home + 2, -t)) add(home, home + 2, 0, 3);
            if ((castle & (t === 1 ? 2 : 8)) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === t * 4 && !attacked(home - 1, -t) && !attacked(home - 2, -t)) add(home, home - 2, 0, 4);
          }
        }
      } else {
        const list = type === 3 ? [BR[i]] : type === 4 ? [RR[i]] : [BR[i], RR[i]];
        for (const set of list) for (const ray of set) for (const to of ray) { const q = b[to] * t; if (q > 0) break; if (q < 0) { add(i, to); break; } if (!capsOnly) add(i, to); }
      }
    }
    return out;
  }
  const lose = sq => { if (sq === 60) castle &= ~3; else if (sq === 4) castle &= ~12; else if (sq === 63) castle &= ~1; else if (sq === 56) castle &= ~2; else if (sq === 7) castle &= ~4; else if (sq === 0) castle &= ~8; };
  function place(sq, p) {                                        // поставить с учётом счёта королей
    const old = b[sq];
    if (old === 6 || old === -6) { const s = side(old); kings[s]--; if (kpos[s] === sq) kpos[s] = b.indexOf(old) === sq ? b.lastIndexOf(old) : b.indexOf(old); }
    b[sq] = p;
    if (p === 6 || p === -6) { const s = side(p); kings[s]++; kpos[s] = sq; }
  }
  /* сделать ход; вернуть всё для отмены, или null, если он нарушает правило короля */
  function make(m) {
    const f = m & 63, to = m >> 6 & 63, pr = m >> 12 & 7, fl = m >> 15, p = b[f], t = turn, kc = kings[side(t)];
    const u = { m, p, q: b[to], castle, ep };
    place(f, 0); place(to, pr ? t * pr : p);
    if (fl === 2) { u.es = to + (t === 1 ? 8 : -8); u.eq = b[u.es]; place(u.es, 0); }
    if (fl === 3) { place(f + 3, 0); place(f + 1, t * 4); }
    if (fl === 4) { place(f - 4, 0); place(f - 1, t * 4); }
    lose(f); lose(to); ep = fl === 1 ? (f + to) >> 1 : -1; turn = -t;
    const bad = (p === 6 || p === -6) ? attacked(to, -t) : kc === 1 && inCheck(t);
    if (bad) { unmake(u); return null; }
    return u;
  }
  function unmake(u) {
    const f = u.m & 63, to = u.m >> 6 & 63, fl = u.m >> 15;
    turn = -turn; const t = turn;
    place(to, u.q); place(f, u.p);
    if (fl === 2) place(u.es, u.eq);
    if (fl === 3) { place(f + 1, 0); place(f + 3, t * 4); }
    if (fl === 4) { place(f - 1, 0); place(f - 4, t * 4); }
    castle = u.castle; ep = u.ep;
  }

  const pawnFiles = [new Int8Array(8), new Int8Array(8)];
  function evaluate() {
    let mg = 0, eg = 0, mat = 0; pawnFiles[0].fill(0); pawnFiles[1].fill(0);
    const bish = [0, 0];
    for (let i = 0; i < 64; i++) { const p = b[i]; if (p === 1 || p === -1) pawnFiles[side(p)][i & 7]++; }
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p) continue;
      const s = side(p), sg = p > 0 ? 1 : -1, t = p * sg, k = p > 0 ? i : i ^ 56;
      if (t === 6) { if (kings[s] > 1) { mg += sg * 600; eg += sg * 600; } else { mg += sg * KMID[k]; eg += sg * KEND[k]; } continue; }
      let v = VAL[t] + PST[t][k], e = v;
      if (t !== 1) mat += VAL[t];
      if (t === 1) {
        const c = i & 7, mine = pawnFiles[s], opp = pawnFiles[1 - s];
        if (mine[c] > 1) { v -= 12; e -= 18; }
        if (!(c > 0 && mine[c - 1]) && !(c < 7 && mine[c + 1])) { v -= 12; e -= 14; }
        if (!opp[c] && !(c > 0 && opp[c - 1]) && !(c < 7 && opp[c + 1])) { const a = 6 - (k >> 3); v += a * a * 2; e += a * a * 5; }
      } else if (t === 3) { if (++bish[s] === 2) { v += 30; e += 45; } for (const ray of BR[i]) for (const x of ray) { if (b[x]) break; v += 3; e += 3; } }
      else if (t === 4) { if (!pawnFiles[s][i & 7]) { v += pawnFiles[1 - s][i & 7] ? 12 : 22; } for (const ray of RR[i]) for (const x of ray) { if (b[x]) break; v += 2; e += 3; } }
      else if (t === 2) { for (const x of NH[i]) if (b[x] * sg <= 0) { v += 3; e += 3; } }
      mg += sg * v; eg += sg * e;
    }
    for (const c of [1, -1]) if (kings[side(c)] === 1) {           // пешечный щит короля
      const k = kpos[side(c)], r = (k >> 3) - c; if (r >= 0 && r < 8) for (let d = -1; d <= 1; d++) { const x = (k & 7) + d; if (x >= 0 && x < 8 && b[r * 8 + x] === c) mg += c * 11; }
    }
    const phase = Math.min(1, mat / 5000);
    return Math.round(mg * phase + eg * (1 - phase)) * turn + 10;
  }

  const key = () => { let s = ''; for (let i = 0; i < 64; i++) s += String.fromCharCode(70 + b[i]); return s + turn + '.' + castle + '.' + ep; };
  function order(list, best, ply) {
    const sc = m => {
      if (m === best) return 1e9;
      const q = b[m >> 6 & 63];
      if (q) return 1e7 + VAL[Math.abs(q)] * 10 - VAL[Math.abs(b[m & 63])] + (q === 6 || q === -6 ? 5000 : 0);
      if (m >> 12 & 7) return 9e6;
      if (killers[ply] && killers[ply].includes(m)) return 8e6;
      return hist[m & 4095];
    };
    return list.map(m => [sc(m), m]).sort((a, z) => z[0] - a[0]).map(x => x[1]);
  }
  const timeUp = () => { if (!(++nodes & 2047) && Date.now() > deadline) stop = true; return stop; };

  function quiet(alpha, beta, ply) {
    if (timeUp()) return 0;
    const stand = evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 40) return alpha;
    for (const m of order(gen(true), 0, ply)) {
      const q = Math.abs(b[m >> 6 & 63]);
      if (q && q !== 6 && !(m >> 12 & 7) && stand + VAL[q] + 180 < alpha) continue;
      const u = make(m); if (!u) continue;
      const v = -quiet(-beta, -alpha, ply + 1);
      unmake(u);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function search(depth, alpha, beta, ply, canNull) {
    if (timeUp()) return 0;
    const check = inCheck(turn);
    if (check && ply < 30) depth++;
    if (depth <= 0) return quiet(alpha, beta, ply);
    const k = key(), hit = tt.get(k);
    if (hit && ply && hit.d >= depth) { if (hit.f === 0) return hit.v; if (hit.f === 1 && hit.v >= beta) return hit.v; if (hit.f === 2 && hit.v <= alpha) return hit.v; }
    if (canNull && !check && depth >= 3 && kings[side(turn)] === 1 && b.some(p => p * turn > 1 && p * turn < 6)) {   // пропуск хода: если и так хорошо, ветку не считаем
      const saved = ep; ep = -1; turn = -turn;
      const v = -search(depth - 3, -beta, -beta + 1, ply + 1, false);
      turn = -turn; ep = saved;
      if (!stop && v >= beta && v < 29000) return v;
    }
    let best = -Infinity, bm = 0, n = 0; const a0 = alpha;
    for (const m of order(gen(false), hit ? hit.m : 0, ply)) {
      const quietMove = !b[m >> 6 & 63] && !(m >> 12 & 7);
      const u = make(m); if (!u) continue;
      let v;
      if (!n) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      else {                                                      // поздние тихие ходы сначала смотрим мельче
        const cut = depth >= 3 && n > 3 && quietMove && !check ? (n > 12 ? 2 : 1) : 0;
        v = -search(depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && (cut || v < beta)) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      unmake(u); n++;
      if (stop) return 0;
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) { if (quietMove) { (killers[ply] = killers[ply] || []).unshift(m); killers[ply].length = Math.min(2, killers[ply].length); hist[m & 4095] += depth * depth; } break; }
    }
    if (!n) return check ? -30000 + ply : 0;
    if (tt.size > 400000) tt.clear();
    tt.set(k, { d: depth, v: best, m: bm, f: best >= beta ? 1 : best > a0 ? 0 : 2 });
    return best;
  }

  /* state — как в chess.js; allowed — пары «откуда-куда», которые сейчас разрешены */
  return function think(state, allowed, ms) {
    for (let i = 0; i < 64; i++) b[i] = state.board[i];
    turn = state.turn; castle = state.castle; ep = state.ep; nodes = 0; stop = false; tt = new Map(); killers = []; hist = new Int32Array(8192);
    for (const c of [1, -1]) { const s = side(c); kings[s] = 0; kpos[s] = -1; for (let i = 0; i < 64; i++) if (b[i] === c * 6) { kings[s]++; kpos[s] = i; } }
    deadline = Date.now() + ms;
    const ok = new Set(allowed);
    let root = order(gen(false), 0, 0).filter(m => ok.has((m & 63) + '-' + (m >> 6 & 63)));
    let best = root[0] || 0, depth = 1, score = 0;
    for (; depth <= 40 && root.length > 1; depth++) {
      let alpha = -Infinity, bm = 0, n = 0;
      for (const m of root) {
        const u = make(m); if (!u) continue;
        let v;
        if (!n) v = -search(depth - 1, -Infinity, -alpha, 1, true);
        else { v = -search(depth - 1, -alpha - 1, -alpha, 1, true); if (v > alpha) v = -search(depth - 1, -Infinity, -alpha, 1, true); }
        unmake(u); n++;
        if (stop) break;
        if (v > alpha) { alpha = v; bm = m; }
      }
      if (bm) { best = bm; root = [bm, ...root.filter(x => x !== bm)]; }   // даже из недосчитанной глубины лучший ход годится
      if (stop) break;
      score = alpha;
      if (Math.abs(score) > 29000) break;
    }
    return best ? { from: best & 63, to: best >> 6 & 63, promo: best >> 12 & 7, depth, score, nodes } : null;
  };
}
/* запуск: в отдельном потоке, чтобы экран не замирал; если поток запретили — считаем прямо тут */
const Genius = (() => {
  let worker = null, broken = false, local = null;
  const here = (s, allowed, ms) => (local = local || geniusEngine())(s, allowed, ms);
  return function (state, legal, ms) {
    const allowed = legal.map(m => m.from + '-' + m.to), s = { board: state.board.slice(), turn: state.turn, castle: state.castle, ep: state.ep };
    return new Promise(res => {
      let done = false, timer = 0;
      const fin = r => { if (!done) { done = true; clearTimeout(timer); res(r); } };
      const fallback = () => { broken = true; if (worker) worker.terminate(); worker = null; setTimeout(() => fin(here(s, allowed, Math.min(ms, 1400))), 30); };
      if (broken) return fallback();
      try {
        if (!worker) worker = new Worker(URL.createObjectURL(new Blob(['const think=(' + geniusEngine + ')();onmessage=e=>postMessage(think(e.data.s,e.data.allowed,e.data.ms));'], { type: 'text/javascript' })));
        worker.onmessage = e => fin(e.data);
        worker.onerror = fallback;
        worker.postMessage({ s, allowed, ms });
        timer = setTimeout(fallback, ms + 3000);
      } catch (e) { fallback(); }
    });
  };
})();
if (typeof module !== 'undefined') module.exports = { geniusEngine };
