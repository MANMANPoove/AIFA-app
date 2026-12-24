// The arithmetic behind the calculator pages (landing/ru, landing/kk).
// Pure functions, no DOM: the pages run them in the browser, tools/site/build.mjs
// runs the same code to print the tables into the HTML, and tests/site checks
// them, so a number in the text can never differ from the one on the slider.
//
// Every official figure lives in OFFICIAL below with its source. A new year is
// a new entry there plus a rebuild, nothing else.

export const OFFICIAL = {
  // МРП and МЗП: laws on the republican budget. 2027: law of 30.11.2026.
  // social: the smaller МРП that benefits are counted from in 2027.
  years: {
    2018: { mrp: 2405, mzp: 28284 },
    2019: { mrp: 2525, mzp: 42500 },
    2020: { mrp: 2651, mzp: 42500, mrpApril: 2778 },
    2021: { mrp: 2917, mzp: 42500 },
    2022: { mrp: 3063, mzp: 60000, mrpApril: 3180 },
    2023: { mrp: 3450, mzp: 70000 },
    2024: { mrp: 3692, mzp: 85000 },
    2025: { mrp: 3932, mzp: 85000 },
    2026: { mrp: 4325, mzp: 85000, pm: 50851, minPension: 69049, basePension: 35596, opvr: 0.035 },
    2027: { mrp: 4693, mzp: 110000, pm: 55173, minPension: 74919, basePension: 38622, opvr: 0.045, mrpSocial: 4325, pmSocial: 50851 },
  },
  // Payroll, Tax Code in force since 01.01.2026 (art. 363, 403) and the Social Code.
  payroll: {
    opv: 0.10, opvCapMzp: 50,
    vosms: 0.02, vosmsCapMzp: 20,
    ipn: 0.10, ipnHigh: 0.15, ipnHighFromMrp: 8500,
    deductionMrp: 30,
    // Paid by the employer on top of the salary.
    opvrCapMzp: 50,
    so: 0.05, soMinMzp: 1, soCapMzp: 7,
    oosms: 0.03, oosmsCapMzp: 40,
    socialTax: 0.06, socialTaxMinMrp: 14,
  },
  // National Bank and КФГД.
  baseRate: { value: 15.75, date: '2026-12-04' },
  inflation: { value: 9.2, month: '2026-11' },
  kdif: { savings: 20e6, other: 10e6, currency: 5e6 },
  gesvMax: { unsecured: 46, secured: 35, mortgage: 20 },
  dtiMax: 0.5,
  otbasy: { rate: 0.02, premium: 0.20, capMrp: 200 },
  // Scholarships from the state grant, ₸ a month (Ministry of Science, 09.2026;
  // unchanged from 01.01.2027). Colleges: 2026-2027 school year.
  stipend: { bachelor: 52372, pedagogy: 84000, master: 117098, masterHealth: 134664, phd: 262500, collegeMid: 41896, collegeWorker: 43574 },
  // ЕНПФ minimum sufficiency thresholds for 2027, ₸, by full years of age.
  enpf2027: {
    20: 9560000, 21: 9940000, 22: 10320000, 23: 10700000, 24: 11100000, 25: 11500000, 26: 11900000, 27: 12320000,
    28: 12730000, 29: 13160000, 30: 13590000, 31: 14030000, 32: 14480000, 33: 14930000, 34: 15390000, 35: 15860000,
    36: 16340000, 37: 16820000, 38: 17310000, 39: 17810000, 40: 18310000, 41: 18830000, 42: 19350000, 43: 19880000,
    44: 20410000, 45: 20960000, 46: 21510000, 47: 22080000, 48: 22650000, 49: 23230000, 50: 23820000, 51: 24410000,
    52: 25020000, 53: 25640000, 54: 26260000, 55: 26890000, 56: 27540000, 57: 28190000, 58: 28850000, 59: 29530000,
    60: 30210000, 61: 30900000, 62: 31610000,
  },
};

