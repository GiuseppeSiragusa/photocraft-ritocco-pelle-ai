// Assembla filtro.wat in ritocco-pelle-ai.wasm senza dipendenze (sottoinsieme "folded" di WAT).
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const enc = new TextEncoder();
const manifest = JSON.stringify(JSON.parse(readFileSync(new URL('manifest.json', here), 'utf8')));

// ---- dati ----
const data = []; const sub = {};
const put = s => { const at = 1024 + data.length; data.push(...enc.encode(s)); return [at, data.length + 1024 - at]; };
const [mp, ml] = put(manifest);
sub.MANIFEST = String((BigInt(ml) << 32n) | BigInt(mp));
for (const k of [...Object.entries(JSON.parse(manifest).params).filter(([, v]) => v.type === 'number').map(([k]) => k), 'x', 'y', 'canvasWidth', 'canvasHeight']) [sub['K_' + k], sub['L_' + k]] = put(`"${k}":`);
// Stili standard: per ogni cursore il valore iniziale e quello di ogni stile, poi minimo e massimo (127 = nessuno), un byte con segno ciascuno.
const stili = JSON.parse(readFileSync(new URL('stili.json', here), 'utf8')), nomi = JSON.parse(manifest).params.consiglio.options.slice(1);
for (const [k, v] of Object.entries(JSON.parse(manifest).params)) if (v.type === 'number') { sub['R_' + k] = 1024 + data.length; for (const n of [v.default, ...nomi.map(n => stili[n][k] ?? v.default), Math.max(-100, v.min), v.max > 100 ? 127 : v.max]) { if (n < -128 || n > 127) throw Error('stile ' + k); data.push(n & 255); } }
sub.MINIMO = String(nomi.length + 1); sub.MASSIMO = String(nomi.length + 2);
sub.STILI = nomi.map((n, i) => { const [a, l] = put(`"consiglio":${JSON.stringify(n)}`); return `(if (call $contiene (local.get $p) (local.get $n) (i32.const ${a}) (i32.const ${l})) (then (return (i32.const ${i + 1}))))`; }).join('\n');
const src = readFileSync(new URL('filtro.wat', here), 'utf8').replace(/;;.*$/gm, '')
  .replace(/@(\w+)/g, (_, k) => { if (!(k in sub)) throw Error('segnaposto ' + k); return sub[k]; });

// ---- S-espressioni ----
const tok = src.match(/"[^"]*"|[()]|[^\s()]+/g); let pos = 0;
const parse = () => { const t = tok[pos++]; if (t !== '(') return t; const l = []; while (tok[pos] !== ')') { if (pos >= tok.length) throw Error('parentesi'); l.push(parse()); } pos++; return l; };
const mod = parse(); if (pos !== tok.length) throw Error('testo dopo il modulo');

// ---- codifica ----
const u = n => { const o = []; n = BigInt(n); do { let b = Number(n & 127n); n >>= 7n; if (n) b |= 128; o.push(b); } while (n); return o; };
const s = n => { const o = []; n = BigInt(n); for (;;) { const b = Number(n & 127n); n >>= 7n; if ((n === 0n && !(b & 64)) || (n === -1n && (b & 64))) { o.push(b); return o; } o.push(b | 128); } };
const f32 = x => [...new Uint8Array(new Float32Array([Number(x)]).buffer)];
const vec = a => [...u(a.length), ...a.flat()];
const str = x => { const b = [...enc.encode(x)]; return [...u(b.length), ...b]; };
const T = { i32: 0x7f, i64: 0x7e, f32: 0x7d };
const OP = { 'i32.eqz': 0x45, 'i32.eq': 0x46, 'i32.ne': 0x47, 'i32.lt_s': 0x48, 'i32.gt_s': 0x4a, 'i32.gt_u': 0x4b, 'i32.ge_s': 0x4e,
  'f32.lt': 0x5d, 'f32.gt': 0x5e, 'f32.le': 0x5f, 'f32.ge': 0x60, 'i32.add': 0x6a, 'i32.sub': 0x6b, 'i32.mul': 0x6c, 'i32.and': 0x71, 'i32.or': 0x72, 'i32.xor': 0x73,
  'i32.shl': 0x74, 'i32.shr_u': 0x76, 'f32.add': 0x92, 'f32.sub': 0x93, 'f32.mul': 0x94, 'f32.div': 0x95, 'f32.min': 0x96, 'f32.max': 0x97, 'f32.convert_i32_s': 0xb2 };
