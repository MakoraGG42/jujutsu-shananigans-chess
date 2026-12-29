/* Рулетка: только внешний вид и эффекты (колесо, вращение, конфетти, звуки). Призы и цены — в app.js. */
window.Roulette = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  let ac = null;
  function audio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} return ac; }
  function tone(f, at, len, vol, type) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + .02);
  }
  function crack(at, vol) {                       // хлопушка
    const a = audio(); if (!a) return;
    const n = Math.floor(a.sampleRate * .25), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = a.createBufferSource(), g = a.createGain(); s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(a.destination); s.start(a.currentTime + at);
  }

  /* все сектора выглядят одинаково: яркие цвета просто чередуются по кругу */
  const COLORS = [['#ff5a4f', '#a5101c'], ['#ffd23f', '#c97a00'], ['#35b96a', '#0d6b37'], ['#3fa7ff', '#104fa8'], ['#c46bff', '#5b1599'], ['#ff8a2a', '#b3470a']];
  function lamps(box) {                              // неподвижный обод с лампочками
    if (!box || box.querySelector('.bulb')) return;
    for (let i = 0; i < 32; i++) {
      const b = document.createElement('i'), a = i / 32 * Math.PI * 2; b.className = 'bulb' + (i % 2 ? ' alt' : '');
      b.style.left = 50 + Math.cos(a) * 47.2 + '%'; b.style.top = 50 + Math.sin(a) * 47.2 + '%'; box.appendChild(b);
    }
  }
  function draw(cv, list) {
    lamps(cv.parentNode);
    const x = cv.getContext('2d'), W = cv.width, R = W / 2, n = list.length, step = Math.PI * 2 / n;
    const circle = r => { x.beginPath(); x.arc(R, R, r, 0, Math.PI * 2); };
    x.clearRect(0, 0, W, W);
    circle(R - 1); x.fillStyle = '#3a2204'; x.fill();
    list.forEach((s, i) => {
      const mid = -Math.PI / 2 + i * step, [light, dark] = COLORS[i % COLORS.length];
      const g = x.createRadialGradient(R, R, W * .08, R, R, R * .96); g.addColorStop(0, dark); g.addColorStop(.55, light); g.addColorStop(1, dark);
      x.beginPath(); x.moveTo(R, R); x.arc(R, R, R * .955, mid - step / 2, mid + step / 2); x.closePath();
      x.fillStyle = g; x.fill(); x.strokeStyle = '#fff3c4'; x.lineWidth = W / 260; x.stroke();
      x.save(); x.translate(R, R); x.rotate(mid); x.textAlign = 'right'; x.textBaseline = 'middle';
      x.font = '900 ' + W * .031 + 'px system-ui, sans-serif'; x.lineJoin = 'round'; x.lineWidth = W / 140; x.strokeStyle = 'rgba(20,5,0,.85)';
      x.strokeText(s.t, R * .79, 0); x.fillStyle = '#fff'; x.fillText(s.t, R * .79, 0);
      x.font = W * .05 + 'px system-ui, sans-serif'; x.fillText(s.ic, R * .925, 0); x.restore();
    });
    /* золотой обод и штырьки */
    const gold = x.createLinearGradient(0, 0, W, W); ['#fff6c2', '#e0a520', '#8a5a00', '#ffe27a', '#a56d00'].forEach((c, i) => gold.addColorStop(i / 4, c));
    circle(R * .97); x.lineWidth = R * .05; x.strokeStyle = gold; x.stroke();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i + .5) * step; x.beginPath(); x.arc(R + Math.cos(a) * R * .955, R + Math.sin(a) * R * .955, W * .011, 0, Math.PI * 2);
      x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#6b4300'; x.stroke();
    }
    /* ступица со звездой */
    for (const [r, f] of [[.2, gold], [.165, '#6d0f16'], [.145, gold]]) { circle(R * r); x.fillStyle = f; x.fill(); x.lineWidth = 3; x.strokeStyle = '#4a2c00'; x.stroke(); }
    x.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = R * (i % 2 ? .05 : .115); x.lineTo(R + Math.cos(a) * r, R + Math.sin(a) * r); }
    x.closePath(); x.fillStyle = '#b3121f'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff3c4'; x.stroke();
  }
  function spin(el, idx, total, ms, sound) {
    const step = 360 / total, end = 360 * 6 - idx * step + (Math.random() - .5) * step * .7, box = el.parentNode;
    el.style.transform = 'rotate(' + end + 'deg)';
    box.classList.add('spinning');
    if (el.animate) el.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(' + end + 'deg)' }], { duration: ms, easing: 'cubic-bezier(.12,.7,.12,1)' });
    if (sound) for (let i = 0, t = 0, gap = .045; t < ms / 1000 - .3; i++, t += gap, gap *= 1.07) tone(900 + (i % 2) * 120, t, .03, .08, 'square');
    return new Promise(r => setTimeout(() => { box.classList.remove('spinning'); r(); }, ms + 80));
  }

  /* конфетти, монеты, вспышки */
  function rain(n, coins) {
    const colors = ['#ffd84a', '#ff5a7a', '#5ad1ff', '#7dff6a', '#c78bff', '#ff9a3c'], W = innerWidth, H = innerHeight;
    for (let i = 0; i < n; i++) {
      const coin = coins && i % 3 === 0, e = document.createElement(coin ? 'img' : 'i');
      e.className = 'rconf';
      if (coin) e.src = 'png/money.png';
      else { e.style.background = colors[i % colors.length]; e.style.width = 6 + Math.random() * 8 + 'px'; e.style.height = 8 + Math.random() * 12 + 'px'; }
      document.body.appendChild(e);
      const left = i % 2 === 0, x0 = left ? -20 : W + 20, x1 = Math.random() * W, y1 = Math.random() * H * .55;
      e.animate([{ transform: `translate(${x0}px,${H * .8}px) rotate(0)` }, { transform: `translate(${x1}px,${y1}px) rotate(${Math.random() * 720}deg)`, offset: .4 },
        { transform: `translate(${x1 + (Math.random() - .5) * 120}px,${H + 40}px) rotate(${Math.random() * 1440}deg)`, opacity: .9 }],
        { duration: 1900 + Math.random() * 1600, delay: Math.random() * 500, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => e.remove();
    }
  }
  function flash(color) {
    const f = document.createElement('div'); f.className = 'rflash'; f.style.background = color; document.body.appendChild(f);
    f.animate([{ opacity: .85 }, { opacity: 0 }, { opacity: .6 }, { opacity: 0 }], { duration: 800 }).onfinish = () => f.remove();
  }
  function banner(text, cls) {
    for (const o of document.querySelectorAll('.rbanner')) o.remove();
    const b = document.createElement('div'); b.className = 'rbanner ' + cls; b.textContent = text; document.body.appendChild(b);
    setTimeout(() => b.remove(), 2600);
  }
  /* level: 'bad' | 'mid' | 'good' | 'jack' */
  function result(level, text, fx) {
    if (level === 'bad') { [392, 330, 262, 196].forEach((f, i) => tone(f, i * .16, .28, .18, 'sawtooth')); if (fx) { flash('#c01830'); banner(text, 'bad'); } return; }
    if (level === 'mid') { [660, 880].forEach((f, i) => tone(f, i * .1, .2, .18)); if (fx) banner(text, 'mid'); return; }
    const big = level === 'jack';
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * .1, .35, .22, 'square'));
    for (let i = 0; i < (big ? 9 : 4); i++) crack(i * .17 + Math.random() * .05, .7);
    if (!fx) return;
    rain(big ? 260 : 110, true); flash('#fff3b0'); banner((big ? '🎉 ДЖЕКПОТ! ' : '✨ ') + text, big ? 'jack' : 'good');
    if (big) { setTimeout(() => { rain(160, true); flash('#ffd84a'); }, 700); }
  }
  return { draw, spin, result, audio };
})();
