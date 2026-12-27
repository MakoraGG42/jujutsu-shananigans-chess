'use strict';
/* =====================================================================
   ЯЗЫК ИГРЫ: ru / uk / en. Выбирается в «Настройках» и действует только на
   этом устройстве. Сама игра «думает» по-русски (так оба игрока в онлайне
   понимают одно состояние), а переводится только то, что видно на экране.
   Переводы лежат в lang_uk.js и lang_en.js.
   ===================================================================== */
const LANG = (() => {
  let l = ''; try { l = localStorage.getItem('spgLang') || ''; } catch (e) {}
  if (!l) l = window.name && /^spg:(ru|uk|en)$/.test(window.name) ? window.name.slice(4) : 'en';   // по умолчанию — английский
  return /^(ru|uk|en)$/.test(l) ? l : 'en';
})();
function setLang(l) {
  try { localStorage.setItem('spgLang', l); } catch (e) {}
  window.name = 'spg:' + l;                                   // если память браузера закрыта, язык переживёт перезагрузку
  location.reload();
}
(() => {
  if (LANG === 'ru') return;
  document.documentElement.lang = LANG;
  const dict = (window.I18N || {})[LANG] || {};
  const CYR = /[А-Яа-яЁё]/, LETTER = /[A-Za-zА-Яа-яЁёІіЇїЄєҐґ]/;
  const cap = s => s.replace(/\p{L}/u, c => c.toUpperCase()), low = s => s.replace(/\p{L}/u, c => c.toLowerCase());
  /* дерево всех известных кусков: в составной фразе берётся самый длинный подходящий */
  const root = new Map(), END = 0;
  const put = (k, v, soft) => { let n = root; for (let i = 0; i < k.length; i++) { let x = n.get(k[i]); if (!x) n.set(k[i], x = new Map()); n = x; } if (!soft || !n.has(END)) n.set(END, v); };
  for (const k in dict) put(k.replace(/\s+/g, ' '), dict[k]);
  for (const k in dict) { put(cap(k), cap(dict[k]), true); put(low(k), low(dict[k]), true); put(k.toUpperCase(), dict[k].toUpperCase(), true); }
  const cache = new Map();
  function tr(src) {
    if (typeof src !== 'string' || !CYR.test(src)) return src;
    let out = cache.get(src); if (out !== undefined) return out;
    /* разбиваем фразу на куски так, чтобы непереведённых букв осталось как можно меньше */
    const s = src.replace(/\s+/g, ' '), len = s.length, cost = new Array(len + 1).fill(0), pick = new Array(len);
    for (let i = len - 1; i >= 0; i--) {
      cost[i] = cost[i + 1] + (CYR.test(s[i]) ? 1000 : 0);
      if (LETTER.test(s[i]) && i && LETTER.test(s[i - 1])) continue;
      let n = root;
      for (let j = i; j < len; j++) {
        n = n.get(s[j]); if (!n) break;
        if (n.has(END) && !(LETTER.test(s[j]) && j + 1 < len && LETTER.test(s[j + 1])) && cost[j + 1] + 1 <= cost[i]) { cost[i] = cost[j + 1] + 1; pick[i] = [j + 1, n.get(END)]; }
      }
    }
    out = '';
    for (let i = 0; i < len;) if (pick[i]) { out += pick[i][1]; i = pick[i][0]; } else out += s[i++];
    if (cache.size > 4000) cache.clear();
    cache.set(src, out);
    return out;
  }
  window.tr = tr;
  const ATTR = ['title', 'placeholder', 'alt', 'aria-label', 'data-name', 'data-desc', 'data-tip', 'data-kind'];
  const done = new WeakMap();
  const skip = el => !el || el.closest('script,style,[data-noi18n]');
  function text(n) {
    if (done.get(n) === n.data || !CYR.test(n.data) || skip(n.parentElement)) return;
    const v = tr(n.data); done.set(n, v); if (v !== n.data) n.data = v;
  }
  function attr(el, a) {
    const v = el.getAttribute(a); if (!v || !CYR.test(v) || skip(el)) return;
    let m = done.get(el); if (!m) done.set(el, m = {});
    if (m[a] === v) return;
    const w = tr(v); m[a] = w; if (w !== v) el.setAttribute(a, w);
  }
  function walk(n) {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1) return;
    for (const a of ATTR) attr(n, a);
    for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
    if (n.tagName === 'IMG' && /png\/menu-play\.png/.test(n.getAttribute('src') || '')) n.src = 'png/menu-play-' + LANG + '.png';
    if (LANG === 'en' && n.tagName === 'IMG' && /png\/menu-bot\.png/.test(n.getAttribute('src') || '')) n.src = 'png/menu-bot-en.png';
  }
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') attr(m.target, m.attributeName);
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
  const all = () => { walk(document.body); document.title = tr(document.title); };
  if (document.body) all(); document.addEventListener('DOMContentLoaded', all);
  /* надписи, нарисованные на холсте (3D-вид, мини-игры) */
  const P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (P) for (const f of ['fillText', 'strokeText', 'measureText']) { const o = P[f]; P[f] = function (t, ...rest) { return o.call(this, tr(t), ...rest); }; }
})();
