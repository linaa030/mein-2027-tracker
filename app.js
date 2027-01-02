import { COLORS, colorOf, cssVars } from './colors.js';
import * as C from './core.js';
import * as S from './store.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const heart = (c) => `<svg class="h" viewBox="0 0 24 24" aria-hidden="true"><path fill="${c}" d="M12 21.2C5.6 16.4 2 13 2 8.6 2 5.4 4.5 3 7.5 3 9.3 3 11 3.9 12 5.3 13 3.9 14.7 3 16.5 3 19.5 3 22 5.4 22 8.6c0 4.4-3.6 7.8-10 12.6z"/></svg>`;
const PREVIEW = !!window.claude || window.top !== window.self;

const TRACKERS = [
  { id: 'mood', name: 'Stimmung' }, { id: 'rating', name: 'Tagesbewertung' }, { id: 'sleep', name: 'Mein Schlaf' },
  { id: 'poop', name: 'Kacki' }, { id: 'sick', name: 'Krank' }, { id: 'head', name: 'Kopfschmerzen' },
  { id: 'cycle', name: 'Zyklus' },
  { id: 'water', name: 'Trinken' }, { id: 'meal', name: 'Essen' },
  { id: 'nap', name: 'Mittagsschläfchen' }, { id: 'selfcare', name: 'Me Time' },
  { id: 'sport', name: 'Bewegung' }, { id: 'craft', name: 'Kreativ' }, { id: 'todo', name: 'To-do' },
  { id: 'family', name: 'Lieblingsmomente' }, { id: 'event', name: 'Besondere Tage' }, { id: 'weather', name: 'Wetter' },
  { id: 'yt', name: 'YouTube' }, { id: 'tw', name: 'Twitch' },
  { id: 'series', name: 'Serien' }, { id: 'film', name: 'Filme' }, { id: 'audio', name: 'Hörbücher' },
  { id: 'friends', name: 'Freunde' }, { id: 'spend', name: 'Ausgaben' }, { id: 'stress', name: 'Stresslevel' },
];

/** Kommen nur sonntags dazu. */
const WEEKLY = [{ id: 'song', name: 'Song der Woche' }, { id: 'favday', name: 'Lieblingstag der Woche' }, { id: 'quote', name: 'Podcast-Zitat' }, { id: 'video', name: 'YouTube-Video der Woche' }, { id: 'stream', name: 'Twitch-Moment der Woche' }];
/** Damit startet eine ganz neue App; alles andere lässt sich unter „Tracker anpassen“ dazuschalten. */
const BASE = ['mood', 'rating', 'sleep', 'cycle', 'water', 'selfcare', 'sport', 'family'];
/** Kommen bei allen erst einmal ausgeschaltet dazu, auch in schon benutzten Apps. */
const OPTIONAL = ['friends', 'spend', 'stress'];
/** Eigene Reihenfolge und ausgeblendete Tracker; neue, noch unbekannte stehen am Ende. */
const isOff = (id) => !!settings.off?.includes(id);
const arranged = (list) => { const o = settings.order || [], at = (t) => { const i = o.indexOf(t.id); return i < 0 ? 1e3 + list.indexOf(t) : i; }; return [...list].sort((a, b) => at(a) - at(b)); };
const shown = (list) => arranged(list).filter((t) => !isOff(t.id));
const trackersOn = (date) => (C.isSunday(date) ? [...shown(TRACKERS), ...shown(WEEKLY)] : shown(TRACKERS));
const isWeekly = (id) => WEEKLY.some((t) => t.id === id);

const entries = new Map(), photos = new Map(), urls = new Map();
let settings = { id: 'app' }, draft = null, dirty = false, compare = false, tempText = '', addDate = null, addKind = 'family', recipeOpen = false, shownDay = C.today(), updated = false, swReg = null;

/* ---------- kleine Helfer ---------- */
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }
function ask(title, text, yes, no = 'Abbrechen') {
  return new Promise((ok) => {
    const d = $('#dlg');
    d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row">${no ? `<button class="go alt" value="0">${esc(no)}</button>` : ''}<button class="go" value="1">${esc(yes)}</button></div>`;
    const end = (r) => { d.close(); ok(r); };
    d.oncancel = (e) => { e.preventDefault(); end(false); };
    $$('button', d).forEach((b) => { b.onclick = () => end(b.value === '1'); });
    if (!d.open) d.showModal();
  });
}
const thumb = (p) => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(new Blob([p.thumb], { type: 'image/jpeg' }))); return urls.get(p.id); };
const photoList = (f = () => true) => [...photos.values()].filter(f).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.added - b.added));
/** Für Statistiken zählt nur, was nicht in der Zukunft liegt. */
const past = () => [...entries.values()].filter((e) => e.date <= C.today());
const monthEntries = (m) => past().filter((e) => C.monthOf(e.date) === m);
const saveSettings = () => S.putSettings(settings).catch(() => toast('Einstellung konnte nicht gespeichert werden'));
async function share(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
/** Teilen braucht auf dem iPhone einen frischen Tipp, darum erst fertigstellen, dann fragen. */
async function handOver(blob, name, text) {
  return new Promise((ok) => {
    const d = $('#dlg');
    d.innerHTML = `<h2>Fertig</h2><p>${esc(text)}</p><div class="row"><button class="go alt" id="dno">Schließen</button><button class="go" id="dyes">Datei sichern</button></div>`;
    const end = (r) => { d.close(); ok(r); };
    d.oncancel = (e) => { e.preventDefault(); end(false); };
    $('#dno').onclick = () => end(false); $('#dyes').onclick = async () => end(await share(blob, name)); if (!d.open) d.showModal();
  });
}
function busy(text) { const d = $('#dlg'); d.oncancel = (e) => e.preventDefault(); if (!d.open) d.showModal(); d.innerHTML = `<h2>Einen Moment …</h2><p id="bt">${esc(text)}</p>`; }

/* ---------- Tag laden und speichern ---------- */
/** Nicht erledigte Aufgaben wandern mit, bis sie abgehakt oder gelöscht sind. */
function carry() {
  const t = C.today(); if (!C.isDay(t) || isOff('todo')) return;
  const l = C.carryTodos([...entries.values()], t); if (!l) return;
  const before = l.map((e) => [e.date, entries.get(e.date)]), del = l.filter(C.isEmpty).map((e) => e.date), put = l.filter((e) => !C.isEmpty(e));
  put.forEach((e) => entries.set(e.date, e)); del.forEach((d) => entries.delete(d));
  S.putDays(put, del).catch(() => before.forEach(([d, e]) => (e ? entries.set(d, e) : entries.delete(d))));
}
function openDay(date) {
  if (draft?.date === date) return;
  flush(); draft = null; openEnt = {}; asking = null; showNo.clear(); carry();
  draft = structuredClone(entries.get(date) || C.normalize({}, date)); dirty = false; recipeOpen = false;
  tempText = draft.weather.temp === null ? '' : String(draft.weather.temp).replace('.', ',');
}
/** Schreibt den Tag. Leere Tage werden nicht angelegt. */
async function save(silent) {
  if (!draft) return true;
  const e = C.tidy(draft), had = entries.has(e.date), before = entries.get(e.date);
  e.updatedAt = Date.now(); dirty = false;
  try {
    if (C.isEmpty(e)) { entries.delete(e.date); if (had) await S.delEntry(e.date); if (!silent) toast(had ? 'Eintrag ist jetzt leer' : 'Noch nichts eingetragen'); }
    else { entries.set(e.date, e); await S.putEntry(e); if (!silent) toast('Tagesdaten gespeichert'); }
    return true;
  } catch {
    if (before) entries.set(e.date, before); else entries.delete(e.date);
    if (draft?.date === e.date) dirty = true;
    await ask('Nicht gespeichert', 'Auf dem Gerät konnte nicht gespeichert werden. Vielleicht ist der Speicher voll.', 'OK', null); return false;
  }
}
const flush = () => { if (dirty) save(true); };
addEventListener('pagehide', flush);
setInterval(flush, 1000); // sichert laufend mit, falls iOS die App plötzlich beendet
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return flush();
  swReg?.update().catch(() => {}); // beim Zurückkehren nach einer neuen Fassung sehen
  if (shownDay !== C.today()) { shownDay = C.today(); route(); }
});

