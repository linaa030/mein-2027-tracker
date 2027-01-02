// Erinnerungsbuch: zeichnet Seiten (mit Emojis und App-Schrift) und bündelt sie als PDF im Format A5.
import * as C from './core.js';
const W = 1240, H = 1748, M = 110;
const enc = (s) => new TextEncoder().encode(s);

export function pdfFrom(pages) {
  const parts = [], offs = []; let at = 0;
  const add = (...x) => x.forEach((p) => { const b = typeof p === 'string' ? enc(p) : p; parts.push(b); at += b.length ?? b.size; });
  const obj = (...x) => { offs.push(at); add(`${offs.length} 0 obj\n`, ...x, '\nendobj\n'); };
  add('%PDF-1.4\n');
  obj('<</Type/Catalog/Pages 2 0 R>>');
  obj(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`);
  obj('<</Title(Mein 2027)>>');
  pages.forEach((b, i) => {
    const n = 4 + i * 3, s = 'q 419.53 0 0 595.28 0 0 cm /P Do Q';
    obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 419.53 595.28]/Contents ${n + 1} 0 R/Resources<</XObject<</P ${n + 2} 0 R>>>>>>`);
    obj(`<</Length ${s.length}>>stream\n${s}\nendstream`);
    obj(`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${b.size}>>stream\n`, b, '\nendstream');
  });
  const x = at;
  add(`xref\n0 ${offs.length + 1}\n0000000000 65535 f \n`, ...offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n'), `trailer<</Size ${offs.length + 1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function makeBook({ entries, photos, week = [], full, color, off = [], projects = [], onStep }) {
  const { ink: INK, soft: SOFT, hot: HOT, plum: PLUM } = color;
  await Promise.all([document.fonts.load('600 40px Fredoka'), document.fonts.load('600 40px Nunito')]);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), out = [];
  let y = 0, open = false, head = '';
  const list = [...entries.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), s = C.stats(list.map((e) => C.without(e, off))), on = (id) => !off.includes(id);
  const ms = C.MONTHS.map((n, i) => ({ n, s: C.stats(list.filter((e) => C.monthOf(e.date) === i + 1).map((e) => C.without(e, off))) }));
  const font = (w, z, f = 'Nunito') => { g.font = `${w} ${z}px ${f}, sans-serif`; };
  const rect = (x, yy, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, yy, w, h, r); g.fill(); };
  const text = (t, x, yy, col = INK, al = 'left') => { g.fillStyle = col; g.textAlign = al; g.fillText(t, x, yy); };
  const close = async () => { if (!open) return; if (out.length) { font(700, 26); text(String(out.length + 1), W / 2, H - 50, SOFT, 'center'); } out.push(await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Zu wenig Speicher für das PDF.'))), 'image/jpeg', 0.88))); open = false; onStep?.(out.length); };
  const page = async (title, bg = '#fff') => {
    await close(); open = true; g.fillStyle = bg; g.fillRect(0, 0, W, H); y = M + 60; head = title;
    if (title) { font(600, 66, 'Fredoka'); text(title, M, y); y += 74; }
  };
  const room = async (h) => { if (y + h > H - 110) await page(head); };
  const wrap = (t, w) => {
    const L = [];
    for (const para of t.split('\n')) {
      let cur = '';
      for (let word of para.split(/\s+/)) {
        while (g.measureText(word).width > w) { const ch = [...word]; let n = ch.length; while (n > 1 && g.measureText(ch.slice(0, n).join('')).width > w) n--; if (cur) { L.push(cur); cur = ''; } L.push(ch.slice(0, n).join('')); word = ch.slice(n).join(''); }
        const nx = cur ? cur + ' ' + word : word;
        if (g.measureText(nx).width > w) { L.push(cur); cur = word; } else cur = nx;
      }
      L.push(cur);
    }
    return L;
  };
  const para = async (t, col = INK, w = 600, z = 34, x = M) => { font(w, z); for (const l of wrap(t, W - x - M)) { await room(z * 1.45); font(w, z); text(l, x, y, col); y += z * 1.45; } };
  const sub = async (t) => { await room(270); y += 28; font(600, 42, 'Fredoka'); text(t, M, y, HOT); y += 58; };
  const st = (n) => n && (n === 1 ? '1 Stern' : `${n} Sterne`);
  const base = (n) => `aus ${C.days(n)}`;
  const nums = async (a) => {
    const cw = (W - 2 * M) / Math.min(3, a.length);
    for (let i = 0; i < a.length; i += 3) { await room(170); a.slice(i, i + 3).forEach(([v, l, n], j) => { const x = M + j * cw; font(600, 54, 'Fredoka'); text(String(v ?? '–'), x, y + 20, INK); font(700, 29); text(l, x, y + 64, INK); font(600, 25); text(n, x, y + 98, SOFT); }); y += 160; }
  };
  const heart = (x0, y0, w, none) => { const n = Math.max(...C.HEART.map((q) => q.x)) + 1, z = w / n; C.DAYS.forEach((k, i) => rect(x0 + C.HEART[i].x * z + z * 0.07, y0 + C.HEART[i].y * z + z * 0.07, z * 0.86, z * 0.86, z * 0.24, C.moodById[entries.get(k)?.mood]?.color || none)); };
  const moments = async (L, f, st) => {
    for (const e of L) { await room(110); font(700, 28); text(C.fmtDay(e.date) + (f === 'recipe' && e.meal ? ': ' + e.meal.split('\n')[0].slice(0, 50) : ''), M, y, HOT); if (e[st] && st) { const w = g.measureText(C.fmtDay(e.date)).width; text('★', M + w + 14, y, '#e09a00'); } y += 44; if (e[f]) await para(e[f]); y += 30; }
  };
  const cols = async (title, vals, lab) => {
    await sub(title); await room(380); const cw = (W - 2 * M) / 12, max = Math.max(...vals.map((v) => v.reduce((a, p) => a + p.v, 0)), 0.001), b = y + 290;
    vals.forEach((v, i) => { let top = b; for (const p of [...v].reverse()) { const h = (p.v / max) * 250; top -= h; rect(M + i * cw + cw * 0.18, top, cw * 0.64, Math.max(2, h - 3), 5, p.color); } font(700, 24); if (lab[i] !== '') text(String(lab[i]), M + (i + 0.5) * cw, top - 10, INK, 'center'); text(C.MONTHS[i].slice(0, 3), M + (i + 0.5) * cw, b + 36, SOFT, 'center'); });
    y = b + 100;
  };

  await page('', PLUM); font(600, 120, 'Fredoka'); text('Mein 2027', W / 2, 290, color.on, 'center'); heart(170, 430, W - 340, color.plum2);
  font(700, 36); text(`${list.filter(C.byHand).length} von 365 Tagen festgehalten`, W / 2, 1490, color.sub, 'center');

  if (on('mood')) {
  await page('365 Tage Stimmung');
  { const x0 = M + 60, cw = (W - 2 * M - 60) / 12, ch = 34; font(700, 24); C.MONTHS.forEach((n, m) => text(n.slice(0, 3), x0 + (m + 0.5) * cw, y, SOFT, 'center')); y += 16;
    for (let d = 1; d <= 31; d++) { font(600, 22); text(String(d), M + 30, y + 25, SOFT, 'right'); for (let m = 1; m <= 12; m++) if (d <= C.daysIn(m)) rect(x0 + (m - 1) * cw + 3, y + 2, cw - 6, ch - 4, 8, C.moodById[entries.get(C.key(m, d))?.mood]?.color || '#eee4ea'); y += ch; }
    y += 50; C.moodsFor((id) => s.mood.top.some((t) => t.id === id)).forEach((m, i) => { const x = M + (i % 3) * ((W - 2 * M) / 3), yy = y + Math.floor(i / 3) * 52; rect(x, yy - 24, 30, 30, 9, m.color); font(700, 27); text(`${m.name} ${s.mood.top.find((t) => t.id === m.id)?.count || '–'}`, x + 42, yy); }); y += 160; font(600, 25); text(base(s.mood.n), M, y, SOFT); }
  }

  { const t = [on('mood') && 'Stimmung', on('head') ? 'Kopfschmerzen' : on('sick') && s.sick.n && 'Krank'].filter(Boolean); if (t.length) await page(t.join(' und ')); }
  if (on('mood')) {
  await cols('Stimmung im Jahresverlauf', ms.map((o) => C.MOODS.map((m) => ({ v: o.s.mood.top.find((t) => t.id === m.id)?.count || 0, color: m.color })).filter((p) => p.v)), ms.map((o) => o.s.mood.n || ''));
  await para(s.mood.n ? `Am häufigsten: ${s.mood.top.slice(0, 3).map((m) => `${m.name} (${m.count})`).join(', ')}, ${base(s.mood.n)}` : 'Keine Stimmung erfasst.', SOFT, 600, 28);
  }
  if (on('head')) {
  await cols('Kopfschmerztage je Monat', ms.map((o) => (o.s.head.days ? [{ v: o.s.head.days, color: C.PASTEL.head }] : [])), ms.map((o) => o.s.head.days ?? ''));
  await nums([[s.head.days, 'Kopfschmerztage', base(s.head.n)], [s.head.level === null ? null : C.de(s.head.level), 'Ø Stärke (1–10)', base(s.head.levelN)], [s.head.dur === null ? null : C.dur(s.head.dur), 'Ø Dauer', base(s.head.durN)]]);
  }

  if (on('sick') && s.sick.n) {
  await sub('Krank'); await nums([[s.sick.days, 'Tage krank', base(s.sick.n)]]);
  if (s.sick.types.length) await para(s.sick.types.slice(0, 8).map((t) => `${t.text} (${t.count}×)`).join(', '), INK, 600, 30);
  }

  if (['rating', ...(s.stress.n ? ['stress'] : []), 'sleep', 'water', 'meal', 'weather', 'nap', 'poop'].some(on)) await page('Mein Alltag');
  if (on('rating')) {
  await sub('Tagesbewertung'); await nums([[s.rating.avg === null ? null : C.de(s.rating.avg), 'Ø Bewertung (1–10)', base(s.rating.n)], [s.rating.top, 'Tage mit 9 oder 10', base(s.rating.n)]]);
  }
  if (on('stress') && s.stress.n) {
  await sub('Stresslevel'); await nums([[C.de(s.stress.avg), 'Ø Stress (1–10)', base(s.stress.n)], [s.stress.high, 'Tage mit 8 oder mehr', base(s.stress.n)]]);
  }
  if (on('sleep')) {
  await sub('Mein Schlaf'); await nums([[s.sleep.dur === null ? null : C.dur(s.sleep.dur), 'Ø Schlafdauer', base(s.sleep.durN)], [s.sleep.q === null ? null : C.de(s.sleep.q), 'Ø Qualität (1–10)', base(s.sleep.qN)]]);
  }
  if (on('water')) {
  await sub('Trinken'); await nums([[s.water.avg === null ? null : C.liter(s.water.avg), 'Ø am Tag', base(s.water.n)], [s.water.sum === null ? null : C.liter(s.water.sum), 'gesamt', base(s.water.n)]]);
  }
  if (on('meal')) {
  await sub('Essen'); await nums(s.meal.how.map((h) => [s.meal.howN ? h.count + '×' : null, h.name, base(s.meal.howN)]));
  const mc = s.meal.cost; if (mc.n) await nums([...mc.by.map((x) => [x.sum === null ? null : C.euro(x.sum), x.name + ', Kosten', base(x.n)]), [C.euro(mc.sum), 'Zusammen', base(mc.n)]]);
  if (s.meal.top.length) await para(s.meal.top.slice(0, 10).map((t) => (t.count > 1 ? `${t.text} (${t.count}×)` : t.text)).join(', '), INK, 600, 30);
  }
  if (on('weather')) {
  await sub('Wetter'); const dg = (v) => C.de(v) + ' °C';
  await nums([[s.weather.avg === null ? null : dg(s.weather.avg), 'Ø Temperatur', base(s.weather.n)], [s.weather.min && dg(s.weather.min.weather.temp), 'Kältester Tag', s.weather.min ? `${C.fmtShort(s.weather.min.date)}, ${base(s.weather.n)}` : ''], [s.weather.max && dg(s.weather.max.weather.temp), 'Wärmster Tag', s.weather.max ? `${C.fmtShort(s.weather.max.date)}, ${base(s.weather.n)}` : '']]);
  if (s.weather.desc.length) await para(s.weather.desc.slice(0, 6).map((d) => `${d.text} ${d.count}×`).join(', ') + ` (${base(s.weather.descN)})`, SOFT, 600, 28);
  }
  if (on('nap')) {
  await sub('Mittagsschläfchen'); await nums([[s.nap.avg === null ? null : C.dur(s.nap.avg), 'Ø an Schlaftagen', base(s.nap.slept)], [s.nap.none, 'Tage ohne Schlaf', base(s.nap.n)]]);
  }
  if (on('poop')) {
  await sub('Kacki'); await nums([[s.poop.sum, 'gesamt', base(s.poop.n)]]);
  }
  if (s.care.items.length) { await page('Me Time'); for (const i of s.care.items.slice(0, 60)) await para(i.count > 1 ? `${i.text}  ${i.count}×` : i.text); y += 10; await para(base(s.care.n), SOFT, 600, 26); }
  if (s.family.length) { await page('Lieblingsmomente'); await moments(s.family, 'family', 'familyStar'); }
  if (s.yt.n || s.tw.n) {
    await page('YouTube und Twitch');
    for (const [t, o, l, f, each] of [['YouTube', s.yt, 'Videos gesamt', String, (n) => (n === 1 ? '1 Video' : `${n} Videos`)], ['Twitch', s.tw, 'Zeit gesamt', C.dur, C.dur]]) {
      if (!o.n) continue;
      await sub(t); await nums([[o.days, 'Tage geschaut', base(o.n)], [o.sum === null ? null : f(o.sum), l, base(o.sumN)]]);
      for (const x of o.by.slice(0, 25)) await para(`${x.name}: ${x.total ? each(x.total) + ', ' : ''}${x.days === 1 ? '1 Tag' : x.days + ' Tage'}`, INK, 600, 30);
    }
  }
  for (const [g, t, l] of [['sport', 'Bewegung', 'Tage mit Bewegung']]) {
    const o = s[g]; if (!o.by.length) continue;
    await page(t); await nums([[o.days, l, base(o.n)], [o.sum === null ? null : C.dur(o.sum), 'Zeit gesamt', base(o.sumN)]]);
    for (const x of o.by.slice(0, 25)) await para(`${x.name}: ${x.total ? C.dur(x.total) + ', ' : ''}${x.days === 1 ? '1 Tag' : x.days + ' Tage'}`, INK, 600, 30);
  }
  if (s.craft.days) {
    await page('Kreativ'); await nums([[s.craft.days, 'Tage kreativ', base(s.craft.n)]]);
    for (const x of s.craft.by.slice(0, 25)) await para(`${x.name}: ${x.days === 1 ? '1 Tag' : x.days + ' Tage'}`, INK, 600, 30);
    if (projects.length) { await sub('Meine Projekte'); for (const p of projects) await para([p.name, p.txt, p.end && 'fertig'].filter(Boolean).join(', '), INK, 600, 30); }
  }
  if (s.friends.days) {
    await page('Freunde'); await nums([[s.friends.days, 'Tage mit Freunden', base(s.friends.n)]]);
    for (const [t, l] of [['Mit wem am meisten', s.friends.who], ['Das habt ihr gemacht', s.friends.acts]]) if (l.length) { await sub(t); for (const x of l.slice(0, 15)) await para(`${x.name}: ${x.count === 1 ? '1 Tag' : x.count + ' Tage'}`, INK, 600, 30); y += 14; }
  }
  if (on('spend') && s.spend.sum) {
    await page('Ausgaben'); await nums([[C.euro(s.spend.sum), 'Ausgegeben', base(s.spend.sumN)], [s.spend.free, 'Tage ohne Ausgaben', base(s.spend.n)]]);
    for (const x of s.spend.by.filter((x) => x.total).slice(0, 25)) await para(`${x.name}: ${C.euro(x.total)}`, INK, 600, 30);
  }
  if (s.events.length) {
    await page('Besondere Tage');
    for (const x of s.events) { await room(130); font(700, 28); text(C.fmtDay(x.date), M, y, HOT); y += 44; await para(x.who || 'Ohne Titel', INK, 700, 32); if (x.place) await para(x.place, SOFT, 600, 27); if (x.with) await para(`mit ${x.with}`, SOFT, 600, 27); if (x.note) await para(x.note, INK, 600, 29); y += 28; }
  }
  for (const [g, t, info] of [['series', 'Serien', (x) => [x.total && (x.total === 1 ? '1 Folge' : `${x.total} Folgen`), x.done && 'zu Ende geschaut']], ['film', 'Filme', (x) => [C.fmtDay(x.last)]], ['audio', 'Hörbücher', (x) => [x.total && C.dur(x.total), x.done && 'zu Ende gehört']]]) {
    const o = s[g]; if (!o.by.length) continue;
    await page(t);
    await nums(g === 'film' ? [[o.sum, 'Filme gesamt', base(o.n)]] : [[o.days, g === 'audio' ? 'Tage gehört' : 'Tage geschaut', base(o.n)], [o.sum === null ? null : g === 'audio' ? C.dur(o.sum) : o.sum, g === 'audio' ? 'Zeit gesamt' : 'Folgen gesamt', base(o.sumN)]]);
    for (const x of [...o.by].sort((a, b) => (b.stars || 0) - (a.stars || 0))) { await room(90); await para(x.name, INK, 700, 30); await para([st(x.stars), ...info(x)].filter(Boolean).join(', '), SOFT, 600, 26); y += 12; }
  }
  if (s.tops.length) {
    await page('Am meisten gehört');
    for (const t of s.tops) { await sub(t.name); await para(t.list.slice(0, 5).map((x) => `${x.name} ${x.count}×`).join(', '), INK, 600, 30); await para(t.n === 1 ? 'aus 1 Woche' : `aus ${t.n} Wochen`, SOFT, 600, 26); y += 10; }
  }
  if (s.songs.length || s.fav.n) {
    await page('Meine Wochen');
    if (s.songs.length) { await sub('Songs der Woche'); for (const e of s.songs) { await para(`${C.fmtShort(e.date)}  ${[e.song.title || 'Ohne Titel', e.song.artist, e.song.year].filter(Boolean).join(', ')}`, INK, 600, 30); y += 6; } }
    if (s.fav.n) { await sub('Lieblingstage'); await para(s.fav.by.filter((b) => b.count).sort((a, b) => b.count - a.count).map((b) => `${b.name} ${b.count}×`).join(', '), INK, 600, 30); await para(s.fav.n === 1 ? 'aus 1 Woche' : `aus ${s.fav.n} Wochen`, SOFT, 600, 26); y += 10; for (const e of s.fav.list) if (e.favwhy) { await para(`${C.fmtShort(e.date)}  ${C.WEEK[e.favday] ?? 'Ohne Tag'}: ${e.favwhy}`, INK, 600, 30); y += 6; } }
  }
  if (s.quotes.length) {
    await page('Podcast-Zitate');
    for (const { date, quote: q } of s.quotes) { await room(110); font(700, 28); text(C.fmtDay(date), M, y, HOT); y += 44; if (q.text) await para(`„${q.text}“`); await para([q.who, q.podcast, q.title, q.minute && `Minute ${q.minute}`].filter(Boolean).join(', '), SOFT, 600, 27); y += 30; }
  }
  if (s.videos.length || s.streams.length) {
    await page('Videos und Streams der Woche');
    const item = async (date, lines) => { const [a, ...r] = lines.filter(Boolean); await room(110); font(700, 28); text(C.fmtDay(date), M, y, HOT); y += 44; await para(a); for (const l of r) await para(l, SOFT, 600, 27); y += 26; };
    if (s.videos.length) { await sub('YouTube-Videos'); for (const { date, video: v } of s.videos) await item(date, [v.title || 'Ohne Titel', v.channel, v.link]); }
    if (s.streams.length) { await sub('Twitch-Momente'); for (const { date, stream: t } of s.streams) await item(date, [[t.who, t.topic].filter(Boolean).join(', ') || 'Twitch', t.moment]); }
  }
  if (s.recipes.length) { await page('Meine Rezepte'); await moments(s.recipes, 'recipe', ''); }

  const slots = [[[M, 210, W - 2 * M, 760], [M, 990, 500, 600], [M + 520, 990, 500, 600]], [[M, 210, 500, 620], [M + 520, 210, 500, 620], [M, 850, W - 2 * M, 740]]];
  for (const [title, list] of [['Fotos', photos], ['Lieblingsbilder der Woche', week]]) for (let i = 0; i < list.length; i += 3) {
    await page(title);
    for (const [j, p] of list.slice(i, i + 3).entries()) {
      const buf = await full(p.id); if (!buf) continue;
      const u = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })), im = new Image(); im.src = u;
      try {
        await im.decode(); const [x, yy, w, h] = slots[(i / 3) % 2][j], k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k;
        g.save(); g.beginPath(); g.roundRect(x, yy, w, h, 36); g.clip(); g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, yy, w, h); g.restore();
        font(700, 26); const t = C.fmtDay(p.date), tw = g.measureText(t).width; rect(x + 20, yy + h - 66, tw + 36, 46, 23, '#fffffff0'); text(t, x + 38, yy + h - 34);
      } finally { URL.revokeObjectURL(u); }
    }
  }
  await close(); c.width = c.height = 0;
  return pdfFrom(out);
}
