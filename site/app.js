import { RESTS, newId, newPlan, pack, restText, store, tidy, unpack } from '/plans.js';
import about from '/about.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const h = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const keep = (k, v) => { try { if (v === undefined) return localStorage[k]; localStorage[k] = v; } catch { /* private mode */ } };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { back: svg('M15 5l-7 7 7 7'), plus: svg('M12 5v14M5 12h14'), up: svg('M6 15l6-6 6 6'), down: svg('M6 9l6 6 6-6'), x: svg('M6 6l12 12M18 6L6 18'), play: svg('M8 5l11 7-11 7z'), pause: svg('M8 5v14M16 5v14') };

const [db, workouts] = await Promise.all(['exercises', 'workouts'].map(async f => { const r = await fetch(`/data/${f}.json`); if (!r.ok) throw new Error(f); return r.json(); })).catch(e => { $('pane').innerHTML = '<h1>The exercises did not load</h1><p class="sub">Check your connection and reload the page.</p>'; $('st-msg').textContent = ''; throw e; });
const all = db.exercises, byId = new Map(all.map(e => [e.id, e])), byNumber = new Map(all.map(e => [e.n, e]));
const plans = store(byId);
const words = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
for (const e of all) { e.key = words(e.name); e.find = ' ' + words([e.name, ...e.aka, e.kit, ...e.muscles.map(m => m[0])].join(' ')); e.solid = e.key.replace(/ /g, ''); }
const GOALS = { Strength: 'Strength', Hypertrophy: 'Muscle size (hypertrophy)', Power: 'Power and speed', Conditioning: 'Conditioning', Mobility: 'Mobility' };
const SPORTS = ['Powerlifting', 'Olympic lifting', 'Hyrox', 'Calisthenics', 'Running'];
const MUSCLES = [...new Set(all.flatMap(e => e.muscles.map(m => m[0])))].sort(), KITS = ['Barbell', 'Dumbbell', 'Kettlebell', 'Machine', 'Cable', 'Bodyweight', 'Band', 'Suspension straps', 'Other'];
const BIG = ['barbell-squat', 'barbell-bench-press', 'barbell-deadlift', 'barbell-overhead-press', 'pull-ups', 'barbell-bent-over-row', 'barbell-romanian-deadlift', 'barbell-hip-thrust'];
const pic = (id, cls = '') => `<img ${cls && `class="${cls}" `}src="/thumbs/${id}.webp" alt="" width="88" height="66" loading="lazy">`;
const options = (first, list, now) => `<option value="">${first}</option>` + list.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${h(v)}"${v === now ? ' selected' : ''}>${h(t)}</option>`; }).join('');
/** Three different pictures, the first lift of each day first. */
const faces = p => [...new Set([...p.days.map(d => d.items[0]), ...p.days.flatMap(d => d.items)].filter(Boolean).map(i => i.x))].slice(0, 3).map(x => pic(x)).join('');
const dose = i => `${i.s} × ${i.r || '–'}`;

