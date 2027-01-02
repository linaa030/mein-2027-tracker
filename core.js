// Reiner Rechenkern ohne Oberfläche: Datum, Einträge, Statistik.
export const YEAR = 2027;
export const MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
export const WEEKDAYS = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const p2 = (n) => String(n).padStart(2, '0');
export const key = (m, d) => `${YEAR}-${p2(m)}-${p2(d)}`;
export const daysIn = (m) => new Date(Date.UTC(YEAR, m, 0)).getUTCDate();
export const DAYS = Array.from({ length: 12 }, (_, m) => Array.from({ length: daysIn(m + 1) }, (_, d) => key(m + 1, d + 1))).flat();
const DAYSET = new Set(DAYS);
export const isDay = (s) => DAYSET.has(s);
export const localKey = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** Heutiger Tag, auf 2027 begrenzt. */
export const today = () => { const t = localKey(); return t < DAYS[0] ? DAYS[0] : t > DAYS[364] ? DAYS[364] : t; };
export const shift = (k, n) => DAYS[DAYS.indexOf(k) + n];
/** Spätester Tag, der sich öffnen lässt: morgen. */
export const latest = () => shift(today(), 1) || today();
export const weekday = (k) => new Date(k + 'T00:00:00Z').getUTCDay();
export const WEEK = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const isSunday = (k) => weekday(k) === 0;
/** Letzter Sonntag bis einschließlich t, der zur Woche von k gehört (sonst der davor). */
export const sundayFor = (k, t) => { const s = shift(k, (7 - weekday(k)) % 7); return s && s <= t ? s : shift(k, -weekday(k)); };
/** Häufigste Namen; Groß-/Kleinschreibung und Leerzeichen zählen nicht als Unterschied. n = Einträge mit Namen. */
export const top = (names) => {
  const m = new Map();
  for (const raw of names) { const name = raw.trim().replace(/\s+/g, ' '), k = name.toLocaleLowerCase('de'); if (k) m.set(k, { name, count: (m.get(k)?.count || 0) + 1 }); }
  const list = [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'de'));
  return { n: list.reduce((s, x) => s + x.count, 0), list };
};
export const monthOf = (k) => +k.slice(5, 7);
export const fmtDay = (k) => `${+k.slice(8)}. ${MONTHS[monthOf(k) - 1]}`;
export const fmtShort = (k) => `${+k.slice(8)}.${monthOf(k)}.`;

export const MOODS = [
  { id: 'gluecklich', name: 'Glücklich', color: '#F5EFA5' },
  { id: 'energie', name: 'Energiegeladen', color: '#F4D2A5' },
  { id: 'entspannt', name: 'Entspannt', color: '#A5DDF4' },
  { id: 'okay', name: 'Okay', color: '#D8F5A5' },
  { id: 'muede', name: 'Müde', color: '#F4A4E9' },
  { id: 'krank', name: 'Krank', color: '#D0A5F4' },
  { id: 'gestresst', name: 'Gestresst', color: '#F4A6A4' },
  { id: 'traurig', name: 'Traurig', color: '#A4B6F4' },
  { id: 'aengstlich', name: 'Ängstlich', color: '#A4F4DC', old: true }, // nicht mehr wählbar, frühere Einträge bleiben
];
/** Farbe der Balken und Linien je Tracker, aus den Stimmungsfarben */
export const PASTEL = { rating: '#F4D2A5', sleep: '#A4B6F4', meal: '#F4D2A5', head: '#F4A6A4', sick: '#D0A5F4', cycle: '#F4A4E9', water: '#A5DDF4', nap: '#D0A5F4', weather: '#A4B6F4', sport: '#D8F5A5', craft: '#F4A4E9', yt: '#F4A6A4', tw: '#D0A5F4', friends: '#F4A4E9', spend: '#F5EFA5', stress: '#F4A6A4', tops: '#A4B6F4', favday: '#F4D2A5' };
/** Wählbare Stimmungen; eine frühere nur, wenn sie vorkommt */
export const moodsFor = (used) => MOODS.filter((m) => !m.old || used(m.id));
export const moodById = Object.fromEntries(MOODS.map((m) => [m.id, m]));
export const MEALS = ['Selbst gekocht', 'Bestellt', 'Auswärts gegessen'];
/** So heißen sie in der Statistik */
const MEAL_STAT = ['Zu Hause', 'Bestellt', 'Essen gegangen'];
export const FLOWS = ['Schmier', 'Leicht', 'Mittel', 'Stark'];
export const SYMPTOMS = ['Krämpfe', 'Rückenschmerzen', 'Blähungen', 'Brustspannen', 'Heißhunger', 'Pickel', 'Gereizt', 'Erschöpft'];
export const ILLS = ['Erkältung', 'Magen-Darm', 'Bauchschmerzen', 'Übelkeit', 'Fieber', 'Halsschmerzen', 'Husten', 'Grippe'];
export const PAINS = ['Migräne', 'Druck', 'Stechen', 'Spannung'];