/* ---------- Abschnitte ---------- */
const stepper = (id, v, label, unit, typed, max) => `<div class="step" role="group" aria-label="${label}"><button data-step="${id}" data-d="-1" aria-label="${label} weniger">${icon('minus')}</button>${typed ? `<input id="n-${id}" data-num="${id}" data-max="${max}" inputmode="numeric" maxlength="${String(max).length}" value="${v ?? ''}" placeholder="–" aria-label="${label}">` : `<output id="n-${id}">${v ?? '–'}</output>`}<button data-step="${id}" data-d="1" aria-label="${label} mehr">${icon('plus')}</button>${unit ? `<span class="u">${unit}</span>` : ''}</div>`;
/** Stunden und Minuten als ein gemeinsamer Regler; beide Zahlen lassen sich auch eintippen. */
const field = (f, v, label, attr = '') => `<label class="f" for="t-${f}">${label}</label><input class="txt" id="t-${f}" data-text="${f}" autocomplete="off" value="${esc(v)}" ${attr}>`;
const duration = (id, o, maxH) => `<label class="f">Dauer</label><div class="dur" role="group" aria-label="Dauer">${[['h', 'Stunden', 'Std.', maxH], ['m', 'Minuten', 'Min.', 59]].map(([k, l, u, mx]) => `<div><button data-step="${id}.${k}" data-d="-1" aria-label="${l} weniger">${icon('minus')}</button><label><input id="n-${id}.${k}" data-num="${id}.${k}" data-max="${mx}" inputmode="numeric" maxlength="2" value="${o[k] ?? ''}" placeholder="–" aria-label="${l}"><small>${u}</small></label><button data-step="${id}.${k}" data-d="1" aria-label="${l} mehr">${icon('plus')}</button></div>`).join('')}</div>`;
const area = (f, v, label) => `<textarea id="t-${f}" data-text="${f}" aria-label="${label}" rows="3">${esc(v)}</textarea>`;
const starBtn = (f, on) => `<button class="star" data-star="${f}" aria-pressed="${on}" aria-label="Mit Stern markieren">${icon('star')}</button>`;
const opt = (attr, on, label, role = 'radio', pre = '') => `<button class="opt" role="${role}" aria-checked="${on}" ${attr}><i></i>${pre}<span>${label}</span></button>`;
const SEC = {
  mood: (d) => `<div class="opts two moods ${d.mood ? 'has' : ''}" role="radiogroup" aria-label="Stimmung">${C.moodsFor((id) => d.mood === id).map((m) => opt(`data-mood="${m.id}"`, d.mood === m.id, m.name, 'radio', heart(m.color))).join('')}</div>`,
  poop: (d) => stepper('poop', d.poop, 'Anzahl', '', false, 10),
  rating: (d) => `<label class="f">Wie war dein Tag?</label><div class="ten" role="radiogroup" aria-label="Tagesbewertung von 1 bis 10">${Array.from({ length: 10 }, (_, i) => `<button role="radio" aria-checked="${d.rating === i + 1}" data-rating="${i + 1}">${i + 1}</button>`).join('')}</div><p class="msg">1 war scheiße, 10 war super.</p>`,
  sleep: (d) => `${duration('sleep', d.sleep, 24)}
    <label class="f">Wie gut war dein Schlaf?</label><div class="ten" role="radiogroup" aria-label="Schlafqualität von 1 bis 10">${Array.from({ length: 10 }, (_, i) => `<button role="radio" aria-checked="${d.sleep.q10 === i + 1}" data-q="${i + 1}">${i + 1}</button>`).join('')}</div>`,
  water: (d) => stepper('water', d.water, 'Getrunken', 'ml', true, 9999),
  head: (d) => `<div class="opts two" role="radiogroup" aria-label="Kopfschmerzen">${opt('data-has="0"', d.head.has === false, 'Nein')}${opt('data-has="1"', d.head.has === true, 'Ja')}</div>` + (d.head.has ? `
    <label class="f">Stärke</label><div class="ten" role="radiogroup" aria-label="Stärke">${Array.from({ length: 10 }, (_, i) => `<button role="radio" aria-checked="${d.head.level === i + 1}" data-level="${i + 1}">${i + 1}</button>`).join('')}</div>
    ${duration('head', d.head, 24)}
    <label class="f">Art</label><div class="opts two">${C.PAINS.map((p) => opt(`data-pain="${p}"`, d.head.types.includes(p), p, 'checkbox')).join('')}</div>
    <label class="f" for="t-head.note">Notiz</label>${area('head.note', d.head.note, 'Notiz')}` : ''),
  sick: (d) => `<label class="f">Warst du krank?</label><div class="opts two" role="radiogroup" aria-label="Krank">${opt('data-sick="0"', d.sick.has === false, 'Nein')}${opt('data-sick="1"', d.sick.has === true, 'Ja')}</div>` + (d.sick.has ? `<label class="f">Was hattest du?</label><div class="chips">${C.ILLS.map((t) => `<button role="checkbox" aria-checked="${d.sick.types.includes(t)}" data-ill="${t}">${t}</button>`).join('')}</div>${field('sick.other', d.sick.other, 'Etwas anderes?')}<label class="f" for="t-sick.note">Notiz</label>${area('sick.note', d.sick.note, 'Notiz zum Kranksein')}` : ''),
  selfcare: (d) => `${area('selfcare', d.selfcare, 'Me Time')}${plainPics(d.date, 'selfcare')}${addPhoto(d.date, 'selfcare')}`,
  meal: (d) => {
    const l = d.meal.list; begin('meal', l);
    return l.map((x, i) => {
      const p = `meal.list.${i}`, rec = recipeOpen === i || x.recipe;
      return shrunk('meal', x, i) ? brief('meal', x, i) : `<div class="ent" role="group" aria-label="Essen ${i + 1}"><div class="dh"><label for="t-${p}.who">Was hast du gegessen?</label>${l.length > 1 || hasData(x) ? `<button class="clr" data-drop="meal:${i}" aria-label="Essen ${i + 1} entfernen">${icon('x')}</button>` : ''}</div>${area(p + '.who', x.who, 'Was hast du gegessen?')}<div class="opts" role="radiogroup" aria-label="Zubereitung" style="margin-top:10px">${C.MEALS.filter((m) => !x.how || x.how === m).map((m) => opt(`data-how="${m}" data-i="${i}"`, x.how === m, m)).join('')}</div>${C.paid(x.how) ? `<label class="f" for="t-${p}.place">${x.how === 'Bestellt' ? 'Wo bestellt?' : 'Wo warst du?'}</label><input class="txt" id="t-${p}.place" data-text="${p}.place" list="dl-place" autocomplete="off" value="${esc(x.place)}">${money(p, x, 'Wie viel hat es gekostet?')}` : ''}${rec ? `<label class="f" for="t-${p}.recipe">Rezept</label>${area(p + '.recipe', x.recipe, 'Zutaten, Schritte oder Link')}` : `<div class="adds"><button class="link" data-act="recipe" data-i="${i}">Rezept hinzufügen</button></div>`}</div>`;
    }).join('') + places() + foot('meal', 'Weiteres Essen hinzufügen', l) + plainPics(d.date, 'food') + addPhoto(d.date, 'food');
  },
  weather: (d) => {
    const w = d.weather;
    return `<div class="temp"><label for="t-temp"><span class="grow" data-v="${esc(tempText || '–')}"><input id="t-temp" size="1" inputmode="decimal" autocomplete="off" placeholder="–" value="${esc(tempText)}" aria-label="Durchschnittstemperatur in Grad Celsius"></span><span>°C</span></label><button data-act="sign" aria-label="Vorzeichen wechseln">±</button></div>
    <label class="f" for="t-desc">Beschreibung</label><input class="txt" id="t-desc" autocomplete="off" aria-label="Wetterbeschreibung" value="${esc(w.desc)}">
    <p class="msg" id="wmsg"></p>`;
  },
  nap: (d) => {
    const l = d.nap.list, no = opt('data-act="nonap"', d.nap.none, 'Kein Mittagsschlaf', 'checkbox'); if (d.nap.none) return no;
    begin('nap', l); const any = l.some(hasData);
    return l.map((x, i) => (shrunk('nap', x, i) ? brief('nap', x, i) : `<div class="ent" role="group" aria-label="${napName(i)}">${l.length > 1 || hasData(x) ? `<div class="dh"><span>${napName(i)}</span><button class="clr" data-drop="nap:${i}" aria-label="${napName(i)} entfernen">${icon('x')}</button></div>` : ''}${duration(`nap.list.${i}`, x, 5)}</div>`)).join('') + `<div id="nap-no"${any ? ' hidden' : ''}>${no}</div><div id="nap-more"${any ? '' : ' hidden'}>${foot('nap', 'Weiteren Mittagsschlaf hinzufügen', l)}</div>`;
  },
  family: (d) => `${area('family', d.family, 'Lieblingsmomente')}${plainPics(d.date, 'family')}${addPhoto(d.date, 'family')}`,
};
Object.assign(SEC, {
  song: ({ song: s }) => field('song.title', s.title, 'Titel') + field('song.artist', s.artist, 'Interpret') + field('song.year', s.year, 'Erscheinungsjahr', 'inputmode="numeric" maxlength="4"'),
  favday: (d) => `<div class="week" role="radiogroup" aria-label="Lieblingstag">${C.WEEK.map((w, i) => `<button role="radio" aria-checked="${d.favday === i}" data-fav="${i}" aria-label="${w}">${w.slice(0, 2)}</button>`).join('')}</div><label class="f" for="t-favwhy">Warum war es dein Lieblingstag?</label>${area('favwhy', d.favwhy, 'Warum war es dein Lieblingstag?')}${weekPic(d.date)}`,
  quote: ({ quote: q }) => `<label class="f" for="t-quote.text">Zitat</label>${area('quote.text', q.text, 'Zitat')}${field('quote.who', q.who, 'Wer hat’s gesagt?')}${field('quote.podcast', q.podcast, 'Podcast')}${field('quote.title', q.title, 'Titel der Folge')}${field('quote.minute', q.minute, 'Minute')}`,
  video: ({ video: v }) => field('video.title', v.title, 'Titel') + field('video.channel', v.channel, 'Kanal') + field('video.link', v.link, 'Link', 'inputmode="url" autocapitalize="off"'),
  stream: ({ stream: s }) => `${field('stream.who', s.who, 'Kanal')}${field('stream.topic', s.topic, 'Spiel oder Thema')}<label class="f" for="t-stream.moment">Bester Moment</label>${area('stream.moment', s.moment, 'Bester Moment')}`,
});
/** Schon benutzte Kanalnamen als Vorschläge, damit immer gleich geschrieben wird. */
const PICK = { sport: ['Spazieren', 'Joggen', 'Yoga', 'Krafttraining', 'Radfahren', 'Schwimmen', 'Tanzen'], craft: ['Häkeln', 'Stricken', 'Nähen', 'Malen', 'Zeichnen', 'Basteln', 'Töpfern'], spend: ['Einkaufen', 'Essen & Trinken', 'Ausgehen', 'Kleidung', 'Fahrt', 'Uni', 'Wohnen', 'Geschenke'] };
const known = (g) => { const m = new Map(); for (const e of entries.values()) for (const x of e[g].list) if (x.who && !PICK[g]?.includes(x.who)) m.set(x.who.toLocaleLowerCase('de'), x.who); return `<datalist id="dl-${g}">${[...m.values()].sort((a, b) => a.localeCompare(b, 'de')).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`; };
/** Fertige Einträge schrumpfen auf eine Zeile. Offen ist je Tracker höchstens einer, leere sind immer offen. */
let openEnt = {}, asking = null, showNo = new Set();
const YESNO = ['yt', 'tw', 'series', 'film', 'audio', 'sport', 'craft', 'friends', 'spend'];
const napName = (i) => (draft.nap.list.length > 1 ? `${i + 1}. Mittagsschlaf` : 'Mittagsschlaf');
/** Essen und Mittagsschlaf haben kein Nein/Ja: ein leerer Eintrag steht gleich offen da. */
const begin = (g, l) => { if (!l.length) l.push(blank(g)); const i = l.findIndex((x) => !hasData(x)); if (openEnt[g] === undefined && i >= 0) openEnt[g] = i; };
const places = () => `<datalist id="dl-place">${C.top([...entries.values()].flatMap((e) => e.meal.list.map((x) => x.place))).list.map((x) => `<option value="${esc(x.name)}"></option>`).join('')}</datalist>`;
const hasData = (x) => !!(x.who?.trim() || x.how || x.recipe?.trim() || x.proj || x.done || x.acts?.length || [x.with, x.place, x.note].some((v) => v?.trim()) || [x.n, x.h, x.m, x.stars, x.cents].some((v) => v != null));
const shrunk = (g, x, i) => openEnt[g] !== i && hasData(x);
const brief = (g, x, i) => {
  const t = C.minutes(x), w = x.with?.trim(), name = g === 'nap' ? napName(i) : [...(x.acts || []), (x.who || '').trim().replace(/\s*\n\s*/g, ', ')].filter(Boolean).join(', ') || x.how || (w ? `mit ${w}` : 'Ohne Titel');
  const pr = g === 'craft' && proj(x.proj);
  const info = [name !== x.how && x.how, g === 'meal' && x.place.trim(), pr && (pr.name.trim() || 'Ohne Namen'), pr?.total && `${doneOf(pr)} von ${pr.total}`, g !== 'craft' && x.n && (g === 'yt' ? videosTxt(x.n) : episodes(x.n)), t && C.dur(t), x.cents != null && C.euro(x.cents), x.done && 'zu Ende', g !== 'meal' && x.place?.trim(), w && !name.startsWith('mit ') && `mit ${w}`].filter(Boolean).join(', ');
  return `<button class="brief" data-ent="${g}:${i}" aria-label="${esc(name)} bearbeiten"><span><b>${esc(name)}</b>${info ? `<small>${esc(info)}</small>` : ''}</span>${g === 'film' ? stars(x.stars) : ''}${icon('down')}</button>`;
};
/** Unter den Einträgen: weiteren hinzufügen und, solange einer offen ist, „Fertig“ */
const foot = (g, more, list) => `<div class="foot"><button class="link" data-more="${g}">${icon('plus')}${more}</button>${list.some((x, i) => !shrunk(g, x, i)) ? `<button class="fin" data-fin="${g}">Fertig</button>` : ''}</div>`;
/** Kleines X: holt Nein und Ja zurück, ohne etwas zu löschen */
const undo = (t) => `<button class="clr" data-ask="${t.id}" aria-label="${esc(t.name)}: zurück zu Nein und Ja">${icon('x')}</button>`;
const yes = (t) => YESNO.includes(t.id) && draft[t.id].has && asking !== t.id;
const watch = (g, name, amount) => (d, bare) => {
  const o = d[g]; if (o.has && !o.list.length) o.list.push(blank(g));
  return (bare ? '' : `<label class="f">Hast du ${name} geschaut?</label><div class="opts two" role="radiogroup" aria-label="${name} geschaut">${opt(`data-seen="${g}:0"`, o.has === false, 'Nein')}${opt(`data-seen="${g}:1"`, o.has === true, 'Ja')}</div>`)
    + (o.has ? o.list.map((x, i) => shrunk(g, x, i) ? brief(g, x, i) : `<div class="ent" role="group" aria-label="Kanal ${i + 1}"><div class="dh"><label for="t-${g}.list.${i}.who">Kanal</label>${o.list.length > 1 ? `<button class="clr" data-drop="${g}:${i}" aria-label="Kanal ${i + 1} entfernen">${icon('x')}</button>` : ''}</div><input class="txt" id="t-${g}.list.${i}.who" data-text="${g}.list.${i}.who" list="dl-${g}" autocomplete="off" value="${esc(x.who)}">${amount(`${g}.list.${i}`, x)}</div>`).join('') + known(g) + foot(g, 'Weiteren Kanal hinzufügen', o.list) : '');
};
const blank = (g) => ({ meal: { who: '', how: null, place: '', cents: null, recipe: '' }, nap: { h: null, m: null }, yt: { who: '', n: null }, tw: { who: '', h: null, m: null }, series: { who: '', n: null, done: false, stars: null }, film: { who: '', stars: null }, event: { who: '', place: '', with: '', note: '' }, todo: { who: '', done: false, from: null }, sport: { who: '', h: null, m: null }, craft: { who: '', proj: '', n: null }, friends: { who: '', acts: [], with: '' }, spend: { who: '', cents: null }, audio: { who: '', h: null, m: null, done: false, stars: null } })[g];
Object.assign(SEC, {
  yt: watch('yt', 'YouTube', (p, x) => `<label class="f">Wie viele Videos?</label>${stepper(p + '.n', x.n, 'Videos', '', false, 99)}`),
  tw: watch('tw', 'Twitch', (p, x) => duration(p, x, 24)),
});
/** Serien, Filme und Hörbücher: Titel und Menge, bei Filmen dazu Sterne. */
const rate = (p, v, q) => `<label class="f">${q}</label><div class="rate" role="group" aria-label="Sterne">${[1, 2, 3, 4, 5].map((i) => `<button class="star" data-rate="${p}:${i}" aria-pressed="${v >= i}" aria-label="${i === 1 ? '1 Stern' : i + ' Sterne'}">${icon('star')}</button>`).join('')}</div>`;
const ending = (p, x, l) => `<button class="tog" role="switch" aria-checked="${x.done}" data-done="${p}">${l}<i></i></button>`;
const media = (g, q, more, amount, entry) => (d, bare) => {
  const o = d[g]; if (o.has && !o.list.length) o.list.push(blank(g));
  return (bare ? '' : `<label class="f">${q}</label><div class="opts two" role="radiogroup" aria-label="${q}">${opt(`data-seen="${g}:0"`, o.has === false, 'Nein')}${opt(`data-seen="${g}:1"`, o.has === true, 'Ja')}</div>`)
    + (o.has ? o.list.map((x, i) => shrunk(g, x, i) ? brief(g, x, i) : `<div class="ent" role="group" aria-label="${entry ? 'Eintrag' : 'Titel'} ${i + 1}">${entry ? entry(`${g}.list.${i}`, x, o.list.length > 1) : `<div class="dh"><label for="t-${g}.list.${i}.who">Titel</label>${o.list.length > 1 ? `<button class="clr" data-drop="${g}:${i}" aria-label="${entry ? 'Eintrag' : 'Titel'} ${i + 1} entfernen">${icon('x')}</button>` : ''}</div><input class="txt" id="t-${g}.list.${i}.who" data-text="${g}.list.${i}.who" list="dl-${g}" autocomplete="off" value="${esc(x.who)}">`}${amount(`${g}.list.${i}`, x)}</div>`).join('') + known(g) + foot(g, more, o.list) : '');
};
const pick = (g, q, other) => (p, x, many) => `<div class="dh"><span>${q}</span>${many ? `<button class="clr" data-drop="${g}:${p.split('.')[2]}" aria-label="Eintrag entfernen">${icon('x')}</button>` : ''}</div><div class="chips mv" role="radiogroup" aria-label="${q}">${PICK[g].map((v) => `<button role="radio" aria-checked="${x.who === v}" data-move-it="${p}:${v}">${v}</button>`).join('')}</div><label class="f" for="t-${p}.who">${other}</label><input class="txt" id="t-${p}.who" data-text="${p}.who" list="dl-${g}" autocomplete="off" placeholder="Hier selbst reinschreiben" value="${esc(PICK[g].includes(x.who) ? '' : x.who)}">`;
/** Die häufigsten Namen zum Antippen */
const pals = () => C.top([...entries.values()].flatMap((e) => e.friends.list.flatMap((x) => C.people(x.with)))).list.slice(0, 8).map((x) => x.name);
const same = (a, b) => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de');
const friend = (p, x, many) => `<div class="dh"><span>Was habt ihr gemacht?</span>${many ? `<button class="clr" data-drop="friends:${p.split('.')[2]}" aria-label="Eintrag entfernen">${icon('x')}</button>` : ''}</div><div class="chips mv" role="group" aria-label="Was habt ihr gemacht?">${C.ACTS.map((v) => `<button role="checkbox" aria-checked="${x.acts.includes(v)}" data-act-it="${p}:${v}">${v}</button>`).join('')}</div>${field(p + '.who', x.who, 'Etwas anderes gemacht?', 'placeholder="Hier selbst reinschreiben"')}${field(p + '.with', x.with, 'Mit wem?', 'placeholder="Namen mit Komma trennen"')}${pals().length ? `<div class="chips mv" role="group" aria-label="Namen" style="margin-top:10px">${pals().map((v, i) => `<button role="checkbox" aria-checked="${C.people(x.with).some((n) => same(n, v))}" data-pal="${p}:${i}">${esc(v)}</button>`).join('')}</div>` : ''}`;
/** Essenskosten stehen bei den Ausgaben von allein dabei */
const foodLine = (d) => { const l = C.foodSpend(d); return l.length ? `<div class="brief auto"><span><b>Essen: ${C.euro(l.reduce((a, x) => a + x.cents, 0))}</b><small>Zählt automatisch mit</small></span></div>` : ''; };
const showFood = () => { const el = $('#food-sum'); if (el) el.innerHTML = foodLine(draft); };
const money = (p, x, q = 'Wie viel?') => `<label class="f" for="t-${p}.eur">${q}</label><div class="eur"><input class="txt" id="t-${p}.eur" data-eur="${p}.cents" inputmode="decimal" maxlength="10" autocomplete="off" placeholder="0,00" value="${x.cents === null ? '' : C.euro(x.cents).replace(' €', '')}"><span>€</span></div>`;
const spendSec = media('spend', 'Hast du Geld ausgegeben?', 'Weitere Ausgabe hinzufügen', (p, x) => money(p, x), pick('spend', 'Wofür?', 'Für etwas anderes?'));
Object.assign(SEC, {
  sport: media('sport', 'Hast du dich bewegt?', 'Weitere Bewegung hinzufügen', (p, x) => duration(p, x, 24), pick('sport', 'Was hast du gemacht?', 'Etwas anderes gemacht?')),
  friends: media('friends', 'Hast du Freunde getroffen?', 'Weiteres Treffen hinzufügen', () => '', friend),
  spend: (d, bare) => spendSec(d, bare) + `<div id="food-sum">${foodLine(d)}</div>`,
  stress: (d) => `<label class="f">Wie gestresst warst du?</label><div class="ten" role="radiogroup" aria-label="Stresslevel von 1 bis 10">${Array.from({ length: 10 }, (_, i) => `<button role="radio" aria-checked="${d.stress === i + 1}" data-stress="${i + 1}">${i + 1}</button>`).join('')}</div><p class="msg">1 ist ganz entspannt, 10 ist sehr gestresst.</p>`,
  todo: (d) => {
    const l = d.todo.list; if (!l.length) l.push(blank('todo'));
    return `<ul class="todo">${l.map((x, i) => `<li class="${x.done ? 'done' : ''}"><button role="checkbox" aria-checked="${x.done}" aria-label="Erledigt: ${esc(x.who) || 'Aufgabe'}" data-done="todo.list.${i}">${icon('check')}</button><textarea rows="1" id="t-todo.list.${i}.who" data-text="todo.list.${i}.who" aria-label="Aufgabe ${i + 1}" enterkeyhint="next">${esc(x.who)}</textarea><button class="clr" data-drop="todo:${i}" aria-label="Aufgabe ${i + 1} entfernen">${icon('x')}</button></li>`).join('')}</ul><button class="link" data-more="todo">${icon('plus')}Aufgabe hinzufügen</button>`;
  },
  event: (d) => d.event.list.map((x, i) => shrunk('event', x, i) ? brief('event', x, i) : `<div class="ent" role="group" aria-label="Event ${i + 1}"><div class="dh"><label for="t-event.list.${i}.who">Was war los?</label><button class="clr" data-drop="event:${i}" aria-label="Event ${i + 1} entfernen">${icon('x')}</button></div><input class="txt" id="t-event.list.${i}.who" data-text="event.list.${i}.who" autocomplete="off" placeholder="Hochzeit, Familienfest, Konzert …" value="${esc(x.who)}">${field(`event.list.${i}.place`, x.place, 'Wo?')}${field(`event.list.${i}.with`, x.with, 'Mit wem?')}<label class="f" for="t-event.list.${i}.note">Wie war’s?</label>${area(`event.list.${i}.note`, x.note, 'Wie war’s?')}</div>`).join('') + foot('event', `${d.event.list.length ? 'Weiteres' : 'Besonderes'} Event einfügen`, d.event.list),
  series: media('series', 'Hast du eine Serie geschaut?', 'Weitere Serie hinzufügen', (p, x) => `<label class="f">Wie viele Folgen?</label>${stepper(p + '.n', x.n, 'Folgen', '', false, 99)}${ending(p, x, 'Zu Ende geschaut')}`),
  film: media('film', 'Hast du einen Film geschaut?', 'Weiteren Film hinzufügen', (p, x) => rate(p, x.stars, 'Wie fandest du ihn?')),
  audio: media('audio', 'Hast du ein Hörbuch gehört?', 'Weiteres Hörbuch hinzufügen', (p, x) => `${duration(p, x, 24)}${ending(p, x, 'Zu Ende gehört')}`),
});
/* ---------- Kreativ mit Projekten ---------- */
const projects = () => settings.projects || [];
const proj = (id) => (id ? projects().find((p) => p.id === id) : undefined);
/** Stand bis zu einem Tag; der offene Tag zählt mit dem, was gerade auf dem Bildschirm steht. */
const doneOf = (p, upto = draft?.date || C.latest()) => (p.start || 0) + C.pieces([...[...entries.values()].filter((e) => e.date <= upto && e.date !== draft?.date), ...(draft && draft.date <= upto ? [draft] : [])], p.id);
const openTodos = (p) => p.todos.filter((t) => t.who.trim() && !t.done);
const ofTotal = (n, p) => `${n} von ${p.total}${p.unit.trim() ? ' ' + esc(p.unit.trim()) : ''}`;
const bar = (n, total) => `<div class="pbar" role="img" aria-label="${Math.min(100, Math.round((n / total) * 100))} Prozent"><i style="width:${Math.min(100, (n / total) * 100)}%"></i></div>`;
const progress = (p) => { if (!p.total) return ''; const n = doneOf(p); return `<div class="pst"><b>${n}</b> von ${p.total} ${esc(p.unit)}<span>${n >= p.total ? 'Geschafft!' : `noch ${p.total - n}`}</span></div>${bar(n, p.total)}`; };
const numField = (id, f, v, label) => `<label class="f" for="pj-${f}">${label}</label><input class="txt nr" id="pj-${f}" data-pj="${id}:${f}" inputmode="numeric" maxlength="4" autocomplete="off" value="${v ?? ''}">`;
const projCard = (path, x, p) => `<div class="proj"><label class="f" for="pj-name">Name vom Projekt</label><input class="txt" id="pj-name" data-pj="${p.id}:name" autocomplete="off" value="${esc(p.name)}">
  <div data-prog="${p.id}">${progress(p)}</div><div data-cnt="${p.id}" ${p.total ? '' : 'hidden'}><label class="f">${draft.date === C.today() ? 'Heute geschafft' : 'An dem Tag geschafft'}</label>${stepper(path + '.n', x.n, 'Geschafft', '', true, 999)}</div>
  <label class="f">To-dos</label><ul class="todo">${p.todos.map((t, i) => (t.done && t.done !== draft.date ? '' : `<li class="${t.done ? 'done' : ''}"><button role="checkbox" aria-checked="${!!t.done}" aria-label="Erledigt: ${esc(t.who) || 'Aufgabe'}" data-ptick="${p.id}:${i}">${icon('check')}</button><textarea rows="1" id="pt-${i}" data-pj="${p.id}:todo:${i}" aria-label="Aufgabe ${i + 1}" enterkeyhint="next">${esc(t.who)}</textarea><button class="clr" data-pdrop="${p.id}:${i}" aria-label="Aufgabe ${i + 1} entfernen">${icon('x')}</button></li>`)).join('')}</ul><button class="link" data-padd="${p.id}">${icon('plus')}Aufgabe hinzufügen</button>
  <details class="pset" ${p.total ? '' : 'open'}><summary>Mitzählen und Projekt bearbeiten</summary><label class="f" for="pj-unit">Was möchtest du zählen?</label><input class="txt" id="pj-unit" data-pj="${p.id}:unit" autocomplete="off" value="${esc(p.unit)}">${numField(p.id, 'total', p.total, 'Wie viele brauchst du insgesamt?')}${numField(p.id, 'start', p.start, 'Wie viele hattest du vorher schon?')}
  <button class="tog" role="switch" aria-checked="${!!p.end}" data-pend="${p.id}">Projekt ist fertig<i></i></button><button class="link" data-pdel="${p.id}">Projekt löschen</button></details></div>`;