/* ---------- 3D stage ---------- */
const stage = { player: null, want: null, ex: null, sex: keep('sex') === 'female' ? 'female' : 'male', muscle: 0, mistake: null, wrong: false, speed: 1, paused: false };
function stageMarks() {
  const s = stage, on = Boolean(s.mistake);
  $('st-name').textContent = on && s.wrong ? s.mistake[2] : s.ex?.name || '';
  $('st-form').hidden = !s.ex?.mistakes.length;
  for (const b of $('st-form').children) b.setAttribute('aria-pressed', String((b.dataset.form === 'bad') === s.wrong));
  document.querySelectorAll('.miss').forEach((b, i) => { const it = on && s.ex.mistakes[i] === s.mistake; b.setAttribute('aria-pressed', String(it && s.wrong)); });
  document.querySelectorAll('[data-muscle]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.muscle) === s.muscle)));
  $('sex').textContent = s.sex === 'male' ? 'Male' : 'Female'; $('speed').textContent = `${s.speed}×`;
  $('play').innerHTML = s.paused ? I.play : I.pause; $('play').setAttribute('aria-label', s.paused ? 'Play' : 'Pause');
}
async function show(id, force) {
  const e = byId.get(id); if (!e || (!force && stage.ex === e)) return stageMarks();
  // Every lift starts by itself, also after the one before was paused
  Object.assign(stage, { ex: e, muscle: 0, mistake: null, wrong: false, paused: false }); stage.player?.play(); stageMarks();
  const mine = stage.want = {}; const slow = setTimeout(() => { if (stage.want === mine) $('st-msg').textContent = 'Loading 3D…'; }, 250);
  try {
    if (!stage.player) {
      const { ExercisePlayer } = await import('/vendor/player.js');
      stage.player ||= new ExercisePlayer($('cv'), { data: '/3d', accent: 0xff6600, onFrame: f => { const p = stage.player; if (p) { $('time').max = p.frames - 1; $('time').value = f; } }, onMuscle: m => pickMuscle(m) });
    }
    if (stage.want !== mine) return;
    const ok = await stage.player.load(id, stage.sex, e.muscles.map(m => m[1]));
    if (!ok || stage.want !== mine) return;
    stage.player.speed = stage.speed; if (stage.muscle) stage.player.select(stage.muscle); if (stage.mistake) form(stage.mistake, stage.wrong);
    $('st-msg').textContent = '';
  } catch (err) {
    if (stage.want !== mine || err?.name === 'AbortError') return;
    console.error(err); stage.ex = null;
    $('st-msg').textContent = stage.player ? 'This lift did not load. Check your connection and pick it again.' : 'Your browser could not start 3D. The written steps still work.';
  } finally { clearTimeout(slow); }
}
function pickMuscle(m) { stage.muscle = m === stage.muscle ? 0 : m; stage.player?.select(stage.muscle); stageMarks(); }
function form(mistake, wrong) { stage.mistake = mistake; stage.wrong = Boolean(mistake) && wrong; stage.player?.compare(mistake && { id: mistake[0], region: mistake[1] }, wrong); stageMarks(); }
$('st-form').onclick = e => { const f = e.target.dataset.form; if (!f) return; if (f === 'bad') form(stage.mistake || stage.ex.mistakes[0], true); else form(stage.wrong ? stage.mistake : null, false); };
$('play').onclick = () => { resume = false; stage.paused = !stage.paused; if (stage.paused) stage.player?.pause(); else stage.player?.play(); stageMarks(); };
let resume = false;
$('time').onchange = () => { if (resume) { resume = stage.paused = false; stage.player?.play(); stageMarks(); } };
$('time').oninput = e => { resume ||= !stage.paused; stage.paused = true; stage.player?.pause(); stage.player?.seek(Number(e.target.value)); stageMarks(); };
$('speed').onclick = () => { stage.speed = { 1: .5, .5: .25, .25: 1 }[stage.speed]; if (stage.player) stage.player.speed = stage.speed; stageMarks(); };
$('sex').onclick = () => { stage.sex = stage.sex === 'male' ? 'female' : 'male'; keep('sex', stage.sex); if (stage.ex) show(stage.ex.id, true); };

/* ---------- lists ---------- */
function filter({ q = '', muscle, goal, sport, kit }) {
  const w = words(q).split(' ').filter(Boolean), solid = w.join(''); // "pullup" finds Pull-Up
  const hit = all.filter(e => (w.every(x => e.find.includes(' ' + x)) || (solid.length > 3 && e.solid.includes(solid))) && (!goal || e.goals.includes(goal)) && (!sport || e.sports.includes(sport)) && (!kit || e.kit === kit) && (!muscle || e.muscles.some(m => m[0] === muscle && m[1] >= .5)));
  const key = w.join(' '), rank = e => (muscle ? e.muscles.find(m => m[0] === muscle)[1] * 10 : 0) + (key ? (e.key === key ? 8 : e.key.startsWith(key) ? 4 : e.key.includes(key) ? 2 : 0) : 0) + (BIG.includes(e.id) ? 3 : 0);
  return hit.map((e, i) => [rank(e), -i, e]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).map(x => x[2]);
}
const card = e => `<div class="card">${pic(e.id)}<div><h2><a href="/exercise/${e.id}">${h(e.name)}</a></h2><div class="meta">${h(e.muscles.slice(0, 2).map(m => m[0]).join(', '))} • ${h(e.kit)}</div></div><button class="add" data-add="${e.id}" aria-label="Add ${h(e.name)} to your plan" title="Add to plan">${I.plus}</button></div>`;
/** Draws a list 40 rows at a time. */
function rows(box, list, draw, n = 40) {
  box.innerHTML = list.slice(0, n).map(draw).join('') + (list.length > n ? `<div class="acts"><button class="btn">Show more</button></div>` : '');
  box.querySelector('.acts .btn')?.addEventListener('click', () => rows(box, list, draw, n + 80));
}

/* ---------- pages ---------- */
const views = {};
const finder = html => { $('pane').innerHTML = html; $('pane').scrollTop = 0; };
let homeState = {};
views.home = q => {
  const f = homeState = Object.fromEntries(['q', 'muscle', 'goal', 'sport', 'kit'].map(k => [k, q.get(k) || ''])); $('q').value = f.q;
  finder(`<h1>See every lift done right, then go do it</h1><p class="sub">${all.length} exercises in 3D. Drag the body to turn it, and switch to Mistake to see what to avoid.</p>
    <div class="chips" id="filters"><select class="chip" name="muscle" aria-label="Muscle">${options('All muscles', MUSCLES, f.muscle)}</select><select class="chip" name="goal" aria-label="Goal">${options('Any goal', Object.entries(GOALS), f.goal)}</select><select class="chip" name="sport" aria-label="Sport">${options('Any sport', SPORTS, f.sport)}</select><select class="chip" name="kit" aria-label="Equipment">${options('Any equipment', KITS, f.kit)}</select></div><div id="hits"></div>`);
  $('filters').onchange = e => { homeState[e.target.name] = e.target.value; homeList(); };
  homeList(); if (!stage.ex) show('barbell-squat'); else stageMarks();
};
function homeList() {
  const f = homeState, on = Object.values(f).some(Boolean), u = new URLSearchParams(Object.entries(f).filter(x => x[1])).toString();
  history.replaceState(history.state, '', u ? '/?' + u : '/');
  if (!on) { $('hits').innerHTML = `<h2 class="group">Start with the big lifts</h2>${BIG.map(id => card(byId.get(id))).join('')}<h2 class="group">All exercises</h2><div id="rest"></div>`; rows($('rest'), all.filter(e => !BIG.includes(e.id)), card); return; }
  const list = filter(f); $('hits').innerHTML = `<p class="sub">${list.length === 1 ? '1 exercise' : list.length + ' exercises'}. <button class="more" id="clear">Clear filters</button></p><div id="rest"></div>`;
  rows($('rest'), list, card); if (!list.length) $('rest').innerHTML = '<p class="empty">Nothing matches. Try a shorter name or fewer filters.</p>';
  $('clear').onclick = () => go('/');
}
let last = '/';
views.exercise = (q, id) => {
  const e = byId.get(id); if (!e) return missing('This exercise does not exist', '/', 'See all exercises');
  title(`${e.name}: how to do it properly`); const [a, b, c] = db.steps[e.how];
  finder(`<a class="back" href="${h(last)}">${I.back}Back</a><h1>${h(e.name)}</h1><p class="sub">${h([e.kit, e.level, ...e.sports].join(' • '))}</p>
    <div class="chips" aria-label="Muscles">${e.muscles.map((m, i) => `<button class="chip" data-muscle="${i + 1}" aria-pressed="false">${h(m[0])}</button>`).join('')}</div>
    <div class="acts"><button class="btn main" data-add="${e.id}">Add to plan</button></div>
    <ol class="steps"><li><i>1</i><div><b>Set up</b>${h(a)}</div></li><li><i>2</i><div><b>Move</b>${h(b)}</div></li><li><i>3</i><div><b>Think about</b>${h(c)}</div></li></ol>
    ${e.mistakes.length ? `<h2 class="sec">Common mistakes</h2>${e.mistakes.map((m, i) => `<button class="miss" data-miss="${i}" aria-pressed="false"><b>${h(m[2])}<em>See it</em></b><small>${h(db.fixes[m[2]])}</small></button>`).join('')}` : ''}
    <h2 class="sec">Sets and reps</h2><table class="doses"><thead><tr><th>Goal</th><th>Sets × reps</th><th>Rest</th></tr></thead>${Object.entries(e.dose).map(([g, d]) => `<tr><td>${h(GOALS[g].replace(/ \(.*/, ''))}</td><td>${d[0]} × ${h(d[1])}</td><td>${d[2] ? restText(d[2]).replace(' rest', '') : '–'}</td></tr>`).join('')}</table><p class="meta">Starting points. Pick a weight that leaves one to three good reps in reserve.</p>
    ${[['Variations', e.like], ['Works the same muscle', e.near]].map(([t, ids]) => ids.length ? `<h2 class="sec">${t}</h2>${ids.map(x => card(byId.get(x))).join('')}` : '').join('')}`);
  $('pane').querySelectorAll('[data-miss]').forEach(x => x.onclick = () => { const m = e.mistakes[x.dataset.miss]; form(m, !(stage.mistake === m && stage.wrong)); });
  show(id);
};
views.workouts = (q, id) => {
  if (id) { const w = workouts.find(x => x.id === id); if (!w) return missing('This workout does not exist', '/workouts', 'See all workouts'); title(`${w.name} workout`); return planView(w, `<a class="back" href="/workouts">${I.back}Workouts</a>`, `${w.goal === 'Hypertrophy' ? 'Muscle size' : w.goal} • ${w.sport} • ${w.level} • about ${w.mins} min${w.days.length > 1 ? ' a day' : ''}`, w.about, '<button class="btn main" data-do="copy">Use this workout</button>'); }
  title('Workouts by muscle, goal and sport'); const f = Object.fromEntries(['muscle', 'goal', 'sport'].map(k => [k, q.get(k) || '']));
  const got = k => [...new Set(workouts.flatMap(w => w[k]))];
  $('page').className = 'wide';
  $('page').innerHTML = `<h1>Workouts</h1><p class="sub">Ready to follow, or a starting point for your own plan.</p><div class="chips" id="filters"><select class="chip" name="muscle" aria-label="Muscle">${options('All muscles', got('muscles').sort(), f.muscle)}</select><select class="chip" name="goal" aria-label="Goal">${options('Any goal', Object.entries(GOALS), f.goal)}</select><select class="chip" name="sport" aria-label="Sport">${options('Any sport', [...SPORTS, 'General fitness'], f.sport)}</select></div><div class="grid" id="hits"></div>`;
  const draw = () => {
    const u = new URLSearchParams(Object.entries(f).filter(x => x[1])).toString(); history.replaceState(history.state, '', '/workouts' + (u ? '?' + u : ''));
    const list = workouts.filter(w => (!f.muscle || w.muscles.includes(f.muscle)) && (!f.goal || w.goal === f.goal) && (!f.sport || w.sport === f.sport));
    $('hits').innerHTML = list.map(w => `<div class="wk"><div class="strip">${faces(w)}</div><div><h2><a href="/workouts/${w.id}">${h(w.name)}</a></h2><p class="dose">${h(w.goal === 'Hypertrophy' ? 'Muscle size' : w.goal)} • ${h(w.sport)}</p><p>${h(w.level)} • ${w.days.length === 1 ? '1 day' : w.days.length + ' days'} • ${w.mins} min</p></div></div>`).join('') || `<div class="empty">No ready-made workout fits all of that. Clear a filter, or <a class="more" href="/build?new=1">build your own</a>.</div>`;
  };
  $('filters').onchange = e => { f[e.target.name] = e.target.value; draw(); }; draw();
};
/** A plan to read and follow: used for ready-made, saved and shared plans. */
function planView(p, back, sub, about, first) {
  finder(`${back}<h1>${h(p.name || 'Untitled plan')}</h1><p class="sub">${h(sub)}</p>${about ? `<p>${h(about)}</p>` : ''}<div class="acts">${first}<button class="btn" data-do="share">Share link</button><button class="btn" data-do="pdf">Save PDF</button><button class="btn" data-do="print">Print</button></div>
    ${p.days.map(d => `<h2 class="group">${h(d.name)}</h2>${d.items.map(i => `<div class="card" data-x="${i.x}">${pic(i.x)}<div><h3><button data-play="${i.x}">${h(byId.get(i.x).name)}</button></h3><div class="dose">${h(dose(i))}</div><div class="meta">${restText(i.rest)}${i.note ? ' • ' + h(i.note) : ''}</div></div><a class="add" href="/exercise/${i.x}" aria-label="How to do ${h(byId.get(i.x).name)}" title="How to do it">${svg('M9 5l7 7-7 7')}</a></div>`).join('') || '<p class="empty">Nothing here yet.</p>'}`).join('')}`);
  const select = x => { $('pane').querySelectorAll('.card').forEach(c => c.classList.toggle('sel', c.dataset.x === x)); show(x); };
  $('pane').onclick = async e => {
    const b = e.target.closest('[data-play],[data-do]'); if (!b) return;
    if (b.dataset.play) return select(b.dataset.play);
    const act = b.dataset.do;
    if (act === 'copy') { const mine = tidy({ ...structuredClone(p), id: newId() }, byId); if (!plans.save(mine)) return full(); keep('plan', mine.id); go('/build?id=' + mine.id); }
    else if (act === 'edit') { keep('plan', p.id); go('/build?id=' + p.id); }
    else if (act === 'delete') { if (confirm(`Delete "${p.name || 'Untitled plan'}" from this device?`)) { plans.remove(p.id); go('/plans'); toast('Plan deleted'); } }
    else output(act, p);
  };
  const x = p.days.flatMap(d => d.items)[0]?.x; if (x) select(x); else if (!stage.ex) show('barbell-squat');
}
views.plans = q => {
  const id = q.get('id');
  if (id) { const p = plans.get(id); if (!p) return missing('This plan is not on this device', '/plans', 'See my plans'); title(p.name || 'Untitled plan'); return planView(p, `<a class="back" href="/plans">${I.back}My plans</a>`, summary(p), '', '<button class="btn main" data-do="edit">Edit</button>') || $('pane').querySelector('.acts').insertAdjacentHTML('beforeend', '<button class="btn" data-do="delete">Delete</button>'); }
  title('My plans'); const list = plans.all(); $('page').className = 'wide';
  $('page').innerHTML = `<h1>My plans</h1><p class="sub">Saved in this browser only. Share a link to open a plan on another device.</p><div class="acts"><a class="btn main" href="/build?new=1">New plan</a>${list.length ? '' : '<a class="btn" href="/workouts">Browse workouts</a>'}</div><div class="grid">${list.map(p => `<div class="wk"><div class="strip">${faces(p)}</div><div><h2><a href="/plans?id=${p.id}">${h(p.name || 'Untitled plan')}</a></h2><p>${h(summary(p))}</p></div></div>`).join('')}</div>${list.length ? '' : '<p class="empty">Plans you build or copy will show up here.</p>'}`;
};
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, summary = p => `${count(p.days.length, 'day')} • ${count(p.days.reduce((n, d) => n + d.items.length, 0), 'exercise')}`;
views.p = async () => {
  title('Shared workout plan'); finder('<p class="empty">Opening the plan…</p>'); const here = turn;
  let p; try { p = await unpack(location.hash.slice(1), byNumber, byId); } catch { p = null; }
  if (here !== turn) return; if (!p) return missing('This plan link is incomplete', '/workouts', 'Browse workouts', 'Ask for the link again. Part of it may have been cut off when it was copied.');
  title(p.name || 'Shared workout plan'); planView(p, '', 'Shared with you • ' + summary(p), '', '<button class="btn main" data-do="copy">Save a copy</button>');
};
views.about = () => {
  title('About'); $('page').className = 'body';
  $('page').innerHTML = about;
};
function missing(t, href, label, more = '') { title(t); layout('finder'); finder(`<h1>${h(t)}</h1>${more && `<p class="sub">${h(more)}</p>`}<div class="acts"><a class="btn main" href="${href}">${h(label)}</a></div>`); if (!stage.ex) show('barbell-squat'); }

/* ---------- builder ---------- */
let plan = null, active = 0; const picker = { q: '', muscle: '' };
const full = () => toast('Your browser has no room left to save plans. Delete one, or allow storage for this site.');
const save = () => { const ok = plans.save(plan); keep('plan', plan.id); const s = $('saved'); if (s) s.textContent = ok ? 'Saved on this device' : 'Not saved. Your browser is blocking storage.'; return ok; };
const item = e => { const [s, r, rest] = Object.values(e.dose)[0]; return { x: e.id, s, r, rest, note: '' }; };
views.build = q => {
  title('Build a workout plan'); const id = q.get('new') ? null : q.get('id') || keep('plan');
  plan = (id && plans.get(id)) || newPlan(); active = Math.min(active, plan.days.length - 1);
  if (q.get('new') || q.get('id') !== plan.id) history.replaceState(history.state, '', plans.get(plan.id) ? '/build?id=' + plan.id : '/build');
  if (q.get('new')) { active = 0; keep('plan', plan.id); }
  $('builder').innerHTML = `<div class="edit"><input class="name" id="pname" maxlength="80" placeholder="Name your plan" aria-label="Plan name" value="${h(plan.name)}"><p class="sub" id="saved" role="status">${plans.get(plan.id) ? 'Saved on this device' : 'Saves by itself as you build.'}</p>
    <div class="acts"><button class="btn main" data-do="share">Save and share link</button><button class="btn" data-do="pdf">Save PDF</button><button class="btn" data-do="print">Print</button><a class="btn" href="/build?new=1">New plan</a></div><div id="days"></div></div>
    <div class="pick" aria-label="Exercises"><div class="acts done" style="margin:0 0 8px"><button class="btn main" id="done">Done</button></div><h2 class="sec" style="margin:0" id="pick-h"></h2><input class="find" id="pq" type="search" placeholder="Find an exercise" aria-label="Find an exercise" value="${h(picker.q)}"><div class="chips"><select class="chip" id="pm" aria-label="Muscle">${options('All muscles', MUSCLES, picker.muscle)}</select></div><div id="phits"></div></div>`;
  $('pname').oninput = e => { plan.name = e.target.value; save(); };
  $('pq').oninput = e => { picker.q = e.target.value; pickList(); }; $('pm').onchange = e => { picker.muscle = e.target.value; pickList(); };
  $('done').onclick = () => { $('builder').classList.remove('picking'); $('days').querySelector('.day.on')?.scrollIntoView({ block: 'center' }); };
  $('builder').classList.remove('picking'); drawDays(); pickList();
};
function pickList() {
  const none = !picker.q && !picker.muscle, list = none ? [...BIG.map(id => byId.get(id)), ...all.filter(e => !BIG.includes(e.id))] : filter(picker);
  rows($('phits'), list, e => `<div class="card">${pic(e.id)}<div><h3><button data-pick="${e.id}" aria-label="Add ${h(e.name)}">${h(e.name)}</button></h3><div class="meta">${h(e.muscles.slice(0, 2).map(m => m[0]).join(', '))} • ${h(e.kit)}</div></div><span class="add" aria-hidden="true">${I.plus}</span></div>`);
  if (!list.length) $('phits').innerHTML = '<p class="empty">Nothing matches. Try a shorter name.</p>';
}
function drawDays() {
  $('pick-h').textContent = `Add to ${plan.days[active].name || 'this day'}`;
  $('days').innerHTML = plan.days.map((d, i) => `<section class="day${i === active ? ' on' : ''}" data-day="${i}"><header><input maxlength="60" value="${h(d.name)}" aria-label="Day name" data-f="day"><button data-act="day-up" aria-label="Move day up"${i ? '' : ' disabled hidden'}>${I.up}</button>${plan.days.length > 1 ? `<button data-act="day-x" aria-label="Remove ${h(d.name)}">${I.x}</button>` : ''}</header>
    ${d.items.map((x, j) => { const e = byId.get(x.x), rests = RESTS.includes(x.rest) ? RESTS : [...RESTS, x.rest].sort((a, b) => a - b); return `<div class="item" data-item="${j}">${pic(x.x, 'th')}<h3><a href="/exercise/${x.x}">${h(e.name)}</a></h3><div class="tools"><button data-act="up" aria-label="Move ${h(e.name)} up"${j ? '' : ' disabled'}>${I.up}</button><button data-act="down" aria-label="Move ${h(e.name)} down"${j < d.items.length - 1 ? '' : ' disabled'}>${I.down}</button><button data-act="x" aria-label="Remove ${h(e.name)}">${I.x}</button></div>
      <div class="fields"><label>Sets<input type="number" min="1" max="20" inputmode="numeric" value="${x.s}" data-f="s"></label><label>Reps or time<input maxlength="24" value="${h(x.r)}" data-f="r"></label><label>Rest<select data-f="rest">${rests.map(r => `<option value="${r}"${r === x.rest ? ' selected' : ''}>${r ? restText(r).replace(' rest', '') : 'None'}</option>`).join('')}</select></label><label>Weight or note<input maxlength="120" value="${h(x.note)}" data-f="note"></label></div></div>`; }).join('') || '<p class="empty">No exercises yet.</p>'}
    <button class="btn addto" data-act="pick">Add exercise</button></section>`).join('') + `<div class="acts"><button class="btn" data-act="day-add">Add a day</button></div>`;
}
const setActive = i => { if (i === active) return; active = i; $('days').querySelectorAll('.day').forEach((d, k) => d.classList.toggle('on', k === i)); $('pick-h').textContent = `Add to ${plan.days[i].name || 'this day'}`; };
$('builder').addEventListener('focusin', e => { const d = e.target.closest('.day'); if (d) setActive(Number(d.dataset.day)); });
$('builder').addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f) return; const d = plan.days[e.target.closest('.day').dataset.day];
  if (f === 'day') { d.name = e.target.value; $('pick-h').textContent = `Add to ${d.name || 'this day'}`; }
  else { const x = d.items[e.target.closest('.item').dataset.item], v = e.target.value; if (f === 's') { const n = Math.round(Number(v)); if (!(n >= 1 && n <= 20)) return; x.s = n; } else if (f === 'rest') x.rest = Number(v); else x[f] = v; }
  save();
});
$('builder').addEventListener('change', e => { if (e.target.dataset.f === 's') e.target.value = plan.days[e.target.closest('.day').dataset.day].items[e.target.closest('.item').dataset.item].s; });
$('builder').addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-pick],[data-do]'); if (!b) return;
  if (b.dataset.do) return output(b.dataset.do, plan);
  if (b.dataset.pick) { if (addTo(plan, active, b.dataset.pick)) { drawDays(); toast(`Added to ${plan.days[active].name || 'this day'}`); } return; }
  const act = b.dataset.act, i = Number(b.closest('.day')?.dataset.day), d = plan.days[i], j = Number(b.closest('.item')?.dataset.item);
  const swap = (a, m, n) => { [a[m], a[n]] = [a[n], a[m]]; };
  if (act === 'pick') { setActive(i); $('builder').classList.add('picking'); $('pq').focus(); return; }
  if (act === 'day-add') { if (plan.days.length >= 14) return toast('A plan can have up to 14 days'); plan.days.push({ name: `Day ${plan.days.length + 1}`, items: [] }); active = plan.days.length - 1; }
  if (act === 'day-up') { swap(plan.days, i, i - 1); active = i - 1; }
  if (act === 'day-x') { if (d.items.length && !confirm(`Remove ${d.name || 'this day'} and its exercises?`)) return; plan.days.splice(i, 1); active = Math.min(active, plan.days.length - 1); }
  if (act === 'up') swap(d.items, j, j - 1); if (act === 'down') swap(d.items, j, j + 1); if (act === 'x') d.items.splice(j, 1);
  save(); drawDays();
  if (act === 'up' || act === 'down') { const row = $('days').querySelector(`[data-day="${i}"] [data-item="${act === 'up' ? j - 1 : j + 1}"]`); (row.querySelector(`[data-act="${act}"]:not(:disabled)`) || row.querySelector('[data-act]:not(:disabled)')).focus(); }
});
function addTo(p, day, id) { const d = p.days[day]; if (d.items.length >= 40) { toast('A day can have up to 40 exercises'); return false; } d.items.push(item(byId.get(id))); if (p === plan) return save() || (full(), true); keep('plan', p.id); return plans.save(p) || (full(), false); }

