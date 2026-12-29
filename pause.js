/* =====================================================================
   ПАУЗА (F9 или кнопка ⏸) и МИНУТА НА ХОД.
   Игровые файлы берут таймеры отсюда (setTimeout, кадры, часы), поэтому на паузе
   замирает всё: боты, анимации, мини-игры. Сетевая связь свои таймеры не отдаёт.
   Режим регистрируется так:
     Pause.mode({ live(), can(), who(), send(msg), exit(), clock(), lose() })
       live  — партия идёт и на экране;  can — это устройство может ставить паузу
       who   — номер игрока;             send — передать остальным в сети
       clock — null (без таймера) или { key, run }: новый key = новая минута
       lose  — минута вышла
   ===================================================================== */
window.Pause = (() => {
  'use strict';
  const ST = window.setTimeout.bind(window), CT = window.clearTimeout.bind(window), SI = window.setInterval.bind(window);
  const RAF = window.requestAnimationFrame.bind(window), CAF = window.cancelAnimationFrame.bind(window);
  const realNow = () => performance.now(), LIMIT = 60;
  let paused = false, since = 0, offset = 0, counting = [], mode = null, layer = null, btn = null, clockEl = null;
  const modes = [], waiting = new Set(), frozen = [];

  /* ---------- замирающее время ---------- */
  const now = () => (paused ? since : realNow()) - offset;
  const date = () => Date.now() - offset - (paused ? realNow() - since : 0);
  function arm(h) { h.t0 = realNow(); h.id = ST(() => { waiting.delete(h); h.fn(...h.args); }, h.left); }
  function setTimeoutP(fn, ms, ...args) { const h = { fn, args, left: Math.max(0, +ms || 0) }; waiting.add(h); if (!paused) arm(h); return h; }
  function clearTimeoutP(h) { if (h && typeof h === 'object') { CT(h.id); waiting.delete(h); } else CT(h); }
  const setIntervalP = (fn, ms) => SI(() => { if (!paused) fn(); }, ms);
  function rafP(fn) { const h = {}; const step = t => { if (paused) h.id = RAF(step); else fn(t - offset); }; h.id = RAF(step); return h; }
  function cafP(h) { if (h && typeof h === 'object') CAF(h.id); else CAF(h); }

  function freeze() {
    if (paused) return;
    paused = true; since = realNow();
    for (const h of waiting) { CT(h.id); h.left = Math.max(0, h.left - (since - h.t0)); }
    for (const a of document.getAnimations ? document.getAnimations() : []) {
      const el = a.effect && a.effect.target; if (a.playState !== 'running' || (el && el.closest && el.closest('.pzmsg,#pzlayer'))) continue;
      a.pause(); frozen.push(a);
    }
    for (const v of document.querySelectorAll('video')) if (!v.paused) { v.pause(); frozen.push(v); }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    layer.classList.add('on');
  }
  function thaw() {
    if (!paused) return;
    offset += realNow() - since; paused = false;
    for (const h of waiting) arm(h);
    for (const a of frozen.splice(0)) { try { a.play(); } catch (e) {} }
    layer.classList.remove('on');
  }

  /* ---------- сообщения и отсчёт ---------- */
  function msg(t) {
    const e = document.createElement('div'); e.className = 'pzmsg'; e.textContent = t;
    document.body.appendChild(e); ST(() => e.remove(), 2600);
  }
  const stopCount = () => { for (const t of counting.splice(0)) CT(t); };
  const current = () => modes.find(m => m.live()) || null;
  function apply(on, p) {                                     // on: поставить или снять; p: номер игрока
    if (on) {
      if (paused || counting.length) return;
      [3, 2, 1].forEach((n, k) => counting.push(ST(() => msg('Пауза через ' + n + '...'), k * 1000)));
      counting.push(ST(() => { counting = []; freeze(); msg('Игрок ' + p + ' поставил паузу'); }, 3000));
    } else {
      const was = paused; stopCount(); thaw();
      msg(was ? 'Игрок ' + p + ' возобновил игру' : 'Игрок ' + p + ' отменил паузу');
    }
  }
  function toggle() {
    const m = current(); if (!m || !m.can()) return;
    const on = !(paused || counting.length), p = +m.who() || 1;
    apply(on, p); if (m.send) m.send({ on, p });
  }
  const remote = d => { if (d && current()) apply(!!d.on, Math.max(1, Math.min(8, +d.p || 1))); };
  const state = () => ({ on: paused || counting.length > 0 });
  function reset() { stopCount(); thaw(); }

  /* ---------- минута на ход ---------- */
  let key = null, left = LIMIT, last = 0;
  function tickClock() {
    const m = current(), c = m && m.clock ? m.clock() : null, t = now(), dt = (t - last) / 1000; last = t;
    if (!c) { clockEl.classList.add('hidden'); key = null; return; }
    if (c.key !== key) { key = c.key; left = LIMIT; }
    else if (c.run && left > 0) { left -= dt; if (left <= 0) { left = 0; m.lose(); } }
    const s = Math.ceil(left);
    clockEl.textContent = '⏱ ' + (s >= 60 ? '1:00' : '0:' + String(s).padStart(2, '0'));
    clockEl.classList.remove('hidden'); clockEl.classList.toggle('low', s <= 10);
  }

  /* ---------- экран ---------- */
  function build() {
    const box = document.createElement('div'); box.id = 'pzbox';
    box.innerHTML = '<div id="pzclock" class="hidden"></div><button id="pzbtn" class="hidden" title="F9">⏸</button>';
    layer = document.createElement('div'); layer.id = 'pzlayer';
    layer.innerHTML = '<div><b>⏸ ПАУЗА</b><button data-z="go">▶ Продолжить (F9)</button><button data-z="exit">← Выйти</button></div>';
    document.body.append(layer, box);
    btn = box.querySelector('#pzbtn'); clockEl = box.querySelector('#pzclock');
    btn.onclick = toggle;
    layer.addEventListener('click', e => {
      const k = e.target.dataset && e.target.dataset.z, m = current();
      if (k === 'go') toggle();
      else if (k === 'exit') { stopCount(); if (m) m.exit(); thaw(); }
    });
    SI(() => {
      const m = current();
      if (!m) { if (paused || counting.length) reset(); }
      btn.classList.toggle('hidden', !(m && m.can()));
      layer.querySelector('[data-z=go]').classList.toggle('hidden', !(m && m.can()));
      if (!paused) tickClock();
    }, 200);
  }
  /* F9 — пауза; пока пауза, остальные клавиши молчат */
  window.addEventListener('keydown', e => {
    if (e.key === 'F9') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && layer) toggle(); return; }
    if (paused && e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation();
    if (paused && !(e.target.closest && e.target.closest('#pzlayer,#pzbox'))) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);

  return { now, date, setTimeout: setTimeoutP, clearTimeout: clearTimeoutP, setInterval: setIntervalP, raf: rafP, caf: cafP, mode: m => modes.push(m), toggle, remote, state, get paused() { return paused; } };
})();
