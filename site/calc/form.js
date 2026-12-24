// Turns a calculator's data (widgets.js) into HTML. Used twice with the same
// code: by tools/site/build.mjs, so a page opens with the answer already in
// it, and by page.js in the browser after every change.
import { fmt } from './calc.js';
import { WIDGETS, term } from './widgets.js';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const txt = (t, v, l) => (typeof t === 'function' ? t(v, l) : t[l]);

const UNIT = { money: { ru: '₸', kk: '₸' }, pct: { ru: '%', kk: '%' }, months: { ru: 'мес.', kk: 'ай' }, years: { ru: 'лет', kk: 'жыл' }, num: { ru: '', kk: '' }, int: { ru: '', kk: '' } };
const isNumber = (f) => f.type in UNIT;
const decimals = (f) => (f.type === 'pct' || f.type === 'num' ? 1 : 0);

export function show(f, v) { return fmt(v, decimals(f)); }

/** «1 200 000», «12,5» and «1.2» are all numbers; anything else is null. */
export function read(s) {
  const t = String(s).replace(/[\s\u00a0₸%]/g, '').replace(',', '.');
  return t === '' ? 0 : /^\d*\.?\d*$/.test(t) && t !== '.' ? +t : null;
}

// Money sliders are logarithmic: the way from 50 000 to 500 000 matters as
// much as the one from 2 to 20 million. Values land on round numbers.
const POS = 1000;
export function toPos(f, v) {
  const x = Math.min(f.max, Math.max(f.min, v));
  return Math.round(POS * (f.log ? Math.log(x / f.min) / Math.log(f.max / f.min) : (x - f.min) / (f.max - f.min)));
}
export function fromPos(f, p) {
  if (!f.log) { const v = f.min + (f.max - f.min) * p / POS; return clean(Math.round(v / f.step) * f.step); }
  const v = f.min * Math.pow(f.max / f.min, p / POS);
  if (p >= POS) return f.max;
  if (p <= 0) return f.min;
  const step = Math.max(f.step, Math.pow(10, Math.floor(Math.log10(v)) - 1) * (v / Math.pow(10, Math.floor(Math.log10(v))) >= 5 ? 5 : 1));
  return clean(Math.max(f.min, Math.round(v / step) * step));
}
const clean = (v) => +v.toFixed(2);

export function hint(f, v, l) {
  if (f.type === 'months' && v[f.id] >= 12) return term(Math.round(v[f.id]), l);
  return '';
}

export function fieldsHTML(name, v, l) {
  return WIDGETS[name].fields.map((f) => {
    const id = 'f-' + f.id, label = esc(txt(f.label, v, l));
    const hidden = f.show && !f.show(v) ? ' hidden' : '';
    if (f.type === 'seg') {
      return `<fieldset class="f seg" data-f="${f.id}"${hidden}><legend>${label}</legend><div class="opts">${f.options.map(([k, t]) =>
        `<label><input type="radio" name="${id}" value="${k}"${String(v[f.id]) === k ? ' checked' : ''}><span>${esc(t[l])}</span></label>`).join('')}</div></fieldset>`;
    }
    if (f.type === 'select') {
      return `<div class="f sel" data-f="${f.id}"${hidden}><label for="${id}">${label}</label><select id="${id}">${f.options.map(([k, t]) =>
        `<option value="${k}"${String(v[f.id]) === k ? ' selected' : ''}>${esc(t[l])}</option>`).join('')}</select></div>`;
    }
    if (f.type === 'check') {
      return `<div class="f chk" data-f="${f.id}"${hidden}><label><input type="checkbox" id="${id}"${v[f.id] ? ' checked' : ''}><span>${label}</span></label></div>`;
    }
    const h = hint(f, v, l);
    return `<div class="f nm" data-f="${f.id}"${hidden}><label for="${id}" class="lb">${label}</label>` +
      `<div class="in"><input id="${id}" type="text" inputmode="${decimals(f) ? 'decimal' : 'numeric'}" autocomplete="off" value="${show(f, v[f.id])}"><span class="u">${UNIT[f.type][l]}</span></div>` +
      `<input class="rng" type="range" min="0" max="${POS}" value="${toPos(f, v[f.id])}" style="--p:${toPos(f, v[f.id]) / 10}%" tabindex="-1" aria-hidden="true">` +
      `<small class="hint">${esc(h)}</small></div>`;
  }).join('');
}

/** The dark card with the answer. */
export function resultHTML(r, l) {
  const total = r.bar ? r.bar.reduce((a, b) => a + Math.max(0, b[1]), 0) : 0;
  const bar = total > 0
    ? `<div class="bar" role="img" aria-label="${esc(r.bar.map(([n, x]) => `${n}: ${fmt(x)} ₸, ${fmt(x / total * 100)} %`).join('; '))}">${r.bar.filter((b) => b[1] > 0).map(([n, x, k]) =>
      `<i class="${k}" style="flex-grow:${(x / total * 1000).toFixed(1)}" title="${esc(`${n}: ${fmt(x)} ₸ (${fmt(x / total * 100)} %)`)}"></i>`).join('')}</div>`
    : '';
  const legend = total > 0
    ? `<ul class="lg">${r.bar.filter((b) => b[1] > 0).map(([n, x, k]) => `<li><i class="${k}"></i>${esc(n)} ${fmt(x / total * 100)}\u00a0%</li>`).join('')}</ul>` : '';
  const meter = r.meter
    ? `<div class="meter ${r.meter.state}"><i style="width:${(r.meter.value * 100).toFixed(1)}%"></i>${r.meter.mark ? `<b style="left:${r.meter.mark * 100}%"></b>` : ''}</div>` : '';
  const big = esc(r.big[1]).replace(/₸$/, '<span>₸</span>');
  return `<p class="k">${esc(r.big[0])}</p><p class="v">${big}</p>${bar}${legend}${meter}` +
    `<dl>${r.rows.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>` +
    (r.note ? `<p class="note">${esc(r.note)}</p>` : '');
}

export function tableHTML(t) {
  return `<table><thead><tr>${t.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) =>
    `<tr>${r.map((x, i) => (i ? `<td>${esc(x)}</td>` : `<th scope="row">${esc(x)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
}