/** Laufende Projekte dieser Art und das gerade gewählte */
const projBox = (path, x) => {
  const l = projects().filter((p) => p.id === x.proj || (same(p.kind, x.who.trim()) && (p.name.trim() || p.total) && (!p.end || p.end >= draft.date))), cur = proj(x.proj);
  return `<div class="pbox" ${x.who.trim() || cur ? '' : 'hidden'}><label class="f">Projekt</label><div class="chips mv" role="group" aria-label="Projekt">${l.map((p) => `<button role="checkbox" aria-checked="${p === cur}" data-proj="${path}:${p.id}">${esc(p.name.trim() || 'Ohne Namen')}</button>`).join('')}<button class="new" data-newproj="${path}">${icon('plus')}Neues Projekt</button></div>${cur ? projCard(path, x, cur) : ''}</div>`;
};
const craftForm = media('craft', 'Warst du heute kreativ?', 'Weiteres hinzufügen', (p, x) => projBox(p, x), pick('craft', 'Was hast du gemacht?', 'Etwas anderes gemacht?'));
/** Solange noch nichts beantwortet ist, stehen laufende Projekte mit ihren offenen To-dos zum Weitermachen bereit. */
SEC.craft = (d, bare) => {
  const l = d.craft.has === null ? projects().filter((p) => !p.end && p.name.trim()) : [];
  return craftForm(d, bare) + (l.length ? `<label class="f">Weitermachen</label>${l.map((p) => { const o = openTodos(p).map((t) => t.who.trim()); return `<button class="brief goon" data-goon="${p.id}"><span><b>${esc(p.name.trim())}</b>${p.total ? `<small>${ofTotal(doneOf(p), p)}</small>${bar(doneOf(p), p.total)}` : ''}${o.length ? `<em>Offen: ${esc(o.join(', '))}</em>` : ''}</span>${icon('right')}</button>`; }).join('')}` : '');
};
const showProg = () => { for (const el of $$('[data-prog]')) { const p = proj(el.dataset.prog); if (!p) continue; el.innerHTML = progress(p); const c = $(`[data-cnt="${p.id}"]`); if (c) c.hidden = !p.total; } };
function setProj(e) {
  const [id, f, i] = e.dataset.pj.split(':'), p = proj(id); if (!p) return;
  if (f === 'todo') { p.todos[+i].who = e.value; fit(e.parentElement); } else if (f === 'total' || f === 'start') { const s = e.value.replace(/\D/g, ''); e.value = s; p[f] = s === '' || (f === 'total' && !+s) ? null : +s; } else p[f] = e.value;
  saveSettings(); showProg();
}
/** Bei genau einem laufenden Projekt dieser Art ist es gleich ausgewählt. */
function autoProj(path) {
  const x = at(path), cur = proj(x.proj); if (cur && same(cur.kind, x.who)) return;
  const l = projects().filter((p) => !p.end && p.name.trim() && x.who && same(p.kind, x.who)); put(path + '.proj', l.length === 1 ? l[0].id : ''); put(path + '.n', null);
}
async function projClick(d) {
  if (d.goon) { const p = proj(d.goon); draft.craft = { has: true, list: [{ who: p.kind, proj: p.id, n: null }] }; openEnt.craft = 0; dirty = true; }
  else if (d.proj) { const [path, id] = d.proj.split(':'); put(path + '.proj', at(path).proj === id ? '' : id); put(path + '.n', null); }
  else if (d.newproj) {
    const used = new Set(draft.craft.list.map((x) => x.proj)), p = C.project({ id: crypto.randomUUID(), kind: at(d.newproj).who.trim() });
    settings.projects = [...projects().filter((q) => used.has(q.id) || q.name.trim() || q.total || q.todos.length), p]; put(d.newproj + '.proj', p.id); put(d.newproj + '.n', null); saveSettings(); redraw('craft'); return $('#pj-name').focus();
  } else if (d.padd) { const p = proj(d.padd); p.todos.push({ who: '', done: null }); redraw('craft'); return $(`#pt-${p.todos.length - 1}`).focus(); }
  else if (d.ptick) { const [id, i] = d.ptick.split(':'), q = proj(id).todos[+i]; if (!q.who.trim()) return; q.done = q.done ? null : draft.date; saveSettings(); }
  else if (d.pdrop) { const [id, i] = d.pdrop.split(':'); proj(id).todos.splice(+i, 1); saveSettings(); }
  else if (d.pend) { const p = proj(d.pend); p.end = p.end ? null : draft.date; saveSettings(); }
  else if (d.pdel) {
    const p = proj(d.pdel); if (!await ask('Projekt löschen?', `${p.name.trim() || 'Das Projekt'} wird mit allen To-dos und dem Zählerstand gelöscht. Die Tage, an denen du kreativ warst, bleiben.`, 'Löschen')) return;
    settings.projects = projects().filter((q) => q !== p); saveSettings(); for (const x of draft.craft.list) if (x.proj === p.id) { x.proj = ''; x.n = null; dirty = true; }
  }
  redraw('craft');
}
const craftCard = (s, list, upto) => {
  const l = projects().map((p) => ({ p, n: doneOf(p, upto), add: C.pieces(list, p.id), day: list.some((e) => e.craft.has && e.craft.list.some((x) => x.proj === p.id)) })).filter((o) => o.day);
  return card('Kreativ', `<div class="nums">${num('Tage kreativ', s.craft.days, on(s.craft.n))}</div>` + (s.craft.by.length ? `<div class="ch"><h3>Das hast du gemacht</h3>${hbars(s.craft.by.slice(0, 8).map((x) => ({ name: x.name, count: x.days, txt: daysTxt(x.days) })), Math.max(...s.craft.by.map((x) => x.days)))}</div>` : '')
    + (l.length ? `<div class="ch"><h3>Deine Projekte</h3>${l.map(({ p, n, add }) => `<div class="pr"><div><b>${esc(p.name.trim() || 'Ohne Namen')}</b><span>${p.end && p.end <= upto ? 'Fertig' : p.total ? ofTotal(n, p) : ''}</span></div>${p.total ? bar(n, p.total) + `<p class="msg">${add} davon in dieser Zeit geschafft</p>` : ''}</div>`).join('')}</div>` : ''));
};
/** Zyklus bis heute; der offene Tag zählt mit dem, was gerade auf dem Bildschirm steht. */
const myCycle = () => { const l = past().filter((e) => e.date !== draft?.date); if (draft && draft.date <= C.today()) l.push(draft); return C.cycles(l, { start: settings.cycleStart, len: settings.cycleLen }); };
const DROP = '<svg viewBox="0 0 24 24"><path d="M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"/></svg>';
SEC.cycle = (d) => {
  const y = d.cycle, n = C.cycleDay(myCycle(), d.date);
  return `${n ? `<p class="soft zt">Zyklustag ${n}</p>` : ''}<label class="f">Hast du deine Periode?</label><div class="opts two" role="radiogroup" aria-label="Periode">${opt('data-per="0"', y.has === false, 'Nein')}${opt('data-per="1"', y.has === true, 'Ja')}</div>`
    + (y.has ? `<label class="f">Wie stark?</label><div class="flow" role="radiogroup" aria-label="Stärke der Periode">${C.FLOWS.map((t, i) => `<button role="radio" aria-checked="${y.flow === i}" data-flow="${i}"${i ? '' : ' aria-label="Schmierblutung"'}><span>${DROP.repeat(i || 1)}</span>${t}</button>`).join('')}</div>` : '')
    + `<label class="f">Beschwerden</label><div class="chips">${C.SYMPTOMS.map((t) => `<button role="checkbox" aria-checked="${y.sym.includes(t)}" data-sym="${t}">${t}</button>`).join('')}</div><label class="f" for="t-cycle.note">Notiz</label>${area('cycle.note', y.note, 'Notiz zum Zyklus')}`;
};
const starField = { family: 'familyStar' };
const secInner = (t, h = 'h2') => `<${h}>${esc(t.name)}${starField[t.id] ? starBtn(t.id, draft[starField[t.id]]) : ''}${yes(t) ? undo(t) : ''}</${h}>${SEC[t.id](draft, yes(t))}`;
/** Im Check-in stehen diese Tracker gemeinsam in einem Feld „Medien“. */
const MEDIA = ['yt', 'tw', 'series', 'film', 'audio', 'song', 'quote', 'video', 'stream'];
const isDaily = (t) => TRACKERS.includes(t);
const weekTxt = (g) => { const x = draft[g]; return ({ song: [x.title, x.artist], quote: [x.who, x.podcast, x.title, x.text], video: [x.title, x.channel, x.link], stream: [x.who, x.topic, x.moment] })[g].map((v) => v.trim()).filter(Boolean).slice(0, 2).join(', '); };
document.addEventListener('toggle', (ev) => { const g = ev.target.dataset?.week; if (g && draft) $('small', ev.target).textContent = weekTxt(g); }, true);
/** „Nein“ blendet den Tracker für diesen Tag aus; unten lässt er sich wieder einblenden. */
const gone = (t) => isDaily(t) && draft[t.id].has === false && !showNo.has(t.id);
const rowInner = (t) => (gone(t) ? '' : isDaily(t)
  ? `<div class="mh"><h3>${esc(t.name)}</h3>${yes(t) ? undo(t) : `<div class="chips" role="radiogroup" aria-label="${esc(t.name)}">${[['0', false, 'Nein'], ['1', true, 'Ja']].map(([v, on, l]) => `<button role="radio" aria-checked="${draft[t.id].has === on}" data-seen="${t.id}:${v}">${l}</button>`).join('')}</div>`}</div>${SEC[t.id](draft, true)}`
  : `<details data-week="${t.id}"><summary><h3>${esc(t.name)}<small>${esc(weekTxt(t.id))}</small></h3>${icon('plus')}</summary>${SEC[t.id](draft)}</details>`);
