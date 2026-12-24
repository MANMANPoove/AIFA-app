// Runs a calculator page: reads the fields, shows the answer, keeps it in the
// address so the calculation can be sent to someone, and counts the visit the
// same way start.html does (admin «Источники», labels seo-…).
import { WIDGETS, defaults } from './widgets.js';
import { hint, read, show, toPos, fromPos, resultHTML, tableHTML } from './form.js';

const $ = (s, el = document) => el.querySelector(s);
const L = document.documentElement.lang === 'kk' ? 'kk' : 'ru';
const APP = 'https://manmanpoove.github.io/AIFA-app/lite/';
const API = /(^|\.)tail7106db\.ts\.net$/.test(location.hostname) ? '/api/v1' : 'https://aifa.tail7106db.ts.net/api/v1';

// ── Where the visitor came from ───────────────────────────────────────────
const q = new URLSearchParams(location.search);
const ls = (k, v) => { try { if (v == null) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
const clean = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '').slice(0, 40).replace(/^[-_]+|[-_]+$/g, '');
// The label of a link wins; then the one kept for 30 days; a person who found
// this page by themselves gets seo-<page>-<language>, and it is kept too, so
// an account made later on start.html is counted for the page.
const SRC = (() => {
  const url = clean(q.get('src'));
  if (url) { ls('aifa_src', JSON.stringify({ v: url, t: Date.now() })); return url; }
  try { const k = JSON.parse(ls('aifa_src') || 'null'); if (k && k.v && k.v !== 'landing' && Date.now() - k.t < 30 * 864e5) return clean(k.v); } catch { /* unreadable: treat as new */ }
  const own = clean(document.body.dataset.src);
  ls('aifa_src', JSON.stringify({ v: own, t: Date.now() }));
  return own;
})();
const VISITOR = (() => {
  let id = ls('aifa_vid') || '';
  if (!/^[0-9a-z]{16,40}$/.test(id)) {
    id = (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
    ls('aifa_vid', id);
  }
  return id;
})();
if (q.get('internal') === '1') ls('aifa_internal', '1');
if (q.get('internal') === '0') { try { localStorage.removeItem('aifa_internal'); } catch { /* no storage, nothing to remove */ } }

function beacon(kind, extra) {
  // Only people on the published site count: search robots, a preview or a
  // test must not reach the real panel.
  if (/bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent)) return;
  if (!/(^|\.)(github\.io|ts\.net)$/.test(location.hostname) && document.documentElement.dataset.live !== location.hostname) return;
  try {
    fetch(API + '/sources/hit', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ src: SRC, visitor: VISITOR, kind, variant: '', internal: ls('aifa_internal') === '1', ...extra }) }).catch(() => {});
  } catch { /* counting never breaks the page */ }
}
let ref = '';
try { const h = document.referrer ? new URL(document.referrer).hostname : ''; if (h && h !== location.hostname) ref = h.toLowerCase().slice(0, 80); } catch { /* odd referrer */ }
beacon('visit', { referrer: ref });
let shownAt = Date.now(), deepest = 0;
addEventListener('scroll', () => {
  const h = document.documentElement.scrollHeight - innerHeight;
  deepest = Math.max(deepest, h <= 0 ? 100 : Math.min(100, Math.round(scrollY / h * 100)));
}, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') beacon('leave', { scroll: deepest, seconds: Math.min(86400, Math.round((Date.now() - shownAt) / 1000)) });
  else shownAt = Date.now();
});
for (const a of document.querySelectorAll('a[data-go]')) {
  const go = a.dataset.go;
  if (go === 'app') a.href = `${APP}?signup=1&lang=${L}&src=${encodeURIComponent(SRC)}&vid=${VISITOR}&ab=F`;
  if (go === 'tg') a.href = 'https://t.me/aifafinancebot?startapp=' + encodeURIComponent(SRC);
  a.addEventListener('click', () => {
    if (go === 'app') beacon('click_signup');
    if (go === 'tg') beacon('click_tg');
    beacon('click', { detail: `${go}_${a.dataset.at || 'page'}`.slice(0, 40) });
  });
}

