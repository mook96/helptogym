// Writes a plan as a PDF: US Letter, Helvetica, one picture per exercise and room to write down weights.
const W = 612, H = 792, M = 44, SITE = 'https://helptogym.com';
const EXTRA = { '\u2013': 0x96, '\u2014': 0x97, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93, '\u201d': 0x94, '\u2022': 0x95, '\u2026': 0x85, '\u20ac': 0x80, '\u2122': 0x99 };
const code = c => EXTRA[c] ?? (c.charCodeAt(0) < 256 && !(c >= '\u0080' && c <= '\u009f') ? c.charCodeAt(0) : -1);
/** Built-in PDF fonts only cover western letters. Anything else has to be printed instead. */
export const canWrite = s => [...s].every(c => code(c) >= 0);
const hex = s => '<' + [...s].map(c => code(c).toString(16).padStart(2, '0')).join('') + '>';
const ruler = document.createElement('canvas').getContext('2d');
const width = (s, size, bold) => { ruler.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, "Liberation Sans", sans-serif`; return ruler.measureText(s).width * size / 100; };
function wrap(s, size, bold, room) {
  const out = ['']; 
  for (let word of s.split(/\s+/)) {
    while (width(word, size, bold) > room && word.length > 1) { let n = word.length; while (n > 1 && width(word.slice(0, n), size, bold) > room) n--; if (out.at(-1)) out.push(''); out[out.length - 1] = word.slice(0, n); out.push(''); word = word.slice(n); }
    const t = out.at(-1) ? out.at(-1) + ' ' + word : word;
    if (width(t, size, bold) <= room) out[out.length - 1] = t; else out.push(word);
  }
  return out;
}
async function picture(id) {
  const img = new Image(); img.src = `/thumbs/${id}.webp`; await img.decode();
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 240); g.drawImage(img, 0, 0, 320, 240);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); return new Uint8Array(await blob.arrayBuffer());
}
/** rows: plan.days with { name, items: [{ id, name, dose, rest, note }] } */
export async function makePdf(title, days) {
  const ids = [...new Set(days.flatMap(d => d.items.map(i => i.id)))], pics = new Map();
  await Promise.all(ids.map(async id => { try { pics.set(id, await picture(id)); } catch { /* the row works without its picture */ } }));
  const pages = []; let ops, links, y;
  const put = (s, x, at, size, bold, grey = 0) => ops.push(`BT /F${bold ? 2 : 1} ${size} Tf ${grey} g ${x.toFixed(1)} ${at.toFixed(1)} Td ${hex(s)} Tj ET`);
  const line = (x1, y1, x2, y2, grey) => ops.push(`${grey} G .6 w ${x1} ${y1.toFixed(1)} m ${x2} ${y2.toFixed(1)} l S`);
  const fresh = () => { ops = []; links = []; pages.push({ ops, links }); y = H - M; };
  fresh();
  for (const l of wrap(title, 20, true, W - 2 * M)) { y -= 20; put(l, M, y, 20, true); y -= 4; }
  for (const d of days) {
    const row = i => { const names = wrap(i.name, 11, true, 200), info = wrap([i.dose, i.rest].join(', '), 10, false, 200), notes = i.note ? wrap(i.note, 9, false, 200) : []; return { ...i, names, info, notes, h: Math.max(52, 14 + names.length * 13 + info.length * 12 + notes.length * 11) }; };
    const rows = d.items.map(row), head = wrap(d.name, 13, true, W - 2 * M);
    const heading = more => { for (const l of head) { y -= 16; put(l, M, y, 13, true); } if (more) put('continued', W - M - width('continued', 9), y, 9, false, .4); y -= 14; put('Weight and reps you did', M + 290, y, 8, false, .4); y -= 6; line(M, y, W - M, y, .6); };
    if (y - 60 - head.length * 16 - (rows[0]?.h || 0) < M + 20) fresh(); else y -= 14;
    heading();
    for (const r of rows) {
      if (y - r.h < M + 16) { fresh(); heading(true); }
      const top = y;
      if (pics.has(r.id)) ops.push(`q 58 0 0 43.5 ${M} ${(top - 4 - 43.5).toFixed(1)} cm /I${ids.indexOf(r.id)} Do Q`);
      let t = top - 14; for (const l of r.names) { put(l, M + 68, t, 11, true); t -= 13; }
      links.push([M, top - r.h, M + 268, top, `${SITE}/exercise/${r.id}`]);
      for (const l of r.info) { put(l, M + 68, t, 10); t -= 12; }
      for (const l of r.notes) { put(l, M + 68, t, 9, false, .35); t -= 11; }
      const n = Math.min(r.sets, 5), w = 44; for (let i = 0; i < n; i++) ops.push(`.7 G .6 w ${M + 290 + i * (w + 3)} ${(top - 38).toFixed(1)} ${w} 26 re S`);
      y -= r.h; line(M, y, W - M, y, .85);
    }
  }
  pages.forEach((p, i) => { ops = p.ops; put('Made with helptogym.com. Tap an exercise to see it in 3D.', M, 26, 8, false, .4); const s = `${i + 1} / ${pages.length}`; put(s, W - M - width(s, 8), 26, 8, false, .4); });
  // Objects: 1 catalog, 2 page tree, 3-4 fonts, 5 info, then pictures, then two per page plus its links
  const enc = new TextEncoder(), out = []; let size = 0; const at = [];
  const raw = b => { const u = typeof b === 'string' ? enc.encode(b) : b; out.push(u); size += u.length; };
  const obj = (n, body, data) => { at[n] = size; raw(`${n} 0 obj\n${body}`); if (data) { raw('\nstream\n'); raw(data); raw('\nendstream'); } raw('\nendobj\n'); };
  const have = ids.map((id, i) => [i, pics.get(id)]).filter(x => x[1]), pic = new Map(have.map(([i], k) => [i, 6 + k])); let n = 6 + have.length; const first = n;
  raw('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(en)>>');
  obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${first + 2 * i} 0 R`).join(' ')}]>>`);
  obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  obj(5, `<</Title${hex(title)}/Producer(HelpToGym)>>`);
  for (const [i, data] of have) obj(pic.get(i), `<</Type/XObject/Subtype/Image/Width 320/Height 240/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>`, data);
  const res = `<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${have.map(([i]) => `/I${i} ${pic.get(i)} 0 R`).join('')}>>>>`;
  pages.forEach((p, i) => {
    const body = enc.encode(p.ops.join('\n'));
    obj(first + 2 * i, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources${res}/Contents ${first + 2 * i + 1} 0 R/Annots[${p.links.map(([a, b, c, d, u]) => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${a} ${b.toFixed(1)} ${c} ${d.toFixed(1)}]/A<</S/URI/URI(${u})>>>>`).join('')}]>>`);
    obj(first + 2 * i + 1, `<</Length ${body.length}>>`, body); n += 2;
  });
  const start = size; raw(`xref\n0 ${n}\n0000000000 65535 f \n${Array.from({ length: n - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(out, { type: 'application/pdf' });
}