const openMedia = () => trackersOn(draft.date).filter((t) => MEDIA.includes(t.id) && isDaily(t) && draft[t.id].has === null);
const restBtn = (l) => { const n = openMedia().length; return n > 1 || (n && l.some((t) => isDaily(t) && draft[t.id].has !== null)) ? `<button class="none" data-act="nomedia">${l.some((t) => isDaily(t) && draft[t.id].has !== null) ? 'Sonst nichts' : 'Nichts davon'}</button>` : ''; };
const backBtn = (l) => (l.some(gone) ? '<button class="chg bk" data-act="showno">Ausgeblendete wieder zeigen</button>' : '');
const mediaList = () => trackersOn(draft.date).filter((t) => MEDIA.includes(t.id));
const mediaBox = (l) => `<div class="card"><div class="mh mt"><h2>Medien</h2><a class="link" href="#medien">Auswählen</a></div>${l.map((t) => `<section class="mrow" id="s-${t.id}"${gone(t) ? ' hidden' : ''}>${rowInner(t)}</section>`).join('')}<div id="mrest">${restBtn(l)}${backBtn(l)}</div></div>`;
/** „Mein Tag“: Stimmung, Bewertung, Stresslevel, Me Time und Lieblingsmomente stehen gemeinsam in einem Feld. */
const RECAP = ['mood', 'rating', 'stress', 'selfcare', 'family'];
/** „Gesundheit“: Name in der Übersicht und der Wert dazu, immer in dieser Reihenfolge. */
const HEALTH = [['sick', 'Krank', 'sick'], ['head', 'Kopfschmerzen', 'head'], ['cycle', 'Periode', 'period']];
const HIDS = HEALTH.map((h) => h[0]);
const GROUPS = [['recap', 'Mein Tag', RECAP], ['health', 'Gesundheit', [...HIDS, 'poop']], ['food', 'Essen und Trinken', ['meal', 'water']], ['rest', 'Schlaf', ['sleep', 'nap']], ['media', 'Medien', MEDIA]];
const recapBox = (l, name) => `<div class="card"><div class="mh mt"><h2>${name}</h2></div>${l.map((t) => `<section class="trow" id="s-${t.id}">${secInner(t, 'h3')}</section>`).join('')}</div>`;
/** Der Stresslevel steht immer direkt unter der Tagesbewertung, der Rest in der eigenen Reihenfolge. */
const stressUp = (l) => { const a = l.findIndex((t) => t.id === 'stress'); if (a < 0 || !l.some((t) => t.id === 'rating')) return; const [x] = l.splice(a, 1); l.splice(l.findIndex((t) => t.id === 'rating') + 1, 0, x); };
/** Die Tracker eines Tages, zusammengehörende als ein Eintrag mit Liste. */
function pages(date) {
  return GROUPS.reduce((all, [id, name, ids]) => { const l = all.filter((t) => ids.includes(t.id)); if (id === 'recap') stressUp(l); if (!['recap', 'media'].includes(id)) l.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); return l.length < 2 ? all : all.flatMap((t) => (t === all.find((x) => l.includes(x)) ? [{ id, name, list: l }] : l.includes(t) ? [] : [t])); }, trackersOn(date));
}
const box = (t) => (t.list ? (t.id === 'media' ? mediaBox : recapBox)(t.list, t.name) : `<div class="card">${section(t)}</div>`);
const section = (t) => `<section id="s-${t.id}">${secInner(t)}</section>`;
function redraw(id) {
  const el = $('#s-' + id), t = el && draft && trackersOn(draft.date).find((x) => x.id === id); if (!t) return;
  const row = el.className === 'mrow'; el.innerHTML = row ? rowInner(t) : secInner(t, el.className === 'trow' ? 'h3' : 'h2'); if (row) el.hidden = gone(t); fit(el);
  if (id === 'meal') showFood();
  const r = $('#mrest'); if (r && row) r.innerHTML = restBtn(mediaList()) + backBtn(mediaList());
}
const fit = (r = document) => $$('textarea', r).forEach((t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
const picBtn = (p, cls = '') => `<button class="${cls}" data-photo="${p.id}" aria-label="Foto vom ${C.fmtDay(p.date)}"><img src="${thumb(p)}" alt="" loading="lazy">${p.star ? `<span class="s">${icon('star')}</span>` : ''}</button>`;
const kindOf = (p) => (['food', 'selfcare', 'week'].includes(p.kind) ? p.kind : 'family');
const SECTION_OF = { food: 'meal', selfcare: 'selfcare', family: 'family', week: 'favday' };
const plainPics = (d, kind) => { const l = photoList((p) => p.date === d && kindOf(p) === kind); return l.length ? `<label class="f">Fotos</label><div class="pics">${l.map((p) => picBtn(p)).join('')}</div>` : ''; };
/** Ein Lieblingsbild je Woche */
const weekPic = (d) => { const p = photoList((x) => x.date === d && kindOf(x) === 'week')[0]; return `<label class="f">Lieblingsbild der Woche</label>${p ? `<div class="pics one">${picBtn(p)}</div>` : ''}<div class="adds"><button class="link" data-act="add" data-date="${d}" data-kind="week">${p ? 'Austauschen' : 'Foto hinzufügen'}</button></div>`; };
const weekCard = (f = () => true) => { const l = photoList((p) => kindOf(p) === 'week' && f(p)); return l.length ? card('Lieblingsbilder der Woche', mosaic(l)) : ''; };
const isFamily = (p) => kindOf(p) === 'family';
const addPhoto = (d, kind) => `<div class="adds"><button class="link" data-act="add" data-date="${d}" data-kind="${kind}">Foto hinzufügen</button></div>`;
const SAVE = '<div class="save"><button class="go" data-act="save">Tagesdaten speichern</button></div>';

const nav = (href, dir, label) => (href ? `<a href="#${href}" aria-label="${label}">${icon(dir)}</a>` : `<span class="no">${icon(dir)}</span>`);
function dayBar(title, date, prefix, by = 1) {
  const t = C.latest(), pv = C.shift(date, -by), nx = C.shift(date, by);
  return `<header class="bar">${nav(pv && prefix + pv, 'left', by > 1 ? 'Vorherige Woche' : 'Vorheriger Tag')}<div><h1>${esc(title)}</h1><label>${C.WEEKDAYS[C.weekday(date)]}, ${C.fmtDay(date)}<input type="date" id="jump" data-prefix="${prefix}" min="${C.DAYS[0]}" max="${t}" value="${date}" aria-label="Tag wählen"></label></div>${nav(nx && nx <= t && prefix + nx, 'right', by > 1 ? 'Nächste Woche' : 'Nächster Tag')}</header>`;
}

/* ---------- Seiten ---------- */
function yearHeart() {
  const t = C.today(), W = Math.max(...C.HEART.map((c) => c.x)) + 1, H = Math.max(...C.HEART.map((c) => c.y)) + 1;
  return `<svg class="year" viewBox="0 0 ${W} ${H}" role="img" aria-label="Herz aus 365 Tagen in deinen Stimmungsfarben">${C.DAYS.map((k, i) => { const c = C.HEART[i], m = C.moodById[entries.get(k)?.mood]; return `<rect x="${c.x + 0.08}" y="${c.y + 0.08}" width=".84" height=".84" rx=".24"${m ? ` style="fill:${m.color}"` : ''}${k === t ? ' class="now"' : ''}/>`; }).join('')}</svg>`;
}
function home() {
  const t = C.today(), e = entries.get(t), n = past().filter(C.byHand).length, mNow = C.monthOf(t);
  const old = n > 6 && (!settings.backup || Date.now() - settings.backup > 30 * 864e5);
  const tile = (x) => `<a href="#tracker-${x.id}-${t}"><span class="dot">${icon(x.id)}</span><span>${esc(x.name).replace('Kopfschmerzen', 'Kopf&shy;schmerzen').replace('Lieblingsmomente', 'Lieblings&shy;momente').replace('Tagesbewertung', 'Tages&shy;bewertung').replace('Mittagsschläfchen', 'Mittags&shy;schläfchen')}</span>${e && (x.list || [x]).some((y) => C.filled[y.id](e)) ? `<span class="ok" role="img" aria-label="heute erfasst">${icon('check')}</span>` : ''}</a>`;
  return `<section class="hero full"><h1>Mein 2027</h1>${yearHeart()}<p>${n ? `${n} von 365 Tagen festgehalten` : 'Jeder Tag färbt ein Feld'}</p><a class="go" href="#tag-${t}">Check-in für heute, ${C.fmtDay(t)}</a></section>
  ${old ? `<a class="wide" style="margin:0 0 22px" href="#mehr">${icon('refresh')}Zeit für eine Sicherung${icon('right')}</a>` : ''}
  ${[t, C.addDays(t, 1)].flatMap((k) => (k <= C.latest() ? bdaysOn(k).map((b) => `<a class="wide" style="margin:0 0 12px" href="#tag-${k}">${icon('cake')}<span>${esc(b.name)} ${turns(b)}</span>${icon('right')}</a>`) : [])).join('')}
  <section class="blk"><h2>Tracker</h2><div class="tiles">${pages(t).filter((x) => !isWeekly(x.id) && x.id !== 'event').map(tile).join('')}</div></section>
  ${pages(t).some((x) => isWeekly(x.id)) ? `<section class="blk"><h2>Deine Woche</h2><div class="tiles wk">${pages(t).filter((x) => isWeekly(x.id)).map(tile).join('')}</div></section>` : ''}
  <section class="blk"><h2>Monate</h2><div class="months">${C.MONTHS.map((m, i) => { const c = monthEntries(i + 1).filter(C.byHand).length; return `<a href="#monat-${i + 1}" class="${i + 1 === mNow ? 'now' : ''}" aria-label="${m}, ${c} erfasste Tage">${m.length > 5 ? m.slice(0, 3) + '.' : m}<small>${c || '–'}</small></a>`; }).join('')}</div></section>
  <section class="blk"><h2>Mehr</h2><div class="tiles">${pages(t).filter((x) => x.id === 'event').map(tile).join('')}${[['geburtstage', 'cake', 'Geburtstage'], ['liste', 'sliders', 'Tracker auswählen'], ['mehr', 'gear', 'Einstellungen']].map(([h, ic, n]) => `<a href="#${h}"><span class="dot">${icon(ic)}</span><span>${n}</span></a>`).join('')}</div></section>`;
}
/** Geburtstage liegen in den Einstellungen, damit auch weit im Voraus geplant werden kann; jede Eingabe wird sofort gespeichert. */
const bdays = () => [...(settings.birthdays || [])].sort((a, b) => (C.bdayOn(a) < C.bdayOn(b) ? -1 : C.bdayOn(a) > C.bdayOn(b) ? 1 : a.name.localeCompare(b.name, 'de')));
const bdaysOn = (k) => bdays().filter((b) => C.bdayOn(b) === k);
const turns = (b, k = C.bdayOn(b)) => { const a = C.age(b), t = C.today(), w = k === t ? 'heute' : k === C.addDays(t, 1) ? 'morgen' : ''; return a ? (k < t ? `ist ${a} geworden` : ['wird', w, a].filter(Boolean).join(' ')) : k < t ? 'hatte Geburtstag' : ['hat', w, 'Geburtstag'].filter(Boolean).join(' '); };
const plan = (b) => `<label class="f">Wird gefeiert?</label><div class="opts two" role="radiogroup" aria-label="Wird gefeiert?">${opt(`data-party="${b.id}:0"`, b.party === false, 'Nein')}${opt(`data-party="${b.id}:1"`, b.party === true, 'Ja')}</div>${b.party ? `<label class="f" for="bt-${b.id}">Um wie viel Uhr?</label><input type="time" id="bt-${b.id}" data-bd="${b.id}:time" value="${esc(b.time)}">` : ''}<label class="f" for="bg-${b.id}">Was schenken wir?</label><textarea id="bg-${b.id}" data-bd="${b.id}:gift" rows="2">${esc(b.gift)}</textarea>`;
const bdayCards = (date) => bdaysOn(date).map((b) => `<div class="card"><section><h2 class="bh">${icon('cake')}${esc(b.name)} ${turns(b)}</h2><div data-plan="${b.id}">${plan(b)}</div></section></div>`).join('');
const bdayForm = (b, id) => `<label class="f" for="bn-${id}">Name</label><input class="txt" id="bn-${id}" data-bd="${id}:name" autocomplete="off" value="${esc(b.name)}"><label class="f">Geburtstag</label><div class="bd"><input class="txt" data-bd="${id}:d" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="Tag" aria-label="Tag" value="${id === 'neu' ? b.day ?? '' : b.d}"><select class="txt" data-bd="${id}:m" aria-label="Monat">${C.MONTHS.map((m, i) => `<option value="${i + 1}" ${b.m === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select><input class="txt" data-bd="${id}:y" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Jahr" aria-label="Geburtsjahr" value="${b.y || ''}"></div>`;
let newB = C.birthday({}), bdayBack = 'mehr';
function birthdays() {
  const l = bdays();
  return `<header class="bar">${nav(bdayBack, 'left', 'Zurück')}<h1>Geburtstage</h1><i></i></header>
  <div class="card"><section><h2>Neuer Geburtstag</h2>${bdayForm(newB, 'neu')}<p class="msg">Das Jahr kannst du weglassen, dann steht nur das Alter nicht dabei.</p><button class="go" style="margin-top:14px" data-act="addbday">Hinzufügen</button></section></div>
  ${card('Alle Geburtstage', l.length ? `<ul class="l bl">${l.map((b) => `<li><details class="t"><summary><time>${C.fmtShort(C.bdayOn(b))}</time><span>${esc(b.name)}<em>${turns(b)}</em></span>${icon('down')}</summary><div data-plan="${b.id}">${plan(b)}</div>${bdayForm(b, b.id)}<button class="link" data-delbday="${b.id}">${icon('trash')}Geburtstag löschen</button></details></li>`).join('')}</ul>` : none('Noch keine Geburtstage eingetragen.'))}`;
}
const bdayMonth = (m) => { const l = bdays().filter((b) => b.m === m); return l.length ? card('Geburtstage', `<ul class="l">${l.map((b) => { const k = C.bdayOn(b), x = [b.party && (b.time ? `Feier um ${b.time} Uhr` : 'wird gefeiert'), b.gift && `Geschenk: ${b.gift}`].filter(Boolean).join(', '); return `<li>${k <= C.latest() ? dlink(k) : `<time>${C.fmtShort(k)}</time>`}<span class="t">${esc(b.name)} ${turns(b)}${x ? `<em>${esc(x)}</em>` : ''}</span></li>`; }).join('')}</ul>`) : ''; };
/** Name, Datum, Uhrzeit oder Geschenk geändert */
function setBday(e) {
  const [id, f] = e.dataset.bd.split(':'), b = id === 'neu' ? newB : settings.birthdays?.find((x) => x.id === id); if (!b) return;
  const v = ['d', 'm', 'y'].includes(f) ? +e.value || null : e.value, n = C.birthday({ ...b, [f]: v });
  if (f === 'd' && id === 'neu') b.day = e.value;
  if (id !== 'neu' && ((f === 'name' && !n.name.trim()) || (f === 'd' && n.d !== v))) return;
  Object.assign(b, n); if (id !== 'neu') saveSettings();
}
function checkin(date) {
  openDay(date);
  return dayBar('Check-in', date, 'tag-') + `${bdayCards(date)}${pages(date).map(box).join('')}${SAVE}`;
}
function tracker(id, date) {
  openDay(date);
  const L = pages(date); if (!L.some((t) => t.id === id)) id = (L.find((t) => t.list?.some((x) => x.id === id)) || L.find((t) => GROUPS.find((g) => g[0] === id)?.[2].includes(t.id))).id;
  const i = L.findIndex((t) => t.id === id), t = L[i], N = L.length, p = L[(i + N - 1) % N], n = L[(i + 1) % N];
  return dayBar(C.fmtDay(date) === C.fmtDay(C.today()) ? 'Heute' : date > C.today() ? 'Morgen' : 'Rückschau', date, `tracker-${id}-`, isWeekly(id) ? 7 : 1) + `${box(t)}${SAVE}
  <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><a class="link" href="#tracker-${p.id}-${date}">${icon('left')}${esc(p.name)}</a><a class="link" style="text-align:right" href="#tracker-${n.id}-${date}">${esc(n.name)}${icon('right')}</a></div>`;
}

/* Bausteine der Übersichten */
const on = (n) => `aus ${C.days(n)}`;
const num = (label, v, basis, prev) => `<div><b>${v ?? '–'}</b><span>${label}</span><small>${basis}</small>${prev ? `<small class="v">${prev}</small>` : ''}</div>`;
const card = (title, body) => `<div class="card"><section><h2>${title}</h2>${body}</section></div>`;
const none = (t = 'Noch nichts erfasst.') => `<p class="soft">${t}</p>`;
/** Listen mit Text: wenige Zeilen zeigen, den Rest einklappen. Lange Texte sind einzeilig und gehen beim Antippen auf. */
const more = (items, n, label) => { const li = (l) => l.join('').replace(/<(em|span class="en")/g, ' <$1'); const k = Math.min(n, 3); return items.length <= k + 1 ? `<ul class="l mini">${li(items)}</ul>` : `<ul class="l mini">${li(items.slice(0, k))}</ul><details><summary>${label} (${items.length - k})</summary><ul class="l mini">${li(items.slice(k))}</ul></details>`; };
const cuts = (r = document) => $$('.mini .t:not(.open)', r).forEach((t) => { if (!t.clientWidth) return; const cut = t.scrollWidth > t.clientWidth; t.classList.toggle('cut', cut); if (cut) { t.setAttribute('role', 'button'); t.tabIndex = 0; t.setAttribute('aria-expanded', 'false'); } });
const unfold = (t) => { const o = t.classList.toggle('open'); t.setAttribute('aria-expanded', o); };
document.addEventListener('click', (ev) => { const t = ev.target.closest('.mini .cut'); if (t && !ev.target.closest('a')) unfold(t); });
document.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('.mini .cut')) { ev.preventDefault(); unfold(ev.target); } });
document.addEventListener('toggle', (ev) => { if (ev.target.open) cuts(ev.target); }, true);
addEventListener('resize', () => cuts());
const dlink = (k) => `<button class="d" data-go="tag-${k}" aria-label="${C.fmtDay(k)} öffnen">${C.fmtShort(k)}</button>`;
/** Text mit antippbaren https-Links, alles andere bleibt reiner Text. */
const linked = (t) => esc(t).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
const recipe = (e) => `<li>${dlink(e.date)}<details class="t"><summary>${esc(e.meal || 'Rezept')}</summary><div class="rz">${linked(e.recipe)}</div></details></li>`;
const moment = (f) => (e) => `<li>${dlink(e.date)}<span class="t">${esc(e[f])}</span>${starBtn(`${f}:${e.date}`, e[starField[f]])}</li>`;
const hbars = (a, tot) => `<div class="hb">${a.map((x) => `<div><span>${x.h || ''}${esc(x.name)}</span><span>${x.txt ?? x.count}</span>${x.count ? `<i style="--w:${(x.count / tot) * 100}%;--c:${x.color || 'var(--pc)'}"></i>` : ''}</div>`).join('')}</div>`;
const legend = (top) => { const c = Object.fromEntries(top.map((m) => [m.id, m.count])); return `<div class="leg">${C.moodsFor((id) => c[id]).map((m) => `<div>${heart(m.color)}${m.name}<b>${c[m.id] || '–'}</b></div>`).join('')}</div>`; };
/** Säulen; antippen zeigt den genauen Wert darunter. parts: [{v,color}] */
function columns(title, items, thin) {
  const max = Math.max(...items.map((i) => i.parts.reduce((a, p) => a + p.v, 0)), 0.001);
  return `<div class="ch"><h3>${title}</h3><div class="cols ${thin ? 'thin' : ''}">${items.map((i) => `<button data-tip="${esc(i.tip)}" aria-label="${esc(i.tip)}">${!thin && i.lab ? `<span>${i.lab}</span>` : ''}${i.parts.map((p) => `<i style="height:${(p.v / max) * 118}px;--c:${p.color}"></i>`).join('<u style="height:2px;flex:none"></u>')}</button>`).join('')}</div><div class="ax" aria-hidden="true">${items.map((i) => `<span>${i.ax}</span>`).join('')}</div><p class="read" aria-live="polite">Antippen zeigt den Wert.</p></div>`;
}
/** Linie mit Lücken, wo nichts erfasst ist. pts: [{x,v,tip}] */
function line(title, pts, count, ax) {
  if (!pts.length) return '';
  const W = 660, H = 190, L = 44, R = 12, T = 14, B = 30; let lo = Math.floor(Math.min(...pts.map((p) => p.v)) - 1), hi = Math.ceil(Math.max(...pts.map((p) => p.v)) + 1);
  const X = (i) => L + (i / (count - 1)) * (W - L - R), Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  let d = '', last = null; for (const p of pts) { d += `${last !== null && p.x === last + 1 ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.v).toFixed(1)}`; last = p.x; }
  const g = lo < -2 && hi > 2 ? [hi, 0, lo] : [hi, lo];
  return `<div class="ch"><h3>${title}</h3><div class="lw">${g.map((v) => `<span style="top:${(Y(v) / H) * 100}%">${C.de(v, 0)}°</span>`).join('')}<svg class="line" data-line='${esc(JSON.stringify(pts.map((p) => [X(p.x), p.tip])))}' viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(title + ': ' + pts.map((p) => p.tip).join('; '))}">${g.map((v) => `<path d="M${L} ${Y(v)}H${W - R}" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join('')}<path d="${d}" fill="none" stroke="var(--pc)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${pts.map((p) => `<path d="M${X(p.x)} ${Y(p.v)}h0" stroke="var(--pc)" stroke-width="9" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}</svg></div><div class="ax" aria-hidden="true" style="justify-content:space-between;padding-left:6%">${ax.map((a) => `<span style="flex:none">${a}</span>`).join('')}</div><p class="read" aria-live="polite">Antippen zeigt den Wert.</p></div>`;
}
const deg = (v) => (v === null ? null : C.de(v) + ' °C');
/** Statistikblöcke für Monat und Jahr. p = Vergleichszeitraum */
function numbers(s, p, pn) {
  const pv = (v, n) => (p ? `${pn}: ${v === null ? 'keine Angaben' : `${v} (${on(n)})`}` : '');
  return {
    rating: `<div class="nums">${num('Ø Bewertung', s.rating.avg === null ? null : C.de(s.rating.avg), on(s.rating.n), p && pv(p.rating.avg === null ? null : C.de(p.rating.avg), p.rating.n))}${num('Tage mit 9 oder 10', s.rating.top, on(s.rating.n), p && pv(p.rating.top, p.rating.n))}</div>`,
    stress: `<div class="nums">${num('Ø Stresslevel', s.stress.avg === null ? null : C.de(s.stress.avg), on(s.stress.n), p && pv(p.stress.avg === null ? null : C.de(p.stress.avg), p.stress.n))}${num('Tage mit 8 oder mehr', s.stress.high, on(s.stress.n), p && pv(p.stress.high, p.stress.n))}</div>`,
    spend: `<div class="nums">${num('Ausgegeben', s.spend.sum === null ? null : C.euro(s.spend.sum), on(s.spend.sumN), p && pv(p.spend.sum === null ? null : C.euro(p.spend.sum), p.spend.sumN))}${num('Tage ohne Ausgaben', s.spend.free, on(s.spend.n), p && pv(p.spend.free, p.spend.n))}</div>`,
    sleep: `<div class="nums">${num('Ø Schlafdauer', s.sleep.dur === null ? null : C.dur(s.sleep.dur), on(s.sleep.durN), p && pv(p.sleep.dur === null ? null : C.dur(p.sleep.dur), p.sleep.durN))}${num('Ø Qualität (1–10)', s.sleep.q === null ? null : C.de(s.sleep.q), on(s.sleep.qN), p && pv(p.sleep.q === null ? null : C.de(p.sleep.q), p.sleep.qN))}</div>`,
    water: `<div class="nums">${num('Ø am Tag', s.water.avg === null ? null : C.liter(s.water.avg), on(s.water.n), p && pv(p.water.avg === null ? null : C.liter(p.water.avg), p.water.n))}${num('Gesamt', s.water.sum === null ? null : C.liter(s.water.sum), on(s.water.n), p && pv(p.water.sum === null ? null : C.liter(p.water.sum), p.water.n))}</div>`,
    poop: `<div class="nums">${num('Gesamt', s.poop.sum, on(s.poop.n), p && pv(p.poop.sum, p.poop.n))}</div>`,
    head: `<div class="nums">${num('Kopfschmerztage', s.head.days, on(s.head.n), p && pv(p.head.days, p.head.n))}${num('Ø Stärke (1–10)', s.head.level === null ? null : C.de(s.head.level), on(s.head.levelN), p && pv(p.head.level === null ? null : C.de(p.head.level), p.head.levelN))}${num('Ø Dauer', s.head.dur === null ? null : C.dur(s.head.dur), on(s.head.durN), p && pv(p.head.dur === null ? null : C.dur(p.head.dur), p.head.durN))}</div>${s.head.types.length ? `<p class="msg">${s.head.types.map((t) => `${esc(t.text)} ${t.count}×`).join(', ')}</p>` : ''}`,
    meal: `<div class="nums">${s.meal.how.map((h, i) => num(h.name, s.meal.howN ? h.count + '×' : null, on(s.meal.howN), p && pv(p.meal.howN ? p.meal.how[i].count + '×' : null, p.meal.howN))).join('')}</div>`,
    weather: `<div class="nums">${num('Ø Temperatur', deg(s.weather.avg), on(s.weather.n), p && pv(deg(p.weather.avg), p.weather.n))}${num('Kältester Tag', s.weather.min && deg(s.weather.min.weather.temp), s.weather.min ? C.fmtDay(s.weather.min.date) + ', ' + on(s.weather.n) : on(0))}${num('Wärmster Tag', s.weather.max && deg(s.weather.max.weather.temp), s.weather.max ? C.fmtDay(s.weather.max.date) + ', ' + on(s.weather.n) : on(0))}</div>${s.weather.desc.length ? `<p class="msg">${s.weather.desc.slice(0, 8).map((d) => `${esc(d.text)} ${d.count}×`).join(', ')} (${on(s.weather.descN)})</p>` : ''}`,
    nap: `<div class="nums">${num('Ø an Schlaftagen', s.nap.avg === null ? null : C.dur(s.nap.avg), on(s.nap.slept), p && pv(p.nap.avg === null ? null : C.dur(p.nap.avg), p.nap.slept))}${num('Tage ohne Schlaf', s.nap.none, on(s.nap.n), p && pv(p.nap.none, p.nap.n))}</div>`,
  };
}
const careList = (s) => (s.care.items.length ? more(s.care.items.map((i) => `<li><span class="t">${esc(i.text)}</span>${i.count > 1 ? `<b>${i.count}×</b>` : ''}</li>`), 10, 'Weitere') + `<p class="msg">${on(s.care.n)}</p>` : none());
const highlights = (list, f) => {
  const st = list.filter((e) => e[starField[f]]), rest = list.filter((e) => !e[starField[f]]); if (!list.length) return none();
  return (st.length ? more(st.map(moment(f)), 3, 'Weitere mit Stern') + (rest.length ? `<details><summary>Alle anderen Einträge (${rest.length})</summary><ul class="l mini">${rest.map(moment(f)).join('')}</ul></details>` : '') : more(rest.map(moment(f)), 3, 'Weitere Einträge')) + `<p class="msg">${on(list.length)}</p>`;
};
const mosaic = (list) => `<div class="mosaic">${list.map((p, i) => picBtn(p, list.length > 2 && i % 9 === 0 ? 'big' : '')).join('')}</div>`;
const cell = (k, text) => { const m = C.moodById[entries.get(k)?.mood]; return `<button data-go="tag-${k}" ${k > C.latest() ? 'disabled' : ''} class="${k === C.today() ? 'now' : ''}" style="${m ? `background:${m.color};color:#36203f` : ''}" aria-label="${C.fmtDay(k)}: ${m ? m.name : 'keine Stimmung'}">${text}</button>`; };

/** Tagessäulen mit einem Wert je Tag; Lücken bleiben leer. */
const daily = (title, ks, ax, val, fmt, color) => columns(title, ks.map((k, i) => { const e = entries.get(k), v = e ? val(e) : null; return { ax: ax(i), tip: `${C.fmtDay(k)}: ${v === null ? 'nicht erfasst' : fmt(v)}`, parts: v ? [{ v, color }] : [] }; }), true);

/** Wie viel wurde von wem geschaut? */
const videosTxt = (n) => (n === 1 ? '1 Video' : `${n} Videos`);
const watchCard = (title, o, label, fmt, each = fmt, [did, by, rest] = ['Tage geschaut', 'Nach Kanal', 'Weitere Kanäle']) => {
  const bars = (l) => hbars(l.map((x) => ({ name: x.name, count: x.total, txt: `${x.total ? each(x.total) + ', ' : ''}${x.days === 1 ? '1 Tag' : x.days + ' Tage'}` })), o.by[0].total || 1);
  return card(title, `<div class="nums">${num(did, o.days, on(o.n))}${num(label, o.sum === null ? null : fmt(o.sum), on(o.sumN))}</div>` + (o.by.length ? `<div class="ch"><h3>${by}</h3>${bars(o.by.slice(0, 8))}${o.by.length > 8 ? `<details><summary>${rest} (${o.by.length - 8})</summary>${bars(o.by.slice(8))}</details>` : ''}</div>` : ''));
};
const ytCard = (s) => watchCard('YouTube', s.yt, 'Videos gesamt', String, videosTxt);
const twCard = (s) => watchCard('Twitch', s.tw, 'Zeit gesamt', C.dur);
const stars = (n) => (n ? `<span class="sts" role="img" aria-label="${n === 1 ? '1 Stern' : n + ' Sterne'}">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>` : '');
const episodes = (n) => (n === 1 ? '1 Folge' : `${n} Folgen`);
/** Im Monat alle Titel, im Jahr zuerst die Favoriten (ab 4 Sternen). */
const mediaCard = (title, o, nums, info, yr) => {
  const li = (x) => `<li><span class="t">${esc(x.name)}<em>${info(x)}</em></span>${stars(x.stars)}</li>`;
  const fav = yr ? o.by.filter((x) => x.stars >= 4).sort((a, b) => b.stars - a.stars).slice(0, 10) : [], rest = o.by.filter((x) => !fav.includes(x));
  return card(title, `<div class="nums">${nums}</div>` + (fav.length ? `<div class="ch"><h3>Deine Favoriten</h3>${more(fav.map(li), 3, 'Weitere Favoriten')}</div>` : '') + (rest.length ? `<div class="ch">${fav.length ? '<h3>Außerdem</h3>' : ''}${more(rest.map(li), 10, 'Weitere Titel')}</div>` : ''));
};
const mediaCards = (s, yr) => ({
  series: mediaCard('Serien', s.series, num('Tage geschaut', s.series.days, on(s.series.n)) + num('Folgen gesamt', s.series.sum, on(s.series.sumN)), (x) => `${x.total ? episodes(x.total) + ', ' : ''}${daysTxt(x.days)}${x.done ? ', zu Ende geschaut' : ''}`, yr),
  film: mediaCard('Filme', s.film, num('Filme gesamt', s.film.n ? s.film.sum ?? 0 : null, on(s.film.n)), (x) => `${x.days > 1 ? 'zuletzt ' : ''}${fmtAny(x.last)}`, yr),
  audio: mediaCard('Hörbücher', s.audio, num('Tage gehört', s.audio.days, on(s.audio.n)) + num('Zeit gesamt', s.audio.sum === null ? null : C.dur(s.audio.sum), on(s.audio.sumN)), (x) => `${x.total ? C.dur(x.total) + ', ' : ''}${daysTxt(x.days)}${x.done ? ', zu Ende gehört' : ''}`, yr),
});
const NOTICE = '<p class="msg">Alle Vorhersagen sind nur Schätzungen und nicht zum Verhüten geeignet.</p>';
const daysTxt = (n) => (n === 1 ? '1 Tag' : `${n} Tage`);
const fmtAny = (k) => `${+k.slice(8)}. ${C.MONTHS[C.monthOf(k) - 1]}`;
const symptoms = (l) => { const t = C.tally(l.flatMap((e) => e.cycle.sym)); return t.length ? `<div class="ch"><h3>Häufigste Beschwerden</h3>${hbars(t.slice(0, 8).map((x) => ({ name: x.text, count: x.count, txt: daysTxt(x.count) })), t[0].count)}</div>` : ''; };
const nextBox = (c) => { if (!c.next) return ''; const g = C.gap(C.today(), c.next); return num('Nächste Periode', fmtAny(c.next), g > 1 ? `in ${g} Tagen` : g === 1 ? 'morgen' : g === 0 ? 'heute' : `seit ${-g === 1 ? '1 Tag' : -g + ' Tagen'} erwartet`); };
/** Krank, Kopfschmerzen und Periode auf einen Blick; ausgeblendete Tracker fehlen. */
const healthOn = () => HEALTH.filter(([id]) => !isOff(id));
const healthNums = (s) => `<div class="nums hn">${healthOn().map(([id, n, k]) => num(`<i style="background:${C.PASTEL[id]}"></i>${n}`, s[k].days === null ? null : daysTxt(s[k].days), on(s[k].n))).join('')}</div>`;
const healthMonth = (s, ks) => card('Gesundheit', `${healthNums(s)}<div class="pix hp">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<span>${d}</span>`).join('')}${'<span></span>'.repeat((C.weekday(ks[0]) + 6) % 7)}${ks.map((k, i) => {
  const e = entries.get(k), l = e ? healthOn().filter(([id]) => e[id].has) : [], w = 100 / l.length, bg = l.map(([id], j) => `${C.PASTEL[id]} ${w * j}% ${w * (j + 1)}%`).join(',');
  return `<button data-go="tag-${k}" ${k > C.latest() ? 'disabled' : ''} class="${k === C.today() ? 'now' : ''}" style="${l.length ? `background:linear-gradient(90deg,${bg});color:#36203f` : ''}" aria-label="${C.fmtDay(k)}${l.length ? ': ' + l.map((h) => h[1]).join(', ') : ''}">${i + 1}</button>`;
}).join('')}</div>`);
const healthYear = (s, ms, ini) => card('Gesundheit', `${healthNums(s)}<div class="ch"><h3>Tage je Monat</h3><div class="hy"><span></span>${ini.map((i) => `<span>${i}</span>`).join('')}${healthOn().map(([id, n, k]) => `<i style="background:${C.PASTEL[id]}" role="img" aria-label="${n}"></i>${ms.map((o) => { const v = o.s[k].days; return `<b${v ? ` style="background:${C.PASTEL[id]};color:#36203f"` : ''} aria-label="${o.n}, ${n}: ${v === null ? 'nicht erfasst' : daysTxt(v)}">${v ?? ''}</b>`; }).join('')}`).join('')}</div></div>`);
/** Das Herz „Krank“ setzt auch Krank auf Ja; ohne weitere Angaben geht es beim Abwählen wieder weg. */
function sickMood(was) {
  const x = draft.sick, now = draft.mood === 'krank'; if (isOff('sick') || now === (was === 'krank')) return;
  if (now) x.has = true; else if (x.has && !x.types.length && !x.other.trim() && !x.note.trim()) x.has = null; else return;
  redraw('sick'); if (now) toast('Auch bei Gesundheit eingetragen');
}
const sickCard = ({ sick: o }, yr) => {
  const notes = o.list.filter((e) => e.sick.note);
  return card('Krank', `<div class="nums">${num('Tage krank', o.days, on(o.n))}</div>${o.types.length ? `<div class="ch"><h3>Das hattest du</h3>${hbars(o.types.slice(0, 8).map((t) => ({ name: t.text, count: t.count, txt: daysTxt(t.count) })), o.types[0].count)}</div>` : ''}${!yr && notes.length ? `<div class="ch"><h3>Notizen</h3>${more(notes.map((e) => `<li>${dlink(e.date)}<span class="t">${esc(e.sick.note)}</span></li>`), 5, 'Weitere Notizen')}</div>` : ''}`);
};
function cycleMonth(m, ks, list) {
  const c = myCycle(), now = C.today(), day = C.cycleDay(c, now), mine = list.filter(C.filled.cycle);
  if (!c.periods.length && !mine.length) return card('Zyklus', `${none()}<a class="link" href="#mehr">Letzte Periode eintragen${icon('right')}</a>`);
  const soon = new Set(c.next ? Array.from({ length: c.nextDays }, (_, i) => C.addDays(c.next, i)).filter((k) => k > now) : []);
  const cellOf = (k, i) => { const e = k <= now && entries.get(k), on = e && e.cycle.has, s = soon.has(k), g = k === c.egg; return `<button data-go="tag-${k}" ${k > C.latest() ? 'disabled' : ''} class="${k === now ? 'now ' : ''}${on ? (e.cycle.flow === 0 ? 'spot' : 'per') : s ? 'soon' : g ? 'egg' : ''}" aria-label="${C.fmtDay(k)}${on ? ': Periode' : s ? ': Periode vermutlich' : g ? ': Eisprung vermutlich' : ''}">${i + 1}</button>`; };
  const asked = mine.filter((e) => e.cycle.has !== null), notes = mine.filter((e) => e.cycle.note), head = m === C.monthOf(now) ? (day ? num('Zyklustag heute', day, '') : '') + nextBox(c) : num('Periodentage', asked.length ? asked.filter((e) => e.cycle.has).length : null, on(asked.length));
  return card('Zyklus', `${head ? `<div class="nums" style="margin-bottom:18px">${head}</div>` : ''}<div class="pix cyc">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<span>${d}</span>`).join('')}${'<span></span>'.repeat((C.weekday(ks[0]) + 6) % 7)}${ks.map(cellOf).join('')}</div><div class="key"><span><i class="per"></i>Periode</span><span><i class="spot"></i>Schmierblutung</span><span><i class="soon"></i>Periode vermutlich</span>${ks.includes(c.egg) ? '<span><i class="egg"></i>Eisprung vermutlich</span>' : ''}</div>${symptoms(mine)}${notes.length ? `<div class="ch"><h3>Notizen</h3>${more(notes.map((e) => `<li>${dlink(e.date)}<span class="t">${esc(e.cycle.note)}</span></li>`), 5, 'Weitere Notizen')}</div>` : ''}${c.next ? NOTICE : ''}`);
}
function cycleYear() {
  const c = myCycle(), l = past().filter(C.filled.cycle);
  if (!c.periods.length && !l.length) return card('Zyklus', none());
  const r = (n) => (n === null ? null : `${C.de(n)} Tage`.replace(/^1 Tage/, '1 Tag'));
  return card('Zyklus', `<div class="nums">${num('Ø Zykluslänge', r(c.len), c.lenN ? (c.lenN === 1 ? 'aus 1 Zyklus' : `aus ${c.lenN} Zyklen, ${c.min === c.max ? c.min : `${c.min} bis ${c.max}`} Tage`) : 'aus 0 Zyklen')}${num('Ø Periode', r(c.dur), c.durN === 1 ? 'aus 1 Periode' : `aus ${c.durN} Perioden`)}</div>${symptoms(l)}${c.periods.length ? `<div class="ch"><h3>Deine Perioden</h3>${more([...c.periods].reverse().map((p) => `<li>${C.isDay(p.start) ? dlink(p.start) : `<span class="d">${C.fmtShort(p.start)}</span>`}<span class="t">${p.days ? daysTxt(p.days) + (p.open ? ' bisher' : '') : 'Beginn'}</span><span class="soft">Zyklus ${p.cycle ? daysTxt(p.cycle) : 'läuft'}</span></li>`), 6, 'Weitere Perioden')}</div>` : ''}`);
}
const weeks = (n) => (n === 1 ? 'aus 1 Woche' : `aus ${n} Wochen`);
const join = (...a) => a.filter(Boolean).map(esc).join(', ');
const eventLi = (x) => `<li>${dlink(x.date)}<span class="t"><strong>${esc(x.who || 'Ohne Titel')}</strong>${x.place ? `<em>${esc(x.place)}</em>` : ''}${x.with ? `<em>mit ${esc(x.with)}</em>` : ''}${x.note ? `<span class="en">${esc(x.note)}</span>` : ''}</span></li>`;
const todoCard = (s, yr) => {
  const l = s.todos, open = l.filter((x) => !x.done), days = new Set(l.map((x) => x.date)).size;
  return card('To-do', l.length ? `<div class="nums">${num('Erledigt', l.length - open.length, `von ${l.length === 1 ? '1 Aufgabe' : l.length + ' Aufgaben'}`)}${num('Noch offen', open.length, on(days))}</div>${!yr && open.length ? `<div class="ch"><h3>Noch offen</h3>${more(open.map((x) => `<li>${dlink(x.date)}<span class="t">${esc(x.who)}</span></li>`), 6, 'Weitere')}</div>` : ''}` : none());
};
const eventCard = (s) => card('Besondere Tage', s.events.length ? `<div class="nums">${num(s.events.length === 1 ? 'Fest oder Event' : 'Feste und Events', s.events.length, '')}</div><div class="ch">${more(s.events.map(eventLi), 12, 'Weitere')}</div>` : none());
/** Essen: wo gegessen wurde, was es wie oft gab und im Monat eingeklappt alle Tage */
const mealMoney = (c) => (c.n ? `<div class="ch"><h3>Das hat es gekostet</h3><div class="nums">${c.by.map((x) => num(x.name, x.sum === null ? null : C.euro(x.sum), on(x.n))).join('')}${num('Zusammen', C.euro(c.sum), on(c.n))}</div>${c.places.length ? `<h3 style="margin-top:14px">Wo am meisten</h3>${hbars(c.places.slice(0, 5).map((x) => ({ ...x, txt: C.euro(x.count) })), c.places[0].count)}` : ''}</div>` : '');
const mealCard = ({ meal: m }, vs, days, chart = '') => {
  if (!m.n) return card('Essen', none());
  const top = m.top.map((t) => ({ name: t.text, count: t.count, txt: `${t.count}×` })), max = Math.max(...m.how.map((h) => h.count));
  return card('Essen', (m.howN ? vs || `<div class="ch" style="margin-top:0"><h3>Wo du gegessen hast</h3>${hbars(m.how.map((h) => ({ ...h, txt: `${h.count}×` })), max)}<p class="msg">${on(m.howN)}</p></div>` : '')
    + (top.length ? `<div class="ch"><h3>Das gab es am häufigsten</h3>${hbars(top.slice(0, 5), top[0].count)}${top.length > 5 ? `<details><summary>Weitere Gerichte (${top.length - 5})</summary>${hbars(top.slice(5), top[0].count)}</details>` : ''}<p class="msg">${on(m.textN)}</p></div>` : '')
    + mealMoney(m.cost) + chart
    + (days ? `<details><summary>Alle Essen ansehen (${m.list.length})</summary><ul class="l mini">${m.list.map((x) => { const t = x.who || x.how || 'Rezept', sub = [t !== x.how && x.how, x.place, x.cents !== null && C.euro(x.cents)].filter(Boolean).join(', '); return `<li>${dlink(x.date)}<span class="t">${esc(t)}${sub ? `<em>${esc(sub)}</em>` : ''}</span></li>`; }).join('')}</ul></details>` : ''));
};
const sportCard = (s) => watchCard('Bewegung', s.sport, 'Zeit gesamt', C.dur, C.dur, ['Tage mit Bewegung', 'Das hast du gemacht', 'Weitere']);
const dayBars = (l, n = 8) => hbars(l.slice(0, n).map((x) => ({ ...x, txt: daysTxt(x.count) })), l[0].count);
const friendCard = ({ friends: f }, yr) => card('Freunde', `<div class="nums">${num('Tage mit Freunden', f.days, on(f.n))}</div>` + (f.who.length ? `<div class="ch"><h3>Mit wem am meisten</h3>${dayBars(f.who)}</div>` : '') + (f.acts.length ? `<div class="ch"><h3>Das habt ihr gemacht</h3>${dayBars(f.acts)}</div>` : '') + (!yr && f.list.length ? `<div class="ch"><h3>Eure Treffen</h3>${more(f.list.map((x) => `<li>${dlink(x.date)}<span class="t">${esc(x.what || 'Treffen')}${x.with ? `<em>mit ${esc(x.with)}</em>` : ''}</span></li>`), 6, 'Weitere')}</div>` : ''));
const spendBy = ({ spend: o }) => { const l = o.by.filter((x) => x.total); return l.length ? `<div class="ch"><h3>Wofür</h3>${hbars(l.slice(0, 10).map((x) => ({ name: x.name, count: x.total, txt: C.euro(x.total) })), l[0].total)}</div>` : ''; };
const daySum = (e) => { const o = C.spendOf(e); return (o.has ? o.list.reduce((a, x) => a + (x.cents || 0), 0) : 0) || null; };
const favLi = (e) => `<li>${dlink(e.date)}<span class="t">${C.WEEK[e.favday] ?? 'Ohne Tag'}${e.favwhy ? `<em>${esc(e.favwhy)}</em>` : ''}</span></li>`;
const songLi = ({ date, song: s }) => `<li>${dlink(date)}<span class="t">${esc(s.title || 'Ohne Titel')}${s.artist || s.year ? `<em>${join(s.artist, s.year)}</em>` : ''}</span></li>`;
const quoteLi = ({ date, quote: q }) => `<li>${dlink(date)}<span class="t">${q.text ? `„${esc(q.text)}“` : ''}<em>${join(q.who, q.podcast, q.title, q.minute && `Minute ${q.minute}`)}</em></span></li>`;
const videoLi = ({ date, video: v }) => `<li>${dlink(date)}<span class="t">${esc(v.title || 'Ohne Titel')}${v.channel ? `<em>${esc(v.channel)}</em>` : ''}${v.link ? `<em class="rz">${linked(v.link)}</em>` : ''}</span></li>`;
const streamLi = ({ date, stream: s }) => `<li>${dlink(date)}<span class="t">${esc(s.who || s.topic || 'Twitch')}${s.who && s.topic ? `<em>${esc(s.topic)}</em>` : ''}${s.moment ? (s.who && s.topic ? '' : '\n') + linked(s.moment) : ''}</span></li>`;
/** Wochenrückblick; Video und Twitch-Moment erscheinen im Jahr nur mit Einträgen. */
const weekly = (s, yr, empty = (t) => (yr ? '' : card(t, none()))) => ({
  tops: (s.tops.some((t) => !isOff(t.id)) ? card('Am meisten gehört', s.tops.filter((t) => !isOff(t.id)).map((t) => `<div class="ch"><h3>${t.name}</h3>${hbars(t.list.slice(0, yr ? 5 : 3), t.list[0].count)}<p class="msg">${weeks(t.n)}</p></div>`).join('')) : ''),
  song: (s.songs.length ? card('Songs der Woche', more(s.songs.map(songLi), 12, 'Weitere Songs')) : card('Songs der Woche', none())),
  favday: (s.fav.list.length ? card('Lieblingstage', (yr && s.fav.n ? hbars(s.fav.by, Math.max(...s.fav.by.map((b) => b.count))) + `<p class="msg">${weeks(s.fav.n)}</p>` : '')
    + (yr ? (s.fav.list.some((e) => e.favwhy) ? `<div class="ch"><h3>Darum waren sie so schön</h3>${more(s.fav.list.filter((e) => e.favwhy).map(favLi), 8, 'Weitere')}</div>` : '') : `${more(s.fav.list.map(favLi), 3, 'Weitere')}<p class="msg">${weeks(s.fav.n)}</p>`)) : card('Lieblingstage', none())),
  quote: (s.quotes.length ? card('Podcast-Zitate', more(s.quotes.map(quoteLi), 8, 'Weitere Zitate')) : card('Podcast-Zitate', none())),
  video: (s.videos.length ? card('YouTube-Videos der Woche', more(s.videos.map(videoLi), 8, 'Weitere Videos')) : empty('YouTube-Videos der Woche')),
  stream: (s.streams.length ? card('Twitch-Momente der Woche', more(s.streams.map(streamLi), 8, 'Weitere Momente')) : empty('Twitch-Momente der Woche')),
});
/** Karten der Übersicht in der eigenen Reihenfolge, ausgeblendete fehlen. */
const tint = (id, html) => (html && C.PASTEL[id] ? `<div style="display:contents;--pc:${C.PASTEL[id]}">${html}</div>` : html || '');
const stack = (cards) => {
  const all = shown(TRACKERS), h = all.filter((t) => HIDS.includes(t.id)).sort((a, b) => HIDS.indexOf(a.id) - HIDS.indexOf(b.id)), first = all.find((t) => h.includes(t));
  return all.flatMap((t) => (!h.includes(t) ? [t] : t === first ? [...(h.length > 1 ? [{ id: 'health' }] : []), ...h] : [])).map((t) => tint(t.id, cards[t.id])).join('') + lower(cards);
};
const lower = (cards) => tint('tops', cards.tops) + shown(WEEKLY).map((t) => tint(t.id, cards[t.id])).join('');

