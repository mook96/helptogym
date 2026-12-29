// Turns data/ into what the site loads, and writes one page per exercise and workout so links and search engines get real titles.
import fs from 'node:fs'; import howto from '../data/howto.mjs'; import fixes from '../data/fixes.mjs'; import workouts from '../data/workouts.mjs';
import specific from '../data/specific.mjs'; import about from '../site/about.js';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), SITE = 'https://helptogym.com';
const catalog = read('data/catalog.json'), mk = new Map(read('data/movekit.json').map(e => [e.slug, e]));
const fail = m => { console.error('Build stopped: ' + m); process.exit(1); };

// Shared plan links store these numbers, so a number is never changed or reused. New exercises are added at the end.
const ids = fs.existsSync('data/ids.json') ? read('data/ids.json') : [];
for (const e of catalog) if (!ids.includes(e.id)) ids.push(e.id);
fs.writeFileSync('data/ids.json', JSON.stringify(ids, null, 0).replace(/,/g, ',\n') + '\n');

const NAMES = { 'power-clean-no-overhead-press': 'Power Clean', 'sled-push-pull': 'Sled Push', 'pendulum-squat-v-squat': 'Pendulum Squat', 'abdominals-stretch-variation-one': 'Cobra Stretch', 'abdominals-stretch-variation-two': 'Kneeling Back Bend', 'abdominals-stretch-variation-three': 'Sphinx Stretch', 'abdominals-stretch-variation-four': 'Lying Full-Body Stretch' };
// The 21 exercises MoveKit does not list
const EXTRA = { 'alternating-barbell-forward-lunges': 'Barbell', 'walking-lunge': 'Bodyweight', 'step-up-with-knee-drive': 'Bodyweight', 'single-leg-barbell-squat-low-box': 'Barbell', 'calf-press': 'Machine', 'single-leg-dumbbell-romanian-deadlift-deficit': 'Dumbbell', 'single-leg-slider-leg-curl': 'Slider', 'b-stance-back-extension': 'Machine', 'machine-seated-calf-raise': 'Machine', 'parallel-bar-dips': 'Dip Bars', 'machine-plate-loaded-front-military-press': 'Machine', 'ez-bar-curl': 'Barbell', 'dumbbell-incline-row-elbows-in': 'Dumbbell', 'cable-rope-face-pulls': 'Cable Machine', 'front-plank-on-elbows': 'Bodyweight', 'standing-high-to-low-cable-chop': 'Cable Machine', 'power-clean-no-overhead-press': 'Barbell', 'indoor-cycling-spin-bike': 'Machine', 'upright-stationary-bike': 'Machine', 'steady-state-rowing-machine': 'Machine', 'sled-push-pull': 'Sled' };
const SINGLE = /curl$|calf|face-pull/;
const kit = id => {
  if (/^suspension-/.test(id)) return 'Suspension straps';
  const all = EXTRA[id] ? [EXTRA[id]] : mk.get(id)?.equipment || fail('no equipment for ' + id);
  const best = ['Barbell', 'Dumbbell', 'Kettlebell', 'Cable Machine', 'Machine', 'Sled', 'Landmine', 'Band', 'Medicine Ball'].find(x => all.includes(x)) || all.find(x => x !== 'Bench') || 'Bodyweight';
  return { 'Cable Machine': 'Cable', Landmine: 'Barbell', 'Squat Rack': 'Barbell', Box: 'Bodyweight', Wall: 'Bodyweight', Chair: 'Bodyweight', Bench: 'Bodyweight', Pole: 'Bodyweight', 'Pull-up Bar': 'Bodyweight', 'Dip Bars': 'Bodyweight', Towel: 'Bodyweight', Dowel: 'Other', Bicycle: 'Machine' }[best] || (['Barbell', 'Dumbbell', 'Kettlebell', 'Machine', 'Band', 'Bodyweight'].includes(best) ? best : 'Other');
};
const MOB = /^(arm-circles|broomstick|band-shoulder-disl|bodyweight-squat-to-stand|hip-hinge-drill|goblet-squat-prying|prying|romanian-deadlift-hamstring-sweeps|suspension-(chest-stretch|hamstring-stretch|half-kneeling))|jefferson-curl|^hip-circles/;
const COND = /^(burpee|squat-thrusts|devil-press|man-maker|wall-ball|jumping-jack|jump-rope|kettlebell-swing|mountain-climber|bear-crawl|suspension-(burpee|mountain-climber))$|carry|thruster/;
const JUMP = /jump|hop|bound|throw|snap-down|landing|plyometric|sprint|^kettlebell-swing$|push-press|speed/;
const LIFT = /clean|snatch|jerk/;
const HOLD = /plank(?!-lateral)|hold|wall-sit|-hang$|stretch|plate-pinch|isometric|single-leg-balance$/;
const goalsOf = (e, m) => {
  const g = new Set();
  if (e.set === 'r_cardio') { g.add('Conditioning'); if (JUMP.test(e.id)) g.add('Power'); return [...g]; }
  if (/^neck-/.test(e.id)) return ['Hypertrophy'];
  if (e.set === 'q_mobility' || MOB.test(e.id)) return ['Mobility'];
  if (LIFT.test(e.id) && !/grip-deadlift/.test(e.id)) return ['Power', 'Strength'];
  if (JUMP.test(e.id)) g.add('Power');
  if (COND.test(e.id)) g.add('Conditioning');
  if (e.set === 'n_power') { if (/get-up|windmill/.test(e.id)) g.add('Strength'); return [...g]; }
  const iso = m?.mechanic === 'isolation' || /curl|fly|raise|kickback|extension|pushdown|shrug|calf/.test(e.id);
  if (e.set === 'm_core' || HOLD.test(e.id)) { g.add('Strength'); if (!HOLD.test(e.id) && !COND.test(e.id)) g.add('Hypertrophy'); }
  else if (iso) g.add('Hypertrophy');
  else { g.add('Strength'); g.add('Hypertrophy'); }
  return [...g];
};
const PL = /^(barbell-squat|pause-squat|barbell-banded-back-squat|barbell-box-squats|front-squat|barbell-(bench|close-grip|incline-bench|floor)-?.*press|wide-grip-barbell-bench-press|barbell-deadlift|sumo-deadlift|deficit-deadlift|barbell-rack-pull|barbell-romanian-deadlift|good-mornings|barbell-bent-over-row|pendlay-row|barbell-hip-thrust|barbell-overhead-press|jm-press|back-extension|seal-row|machine-leg-press|lying-leg-curl|rkc-plank)$/;
const OLY = /^(barbell-clean.*|power-clean.*|hang-.*(clean|snatch)|push-jerk|split-jerk|barbell-(power-|muscle-)?snatch|snatch-.*|front-squat|barbell-squat|pause-squat|barbell-romanian-deadlift|box-jump|vertical-jump|bodyweight-squat-to-stand|broomstick-pass-throughs|overhead-hold-with-load|knee-to-wall.*|z-press|good-mornings)$/;
const HYR = /^(ski-erg|sled-.*|burpee|broad-jump|rowing-.*|steady-state-rowing-machine|.*farmers?-carry|walking-lunge|(barbell|dumbbell|kettlebell)-walking-lunges?|wall-ball|treadmill-run|running-intervals|tempo-run|long-run|barbell-thruster|dumbbell-thruster|kettlebell-thruster|trap-bar-deadlift|devil-press|kettlebell-swing|dumbbell-bulgarian-split-squat|assault-bike|dumbbell-push-press)$/;
const CAL = /push-?up|pull-ups?$|chin-ups|muscle-up|dips$|l-sit|pistol|dragon-flag|hanging|toes-to-bar|hollow|inverted-row|dead-hang|nordic|bar-support|v-up|^bodyweight-squat$|scapular|cossack-squat$/;
const RUN = /run|running|^hill|high-knees|bounds?$|^single-leg-(standing-calf|hip-thrust|hop|balance)|soleus|tibialis-raise$|step-up|pogo|leg-swings|walking-knee-hugs|lunge-sprint|heel-and-toe|copenhagen|single-legged-romanian|^single-leg-step-down$/;
const sportsOf = id => [[PL, 'Powerlifting'], [OLY, 'Olympic lifting'], [HYR, 'Hyrox'], [CAL, 'Calisthenics'], [RUN, 'Running']].filter(([r]) => r.test(id) && !(r === CAL && /machine|kettlebell-push|dumbbell-close/.test(id)) && !(r === RUN && /crunch|trunk/.test(id))).map(x => x[1]);
const doseOf = (e, g, m) => {
  const hold = HOLD.test(e.id), iso = m?.mechanic === 'isolation' || SINGLE.test(e.id);
  if (e.set === 'r_cardio' && /interval|sprint|climb|bound|high-knees/.test(e.id)) return [6, '30 s', 90];
  if (g === 'Conditioning') return e.set === 'r_cardio' ? [1, /sled/.test(e.id) ? '25 m' : /erg|versa|ropes/.test(e.id) ? '5 min' : '20 min', 0] : /carry|crawl/.test(e.id) ? [4, '40 m', 60] : [4, '15', 60];
  if (g === 'Mobility') return hold ? [2, '30 s', 15] : [2, '8–10', 15];
  if (g === 'Power') return LIFT.test(e.id) ? [5, '2–3', 150] : [4, '3–5', 120];
  if (hold) return [3, '20–40 s', 60];
  if (/carry/.test(e.id)) return [3, '30–40 m', 90];
  if (e.set === 'm_core') return [3, '8–12', 60];
  if (g === 'Strength') return kit(e.id) === 'Barbell' ? [4, '3–6', 180] : [4, '5–8', 120];
  return iso ? [3, '10–15', 60] : [3, '6–12', 90];
};
for (const id of Object.keys(specific)) if (!catalog.some(e => e.id === id)) fail('data/specific.mjs has unknown exercise ' + id);
const steps = [], kin = new Map(); // kin: exercises that share a rule in howto.mjs, so they are variations of one lift
const list = catalog.map(e => {
  const m = mk.get(e.id), i = howto.findIndex(([r, , , , ok]) => r.test(e.id) && (!ok || ok(e.id)));
  if (i < 0) fail('no how-to for ' + e.id);
  for (const x of e.mistakes) if (!fixes[x.label]) fail('no fix for "' + x.label + '"');
  if (!fs.existsSync(`site/thumbs/${e.id}.webp`)) fail(`no picture for ${e.id}, run npm run thumbs`);
  kin.has(i) ? kin.get(i).push(e.id) : kin.set(i, [e.id]); const own = specific[e.id], how = own ? howto.length + Object.keys(specific).indexOf(e.id) : i;
  steps[how] = own || howto[i].slice(1, 4); const goals = goalsOf(e, m); if (!goals.length) fail('no goal for ' + e.id);
  const name = NAMES[e.id] || e.name;
  return { id: e.id, n: ids.indexOf(e.id), name, aka: [...(m?.aliases || []), ...(name !== e.name ? [e.name] : [])].filter(a => a.toLowerCase() !== name.toLowerCase()), muscles: e.muscles.map(x => [x.name, x.share]), mistakes: e.mistakes.map(x => [x.id, x.region, x.label]), how, kit: kit(e.id), level: (m?.difficulty || 'intermediate').replace(/^./, c => c.toUpperCase()), goals, sports: sportsOf(e.id), dose: Object.fromEntries(goals.map(g => [g, doseOf(e, g, m)])) };
});
const by = new Map(list.map(e => [e.id, e]));
// Related lifts for each page: the next four variations (in a ring, so every lift gets linked to), then four others for the same main muscle
const BIG = ['barbell-squat', 'barbell-bench-press', 'barbell-deadlift', 'barbell-overhead-press', 'pull-ups', 'barbell-bent-over-row', 'barbell-romanian-deadlift', 'barbell-hip-thrust'];
for (const g of kin.values()) g.forEach((id, i) => { by.get(id).like = [...g.slice(i + 1), ...g.slice(0, i)].slice(0, 4); });
for (const e of list) {
  const main = e.muscles[0][0], share = x => x.muscles.find(m => m[0] === main)?.[1] || 0;
  e.near = list.filter(x => x !== e && !e.like.includes(x.id) && share(x) >= .5 && x.goals.some(g => e.goals.includes(g))).sort((x, y) => (y.kit !== e.kit) - (x.kit !== e.kit) || share(y) * 10 + BIG.includes(y.id) * 3 - share(x) * 10 - BIG.includes(x.id) * 3).slice(0, 4).map(x => x.id);
}
const ready = workouts.map(w => {
  const score = {};
  for (const d of w.days) for (const [x, sets] of d.items) { if (!by.has(x)) fail(`workout ${w.id} uses unknown exercise ${x}`); for (const [name, share] of by.get(x).muscles) if (share >= .6) score[name] = (score[name] || 0) + sets * share; }
  const top = Math.max(...Object.values(score));
  return { ...w, muscles: Object.entries(score).sort((a, b) => b[1] - a[1]).filter(x => x[1] >= top * .35).map(x => x[0]), days: w.days.map(d => ({ name: d.name, items: d.items.map(([x, s, r, rest, note = '']) => ({ x, s, r, rest, note })) })) };
});
fs.writeFileSync('site/data/exercises.json', JSON.stringify({ exercises: list, steps, fixes }));
fs.writeFileSync('site/data/workouts.json', JSON.stringify(ready));

