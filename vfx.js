/* =====================================================================
   БИБЛИОТЕКА ВИЗУАЛЬНЫХ ЭФФЕКТОВ — можно использовать в любых навыках
   ---------------------------------------------------------------------
   VFX.blackLightning(parent, { from:{x,y}, to:{x,y}, bolts, power, ms })
        чёрная молния с красной каймой. parent — квадратный слой (у нас это #fx над доской),
        координаты from/to — в ПРОЦЕНТАХ этого слоя (0..100). Можно звать много раз, молнии сами исчезают.
   VFX.screenFlash()        — аниме-вспышка: экран на миг белый, мерцание, возврат
   VFX.shake(el, px, ms)    — дрожание элемента
   VFX.thunderSound()       — звук разряда молнии (синтезируется, файлы не нужны)
   VFX.ring(parent, x, y, {size, color, ms, width})   — кольцо-импульс, расходится от точки (x,y в % слоя)
   VFX.afterimage(parent, src, x, y, w, {life, opacity, blur}) — «шлейф»: призрачная копия картинки, угасающая на месте
   VFX.streak(parent, x, y, angleRad, len, {color})   — линия скорости (за движущимся объектом)
   VFX.hitSound(pitch)      — короткий удар/щелчок
   VFX.windLoop()           — гул ветра; возвращает {set(скорость 0..1), stop()}
   ===================================================================== */
