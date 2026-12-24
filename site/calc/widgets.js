// One entry per calculator page: which fields it shows and what it says about
// them. No DOM here either: render() returns plain data, form.js turns it into
// HTML both when the page is built (so the answer is in the HTML before any
// script runs) and on every change in the browser.
//
// phrase is what to tell AIFA's chat to keep the result. Every shape of it is
// checked against the real parser in ai-service/tests/test_site_phrases.py:
// do not reword one without that test.
import * as c from './calc.js';

const { fmt, tg, pct, OFFICIAL } = c;
const O = OFFICIAL;

/** Russian plural: 1 месяц, 2 месяца, 5 месяцев. */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}
export function term(months, l) {
  const y = Math.floor(months / 12), m = months % 12;
  if (l === 'kk') return [y ? `${y} жыл` : '', m ? `${m} ай` : ''].filter(Boolean).join(' ') || '0 ай';
  return [y ? `${y} ${plural(y, 'год', 'года', 'лет')}` : '', m ? `${m} ${plural(m, 'месяц', 'месяца', 'месяцев')}` : ''].filter(Boolean).join(' ') || '0 месяцев';
}
// The chat reads the same numbers the page shows, spaces included.
const say = (v) => fmt(Math.round(v)).replace(/\u00a0/g, ' ');
const rateSay = (v) => String(+(+v).toFixed(2)).replace('.', ',');

/** First rows, then every 12th, then the last: a 25-year schedule stays readable. */
function schedule(rows, l, early) {
  return {
    title: l === 'kk' ? 'Төлем кестесі' : 'График платежей',
    head: l === 'kk'
      ? ['Ай', 'Төлем', 'Оның ішінде пайыз', ...(early ? ['Мерзімінен бұрын'] : []), 'Қалған қарыз']
      : ['Месяц', 'Платёж', 'Из него проценты', ...(early ? ['Досрочно'] : []), 'Остаток долга'],
    rows: rows.map((r) => [String(r.month), tg(r.payment), tg(r.interest), ...(early ? [r.early ? tg(r.early) : ''] : []), tg(r.left)]),
  };
}

const T = (ru, kk) => ({ ru, kk });

