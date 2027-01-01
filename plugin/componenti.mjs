// Scarica i componenti di terzi: motore ONNX Runtime (Microsoft, MIT) modelli ABPN (Alibaba DAMO Academy, Apache 2.0) e YuNet (Shiqi Yu, MIT).
// Versioni e impronte sono fisse: un file diverso da quello provato viene rifiutato.
import { createHash } from 'node:crypto'; import { createWriteStream, createReadStream, existsSync, mkdirSync, rmSync, renameSync, writeFileSync, readFileSync, readdirSync, cpSync, copyFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib'; import { Readable, Transform } from 'node:stream'; import { pipeline } from 'node:stream/promises'; import path from 'node:path';
const V = '1.31.1', NPM = 'https://registry.npmjs.org', HF = 'https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/573a1e1eebc34869a60497186faf2d82b4c3b166/';
const MOTORE = [['onnxruntime-common', 'sha512', 'F+nnYNiQtmNJ95V6R/isBJqiVpdANCrsMEg1OaF+Bkbl3GAtzWLR7Ng17Ld0QtYtYJyotOHPJzOQn1Y6PLZjpg=='], ['onnxruntime-node', 'sha512', 'ijnSghbDHVWaQ2nDPmVccPlCHI8kH1Mx1aJ4a/qzRP16bBcVs4E3EqZQKZCkhWnbqN1tuQWxagimFtDpbPYYQw==']];
const MODELLO = [['pelle.onnx', 'sha256', 'd54321c131051a2fca2132d07943266514ef9921c6591efc11c7cc58cffca6b9'], ['correggi.onnx', 'sha256', '50130b7799e70c777d4300ffdee106c83ad5b1671bbc8104f4c488aaec199086'], ['trova.onnx', 'sha256', '6da71ab69196400b95b0035f7afbf0917c617b4cac77ef884fb716d06c5e66a7'], ['uniforma.onnx', 'sha256', 'd9818430ee40596196cbdae9aa78841402f3e1af40a8acd724eec454e7776897'], ['volti.onnx', 'sha256', '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4']];
export const disponibile = () => ['win32 x64', 'win32 arm64', 'darwin arm64', 'linux x64', 'linux arm64'].includes(`${process.platform} ${process.arch}`);

async function impronta(f, tipo, cod) { const h = createHash(tipo); for await (const x of createReadStream(f)) h.update(x); return h.digest(cod); }
async function scarica(url, a, tipo, attesa, nome) {
  for (let giro = 1; ; giro++) try {
    const r = await fetch(url); if (!r.ok) throw new Error(`risposta ${r.status}`); const tot = +r.headers.get('content-length') || 0; let n = 0, detto = 0;
    await pipeline(Readable.fromWeb(r.body), new Transform({ transform(x, _, ok) { n += x.length; const q = tot > 5e6 ? Math.floor(n / tot * 4) * 25 : 0; if (q > detto) { detto = q; console.log(`  ${nome}: ${q}%`); } ok(null, x); } }), createWriteStream(a));
    if (await impronta(a, tipo, tipo === 'sha512' ? 'base64' : 'hex') !== attesa) throw new Error('il file scaricato non corrisponde a quello previsto');
    return;
  } catch (e) { rmSync(a, { force: true }); if (giro === 3) throw new Error(`${nome}: ${e.message}`); await new Promise(r => setTimeout(r, 2000 * giro)); }
}
/** Estrae da un .tgz di npm solo i file richiesti. */
async function estrai(tgz, dove, tieni) {
  let coda = Buffer.alloc(0), manca = 0, resto = 0, pezzi = null, nome = '';
  for await (const x of createReadStream(tgz).pipe(createGunzip())) {
    coda = coda.length ? Buffer.concat([coda, x]) : x;
    for (;;) {
      if (manca) { const n = Math.min(manca, coda.length); if (pezzi) pezzi.push(coda.subarray(0, n)); coda = coda.subarray(n); manca -= n; if (manca) break; if (pezzi) { const f = path.join(dove, nome); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, Buffer.concat(pezzi)); pezzi = null; } }
      if (resto) { const n = Math.min(resto, coda.length); coda = coda.subarray(n); resto -= n; if (resto) break; }
      if (coda.length < 512) break; const t = coda.subarray(0, 512); coda = coda.subarray(512); if (!t[0]) continue;
      const s = (a, n) => t.toString('utf8', a, a + n).replace(/\0.*$/s, ''), dim = parseInt(s(124, 12), 8) || 0; nome = (s(345, 155) ? s(345, 155) + '/' : '') + s(0, 100); nome = nome.replace(/^[^/]+\//, '');
      const sicuro = nome && !path.isAbsolute(nome) && !nome.split(/[\\/]/).includes('..'); pezzi = '0\0'.includes(String.fromCharCode(t[156])) && sicuro && tieni(nome) ? [] : null; manca = dim; resto = (512 - dim % 512) % 512;
      if (!dim && pezzi) { pezzi = null; }
    }
  }
}
/** Lo stesso motore, già scaricato e verificato da un altro plug-in nella cartella accanto. */
function pronto(dove) { const su = path.dirname(path.resolve(dove)); for (const d of readdirSync(su)) try { const c = JSON.parse(readFileSync(path.join(su, d, 'componenti.json'), 'utf8')), m = path.join(su, d, 'motore'); if (path.join(su, d) !== path.resolve(dove) && c.motore === V && c.sistema === `${process.platform} ${process.arch}` && existsSync(m)) return m; } catch {} return null; }
export async function installaComponenti(dove) {
  const segno = path.join(dove, 'componenti.json'), voluto = JSON.stringify({ motore: V, modello: MODELLO.map(m => m[2]), sistema: `${process.platform} ${process.arch}` });
  const modello = path.join(dove, 'modello'), motore = path.join(dove, 'motore');
  if (existsSync(segno) && readFileSync(segno, 'utf8') === voluto && MODELLO.every(([n]) => existsSync(path.join(modello, n)))) { console.log('Motore AI e modelli: già presenti'); return; }
  const tmp = path.join(dove, 'scarico'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true }); mkdirSync(modello, { recursive: true }); console.log('Preparo motore AI e modelli: fino a 340 MB da scaricare, solo la prima volta...');
  try {
    for (const [n, tipo, h] of MODELLO) { const f = path.join(modello, n); if (existsSync(f) && await impronta(f, tipo, 'hex') === h) continue; if (process.env.PELLE_MODELLI) { copyFileSync(path.join(process.env.PELLE_MODELLI, n), f); if (await impronta(f, tipo, 'hex') !== h) throw new Error(n + ' non corrisponde'); continue; } await scarica(HF + n, path.join(tmp, n), tipo, h, 'modello ' + n.replace('.onnx', '')); copyFileSync(path.join(tmp, n), f); }
    const nuovo = path.join(tmp, 'motore'), vicino = pronto(dove); if (vicino) { console.log('Motore AI: copiato da ' + path.basename(path.dirname(vicino))); cpSync(vicino, nuovo, { recursive: true }); } else for (const [n, tipo, h] of MOTORE) { const f = path.join(tmp, n + '.tgz'); await scarica(`${NPM}/${n}/-/${n}-${V}.tgz`, f, tipo, h, n); await estrai(f, path.join(nuovo, 'node_modules', n), p => !/\.(map|d\.ts)$/.test(p) && (!p.startsWith('bin/') || p.startsWith(`bin/napi-v6/${process.platform}/${process.arch}/`))); }
    rmSync(motore, { recursive: true, force: true }); renameSync(nuovo, motore); writeFileSync(segno, voluto);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] === import.meta.filename) await installaComponenti(path.resolve(process.argv[2]));