const round = (v) => Math.round(v);
// The input fields hand over whatever was typed; a blank or a letter is zero.
const num = (v) => (Number.isFinite(+v) ? Math.max(0, +v) : 0);

// ── Salary ────────────────────────────────────────────────────────────────

/** What is withheld from a monthly salary and what the employer pays on top. */
export function salary(gross, year = 2027, { deduction = true } = {}) {
  gross = num(gross);
  const y = OFFICIAL.years[year], p = OFFICIAL.payroll;
  const opv = Math.min(gross, p.opvCapMzp * y.mzp) * p.opv;
  const vosms = Math.min(gross, p.vosmsCapMzp * y.mzp) * p.vosms;
  const allowance = deduction ? p.deductionMrp * y.mrp : 0;
  const taxable = Math.max(0, gross - opv - vosms - allowance);
  // 15 % is charged on the part of the YEAR's taxable income above 8 500 МРП,
  // so a big salary is taxed by its yearly sum and shown as an average month.
  const threshold = p.ipnHighFromMrp * y.mrp;
  const yearly = taxable * 12;
  const ipnYear = Math.min(yearly, threshold) * p.ipn + Math.max(0, yearly - threshold) * p.ipnHigh;
  const ipn = ipnYear / 12;
  const net = gross - opv - vosms - ipn;

  const opvr = Math.min(Math.max(gross, y.mzp), p.opvrCapMzp * y.mzp) * (y.opvr || 0);
  const so = Math.min(Math.max(gross - opv, p.soMinMzp * y.mzp), p.soCapMzp * y.mzp) * p.so;
  const oosms = Math.min(gross, p.oosmsCapMzp * y.mzp) * p.oosms;
  const socialTax = Math.max(gross - opv - vosms, p.socialTaxMinMrp * y.mrp) * p.socialTax;
  const employer = gross > 0 ? opvr + so + oosms + socialTax : 0;
  return {
    gross, opv: round(opv), vosms: round(vosms), allowance, taxable: round(taxable), ipn: round(ipn),
    net: round(net), withheld: round(gross - net), high: yearly > threshold,
    opvr: round(opvr), so: round(so), oosms: round(oosms), socialTax: round(socialTax),
    employer: round(employer), cost: round(gross + employer),
  };
}

/** The salary to agree on so that `net` arrives on the card. */
export function salaryFromNet(net, year = 2027, opts) {
  net = num(net);
  let lo = net, hi = net * 1.6 + 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (salary(mid, year, opts).net < net) lo = mid; else hi = mid;
  }
  return salary(Math.ceil(hi - 1e-6), year, opts);
}

// ── Loans ─────────────────────────────────────────────────────────────────

/** Annuity payment: the same sum every month. */
export function annuity(principal, ratePct, months) {
  const r = ratePct / 1200;
  if (!(months > 0)) return 0;
  return r === 0 ? principal / months : principal * r / (1 - Math.pow(1 + r, -months));
}

/**
 * A repayment schedule month by month.
 * type   'annuity' (equal payments) | 'diff' (equal principal, payments fall)
 * extra  put in on top every month
 * lump   a single early payment, made together with payment number lumpMonth
 * mode   what an early payment changes: 'term' (default) | 'payment'
 */
export function loan({ principal, rate, months, type = 'annuity', extra = 0, lump = 0, lumpMonth = 0, mode = 'term' }) {
  principal = num(principal); rate = num(rate); months = Math.max(1, Math.round(num(months)));
  extra = num(extra); lump = num(lump);
  const r = rate / 1200;
  let left = principal, pay = annuity(principal, rate, months), part = principal / months;
  const rows = [];
  let interest = 0, paid = 0;
  for (let m = 1; m <= months && left > 0.005; m++) {
    const i = left * r;
    let body = type === 'diff' ? part : pay - i;
    if (m === months || body > left) body = left;
    let early = Math.min(left - body, extra + (m === lumpMonth ? lump : 0));
    if (early < 0) early = 0;
    left = left - body - early;
    interest += i; paid += i + body + early;
    rows.push({ month: m, payment: i + body, interest: i, principal: body, early, left: Math.max(0, left) });
    // «Уменьшить платёж»: the rest is spread over the months that remain.
    if (early > 0 && mode === 'payment' && m < months) {
      pay = annuity(left, rate, months - m);
      part = left / (months - m);
    }
  }
  return {
    payment: rows.length ? rows[0].payment : 0,
    lastPayment: rows.length ? rows[rows.length - 1].payment : 0,
    months: rows.length, interest, paid, rows,
  };
}

