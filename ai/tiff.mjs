// TIFF non compresso scritto da PhotoCraft: si leggono i pixel e si riscrivono sul posto, così profilo colore, profondità e trasparenza restano identici.
export function apriTiff(b) {
  const le = b.toString('latin1', 0, 2) === 'II', u16 = o => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = o => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
  if (b.length < 8 || u16(2) !== 42) throw new Error('formato TIFF non previsto');
  const ifd = u32(4), t = {}; for (let i = 0; i < u16(ifd); i++) { const e = ifd + 2 + i * 12, tipo = u16(e + 2), n = u32(e + 4), by = { 3: 2, 4: 4 }[tipo]; if (!by) continue; const da = n * by <= 4 ? e + 8 : u32(e + 8); t[u16(e)] = Array.from({ length: n }, (_, k) => by === 2 ? u16(da + k * 2) : u32(da + k * 4)); }
  const w = t[256][0], h = t[257][0], bit = t[258][0], ch = t[277]?.[0] ?? 1, righe = Math.min(t[278]?.[0] ?? h, h), foto = t[262][0], col = foto === 2 ? 3 : 1, strisce = t[273];
  if ((t[259]?.[0] ?? 1) !== 1 || (t[284]?.[0] ?? 1) !== 1 || (t[339]?.[0] ?? 1) !== 1 || ![1, 2].includes(foto) || ![8, 16].includes(bit) || !strisce || ch < col) throw new Error('foto non gestita: servono RGB o scala di grigio a 8 o 16 bit');
  const by = bit / 8, max = bit === 8 ? 255 : 65535, riga = w * ch * by, inizio = y => strisce[Math.floor(y / righe)] + (y % righe) * riga;
  return { w, h, bit, col,
    /** Una riga come valori 0-1, sempre tre canali. */
    leggi(y, o) { let p = inizio(y); for (let x = 0; x < w; x++, p += ch * by) for (let k = 0; k < 3; k++) { const q = p + (col === 3 ? k * by : 0); o[x * 3 + k] = (by === 1 ? b[q] : u16(q)) / max; } return o; },
    pixel(x, y) { const p = inizio(y) + x * ch * by; return [0, 1, 2].map(k => { const q = p + (col === 3 ? k * by : 0); return (by === 1 ? b[q] : u16(q)) / max; }); },
    scrivi(y, v) { let p = inizio(y); for (let x = 0; x < w; x++, p += ch * by) for (let k = 0; k < col; k++) { const s = col === 3 ? v[x * 3 + k] : (v[x * 3] + v[x * 3 + 1] + v[x * 3 + 2]) / 3, n = Math.round(Math.min(1, Math.max(0, s)) * max), q = p + k * by; if (by === 1) b[q] = n; else if (le) b.writeUInt16LE(n, q); else b.writeUInt16BE(n, q); } },
    byte: b };
}
