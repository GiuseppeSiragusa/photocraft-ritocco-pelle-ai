// Processo separato: se il motore grafico si blocca, PhotoCraft e l'assistente restano in piedi.
// node lavoro.mjs <cartella componenti> <webgpu|cpu> <entrata.tif> <uscita.tif> <memoria.bin> <valori JSON>
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { serialize, deserialize } from 'node:v8'; import path from 'node:path';
import { apriTiff } from './tiff.mjs'; import { creaReti, trovaVolti, riquadro, analizza, applica, provaVeloce } from './pelle.mjs';
const [comp, tipo, da, a, mem, v] = process.argv.slice(2), b = readFileSync(da), f = apriTiff(b), { w, h } = f, valori = JSON.parse(v), avanza = q => console.log('avanzamento ' + Math.round(q * 100)), riga = new Float32Array(w * 3);
// Un pezzo della foto, oppure tutta ridotta: una foto intera in virgola mobile occuperebbe troppa memoria.
const ritaglia = q => { const d = new Float32Array(q.w * q.h * 3); for (let y = 0; y < q.h; y++) d.set(f.leggi(q.y + y, riga).subarray(q.x * 3, (q.x + q.w) * 3), y * q.w * 3); return { w: q.w, h: q.h, d }; };
const ridotta = () => { const k = Math.max(1, Math.floor(Math.max(w, h) / 1280)), W = Math.floor(w / k), H = Math.floor(h / k), d = new Float32Array(W * H * 3); for (let y = 0; y < H * k; y++) { f.leggi(y, riga); const Y = Math.floor(y / k) * W; for (let x = 0; x < W * k; x++) for (let c = 0; c < 3; c++) d[(Y + Math.floor(x / k)) * 3 + c] += riga[x * 3 + c] / (k * k); } return { k, w: W, h: H, d }; };
// L'analisi resta in memoria: cambiare i cursori sulla stessa foto non rifà il calcolo.
const segno = createHash('sha256').update(b).digest('hex'); let m = null; if (existsSync(mem)) try { m = deserialize(readFileSync(mem)); } catch {}
if (m?.segno !== segno) {
  const rete = await creaReti(path.join(comp, 'motore'), path.join(comp, 'modello'), tipo); if (tipo !== 'cpu') await provaVeloce(rete); console.log('pronta');
  const r = ridotta(), volti = (await trovaVolti(rete, r)).map(({ x, y, lato }) => ({ x: x * r.k, y: y * r.k, lato: lato * r.k })).filter(t => t.lato >= 60).slice(0, 20); m = { segno, volti: [] };
  for (const t of volti) { const q = riquadro(t, w, h); m.volti.push({ q, s: await analizza(rete, ritaglia(q)) }); avanza(m.volti.length / volti.length * .8); }
  writeFileSync(mem, serialize(m));
} else console.log('pronta');
console.log(`volti ${m.volti.length} ${m.volti.reduce((n, t) => n + t.s.conta.zone - (valori.nei === 'togli' ? 0 : t.s.conta.nei), 0)} ${m.volti.reduce((n, t) => n + t.s.conta.nei, 0)}`);
if (m.volti.length) {
  // Ogni volto parte dall'originale; dove due riquadri si toccano si sommano le correzioni.
  const esiti = m.volti.map(({ q, s }) => { const o = ritaglia(q), e = applica(o, s, valori); for (let i = 0; i < e.d.length; i++) e.d[i] -= o.d[i]; return { q, d: e.d }; });
  esiti.forEach(({ q, d }, n) => { for (let y = 0; y < q.h; y++) { f.leggi(q.y + y, riga); for (let i = 0; i < q.w * 3; i++) riga[q.x * 3 + i] += d[y * q.w * 3 + i]; f.scrivi(q.y + y, riga); } avanza(.8 + .2 * (n + 1) / esiti.length); });
  writeFileSync(a, b);
}
console.log('fatto'); process.exit(0);
