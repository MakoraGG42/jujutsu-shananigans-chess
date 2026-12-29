/* =====================================================================
   ДУЭЛЬ-МИНИИГРЫ при взятии (шанс — DUEL_RULES.chance в config.js)
   Слева всегда чёрные, справа всегда белые. Игра до двух побед из трёх раундов,
   в каждом раунде — своя случайная миниигра (без повторов за одну дуэль).

   Duel.run({ L:{piece,human}, R:{piece,human}, pimg, pink, only })  ->  Promise<'L'|'R'|null>
        L — чёрная фигура (слева), R — белая (справа). human — управляет ли ею человек.
        pink — «без крови» (розовая «кровь»). only — список id миниигр (для проверки).
   Duel.cancel()                       — прервать дуэль (например, выход в меню)
   Duel.bloodBurst(слой, x%, y%, {pink, scale})  — брызги и туман «крови»; слой — любой position:absolute/relative элемент
   Чтобы добавить миниигру — допиши объект в массив GAMES внизу (id, title, hint, play).
   ===================================================================== */
(function () {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  'use strict';
  const CFG = Object.assign({
    rounds: 3, winsNeeded: 2,
    carHits: 3, carStartSpeed: 420, carMaxSpeed: 1100, carAccel: 75, carTimeLimit: 25,
    botMistake: 0.1, botReactMs: 130,
    crocTeeth: 8, chambers: 6, vsMs: 1000, resultMs: 550
  }, (typeof DUEL_RULES !== 'undefined' ? DUEL_RULES : {}));
  const COL = { Lbg: '#1e1912', Rbg: '#b88a50', cream: '#f0dba8', ink: '#1b140c' };
  const NAMES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const SIDE_RU = { L: 'чёрных', R: 'белых' };
  let cur = null;

  const $e = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sleep = (S, ms) => new Promise(res => { const t = setTimeout(() => { S.timers.delete(t); res(); }, ms); S.timers.add(t); });

  /* ---------- звуки (синтез, без файлов) ---------- */
  let AC = null;
  function ac() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} return AC; }
  function tone(f, d, type, vol, slide) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(); o.type = type || 'square'; o.frequency.value = f;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, a.currentTime + d);
    g.gain.setValueAtTime(vol || .1, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + d);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + d + .02);
  }
  function noise(d, vol, lp) {
    const a = ac(); if (!a) return;
    const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = lp || 2000; g.gain.value = vol || .3;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }
  const SND = {
    tick() { tone(900, .05, 'square', .05); },
    click() { noise(.03, .25, 3500); tone(220, .05, 'square', .07); },
    bang() { noise(.4, .7, 1400); tone(90, .35, 'sawtooth', .25, 35); },
    crash() { noise(.25, .5, 800); tone(130, .2, 'square', .15, 50); },
    bite() { noise(.18, .5, 2600); tone(160, .22, 'sawtooth', .2, 60); },
    point() { tone(520, .1, 'triangle', .15); setTimeout(() => tone(780, .14, 'triangle', .15), 90); },
    vs() { tone(120, .45, 'sawtooth', .2, 55); noise(.25, .25, 900); },
    beep(hi) { tone(hi ? 880 : 440, hi ? .25 : .12, 'square', .08); }
  };

  /* ---------- «кровь»: туман и брызги. pink — режим «без крови» ---------- */
  function bloodBurst(layer, xp, yp, o) {
    o = o || {};
    const pink = !!o.pink, sc = o.scale || 1, W = layer.clientWidth || layer.offsetWidth || 600;
    const mist = pink ? ['#ffc2e0', '#ff9ccd', '#ff75b8'] : ['#c0141f', '#8f0b14', '#d8272f'], drop = pink ? '#ff5fae' : '#c4101c';
    const keep = (e, ms) => { layer.appendChild(e); setTimeout(() => e.remove(), ms + 200); };
    for (let i = 0; i < 12; i++) {
      const sz = W * (.07 + Math.random() * .08) * sc, e = $e('div'), c = mist[i % 3], a = Math.random() * Math.PI * 2, dist = W * (.02 + Math.random() * .1) * sc, ms = 900 + Math.random() * 600;
      e.style.cssText = `position:absolute;pointer-events:none;z-index:20;left:${xp}%;top:${yp}%;width:${sz}px;height:${sz}px;margin:${-sz / 2}px 0 0 ${-sz / 2}px;border-radius:50%;background:radial-gradient(circle,${c} 0%,${c}aa 35%,rgba(0,0,0,0) 70%);filter:blur(5px)`;
      e.animate([{ transform: 'translate(0,0) scale(.3)', opacity: .9 }, { transform: `translate(${Math.cos(a) * dist}px,${Math.sin(a) * dist}px) scale(1.5)`, opacity: .55, offset: .45 }, { transform: `translate(${Math.cos(a) * dist * 1.4}px,${Math.sin(a) * dist * 1.4 - W * .02}px) scale(2.1)`, opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      keep(e, ms);
    }
    for (let i = 0; i < 30; i++) {
      const sz = W * (.006 + Math.random() * .014) * sc, e = $e('div'), a = Math.random() * Math.PI * 2, dist = W * (.04 + Math.random() * .16) * sc, ms = 700 + Math.random() * 600;
      e.style.cssText = `position:absolute;pointer-events:none;z-index:21;left:${xp}%;top:${yp}%;width:${sz}px;height:${sz * 1.3}px;margin:${-sz / 2}px 0 0 ${-sz / 2}px;border-radius:50%;background:${drop}`;
      const dx = Math.cos(a) * dist, dy = Math.sin(a) * dist;
      e.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .7}px,${dy * .7 - W * .03}px)`, opacity: 1, offset: .5 }, { transform: `translate(${dx}px,${dy + W * .06}px) scale(.4)`, opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      keep(e, ms);
    }
  }

  /* ---------- общие куски экрана ---------- */
  const dotHtml = (dots, fillIdx) => dots.map((d, i) => '<i class="dv-dot' + (d && i !== fillIdx ? ' ' + d : '') + '"></i>').join('');
  function shake(el, px, ms) { el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px * .5}px)` }, { transform: `translate(${px}px,${-px * .5}px)` }, { transform: `translate(${-px * .5}px,0)` }, { transform: 'translate(0,0)' }], { duration: ms || 350 }); }

  /* Заставка «ВС» между раундами. o: {dots, fillIdx, text, final} */
  async function vsScreen(S, o) {
    S.root.innerHTML = '';
    const v = $e('div', 'dv-vs'); S.root.appendChild(v);
    v.innerHTML =
      `<svg class="dv-bg" viewBox="0 0 100 56" preserveAspectRatio="none"><rect width="100" height="56" fill="${COL.Rbg}"/>` +
      `<polygon points="0,0 51,0 47.5,6 52.5,13 48.5,20 54,28 49.5,36 53,44 48.5,50 51,56 0,56" fill="${COL.Lbg}"/>` +
      `<polyline points="51,0 47.5,6 52.5,13 48.5,20 54,28 49.5,36 53,44 48.5,50 51,56" fill="none" stroke="${COL.cream}" stroke-width="5" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".92"/></svg>` +
      `<div class="dv-dots">${dotHtml(o.dots, o.fillIdx)}</div>` +
      `<div class="dv-nm L">${S.names.L}</div><div class="dv-nm R">${S.names.R}</div>` +
      `<img class="dv-pc L" alt="" src="${S.img.L}"><img class="dv-pc R" alt="" src="${S.img.R}">` +
      `<div class="dv-vst">VS</div><div class="dv-game">${o.text || ''}</div>`;
    if (o.final) v.classList.add('win-' + o.final);
    SND.vs();
    if (o.fillIdx >= 0) {
      await sleep(S, 300);
      const d = v.querySelectorAll('.dv-dot')[o.fillIdx]; if (d) { d.classList.add(o.dots[o.fillIdx], 'pop'); SND.point(); }
    }
    await sleep(S, o.ms || CFG.vsMs);
  }
  function header(S, dots) { return `<div class="dv-dots small">${dotHtml(dots, -1)}</div>`; }
  async function banner(S, stage, w) {
    const b = $e('div', 'dv-banner', `<img alt="" src="${S.img[w]}"><span>Раунд за ${SIDE_RU[w]}!</span>`);
    stage.appendChild(b); SND.point();
    await sleep(S, CFG.resultMs);
  }
  const waitHuman = (S, btn) => new Promise(res => {
    const fire = () => { btn.hidden = true; btn.onclick = null; window.removeEventListener('keydown', key, true); res(); };
    const key = e => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fire(); } };
    btn.hidden = false; btn.onclick = fire; window.addEventListener('keydown', key, true);
    S.cleanups.push(() => window.removeEventListener('keydown', key, true));
  });
  const figHtml = S => `<div class="dv-fig L"><img alt="" src="${S.img.L}"></div><div class="dv-fig R"><img alt="" src="${S.img.R}"></div>`;
  const centerPct = (stage, el) => { const a = stage.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: (b.left + b.width / 2 - a.left) / a.width * 100, y: (b.top + b.height / 2 - a.top) / a.height * 100 }; };

  /* =====================================================================
     МИНИИГРА 1: МАШИНКИ (подвеска Subway Surf: три полосы, 3 столкновения — раунд проигран)
     ===================================================================== */
  function playCars(S, c) {
    return new Promise(res => {
      const st = c.stage, cv = $e('canvas', 'dv-cv'); st.appendChild(cv);
      const g = cv.getContext('2d');
      const fit = () => { cv.width = st.clientWidth || innerWidth; cv.height = st.clientHeight || innerHeight; };
      fit(); window.addEventListener('resize', fit); S.cleanups.push(() => window.removeEventListener('resize', fit));
      const imgs = {}; for (const k of ['L', 'R']) { const i = new Image(); i.src = S.img[k]; imgs[k] = i; }
      if (c.human) st.appendChild($e('div', 'dv-hint', '← → / A D — смена полосы (или тап слева/справа)'));
      const bits = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
      const rows = []; let dist = 700, prevOpen = [0, 1, 2];
      for (let i = 0; i < 220; i++) {
        let mask, open;
        do {
          const n = Math.random() < .4 ? 2 : 1; mask = 0;
          while (bits(mask) < n) mask |= 1 << Math.floor(Math.random() * 3);
          open = [0, 1, 2].filter(l => !(mask >> l & 1));
        } while (!open.some(o => prevOpen.some(p => Math.abs(o - p) <= 1)));
        rows.push({ d: dist, mask }); prevOpen = open; dist += Math.min(720, 420 + i * 14) + rnd(0, 70);
      }
      const mk = side => ({ side, x: 1, lane: 1, d: 0, slow: 1, hits: 0, inv: 0, hitRows: new Set(), ai: { row: -1 }, nextMove: 0 });
      const R = { L: mk('L'), R: mk('R') };
      let T = -1.2, last = Pause.now(), over = null, overAt = 0, shakeT = 0, raf = 0, done = false;
      const move = (r, d) => { r.lane = Math.max(0, Math.min(2, r.lane + d)); };
      const onKey = e => {
        if (!c.human || over) return;
        const k = e.key; let d = 0;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ф' || k === 'Ф') d = -1;
        else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'в' || k === 'В') d = 1;
        if (d) { e.preventDefault(); e.stopPropagation(); move(R[c.human], d); }
      };
      const onPtr = e => {
        if (!c.human || over) return;
        const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, mid = c.human === 'L' ? .25 : .75;
        move(R[c.human], x < mid ? -1 : 1);
      };
      window.addEventListener('keydown', onKey, true); cv.addEventListener('pointerdown', onPtr);
      S.cleanups.push(() => { window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(raf); });

      const frame = now => {
        if (S.dead || done) return;
        const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
        const W = cv.width, H = cv.height, halfW = W / 2, tw = Math.min(halfW * .8, H * .62), lw = tw / 3, carY = H * .74, carH = lw * 1.05, carW = lw * .62, obH = lw * .42;
        const x0 = k => (k === 'L' ? 0 : halfW) + (halfW - tw) / 2;
        if (T >= 0 && !over) {
          const base = Math.min(CFG.carMaxSpeed, CFG.carStartSpeed + CFG.carAccel * T);
          for (const k of ['L', 'R']) {
            const r = R[k];
            r.slow = Math.min(1, r.slow + dt * .6); r.d += base * r.slow * dt;
            r.x += (r.lane - r.x) * Math.min(1, dt * 14); if (r.inv > 0) r.inv -= dt;
            for (let i = 0; i < rows.length; i++) {
              const sy = carY - (rows[i].d - r.d);
              if (sy < -obH) break;
              if (sy > H + obH || r.hitRows.has(i) || Math.abs(sy - carY) > (carH + obH) * .5 * .9) continue;
              for (let l = 0; l < 3; l++) if ((rows[i].mask >> l & 1) && Math.abs(r.x - l) < .6) {
                r.hitRows.add(i);
                if (r.inv <= 0) { r.hits++; r.inv = .9; r.slow = .45; SND.crash(); shakeT = .3; }
                break;
              }
            }
            if (r.hits >= CFG.carHits && !over) { over = k; overAt = T; shakeT = .5; }
          }
          // бот (и обе машины, если людей нет)
          for (const k of ['L', 'R']) {
            if (k === c.human) continue;
            const r = R[k]; r.nextMove -= dt;
            let bi = -1, bahead = 1e9;
            for (let i = 0; i < rows.length; i++) { const a = rows[i].d - r.d; if (a > carH * .5 && a < 600 && a < bahead) { bahead = a; bi = i; } if (a > 600) break; }
            if (bi < 0) continue;
            if (r.ai.row !== bi) r.ai = { row: bi, seen: T, mistake: Math.random() < CFG.botMistake, done: false };
            if (!r.ai.done && T - r.ai.seen >= CFG.botReactMs / 1000 && r.nextMove <= 0) {
              const mask = rows[bi].mask;
              if (mask >> r.lane & 1) {
                if (!r.ai.mistake) {
                  const open = [0, 1, 2].filter(l => !(mask >> l & 1)).sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane));
                  if (open.length) { move(r, Math.sign(open[0] - r.lane)); r.nextMove = .13; }
                }
              } else r.ai.done = true;
            }
          }
          if (T > CFG.carTimeLimit && !over) over = R.L.hits === R.R.hits ? (Math.random() < .5 ? 'L' : 'R') : (R.L.hits > R.R.hits ? 'L' : 'R');
          if (over && !overAt) overAt = T;
        }
        if (over && T - overAt > .9 && !done) { done = true; cleanup(); res(over === 'L' ? 'R' : 'L'); return; }
        // ---- рисование ----
        g.save(); g.clearRect(0, 0, W, H);
        if (shakeT > 0) { shakeT -= dt; g.translate(rnd(-6, 6), rnd(-6, 6)); }
        g.fillStyle = COL.Lbg; g.fillRect(0, 0, halfW, H); g.fillStyle = COL.Rbg; g.fillRect(halfW, 0, halfW, H);
        g.imageSmoothingEnabled = false;
        for (const k of ['L', 'R']) {
          const r = R[k], rx = x0(k);
          g.fillStyle = k === 'L' ? '#2c2824' : '#7a6038'; g.fillRect(rx, 0, tw, H);
          g.fillStyle = COL.cream; g.fillRect(rx - 4, 0, 4, H); g.fillRect(rx + tw, 0, 4, H);
          g.strokeStyle = 'rgba(240,219,168,.55)'; g.lineWidth = 3; g.setLineDash([lw * .35, lw * .35]); g.lineDashOffset = -(r.d % (lw * .7));
          for (let l = 1; l < 3; l++) { g.beginPath(); g.moveTo(rx + l * lw, 0); g.lineTo(rx + l * lw, H); g.stroke(); }
          g.setLineDash([]);
          for (let i = 0; i < rows.length; i++) {
            const sy = carY - (rows[i].d - r.d); if (sy < -obH) break; if (sy > H + obH) continue;
            for (let l = 0; l < 3; l++) if (rows[i].mask >> l & 1) {
              const bx = rx + l * lw + lw * .12, bw = lw * .76;
              g.fillStyle = r.hitRows.has(i) ? '#7d2a20' : '#d9402b'; g.fillRect(bx, sy - obH / 2, bw, obH);
              g.fillStyle = '#f4efe4'; g.fillRect(bx, sy - obH * .12, bw, obH * .24);
              g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(bx, sy + obH * .38, bw, obH * .12);
            }
          }
          // машина
          const cx = rx + (r.x + .5) * lw;
          if (!(r.inv > 0 && Math.floor(T * 14) % 2)) {
            g.fillStyle = '#111'; for (const [ox, oy] of [[-1, -.32], [1, -.32], [-1, .32], [1, .32]]) g.fillRect(cx + ox * carW * .56 - carW * .09, carY + oy * carH - carH * .1, carW * .18, carH * .2);
            g.fillStyle = k === 'L' ? '#3a352f' : '#f2ece0'; g.strokeStyle = k === 'L' ? COL.cream : '#5a4630'; g.lineWidth = 3;
            g.beginPath(); (g.roundRect ? g.roundRect(cx - carW / 2, carY - carH / 2, carW, carH, 10) : g.rect(cx - carW / 2, carY - carH / 2, carW, carH)); g.fill(); g.stroke();
            g.fillStyle = k === 'L' ? '#6d5a3b' : '#c9a86a'; g.fillRect(cx - carW * .38, carY + carH * .22, carW * .76, carH * .18);
            const ps = lw * .66; if (imgs[k].complete) g.drawImage(imgs[k], cx - ps / 2, carY - ps * .62, ps, ps);
          }
          if (k === c.human) { g.fillStyle = k === 'L' ? COL.cream : COL.ink; g.font = `900 ${Math.max(14, lw * .2)}px Rubik,sans-serif`; g.textAlign = 'center'; g.fillText('▲ ТЫ', cx, carY + carH * .95); }
          // жизни: 3 кружка
          for (let i = 0; i < CFG.carHits; i++) {
            const hx = rx + tw / 2 + (i - (CFG.carHits - 1) / 2) * lw * .34, hy = H * .1;
            g.beginPath(); g.arc(hx, hy, lw * .12, 0, 7); g.fillStyle = i < r.hits ? '#e63a2a' : 'rgba(255,255,255,.18)'; g.fill();
            g.lineWidth = 2; g.strokeStyle = k === 'L' ? COL.cream : COL.ink; g.stroke();
          }
          if (over === k) { g.fillStyle = 'rgba(230,40,30,.3)'; g.fillRect(k === 'L' ? 0 : halfW, 0, halfW, H); g.font = `900 ${lw}px Rubik`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('💥', cx, carY); }
        }
        g.fillStyle = COL.cream; g.fillRect(halfW - 3, 0, 6, H);
        if (T < 0) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `900 ${H * .25}px Rubik`; g.textAlign = 'center'; g.fillText(T < -.6 ? '2' : '1', W / 2, H * .5); }
        else if (T < .4) { g.fillStyle = '#fff'; g.font = `900 ${H * .16}px Rubik`; g.textAlign = 'center'; g.fillText('ГОНКА!', W / 2, H * .5); }
        g.restore();
        raf = requestAnimationFrame(frame);
      };
      const cleanup = () => { window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(raf); };
      raf = requestAnimationFrame(frame);
    });
  }

  /* =====================================================================
     МИНИИГРА 2: РУССКАЯ РУЛЕТКА (6 камер, патрон один; если за 5 выстрелов никто не умер — шестой убивает наверняка)
     ===================================================================== */
  async function playRoulette(S, c) {
    const st = c.stage, N = CFG.chambers;
    st.classList.add('dv-rl');
    st.insertAdjacentHTML('beforeend', figHtml(S) +
      `<div class="dv-gunw"><svg class="dv-gun" viewBox="0 0 230 120"><rect x="112" y="40" width="104" height="15" rx="3" fill="#4b4f57"/><rect x="204" y="32" width="7" height="9" fill="#2f3237"/>` +
      `<rect x="58" y="36" width="82" height="36" rx="8" fill="#5b606a"/><rect x="82" y="29" width="36" height="50" rx="7" fill="#3d4047"/><g stroke="#23252a" stroke-width="2"><line x1="92" y1="31" x2="92" y2="77"/><line x1="100" y1="31" x2="100" y2="77"/><line x1="108" y1="31" x2="108" y2="77"/></g>` +
      `<polygon points="50,70 78,70 66,112 36,112" fill="#7a4a24"/><path d="M86 74 q12 24 32 0" stroke="#2b2d31" stroke-width="5" fill="none"/><polygon points="56,30 72,20 72,38" fill="#3d4047"/><rect x="190" y="38" width="30" height="4" fill="#fff" opacity="0"/></svg><div class="dv-flash"></div></div>` +
      `<div class="dv-cylw"><div class="dv-ptr"></div><div class="dv-cyl">${Array.from({ length: N }, (_, i) => `<b style="--a:${i * 360 / N}deg"></b>`).join('')}</div></div>` +
      `<div class="dv-msg"></div><button class="dv-btn" hidden>Выстрелить</button>`);
    const gunw = st.querySelector('.dv-gunw'), flash = st.querySelector('.dv-flash'), cyl = st.querySelector('.dv-cyl'), msg = st.querySelector('.dv-msg'), btn = st.querySelector('.dv-btn');
    const figs = { L: st.querySelector('.dv-fig.L'), R: st.querySelector('.dv-fig.R') };
    const bullet = Math.floor(Math.random() * N);
    let holder = Math.random() < .5 ? 'L' : 'R', rot = 0;
    const place = h => { gunw.style.transform = `translate(-50%,-50%) translateX(${h === 'L' ? -17 : 17}vmin) scaleX(${h === 'L' ? 1 : -1})`; };
    place(holder);
    msg.textContent = 'Барабан крутится…';
    rot = 360 * 4 + Math.floor(Math.random() * N) * (360 / N); void cyl.offsetWidth;
    cyl.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${rot}deg)` }], { duration: 950, easing: 'cubic-bezier(.15,.6,.25,1)' }); cyl.style.transform = `rotate(${rot}deg)`;
    for (let i = 0; i < 12; i++) setTimeout(() => !S.dead && SND.tick(), i * 70);
    await sleep(S, 1000);
    for (let shot = 0; shot < N; shot++) {
      place(holder); await sleep(S, 200);
      msg.textContent = `Пистолет у ${holder === 'L' ? 'чёрных' : 'белых'}. ${holder === c.human ? 'Твой выстрел!' : 'Целится…'}`;
      figs[holder].classList.add('turn'); figs[holder === 'L' ? 'R' : 'L'].classList.remove('turn');
      if (holder === c.human) await waitHuman(S, btn); else await sleep(S, rnd(350, 700));
      rot += 360 / N; cyl.style.transition = 'transform .2s ease-out'; cyl.style.transform = `rotate(${rot}deg)`; SND.tick();
      await sleep(S, 320);
      const target = holder === 'L' ? 'R' : 'L';
      if (shot === bullet) {
        SND.bang(); flash.animate([{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 220 });
        shake(st, 14, 400); gunw.animate([{ marginLeft: 0 }, { marginLeft: (holder === 'L' ? -3 : 3) + 'vmin' }, { marginLeft: 0 }], { duration: 200 });
        const p = centerPct(st, figs[target]);
        bloodBurst(st, p.x, p.y, { pink: c.pink, scale: 1.3 });
        figs[target].classList.add('dead'); msg.textContent = 'БАХ!';
        await sleep(S, 650);
        return holder;
      }
      SND.click(); msg.textContent = 'Щёлк… пусто. (' + (shot + 1) + ' из ' + N + ')';
      await sleep(S, 280);
      holder = target;
    }
    return holder;
  }

  /* =====================================================================
     МИНИИГРА 3: КРОКОДИЛ (общее поле: 8 зубов, один «больной»; нажал не тот — крокодил кусает)
     ===================================================================== */
  async function playCroc(S, c) {
    const st = c.stage, N = CFG.crocTeeth;
    st.classList.add('dv-cr');
    st.insertAdjacentHTML('beforeend', figHtml(S) +
      `<div class="dv-croc"><div class="cr-up"><i class="cr-eye a"></i><i class="cr-eye b"></i></div><div class="cr-mouth"></div>` +
      `<div class="cr-low"><div class="cr-teeth">${Array.from({ length: N }, (_, i) => `<button class="cr-t" data-i="${i}"></button>`).join('')}</div></div></div><div class="dv-msg"></div>`);
    const up = st.querySelector('.cr-up'), msg = st.querySelector('.dv-msg'), teeth = [...st.querySelectorAll('.cr-t')];
    const figs = { L: st.querySelector('.dv-fig.L'), R: st.querySelector('.dv-fig.R') };
    const bad = Math.floor(Math.random() * N); let turn = Math.random() < .5 ? 'L' : 'R';
    const pressed = new Set();
    for (;;) {
      figs[turn].classList.add('turn'); figs[turn === 'L' ? 'R' : 'L'].classList.remove('turn');
      msg.textContent = `Ход ${SIDE_RU[turn]}. ${turn === c.human ? 'Нажми на зуб!' : 'Думает…'}`;
      let pick;
      if (turn === c.human) {
        pick = await new Promise(res => {
          const h = e => { const t = e.target.closest('.cr-t'); if (!t || pressed.has(+t.dataset.i)) return; st.removeEventListener('click', h); st.classList.remove('myturn'); res(+t.dataset.i); };
          st.classList.add('myturn'); st.addEventListener('click', h);
          S.cleanups.push(() => st.removeEventListener('click', h));
        });
      } else {
        await sleep(S, rnd(350, 700));
        const free = teeth.map((_, i) => i).filter(i => !pressed.has(i)); pick = free[Math.floor(Math.random() * free.length)];
        teeth[pick].classList.add('pick'); await sleep(S, 200);
      }
      pressed.add(pick);
      if (pick === bad) {
        teeth[pick].classList.add('bad'); await sleep(S, 120);
        up.classList.add('bite'); SND.bite(); shake(st, 16, 450);
        const p = centerPct(st, figs[turn]); bloodBurst(st, p.x, p.y, { pink: c.pink, scale: 1.1 });
        figs[turn].classList.add('dead'); msg.textContent = 'ХРУМ!';
        await sleep(S, 650);
        return turn === 'L' ? 'R' : 'L';
      }
      teeth[pick].classList.remove('pick'); teeth[pick].classList.add('down'); SND.click();
      msg.textContent = 'Ничего…'; await sleep(S, 200);
      turn = turn === 'L' ? 'R' : 'L';
    }
  }

  const GAMES = [
    { id: 'cars', title: 'Машинки', play: playCars },
    { id: 'roulette', title: 'Русская рулетка', play: playRoulette },
    { id: 'croc', title: 'Крокодил', play: playCroc }
  ];

  /* ---------- запуск дуэли ---------- */
  function cancel() {
    const S = cur; if (!S) return; cur = null;
    S.dead = true; for (const t of S.timers) clearTimeout(t); S.timers.clear();
    for (const f of S.cleanups) try { f(); } catch (e) {}
    S.root.remove(); if (S.resolve) S.resolve(null);
  }
  function run(opts) {
    cancel();
    const S = { root: $e('div', 'dv-root'), dead: false, timers: new Set(), cleanups: [], opts };
    document.body.appendChild(S.root); cur = S;
    S.img = { L: opts.pimg(opts.L.piece), R: opts.pimg(opts.R.piece) };
    S.names = { L: NAMES[Math.abs(opts.L.piece) - 1], R: NAMES[Math.abs(opts.R.piece) - 1] };
    const human = opts.L.human ? 'L' : (opts.R.human ? 'R' : null);
    return new Promise(async resolve => {
      S.resolve = resolve;
      try {
        ac();
        let pool = GAMES.filter(g => !opts.only || opts.only.includes(g.id)); pool = shuffle(pool.slice());
        const games = pool.slice(0, CFG.rounds), score = { L: 0, R: 0 }, dots = games.map(() => null);
        for (let r = 0; r < games.length; r++) {
          await vsScreen(S, { dots, fillIdx: r > 0 ? r - 1 : -1, text: games[r].title });
          if (S.dead) return;
          S.root.innerHTML = '';
          const stage = $e('div', 'dv-stage', header(S, dots)); S.root.appendChild(stage);
          const w = await games[r].play(S, { stage, human, img: S.img, pink: !!opts.pink });
          if (S.dead) return;
          for (const f of S.cleanups.splice(0)) try { f(); } catch (e) {}
          score[w]++; dots[r] = w;
          await banner(S, stage, w);
          if (S.dead) return;
          if (score[w] >= CFG.winsNeeded) break;
        }
        const winner = score.L === score.R ? (Math.random() < .5 ? 'L' : 'R') : (score.L > score.R ? 'L' : 'R');
        await vsScreen(S, { dots, fillIdx: dots.reduce((a, x, i) => x ? i : a, -1), text: 'Победили ' + SIDE_RU[winner] + '!', final: winner, ms: 1100 });
        if (S.dead) return;
        cur = null; S.root.remove(); resolve(winner);
      } catch (e) { console.error('Ошибка дуэли:', e); if (cur === S) { cur = null; S.root.remove(); } resolve(null); }
    });
  }
  window.Duel = { run, cancel, bloodBurst, GAMES };
})();