function month(m) {
  const list = monthEntries(m), s = C.stats(list), ks = C.DAYS.filter((k) => C.monthOf(k) === m), cmp = compare && m > 1;
  const N = numbers(s, cmp && C.stats(monthEntries(m - 1)), C.MONTHS[m - 2]), ax = (i) => ([1, 8, 15, 22, 29].includes(i + 1) ? i + 1 + '.' : '');
  const pics = photoList((p) => isFamily(p) && C.monthOf(p.date) === m);
  const temps = ks.map((k, x) => ({ k, x, w: entries.get(k)?.weather })).filter((o) => o.w && o.w.temp !== null).map((o) => ({ x: o.x, v: o.w.temp, tip: `${C.fmtDay(o.k)}: ${deg(o.w.temp)}` }));
  const vs = m > 1 ? `<div class="card" style="padding-block:8px"><button class="tog" role="switch" aria-checked="${compare}" data-act="compare">Mit ${C.MONTHS[m - 2]} vergleichen<i></i></button></div>` : '';
  const cards = {
    mood: `<div class="card"><section><h2>Stimmung</h2><div class="pix">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<span>${d}</span>`).join('')}${'<span></span>'.repeat((C.weekday(ks[0]) + 6) % 7)}${ks.map((k, i) => cell(k, i + 1)).join('')}</div>${legend(s.mood.top)}<p class="msg">${on(s.mood.n)}</p></section></div>` + vs,
    rating: card('Tagesbewertung', N.rating + (s.rating.n ? daily('Bewertung je Tag', ks, ax, (e) => e.rating, String, 'var(--pc)') : '')),
    sleep: card('Mein Schlaf', N.sleep + (s.sleep.durN ? daily('Dauer je Tag', ks, ax, (e) => C.minutes(e.sleep), C.dur, 'var(--pc)') : '')),
    poop: card('Kacki', N.poop),
    health: healthMonth(s, ks), sick: sickCard(s),
    head: card('Kopfschmerzen', N.head),
    cycle: cycleMonth(m, ks, list),
    water: card('Trinken', N.water + (s.water.n ? daily('Menge je Tag', ks, ax, (e) => e.water, C.liter, 'var(--pc)') : '')),
    meal: mealCard(s, cmp && N.meal, true) + (s.recipes.length ? card('Rezepte', more(s.recipes.map(recipe), 3, 'Weitere Rezepte')) : ''),
    nap: card('Mittagsschläfchen', N.nap + (s.nap.n ? columns('Dauer je Tag', ks.map((k, i) => { const e = entries.get(k), v = e ? C.napMin(e) : null; return { ax: ax(i), tip: `${C.fmtDay(k)}: ${v ? C.dur(v) : e?.nap.none ? 'kein Mittagsschlaf' : 'nicht erfasst'}`, parts: v ? [{ v, color: 'var(--pc)' }] : [] }; }), true) : '')),
    selfcare: card('Me Time', careList(s)),
    family: card('Lieblingsmomente', highlights(s.family, 'family')),
    weather: card('Wetter', N.weather + line('Temperatur im Verlauf', temps, ks.length, ['1.', ks.length + '.'])),
    yt: ytCard(s), tw: twCard(s), ...mediaCards(s), friends: friendCard(s), spend: card('Ausgaben', N.spend + spendBy(s) + (s.spend.sum ? daily('Ausgaben je Tag', ks, ax, daySum, C.euro, 'var(--pc)') : '')), stress: card('Stresslevel', N.stress + (s.stress.n ? daily('Stress je Tag', ks, ax, (e) => e.stress, String, 'var(--pc)') : '')),
    event: eventCard(s), todo: todoCard(s), sport: sportCard(s), craft: craftCard(s, list, ks[ks.length - 1]), ...weekly(s),
  };
  return `<header class="bar">${nav(m > 1 && 'monat-' + (m - 1), 'left', 'Vorheriger Monat')}<div><h1>${C.MONTHS[m - 1]}</h1><span class="soft">${s.n ? (s.n === 1 ? '1 erfasster Tag' : s.n + ' erfasste Tage') : '2027'}</span></div>${nav(m < 12 && 'monat-' + (m + 1), 'right', 'Nächster Monat')}</header>${bdayMonth(m)}${isOff('mood') ? vs : ''}${stack(cards)}${weekCard((p) => C.monthOf(p.date) === m)}${card('Fotocollage', pics.length ? mosaic(pics) : none('Noch keine Fotos.'))}`;
}
/** Markierte Fotos; ohne Markierung eine gleichmäßige Auswahl über das Jahr. */
export function pickPhotos(max = 24) { const all = photoList(isFamily), st = all.filter((p) => p.star); if (st.length) return st; return all.length <= max ? all : Array.from({ length: max }, (_, i) => all[Math.floor((i * all.length) / max)]); }
function year() {
  const s = C.stats(past()), N = numbers(s), ms = C.MONTHS.map((n, i) => ({ n, s: C.stats(monthEntries(i + 1)) })), ini = C.MONTHS.map((n) => n[0]), pics = pickPhotos();
  const cards = {
    mood: `<div class="card"><section><h2>365 Tage Stimmung</h2><div class="y365"><span></span>${ini.map((i) => `<span>${i}</span>`).join('')}${Array.from({ length: 31 }, (_, d) => `<span>${d + 1}</span>` + Array.from({ length: 12 }, (_, m) => (d < C.daysIn(m + 1) ? cell(C.key(m + 1, d + 1), '') : '<span></span>')).join('')).join('')}</div>${legend(s.mood.top)}<p class="msg">${on(s.mood.n)}</p></section></div>` + card('Häufigste Stimmungen', s.mood.n ? hbars(s.mood.top, s.mood.top[0].count) + columns('Stimmung im Jahresverlauf', ms.map((o, i) => ({ ax: ini[i], lab: '', tip: `${o.n}: ${o.s.mood.top.map((m) => `${m.name} ${m.count}`).join(', ') || 'nicht erfasst'}`, parts: C.MOODS.map((m) => ({ v: o.s.mood.top.find((x) => x.id === m.id)?.count || 0, color: m.color })).filter((p) => p.v) }))) + `<p class="msg">${on(s.mood.n)}</p>` : none()),
    rating: card('Tagesbewertung', N.rating + (s.rating.n ? columns('Ø Bewertung je Monat', ms.map((o, i) => ({ ax: ini[i], lab: o.s.rating.avg === null ? '' : C.de(o.s.rating.avg), tip: `${o.n}: ${o.s.rating.avg === null ? 'nicht erfasst' : `${C.de(o.s.rating.avg)} (${on(o.s.rating.n)})`}`, parts: o.s.rating.avg === null ? [] : [{ v: o.s.rating.avg, color: 'var(--pc)' }] }))) : '')),
    sleep: card('Mein Schlaf', N.sleep + (s.sleep.durN ? columns('Ø Dauer je Monat in Stunden', ms.map((o, i) => ({ ax: ini[i], lab: o.s.sleep.dur ? C.de(o.s.sleep.dur / 60) : '', tip: `${o.n}: ${o.s.sleep.dur ? `${C.dur(o.s.sleep.dur)} (${on(o.s.sleep.durN)})` : 'nicht erfasst'}`, parts: o.s.sleep.dur ? [{ v: o.s.sleep.dur, color: 'var(--pc)' }] : [] }))) : '')),
    health: healthYear(s, ms, ini), sick: sickCard(s, true),
    head: card('Kopfschmerzen', N.head + (s.head.n ? columns('Kopfschmerztage je Monat', ms.map((o, i) => ({ ax: ini[i], lab: o.s.head.days ?? '', tip: `${o.n}: ${o.s.head.days === null ? 'nicht erfasst' : `${o.s.head.days} ${on(o.s.head.n)}`}`, parts: o.s.head.days ? [{ v: o.s.head.days, color: 'var(--pc)' }] : [] }))) : '')),
    poop: card('Kacki', N.poop),
    cycle: cycleYear(),
    water: card('Trinken', N.water + (s.water.sum ? columns('Ø Liter am Tag je Monat', ms.map((o, i) => ({ ax: ini[i], lab: o.s.water.avg === null ? '' : C.de(o.s.water.avg / 1000), tip: `${o.n}: ${o.s.water.avg === null ? 'nicht erfasst' : `${C.liter(o.s.water.avg)} (${on(o.s.water.n)})`}`, parts: o.s.water.avg ? [{ v: o.s.water.avg, color: 'var(--pc)' }] : [] }))) : '')),
    selfcare: card('Me Time', careList(s)),
    family: card('Lieblingsmomente', highlights(s.family, 'family')),
    meal: mealCard(s, null, false, s.meal.cost.sum ? columns('Lieferessen und Ausgehen je Monat in Euro', ms.map((o, i) => { const c = o.s.meal.cost; return { ax: ini[i], lab: c.sum ? C.de(c.sum / 100, 0) : '', tip: `${o.n}: ${c.sum === null ? 'nicht erfasst' : `${C.euro(c.sum)} (${on(c.n)})`}`, parts: c.sum ? [{ v: c.sum, color: 'var(--pc)' }] : [] }; })) : '') + (s.recipes.length ? card('Meine Rezepte', more(s.recipes.map(recipe), 15, 'Weitere Rezepte')) : ''),
    weather: card('Wetter', N.weather + line('Ø Temperatur je Monat', ms.map((o, x) => ({ x, v: o.s.weather.avg, tip: `${o.n}: ${deg(o.s.weather.avg)} (${on(o.s.weather.n)})` })).filter((p) => p.v !== null), 12, ini)),
    nap: card('Mittagsschläfchen', N.nap + (s.nap.slept ? columns('Ø Dauer je Monat in Minuten', ms.map((o, i) => ({ ax: ini[i], lab: o.s.nap.avg ? Math.round(o.s.nap.avg) : '', tip: `${o.n}: ${o.s.nap.avg ? `${C.dur(o.s.nap.avg)} (${on(o.s.nap.slept)})` : 'nicht erfasst'}`, parts: o.s.nap.avg ? [{ v: o.s.nap.avg, color: 'var(--pc)' }] : [] }))) : '')),
    yt: ytCard(s), tw: twCard(s), ...mediaCards(s, true), friends: friendCard(s, true), spend: card('Ausgaben', N.spend + spendBy(s) + (s.spend.sum ? columns('Ausgaben je Monat in Euro', ms.map((o, i) => ({ ax: ini[i], lab: o.s.spend.sum ? C.de(o.s.spend.sum / 100, 0) : '', tip: `${o.n}: ${o.s.spend.sum === null ? 'nicht erfasst' : `${C.euro(o.s.spend.sum)} (${on(o.s.spend.sumN)})`}`, parts: o.s.spend.sum ? [{ v: o.s.spend.sum, color: 'var(--pc)' }] : [] }))) : '')),
    stress: card('Stresslevel', N.stress + (s.stress.n ? columns('Ø Stress je Monat', ms.map((o, i) => ({ ax: ini[i], lab: o.s.stress.avg === null ? '' : C.de(o.s.stress.avg), tip: `${o.n}: ${o.s.stress.avg === null ? 'nicht erfasst' : `${C.de(o.s.stress.avg)} (${on(o.s.stress.n)})`}`, parts: o.s.stress.avg === null ? [] : [{ v: o.s.stress.avg, color: 'var(--pc)' }] }))) : '')),
    event: eventCard(s), todo: todoCard(s, true), sport: sportCard(s), craft: craftCard(s, past(), C.latest()), ...weekly(s, true),
  };
  return `<header class="hero" style="padding-bottom:26px"><h1>Mein 2027</h1>${yearHeart()}<p>${s.n ? `${s.n} von 365 Tagen festgehalten` : 'Dein Erinnerungsbuch füllt sich mit jedem Tag'}</p><button class="go" data-act="pdf">Als PDF sichern</button></header>${stack(cards)}${weekCard()}${card('Fotocollage', pics.length ? mosaic(pics) + `<a class="link" href="#collage">Alle Fotos ansehen${icon('right')}</a>` : none('Noch keine Fotos.'))}`;
}
function collage() {
  const all = photoList(isFamily), t = C.today();
  return `<header class="bar" style="grid-template-columns:1fr auto;text-align:left"><div><h1>Fotocollage</h1><span class="soft">${all.length ? (all.length === 1 ? '1 Foto' : all.length + ' Fotos') : ''}</span></div><button data-act="add" data-date="${t}" aria-label="Foto für heute hinzufügen">${icon('plus')}</button></header>` +
  (all.length ? C.MONTHS.map((n, i) => { const l = all.filter((p) => C.monthOf(p.date) === i + 1); return l.length ? `<section class="blk"><h2>${n}</h2>${mosaic(l)}</section>` : ''; }).join('') : `<div class="card" style="padding:44px 24px;text-align:center"><p style="margin-bottom:18px">Hier wächst deine Collage. Fotos gehören immer zu einem Tag.</p><button class="go" data-act="add" data-date="${t}">Erstes Foto hinzufügen</button></div>`);
}
/** Tracker ein- und ausblenden und sortieren. */
function trackerList() {
  const row = (t, i, l) => { const on = !isOff(t.id); return `<li data-id="${t.id}" class="${on ? '' : 'off'}"><span class="grip" aria-hidden="true">${icon('grip')}</span><span class="n">${esc(t.name)}${isNew(t.id) ? '<em class="neu">Neu</em>' : ''}</span><button data-move="${t.id}:-1" aria-label="${esc(t.name)} nach oben" ${i ? '' : 'disabled'}>${icon('up')}</button><button data-move="${t.id}:1" aria-label="${esc(t.name)} nach unten" ${i < l.length - 1 ? '' : 'disabled'}>${icon('down')}</button><button class="tog" role="switch" aria-checked="${on}" data-show="${t.id}" aria-label="${esc(t.name)} anzeigen"><i></i></button></li>`; };
  return `<header class="bar">${nav(listBack, 'left', 'Zurück')}<h1>Tracker anpassen</h1><i></i></header>
  ${[['Jeden Tag', TRACKERS], ['Sonntags', WEEKLY]].map(([h, l]) => card(h, `<ul class="sort">${arranged(l).map(row).join('')}</ul>`)).join('')}
  <p class="soft" style="margin:0 4px 6px">Ausgeschaltete Tracker sind nur versteckt. Deine Einträge bleiben gespeichert und sind beim Einschalten wieder da.</p>${settings.order || settings.off?.length ? '<button class="link" style="margin-left:4px" data-act="resetlist">Auf Anfang zurücksetzen</button>' : ''}`;
}
let listBack = 'mehr', mediaBack = 'mehr';
/** Welche Medien man haben möchte; derselbe Schalter wie unter „Tracker anpassen“. */
const mediaPick = () => `<header class="bar">${nav(mediaBack, 'left', 'Zurück')}<h1>Medien auswählen</h1><i></i></header><p class="soft" style="margin:0 4px 14px">Schalte ein, was du nutzt. Der Rest verschwindet aus dem Medien-Feld und den Übersichten.</p>${[['Jeden Tag', TRACKERS], ['Nur sonntags', WEEKLY]].map(([h, l]) => card(h, arranged(l).filter((t) => MEDIA.includes(t.id)).map((t) => `<button class="tog" role="switch" aria-checked="${!isOff(t.id)}" data-show="${t.id}">${esc(t.name)}<i></i></button>`).join(''))).join('')}<p class="soft" style="margin:0 4px 6px">Deine Einträge bleiben gespeichert, auch wenn du etwas ausschaltest.</p>`;
const allOrder = () => [...arranged(TRACKERS), ...arranged(WEEKLY)].map((t) => t.id);
function redrawList(focus) { const y = scrollY; saveSettings(); route(); scrollTo(0, y); const f = focus && $(focus); if (f && !f.disabled) f.focus({ preventScroll: true }); }
/** Kein Zoomen mit zwei Fingern: Safari beachtet die Angabe im viewport nicht immer. */
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (ev) => ev.preventDefault(), { passive: false });
/** Ziehen am Griff: Die gezogene Zeile bleibt im Dokument, nur ihre Nachbarn wechseln die Seite, sonst bricht iOS die Berührung ab. */
let drag = null;
document.addEventListener('pointerdown', (ev) => {
  const g = ev.target.closest?.('.grip'); if (!g) return; ev.preventDefault();
  const row = g.closest('li'); row.classList.add('drag'); drag = { row, y: ev.clientY, t: setInterval(() => { const v = drag.y < 110 ? -9 : drag.y > innerHeight - 140 ? 9 : 0; if (v) { scrollBy(0, v); dragTo(); } }, 16) };
});
function dragTo() {
  const mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }, { row } = drag;
  while (row.previousElementSibling && drag.y < mid(row.previousElementSibling)) row.after(row.previousElementSibling);
  while (row.nextElementSibling && drag.y > mid(row.nextElementSibling)) row.before(row.nextElementSibling);
}
document.addEventListener('pointermove', (ev) => { if (drag) { drag.y = ev.clientY; dragTo(); } });
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { if (!drag) return; clearInterval(drag.t); drag = null; settings.order = $$('.sort li').map((l) => l.dataset.id); redrawList(); });
function more_() {
  const th = settings.theme || 'auto';
  return `<header class="bar">${nav('start', 'left', 'Zur Startseite')}<h1>Einstellungen</h1><i></i></header><div class="card">
  <section><h2>Tracker</h2><p class="soft">Wähle aus, welche du sehen möchtest, und sortiere sie, wie du magst.</p><a class="link" href="#liste">Tracker anpassen${icon('right')}</a></section>
  <section><h2>Medien</h2><p class="soft">YouTube, Twitch, Serien und mehr: Wähle aus, was im Check-in stehen soll.</p><a class="link" href="#medien">Medien auswählen${icon('right')}</a></section>
  <section><h2>Geburtstage</h2><p class="soft">Trag sie einmal ein, dann tauchen sie am richtigen Tag im Check-in auf.</p><a class="link" href="#geburtstage">Geburtstage eintragen${icon('right')}</a></section>
  <section><h2>Tägliche Erinnerung</h2><p class="soft" style="margin-bottom:12px">Trägt bis 31. Dezember jeden Tag einen Termin mit Hinweis in deinen Kalender ein.</p><div class="row"><input type="time" id="remind" value="${esc(settings.remind || '20:30')}" aria-label="Uhrzeit"><button class="go" data-act="ics">In den Kalender</button></div><p class="msg">Zum Ändern den alten Termin im Kalender löschen und neu eintragen.</p></section>
  ${isOff('cycle') ? '' : `<section id="zyk"><h2>Zyklus</h2><p class="soft">Damit die Vorhersage gleich losgehen kann. Später rechnet die App mit deinen eigenen Einträgen.</p><label class="f" for="cstart">Beginn der letzten Periode</label><input class="txt" type="date" id="cstart" min="2026-10-01" max="${C.today()}" value="${esc(settings.cycleStart || '')}"><label class="f" for="clen">Ungefähre Zykluslänge in Tagen</label><input class="txt" id="clen" inputmode="numeric" maxlength="2" autocomplete="off" value="${settings.cycleLen || ''}">${NOTICE}</section>`}
  <section><h2>Sicherung</h2><p class="soft" style="margin-bottom:12px">Alle Daten und Fotos in einer Datei. ${settings.backup ? `Zuletzt am ${new Date(settings.backup).toLocaleDateString('de-DE')}.` : 'Noch keine Sicherung erstellt.'}</p><div class="row"><button class="go" data-act="backup">Sichern</button><button class="go alt" data-act="restore">Wiederherstellen</button></div><p class="msg">Wird die App vom Home-Bildschirm gelöscht, sind auch die Daten weg. Sichere regelmäßig.</p></section>
  <section><h2>Farbe</h2><div class="cols12" role="radiogroup" aria-label="Farbe">${COLORS.map((c) => `<button role="radio" aria-checked="${colorOf(settings.color) === c}" data-color="${c.id}"><i style="background:${c.light.plum};--c:${c.light.btn === c.light.plum ? c.light.plum2 : c.light.btn}"></i>${c.name}</button>`).join('')}</div></section>
  <section><h2>Darstellung</h2><div class="seg" role="radiogroup" aria-label="Darstellung">${[['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) => `<button role="radio" aria-checked="${th === v}" data-theme-set="${v}">${l}</button>`).join('')}</div></section>
  <section><h2>Version</h2><p class="soft" id="ver">–</p><button class="link" data-act="news">Was ist neu?</button></section></div>`;
}

/* ---------- Navigation ---------- */
const PAGES = [['start', 'home', 'Start'], ['tag', 'edit', 'Check-in'], ['monat', 'cal', 'Monat'], ['jahr', 'year', 'Jahr'], ['collage', 'photo', 'Collage']];
let last = '';
function route() {
  const h = location.hash.slice(1), t = C.today(); let m, html, cur = 'start';
  const okDay = (d) => C.isDay(d) && d <= C.latest();
  if ((m = h.match(/^tag-(\d{4}-\d\d-\d\d)$/)) && okDay(m[1])) { html = checkin(m[1]); cur = 'tag'; }
  else if ((m = h.match(/^tracker-([a-z]+)-(\d{4}-\d\d-\d\d)$/)) && okDay(m[2]) && trackersOn(m[2]).some((x) => x.id === m[1] || GROUPS.some((g) => g[0] === m[1] && g[2].includes(x.id)))) { html = tracker(m[1], m[2]); cur = 'tag'; }
  else {
    const was = dirty ? save(true) : null; draft = null; carry();
    if (updated) { updated = false; Promise.resolve(was).then(() => location.reload()); return; }
    if ((m = h.match(/^monat-(\d+)$/)) && m[1] >= 1 && m[1] <= 12) { html = month(+m[1]); cur = 'monat'; }
    else if (h === 'jahr') { html = year(); cur = 'jahr'; } else if (h === 'collage') { html = collage(); cur = 'collage'; } else if (h === 'mehr') html = more_(); else if (h === 'liste') { if (last !== h) listBack = last === 'mehr' ? 'mehr' : 'start'; html = trackerList(); } else if (h === 'medien') { if (last !== h) mediaBack = last === 'mehr' || /^(tag|tracker)-/.test(last) ? last : 'start'; html = mediaPick(); } else if (h === 'geburtstage') { if (last !== h) bdayBack = last === 'mehr' ? 'mehr' : 'start'; html = birthdays(); } else html = home();
  }
  $('#view').innerHTML = html; fit(); cuts();
  $('#nav').innerHTML = PAGES.map(([id, ic, l]) => `<a href="#${id === 'tag' ? 'tag-' + t : id === 'monat' ? 'monat-' + C.monthOf(t) : id}" ${cur === id ? 'aria-current="page"' : ''}>${icon(ic)}${l}</a>`).join('');
  if ($('#ver') && self.caches) caches.keys().then((k) => { const v = k.map((n) => +n.match(/^tracker-2027-v(\d+)$/)?.[1]).filter(Boolean); if (v.length && $('#ver')) $('#ver').textContent = Math.max(...v); }).catch(() => {});
  if (last !== h) { scrollTo(0, 0); $('#view').focus({ preventScroll: true }); } last = h;
}
addEventListener('hashchange', route);
const go = (h) => { location.hash = h; };

/* ---------- Eingaben ---------- */
const at = (p) => p.split('.').reduce((o, k) => o[k], draft);
const put = (p, v) => { const a = p.split('.'), l = a.pop(); a.reduce((o, k) => o[k], draft)[l] = v; dirty = true; };
const STEP = { water: 250 };
const MAX = { poop: 10, water: 9999, 'sleep.h': 24, 'sleep.m': 59, 'head.h': 24, 'head.m': 59, 'nap.list.h': 5, 'nap.list.m': 59, 'yt.list.n': 99, 'tw.list.h': 24, 'tw.list.m': 59, 'series.list.n': 99, 'audio.list.h': 24, 'audio.list.m': 59, 'sport.list.h': 24, 'sport.list.m': 59, 'craft.list.n': 999 };
const maxOf = (id) => MAX[id.replace(/\.\d+/, '')];
function showNum(id) { const v = at(id), n = $(`[id="n-${id}"]`); if (!n) return; if (n.tagName === 'INPUT') n.value = v ?? ''; else n.textContent = v ?? '–'; if (id.startsWith('craft.')) showProg(); if (id.startsWith('nap.')) { const any = draft.nap.list.some(hasData); $('#nap-no').hidden = any; $('#nap-more').hidden = !any; } }
/** Minus bei 0 macht das Feld wieder leer (–), denn leer ist nicht dasselbe wie 0. */
function step(id, d) { const v = at(id), by = STEP[id] || 1; d *= by;
  // Minuten laufen über: 59 + 1 ergibt die nächste Stunde, 0 − 1 die vorige.
  if (id.endsWith('.m') && v !== null && (v + d > 59 || (v + d < 0 && at(id.slice(0, -1) + 'h') > 0))) { const hk = id.slice(0, -1) + 'h', h = (at(hk) ?? 0) + d; if (h > maxOf(hk)) return; put(hk, h); put(id, d > 0 ? 0 : 59); showNum(hk); return showNum(id); }
  put(id, v === null ? (d < 0 ? 0 : by) : v === 0 && d < 0 ? null : Math.min(maxOf(id), Math.max(0, v + d))); showNum(id); }
/** Gedrückthalten endet bei 0, damit das Feld nicht zwischen 0 und leer springt. */
const atFloor = (id, d) => d < 0 && !at(id) && !(id.endsWith('.m') && at(id) === 0 && at(id.slice(0, -1) + 'h') > 0);
let holdT, held = false;
document.addEventListener('pointerdown', (ev) => {
  const b = ev.target.closest('[data-step]'); held = false; if (!b) return;
  holdT = setTimeout(function rep() { if (atFloor(b.dataset.step, +b.dataset.d)) return; held = true; step(b.dataset.step, +b.dataset.d); holdT = setTimeout(rep, 90); }, 450);
});
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => clearTimeout(holdT));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-step]')) e.preventDefault(); });

document.addEventListener('input', (ev) => {
  const e = ev.target, d = e.dataset;
  if (d.bd) return setBday(e);
  if (!draft) return;
  if (d.pj) return setProj(e);
  if (d.text) { put(d.text, e.value); if (d.text.startsWith('craft.')) $('.pbox', e.closest('.ent')).hidden = !e.value.trim(); fit(e.parentElement); if (PICK[d.text.split('.')[0]]) $$('.mv button', e.closest('.ent')).forEach((x) => x.dataset.moveIt && x.setAttribute('aria-checked', 'false')); }
  else if (d.eur) { put(d.eur, C.cents(e.value)); showFood(); }
  else if (d.num) { const s = e.value.replace(/\D/g, ''); put(d.num, s === '' ? null : Math.min(+d.max, +s)); showNum(d.num); }
  else if (e.id === 't-temp') setTemp(e.value);
  else if (e.id === 't-desc') { draft.weather.desc = e.value; draft.weather.descManual = true; dirty = true; }
});
function setTemp(text) {
  tempText = text; const v = C.parseTemp(text); draft.weather.temp = v; draft.weather.tempManual = true; dirty = true;
  $('.grow').dataset.v = text || '–';
  const m = $('#wmsg'), bad = text.trim() && v === null && !/^[-−–]$/.test(text.trim());
  m.textContent = bad ? 'Bitte eine Zahl eingeben, zum Beispiel −3,5.' : ''; m.classList.toggle('bad', !!bad);
}
/** Enter in einer Aufgabe: gleich die nächste schreiben */
document.addEventListener('keydown', (ev) => {
  const pj = ev.target.dataset?.pj; if (ev.key === 'Enter' && pj?.includes(':todo:')) { ev.preventDefault(); if (ev.target.value.trim()) projClick({ padd: pj.split(':')[0] }); return; }
  const k = ev.target.dataset?.text; if (ev.key !== 'Enter' || ev.isComposing || !k?.startsWith('todo.') || !draft) return;
  ev.preventDefault(); const l = draft.todo.list, i = +k.split('.')[2]; if (!l[i].who.trim()) return;
  if (!l[i + 1] || l[i + 1].who) { l.splice(i + 1, 0, blank('todo')); dirty = true; redraw('todo'); }
  $(`[id="t-todo.list.${i + 1}.who"]`).focus();
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.eur && draft) { const e = ev.target, v = C.cents(e.value); if (v === null && e.value.trim()) toast('Bitte einen Betrag wie 12,50 eingeben'); e.value = v === null ? '' : C.euro(v).replace(' €', ''); return; }
  const e = ev.target;
  if (e.id === 'jump' && C.isDay(e.value) && e.value <= C.latest()) { const px = e.dataset.prefix, d = isWeekly(px.split('-')[1]) ? C.sundayFor(e.value, C.latest()) : e.value; if (d) go(px + d); }
  if (e.id === 'cstart') { if (e.value && (e.value < '2026-10-01' || e.value > C.today())) { e.value = settings.cycleStart || ''; return toast('Bitte ein Datum bis heute wählen'); } settings.cycleStart = e.value || null; saveSettings(); toast('Gemerkt'); }
  if (e.id === 'clen') { const n = +e.value; if (e.value.trim() && !(Number.isInteger(n) && n >= 15 && n <= 60)) { e.value = settings.cycleLen || ''; return toast('Bitte eine Zahl von 15 bis 60 eingeben'); } settings.cycleLen = n || null; saveSettings(); toast('Gemerkt'); }
  if (e.id === 'remind') { settings.remind = e.value; saveSettings(); }
  if (e.id === 'pick') { addPhotos([...e.files]); e.value = ''; }
  if (e.id === 'restore') { const f = e.files[0]; e.value = ''; if (f) restore(f); }
});
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button'); if (!b || b.closest('dialog')) return; const d = b.dataset;
  if (d.go) return go(d.go);
  if (d.photo) return view(d.photo);
  if (d.tip) { $$('.on', b.parentElement).forEach((x) => x.classList.remove('on')); b.classList.add('on'); $('.read', b.closest('.ch')).textContent = d.tip; return; }
  if (d.party) { const [id, v] = d.party.split(':'), x = settings.birthdays.find((q) => q.id === id), on = v === '1'; x.party = x.party === on ? null : on; if (!x.party) x.time = ''; saveSettings(); $(`[data-plan="${id}"]`).innerHTML = plan(x); return; }
  if (d.delbday) { const x = settings.birthdays.find((q) => q.id === d.delbday); if (!await ask('Geburtstag löschen?', `${x.name} wird aus der Liste entfernt.`, 'Löschen')) return; settings.birthdays = settings.birthdays.filter((q) => q !== x); saveSettings(); return route(); }
  if (d.color) { const y = scrollY; settings.color = d.color; saveSettings(); theme(); route(); return scrollTo(0, y); }
  if (d.show) {
    const on = isOff(d.show), off = settings.off || [];
    if (!on && !isWeekly(d.show) && shown(TRACKERS).length === 1) return toast('Ein Tracker muss an bleiben');
    settings.off = on ? off.filter((x) => x !== d.show) : [...off, d.show]; return redrawList(`[data-show="${d.show}"]`);
  }
  if (d.move) {
    const [id, v] = d.move.split(':'), o = allOrder(), i = o.indexOf(id), j = i + +v; if (!o[j] || isWeekly(o[j]) !== isWeekly(id)) return;
    [o[i], o[j]] = [o[j], o[i]]; settings.order = o; return redrawList(`[data-move="${d.move}"]`);
  }
  if (d.themeSet) { settings.theme = d.themeSet; saveSettings(); theme(); return route(); }
  if (d.star?.includes(':')) {
    const [f, k] = d.star.split(':'), e = entries.get(k), y = scrollY; e[starField[f]] = !e[starField[f]]; 
    try { await S.putEntry(e); } catch { e[starField[f]] = !e[starField[f]]; toast('Konnte nicht gespeichert werden'); }
    route(); return scrollTo(0, y);
  }
  if (draft) {
    if (d.step) { if (!held) step(d.step, +d.d); held = false; return; }
    if (d.star) { put(starField[d.star], !draft[starField[d.star]]); b.setAttribute('aria-pressed', draft[starField[d.star]]); return; }
    if (d.mood) { const was = draft.mood; put('mood', was === d.mood ? null : d.mood); sickMood(was); return redraw('mood'); }
    if (d.sick) { const v = d.sick === '1'; put('sick.has', draft.sick.has === v ? null : v); return redraw('sick'); }
    if (d.ill) { const t = draft.sick.types; put('sick.types', t.includes(d.ill) ? t.filter((x) => x !== d.ill) : [...t, d.ill]); return redraw('sick'); }
    if (d.has) { const v = d.has === '1'; put('head.has', draft.head.has === v ? null : v); return redraw('head'); }
    if (d.q) { put('sleep.q10', draft.sleep.q10 === +d.q ? null : +d.q); return redraw('sleep'); }
    if (d.goon || d.proj || d.newproj || d.padd || d.ptick || d.pdrop || d.pend || d.pdel) return projClick(d);
    if (d.moveIt) { const [p, v] = d.moveIt.split(':'); put(p + '.who', at(p).who === v ? '' : v); if (p.startsWith('craft.')) autoProj(p); return redraw(p.split('.')[0]); }
    if (d.actIt) { const [p, v] = d.actIt.split(':'), a = at(p).acts; put(p + '.acts', a.includes(v) ? a.filter((x) => x !== v) : [...a, v]); return redraw('friends'); }
    if (d.pal) { const [p, i] = d.pal.split(':'), v = pals()[i], l = C.people(at(p).with); put(p + '.with', (l.some((n) => same(n, v)) ? l.filter((n) => !same(n, v)) : [...l, v]).join(', ')); return redraw('friends'); }
    if (d.stress) { put('stress', draft.stress === +d.stress ? null : +d.stress); return redraw('stress'); }
    if (d.rating) { put('rating', draft.rating === +d.rating ? null : +d.rating); return redraw('rating'); }
    if (d.fav) { put('favday', draft.favday === +d.fav ? null : +d.fav); return redraw('favday'); }
    if (d.per) { const v = d.per === '1'; put('cycle.has', draft.cycle.has === v ? null : v); return redraw('cycle'); }
    if (d.flow) { put('cycle.flow', draft.cycle.flow === +d.flow ? null : +d.flow); return redraw('cycle'); }
    if (d.sym) { const l = draft.cycle.sym; put('cycle.sym', l.includes(d.sym) ? l.filter((x) => x !== d.sym) : [...l, d.sym]); return redraw('cycle'); }
    if (d.fin) { const g = d.fin, el = $('#s-' + g); delete openEnt[g]; redraw(g); if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); return; }
    if (d.ask) { if (draft[d.ask].list.some(hasData)) asking = d.ask; else put(d.ask + '.has', null); redraw(d.ask); return $(`[data-seen="${d.ask}:1"]`).focus({ preventScroll: true }); }
    if (d.ent) {
      const [g, i] = d.ent.split(':'), y = b.getBoundingClientRect().top; openEnt[g] = +i; redraw(g);
      const el = $(g === 'nap' ? `[id="n-nap.list.${i}.h"]` : `[id="t-${g}.list.${i}.who"]`).closest('.ent'); return scrollBy(0, el.getBoundingClientRect().top - y);
    }
    if (d.seen) { const [g, v] = d.seen.split(':'), on = v === '1'; if (showNo.delete(g) && !on) return redraw(g); if (asking === g) { asking = null; if (on && draft[g].has) return redraw(g); } if (on) openEnt[g] = draft[g].list.length ? openEnt[g] : 0; put(g + '.has', draft[g].has === on ? null : on); return redraw(g); }
    if (d.rate) { const [p, v] = d.rate.split(':'); put(p + '.stars', at(p).stars === +v ? null : +v); return redraw(p.split('.')[0]); }
    if (d.done) { if (d.done.startsWith('todo.') && !at(d.done).who.trim()) return; put(d.done + '.done', !at(d.done).done); return redraw(d.done.split('.')[0]); }
    if (d.more) { draft[d.more].list.push(blank(d.more)); openEnt[d.more] = draft[d.more].list.length - 1; redraw(d.more); if (PICK[d.more] || d.more === 'friends' || d.more === 'nap') return; return $(`[id="t-${d.more}.list.${draft[d.more].list.length - 1}.who"]`).focus(); }
    if (d.drop) { const [g, i] = d.drop.split(':'); draft[g].list.splice(+i, 1); delete openEnt[g]; recipeOpen = false; dirty = true; return redraw(g); }
    if (d.level) { put('head.level', draft.head.level === +d.level ? null : +d.level); return redraw('head'); }
    if (d.pain) { const t = draft.head.types; put('head.types', t.includes(d.pain) ? t.filter((x) => x !== d.pain) : [...t, d.pain]); return redraw('head'); }
    if (d.how) { const x = draft.meal.list[+d.i]; openEnt.meal = +d.i; x.how = x.how === d.how ? null : d.how; dirty = true; return redraw('meal'); }
  }
  const act = {
    save: async () => { if (await save()) route(); },
    recipe: () => { recipeOpen = openEnt.meal = +d.i; redraw('meal'); $(`[id="t-meal.list.${d.i}.recipe"]`).focus(); },
    nonap: () => { put('nap.none', !draft.nap.none); redraw('nap'); },
    sign: () => { const t = tempText.trim(), n = /^[-−–]/.test(t) ? t.slice(1) : '-' + t; $('#t-temp').value = n; setTemp(n); $('#t-temp').focus(); },
    add: () => { addDate = d.date; addKind = d.kind || 'family'; $('#pick').multiple = addKind !== 'week'; $('#pick').click(); },
    addbday: () => {
      const y = $('[data-bd="neu:y"]').value.trim(), day = +newB.day, leap = newB.d > new Date(2024, newB.m, 0).getDate();
      if (!newB.name.trim()) return toast('Bitte einen Namen eingeben');
      if (!(Number.isInteger(day) && day >= 1)) return toast('Bitte den Tag eintippen');
      if (day > 31 || leap) return toast('Diesen Tag gibt es nicht'); if (y && !newB.y) return toast('Bitte das Jahr prüfen');
      settings.birthdays = [...(settings.birthdays || []), C.birthday({ ...newB, name: newB.name.trim(), id: crypto.randomUUID() })]; newB = C.birthday({}); saveSettings(); route(); toast('Geburtstag eingetragen');
    },
    news: () => news(),
    showno: () => mediaList().filter(gone).forEach((t) => { showNo.add(t.id); redraw(t.id); }),
    nomedia: () => openMedia().forEach((t) => { put(t.id + '.has', false); redraw(t.id); }),
    resetlist: async () => { if (!await ask('Zurücksetzen?', 'Alle Tracker sind wieder zu sehen und stehen in der ursprünglichen Reihenfolge.', 'Zurücksetzen')) return; delete settings.order; delete settings.off; redrawList(); },
    compare: () => { compare = !compare; const y = scrollY; route(); scrollTo(0, y); },
    restore: () => $('#restore').click(), backup, pdf, ics,
  }[d.act];
  act?.();
});
document.addEventListener('pointermove', (ev) => { const b = ev.pointerType === 'mouse' && ev.target.closest?.('[data-tip]'); if (b) $('.read', b.closest('.ch')).textContent = b.dataset.tip; lineTip(ev); });
document.addEventListener('pointerdown', lineTip);
function lineTip(ev) { const s = ev.target.closest?.('[data-line]'); if (!s) return; const r = s.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * 660, p = JSON.parse(s.dataset.line); $('.read', s.closest('.ch')).textContent = p.reduce((a, c) => (Math.abs(c[0] - x) < Math.abs(a[0] - x) ? c : a))[1]; }

/* ---------- Fotos ---------- */
async function shrink(img, max, q) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)), o = { w: c.width, h: c.height, buf: await b.arrayBuffer() }; c.width = c.height = 0; return o;
}
async function addPhotos(files) {
  const date = addDate, kind = addKind; let ok = 0, bad = 0, full = false, last = null;
  if (kind === 'week') files = files.slice(0, 1);
  for (const f of files) {
    const img = new Image(), u = URL.createObjectURL(f);
    try {
      img.src = u; await img.decode();
      const big = await shrink(img, 1800, 0.84), sm = await shrink(img, 560, 0.8);
      const p = { id: [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join(''), date, kind, star: false, w: big.w, h: big.h, added: Date.now() + ok, thumb: sm.buf };
      try { await S.putPhoto(p, big.buf); } catch { full = true; break; }
      photos.set(p.id, p); last = p; ok++;
    } catch { bad++; } finally { URL.revokeObjectURL(u); }
  }
  // Das neue Lieblingsbild ersetzt das alte erst, wenn es sicher gespeichert ist.
  if (kind === 'week' && last) for (const o of photoList((x) => x.date === date && kindOf(x) === 'week' && x !== last)) { try { await S.delPhoto(o.id); photos.delete(o.id); URL.revokeObjectURL(urls.get(o.id)); urls.delete(o.id); } catch { /* bleibt dann einfach erhalten */ } }
  if (draft?.date === date) redraw(SECTION_OF[kind]); else if (location.hash === '#collage') route();
  toast(full ? 'Kein Platz mehr für weitere Fotos' : bad ? `${bad} Bild konnte nicht gelesen werden` : ok === 1 ? 'Foto gespeichert' : `${ok} Fotos gespeichert`);
}
async function view(id) {
  const kind = kindOf(photos.get(id)), m = location.hash.startsWith('#monat-') && +location.hash.slice(7);
  const scope = (p) => kindOf(p) === kind && (m ? C.monthOf(p.date) === m : !draft || p.date === draft.date);
  const d = $('#viewer'); let list = photoList(scope), i = list.findIndex((p) => p.id === id), url;
  const show = async () => {
    const p = list[i]; if (!p) return d.close();
    d.innerHTML = `<header><button id="vx" aria-label="Schließen">${icon('x')}</button><button id="vd">${C.fmtDay(p.date)}</button><button class="star" id="vs" aria-pressed="${p.star}" aria-label="Als Liebling markieren">${icon('star')}</button></header><img src="${thumb(p)}" alt="Foto vom ${C.fmtDay(p.date)}"><footer><button id="vp" ${i ? '' : 'disabled'} aria-label="Vorheriges Foto">${icon('left')}</button><button id="vt" aria-label="Foto löschen">${icon('trash')}</button><button id="vn" ${i < list.length - 1 ? '' : 'disabled'} aria-label="Nächstes Foto">${icon('right')}</button></footer>`;
    $('#vx').onclick = () => d.close(); $('#vp').onclick = () => { i--; show(); }; $('#vn').onclick = () => { i++; show(); };
    $('#vd').onclick = () => { d.close(); go('tag-' + p.date); };
    $('#vs').onclick = async () => { p.star = !p.star; try { await S.putPhoto(p); } catch { p.star = !p.star; toast('Konnte nicht gespeichert werden'); } $('#vs').setAttribute('aria-pressed', p.star); };
    $('#vt').onclick = async () => {
      if (!await ask('Foto löschen?', `Das Foto vom ${C.fmtDay(p.date)} wird endgültig gelöscht.`, 'Löschen')) return;
      try { await S.delPhoto(p.id); } catch { return toast('Konnte nicht gelöscht werden'); }
      photos.delete(p.id); URL.revokeObjectURL(urls.get(p.id)); urls.delete(p.id); list = photoList(scope); i = Math.min(i, list.length - 1); show();
    };
    const buf = await S.fullPhoto(p.id).catch(() => null);
    if (buf && list[i] === p && d.open) { URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })); $('img', d).src = url; }
  };
  d.onclose = () => { URL.revokeObjectURL(url); const y = scrollY; if (draft) Object.values(SECTION_OF).forEach(redraw); else route(); scrollTo(0, y); };
  d.showModal(); show();
}

/* ---------- Dateien ---------- */
const noPreview = () => PREVIEW && (toast('Das geht erst in der installierten App'), true);
async function backup() {
  if (noPreview()) return;
  try {
    busy('Die Sicherung wird erstellt.');
    const z = await S.exportZip([...entries.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), photoList(), settings.birthdays || [], (i, n) => { $('#bt').textContent = `Foto ${i} von ${n}`; }, projects());
    if (await handOver(z, `Mein-2027-Sicherung-${C.localKey()}.zip`, `${entries.size} Tage und ${photos.size} Fotos, ${C.de(z.size / 1e6)} MB. Am besten in iCloud Drive ablegen.`)) { settings.backup = Date.now(); saveSettings(); route(); }
  } catch (e) { $('#dlg').close(); ask('Sicherung nicht möglich', e.message, 'OK', null); }
}
async function restore(file) {
  try {
    busy('Die Sicherung wird geprüft.');
    const z = await S.readZip(file); $('#dlg').close();
    if (!await ask('Wiederherstellen?', `${z.entries.length} Tage und ${z.photos.length} Fotos. Gleiche Tage werden ersetzt, alle anderen bleiben erhalten.`, 'Wiederherstellen')) return;
    busy('Wird übernommen.');
    await S.importZip(z, (i, n) => { $('#bt').textContent = `Foto ${i} von ${n}`; });
    const empty = !entries.size; await load();
    if (empty && settings.off) { settings.off = settings.off.filter((id) => !z.entries.some((e) => C.filled[id](e))); saveSettings(); }
    if (z.projects.length) { const ids = new Set(z.projects.map((p) => p.id)); settings.projects = [...projects().filter((p) => !ids.has(p.id)), ...z.projects]; saveSettings(); }
    if (z.birthdays.length) { const ids = new Set(z.birthdays.map((b) => b.id)); settings.birthdays = [...(settings.birthdays || []).filter((b) => !ids.has(b.id)), ...z.birthdays]; saveSettings(); }
    $('#dlg').close(); toast('Alles wieder da'); route();
  } catch (e) { $('#dlg').close(); ask('Nicht wiederhergestellt', e.message || 'Die Datei konnte nicht gelesen werden.', 'OK', null); }
}
async function pdf() {
  if (noPreview()) return;
  try {
    busy('Dein Erinnerungsbuch wird gestaltet.');
    const { makeBook } = await import('./book.js');
    const b = await makeBook({ entries: new Map(past().map((e) => [e.date, e])), photos: pickPhotos(), week: photoList((p) => kindOf(p) === 'week'), full: S.fullPhoto, color: colorOf(settings.color).light, off: settings.off || [], projects: projects().map((p) => ({ name: p.name.trim(), end: p.end, txt: p.total ? `${doneOf(p)} von ${p.total} ${p.unit}`.trim() : '' })).filter((p) => p.name), onStep: (n) => { $('#bt').textContent = `Seite ${n}`; } });
    await handOver(b, 'Mein-2027.pdf', `Dein Erinnerungsbuch ist ${C.de(b.size / 1e6)} MB groß.`);
  } catch (e) { $('#dlg').close(); ask('PDF nicht möglich', e.message, 'OK', null); }
}
export function icsText(time, start) {
  const [h, m] = time.split(':'), s = start.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mein 2027//DE', 'BEGIN:VEVENT', `UID:mein-2027-tracker-${stamp}`, `DTSTAMP:${stamp}`, `DTSTART:${s}T${h}${m}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY;UNTIL=20271231T235959', 'SUMMARY:Mein 2027', 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Zeit für deinen Check-in', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
async function ics() {
  if (noPreview()) return;
  const v = $('#remind').value; if (!v) return toast('Bitte eine Uhrzeit wählen');
  settings.remind = v; saveSettings(); await share(new Blob([icsText(v, C.today())], { type: 'text/calendar' }), 'Mein-2027-Erinnerung.ics');
}

/* ---------- Start ---------- */
function theme() { const t = settings.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else if (!PREVIEW) delete document.documentElement.dataset.theme;
  const c = colorOf(settings.color), v = cssVars(c); document.documentElement.style.cssText = v; $('meta[name=theme-color]').content = c.light.strip;
  try { localStorage.setItem('farbe', v); } catch { /* nur für den ersten Moment beim Öffnen */ } }
/** Nur beim allerersten Öffnen ohne irgendwelche Daten; wer die App schon benutzt, behält alles wie es ist. */
/** Hinweis „Neu in der App“: jede Neuerung erscheint je Gerät einmal. Neues oben mit höherer Nummer eintragen. */
const NEWS = [
  [3, 'sick', 'Gesundheit', 'Trag ein, wenn du krank warst und was du hattest. Kopfschmerzen und Zyklus stehen jetzt auch hier. Bei der Stimmung gibt es dazu ein neues Herz „Krank“.', 'health'],
  [2, 'todo', 'To-do', 'Aufgaben aufschreiben und abhaken. Was offen bleibt, wandert auf den nächsten Tag mit.'],
  [1, 'sport', 'Bewegung', 'Was du gemacht hast und wie lange'],
  [1, 'friends', 'Freunde', 'Mit wem du unterwegs warst und was ihr gemacht habt'],
  [1, 'spend', 'Ausgaben', 'Wofür du Geld ausgibst und wie viel im Monat'],
  [1, 'stress', 'Stresslevel', 'Wie gestresst du warst, von 1 bis 10'],
];
const NEWEST = NEWS[0][0];
async function news(all = true) {
  const l = NEWS.filter((x) => all || x[0] > (settings.news || 0)), r = ask('Neu in der App', '', 'Ansehen', 'Später');
  const foot = l.some((x) => isOff(x[1])) ? 'Manche Tracker sind noch ausgeschaltet. Schalte dir ein, was du magst.' : l.length === 1 ? 'Der Tracker ist schon eingeschaltet. Wenn du ihn nicht brauchst, kannst du ihn ausschalten.' : 'Was du nicht brauchst, kannst du ausschalten.';
  $('#dlg p').outerHTML = `<ul class="news">${l.map(([, id, t, x, ic = id]) => `<li><span class="ic">${icon(ic)}</span><span><b>${esc(t)}</b>${esc(x)}</span></li>`).join('')}</ul><p>${foot}</p>`;
  if (settings.news !== NEWEST || !settings.badge) { settings.news = settings.badge = NEWEST; saveSettings(); }
  if (await r) location.hash = '#liste';
}
const isNew = (id) => !!settings.badge && isOff(id) && NEWS.some((x) => x[1] === id);
function firstStart() {
  const neu = OPTIONAL.filter((id) => !settings.opt?.includes(id));
  if (settings.start) { if (neu.length) { settings.off = [...new Set([...(settings.off || []), ...neu])]; settings.opt = [...OPTIONAL]; saveSettings(); } return; }
  const fresh = !entries.size && !photos.size && Object.keys(settings).every((k) => k === 'id');
  if (fresh) settings.news = NEWEST; // ganz neue Apps: nichts anzukündigen
  settings.start = fresh ? 'neu' : 'alt'; settings.opt = [...OPTIONAL]; if (!fresh) settings.off = [...new Set([...(settings.off || []), ...neu])]; else settings.off = [...TRACKERS, ...WEEKLY].map((t) => t.id).filter((id) => !BASE.includes(id));
  saveSettings();
}
async function load() { const a = await S.loadAll(); entries.clear(); photos.clear(); a.entries.forEach((e) => entries.set(e.date, e)); a.photos.forEach((p) => photos.set(p.id, p)); settings = a.settings; theme(); }
(async () => {
  if (PREVIEW) { const n = $('#note'); n.hidden = false; n.textContent = 'Vorschau zum Ausprobieren. Einträge hier sind nicht dauerhaft sicher.'; }
  history.replaceState(null, '', '#start'); // Beim Öffnen erscheint immer die Startseite
  try { await load(); firstStart(); } catch { await ask('Speicher nicht verfügbar', 'Die App kann auf diesem Gerät gerade nichts speichern. Im privaten Modus funktioniert sie nicht.', 'OK', null); }
  theme(); route(); if (settings.start && (settings.news || 0) < NEWEST) news(false);
  if (!PREVIEW) { navigator.storage?.persist?.(); const sw = navigator.serviceWorker; if (sw?.controller) sw.addEventListener('controllerchange', () => { updated = true; if (!draft) location.reload(); }); sw?.register('sw.js', { updateViaCache: 'none' }).then((r) => { swReg = r; }).catch(() => {}); } // neue Fassung sofort zeigen, aber nie beim Eintragen
})();