/* ---------- share, PDF, print ---------- */
async function output(act, p) {
  if (!p.days.some(d => d.items.length)) return toast('Add an exercise first');
  if (act === 'share') return share(p);
  const name = p.name || 'Workout plan', days = p.days.filter(d => d.items.length);
  if (act === 'pdf') try {
    const { canWrite, makePdf } = await import('/pdf.js');
    const list = days.map(d => ({ name: d.name, items: d.items.map(i => ({ id: i.x, name: byId.get(i.x).name, sets: i.s, dose: dose(i), rest: restText(i.rest).toLowerCase(), note: i.note })) }));
    if (canWrite(name + list.map(d => d.name + d.items.map(i => i.dose + i.note).join('')).join(''))) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await makePdf(name, list)); a.download = (words(name).replace(/ /g, '-') || 'workout-plan') + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return toast('PDF saved');
    }
    toast('Choose "Save as PDF" in the print window');
  } catch (e) { console.error(e); return toast('The PDF did not work. Try Print and choose "Save as PDF".'); }
  $('sheet').innerHTML = `<h1>${h(name)}</h1>${days.map(d => `<h2>${h(d.name)}</h2><table><thead><tr><th></th><th>Exercise</th><th>Sets × reps</th><th>Rest</th><th class="log">Weight and reps you did</th></tr></thead><tbody>${d.items.map(i => `<tr><td><img src="/thumbs/${i.x}.webp" alt=""></td><td><b>${h(byId.get(i.x).name)}</b>${i.note ? `<br><small>${h(i.note)}</small>` : ''}</td><td>${h(dose(i))}</td><td>${restText(i.rest).replace(' rest', '')}</td><td class="log"></td></tr>`).join('')}</tbody></table>`).join('')}<footer>Made with helptogym.com, where you can see every lift in 3D.</footer>`;
  await Promise.all([...$('sheet').querySelectorAll('img')].map(i => i.decode().catch(() => {}))); window.print();
}
async function share(p) {
  let url; try { url = `${location.origin}/p#${await pack(p, byId)}`; } catch (e) { console.error(e); return toast('This browser is too old to make a link. Save a PDF instead.'); }
  const d = $('share'); d.innerHTML = `<h2>Share this plan</h2><p>Anyone with the link can see the plan and save a copy. If you change the plan, share a new link.</p><input class="find" id="link" readonly value="${h(url)}" aria-label="Link to this plan"><div class="acts"><button class="btn main" id="copy">Copy link</button>${navigator.share ? '<button class="btn" id="send">Send to…</button>' : ''}<button class="btn" id="shut">Close</button></div>`;
  d.showModal(); $('link').select();
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(url); } catch { $('link').select(); document.execCommand('copy'); } $('copy').textContent = 'Copied'; };
  $('send')?.addEventListener('click', () => navigator.share({ title: p.name || 'Workout plan', url }).catch(() => {})); $('shut').onclick = () => d.close();
}
$('share').onclick = e => { if (e.target === $('share')) $('share').close(); };
let fade; function toast(t, href, label) { const b = $('toast'); b.innerHTML = `<span>${h(t)}</span>${href ? `<a href="${href}">${h(label)}</a>` : ''}`; b.hidden = false; clearTimeout(fade); fade = setTimeout(() => b.hidden = true, 4000); }