const MEM = { 'i32.load8_s': [0x2c, 0], 'i32.load8_u': [0x2d, 0], 'f32.load': [0x2a, 2], 'f32.store': [0x38, 2] };

const globals = mod.filter(x => x[0] === 'global'), funcs = mod.filter(x => x[0] === 'func');
const gi = Object.fromEntries(globals.map((g, i) => [g[1], i]));
const fi = Object.fromEntries(funcs.map((f, i) => [f[1], i]).filter(([n]) => typeof n === 'string'));
const need = (o, k) => { if (!(k in o)) throw Error('nome sconosciuto ' + k); return o[k]; };
const types = [], exportsB = [[...str('memory'), 2, 0]], bodies = [], fsec = [];
funcs.forEach((f, idx) => {
  const params = [], locals = [], names = {}; let res = []; const code = [];
  for (const x of f.slice(1)) {
    if (typeof x === 'string') continue;
    if (x[0] === 'export') exportsB.push([...str(x[1].slice(1, -1)), 0, ...u(idx)]);
    else if (x[0] === 'param') { names[x[1]] = params.length; params.push(T[x[2]]); }
    else if (x[0] === 'local') { names[x[1]] = params.length + locals.length; locals.push(T[x[2]]); }
    else if (x[0] === 'result') res = [T[x[1]]];
    else code.push(x);
  }
  const labels = [];
  const br = l => { const i = labels.lastIndexOf(l); if (i < 0) throw Error('etichetta ' + l); return u(labels.length - 1 - i); };
  const e = x => {
    const [op, ...a] = x, all = l => l.flatMap(e);
    if (op in OP) return [...all(a), OP[op]];
    if (op in MEM) { let off = 0; if (typeof a[0] === 'string') off = Number(a.shift().slice(7)); return [...all(a), MEM[op][0], MEM[op][1], ...u(off)]; }
    switch (op) {
      case 'i32.const': return [0x41, ...s(a[0])];
      case 'i64.const': return [0x42, ...s(a[0])];
      case 'f32.const': return [0x43, ...f32(a[0])];
      case 'local.get': return [0x20, ...u(need(names, a[0]))];
      case 'local.set': return [...e(a[1]), 0x21, ...u(need(names, a[0]))];
      case 'global.get': return [0x23, ...u(need(gi, a[0]))];
      case 'global.set': return [...e(a[1]), 0x24, ...u(need(gi, a[0]))];
      case 'call': return [...all(a.slice(1)), 0x10, ...u(need(fi, a[0]))];
      case 'return': return [...all(a), 0x0f];
      case 'memory.grow': return [...all(a), 0x40, 0];
      case 'br': return [0x0c, ...br(a[0])];
      case 'br_if': return [...e(a[1]), 0x0d, ...br(a[0])];
      case 'block': case 'loop': { labels.push(a[0]); const b = all(a.slice(1)); labels.pop(); return [op === 'block' ? 2 : 3, 0x40, ...b, 0x0b]; }
      case 'if': {
        let bt = 0x40; if (a[0][0] === 'result') bt = T[a.shift()[1]];
        const c = e(a[0]); labels.push(null);
        const t = all(a[1].slice(1)), z = a[2] ? [5, ...all(a[2].slice(1))] : []; labels.pop();
        return [...c, 4, bt, ...t, ...z, 0x0b];
      }
      default: throw Error('istruzione ' + op);
    }
  };
  const key = [0x60, ...vec(params.map(p => [p])), ...vec(res.map(r => [r]))], js = JSON.stringify(key);
  let t = types.findIndex(y => JSON.stringify(y) === js); if (t < 0) t = types.push(key) - 1;
  fsec.push(u(t));
  const b = [...vec(locals.map(l => [1, l])), ...code.flatMap(e), 0x0b];
  bodies.push([...u(b.length), ...b]);
});
const sec = (id, b) => [id, ...u(b.length), ...b];
const out = Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(3, vec(fsec)), ...sec(5, [1, 0, 1]),
  ...sec(6, vec(globals.map(g => g[2][1] === 'i32' ? [T.i32, 1, 0x41, 0, 0x0b] : [T.f32, 1, 0x43, ...f32(0), 0x0b]))), ...sec(7, vec(exportsB)), ...sec(10, vec(bodies)),
  ...sec(11, [1, 0, 0x41, ...s(1024), 0x0b, ...u(data.length), ...data])]);
new WebAssembly.Module(out);
writeFileSync(new URL('ritocco-pelle-ai.wasm', here), out);
console.log(`ritocco-pelle-ai.wasm: ${out.length} byte`);
