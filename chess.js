'use strict';
/* Шахматный движок. Доска: массив из 64 клеток, индекс = ряд*8 + колонка, ряд 0 = восьмая горизонталь.
   Фигуры: 1 пешка, 2 конь, 3 слон, 4 ладья, 5 ферзь, 6 король; белые > 0, чёрные < 0. */
const FILES = 'abcdefgh';
const VAL = [0, 100, 320, 330, 500, 900, 0];
const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const BD = [[-1,-1],[-1,1],[1,-1],[1,1]];
const RD = [[-1,0],[1,0],[0,-1],[0,1]];

function sqName(i) { return FILES[i & 7] + (8 - (i >> 3)); }

function startState() {
  const b = new Array(64).fill(0);
  const back = [4, 2, 3, 5, 6, 3, 2, 4];
  for (let c = 0; c < 8; c++) {
    b[c] = -back[c]; b[8 + c] = -1; b[48 + c] = 1; b[56 + c] = back[c];
  }
  return { board: b, turn: 1, castle: 15, ep: -1, half: 0, full: 1 };
}

function fromFEN(fen) {
  const [pos, turn, cast, ep, half, full] = fen.split(' ');
  const b = new Array(64).fill(0);
  let i = 0;
  const map = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
  for (const ch of pos) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += +ch; continue; }
    const low = ch.toLowerCase();
    b[i++] = (ch === low ? -1 : 1) * map[low];
  }
  let castle = 0;
  if (cast && cast !== '-') {
    if (cast.includes('K')) castle |= 1;
    if (cast.includes('Q')) castle |= 2;
    if (cast.includes('k')) castle |= 4;
    if (cast.includes('q')) castle |= 8;
  }
  let e = -1;
  if (ep && ep !== '-') e = (8 - +ep[1]) * 8 + FILES.indexOf(ep[0]);
  return { board: b, turn: turn === 'w' ? 1 : -1, castle, ep: e, half: +(half || 0), full: +(full || 1) };
}

function isAttacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7;
  const pr = by === 1 ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) {
    if (c > 0 && b[pr * 8 + c - 1] === by) return true;
    if (c < 7 && b[pr * 8 + c + 1] === by) return true;
  }
  for (const [dr, dc] of KN) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by * 2) return true;
  }
  for (const [dr, dc] of KG) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by * 6) return true;
  }
  for (const [dr, dc] of BD) {
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
      const p = b[rr * 8 + cc];
      if (p) { if (p === by * 3 || p === by * 5) return true; break; }
      rr += dr; cc += dc;
    }
  }
  for (const [dr, dc] of RD) {
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
      const p = b[rr * 8 + cc];
      if (p) { if (p === by * 4 || p === by * 5) return true; break; }
      rr += dr; cc += dc;
    }
  }
  return false;
}

function findKing(b, color) {
  const k = color * 6;
  for (let i = 0; i < 64; i++) if (b[i] === k) return i;
  return -1;
}
function countKings(b, color) {
  const k = color * 6; let n = 0;
  for (let i = 0; i < 64; i++) if (b[i] === k) n++;
  return n;
}
/* Шах бывает, только пока у стороны ОДИН король. Если королей несколько — это обычные фигуры, их можно съесть. */
function inCheck(b, color) {
  const k = color * 6; let pos = -1, n = 0;
  for (let i = 0; i < 64; i++) if (b[i] === k) { n++; pos = i; }
  return n === 1 && isAttacked(b, pos, -color);
}