// Pages
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const swap = (t, re, v) => { if (!re.test(t)) fail('site/index.html lost ' + re); return t.replace(re, v); };
const HOME = /<!--home-->[\s\S]*<!--\/home-->/, base = swap(fs.readFileSync('site/index.html', 'utf8'), HOME, '');
const link = e => `<a href="/exercise/${e.id}">${esc(e.name)}</a>`, links = l => `<ul>${l.map(e => `<li>${link(e)}</li>`).join('')}</ul>`;
const GOAL = { Hypertrophy: 'Muscle size', Power: 'Power and speed' };
const crumbs = (...c) => ({ '@type': 'BreadcrumbList', itemListElement: [['HelpToGym', '/'], ...c].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
/** wide: the page has no 3D stage, so the text goes in the article instead of beside it. */
const page = (url, title, desc, body, { wide, ld } = {}) => {
  let t = base; title = esc(title); desc = esc(desc);
  t = swap(t, /<title>[^<]*/, () => '<title>' + title); t = swap(t, /(<meta name="description" content=")[^"]*/, (_, a) => a + desc);
  t = swap(t, /(property="og:title" content=")[^"]*/, (_, a) => a + title); t = swap(t, /(property="og:description" content=")[^"]*/, (_, a) => a + desc);
  t = swap(t, /(property="og:url" content=")[^"]*/, (_, a) => a + SITE + url); t = swap(t, /(rel="canonical" href=")[^"]*/, (_, a) => a + SITE + url);
  t = swap(t, /<script type="application\/ld\+json">.*<\/script>\n/, () => ld ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld }).replace(/</g, '\\u003c')}</script>\n` : '');
  if (wide) return swap(swap(t, /<section id="finder">/, '<section id="finder" hidden>'), /<article id="page" hidden>/, () => `<article id="page" class="${wide}">` + body);
  return swap(t, /(<div class="pane" id="pane">)(<\/div>)/, (_, a, b) => a + body + b);
};
for (const d of ['exercise', 'workouts']) { fs.rmSync('site/' + d, { recursive: true, force: true }); fs.mkdirSync('site/' + d); }
const urls = ['/', '/workouts', '/build', '/about'];
for (const e of list) {
  const [a, b, c] = steps[e.how], rel = (t, ids) => ids.length ? `<h2>${t}</h2>${links(ids.map(x => by.get(x)))}` : '', u = '/exercise/' + e.id; urls.push(u);
  fs.writeFileSync(`site${u}.html`, page(u, `${e.name}: how to do it properly | HelpToGym`, `See the ${e.name} in 3D from any angle. ${b}`, `<h1>${esc(e.name)}</h1><p class="sub">Works ${esc(e.muscles.map(m => m[0]).join(', '))}</p><p>${esc([e.kit, e.level, ...e.sports].join(' • '))}</p><h2>How to do it</h2><p><b>Set up.</b> ${esc(a)}</p><p><b>Move.</b> ${esc(b)}</p><p><b>Think about.</b> ${esc(c)}</p>${e.mistakes.length ? `<h2>Common mistakes</h2><ul>${e.mistakes.map(x => `<li><b>${esc(x[2])}.</b> ${esc(fixes[x[2]])}</li>`).join('')}</ul>` : ''}<h2>Sets and reps</h2><ul>${Object.entries(e.dose).map(([g, d]) => `<li>${GOAL[g] || g}: ${d[0]} × ${esc(d[1])}</li>`).join('')}</ul>${rel('Variations', e.like)}${rel('Works the same muscle', e.near)}`, { ld: crumbs([e.name, u]) }));
}
for (const w of ready) {
  const u = '/workouts/' + w.id; urls.push(u);
  fs.writeFileSync(`site${u}.html`, page(u, `${w.name} workout | HelpToGym`, w.about, `<h1>${esc(w.name)}</h1><p class="sub">${esc(w.about)}</p>${w.days.map(d => `<h2>${esc(d.name)}</h2><ul>${d.items.map(i => `<li><a href="/exercise/${i.x}">${esc(by.get(i.x).name)}</a> ${i.s} × ${esc(i.r)}</li>`).join('')}</ul>`).join('')}`, { ld: crumbs(['Workouts', '/workouts'], [w.name, u]) }));
}
const wide = {
  workouts: ['wide', `<h1>Workouts</h1><p class="sub">Ready to follow, or a starting point for your own plan.</p>${ready.map(w => `<h2><a href="/workouts/${w.id}">${esc(w.name)}</a></h2><p>${esc([GOAL[w.goal] || w.goal, w.sport, w.level, w.mins + ' min'].join(' • '))}</p><p>${esc(w.about)}</p>`).join('')}`],
  build: ['body', '<h1>Build a workout plan</h1><p>Pick from every exercise on the site, set your sets, reps and rest, then share a link, print the plan or save it as a PDF. Plans are saved in your browser, so there is no account.</p><p>Not sure where to start? <a href="/workouts">Copy a ready-made workout</a> and change it.</p>'],
  about: ['body', about] };
for (const [u, t, d] of [['workouts', 'Workouts by muscle, goal and sport | HelpToGym', 'Ready-made workouts for strength, muscle size, powerlifting, Olympic lifting, Hyrox, running and calisthenics, with every lift shown in 3D.'], ['build', 'Build a workout plan | HelpToGym', 'Pick exercises, set your reps and sets, then share a link, print it or save a PDF. No account needed.'], ['plans', 'My plans | HelpToGym', 'Workout plans saved on this device.'], ['p', 'Shared workout plan | HelpToGym', 'A workout plan someone shared with you, with every lift shown in 3D.'], ['about', 'About HelpToGym', 'Where the 3D exercises come from and how to use them.']])
  fs.writeFileSync(`site/${u}.html`, u === 'plans' || u === 'p' ? page('/' + u, t, d, '').replace('<meta name="description"', '<meta name="robots" content="noindex"><meta name="description"') : page('/' + u, t, d, wide[u][1], { wide: wide[u][0] }));
// The home page lists every lift until the app loads, and for anything that doesn't run scripts
const groups = new Map(); for (const e of list) { const k = e.muscles[0][0]; groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]); }
fs.writeFileSync('site/index.html', swap(fs.readFileSync('site/index.html', 'utf8'), HOME, () => `<!--home--><h1>See every lift done right, then go do it</h1><p class="sub">${list.length} exercises in 3D. Drag the body to turn it, and switch to Mistake to see what to avoid.</p><h2>Start with the big lifts</h2>${links(BIG.map(x => by.get(x)))}${[...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([m, l]) => `<h2>${esc(m)}</h2>${links(l)}`).join('')}<!--/home-->`));
fs.writeFileSync('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync('site/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
const n = (k, v) => list.filter(e => e[k].includes(v)).length;
console.log(`${list.length} exercises, ${ready.length} workouts, ${urls.length} public pages`);
console.log(['Strength', 'Hypertrophy', 'Power', 'Conditioning', 'Mobility'].map(g => `${g} ${n('goals', g)}`).join(', '), '|', ['Powerlifting', 'Olympic lifting', 'Hyrox', 'Calisthenics', 'Running'].map(s => `${s} ${n('sports', s)}`).join(', '));