/** What an early payment gives, both ways at once. */
export function prepay({ principal, rate, months, extra = 0, lump = 0, lumpMonth = 1 }) {
  const base = loan({ principal, rate, months });
  const term = loan({ principal, rate, months, extra, lump, lumpMonth, mode: 'term' });
  const payment = loan({ principal, rate, months, extra, lump, lumpMonth, mode: 'payment' });
  const after = payment.rows.find((x) => x.month === (extra > 0 ? 2 : lumpMonth + 1));
  return {
    base, term, payment,
    termSaved: base.interest - term.interest, termMonths: base.months - term.months,
    paymentSaved: base.interest - payment.interest, newPayment: after ? after.payment : 0,
  };
}

/** Largest loan whose annuity payment stays within `payment`. */
export function loanForPayment(payment, ratePct, months) {
  const r = ratePct / 1200;
  if (payment <= 0) return 0;
  return r === 0 ? payment * months : payment * (1 - Math.pow(1 + r, -months)) / r;
}

/** Monthly rate at which `payments` are worth `principal` today (bisection). */
function monthlyRate(principal, payments) {
  const sum = payments.reduce((a, b) => a + b, 0);
  if (!(principal > 0) || sum <= principal) return 0;
  const worth = (r) => payments.reduce((a, p, i) => a + p / Math.pow(1 + r, i + 1), 0);
  let lo = 0, hi = 5;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (worth(mid) > principal) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Yearly effective rate (ГЭСВ) of a loan with a fee taken at the start. */
export function gesv({ principal, rate, months, fee = 0 }) {
  const pay = annuity(principal, rate, months);
  const r = monthlyRate(principal - fee, Array(Math.round(months)).fill(pay));
  return (Math.pow(1 + r, 12) - 1) * 100;
}

// ── Рассрочка or a discount for cash ──────────────────────────────────────

/** An instalment plan seen as a loan for the cash price. */
export function instalment({ cash, total, months, deposit = 0 }) {
  cash = num(cash); total = num(total); months = Math.max(1, Math.round(num(months)));
  const payment = total / months;
  const over = total - cash;
  const r = monthlyRate(cash, Array(months).fill(payment));
  // Keep the money on a deposit and pay the plan from it: what is left at the end.
  let pot = cash; const d = deposit / 1200;
  for (let m = 1; m <= months; m++) pot = pot * (1 + d) - payment;
  return {
    payment, over, overPct: cash ? over / cash * 100 : 0,
    rate: r * 1200, effective: (Math.pow(1 + r, 12) - 1) * 100, pot,
  };
}

// ── Deposits and saving ───────────────────────────────────────────────────

/** Deposit with a top-up at the end of every month. */
export function deposit({ start, monthly = 0, rate, months, compound = true }) {
  start = num(start); monthly = num(monthly); months = Math.max(1, Math.round(num(months)));
  const r = num(rate) / 1200;
  let sum = start, interest = 0, put = start;
  const rows = [];
  for (let m = 1; m <= months; m++) {
    const i = (compound ? sum + interest : sum) * r;
    interest += i;
    // The last top-up would earn nothing before the term ends, so it is left out.
    if (m < months) { sum += monthly; put += monthly; }
    rows.push({ month: m, interest: i, put, total: sum + interest });
  }
  return { put, interest, total: put + interest, rows, effective: compound ? effectiveRate(rate) : num(rate) };
}

/** 14 % a year with monthly capitalisation is worth 14.93 %. */
export function effectiveRate(ratePct) { return (Math.pow(1 + num(ratePct) / 1200, 12) - 1) * 100; }

/** Monthly amount that turns `have` into `target` in `months`. */
export function goalMonthly({ target, have = 0, months, rate = 0 }) {
  target = num(target); have = num(have); months = Math.max(1, Math.round(num(months)));
  const r = num(rate) / 1200, g = Math.pow(1 + r, months);
  const need = target - have * g;
  if (need <= 0) return 0;
  return r === 0 ? need / months : need * r / (g - 1);
}

/** Months until `have` plus `monthly` grows to `target` (Infinity if never). */
export function goalMonths({ target, have = 0, monthly, rate = 0 }) {
  target = num(target); monthly = num(monthly);
  const r = num(rate) / 1200;
  let sum = num(have), m = 0;
  if (monthly <= 0 && (r === 0 || sum <= 0) && sum < target) return Infinity;
  while (sum < target - 0.005 && m < 1200) { sum = sum * (1 + r) + monthly; m++; }
  return sum < target - 0.005 ? Infinity : m;
}

// ── State premium on an Отбасы банк deposit ───────────────────────────────

export function premium({ year = 2027, start = 0, monthly = 0, months = 12 }) {
  const o = OFFICIAL.otbasy, cap = o.capMrp * OFFICIAL.years[year].mrp;
  const put = num(start) + num(monthly) * Math.round(num(months));
  const counted = Math.min(put, cap);
  return { cap, put, premium: round(counted * o.premium), max: round(cap * o.premium), left: Math.max(0, cap - put), monthlyForMax: Math.ceil(cap / 12) };
}

// ── Debt burden ───────────────────────────────────────────────────────────

export function debtBurden({ income, payments = 0, newPayment = 0, rate = 0, months = 0 }) {
  income = num(income); payments = num(payments); newPayment = num(newPayment);
  const max = OFFICIAL.dtiMax;
  const now = income ? payments / income : 0;
  const after = income ? (payments + newPayment) / income : 0;
  const room = Math.max(0, income * max - payments);
  return { now, after, room, maxLoan: months > 0 ? loanForPayment(room, rate, months) : 0, ok: income > 0 && after <= max + 1e-9 };
}

// ── Budget and scholarship ────────────────────────────────────────────────

export function budget(income, shares = [50, 30, 20]) {
  income = num(income);
  const [needs, wants, save] = shares.map((s) => income * s / 100);
  return { needs, wants, save, wantsDay: wants / 30, saveYear: save * 12 };
}

export function perDay({ money, fixed = 0, days = 30 }) {
  const free = num(money) - num(fixed);
  return { free, day: free > 0 ? free / Math.max(1, Math.round(num(days))) : 0 };
}

// ── ЕНПФ ──────────────────────────────────────────────────────────────────

export function enpf({ age, savings }) {
  const t = OFFICIAL.enpf2027[Math.min(62, Math.max(20, Math.round(num(age))))];
  savings = num(savings);
  return { threshold: t, available: Math.max(0, savings - t), short: Math.max(0, t - savings), share: Math.min(1, savings / t) };
}

// ── Formatting ────────────────────────────────────────────────────────────

// Not Intl: some phones have no Kazakh number format and print commas.
const NB = '\u00a0';
export function fmt(v, digits = 0) {
  if (!Number.isFinite(v)) return '∞';
  const s = Math.abs(v).toFixed(digits);
  let [int, frac] = s.split('.');
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  if (frac && /^0+$/.test(frac)) frac = '';
  const zero = !/[1-9]/.test(s);
  return (v < 0 && !zero ? '−' : '') + int + (frac ? ',' + frac : '');
}
export const tg = (v) => fmt(v) + NB + '₸';
export const pct = (v, digits = 1) => fmt(v, digits) + NB + '%';
