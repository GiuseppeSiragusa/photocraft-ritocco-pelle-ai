// Esegue il plug-in fuori da PhotoCraft, aggiungendo i 10 pixel di margine come fa lui. rgb: Float32Array 0-1.
export async function creaMotore(bytes) {
  const m = await WebAssembly.compile(bytes); let x = (await WebAssembly.instantiate(m)).exports; const mf = x.pc_manifest(), dec = new TextDecoder();
  const manifest = JSON.parse(dec.decode(new Uint8Array(x.memory.buffer, Number(mf & 0xffffffffn), Number(mf >> 32n))));
  return { manifest, async applica(rgb, w, h, valori, ch = 3, tela = [w, h]) {
    x = (await WebAssembly.instantiate(m)).exports; const M = manifest.overlap, W = w + 2 * M, H = h + 2 * M, j = new TextEncoder().encode(JSON.stringify({ ...valori, _image: { x: -M, y: -M, width: W, height: H, overlap: M, canvasWidth: tela[0], canvasHeight: tela[1] } })), pp = x.pc_alloc(j.length), buf = x.pc_alloc(W * H * ch * 4);
    new Uint8Array(x.memory.buffer, pp, j.length).set(j); let f = new Float32Array(x.memory.buffer, buf, W * H * ch); const C = (v, n) => Math.min(n - 1, Math.max(0, v));
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) for (let k = 0; k < ch; k++) f[(Y * W + X) * ch + k] = rgb[(C(Y - M, h) * w + C(X - M, w)) * ch + k];
    const e = x.pc_filter(buf, W * H * ch * 4, W, H, ch, 16 | (ch === 1 ? 1 : 3) << 16, pp, j.length); if (e) throw new Error('Filtro: errore ' + e);
    f = new Float32Array(x.memory.buffer, buf, W * H * ch); const o = new Float32Array(w * h * ch); for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) for (let k = 0; k < ch; k++) o[(y * w + X) * ch + k] = f[((y + M) * W + X + M) * ch + k]; return o;
  } };
}
