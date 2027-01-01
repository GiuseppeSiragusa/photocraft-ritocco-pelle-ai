// Assistente sempre pronto (Windows): aspetta PhotoCraft, comunque venga aperto, e gli collega i plug-in installati. Lo attiva sempre.mjs.
// Usa solo 127.0.0.1 e la porta e la chiave che PhotoCraft pubblica nella sua cartella delle preferenze. I file di scambio si cancellano quando PhotoCraft si chiude.
import { createServer } from 'node:net'; import { createHash } from 'node:crypto'; import { readFileSync, existsSync, readdirSync, rmSync, appendFileSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const qui = import.meta.dirname, base = path.dirname(qui), casa = process.env.FILTRI_COLLEGAMENTO || path.join(path.dirname(base), 'collegamento'), scambio = path.join(casa, 'scambio'), LOG = path.join(casa, 'assistente.log');
export const canale = cartella => '\\\\.\\pipe\\filtri-photocraft-' + createHash('sha256').update(path.resolve(cartella).toLowerCase()).digest('hex').slice(0, 16);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { collega } = await import('./collega.mjs'), { avviso: mostra } = await import('./sistema.mjs');
  const dorme = ms => new Promise(r => setTimeout(r, ms)), log = t => { try { appendFileSync(LOG, `${new Date().toLocaleString('it-IT')}  ${t}\n`); } catch {} console.log(t); }, avviso = t => { log(t); if (!process.env.FILTRI_COLLEGAMENTO) mostra(t); };
  const svuota = () => { try { for (const n of readdirSync(scambio)) rmSync(path.join(scambio, n), { recursive: true, force: true }); } catch {} };
  let attivi = []; const ferma = () => { for (const a of attivi) try { a.fine?.(); } catch {} attivi = []; }; process.on('exit', () => { ferma(); svuota(); });
  // Una copia sola: il canale fa da segnaposto e riceve la richiesta di chiudersi durante gli aggiornamenti.
  await new Promise(ok => { const s = createServer(c => { c.on('error', () => {}); c.on('data', x => { if (String(x).startsWith('esci')) process.exit(0); }); }); s.on('error', () => process.exit(0)); s.listen(canale(casa), ok); });
  writeFileSync(LOG, ''); svuota(); const { preferenze } = JSON.parse(readFileSync(path.join(casa, 'collegamento.json'), 'utf8')), moduli = [];
  // Il file resta anche dopo un arresto anomalo: vale solo se quel processo esiste ancora.
  const aggancia = async () => { try { const c = JSON.parse(readFileSync(path.join(preferenze, 'agent-connection.json'), 'utf8')); process.kill(c.pid, 0); return await collega(c.port, c.tokenFile); } catch { return null; } };
  for (const d of readdirSync(path.dirname(base), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(path.dirname(base), d.name))) { const f = path.join(d, 'modulo.mjs'); if (d === base || existsSync(path.join(d, 'installazione.json'))) if (existsSync(f)) try { moduli.push(await import(pathToFileURL(f))); } catch (e) { log(`Modulo non caricato, ${d}: ${e.message}`); } }
  log('In attesa di PhotoCraft');
  let pc = null, sessione = null, perso = 0, pronti = false;
  for (;;) {
    if (!pc?.vivo()) {
      pc = await aggancia();
      if (!pc) { perso ||= Date.now(); if (sessione && Date.now() - perso > 4000) { sessione.chiusa = true; sessione = null; ferma(); svuota(); log('PhotoCraft chiuso, in attesa'); } await dorme(sessione ? 700 : 1500); continue; }
      perso = 0; if (!sessione) { const s = sessione = { chiusa: false }; pronti = false; const chiama = async (...a) => { if (s.chiusa || !pc) throw new Error('collegamento chiuso'); return pc.chiama(...a); }; attivi = moduli.map(m => m.creaModulo({ pc: { chiama, cmd: (command, params = {}) => chiama('engine.execute', { command, params }), vivo: () => !!pc?.vivo(), finito: () => s.chiusa }, scambio, log, avviso })); log('Collegato a PhotoCraft'); }
    }
    for (const a of attivi) { // un modulo che sbaglia non ferma gli altri
      try { if (!a.pronto) { if (await a.avvia() === false) continue; a.pronto = true; } await a.giro(); a.ultimo = ''; }
      catch (e) { if (!pc?.vivo()) break; if (/modal dialog/i.test(e.message)) continue; if (e.message !== a.ultimo) { a.ultimo = e.message; log(`${a.nome}, in attesa: ${e.message.slice(0, 300)}`); } }
    }
    if (!pronti && attivi.length && attivi.every(a => a.pronto)) { pronti = true; log('Pronto; moduli: ' + attivi.map(a => a.nome).join(', ')); }
    await dorme(attivi.some(a => a.attento?.()) ? 100 : 350);
  }
}
