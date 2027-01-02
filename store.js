// Speicher auf dem Gerät (IndexedDB) und Sicherung als ZIP-Datei.
import { birthday, project, isDay, normalize } from './core.js';

let db;
const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('Speichern abgebrochen')); });
const get = async (store) => { const d = await open(); return d.transaction(store).objectStore(store); };

function open() {
  return db ??= new Promise((ok, no) => {
    const r = indexedDB.open('mein-2027-tracker', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('entries', { keyPath: 'date' }); // Datum = Schlüssel: nie doppelt
      d.createObjectStore('photos', { keyPath: 'id' });    // Angaben + Vorschaubild
      d.createObjectStore('full', { keyPath: 'id' });      // großes Bild
      d.createObjectStore('settings', { keyPath: 'id' });
    };
    r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); };
    r.onerror = () => { db = null; no(r.error); };
  });
}
async function write(stores, fn) {
  const d = await open(), t = d.transaction(stores, 'readwrite'), p = done(t);
  fn(...stores.map((s) => t.objectStore(s)));
  return p;
}
export const loadAll = async () => {
  const [e, p, s] = await Promise.all(['entries', 'photos', 'settings'].map(async (n) => wait((await get(n)).getAll())));
  return { entries: e.filter((x) => isDay(x.date)).map((x) => normalize(x, x.date)), photos: p, settings: s.find((x) => x.id === 'app') || { id: 'app' } };
};
export const putEntry = (e) => write(['entries'], (s) => s.put(e));
/** Mehrere Tage in einem Rutsch: entweder alle oder keiner */
export const putDays = (put, del) => write(['entries'], (s) => { put.forEach((e) => s.put(e)); del.forEach((d) => s.delete(d)); });
export const delEntry = (date) => write(['entries'], (s) => s.delete(date));
export const putSettings = (o) => write(['settings'], (s) => s.put(o));
export const putPhoto = (meta, buf) => write(['photos', 'full'], (p, f) => { p.put(meta); if (buf) f.put({ id: meta.id, buf }); });
export const delPhoto = (id) => write(['photos', 'full'], (p, f) => { p.delete(id); f.delete(id); });
export const fullPhoto = async (id) => (await wait((await get('full')).get(id)))?.buf;

/* ---------- ZIP (unkomprimiert, Fotos sind schon JPEG) ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function head(sig, size, f) { const b = new DataView(new ArrayBuffer(size)); b.setUint32(0, sig, true); f.forEach(([o, v, w]) => (w === 4 ? b.setUint32(o, v, true) : b.setUint16(o, v, true))); return new Uint8Array(b.buffer); }

export async function exportZip(entries, photos, birthdays, onStep, projects = []) {
  const parts = [], dir = []; let at = 0;
  const add = (name, data) => {
    const n = new TextEncoder().encode(name), c = crc(data), z = data.length;
    const common = (o) => [[o, 0x800, 2], [o + 4, 0, 2], [o + 6, 0x5e21, 2], [o + 8, c, 4], [o + 12, z, 4], [o + 16, z, 4], [o + 20, n.length, 2]];
    dir.push(head(0x02014b50, 46, [[4, 20, 2], [6, 20, 2], ...common(8), [42, at, 4]]), n);
    parts.push(head(0x04034b50, 30, [[4, 20, 2], ...common(6)]), n, new Blob([data]));
    at += 30 + n.length + z;
  };
  const meta = [];
  for (const [i, p] of photos.entries()) {
    const buf = await fullPhoto(p.id);
    if (!buf) throw new Error(`Ein Foto vom ${p.date} konnte nicht gelesen werden.`);
    add(`fotos/${p.date}_${p.id}.jpg`, new Uint8Array(buf));
    add(`vorschau/${p.id}.jpg`, new Uint8Array(p.thumb));
    const { thumb, ...rest } = p; meta.push(rest);
    onStep?.(i + 1, photos.length);
  }
  add('daten.json', new TextEncoder().encode(JSON.stringify({ app: 'Mein 2027 Tracker', version: 2, entries, photos: meta, birthdays, projects }, null, 1)));
  const count = dir.length / 2, size = dir.reduce((a, b) => a + b.length, 0);
  return new Blob([...parts, ...dir, head(0x06054b50, 22, [[8, count, 2], [10, count, 2], [12, size, 4], [16, at, 4]])], { type: 'application/zip' });
}

/** Liest und prüft die Sicherung vollständig, bevor etwas geschrieben wird. */
export async function readZip(file) {
  const bad = () => new Error('Das ist keine gültige Sicherung von „Mein 2027“.');
  const bytes = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  if (file.size < 22) throw bad();
  const tail = await bytes(Math.max(0, file.size - 22), file.size), t = new DataView(tail.buffer);
  if (t.getUint32(0, true) !== 0x06054b50) throw bad();
  const off = t.getUint32(16, true), cd = await bytes(off, off + t.getUint32(12, true)), v = new DataView(cd.buffer), map = new Map();
  for (let i = 0, k = t.getUint16(10, true); k > 0 && i + 46 <= cd.length; k--) {
    const nl = v.getUint16(i + 28, true);
    if (v.getUint32(i, true) !== 0x02014b50 || v.getUint16(i + 10, true) !== 0) throw bad();
    map.set(new TextDecoder().decode(cd.subarray(i + 46, i + 46 + nl)), { c: v.getUint32(i + 16, true), z: v.getUint32(i + 24, true), at: v.getUint32(i + 42, true) });
    i += 46 + nl + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
  }
  const read = async (name) => {
    const f = map.get(name); if (!f) throw bad();
    const h = new DataView((await bytes(f.at, f.at + 30)).buffer), s = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const d = await bytes(s, s + f.z);
    if (d.length !== f.z || crc(d) !== f.c) throw new Error('Die Sicherung ist beschädigt. Es wurde nichts geändert.');
    return d;
  };
  let data; try { data = JSON.parse(new TextDecoder().decode(await read('daten.json'))); } catch (e) { throw e.message.startsWith('Die Sich') ? e : bad(); }
  if (data.app !== 'Mein 2027 Tracker' || !Array.isArray(data.entries) || !Array.isArray(data.photos)) throw bad();
  const entries = [...new Map(data.entries.filter((e) => isDay(e?.date)).map((e) => [e.date, normalize(e, e.date)])).values()];
  const photos = data.photos.filter((p) => isDay(p?.date) && /^[\w-]{1,64}$/.test(p.id)).map((p) => ({ id: p.id, date: p.date, star: p.star === true, kind: ['food', 'selfcare', 'week'].includes(p.kind) ? p.kind : 'family', w: +p.w || 1, h: +p.h || 1, added: +p.added || 0 }));
  for (const p of photos) { await read(`fotos/${p.date}_${p.id}.jpg`); await read(`vorschau/${p.id}.jpg`); }
  const birthdays = (Array.isArray(data.birthdays) ? data.birthdays : []).map(birthday).filter((b) => /^[\w-]{1,64}$/.test(b.id));
  const projects = (Array.isArray(data.projects) ? data.projects : []).map(project).filter((p) => /^[\w-]{1,64}$/.test(p.id));
  return { entries, photos, birthdays, projects, read };
}
export async function importZip({ entries, photos, read }, onStep) {
  for (const [i, p] of photos.entries()) {
    const full = await read(`fotos/${p.date}_${p.id}.jpg`), thumb = await read(`vorschau/${p.id}.jpg`);
    await putPhoto({ ...p, thumb: thumb.buffer }, full.buffer);
    onStep?.(i + 1, photos.length);
  }
  await write(['entries'], (s) => entries.forEach((e) => s.put(e)));
}