export const WIDGETS = {
  salary: {
    fields: [
      { id: 'dir', type: 'seg', label: T('Что считаем', 'Нені есептейміз'), value: 'net', options: [['net', T('Сколько на руки', 'Қолға қанша тиеді')], ['gross', T('Какой нужен оклад', 'Қандай жалақы керек')]] },
      { id: 'sum', type: 'money', label: (v, l) => v.dir === 'gross' ? T('Хочу получать на руки', 'Қолға алғым келеді')[l] : T('Оклад до вычетов', 'Салыққа дейінгі жалақы')[l], value: 300000, min: 85000, max: 3000000, step: 5000, log: true },
      { id: 'year', type: 'seg', label: T('Год', 'Жыл'), value: '2027', options: [['2027', T('2027', '2027')], ['2026', T('2026', '2026')]] },
      { id: 'ded', type: 'check', label: T('Вычет 30 МРП применяется (заявление подано на этой работе)', '30 АЕК шегерім қолданылады (өтініш осы жұмыста берілген)'), value: true },
    ],
    render(v, l) {
      const o = { deduction: v.ded }, y = +v.year;
      const s = v.dir === 'gross' ? c.salaryFromNet(v.sum, y, o) : c.salary(v.sum, y, o);
      const other = c.salary(s.gross, y === 2027 ? 2026 : 2027, o);
      const diff = y === 2027 ? s.net - other.net : other.net - s.net;
      const kk = l === 'kk';
      return {
        big: v.dir === 'gross'
          ? [T('Оклад в договоре', 'Шарттағы жалақы')[l], tg(s.gross)]
          : [T('На руки в месяц', 'Айына қолға тиеді')[l], tg(s.net)],
        rows: [
          ...(v.dir === 'gross' ? [[T('На руки', 'Қолға тиеді')[l], tg(s.net)]] : []),
          [T('Пенсионные взносы, 10 %', 'Зейнетақы жарнасы, 10 %')[l], '−' + tg(s.opv), 'a'],
          [T('Медстраховка, 2 %', 'Медициналық сақтандыру, 2 %')[l], '−' + tg(s.vosms), 'b'],
          [s.high ? T('Подоходный налог, 10 и 15 %', 'Жеке табыс салығы, 10 және 15 %')[l] : T('Подоходный налог, 10 %', 'Жеке табыс салығы, 10 %')[l], (s.ipn ? '−' : '') + tg(s.ipn), 'c'],
          [T('Работодатель платит сверху', 'Жұмыс беруші үстінен төлейді')[l], tg(s.employer)],
        ],
        bar: [[T('На руки', 'Қолға')[l], s.net, 'n'], [T('Пенсионные', 'Зейнетақы')[l], s.opv, 'a'], [T('Медстраховка', 'МӘМС')[l], s.vosms, 'b'], [T('Налог', 'Салық')[l], s.ipn, 'c']],
        note: s.gross > 0 && Math.abs(diff) >= 1
          ? (kk
            ? `2027 жылы осындай жалақыдан қолға 2026 жылға қарағанда айына ${tg(Math.abs(diff))} ${diff > 0 ? 'көп' : 'аз'} тиеді.`
            : `В 2027 году с такого оклада на руки выйдет на ${tg(Math.abs(diff))} в месяц ${diff > 0 ? 'больше' : 'меньше'}, чем в 2026.`)
          : '',
        phrase: kk ? `жалақы түсті ${say(s.net)}` : `зарплата пришла ${say(s.net)}`,
      };
    },
  },

  mrp: {
    fields: [
      { id: 'dir', type: 'seg', label: T('Перевести', 'Аудару'), value: 'to', options: [['to', T('МРП в тенге', 'АЕК-ті теңгеге')], ['from', T('Тенге в МРП', 'Теңгені АЕК-ке')]] },
      { id: 'n', type: 'num', label: T('Сколько МРП', 'Қанша АЕК'), value: 10, min: 0.5, max: 1000, step: 0.5, log: true, show: (v) => v.dir === 'to' },
      { id: 'sum', type: 'money', label: T('Сумма в тенге', 'Теңгедегі сома'), value: 100000, min: 1000, max: 10000000, step: 1000, log: true, show: (v) => v.dir === 'from' },
      { id: 'year', type: 'select', label: T('Год', 'Жыл'), value: '2027', options: Object.keys(O.years).reverse().map((y) => [y, T(y, y)]) },
    ],
    render(v, l) {
      const y = O.years[v.year], kk = l === 'kk';
      const to = v.dir === 'to';
      const big = to ? tg(Math.round(v.n * y.mrp)) : fmt(v.sum / y.mrp, 2) + '\u00a0' + T('МРП', 'АЕК')[l];
      const other = (yy) => to ? tg(Math.round(v.n * O.years[yy].mrp)) : fmt(v.sum / O.years[yy].mrp, 2);
      const cmp = [2027, 2026, 2025].filter((yy) => String(yy) !== v.year);
      return {
        big: [to ? (kk ? `${fmt(v.n, 1)} АЕК, ${v.year} жыл` : `${fmt(v.n, 1)} МРП в ${v.year} году`) : (kk ? `${tg(v.sum)}, ${v.year} жыл` : `${tg(v.sum)} в ${v.year} году`), big],
        rows: [
          [kk ? `${v.year} жылғы АЕК` : `МРП ${v.year}`, tg(y.mrp)],
          [kk ? `${v.year} жылғы ең төменгі жалақы` : `МЗП ${v.year}`, tg(y.mzp)],
          ...cmp.map((yy) => [kk ? `${yy} жылғы мөлшері` : `То же в ${yy} году`, other(yy) + (to ? '' : '\u00a0' + T('МРП', 'АЕК')[l])]),
        ],
        note: y.mrpApril ? (kk ? `${v.year} жылғы 1 сәуірден бастап АЕК ${tg(y.mrpApril)} болды.` : `С 1 апреля ${v.year} года МРП был ${tg(y.mrpApril)}.`)
          : v.year === '2027' ? (kk ? `Жәрдемақылар мен республикалық бюджеттен төленетін әлеуметтік төлемдер 2027 жылы ${tg(y.mrpSocial)} АЕК бойынша есептеледі.` : `Пособия и соцвыплаты из республиканского бюджета в 2027 году считают от МРП ${tg(y.mrpSocial)}.`) : '',
      };
    },
  },

  credit: {
    fields: [
      { id: 'sum', type: 'money', label: T('Сумма кредита', 'Несие сомасы'), value: 1000000, min: 50000, max: 20000000, step: 10000, log: true },
      { id: 'rate', type: 'pct', label: T('Ставка, % годовых', 'Жылдық мөлшерлеме, %'), value: 24, min: 0, max: 46, step: 0.5 },
      { id: 'months', type: 'months', label: T('Срок', 'Мерзімі'), value: 24, min: 3, max: 84, step: 1 },
      { id: 'type', type: 'seg', label: T('Как платить', 'Қалай төлеу'), value: 'annuity', options: [['annuity', T('Равными платежами', 'Тең төлеммен')], ['diff', T('Платёж уменьшается', 'Төлем азайып отырады')]] },
      { id: 'fee', type: 'money', label: T('Комиссии и страховка сразу', 'Бірден алынатын комиссия мен сақтандыру'), value: 0, min: 0, max: 1000000, step: 1000 },
    ],
    render(v, l) {
      const x = c.loan({ principal: v.sum, rate: v.rate, months: v.months, type: v.type });
      const kk = l === 'kk';
      const over = x.interest + v.fee;
      const g = v.type === 'annuity' && v.fee < v.sum ? c.gesv({ principal: v.sum, rate: v.rate, months: v.months, fee: v.fee }) : null;
      const max = O.gesvMax.unsecured;
      return {
        big: [v.type === 'diff' ? T('Первый платёж', 'Бірінші төлем')[l] : T('Платёж в месяц', 'Айлық төлем')[l], tg(x.payment)],
        rows: [
          ...(v.type === 'diff' ? [[T('Последний платёж', 'Соңғы төлем')[l], tg(x.lastPayment)]] : []),
          [T('Сам долг', 'Негізгі қарыз')[l], tg(v.sum), 'n'],
          [v.fee ? T('Переплата с комиссиями', 'Артық төлем, комиссиямен бірге')[l] : T('Переплата', 'Артық төлем')[l], tg(over), 'a'],
          [T('Всего отдадите', 'Барлығы төлейсіз')[l], tg(v.sum + over)],
          ...(g === null ? [] : [[T('ГЭСВ (годовая эффективная ставка)', 'ЖТСМ (жылдық тиімді мөлшерлеме)')[l], pct(g)]]),
        ],
        bar: [[T('Долг', 'Қарыз')[l], v.sum, 'n'], [T('Переплата', 'Артық төлем')[l], over, 'a']],
        note: g !== null && g > max
          ? (kk ? `ЖТСМ ${max} %-дан жоғары. Банктер кепілсіз несиені бұдан қымбат бере алмайды: шарттағы мөлшерлеме мен комиссияны қайта тексеріңіз.` : `ГЭСВ выше ${max} %. Дороже этого банки не вправе выдавать кредиты без залога: перепроверьте ставку и комиссии в договоре.`)
          : v.sum > 0 ? (kk ? `Әр 100 000 ₸ үшін ${tg(over / v.sum * 100000)} артық төлейсіз.` : `За каждые 100 000 ₸ кредита вы переплатите ${tg(over / v.sum * 100000)}.`) : '',
        table: schedule(x.rows, l),
        phrase: kk ? `${say(v.sum)} несие алдым ${v.months} айға ${rateSay(v.rate)} пайызбен` : `взял кредит ${say(v.sum)} на ${v.months} мес под ${rateSay(v.rate)}%`,
      };
    },
  },

  prepay: {
    fields: [
      { id: 'sum', type: 'money', label: T('Остаток долга', 'Қалған қарыз'), value: 1500000, min: 50000, max: 50000000, step: 10000, log: true },
      { id: 'rate', type: 'pct', label: T('Ставка, % годовых', 'Жылдық мөлшерлеме, %'), value: 24, min: 1, max: 46, step: 0.5 },
      { id: 'months', type: 'months', label: T('Осталось платить', 'Төлеуге қалған мерзім'), value: 36, min: 3, max: 300, step: 1 },
      { id: 'lump', type: 'money', label: T('Внести разово сейчас', 'Қазір бір рет төлеу'), value: 200000, min: 0, max: 5000000, step: 10000 },
      { id: 'extra', type: 'money', label: T('Доплачивать каждый месяц', 'Ай сайын қосып төлеу'), value: 0, min: 0, max: 500000, step: 5000 },
    ],
    render(v, l) {
      const p = c.prepay({ principal: v.sum, rate: v.rate, months: v.months, lump: v.lump, extra: v.extra, lumpMonth: 1 });
      const kk = l === 'kk';
      const any = v.lump + v.extra > 0;
      return {
        big: [T('Экономия, если сократить срок', 'Мерзімді қысқартсаңыз, үнемдейсіз')[l], tg(Math.max(0, p.termSaved))],
        rows: [
          [T('Закроете раньше на', 'Ертерек жабасыз')[l], p.termMonths > 0 ? term(p.termMonths, l) : T('0 месяцев', '0 ай')[l]],
          [T('Платёж сейчас', 'Қазіргі төлем')[l], tg(p.base.payment)],
          [T('Если уменьшить платёж, он станет', 'Төлемді азайтсаңыз, ол')[l], tg(p.newPayment || p.base.payment)],
          [T('Экономия, если уменьшить платёж', 'Төлемді азайтқандағы үнем')[l], tg(Math.max(0, p.paymentSaved))],
          [T('Проценты без досрочных платежей', 'Мерзімінен бұрын төлемегендегі пайыз')[l], tg(p.base.interest)],
        ],
        bar: [[T('Останется процентов', 'Қалатын пайыз')[l], p.term.interest, 'a'], [T('Сэкономите', 'Үнемдейсіз')[l], Math.max(0, p.termSaved), 'c']],
        note: any
          ? (kk ? `Мерзімді қысқарту тиімдірек: екі тәсілдің айырмасы ${tg(Math.max(0, p.termSaved - p.paymentSaved))}.` : `Сокращать срок выгоднее: разница между двумя способами ${tg(Math.max(0, p.termSaved - p.paymentSaved))}.`)
          : (kk ? 'Бір реттік немесе ай сайынғы қосымша төлемді енгізіңіз.' : 'Введите разовую сумму или доплату каждый месяц.'),
        table: schedule(p.term.rows, l, true),
        phrase: kk ? `несие бойынша ${say(v.lump || v.extra || p.base.payment)} төледім` : `заплатил по кредиту ${say(v.lump || v.extra || p.base.payment)}`,
      };
    },
  },

  mortgage: {
    fields: [
      { id: 'price', type: 'money', label: T('Цена жилья', 'Тұрғын үй бағасы'), value: 25000000, min: 3000000, max: 150000000, step: 500000, log: true },
      { id: 'down', type: 'pct', label: T('Первоначальный взнос, %', 'Бастапқы жарна, %'), value: 20, min: 0, max: 90, step: 1 },
      { id: 'rate', type: 'pct', label: T('Ставка, % годовых', 'Жылдық мөлшерлеме, %'), value: 7, min: 2, max: 25, step: 0.1 },
      { id: 'years', type: 'years', label: T('Срок', 'Мерзімі'), value: 20, min: 1, max: 25, step: 1 },
    ],
    render(v, l) {
      const own = Math.round(v.price * v.down / 100), sum = v.price - own, n = v.years * 12;
      const x = c.loan({ principal: sum, rate: v.rate, months: n });
      const kk = l === 'kk';
      return {
        big: [T('Платёж в месяц', 'Айлық төлем')[l], tg(x.payment)],
        rows: [
          [T('Первоначальный взнос', 'Бастапқы жарна')[l], tg(own), 'b'],
          [T('Кредит', 'Несие')[l], tg(sum), 'n'],
          [T('Переплата банку', 'Банкке артық төлем')[l], tg(x.interest), 'a'],
          [T('Квартира обойдётся в', 'Пәтердің толық құны')[l], tg(own + sum + x.interest)],
          [T('Нужен доход на руки от', 'Қолға тиетін табыс кемінде')[l], tg(x.payment / O.dtiMax)],
        ],
        bar: [[T('Взнос', 'Жарна')[l], own, 'b'], [T('Кредит', 'Несие')[l], sum, 'n'], [T('Переплата', 'Артық төлем')[l], x.interest, 'a']],
        note: kk ? `Табыс несие төлемі оның жартысынан аспайтындай есептелді. Басқа несиелеріңіз болса, табыс көбірек керек.` : 'Доход посчитан так, чтобы платёж не превышал половину. Если есть другие кредиты, дохода нужно больше.',
        table: schedule(x.rows, l),
        phrase: kk ? `${say(sum)} ипотека алдым ${v.years} жылға ${rateSay(v.rate)} пайызбен` : `взял ипотеку ${say(sum)} на ${v.years} ${plural(v.years, 'год', 'года', 'лет')} под ${rateSay(v.rate)}%`,
      };
    },
  },

  deposit: {
    fields: [
      { id: 'sum', type: 'money', label: T('Кладёте сразу', 'Бірден саласыз'), value: 500000, min: 0, max: 20000000, step: 10000 },
      { id: 'monthly', type: 'money', label: T('Пополняете каждый месяц', 'Ай сайын толықтырасыз'), value: 30000, min: 0, max: 1000000, step: 5000 },
      { id: 'rate', type: 'pct', label: T('Ставка, % годовых', 'Жылдық мөлшерлеме, %'), value: 14, min: 1, max: 20, step: 0.1 },
      { id: 'months', type: 'months', label: T('Срок', 'Мерзімі'), value: 12, min: 1, max: 60, step: 1 },
      { id: 'cap', type: 'check', label: T('Проценты каждый месяц прибавляются к вкладу (капитализация)', 'Пайыз ай сайын депозитке қосылады (капиталдандыру)'), value: true },
    ],
    render(v, l) {
      const d = c.deposit({ start: v.sum, monthly: v.monthly, rate: v.rate, months: v.months, compound: v.cap });
      const kk = l === 'kk';
      const infl = O.inflation.value;
      const real = ((1 + d.effective / 100) / (1 + infl / 100) - 1) * 100;
      return {
        big: [T('Будет на вкладе', 'Депозитте болады')[l], tg(d.total)],
        rows: [
          [T('Вы внесёте', 'Сіз саласыз')[l], tg(d.put), 'n'],
          [T('Проценты от банка', 'Банк қосатын пайыз')[l], tg(d.interest), 'c'],
          [T('В среднем в месяц', 'Айына орта есеппен')[l], tg(d.interest / v.months)],
          [T('Эффективная ставка (ГЭСВ)', 'Тиімді мөлшерлеме (ЖТСМ)')[l], pct(d.effective)],
        ],
        bar: [[T('Ваши деньги', 'Өз ақшаңыз')[l], d.put, 'n'], [T('Проценты', 'Пайыз')[l], d.interest, 'c']],
        note: (d.total > O.kdif.savings
          ? (kk ? `Сома 20 млн ₸-ден асады: бір банкте кепілдік жинақ салымына осы шекке дейін ғана беріледі. ` : `Сумма больше 20 млн ₸: в одном банке гарантия по сберегательному вкладу действует только до этого предела. `) : '')
          + (kk
            ? `Инфляция ${pct(infl)} болса, ақшаңыздың нақты өсімі жылына ${pct(real)} шамасында.`
            : `При инфляции ${pct(infl)} покупательная способность денег ${real >= 0 ? 'вырастет' : 'снизится'} примерно на ${pct(Math.abs(real))} в год.`),
        table: {
          title: kk ? 'Айлар бойынша' : 'По месяцам',
          head: kk ? ['Ай', 'Айлық пайыз', 'Салынғаны', 'Барлығы'] : ['Месяц', 'Проценты за месяц', 'Внесено', 'Всего'],
          rows: d.rows.map((r) => [String(r.month), tg(r.interest), tg(r.put), tg(r.total)]),
        },
        phrase: kk ? `${say(v.sum || v.monthly)} депозитке салдым ${v.months} айға ${rateSay(v.rate)} пайызбен` : `положил ${say(v.sum || v.monthly)} на депозит под ${rateSay(v.rate)}% на ${v.months} мес`,
      };
    },
  },

  instalment: {
    fields: [
      { id: 'cash', type: 'money', label: T('Цена, если платить сразу', 'Бірден төлегендегі баға'), value: 300000, min: 10000, max: 3000000, step: 1000, log: true },
      { id: 'total', type: 'money', label: T('Цена в рассрочку', 'Бөліп төлегендегі баға'), value: 350000, min: 10000, max: 4000000, step: 1000, log: true },
      { id: 'months', type: 'months', label: T('На сколько месяцев', 'Неше айға'), value: 12, min: 2, max: 36, step: 1 },
      { id: 'dep', type: 'pct', label: T('Ставка вашего вклада, %', 'Депозитіңіздің мөлшерлемесі, %'), value: 14, min: 0, max: 20, step: 0.5 },
    ],
    render(v, l) {
      const x = c.instalment({ cash: v.cash, total: v.total, months: v.months, deposit: v.dep });
      const kk = l === 'kk', free = x.over <= 0;
      return {
        big: free
          ? [T('Рассрочка не дороже', 'Бөліп төлеу қымбат емес')[l], '0\u00a0₸']
          : [T('Рассрочка дороже на', 'Бөліп төлеу қымбатырақ')[l], tg(x.over)],
        rows: [
          [T('Платёж в месяц', 'Айлық төлем')[l], tg(x.payment)],
          [T('Наценка к цене', 'Бағаға үстеме')[l], pct(Math.max(0, x.overPct))],
          [T('Это как кредит под', 'Бұл мынадай несиемен бірдей')[l], pct(free ? 0 : x.effective) + (kk ? ' жылдық' : ' годовых')],
          [T('Если деньги пока лежат на вкладе', 'Ақша сол уақытта депозитте жатса')[l], (x.pot >= 0 ? '+' : '') + tg(x.pot)],
        ],
        bar: free ? null : [[T('Цена товара', 'Тауар бағасы')[l], v.cash, 'n'], [T('Наценка', 'Үстеме')[l], x.over, 'a']],
        note: free
          ? (kk ? `Баға бірдей болса, бөліп төлеген тиімді: ақшаңыз депозитте жатып, шамамен ${tg(Math.max(0, x.pot))} әкеледі.` : `Если цена одинаковая, рассрочка выгоднее: деньги полежат на вкладе и принесут около ${tg(Math.max(0, x.pot))}.`)
          : x.pot > 0 ? (kk ? 'Үстеме аз: ақшаңыз депозитте жатса, бөліп төлеу бәрібір тиімді.' : 'Наценка небольшая: если держать деньги на вкладе, рассрочка всё равно выгоднее.')
            : (kk ? 'Ақшаңыз болса, бірден төлеген тиімді. Дүкеннен қолма-қол бағасын сұраңыз.' : 'Если деньги есть, выгоднее заплатить сразу. Спросите в магазине цену без рассрочки.'),
        phrase: kk ? `${say(v.total)} теңгеге телефон алдым ${v.months} айға бөліп төлеуге` : `взял рассрочку на телефон ${say(v.total)} на ${v.months} мес`,
      };
    },
  },

  dti: {
    fields: [
      { id: 'income', type: 'money', label: T('Доход в месяц на руки', 'Айына қолға тиетін табыс'), value: 350000, min: 50000, max: 3000000, step: 5000, log: true },
      { id: 'pay', type: 'money', label: T('Платите по всем кредитам сейчас', 'Қазір барлық несиеге төлейсіз'), value: 60000, min: 0, max: 1000000, step: 1000 },
      { id: 'add', type: 'money', label: T('Платёж по новому кредиту', 'Жаңа несиенің төлемі'), value: 70000, min: 0, max: 1000000, step: 1000 },
      { id: 'rate', type: 'pct', label: T('Ставка нового кредита, %', 'Жаңа несиенің мөлшерлемесі, %'), value: 24, min: 0, max: 46, step: 0.5 },
      { id: 'months', type: 'months', label: T('Срок нового кредита', 'Жаңа несиенің мерзімі'), value: 24, min: 3, max: 84, step: 1 },
    ],
    render(v, l) {
      const d = c.debtBurden({ income: v.income, payments: v.pay, newPayment: v.add, rate: v.rate, months: v.months });
      const kk = l === 'kk', max = O.dtiMax * 100;
      return {
        big: [T('Нагрузка с новым кредитом', 'Жаңа несиемен бірге жүктеме')[l], pct(d.after * 100)],
        rows: [
          [T('Нагрузка сейчас', 'Қазіргі жүктеме')[l], pct(d.now * 100)],
          [T('Предел для банков и МФО', 'Банктер мен МҚҰ үшін шек')[l], pct(max)],
          [T('Можно добавить платёж до', 'Қосуға болатын төлем')[l], tg(d.room)],
          [T('Это кредит примерно до', 'Бұл шамамен мынадай несие')[l], tg(Math.floor(d.maxLoan / 1000) * 1000)],
          [T('Останется на жизнь', 'Күнделікті өмірге қалады')[l], tg(Math.max(0, v.income - v.pay - v.add))],
        ],
        meter: { value: Math.min(1, d.after), mark: O.dtiMax, state: d.ok ? (d.after > 0.35 ? 'warn' : 'ok') : 'bad' },
        note: !d.ok
          ? (kk ? `Жүктеме ${max} %-дан асады: банк мұндай тұтыну несиесін бере алмайды. Соманы азайтыңыз немесе мерзімді ұзартыңыз.` : `Больше ${max} %: такой потребительский кредит банк одобрить не вправе. Уменьшите сумму или возьмите срок подольше.`)
          : d.after > 0.35 ? (kk ? 'Банк рұқсат етуі мүмкін, бірақ табыстың үштен бірінен көбі несиеге кетеді. Бір айдың жалақысы кешіксе, қиын болады.' : 'Банк может одобрить, но на кредиты уйдёт больше трети дохода. Если зарплату задержат на месяц, будет тяжело.')
            : (kk ? 'Жүктеме қалыпты: табыстың үштен бірінен аспайды.' : 'Нагрузка спокойная: меньше трети дохода.'),
        phrase: kk ? 'айына несиеге қанша төлеймін' : 'сколько я плачу по кредитам в месяц',
      };
    },
  },

  otbasy: {
    fields: [
      { id: 'year', type: 'seg', label: T('За какой год премия', 'Қай жылдың сыйлықақысы'), value: '2027', options: [['2027', T('2027', '2027')], ['2026', T('2026', '2026')]] },
      { id: 'start', type: 'money', label: T('Уже накоплено без премии', 'Сыйлықақы есептелмеген жинақ'), value: 0, min: 0, max: 1000000, step: 5000 },
      { id: 'monthly', type: 'money', label: T('Вносите в месяц', 'Айына саласыз'), value: 50000, min: 0, max: 200000, step: 1000 },
      { id: 'months', type: 'int', label: T('Сколько месяцев в этом году', 'Осы жылы неше ай'), value: 12, min: 1, max: 12, step: 1 },
    ],
    render(v, l) {
      const p = c.premium({ year: +v.year, start: v.start, monthly: v.monthly, months: v.months });
      const kk = l === 'kk', paid = +v.year + 1;
      return {
        big: [kk ? `Мемлекеттік сыйлықақы, ${v.year} жыл` : `Премия государства за ${v.year} год`, tg(p.premium)],
        rows: [
          [T('Внесёте за год', 'Бір жылда саласыз')[l], tg(p.put)],
          [T('Премию считают максимум с', 'Сыйлықақы ең көбі мына сомадан есептеледі')[l], tg(p.cap)],
          [T('Самая большая премия', 'Ең үлкен сыйлықақы')[l], tg(p.max)],
          [T('Чтобы получить её, вносите в месяц', 'Оны алу үшін айына салыңыз')[l], tg(p.monthlyForMax)],
          [T('Придёт на счёт', 'Шотқа түседі')[l], kk ? `${paid} жылғы 1 наурызға дейін` : `до 1 марта ${paid} года`],
        ],
        meter: { value: Math.min(1, p.put / p.cap), mark: null, state: 'ok' },
        note: p.left > 0
          ? (kk ? `Ең үлкен сыйлықақыға дейін тағы ${tg(p.left)} салу керек.` : `До самой большой премии не хватает ${tg(p.left)} взносов.`)
          : (kk ? 'Сыйлықақы ең жоғары болады. Артық соманың сыйлықақысы келесі жылға есептеледі.' : 'Премия будет максимальной. На то, что внесено сверх, премию посчитают в следующем году.'),
        phrase: kk ? `Отбасы банктегі депозитке ${say(v.monthly || v.start)} салдым` : `положил ${say(v.monthly || v.start)} на депозит в Отбасы банк`,
      };
    },
  },

  budget: {
    fields: [
      { id: 'income', type: 'money', label: T('Доход в месяц на руки', 'Айына қолға тиетін табыс'), value: 330000, min: 40000, max: 2000000, step: 5000, log: true },
      { id: 'plan', type: 'seg', label: T('Как делим', 'Қалай бөлеміз'), value: '50-30-20', options: [['50-30-20', T('50/30/20', '50/30/20')], ['60-30-10', T('60/30/10', '60/30/10')], ['70-20-10', T('70/20/10', '70/20/10')]] },
    ],
    render(v, l) {
      const sh = String(v.plan).split('-').map(Number), b = c.budget(v.income, sh), kk = l === 'kk';
      return {
        big: [T('Можно тратить в день на желания', 'Күніне қалауыңызға жұмсай аласыз')[l], tg(b.wantsDay)],
        rows: [
          [kk ? `Міндетті шығындар, ${sh[0]} %` : `Обязательное, ${sh[0]} %`, tg(b.needs), 'n'],
          [kk ? `Қалаулар, ${sh[1]} %` : `Желания, ${sh[1]} %`, tg(b.wants), 'a'],
          [kk ? `Жинақ, ${sh[2]} %` : `Накопления, ${sh[2]} %`, tg(b.save), 'c'],
          [T('Отложите за год', 'Бір жылда жинайсыз')[l], tg(b.saveYear)],
        ],
        bar: [[T('Обязательное', 'Міндетті')[l], b.needs, 'n'], [T('Желания', 'Қалаулар')[l], b.wants, 'a'], [T('Накопления', 'Жинақ')[l], b.save, 'c']],
        note: kk
          ? `Пәтер ақысы, азық-түлік, жол және несие төлемдері ${tg(b.needs)} ішінде болуы керек.`
          : `В ${tg(b.needs)} должны уместиться жильё, продукты, дорога и платежи по кредитам.`,
        phrase: kk ? `кафеге айына ${say(Math.round(b.wants / 2 / 1000) * 1000)} лимит қой` : `лимит на кафе ${say(Math.round(b.wants / 2 / 1000) * 1000)} в месяц`,
      };
    },
  },

  goal: {
    fields: [
      { id: 'target', type: 'money', label: T('Сколько нужно', 'Қанша керек'), value: 400000, min: 20000, max: 20000000, step: 10000, log: true },
      { id: 'have', type: 'money', label: T('Уже есть', 'Қазір бар'), value: 0, min: 0, max: 10000000, step: 10000 },
      { id: 'dir', type: 'seg', label: T('Что знаете', 'Нені білесіз'), value: 'term', options: [['term', T('Срок', 'Мерзімін')], ['sum', T('Сумму в месяц', 'Айлық соманы')]] },
      { id: 'months', type: 'months', label: T('За какой срок', 'Қанша уақытта'), value: 8, min: 1, max: 120, step: 1, show: (v) => v.dir === 'term' },
      { id: 'monthly', type: 'money', label: T('Откладываю в месяц', 'Айына саламын'), value: 40000, min: 1000, max: 1000000, step: 1000, log: true, show: (v) => v.dir === 'sum' },
      { id: 'rate', type: 'pct', label: T('Ставка вклада, %', 'Депозит мөлшерлемесі, %'), value: 14, min: 0, max: 20, step: 0.5 },
    ],
    render(v, l) {
      const kk = l === 'kk', byTerm = v.dir === 'term';
      const months = byTerm ? v.months : c.goalMonths({ target: v.target, have: v.have, monthly: v.monthly, rate: v.rate });
      const monthly = byTerm ? c.goalMonthly({ target: v.target, have: v.have, months: v.months, rate: v.rate }) : v.monthly;
      const plain = byTerm ? c.goalMonthly({ target: v.target, have: v.have, months: v.months }) : 0;
      const never = !Number.isFinite(months);
      const put = never ? 0 : Math.min(v.target, v.have + monthly * months);
      return {
        big: byTerm
          ? [T('Откладывайте в месяц', 'Айына салыңыз')[l], tg(Math.ceil(monthly))]
          : [T('Накопите через', 'Жинап боласыз')[l], never ? T('никогда', 'ешқашан')[l] : term(months, l) + (kk ? 'да' : '')],
        rows: [
          [T('Это в день', 'Бұл күніне')[l], tg(monthly / 30)],
          [T('И в неделю', 'Аптасына')[l], tg(monthly * 12 / 52)],
          ...(byTerm ? [[T('Без вклада пришлось бы', 'Депозитсіз қажет болар еді')[l], tg(Math.ceil(plain))]] : []),
          ...(never ? [] : [[T('Добавит вклад', 'Депозит қосады')[l], tg(Math.max(0, v.target - put)), 'c']]),
        ],
        bar: never ? null : [[T('Отложите сами', 'Өзіңіз саласыз')[l], put, 'n'], [T('Проценты', 'Пайыз')[l], Math.max(0, v.target - put), 'c']],
        note: monthly <= 0
          ? (kk ? 'Қазіргі ақшаңыз мақсатқа жетеді.' : 'Того, что уже есть, хватит на цель.')
          : never ? (kk ? 'Айлық соманы көбейтіңіз.' : 'Увеличьте сумму в месяц.') : '',
        phrase: kk ? `телефонға ${say(v.target)} жинаймын` : `коплю на телефон ${say(v.target)}`,
      };
    },
  },

  stipend: {
    fields: [
      { id: 'cat', type: 'select', label: T('Кто вы', 'Сіз кімсіз'), value: 'bachelor', options: [
        ['bachelor', T('Бакалавриат', 'Бакалавриат')], ['pedagogy', T('Бакалавриат: педагог или медик', 'Бакалавриат: педагог немесе медик')],
        ['collegeMid', T('Колледж, специалист среднего звена', 'Колледж, орта буын маманы')], ['collegeWorker', T('Колледж, рабочая профессия', 'Колледж, жұмысшы мамандық')],
        ['master', T('Магистратура', 'Магистратура')], ['phd', T('Докторантура', 'Докторантура')]] },
      { id: 'top', type: 'check', label: T('Сессия на одни пятёрки (+15 %)', 'Сессия тек «өте жақсы» (+15 %)'), value: false },
      { id: 'more', type: 'money', label: T('Ещё приходит в месяц (родители, подработка)', 'Айына тағы түседі (ата-ана, қосымша жұмыс)'), value: 40000, min: 0, max: 500000, step: 5000 },
      { id: 'fixed', type: 'money', label: T('Обязательные траты (общага, проезд, связь, рассрочка)', 'Міндетті шығындар (жатақхана, жол, байланыс, бөліп төлеу)'), value: 30000, min: 0, max: 400000, step: 5000 },
    ],
    render(v, l) {
      const base = O.stipend[v.cat], kk = l === 'kk';
      const s = v.top && v.cat !== 'phd' ? Math.round(base * 1.15) : base;
      const d = c.perDay({ money: s + v.more, fixed: v.fixed });
      return {
        big: [T('Можно тратить в день', 'Күніне жұмсауға болады')[l], tg(Math.floor(d.day))],
        rows: [
          [T('Стипендия', 'Шәкіртақы')[l], tg(s), 'a'],
          [T('Остальной доход', 'Басқа табыс')[l], tg(v.more), 'n'],
          [T('Обязательные траты', 'Міндетті шығындар')[l], '−' + tg(v.fixed)],
          [T('Остаётся на месяц', 'Айға қалады')[l], tg(Math.max(0, d.free))],
          [T('Это на неделю', 'Бұл аптасына')[l], tg(Math.floor(d.day * 7))],
        ],
        note: d.free <= 0
          ? (kk ? 'Міндетті шығындар табыстан көп. Алдымен соларды қысқартыңыз.' : 'Обязательные траты больше дохода. Начните с них.')
          : (kk ? `Кофеге күніне 1 500 ₸ кетсе, айына ${tg(45000)} болады.` : `Кофе за 1 500 ₸ каждый день: это ${tg(45000)} в месяц.`),
        phrase: kk ? `шәкіртақы ${say(s)}` : `стипендия ${say(s)}`,
      };
    },
  },

  enpf: {
    fields: [
      { id: 'age', type: 'int', label: T('Сколько вам полных лет', 'Толық жасыңыз'), value: 30, min: 20, max: 62, step: 1 },
      { id: 'sum', type: 'money', label: T('Накоплено в ЕНПФ', 'БЖЗҚ-дағы жинақ'), value: 14000000, min: 0, max: 60000000, step: 100000 },
    ],
    render(v, l) {
      const e = c.enpf({ age: v.age, savings: v.sum }), kk = l === 'kk';
      return {
        big: [T('Можно снять в 2027 году', '2027 жылы алуға болады')[l], tg(e.available)],
        rows: [
          [kk ? `${fmt(v.age)} жасқа арналған шек` : `Порог для ${fmt(v.age)} ${plural(v.age, 'года', 'лет', 'лет')}`, tg(e.threshold)],
          e.short ? [T('До порога не хватает', 'Шекке жетпейді')[l], tg(e.short)] : [T('Должно остаться на счёте', 'Шотта қалуы керек')[l], tg(e.threshold)],
        ],
        meter: { value: Math.min(1, v.sum / e.threshold), mark: null, state: e.short ? 'warn' : 'ok' },
        note: e.short
          ? (kk ? 'Жинақ шектен аз болғанда, осы негізбен ақша алуға болмайды.' : 'Пока накопления ниже порога, снять деньги по этому основанию нельзя.')
          : (kk ? 'Тұрғын үйге тек шектен асқан соманы жұмсауға болады.' : 'На жильё можно взять только то, что выше порога.'),
        phrase: kk ? `БЖЗҚ-да ${say(v.sum)} теңгем бар` : `в ЕНПФ у меня ${say(v.sum)}`,
      };
    },
  },
};

export const defaults = (w) => Object.fromEntries(WIDGETS[w].fields.map((f) => [f.id, f.value]));
