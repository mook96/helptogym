// Quick checks before publishing: npm run check
import fs from 'node:fs'; import { pack, tidy, unpack } from '../site/plans.js';
const problems = [], bad = m => problems.push(m), read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const { exercises, steps, fixes } = read('site/data/exercises.json'), workouts = read('site/data/workouts.json'), ids = read('data/ids.json');
const byId = new Map(exercises.map(e => [e.id, e])), byN = new Map(exercises.map(e => [e.n, e]));
if (new Set(ids).size !== ids.length) bad('data/ids.json repeats an exercise');
for (const e of exercises) {
  if (ids[e.n] !== e.id) bad(`${e.id} changed its number, old plan links would break`);
  for (const f of [`site/3d/clips/${e.id}-male.bin`, `site/3d/clips/${e.id}-female.bin`, `site/thumbs/${e.id}.webp`, `site/exercise/${e.id}.html`]) if (!fs.existsSync(f)) { bad('missing ' + f); continue; }
  if (steps[e.how]?.length !== 3) bad(e.id + ' has no steps');
  for (const m of e.mistakes) if (!fixes[m[2]]) bad(`${e.id}: no fix for ${m[2]}`);
}
for (const w of workouts) { const p = tidy(w, byId), q = await unpack(await pack(p, byId), byN, byId); if (JSON.stringify([p.name, p.days]) !== JSON.stringify([q.name, q.days])) bad(`${w.id} does not survive a share link`); }
// A link made by the first version has to keep opening
const OLD = '1i1YKSS0uUdKJjlZySaxUMASxDHVMdZRMlXQMLQx0lCwMFLLTlWJ1os0sDHUMdZQMDRRyM_OUdAxiQQAA'; try { const p = await unpack(OLD, byN, byId); if (p.days[0].items[0].x !== 'barbell-squat') bad('an old share link opens the wrong exercise'); } catch { bad('an old share link no longer opens'); }
// Every page a search engine can reach has real text, and its links lead somewhere
const seen = new Map();
for (const [, u] of fs.readFileSync('site/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/helptogym\.com([^<]*)/g)) {
  const t = fs.readFileSync(`site${u === '/' ? '/index' : u}.html`, 'utf8'); if ((t.match(/<h1>/g) || []).length !== 1) bad(u + ' needs one main heading');
  const name = t.match(/<title>([^<]*)/)[1]; if (seen.has(name)) bad(`${u} has the same title as ${seen.get(name)}`); seen.set(name, u);
  for (const [, h] of t.matchAll(/href="(\/[^"?#]*)/g)) if (h !== '/' && !fs.existsSync('site' + h) && !fs.existsSync(`site${h}.html`)) bad(`${u} links to missing ${h}`);
}
let files = 0, bytes = 0; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = d + '/' + f.name; if (f.isDirectory()) walk(p); else { files++; const s = fs.statSync(p).size; bytes += s; if (s > 25 * 2 ** 20) bad(p + ' is over the 25 MiB Cloudflare limit'); } } })('site');
if (files > 20000) bad('over 20,000 files, the free Cloudflare limit');
console.log(problems.length ? problems.join('\n') : `All good: ${exercises.length} exercises, ${workouts.length} workouts, ${files} files, ${Math.round(bytes / 2 ** 20)} MB`); process.exit(problems.length ? 1 : 0);
