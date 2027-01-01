// Collegamento diretto a PhotoCraft (protocollo --control, solo 127.0.0.1).
import { connect } from 'node:net'; import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'; import { createInterface } from 'node:readline'; import { promises as fs } from 'node:fs';

/** Si collega con la sfida: la chiave non viaggia mai e si controlla che dall'altra parte ci sia davvero PhotoCraft. */
export async function collega(porta, fileChiave) {
  const chiave = (await fs.readFile(fileChiave, 'utf8')).trim(), s = connect(porta, '127.0.0.1'), attesa = new Map(); let n = 0, vivo = true, battito;
  const fine = e => { vivo = false; clearInterval(battito); for (const [, r] of attesa) r({ error: e }); attesa.clear(); };
  s.on('error', e => fine(e.message)); s.on('close', () => fine('collegamento chiuso')); s.setNoDelay(true);
  createInterface({ input: s }).on('line', l => { try { const m = JSON.parse(l); attesa.get(m.id)?.(m); attesa.delete(m.id); } catch {} }).on('error', () => {});
  const chiama = async (method, params = {}) => {
    const r = await new Promise(ok => { if (!vivo) return ok({ error: 'collegamento chiuso' }); attesa.set(++n, ok); s.write(JSON.stringify({ id: n, method, params }) + '\n'); });
    if (!r.ok) throw new Error(typeof r.error === 'string' ? r.error : JSON.stringify(r.error)); return r.result;
  };
  try {
    const mio = randomBytes(32).toString('hex'), { serverNonce, serverProof } = await chiama('auth.challenge', { clientNonce: mio });
    const prova = chi => createHmac('sha256', chiave).update(`photocraft-control-v1 ${chi}\n${mio}\n${serverNonce}`).digest();
    const sua = Buffer.from(String(serverProof), 'hex'), attesaProva = prova('server');
    if (sua.length !== attesaProva.length || !timingSafeEqual(sua, attesaProva)) throw new Error('la porta risponde, ma non è PhotoCraft');
    await chiama('auth', { proof: prova('client').toString('hex') });
  } catch (e) { s.destroy(); throw e; }
  // PhotoCraft chiude i collegamenti fermi da 30 secondi: un segnale ogni 10 lo tiene aperto durante i calcoli lunghi.
  battito = setInterval(() => { if (!attesa.size) chiama('ui.inspect').catch(() => {}); }, 10000); battito.unref();
  return { chiama, cmd: (command, params = {}) => chiama('engine.execute', { command, params }), chiudi: () => s.destroy(), vivo: () => vivo };
}