const VFX = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const NS = 'http://www.w3.org/2000/svg';
  const rnd = (a, b) => a + Math.random() * (b - a);
  let actx = null;
  const ctx = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} return actx; };

  /* ломаная линия «молнии» между двумя точками */
  function boltPoints(a, b, jag, segs) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, pts = [[a.x, a.y]];
    for (let i = 1; i < segs; i++) {
      const t = i / segs, off = rnd(-jag, jag) * (1 - Math.abs(t - .5) * .5);
      pts.push([a.x + dx * t + nx * off, a.y + dy * t + ny * off]);
    }
    pts.push([b.x, b.y]);
    return pts;
  }
  const toD = pts => 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' L');

  function blackLightning(parent, o) {
    const from = o.from, to = o.to, bolts = o.bolts || 3, power = o.power || 1, ms = o.ms || 520;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9;overflow:visible;filter:drop-shadow(0 0 .6px #ff2a2a) drop-shadow(0 0 2.4px #b00000)';
    const frames = [];                          // 3 кадра с разной формой молнии — из них получается мерцание
    for (let f = 0; f < 3; f++) {
      const g = document.createElementNS(NS, 'g'); g.style.opacity = 0;
      for (let k = 0; k < bolts; k++) {
        const main = boltPoints(from, { x: to.x + rnd(-1.5, 1.5), y: to.y + rnd(-1.5, 1.5) }, Math.max(2.5, len * .12) * (k ? 1.4 : 1), 9);
        const paths = [main];
        for (let j = 0; j < 2; j++) {           // ответвления
          const i = Math.floor(rnd(2, main.length - 2)), p = main[i], ang = rnd(0, Math.PI * 2), l = rnd(5, 12) * power;
          paths.push(boltPoints({ x: p[0], y: p[1] }, { x: p[0] + Math.cos(ang) * l, y: p[1] + Math.sin(ang) * l }, 2, 4));
        }
        for (const pts of paths) {
          const w = pts === main ? 1.5 * power : .8 * power;
          for (const [col, ww] of [['#ff2a2a', w * 2.4], ['#000', w]]) {
            const pa = document.createElementNS(NS, 'path');
            pa.setAttribute('d', toD(pts)); pa.setAttribute('fill', 'none'); pa.setAttribute('stroke', col);
            pa.setAttribute('stroke-width', ww); pa.setAttribute('stroke-linejoin', 'round'); pa.setAttribute('stroke-linecap', 'round');
            g.appendChild(pa);
          }
        }
      }
      svg.appendChild(g); frames.push(g);
    }
    parent.appendChild(svg);
    const step = ms / 9;                        // мерцание: кадры быстро сменяют друг друга
    for (let i = 0; i < 9; i++) {
      const g = frames[i % 3];
      g.animate([{ opacity: 1 }, { opacity: 1 }], { delay: i * step, duration: step, fill: 'none' }).onfinish = () => {};
      setTimeout(() => { frames.forEach(x => x.style.opacity = 0); g.style.opacity = i % 4 === 3 ? .35 : 1; }, i * step);
    }
    setTimeout(() => svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = () => svg.remove(), ms);
    return svg;
  }

  function screenFlash() {
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:200;pointer-events:none;background:#fff';
    document.body.appendChild(o);
    o.animate([{ opacity: 1 }, { opacity: 1, offset: .12 }, { opacity: 0, offset: .2 }, { opacity: .85, offset: .3, background: '#000' }, { opacity: 0, offset: .4 },
      { opacity: .7, offset: .5, background: '#fff' }, { opacity: 0, offset: .75 }, { opacity: .25, offset: .82 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }).onfinish = () => o.remove();
    document.body.animate([{ filter: 'invert(1)' }, { filter: 'none', offset: .15 }, { filter: 'invert(1) contrast(1.4)', offset: .3 }, { filter: 'none', offset: .45 }, { filter: 'none' }], { duration: 420 });
  }

  function shake(el, px, ms) {
    px = px || 10; ms = ms || 450;
    const kf = [], n = Math.round(ms / 18);
    for (let i = 0; i < n; i++) { const k = 1 - i / n; kf.push({ transform: `translate(${rnd(-px, px) * k}px,${rnd(-px, px) * k}px)` }); }
    kf.push({ transform: 'translate(0,0)' });
    el.animate(kf, { duration: ms, easing: 'linear' });
  }

  function thunderSound() {
    const a = ctx(); if (!a) return;
    try {
      const t0 = a.currentTime, dur = .9, buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3) * (i % 900 < 60 ? 1 : .55); }   // треск
      const n = a.createBufferSource(); n.buffer = buf;
      const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const g = a.createGain(); g.gain.setValueAtTime(.9, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
      n.connect(hp); hp.connect(g); g.connect(a.destination); n.start(t0);
      const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + .5);   // удар
      const og = a.createGain(); og.gain.setValueAtTime(.9, t0); og.gain.exponentialRampToValueAtTime(.001, t0 + .6);
      o.connect(og); og.connect(a.destination); o.start(t0); o.stop(t0 + .7);
    } catch (e) {}
  }

  function ring(parent, x, y, o) {
    o = o || {}; const sz = o.size || 14, e = document.createElement('div');
    e.style.cssText = `position:absolute;pointer-events:none;z-index:8;border-radius:50%;left:${x}%;top:${y}%;width:${sz}%;height:${sz}%;margin:-${sz / 2}% 0 0 -${sz / 2}%;border:${o.width || 3}px solid ${o.color || '#fff'};box-shadow:0 0 12px ${o.color || '#fff'},inset 0 0 8px ${o.color || '#fff'}`;
    parent.appendChild(e);
    e.animate([{ transform: 'scale(.15)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: o.ms || 520, easing: 'ease-out', fill: 'forwards' }).onfinish = () => e.remove();
    return e;
  }
  function afterimage(parent, src, x, y, w, o) {
    o = o || {}; const e = document.createElement('img');
    e.src = src; e.alt = '';
    e.style.cssText = `position:absolute;pointer-events:none;z-index:5;object-fit:contain;left:${x}%;top:${y}%;width:${w}%;height:${w}%;opacity:${o.opacity || .4};filter:blur(${o.blur || 2}px) brightness(1.4) drop-shadow(0 0 6px ${o.color || '#ff8a3a'})`;
    parent.appendChild(e);
    e.animate([{ opacity: o.opacity || .4, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.85)' }], { duration: o.life || 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => e.remove();
  }
  function streak(parent, x, y, ang, len, o) {
    o = o || {}; const e = document.createElement('div');
    e.style.cssText = `position:absolute;pointer-events:none;z-index:4;left:${x}%;top:${y}%;width:${len}%;height:.35%;margin-top:-.17%;transform-origin:0 50%;transform:rotate(${ang}rad);background:linear-gradient(90deg,${o.color || 'rgba(255,200,120,.9)'},rgba(255,200,120,0));border-radius:3px`;
    parent.appendChild(e);
    e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: o.life || 260, fill: 'forwards' }).onfinish = () => e.remove();
  }
  function hitSound(pitch) {
    const a = ctx(); if (!a) return;
    try {
      const t0 = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.type = 'square'; o.frequency.setValueAtTime((pitch || 1) * 220, t0); o.frequency.exponentialRampToValueAtTime((pitch || 1) * 60, t0 + .12);
      g.gain.setValueAtTime(.25, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + .14);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + .16);
      const buf = a.createBuffer(1, a.sampleRate * .08, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const n = a.createBufferSource(); n.buffer = buf; const ng = a.createGain(); ng.gain.value = .35; n.connect(ng); ng.connect(a.destination); n.start(t0);
    } catch (e) {}
  }
  function windLoop() {
    const a = ctx(); if (!a) return { set() {}, stop() {} };
    try {
      const buf = a.createBuffer(1, a.sampleRate * 1.5, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = a.createBufferSource(); n.buffer = buf; n.loop = true;
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = .8;
      const g = a.createGain(); g.gain.value = 0;
      n.connect(bp); bp.connect(g); g.connect(a.destination); n.start();
      return {
        set(s) { const t = a.currentTime; g.gain.setTargetAtTime(Math.min(.35, s * .35), t, .05); bp.frequency.setTargetAtTime(300 + s * 1800, t, .05); },
        stop() { g.gain.setTargetAtTime(0, a.currentTime, .05); setTimeout(() => { try { n.stop(); } catch (e) {} }, 300); }
      };
    } catch (e) { return { set() {}, stop() {} }; }
  }
  return { blackLightning, screenFlash, shake, thunderSound, ring, afterimage, streak, hitSound, windLoop };
})();
