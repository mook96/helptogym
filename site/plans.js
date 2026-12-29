// Plans: kept in this browser, and packed into a link when shared. Nothing is sent to a server.
const LIMIT = { days: 14, items: 40, name: 80, day: 60, reps: 24, note: 120, json: 60000 };
export const RESTS = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300];
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);
const whole = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

/** Anything from storage or a link goes through here before it is used. */
export function tidy(p, known) {
  const days = (Array.isArray(p?.days) ? p.days : []).slice(0, LIMIT.days).map((d, i) => ({
    name: text(d?.name, LIMIT.day) || `Day ${i + 1}`,
    items: (Array.isArray(d?.items) ? d.items : []).filter(x => known.has(x?.x)).slice(0, LIMIT.items).map(x => ({ x: x.x, s: whole(x.s, 1, 20, 3), r: text(x.r, LIMIT.reps), rest: whole(x.rest, 0, 900, 90), note: text(x.note, LIMIT.note) })),
  }));
  return { id: /^[a-z0-9]{6,16}$/.test(p?.id) ? p.id : newId(), name: text(p?.name, LIMIT.name), days: days.length ? days : [{ name: 'Day 1', items: [] }], at: whole(p?.at, 0, 9e15, 0) };
}
export const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => (b % 36).toString(36)).join('');
export const newPlan = () => ({ id: newId(), name: '', days: [{ name: 'Day 1', items: [] }], at: Date.now() });

export function store(known) {
  const read = () => { try { const a = JSON.parse(localStorage.plans || '[]'); return Array.isArray(a) ? a.map(p => tidy(p, known)) : []; } catch { return []; } };
  const write = a => { try { localStorage.plans = JSON.stringify(a); return true; } catch { return false; } };
  return {
    all: () => read().sort((a, b) => b.at - a.at),
    get: id => read().find(p => p.id === id),
    save(p) { p.at = Date.now(); return write([p, ...read().filter(x => x.id !== p.id)]); },
    remove(id) { return write(read().filter(p => p.id !== id)); },
  };
}

const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function through(bytes, stream, most) {
  const parts = [], reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > most) { reader.cancel(); throw new Error('too big'); } parts.push(value); }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
/** "1" is the version of the format: [name, [[day, [[exercise number, sets, reps, rest, note?]]]]] */
export async function pack(plan, byId) {
  const data = [plan.name, plan.days.map(d => [d.name, d.items.map(i => { const a = [byId.get(i.x).n, i.s, i.r, i.rest]; if (i.note) a.push(i.note); return a; })])];
  return '1' + b64(await through(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'), 1e6));
}
export async function unpack(code, byNumber, known) {
  if (code[0] !== '1' || code.length > 20000) throw new Error('unknown link');
  const [name, days] = JSON.parse(new TextDecoder().decode(await through(unb64(code.slice(1)), new DecompressionStream('deflate-raw'), LIMIT.json)));
  return tidy({ name, days: days.map(([n, items]) => ({ name: n, items: items.map(([x, s, r, rest, note]) => ({ x: byNumber.get(x)?.id, s, r, rest, note })) })) }, known);
}
export const restText = s => !s ? 'No rest' : s < 120 && s !== 60 ? `${s} s rest` : `${Math.floor(s / 60)}${s % 60 ? ':' + String(s % 60).padStart(2, '0') : ''} min rest`;
