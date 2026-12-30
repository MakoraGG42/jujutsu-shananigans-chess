/* «ТикТак»: лента коротких вертикальных роликов. Встроенные ролики рисуются прямо тут на canvas,
   свои mp4 кладутся в videos/ (список в videos/list.js). Пока ролик на экране — растёт настроение короля. */
window.TikTok = (() => {
  const setTimeout = Pause.setTimeout, clearTimeout = Pause.clearTimeout, setInterval = Pause.setInterval, requestAnimationFrame = Pause.raf, cancelAnimationFrame = Pause.caf; // пауза замораживает игру
  const W = 270, H = 480, LEN = 8;
  let box = null, timer = 0, raf = 0, idx = 0, order = [], t0 = 0, lastSec = 0, onSec = null;
  const rnd = n => Math.floor(Math.random() * n);
  const txt = (g, s, x, y, size, col) => { g.font = '900 ' + size + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size / 6; g.strokeStyle = '#000'; if (col !== null) g.strokeText(s, x, y); g.fillStyle = col || '#fff'; g.fillText(s, x, y); };
  const em = (g, s, x, y, size, rot, sx) => { g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(sx || 1, 1); g.font = size + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(s, 0, 0); g.restore(); };
  const bg = (g, a, b) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const CLIPS = [
    { who: 'kot_grossmeister', cap: 'учу кота сицилианской защите', draw(g, t) {
      bg(g, '#ffcf8a', '#c2553a'); for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { g.fillStyle = (r + c) % 2 ? '#7a4a2a' : '#f0d9a8'; g.fillRect(c * 45, 300 + r * 45, 45, 45); }
      const k = Math.floor(t / 1.3) % 6; em(g, '♟️', 22 + k * 45, 340, 40);
      em(g, '🐈', 135 + Math.sin(t * 1.2) * 40, 240, 130, Math.sin(t * 3) * .08);
      if (t % 4 > 2.6) { em(g, '🐾', 22 + k * 45, 330 - (t % 1) * 20, 44); txt(g, 'СБРОСИЛ!', 135, 150, 30, '#ffe14a'); }
    } },
    { who: 'peshka_dance', cap: 'когда доска свободна и все ушли', draw(g, t) {
      bg(g, '#1a0838', '#05010d'); for (let i = 0; i < 6; i++) { g.fillStyle = 'hsla(' + ((i * 60 + t * 90) % 360) + ',90%,60%,.22)'; g.beginPath(); g.moveTo(135, -20); const x = 135 + Math.sin(t * 1.5 + i) * 190; g.lineTo(x - 30, H); g.lineTo(x + 30, H); g.fill(); }
      for (let i = 0; i < 3; i++) { const jump = Math.abs(Math.sin(t * 6 + i)) * 40; em(g, '♟', 60 + i * 75, 320 - jump, 100, Math.sin(t * 6 + i * 2) * .35, Math.sin(t * 2) > 0 ? 1 : -1); }
      em(g, '🪩', 135, 90, 60, t); txt(g, ['ту', 'ту-ту', 'туц', 'ТУЦ!'][Math.floor(t * 3) % 4], 135, 170, 30, '#7ff7ff');
    } },
    { who: 'zalipni_tut', cap: 'залипни на минутку (не моргай)', draw(g, t) {
      bg(g, '#08131f', '#02060a'); for (let i = 0; i < 28; i++) { const a = t * (1 + i * .045), r = 8 + i * 4.3; g.fillStyle = 'hsl(' + (i * 13) + ',90%,62%)'; g.beginPath(); g.arc(135 + Math.cos(a) * r, 240 + Math.sin(a) * r, 6, 0, 7); g.fill(); }
    } },
    { who: 'homyak_miner', cap: 'моя майнинг-ферма. 0.0001 за ход', draw(g, t) {
      bg(g, '#173a2a', '#07140e'); g.strokeStyle = '#9ad'; g.lineWidth = 7; g.beginPath(); g.arc(135, 270, 95, 0, 7); g.stroke();
      g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = t * 7 + i * .785; g.beginPath(); g.moveTo(135, 270); g.lineTo(135 + Math.cos(a) * 95, 270 + Math.sin(a) * 95); g.stroke(); }
      em(g, '🐹', 135, 325 + Math.abs(Math.sin(t * 14)) * -8, 80, 0, -1);
      for (let i = 0; i < 4; i++) em(g, '🪙', 40 + i * 63, 130 + ((t * 120 + i * 90) % 280), 26, t * 3 + i);
      txt(g, t % 5 > 3.5 ? 'устал. перерыв.' : 'КРУТИ!', 135, 120, 28);
    } },
    { who: 'pesochek_asmr', cap: 'режу кинетический песок', draw(g, t) {
      bg(g, '#f6e7ff', '#cbb6f0'); const cols = ['#ff5d8f', '#ffb020', '#ffe14a', '#46d67a', '#4aa8ff', '#9b6bff'], cut = Math.floor(t / 1.1), k = (t % 1.1) / 1.1, left = 210 - cut * 24;
      cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(30, 230 + i * 30, Math.max(0, left), 30); });
      const x = 30 + left - 24; g.fillStyle = '#dfe6ee'; g.fillRect(x, 130 + Math.min(1, k * 2) * 100, 6, 180); g.fillStyle = '#5a3a22'; g.fillRect(x - 6, 90 + Math.min(1, k * 2) * 100, 18, 50);
      if (k > .5) cols.forEach((c, i) => { g.save(); g.translate(x + 18 + (k - .5) * 80, 245 + i * 30 + (k - .5) * (k - .5) * 500); g.rotate((k - .5) * 1.6); g.fillStyle = c; g.fillRect(-12, -15, 24, 30); g.restore(); });
      txt(g, 'хрррусь', 135, 80, 26, '#6b3fc0');
    } },
    { who: 'sobaka_skate', cap: 'пёс сдал на права раньше меня', draw(g, t) {
      bg(g, '#7fd0ff', '#d9f3ff'); g.fillStyle = '#666'; g.fillRect(0, 360, W, 120); g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) g.fillRect(((i * 90 - t * 160) % 450 + 450) % 450 - 90, 415, 45, 8);
      for (let i = 0; i < 3; i++) em(g, i % 2 ? '🌳' : '🏠', ((i * 140 - t * 70) % 420 + 420) % 420 - 70, 315, 80);
      const p = (t % 3) / 3, j = p > .6 ? Math.sin((p - .6) / .4 * Math.PI) : 0; em(g, '🛹', 120, 365 - j * 90, 70, j * Math.PI * 2); em(g, '🐕', 122, 315 - j * 130, 90, -j * .3, -1); em(g, '🚧', 330 - p * 360, 360, 44);
    } },
    { who: 'babushka_food', cap: 'бабушка: «ты что такой худой?»', draw(g, t) {
      bg(g, '#ffe9c4', '#e8a860'); g.fillStyle = '#8a4b22'; g.fillRect(0, 340, W, 140); em(g, '👵', 135, 150, 120, Math.sin(t * 2) * .05);
      const n = Math.min(24, Math.floor(t * 3.2)); for (let i = 0; i < n; i++) em(g, '🥟', 35 + (i % 6) * 40, 440 - Math.floor(i / 6) * 34, 34);
      txt(g, n > 18 ? 'ЕЩЁ ОДИН!' : 'кушай', 135, 260, 30);
    } }
  ];
  /* ссылка → адрес плеера для окна; null — это видеофайл; '' — в окне не показать */
  function player(u) {
    const yt = u.match(/(?:youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=)|youtu\.be\/)([\w-]{11})/);
    if (yt) return 'https://www.youtube.com/embed/' + yt[1] + '?autoplay=1&loop=1&playsinline=1&playlist=' + yt[1];
    const tt = u.match(/tiktok\.com\/.*\/video\/(\d+)/);
    if (tt) return 'https://www.tiktok.com/player/v1/' + tt[1] + '?autoplay=1&loop=1';
    return /^https?:/.test(u) && !/\.(mp4|webm)(\?|$)/i.test(u) ? '' : null;
  }
  let blocked = false;                                   // эта площадка не пускает чужие окна
  const linkCard = (stage, url) => {
    stage.innerHTML = '<div class="tlink"><p>Здесь этот ролик в окне не открывается.</p><a target="_blank" rel="noopener">Открыть по ссылке</a></div>';
    stage.querySelector('a').href = url;
  };
  document.addEventListener('securitypolicyviolation', e => {
    if (!/frame-src|child-src|default-src/.test(e.violatedDirective) || !/youtube|tiktok/.test(e.blockedURI)) return;
    blocked = true; const f = box && box.querySelector('iframe'); if (f) linkCard(f.parentNode, f.dataset.url);
  });
  const feed = () => CLIPS.map((c, i) => ({ clip: c })).concat((window.TIKTOK_FILES || []).map(f => ({ file: f })));
  function shuffle() { order = feed(); for (let i = order.length - 1; i > 0; i--) { const j = rnd(i + 1); [order[i], order[j]] = [order[j], order[i]]; } idx = 0; }
  function show(step) {
    if (!box) return;
    idx = (idx + step + order.length) % order.length; t0 = Pause.now();
    const it = order[idx], stage = box.querySelector('.tstage');
    cancelAnimationFrame(raf); stage.innerHTML = '';
    const likes = (3 + (idx * 37) % 90) + 'K';
    box.querySelector('.tlikes').textContent = likes; box.querySelector('.tlike').classList.remove('on');
    if (it.file) {
      const src = player(it.file);
      if (src !== null) {
        box.querySelector('.tcap').innerHTML = ''; bar_(0);
        if (!src || blocked) return linkCard(stage, it.file);
        const f = document.createElement('iframe'); f.dataset.url = it.file; f.allow = 'autoplay; encrypted-media; fullscreen';
        f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = src; stage.appendChild(f); return;
      }
      const v = document.createElement('video'); v.src = /^https?:/.test(it.file) ? it.file : 'videos/' + it.file; v.playsInline = true; v.autoplay = true; v.onended = () => show(1); v.onerror = () => show(1);
      stage.appendChild(v); v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      box.querySelector('.tcap').innerHTML = '';
      return;
    }
    const c = it.clip, cv = document.createElement('canvas'); cv.width = W; cv.height = H; stage.appendChild(cv);
    const g = cv.getContext('2d'), bar = box.querySelector('.tprog i');
    box.querySelector('.tcap').innerHTML = '<b>@' + c.who + '</b>' + c.cap;
    const frame = now => { if (!cv.isConnected) return; const t = Math.max(0, (now - t0) / 1000); if (t >= LEN) return show(1); c.draw(g, t); bar.style.width = t / LEN * 100 + '%'; raf = requestAnimationFrame(frame); };
    frame(t0);
  }
  const bar_ = p => { if (box) box.querySelector('.tprog i').style.width = p + '%'; };
  function stop() { clearInterval(timer); timer = 0; cancelAnimationFrame(raf); if (box) { for (const v of box.querySelectorAll('video')) v.pause(); for (const f of box.querySelectorAll('iframe')) f.remove(); box = null; } }
  /* mount(куда, watch): watch() вызывается раз в секунду, пока ролики реально смотрят */
  function mount(host, watch) {
    stop(); onSec = watch;
    host.innerHTML = '<div class="tok"><div class="tstage"></div><div class="tprog"><i></i></div><div class="tcap"></div><div class="tside"><button class="tlike">❤</button><small class="tlikes"></small><button class="tnext" aria-label="Следующее">⏭</button></div></div>';
    box = host.firstChild; shuffle(); show(0);
    let y0 = null;
    box.onpointerdown = e => { y0 = e.clientY; };
    box.onpointerup = e => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (Math.abs(d) > 45) show(d < 0 ? 1 : -1); };
    box.querySelector('.tnext').onclick = () => show(1);
    box.querySelector('.tlike').onclick = e => e.target.classList.toggle('on');
    timer = setInterval(() => {
      const ph = box && box.closest('#phone, #fphone');          // телефон обычной игры или режима на четверых
      if (!box || !box.isConnected || !ph || !ph.classList.contains('open')) return stop();
      if (!document.hidden && onSec) onSec();
    }, 1000);
  }
  return { mount, stop, running: () => !!(box && box.isConnected && timer) };
})();
