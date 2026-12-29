// Renders one picture per exercise into site/thumbs with headless Chrome: npm run thumbs [-- id id ...]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { serve } from './serve.mjs';
const only = process.argv.slice(2), ids = JSON.parse(fs.readFileSync('data/catalog.json', 'utf8')).map(e => e.id).filter(id => !only.length || only.includes(id));
const chrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(fs.existsSync);
const N = Math.min(6, ids.length), port = 5199, kids = [], failed = []; let left = ids.length, next = 0;
const page = `<!doctype html><canvas id=c style="width:320px;height:240px"></canvas><script type=module>
import { ExercisePlayer } from '/vendor/player.js';
const c = document.getElementById('c'), p = new ExercisePlayer(c, { data: '/3d', accent: 0xff6600 }); p.pause();
const hinge = await (await fetch('/_hinge')).json();
const shares = await (await fetch('/_shares')).json();
for (;;) {
  const id = await (await fetch('/_next')).text(); if (!id) break;
  try {
    await p.load(id, 'male', shares[id]);
    // The picture shows the pose furthest from the start. Deadlifts start in the telling pose, so they keep the lower one.
    const s = p.loaded.skin, at = f => (s.pose(f, { good: 1 }), s.points.slice()), low = q => { let y = 0; for (let i = 1; i < q.length; i += 3) y += q[i]; return y; };
    const first = at(0); let k = 0, far = 0, best = first;
    for (let n = 1; n < 16; n++) { const f = Math.floor(n * s.frames / 16), q = at(f); let d = 0; for (let i = 0; i < q.length; i++) d += Math.abs(q[i] - first[i]); if (d > far) { far = d; k = f; best = q; } }
    if (hinge.includes(id) && low(best) > low(first)) k = 0;
    p.seek(k); p.renderer.render(p.scene, p.camera);
    const b = await new Promise(r => c.toBlob(r, 'image/webp', .82)); await fetch('/_save?id=' + id, { method: 'POST', body: b });
  } catch (e) { await fetch('/_fail?id=' + id + '&e=' + encodeURIComponent(e)); }
}</script>`;
const shares = Object.fromEntries(JSON.parse(fs.readFileSync('data/catalog.json', 'utf8')).map(e => [e.id, e.muscles.map(m => m.share)]));
fs.mkdirSync('site/thumbs', { recursive: true });
const server = serve(port, (q, r) => {
  const u = new URL(q.url, 'http://x'), id = u.searchParams.get('id');
  if (u.pathname === '/_page') r.writeHead(200, { 'content-type': 'text/html' }).end(page);
  else if (u.pathname === '/_shares') r.end(JSON.stringify(shares));
  else if (u.pathname === '/_hinge') r.end(JSON.stringify(JSON.parse(fs.readFileSync('data/catalog.json', 'utf8')).filter(e => e.set === 'd_hinge').map(e => e.id)));
  else if (u.pathname === '/_next') r.end(ids[next++] || '');
  else if (u.pathname === '/_save' && id in shares) { const b = []; q.on('data', x => b.push(x)).on('end', () => { fs.writeFileSync(`site/thumbs/${id}.webp`, Buffer.concat(b)); r.end(); done(); }); }
  else if (u.pathname === '/_fail') { failed.push(id + ' ' + u.searchParams.get('e')); r.end(); done(); }
  else return false;
  return true;
});
function done() { if (--left % 100 === 0) console.log(left, 'left'); if (left <= 0) end(); }
function end() { console.log(`made ${ids.length - failed.length - Math.max(0, left)}, failed ${failed.length}`, failed.slice(0, 5)); kids.forEach(k => k.kill()); server.close(); setTimeout(() => process.exit(failed.length || left > 0 ? 1 : 0), 300); }
for (let i = 0; i < N; i++) kids.push(spawn(chrome, ['--headless=new', '--no-first-run', '--force-prefers-reduced-motion', '--force-device-scale-factor=1', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-'))}`, `http://127.0.0.1:${port}/_page`], { stdio: 'ignore' }));
setTimeout(end, 600000).unref();