/* Ходы без проверки на шах своему королю */
function pseudoMoves(s) {
  const b = s.board, t = s.turn, out = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || Math.sign(p) !== t) continue;
    const type = Math.abs(p), r = i >> 3, c = i & 7;
    if (type === 1) {
      const dir = -t, sr = t === 1 ? 6 : 1, promoRow = t === 1 ? 0 : 7;
      const r1 = r + dir;
      if (r1 < 0 || r1 > 7) continue;
      const addPawn = (to, cap) => {
        if (r1 === promoRow) for (const pr of [5, 4, 3, 2]) out.push({ from: i, to, piece: p, captured: cap || 0, promo: pr });
        else out.push({ from: i, to, piece: p, captured: cap || 0 });
      };
      if (!b[r1 * 8 + c]) {
        addPawn(r1 * 8 + c, 0);
        if (r === sr && !b[(r + 2 * dir) * 8 + c]) out.push({ from: i, to: (r + 2 * dir) * 8 + c, piece: p, captured: 0, flag: 'dbl' });
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc;
        if (cc < 0 || cc > 7) continue;
        const to = r1 * 8 + cc, q = b[to];
        if (q && Math.sign(q) === -t) addPawn(to, q);
        else if (!q && to === s.ep) out.push({ from: i, to, piece: p, captured: -p, flag: 'ep' });
      }
    } else if (type === 2 || type === 6) {
      const dirs = type === 2 ? KN : KG;
      for (const [dr, dc] of dirs) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        const to = rr * 8 + cc, q = b[to];
        if (q && Math.sign(q) === t) continue;
        out.push({ from: i, to, piece: p, captured: q });
      }
      if (type === 6) {
        const home = t === 1 ? 60 : 4;
        if (i === home && !isAttacked(b, home, -t)) {
          const km = t === 1 ? 1 : 4, qm = t === 1 ? 2 : 8;
          if ((s.castle & km) && !b[home + 1] && !b[home + 2] && b[home + 3] === t * 4 &&
              !isAttacked(b, home + 1, -t) && !isAttacked(b, home + 2, -t))
            out.push({ from: home, to: home + 2, piece: p, captured: 0, flag: 'ck' });
          if ((s.castle & qm) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === t * 4 &&
              !isAttacked(b, home - 1, -t) && !isAttacked(b, home - 2, -t))
            out.push({ from: home, to: home - 2, piece: p, captured: 0, flag: 'cq' });
        }
      }
    } else {
      const dirs = type === 3 ? BD : type === 4 ? RD : BD.concat(RD);
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const to = rr * 8 + cc, q = b[to];
          if (q) { if (Math.sign(q) !== t) out.push({ from: i, to, piece: p, captured: q }); break; }
          out.push({ from: i, to, piece: p, captured: 0 });
          rr += dr; cc += dc;
        }
      }
    }
  }
  return out;
}

function applyMove(s, m) {
  const b = s.board.slice(), t = s.turn;
  b[m.from] = 0;
  if (m.flag === 'ep') b[m.to + (t === 1 ? 8 : -8)] = 0;
  b[m.to] = m.promo ? t * m.promo : m.piece;
  if (m.flag === 'ck') { b[m.from + 3] = 0; b[m.from + 1] = t * 4; }
  if (m.flag === 'cq') { b[m.from - 4] = 0; b[m.from - 1] = t * 4; }
  let castle = s.castle;
  const strip = sq => {
    if (sq === 60) castle &= ~3; else if (sq === 4) castle &= ~12;
    else if (sq === 63) castle &= ~1; else if (sq === 56) castle &= ~2;
    else if (sq === 7) castle &= ~4; else if (sq === 0) castle &= ~8;
  };
  strip(m.from); strip(m.to);
  return {
    board: b, turn: -t, castle,
    ep: m.flag === 'dbl' ? (m.from + m.to) / 2 : -1,
    half: (Math.abs(m.piece) === 1 || m.captured) ? 0 : s.half + 1,
    full: s.full + (t === -1 ? 1 : 0)
  };
}

function legalMoves(s) {
  const t = s.turn, kc = countKings(s.board, t), out = [];
  for (const m of pseudoMoves(s)) {
    const ns = applyMove(s, m);
    if (Math.abs(m.piece) === 6) { if (isAttacked(ns.board, m.to, -t)) continue; }   // король не ходит на битые клетки
    else if (kc === 1 && inCheck(ns.board, t)) continue;                               // единственного короля под шахом не оставляем
    out.push(m);
  }
  return out;
}

function posKey(s) {
  let k = '';
  for (let i = 0; i < 64; i++) k += String.fromCharCode(70 + s.board[i]);
  let ep = -1;
  if (s.ep >= 0) {
    const pr = s.ep + (s.turn === 1 ? 8 : -8), row = pr >> 3;
    for (const d of [-1, 1]) {
      const q = pr + d;
      if (q >= 0 && q < 64 && (q >> 3) === row && s.board[q] === s.turn) ep = s.ep;
    }
  }
  return k + s.turn + s.castle + ep;
}

function insufficientMaterial(b) {
  if (countKings(b, 1) > 1 || countKings(b, -1) > 1) return false;
  const minors = [];
  for (let i = 0; i < 64; i++) {
    const t = Math.abs(b[i]);
    if (!t || t === 6) continue;
    if (t === 1 || t === 4 || t === 5) return false;
    minors.push({ t, sq: i });
  }
  if (minors.length <= 1) return true;
  if (minors.every(x => x.t === 3)) {
    const col = x => ((x.sq >> 3) + (x.sq & 7)) & 1;
    return minors.every(x => col(x) === col(minors[0]));
  }
  return false;
}