// ── The calculator ────────────────────────────────────────────────────────
const box = $('#calc');
if (box) {
  const name = box.dataset.w, w = WIDGETS[name];
  const v = defaults(name);
  // #sum=2000000&rate=18: a shared calculation. Unknown or broken parts are
  // ignored, so an old link still opens.
  const shared = new URLSearchParams(location.hash.slice(1));
  for (const f of w.fields) {
    if (!shared.has(f.id)) continue;
    const s = shared.get(f.id);
    if (f.options) { if (f.options.some(([k]) => k === s)) v[f.id] = s; }
    else if (f.type === 'check') v[f.id] = s === '1';
    else { const x = read(s); if (x != null) v[f.id] = Math.min(1e12, x); }
  }
  const peek = document.createElement('button');
  peek.type = 'button'; peek.className = 'peek'; peek.tabIndex = -1; peek.setAttribute('aria-hidden', 'true');
  document.body.append(peek);
  peek.addEventListener('click', () => $('#out').scrollIntoView({ behavior: 'smooth', block: 'center' }));
  const out = $('#out'), sched = $('#sched'), phrase = $('#phrase');
  const limit = (f, x) => {
    if (f.type === 'money') return Math.min(1e11, Math.round(x));
    if (f.type === 'pct') return Math.min(f.id === 'down' ? 95 : 400, x);
    if (f.type === 'num') return Math.min(1e7, x);
    return Math.min(f.max, Math.round(x));
  };
  let table = null, touched = false;
  function paint() {
    // A cleared field is zero while it is being typed; a term of zero months
    // is counted as one.
    const x = { ...v };
    for (const f of w.fields) if (['months', 'years', 'int'].includes(f.type)) x[f.id] = Math.max(f.min, x[f.id]);
    const r = w.render(x, L);
    out.innerHTML = resultHTML(r, L);
    peek.innerHTML = '<span></span><b></b>'; peek.firstChild.textContent = r.big[0]; peek.lastChild.textContent = r.big[1];
    if (phrase && r.phrase) phrase.textContent = r.phrase;
    table = r.table || null;
    if (sched && sched.open) fillTable();
    for (const f of w.fields) {
      const el = $(`[data-f="${f.id}"]`, box);
      if (f.show) el.hidden = !f.show(v);
      if (typeof f.label === 'function') $('.lb', el).textContent = f.label(v, L);
      const h = $('.hint', el); if (h) h.textContent = hint(f, x, L);
    }
  }
  function fillTable() { const t = $('.scroll', sched); t.innerHTML = table ? tableHTML(table) : ''; }
  if (sched) sched.addEventListener('toggle', () => { if (sched.open) { fillTable(); beacon('click', { detail: 'schedule' }); } });

  function changed() {
    paint();
    const p = new URLSearchParams();
    for (const f of w.fields) if (v[f.id] !== f.value) p.set(f.id, f.type === 'check' ? (v[f.id] ? '1' : '0') : String(v[f.id]));
    const h = p.toString();
    history.replaceState(null, '', location.pathname + location.search + (h ? '#' + h : ''));
    if (!touched) { touched = true; beacon('click', { detail: 'calc_' + name }); }
  }

  for (const f of w.fields) {
    const el = $(`[data-f="${f.id}"]`, box);
    if (f.type === 'seg') {
      for (const i of el.querySelectorAll('input')) { i.checked = i.value === String(v[f.id]); i.addEventListener('change', () => { v[f.id] = i.value; changed(); }); }
    } else if (f.type === 'select') {
      const s = $('select', el); s.value = v[f.id]; s.addEventListener('change', () => { v[f.id] = s.value; changed(); });
    } else if (f.type === 'check') {
      const c = $('input', el); c.checked = v[f.id]; c.addEventListener('change', () => { v[f.id] = c.checked; changed(); });
    } else {
      const i = $('.in input', el), s = $('.rng', el);
      const slide = () => { const p = toPos(f, v[f.id]); s.value = p; s.style.setProperty('--p', p / 10 + '%'); };
      i.value = show(f, v[f.id]); slide();
      i.addEventListener('input', () => {
        const x = read(i.value);
        if (x == null) { i.value = i.value.replace(/[^\d.,\s\u00a0]/g, ''); return; }
        v[f.id] = limit(f, x);
        // Group the digits while typing without losing the cursor's place.
        if (f.type === 'money') {
          const right = i.value.length - i.selectionEnd;
          i.value = i.value.trim() === '' ? '' : show(f, v[f.id]);
          const at = Math.max(0, i.value.length - right);
          i.setSelectionRange(at, at);
        }
        slide(); changed();
      });
      i.addEventListener('focus', () => i.select());
      i.addEventListener('blur', () => { if (!['money', 'pct', 'num'].includes(f.type)) v[f.id] = Math.max(f.min, v[f.id]); i.value = show(f, v[f.id]); paint(); });
      s.addEventListener('input', () => { v[f.id] = fromPos(f, +s.value); i.value = show(f, v[f.id]); s.style.setProperty('--p', s.value / 10 + '%'); changed(); });
    }
  }
  paint();
  if ('IntersectionObserver' in window) {
    // Shown while a field is on screen and the answer itself is not.
    const seen = { form: false, out: false };
    const io = new IntersectionObserver((es) => {
      for (const e of es) seen[e.target === out ? 'out' : 'form'] = e.isIntersecting;
      peek.classList.toggle('on', seen.form && !seen.out);
    }, { rootMargin: '0px 0px -90px 0px' });
    io.observe($('.form', box)); io.observe(out);
  }
}

// ── Copy buttons ──────────────────────────────────────────────────────────
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* old or in-app browser: below */ }
  const t = document.createElement('textarea');
  t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
  t.remove(); return ok;
}
for (const b of document.querySelectorAll('[data-copy]')) {
  const was = b.textContent;
  b.addEventListener('click', async () => {
    const link = b.dataset.copy === 'link';
    const ok = await copy(link ? location.href : $('#phrase').textContent);
    b.textContent = ok ? b.dataset.done : b.dataset.fail;
    setTimeout(() => { b.textContent = was; }, 1800);
    beacon('click', { detail: link ? 'copy_link' : 'copy_phrase' });
  });
}