/* ---------- moving around ---------- */
let turn = 0;
const title = t => document.title = `${t} | HelpToGym`;
const layout = w => { for (const id of ['finder', 'builder', 'page']) $(id).hidden = id !== w; if (w === 'finder') { stage.paused = false; stage.player?.play(); } else stage.player?.pause(); };
function route() {
  turn++; const [, a = '', b] = location.pathname.replace(/\/$/, '').replace(/\.html$/, '').split('/'), q = new URLSearchParams(location.search), name = a || 'home';
  const paged = name === 'about' || (name === 'workouts' && !b) || (name === 'plans' && !q.get('id'));
  $('pane').onclick = null; layout(name === 'build' ? 'builder' : paged ? 'page' : 'finder');
  if (name === 'home') document.title = 'HelpToGym: see every lift done right in 3D'; else $('q').value = '';
  document.querySelectorAll('[data-nav]').forEach(x => { const on = x.dataset.nav === (name === 'exercise' ? 'home' : name); x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  scrollTo(0, 0); (views[name] || (() => missing('Page not found', '/', 'See all exercises')))(q, b && decodeURIComponent(b));
}
function go(url) { const from = location.pathname + location.search + location.hash; if (!location.pathname.startsWith('/exercise')) last = from; history.pushState(null, '', url); route(); }
addEventListener('popstate', route);
document.addEventListener('click', e => {
  const add = e.target.closest('button[data-add]');
  if (add) { const p = plans.get(keep('plan')) || newPlan(), day = p.days.length - 1; if (addTo(p, day, add.dataset.add)) toast(`Added to ${p.name || 'your plan'}`, '/build?id=' + p.id, 'Open plan'); return; }
  const m = e.target.closest('[data-muscle]'); if (m) return pickMuscle(Number(m.dataset.muscle));
  const a = e.target.closest('a[href]'); if (!a || a.origin !== location.origin || a.target || /\.\w+$/.test(a.pathname) || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); $('toast').hidden = true; go(a.href);
});
$('search').onsubmit = e => { e.preventDefault(); if (location.pathname !== '/') go('/?q=' + encodeURIComponent($('q').value)); $('q').blur(); };
$('q').oninput = () => { if (location.pathname !== '/') { if (matchMedia('(min-width:761px)').matches) { const v = $('q').value; go('/?q=' + encodeURIComponent(v)); $('q').focus(); } return; } homeState.q = $('q').value; homeList(); };
$('theme').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; keep('theme', root.dataset.theme); };
$('menu').onclick = () => { const s = document.body.classList.toggle('slim'); $('menu').setAttribute('aria-expanded', String(!s)); };
route();
