/* Prueba de carga masiva desde repositorios con licencia permitida. No publica nada.
   node tools/ingesta.cjs carpeta_salida "consulta GitHub" cantidad                    */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { parseBoard } = require('../js/kicad.js');
const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'CERN-OHL-P-2.0', 'CERN-OHL-W-2.0', 'CERN-OHL-S-2.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0-1.0']);
const [, , out, query, count] = process.argv, H = { 'User-Agent': 'board-ingest-test' }, MAX = 25e6;
const api = async u => { const r = await fetch('https://api.github.com/' + u, { headers: H }); if (!r.ok) throw new Error('GitHub ' + r.status); return r.json(); };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const list = (await api('search/repositories?sort=stars&per_page=' + Number(count) + '&q=' + encodeURIComponent(query))).items, seen = new Set(), rows = [];
  for (const r of list) {
    const lic = r.license && r.license.spdx_id;
    if (!ALLOWED.has(lic)) { rows.push({ repo: r.full_name, estado: 'licencia no permitida', lic }); continue; }
    let tree; try { tree = await api(`repos/${r.full_name}/git/trees/${encodeURIComponent(r.default_branch)}?recursive=1`); } catch (e) { rows.push({ repo: r.full_name, estado: e.message, lic }); if (/403|429/.test(e.message)) break; continue; }
    const files = tree.tree.filter(f => /\.kicad_pcb$/i.test(f.path) && !/(backup|_autosave|panel|test|template|example)/i.test(f.path) && f.size < MAX);
    if (!files.length) { rows.push({ repo: r.full_name, estado: 'sin placas KiCad', lic }); continue; }
    for (const f of files.slice(0, 3)) {
      const row = { repo: r.full_name, lic, archivo: f.path, commit: tree.sha.slice(0, 10), temas: (r.topics || []).join(',') };
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${r.full_name}/${tree.sha}/${f.path.split('/').map(encodeURIComponent).join('/')}`, { headers: H }).then(x => x.ok ? x : fetch(`https://raw.githubusercontent.com/${r.full_name}/${encodeURIComponent(r.default_branch)}/${f.path.split('/').map(encodeURIComponent).join('/')}`, { headers: H }));
        if (!res.ok) throw new Error('descarga ' + res.status);
        const txt = await res.text(), h = crypto.createHash('sha256').update(txt).digest('hex');
        if (seen.has(h)) { row.estado = 'duplicada'; rows.push(row); continue; } seen.add(h);
        const t = Date.now(), b = parseBoard(txt), p = b.parts.filter(x => x.pads.length);
        Object.assign(row, { estado: 'leída', ms: Date.now() - t, partes: p.length, redes: b.nets.length - 1, conValor: p.filter(x => x.val && x.val !== '~').length, conMPN: p.filter(x => x.mpn).length });
        row.util = p.length >= 10 && b.nets.length > 5 && b.tracks.length > 20;
      } catch (e) { row.estado = 'error: ' + e.message.slice(0, 80); }
      rows.push(row);
    }
  }
  fs.writeFileSync(path.join(out, 'reporte.json'), JSON.stringify(rows, null, 1));
  const ok = rows.filter(r => r.estado === 'leída');
  console.log({ repos: list.length, archivos: rows.filter(r => r.archivo).length, leidas: ok.length, utiles: ok.filter(r => r.util).length, conAlgunMPN: ok.filter(r => r.conMPN).length, ms: ok.reduce((a, r) => a + r.ms, 0) });
  rows.forEach(r => console.log([r.repo, r.lic, r.estado, r.archivo || '', r.partes ?? '', r.redes ?? '', r.conMPN ?? '', r.util ?? ''].join(' | ')));
})().catch(e => { console.error(e.message); process.exit(1); });