/* ---------- Einträge ---------- */
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');
const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : null);

/** Vorauswahl bei Freunde; mehreres gleichzeitig möglich. */
export const ACTS = ['Feiern', 'Essen gehen', 'Café', 'Kino', 'Shoppen', 'Spieleabend', 'Kochen', 'Spazieren'];
/** „Mia, Lea und Tom“ in einzelne Namen */
export const people = (t) => t.split(/[,;\n&]|\s+und\s+/i).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
/** Betrag wie „12,50“ oder „1.200“ in Cent, sonst null */
export const cents = (t) => { let s = t.replace(/[\s€]/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, ''); return /^\d{1,6}([.,]\d{0,2})?$/.test(s) ? Math.round(+s.replace(',', '.') * 100) : null; };
export const euro = (c) => `${(c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** YouTube und Twitch: geschaut ja/nein und beliebig viele Kanäle. */
const watched = (o, item) => ({ has: typeof o?.has === 'boolean' ? o.has : null, list: Array.isArray(o?.list) ? o.list.map((x) => ({ who: str(x?.who), ...item(x) })) : [] });
/** Essen eines Tages; `how` ist die Zubereitung, place und cents gibt es nur bei Bestellt und Auswärts. */
const meals = (e) => {
  const one = (x) => ({ who: str(x?.who), how: MEALS.includes(x?.how) ? x.how : null, place: str(x?.place), cents: int(x?.cents, 0, 99999999), recipe: str(x?.recipe) });
  if (Array.isArray(e?.meal?.list)) return { list: e.meal.list.map(one) };
  const x = one({ who: e?.meal, how: e?.mealHow, recipe: e?.recipe });
  return { list: x.who || x.how || x.recipe ? [x] : [] };
};
export const paid = (how) => how === MEALS[1] || how === MEALS[2];
/** Alle Mittagsschläfchen eines Tages zusammen in Minuten */
export const napMin = (e) => (e.nap.none ? null : e.nap.list.reduce((a, x) => a + (minutes(x) || 0), 0) || null);
/** Was beim Essen bezahlt wurde, als Ausgaben; wird nirgends doppelt gespeichert. */
export const foodSpend = (e) => e.meal.list.filter((x) => paid(x.how) && x.cents).map((x) => ({ who: x.how === MEALS[1] ? 'Lieferessen' : 'Essen gegangen', cents: x.cents }));
/** Ausgaben eines Tages samt Essen */
export const spendOf = (e) => { const f = foodSpend(e); return f.length ? { has: true, list: [...(e.spend.has ? e.spend.list : []), ...f] } : e.spend; };
/** Bringt jeden Eintrag (neu, geladen oder importiert) in eine gültige Form. Fehlendes bleibt null. */
export function normalize(e, date) {
  const h = e?.head || {}, n = e?.nap || {}, w = e?.weather || {}, sl = e?.sleep || {}, so = e?.song || {}, qu = e?.quote || {}, vi = e?.video || {}, st = e?.stream || {}, cy = e?.cycle || {};
  // Frühere Fassungen: Schlafqualität ging von 1 bis 5 (q), Family hatte ein zweites Feld, „Oski Memories“ und „Jan & Me“ gehören jetzt zu Family.
  const old = typeof e?.family !== 'string';
  return {
    date,
    mood: moodById[e?.mood] ? e.mood : null,
    rating: int(e?.rating, 1, 10), stress: int(e?.stress, 1, 10),
    poop: int(e?.poop, 0, 10),
    sleep: { h: int(sl.h, 0, 24), m: int(sl.m, 0, 59), q10: int(sl.q10, 1, 10) ?? (int(sl.q, 1, 5) ? sl.q * 2 : null) },
    water: int(e?.water, 0, 9999),
    head: {
      has: typeof h.has === 'boolean' ? h.has : null,
      level: int(h.level, 1, 10), h: int(h.h, 0, 24), m: int(h.m, 0, 59),
      types: Array.isArray(h.types) ? PAINS.filter((t) => h.types.includes(t)) : [], note: str(h.note),
    },
    selfcare: str(e?.selfcare),
    meal: meals(e), // früher ein Essen je Tag, jetzt beliebig viele
    weather: {
      temp: num(w.temp, -90, 70), desc: str(w.desc),
      tempManual: w.tempManual === true, descManual: w.descManual === true,
    },
    nap: { none: n.none === true, list: (Array.isArray(n.list) ? n.list : [n]).map((x) => ({ h: int(x?.h, 0, 5), m: int(x?.m, 0, 59) })).filter((x, i) => Array.isArray(n.list) || x.h !== null || x.m !== null) },
    family: (old ? [str(e?.oski), str(e?.jan)] : [e.family, str(e?.familyBest)]).filter(Boolean).join('\n'),
    familyStar: e?.familyStar === true || (old && (e?.oskiStar === true || e?.janStar === true)),
    sick: { has: typeof e?.sick?.has === 'boolean' ? e.sick.has : null, types: Array.isArray(e?.sick?.types) ? ILLS.filter((t) => e.sick.types.includes(t)) : [], other: str(e?.sick?.other), note: str(e?.sick?.note) },
    cycle: { has: typeof cy.has === 'boolean' ? cy.has : null, flow: int(cy.flow, 0, 3), sym: Array.isArray(cy.sym) ? SYMPTOMS.filter((t) => cy.sym.includes(t)) : [], note: str(cy.note) },
    yt: watched(e?.yt, (x) => ({ n: int(x?.n, 0, 99) })),
    tw: watched(e?.tw, (x) => ({ h: int(x?.h, 0, 24), m: int(x?.m, 0, 59) })),
    series: watched(e?.series, (x) => ({ n: int(x?.n, 0, 99), done: x?.done === true, stars: int(x?.stars, 1, 5) })),
    film: watched(e?.film, (x) => ({ stars: int(x?.stars, 1, 5) })),
    audio: watched(e?.audio, (x) => ({ h: int(x?.h, 0, 24), m: int(x?.m, 0, 59), done: x?.done === true, stars: int(x?.stars, 1, 5) })),
    sport: watched(e?.sport, (x) => ({ h: int(x?.h, 0, 24), m: int(x?.m, 0, 59) })),
    craft: watched(e?.craft, (x) => ({ proj: /^[\w-]{1,64}$/.test(x?.proj) ? x.proj : '', n: int(x?.n, 0, 999) })),
    friends: watched(e?.friends, (x) => ({ acts: Array.isArray(x?.acts) ? ACTS.filter((a) => x.acts.includes(a)) : [], with: str(x?.with) })),
    spend: watched(e?.spend, (x) => ({ cents: int(x?.cents, 0, 99999999) })),
    todo: { list: (Array.isArray(e?.todo?.list) ? e.todo.list : []).map((x) => ({ who: str(x?.who), done: x?.done === true, from: isDay(x?.from) ? x.from : null })) },
    event: { list: (Array.isArray(e?.event?.list) ? e.event.list : []).map((x) => ({ who: str(x?.who), place: str(x?.place), with: str(x?.with), note: str(x?.note) })) },
    // Wochenrückblick, gehört immer zum Sonntag; favday: 0 = Montag bis 6 = Sonntag
    song: { title: str(so.title), artist: str(so.artist), year: str(so.year) },
    favday: int(e?.favday, 0, 6), favwhy: str(e?.favwhy),
    quote: { text: str(qu.text), podcast: str(qu.podcast), title: str(qu.title), who: str(qu.who), minute: str(qu.minute) },
    video: { title: str(vi.title), channel: str(vi.channel), link: str(vi.link) },
    stream: { who: str(st.who), topic: str(st.topic), moment: str(st.moment) },
    updatedAt: num(e?.updatedAt, 0, 1e15) ?? 0,
  };
}
/** Geburtstag mit Plan für 2027; das Jahr darf fehlen. Der 29. Februar wird 2027 am 28. gefeiert. */
export const birthday = (b) => ({ id: str(b?.id), name: str(b?.name), d: int(b?.d, 1, 31) ?? 1, m: int(b?.m, 1, 12) ?? 1, y: int(b?.y, 1900, 2027), party: typeof b?.party === 'boolean' ? b.party : null, time: /^\d\d:\d\d$/.test(b?.time) ? b.time : '', gift: str(b?.gift) });
/** Kreativ-Projekt: läuft über viele Tage. start = schon vorher geschafft, todos[].done = Tag des Abhakens, end = fertig am */
export const project = (p) => ({ id: str(p?.id), name: str(p?.name), kind: str(p?.kind), unit: str(p?.unit), total: int(p?.total, 1, 9999), start: int(p?.start, 0, 9999), end: isDay(p?.end) ? p.end : null, todos: (Array.isArray(p?.todos) ? p.todos : []).map((t) => ({ who: str(t?.who), done: isDay(t?.done) ? t.done : null })) });
/** Was an einem Tag oder in mehreren für ein Projekt dazukam */
export const pieces = (list, id) => list.reduce((a, e) => a + (e.craft.has ? e.craft.list.reduce((b, x) => b + (x.proj === id ? x.n || 0 : 0), 0) : 0), 0);
export const bdayOn = (b) => key(b.m, Math.min(b.d, daysIn(b.m)));
export const age = (b) => (b.y && b.y < 2027 ? 2027 - b.y : null);
/** Räumt vor dem Speichern auf: ausgeblendete Angaben werden nicht mitgespeichert. */
export function tidy(d) {
  const e = normalize(structuredClone(d), d.date);
  for (const f of ['selfcare', 'family', 'favwhy']) e[f] = e[f].trim();
  for (const g of ['song', 'quote', 'video', 'stream']) for (const f in e[g]) e[g][f] = e[g][f].trim();
  e.head.note = e.head.note.trim(); e.weather.desc = e.weather.desc.trim();
  if (e.head.has !== true) Object.assign(e.head, { level: null, h: null, m: null, types: [], note: '' });
  e.sick.other = e.sick.other.trim(); e.sick.note = e.sick.note.trim(); if (e.sick.has !== true) Object.assign(e.sick, { types: [], other: '', note: '' });
  e.cycle.note = e.cycle.note.trim(); if (e.cycle.has !== true) e.cycle.flow = null;
  for (const g of ['yt', 'tw', 'series', 'film', 'audio', 'sport', 'craft', 'friends', 'spend']) {
    for (const x of e[g].list) { x.who = x.who.trim().replace(/\s+/g, ' '); if (x.with) x.with = people(x.with).join(', '); }
    e[g].list = e[g].has ? e[g].list.filter((x) => x.who || [x.n, x.h, x.m, x.stars, x.cents].some((v) => v != null) || x.done || x.acts?.length || x.with || x.proj) : [];
  }
  e.todo.list = e.todo.list.map((x) => ({ ...x, who: x.who.trim() })).filter((x) => x.who);
  e.event.list = e.event.list.map((x) => ({ who: x.who.trim(), place: x.place.trim(), with: x.with.trim(), note: x.note.trim() })).filter((x) => x.who || x.place || x.with || x.note);
  e.meal.list = e.meal.list.map((x) => ({ who: x.who.trim(), how: x.how, place: paid(x.how) ? x.place.trim().replace(/\s+/g, ' ') : '', cents: paid(x.how) ? x.cents : null, recipe: x.recipe.trim() })).filter((x) => x.who || x.how || x.recipe);
  e.nap.list = e.nap.none ? [] : e.nap.list.filter((x) => x.h !== null || x.m !== null);
  if (!e.family) e.familyStar = false;
  return e;
}
export const filled = {
  mood: (e) => e.mood !== null, rating: (e) => e.rating !== null, stress: (e) => e.stress !== null, friends: (e) => e.friends.has !== null, spend: (e) => e.spend.has !== null, poop: (e) => e.poop !== null,
  sleep: (e) => e.sleep.h !== null || e.sleep.m !== null || e.sleep.q10 !== null, water: (e) => e.water !== null,
  head: (e) => e.head.has !== null, sick: (e) => e.sick.has !== null, selfcare: (e) => !!e.selfcare, meal: (e) => e.meal.list.some((x) => x.who || x.how || x.recipe),
  weather: (e) => e.weather.temp !== null || !!e.weather.desc,
  nap: (e) => e.nap.none || e.nap.list.some((x) => x.h !== null || x.m !== null), family: (e) => !!e.family, yt: (e) => e.yt.has !== null, cycle: (e) => e.cycle.has !== null || e.cycle.sym.length > 0 || !!e.cycle.note, tw: (e) => e.tw.has !== null,
  series: (e) => e.series.has !== null, film: (e) => e.film.has !== null, audio: (e) => e.audio.has !== null, event: (e) => e.event.list.length > 0, todo: (e) => e.todo.list.some((x) => !x.from || x.done), sport: (e) => e.sport.has !== null, craft: (e) => e.craft.has !== null,
  song: (e) => Object.values(e.song).some(Boolean), favday: (e) => e.favday !== null || !!e.favwhy, quote: (e) => Object.values(e.quote).some(Boolean),
  video: (e) => Object.values(e.video).some(Boolean), stream: (e) => Object.values(e.stream).some(Boolean),
};
export const isEmpty = (e) => !Object.values(filled).some((f) => f(e)) && !e.todo.list.length && !e.weather.tempManual && !e.weather.descManual;
/** Kopie ohne die Angaben ausgeblendeter Tracker; gespeichert bleibt alles. */
const PARTS = { family: ['family', 'familyStar'], favday: ['favday', 'favwhy'] };
export const without = (e, off) => { const n = normalize({}, e.date), o = { ...e }; for (const id of off) for (const f of PARTS[id] || [id]) o[f] = n[f]; return o; };
/** Offene Aufgaben vergangener Tage nach heute holen. `from` ist der Tag, an dem sie notiert wurden; übernommen allein zählt nicht als erfasst. */
export function carryTodos(list, date) {
  const old = list.filter((e) => e.date < date && e.todo.list.some((x) => !x.done)).sort((a, b) => a.date.localeCompare(b.date));
  if (!old.length) return null;
  const day = structuredClone(list.find((e) => e.date === date) || normalize({}, date)), now = Date.now(), add = [];
  for (const e of old) for (const x of e.todo.list) {
    const from = x.from || e.date, twin = (y) => y.from === from && y.who === x.who;
    if (!x.done && !day.todo.list.some(twin) && !add.some(twin)) add.push({ who: x.who, done: false, from });
  }
  day.todo.list.unshift(...add); day.updatedAt = now;
  return [day, ...old.map((e) => ({ ...structuredClone(e), todo: { list: e.todo.list.filter((x) => x.done) }, updatedAt: now }))];
}
/** Selbst etwas eingetragen? Altes, früher automatisch geholtes Wetter allein zählt nicht als erfasster Tag. */
export const byHand = (e) => Object.entries(filled).some(([k, f]) => (k === 'weather' ? e.weather.tempManual || e.weather.descManual : true) && f(e));
/** Minuten gesamt; nichts oder 0:00 gilt als nicht erfasst. */
export const minutes = (o) => ((o.h ?? 0) * 60 + (o.m ?? 0)) || null;

/* ---------- Zahlen ---------- */
export const de = (n, dec = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: dec }).replace('-', '−');
export const dur = (m) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}:${p2(r)} Std.` : `${r} Min.`; };
export const liter = (ml) => `${de(ml / 1000, 2)} l`;
export const days = (n) => (n === 1 ? '1 Tag' : `${n} Tagen`);
/** Text → Zahl, mit Komma oder Punkt, Minus oder −. Ungültiges ergibt null. */
export function parseTemp(s) {
  const t = s.trim().replace(/[−–]/g, '-').replace(/\s*°?\s*C?$/i, '');
  return /^[-+]?(\d{1,2}([.,]\d*)?|[.,]\d+)$/.test(t) ? num(parseFloat(t.replace(',', '.')), -90, 70) : null;
}