/* null — игра продолжается; иначе { type, winner } */
function getStatus(s, legal, keys) {
  if (!legal.length) {
    return inCheck(s.board, s.turn) ? { type: 'checkmate', winner: -s.turn } : { type: 'stalemate', winner: 0 };
  }
  // ничья «недостаточно материала» отключена: монетки и покупки позволяют добрать фигуры
  if (s.half >= 100) return { type: 'fifty', winner: 0 };
  const cur = keys[keys.length - 1];
  let n = 0;
  for (const k of keys) if (k === cur) n++;
  if (n >= 3) return { type: 'threefold', winner: 0 };
  return null;
}

function toSAN(s, m, legal) {
  const L = ' PNBRQK';
  let str;
  if (m.flag === 'ck') str = 'O-O';
  else if (m.flag === 'cq') str = 'O-O-O';
  else {
    const type = Math.abs(m.piece), cap = !!m.captured;
    if (type === 1) {
      str = (cap ? FILES[m.from & 7] + 'x' : '') + sqName(m.to);
      if (m.promo) str += '=' + L[m.promo];
    } else {
      let dis = '';
      const others = legal.filter(o => o !== m && o.piece === m.piece && o.to === m.to);
      if (others.length) {
        const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
        const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
        if (!sameFile) dis = FILES[m.from & 7];
        else if (!sameRank) dis = String(8 - (m.from >> 3));
        else dis = sqName(m.from);
      }
      str = L[type] + dis + (cap ? 'x' : '') + sqName(m.to);
    }
  }
  const ns = applyMove(s, m);
  if (inCheck(ns.board, ns.turn)) str += legalMoves(ns).length ? '+' : '#';
  return str;
}

/* ---------- Лёгкий бот ---------- */
function evaluate(s) {
  const b = s.board;
  let sc = 0;
  const kw = countKings(b, 1) > 1, kb = countKings(b, -1) > 1;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const t = Math.abs(p), r = i >> 3, c = i & 7;
    const cen = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5));
    let v = VAL[t];
    if (t === 6 && (p > 0 ? kw : kb)) v = 600;
    if (t === 2 || t === 3) v += cen * 9;
    else if (t === 5) v += cen * 3;
    else if (t === 1) v += (p > 0 ? 6 - r : r - 1) * 5 + cen * 3;
    sc += (p > 0 ? 1 : -1) * v;
  }
  return sc * s.turn;
}
function orderScore(m) { return (m.captured ? 10 * VAL[Math.abs(m.captured)] - VAL[Math.abs(m.piece)] / 10 : 0) + (m.promo ? 800 : 0); }
function negamax(s, d, alpha, beta, ply) {
  if (d === 0) return evaluate(s);
  const moves = legalMoves(s);
  if (!moves.length) return inCheck(s.board, s.turn) ? -30000 + ply : 0;
  moves.sort((a, b) => orderScore(b) - orderScore(a));
  let best = -Infinity;
  for (const m of moves) {
    const v = -negamax(applyMove(s, m), d - 1, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}
function pickBotMove(s, legal) {
  const moves = legal || legalMoves(s);
  let best = null, bv = -Infinity;
  for (const m of moves) {
    const v = -negamax(applyMove(s, m), 1, -Infinity, Infinity, 1) + Math.random() * 60;
    if (v > bv) { bv = v; best = m; }
  }
  return best;
}

/* «Ужасный»: берёт один из самых плохих ходов и старается ничего не есть */
function pickDumbMove(s, legal) {
  const rated = legal.map(m => ({ m, v: -negamax(applyMove(s, m), 1, -Infinity, Infinity, 1) - (m.captured ? 400 : 0) + Math.random() * 120 })).sort((a, b) => a.v - b.v);
  const worst = rated.slice(0, Math.max(1, Math.ceil(rated.length / 4)));
  return rated.length ? worst[Math.floor(Math.random() * worst.length)].m : null;
}

function perft(s, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of legalMoves(s)) n += perft(applyMove(s, m), d - 1);
  return n;
}

if (typeof module !== 'undefined') module.exports = { countKings, startState, fromFEN, legalMoves, pseudoMoves, applyMove, perft, getStatus, posKey, toSAN, inCheck, pickBotMove, pickDumbMove };
