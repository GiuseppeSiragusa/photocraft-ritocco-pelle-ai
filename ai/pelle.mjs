// Ritocco della pelle con ABPN: trova i volti, corregge i difetti, uniforma l'incarnato. Tutto alla risoluzione originale.
// Immagini: { w, h, d: Float32Array RGB 0-1 }. Mappe: { w, h, d: Float32Array } a un canale.
import { createRequire } from 'node:module'; import { availableParallelism } from 'node:os'; import path from 'node:path';
export const limita = (v, a, z) => Math.min(z, Math.max(a, v)); const luce = (d, i) => .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
/** Ridimensiona con n canali: media d'area quando si riduce, bilineare quando si ingrandisce. */
export function ridimensiona({ w, h, d }, W, H, n = 3) {
  const asse = (da, a) => { const k = da / a, r = Math.max(1, k), o = []; for (let i = 0; i < a; i++) { const c = (i + .5) * k - .5, p = []; let s = 0; for (let j = Math.ceil(c - r); j <= Math.floor(c + r); j++) { const z = 1 - Math.abs(j - c) / r; if (z > 0) { p.push([limita(j, 0, da - 1), z]); s += z; } } o.push(p.map(([j, z]) => [j, z / s])); } return o; };
  const X = asse(w, W), Y = asse(h, H), t = new Float32Array(W * h * n), o = new Float32Array(W * H * n);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) for (const [j, z] of X[x]) for (let k = 0; k < n; k++) t[(y * W + x) * n + k] += z * d[(y * w + j) * n + k];
  for (let y = 0; y < H; y++) for (const [j, z] of Y[y]) { const a = y * W * n, b = j * W * n; for (let i = 0; i < W * n; i++) o[a + i] += z * t[b + i]; }
  return { w: W, h: H, d: o };
}
/** Sfocatura a tre medie mobili (quasi gaussiana), n canali. */
export function sfoca({ w, h, d }, r, n = 1) {
  r = Math.max(1, Math.round(r)); let a = Float32Array.from(d), b = new Float32Array(d.length); const passa = (s, o, L, M, pl, pm) => { const z = 2 * r + 1; for (let m = 0; m < M; m++) for (let k = 0; k < n; k++) { const q = m * pm + k; let c = 0; for (let i = -r; i <= r; i++) c += s[q + limita(i, 0, L - 1) * pl]; for (let i = 0; i < L; i++) { o[q + i * pl] = c / z; c += s[q + Math.min(L - 1, i + r + 1) * pl] - s[q + Math.max(0, i - r) * pl]; } } };
  for (let i = 0; i < 3; i++) { passa(a, b, w, h, n, w * n); passa(b, a, h, w, w * n, n); } return { w, h, d: a };
}
export async function creaReti(motore, modelli, tipo) {
  const ort = createRequire(path.join(motore, 'qui.js'))('onnxruntime-node'), cpu = { executionProviders: ['cpu'], logSeverityLevel: 3, intraOpNumThreads: Math.max(1, availableParallelism() - 2) }, reti = {};
  return async (nome, ingressi, dove = tipo) => { const s = reti[nome + dove] ??= await ort.InferenceSession.create(path.join(modelli, nome + '.onnx'), dove === 'cpu' ? cpu : { executionProviders: [dove], logSeverityLevel: 3 }); const x = {}; s.inputNames.forEach((k, i) => { x[k] = new ort.Tensor('float32', ...ingressi[i]); }); return s.run(x); };
}
const piani = ({ w, h, d }, f) => { const o = new Float32Array(3 * w * h), N = w * h; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) o[k * N + i] = f(d[i * 3 + k]); return o; };
/** Volti trovati: [{ x, y, lato, voto }] in pixel della foto. */
export async function trovaVolti(rete, img) {
  const L = 640, k = L / Math.max(img.w, img.h), p = ridimensiona(img, Math.max(1, Math.round(img.w * k)), Math.max(1, Math.round(img.h * k))), t = new Float32Array(3 * L * L), N = L * L, c = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) for (let q = 0; q < 3; q++) t[(2 - q) * N + y * L + x] = p.d[(y * p.w + x) * 3 + q] * 255;
  const r = await rete('volti', [[t, [1, 3, L, L]]], 'cpu');
  for (const s of [8, 16, 32]) { const n = L / s, a = r['cls_' + s].data, o = r['obj_' + s].data, b = r['bbox_' + s].data; for (let i = 0; i < n * n; i++) { const voto = Math.sqrt(limita(a[i], 0, 1) * limita(o[i], 0, 1)); if (voto < .6) continue; const w = Math.exp(b[i * 4 + 2]) * s, h = Math.exp(b[i * 4 + 3]) * s; c.push({ x: (i % n + b[i * 4]) * s / k, y: (Math.floor(i / n) + b[i * 4 + 1]) * s / k, w: w / k, h: h / k, lato: Math.max(w, h) / k, voto }); } }
  c.sort((a, b) => b.voto - a.voto); const buoni = []; for (const v of c) if (!buoni.some(u => { const ix = Math.min(u.x + u.w / 2, v.x + v.w / 2) - Math.max(u.x - u.w / 2, v.x - v.w / 2), iy = Math.min(u.y + u.h / 2, v.y + v.h / 2) - Math.max(u.y - u.h / 2, v.y - v.h / 2); return ix > 0 && iy > 0 && ix * iy > .3 * (u.w * u.h + v.w * v.h - ix * iy); })) buoni.push(v);
  return buoni.map(({ x, y, lato, voto }) => ({ x, y, lato, voto }));
}
export const riquadro = ({ x, y, lato }, w, h) => { const m = lato * .75, x0 = Math.max(0, Math.round(x - m)), y0 = Math.max(0, Math.round(y - m)); return { x: x0, y: y0, w: Math.min(w, Math.round(x + m)) - x0, h: Math.min(h, Math.round(y + m)) - y0 }; };
/** Zone separate di una mappa: distingue i nei (scuri, poco rossi) dagli altri difetti. Restituisce la mappa 0-1 dei nei. */
export function trovaNei(img, mappa, soglia = .35) {
  const { w, h, d } = img, visto = new Uint8Array(w * h), nei = new Float32Array(w * h); let n = 0, tot = 0;
  for (let i0 = 0; i0 < w * h; i0++) { if (visto[i0] || mappa.d[i0] < soglia) continue; const z = [i0]; visto[i0] = 1; let a = w, b = 0, c = h, e = 0;
    for (let q = 0; q < z.length; q++) { const i = z[q], x = i % w, y = (i - x) / w; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { const j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !visto[j] && mappa.d[j] >= soglia) { visto[j] = 1; z.push(j); } } }
    tot++; const g = Math.max(3, Math.round(Math.max(b - a, e - c) * .5)), F = [0, 0, 0], D = z.map(i => [luce(d, i * 3), i]).sort((p, q) => p[0] - q[0]).slice(0, Math.max(1, z.length >> 2)), S = [0, 0, 0]; let m = 0;
    for (let y = Math.max(0, c - g); y <= Math.min(h - 1, e + g); y++) for (let x = Math.max(0, a - g); x <= Math.min(w - 1, b + g); x++) { const i = y * w + x; if (mappa.d[i] < .1) { for (let k = 0; k < 3; k++) F[k] += d[i * 3 + k]; m++; } } if (!m) continue;
    for (const [, i] of D) for (let k = 0; k < 3; k++) S[k] += d[i * 3 + k] / D.length; const f = F.map(v => v / m), rapporto = S.map((v, k) => v / Math.max(.01, f[k]));
    if (luce(S, 0) < .62 * luce(f, 0) && rapporto[0] < .72) { n++; for (const i of z) nei[i] = 1; } } // un brufolo resta chiaro nel rosso, un neo scurisce tutti i colori
  return { mappa: { w, h, d: nei }, nei: n, zone: tot };
}
/** Analisi di un volto: cambiare i cursori non richiede di rifarli. */
export async function analizza(rete, roi) {
  const { w, h } = roi, norma = v => v * 2 - 1;
  const k = 800 / Math.max(w, h), p8 = ridimensiona(roi, Math.round(w * k), Math.round(h * k)), pelle = Object.values(await rete('pelle', [[p8.d.map(v => v * 255), [p8.h, p8.w, 3]]], 'cpu'))[0], n = pelle.data.length / (p8.w * p8.h), m8 = new Float32Array(p8.w * p8.h); for (let i = 0; i < m8.length; i++) m8[i] = limita(pelle.data[i * n + n - 1] / 255, 0, 1);
  const p7 = ridimensiona(roi, 768, 768), m7 = { w: 768, h: 768, d: (await rete('trova', [[piani(p7, norma), [1, 3, 768, 768]]])).uscita.data }, { mappa: n7, nei, zone } = trovaNei(p7, m7);
  const difetti = ridimensiona(m7, w, h, 1); for (let i = 0; i < difetti.d.length; i++) difetti.d[i] = limita((difetti.d[i] - .2) / .25, 0, 1);
  // Ricostruzione a tasselli di 512 con 32 pixel di contorno, solo dove c'è un difetto.
  const pulita = Float32Array.from(roi.d), T = 576, B = 32, N = T * T; for (let Y = 0; Y < h; Y += 512) for (let X = 0; X < w; X += 512) {
    const f = new Float32Array(3 * N), m = new Float32Array(N).fill(0); let serve = false; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = limita(Y + y - B, 0, h - 1) * w + limita(X + x - B, 0, w - 1), z = 1 - difetti.d[q], i = y * T + x; if (z < 1) serve = true; m[i] = z; for (let c = 0; c < 3; c++) f[c * N + i] = norma(roi.d[q * 3 + c]) * z; } if (!serve) continue;
    const o = (await rete('correggi', [[f, [1, 3, T, T]], [m, [1, 1, T, T]]])).uscita.data; for (let y = B; y < T - B && Y + y - B < h; y++) for (let x = B; x < T - B && X + x - B < w; x++) { const q = (Y + y - B) * w + X + x - B, i = y * T + x, z = m[i]; if (z < 1) for (let c = 0; c < 3; c++) pulita[q * 3 + c] = limita(z * roi.d[q * 3 + c] + (1 - z) * (o[c * N + i] + 1) / 2, 0, 1); } }
  const p5 = ridimensiona({ w, h, d: pulita }, 512, 512), u = (await rete('uniforma', [[piani(p5, norma), [1, 3, 512, 512]]])).uscita.data, t = new Float32Array(512 * 512 * 3); for (let i = 0; i < 512 * 512; i++) for (let c = 0; c < 3; c++) t[i * 3 + c] = u[c * 512 * 512 + i];
  return { w, h, pulita: Uint16Array.from(pulita, v => Math.round(v * 65535)), pelle: { w: p8.w, h: p8.h, d: m8 }, n7, t, conta: { nei, zone } };
}
const strati = s => ({ ...s, maschera: ridimensiona(sfoca(s.pelle, 3), s.w, s.h, 1).d, nei: ridimensiona(sfoca(s.n7, 2), s.w, s.h, 1).d, tono: ridimensiona({ w: 512, h: 512, d: s.t }, s.w, s.h).d });
/** Applica i cursori (0-100) agli strati. Restituisce il volto ritoccato. v.nei: 'conserva' o 'togli'. */
export function applica(roi, analisi, v) {
  const s = strati(analisi);
  const { w, h } = s, N = w * h, d = new Float32Array(N * 3), U = v.uniforma / 100, D = v.difetti / 100, R = v.rossori / 100, P = 1 - v.pori / 100, bordo = Math.max(2, Math.min(w, h) * .04);
  for (let i = 0; i < N; i++) { const z = D * (v.nei === 'togli' ? 1 : 1 - Math.min(1, s.nei[i] * 1.5)); for (let c = 0; c < 3; c++) { const q = i * 3 + c, x = roi.d[q] + z * (s.pulita[q] / 65535 - roi.d[q]), m = .5 + (s.tono[q] - .5) * U; d[q] = (1 - 2 * m) * x * x + 2 * m * x; } }
  if (R) { // rossori: eccesso di rosso rispetto all'incarnato medio, a bassa frequenza
    const e = new Float32Array(N), val = []; for (let i = 0; i < N; i++) { e[i] = d[i * 3] - d[i * 3 + 1]; if (s.maschera[i] > .8 && i % 7 === 0) val.push(e[i] / Math.max(.05, luce(d, i * 3))); } const med = Float32Array.from(val).sort()[Math.floor(val.length * .5)] ?? 0;
    const L = sfoca({ w, h, d: e }, Math.max(2, w / 180)).d; for (let i = 0; i < N; i++) { const Y = luce(d, i * 3), x = Math.max(0, L[i] - med * Y) * R * .7 * s.maschera[i]; if (x > 0) { d[i * 3] -= x * .45; d[i * 3 + 1] += x * .4; d[i * 3 + 2] += x * .2; } } }
  if (P) { const y = new Float32Array(N); for (let i = 0; i < N; i++) y[i] = luce(d, i * 3); const b = sfoca({ w, h, d: y }, Math.max(1, w / 400)).d; for (let i = 0; i < N; i++) { const f = y[i] - b[i], x = f * P * s.maschera[i] / (1 + (f / .06) ** 2); for (let c = 0; c < 3; c++) d[i * 3 + c] -= x; } } // i contorni forti restano
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, z = Math.min(1, s.maschera[i] * 1.15) * Math.min(1, (x + 1) / bordo, (y + 1) / bordo, (w - x) / bordo, (h - y) / bordo); for (let c = 0; c < 3; c++) { const q = i * 3 + c; d[q] = limita(roi.d[q] + z * (d[q] - roi.d[q]), 0, 1); } }
  return { w, h, d };
}
/** Senza una vera scheda video il motore grafico è emulato e lentissimo: il primo passaggio prepara, il secondo si misura. */
export async function provaVeloce(rete, limite = +(process.env.AI_PROVA_MS ?? 5000)) {
  const x = [[new Float32Array(3 * 512 * 512), [1, 3, 512, 512]]]; await rete('uniforma', x); const T = Date.now(); await rete('uniforma', x); const ms = Date.now() - T; if (ms > limite) throw new Error(`scheda video assente o troppo lenta (${ms} ms)`);
}