/* ---------- Statistik ---------- */
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
/** Zählt Texte ohne Rücksicht auf Groß-/Kleinschreibung, häufigste zuerst. */
export function tally(list) {
  const m = new Map();
  for (const raw of list) {
    const t = raw.trim().replace(/^[-•*]\s*/, '').replace(/[.!]+$/, '').trim();
    if (!t) continue;
    const k = t.toLocaleLowerCase('de');
    const o = m.get(k); if (o) o.count++; else m.set(k, { text: t, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'de'));
}
/* ---------- Zyklus ---------- */
const DAY = 864e5, ms = (k) => Date.parse(k + 'T00:00:00Z');
/** Rechnet auch über die Jahresgrenzen hinaus. */
export const addDays = (k, n) => new Date(ms(k) + n * DAY).toISOString().slice(0, 10);
export const gap = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
/**
 * Perioden, Zykluslängen und Schätzung. list: Einträge bis heute; start/len: einmalige Angaben aus den Einstellungen.
 * Bis zu zwei Tage ohne Periode unterbrechen sie nicht. Reine Schmierblutung ist kein Beginn.
 */
export function cycles(list, { start, len } = {}, now = today()) {
  const P = [];
  for (const e of list.filter((x) => x.cycle.has).sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const p = P.at(-1), real = e.cycle.flow !== 0;
    if (p && gap(p.last, e.date) <= 3) { p.last = e.date; if (real) { p.start ??= e.date; } } else P.push({ start: real ? e.date : null, last: e.date });
  }
  const periods = P.filter((p) => p.start).map((p) => ({ start: p.start, days: gap(p.start, p.last) + 1, open: gap(p.last, now) < 2 }));
  if (start && start <= now && !periods.some((p) => Math.abs(gap(p.start, start)) < 10)) { periods.push({ start, days: null, open: false }); periods.sort((a, b) => (a.start < b.start ? -1 : 1)); }
  periods.forEach((p, i) => { p.cycle = periods[i + 1] ? gap(p.start, periods[i + 1].start) : null; });
  // Sehr kurze oder lange Abstände sind meist fehlende Einträge und zählen nicht in den Durchschnitt.
  const L = periods.map((p) => p.cycle).filter((n) => n >= 15 && n <= 60), D = periods.filter((p) => p.days && !p.open).map((p) => p.days);
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), last = periods.at(-1), per = mean(D);
  const each = L.length ? Math.round(mean(L.slice(-6))) : len || null, next = last && each ? addDays(last.start, each) : null;
  // Eisprung: grob 14 Tage vor der nächsten Periode; erst ab zwei eigenen Zyklen und nicht, wenn die Periode überfällig ist.
  const egg = L.length >= 2 && each >= 20 && next >= now ? addDays(next, -14) : null;
  return { egg, periods, len: mean(L), lenN: L.length, min: Math.min(...L), max: Math.max(...L), dur: per, durN: D.length, next, nextDays: Math.max(1, Math.round(per || 1)) };
}
/** Der wievielte Zyklustag ist k? */
export function cycleDay(c, k) { const p = c.periods.filter((x) => x.start <= k).at(-1), n = p ? gap(p.start, k) + 1 : null; return n && n <= 60 ? n : null; }
/** Wie viel von wem: Summe und Tage je Kanal, meiste zuerst. Zeilen ohne Zahl zählen nur als Tag. */
function watchStats(L, g, val, nameless = 'Ohne Kanal') {
  const asked = L.filter((e) => e[g].has !== null), yes = asked.filter((e) => e[g].has), by = new Map(), withVal = new Set();
  let sum = 0;
  for (const e of yes) for (const x of e[g].list) {
    const name = x.who || nameless, k = name.toLocaleLowerCase('de'), v = val(x), o = by.get(k) || { total: 0, dates: new Set() };
    o.name = name; o.dates.add(e.date); o.last = e.date; if (x.done) o.done = true; if (g === 'film' && x.stars) o.stars = x.stars; if (v !== null) { o.total += v; sum += v; withVal.add(e.date); }
    by.set(k, o);
  }
  return { n: asked.length, days: asked.length ? yes.length : null, sum: withVal.size ? sum : null, sumN: withVal.size, by: [...by.values()].map(({ name, total, dates, last, done = false, stars = null }) => ({ name, total, days: dates.size, last, done, stars })).sort((a, b) => b.total - a.total || b.days - a.days || a.name.localeCompare(b.name, 'de')) };
}
/** Mit wem und was; gezählt werden Tage, nicht Einträge. */
function friendStats(l) {
  const met = l.filter((e) => e.friends.has), day = (e, f) => [...new Map(e.friends.list.flatMap(f).map((n) => [n.toLocaleLowerCase('de'), n])).values()];
  return { n: l.length, days: l.length ? met.length : null, who: top(met.flatMap((e) => day(e, (x) => people(x.with)))).list, acts: top(met.flatMap((e) => day(e, (x) => [...x.acts, x.who].filter(Boolean)))).list, list: met.flatMap((e) => e.friends.list.map((x) => ({ date: e.date, what: [...x.acts, x.who].filter(Boolean).join(', '), with: x.with }))) };
}
/** Tage mit „Ja“ von den Tagen, an denen Ja oder Nein gewählt wurde */
function yesDays(L, g, what = () => []) { const a = L.filter((e) => e[g].has !== null), y = a.filter((e) => e[g].has); return { n: a.length, days: a.length ? y.length : null, types: tally(y.flatMap(what)), list: y }; }
/** Was Bestellen und Essengehen gekostet hat; Essen ohne Betrag zählt nicht als 0 €. */
function mealCost(dish, daysOf) {
  const l = dish.filter((x) => x.cents !== null), sum = (a) => a.reduce((t, x) => t + x.cents, 0), at = new Map();
  for (const x of l.filter((x) => x.place)) { const k = x.place.toLocaleLowerCase('de'), o = at.get(k) || { name: x.place, count: 0 }; o.count += x.cents; at.set(k, o); }
  return { n: daysOf(l), sum: l.length ? sum(l) : null, by: [[MEALS[1], 'Lieferessen'], [MEALS[2], 'Essen gegangen']].map(([h, name]) => { const a = l.filter((x) => x.how === h); return { name, sum: a.length ? sum(a) : null, n: daysOf(a) }; }), places: [...at.values()].filter((x) => x.count).sort((a, b) => b.count - a.count) };
}
export function stats(list) {
  const L = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
  const has = (k) => L.filter(filled[k]);
  const SP = L.map((e) => ({ ...e, spend: spendOf(e) }));
  const mood = has('mood'), poop = has('poop'), head = has('head'), care = has('selfcare'), meal = has('meal');
  const pain = head.filter((e) => e.head.has);
  const lev = pain.filter((e) => e.head.level !== null), pd = pain.filter((e) => minutes(e.head));
  const temps = L.filter((e) => e.weather.temp !== null), descs = L.filter((e) => e.weather.desc);
  const none = L.filter((e) => e.nap.none), slept = L.filter(napMin);
  const lain = L.filter((e) => minutes(e.sleep)), rated = L.filter((e) => e.sleep.q10 !== null), water = has('water');
  const dish = meal.flatMap((e) => e.meal.list.map((x) => ({ date: e.date, ...x }))), daysOf = (l) => new Set(l.map((x) => x.date)).size;
  const ext = (s) => temps.reduce((a, e) => (!a || s * e.weather.temp > s * a.weather.temp ? e : a), null);
  return {
    n: L.filter(byHand).length,
    mood: { n: mood.length, top: MOODS.map((m) => ({ ...m, count: mood.filter((e) => e.mood === m.id).length })).filter((m) => m.count).sort((a, b) => b.count - a.count) },
    rating: { n: has('rating').length, avg: avg(has('rating').map((e) => e.rating)), top: has('rating').length ? has('rating').filter((e) => e.rating >= 9).length : null },
    stress: { n: has('stress').length, avg: avg(has('stress').map((e) => e.stress)), high: has('stress').length ? has('stress').filter((e) => e.stress >= 8).length : null },
    friends: friendStats(has('friends')), spend: { ...watchStats(SP, 'spend', (x) => x.cents, 'Ohne Angabe'), free: SP.some(filled.spend) ? SP.filter((e) => e.spend.has === false).length : null },
    poop: { n: poop.length, sum: poop.length ? poop.reduce((a, e) => a + e.poop, 0) : null },
    head: { n: head.length, days: head.length ? pain.length : null, level: avg(lev.map((e) => e.head.level)), levelN: lev.length, dur: avg(pd.map((e) => minutes(e.head))), durN: pd.length, types: tally(pain.flatMap((e) => e.head.types)) },
    sick: yesDays(L, 'sick', (e) => [...e.sick.types, ...e.sick.other.split(/[\n,;]+/)]), period: yesDays(L, 'cycle'),
    care: { n: care.length, items: tally(care.flatMap((e) => e.selfcare.split(/[\n,;]+/))) },
    meal: {
      n: meal.length, howN: daysOf(dish.filter((x) => x.how)), how: MEALS.map((m, i) => ({ name: MEAL_STAT[i], count: dish.filter((x) => x.how === m).length })),
      list: dish, textN: daysOf(dish.filter((x) => x.who)), top: tally(dish.flatMap((x) => x.who.split(/[\n,;+]+/))), cost: mealCost(dish, daysOf),
    },
    weather: { n: temps.length, avg: avg(temps.map((e) => e.weather.temp)), min: ext(-1), max: ext(1), descN: descs.length, desc: tally(descs.map((e) => e.weather.desc)) },
    nap: { n: none.length + slept.length, slept: slept.length, avg: avg(slept.map(napMin)), none: none.length + slept.length ? none.length : null },
    sleep: { n: has('sleep').length, durN: lain.length, dur: avg(lain.map((e) => minutes(e.sleep))), qN: rated.length, q: avg(rated.map((e) => e.sleep.q10)) },
    water: { n: water.length, avg: avg(water.map((e) => e.water)), sum: water.length ? water.reduce((a, e) => a + e.water, 0) : null },
    tops: [['Interpreten', 'song', 'artist'], ['Podcasts', 'quote', 'podcast']].map(([name, g, f]) => ({ name, id: g, ...top(has(g).map((e) => e[g][f])) })).filter((t) => t.n),
    songs: has('song'), quotes: has('quote'), videos: has('video'), streams: has('stream'), fav: { n: L.filter((e) => e.favday !== null).length, list: has('favday'), by: WEEK.map((name, i) => ({ name, count: has('favday').filter((e) => e.favday === i).length })) },
    yt: watchStats(L, 'yt', (x) => x.n), tw: watchStats(L, 'tw', minutes),
    series: watchStats(L, 'series', (x) => x.n, 'Ohne Titel'), film: watchStats(L, 'film', () => 1, 'Ohne Titel'), audio: watchStats(L, 'audio', minutes, 'Ohne Titel'),
    sport: watchStats(L, 'sport', minutes, 'Ohne Angabe'), craft: watchStats(L, 'craft', () => null, 'Ohne Angabe'),
    todos: L.flatMap((e) => e.todo.list.map((x) => ({ date: e.date, ...x }))),
    events: L.flatMap((e) => e.event.list.map((x) => ({ date: e.date, ...x }))),
    recipes: dish.filter((x) => x.recipe).map((x) => ({ date: x.date, meal: x.who, recipe: x.recipe })), family: has('family'),
  };
}

/* ---------- Herz aus 365 Feldern ---------- */
export const HEART = (() => {
  const inside = (x, y) => (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0;
  const c = [];
  for (let r = -16; r <= 16; r++) for (let q = -16; q <= 16; q++) {
    const x = q / 10, y = -r / 10 + 0.05;
    let lo = 0.01, hi = 3;
    for (let i = 0; i < 24; i++) { const s = (lo + hi) / 2; inside(x / s, y / s) ? (hi = s) : (lo = s); }
    c.push({ q, r, s: hi });
  }
  const best = c.sort((a, b) => a.s - b.s).slice(0, 365).sort((a, b) => a.r - b.r || a.q - b.q);
  const q0 = Math.min(...best.map((o) => o.q)), r0 = Math.min(...best.map((o) => o.r));
  return best.map((o) => ({ x: o.q - q0, y: o.r - r0 }));
})();
