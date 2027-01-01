// Avvia PhotoCraft con gli assistenti installati (cartelle vicine con un file modulo.mjs). Si chiude da solo insieme a PhotoCraft.
// Il collegamento vale solo per questa sessione: 127.0.0.1, porta e chiave casuali, file scambiati in una cartella temporanea.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, rmSync, appendFileSync, readdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { collega } from './collega.mjs';
import { photoCraft, avviso as mostra, FLATPAK } from './sistema.mjs';
const qui = import.meta.dirname, base = path.dirname(qui), LOG = path.join(qui, 'assistente.log');
const dorme = ms => new Promise(r => setTimeout(r, ms)), log = t => { try { appendFileSync(LOG, `${new Date().toLocaleString('it-IT')}  ${t}\n`); } catch {} console.log(t); };
const avviso = t => { log(t); if (!process.env.BN_PROVA) mostra(t); };
writeFileSync(LOG, '');
const pcraft = photoCraft(base); if (!pcraft) { avviso('Non trovo PhotoCraft: installalo da https://getartcraft.com/apps/photocraft e ripeti l\'installazione.'); await dorme(1500); process.exit(1); }

// Con BN_PROVA si carica solo questo progetto, salvo BN_TUTTI.
const vicine = process.env.BN_PROVA && !process.env.BN_TUTTI ? [] : readdirSync(path.dirname(base), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(path.dirname(base), d.name)).filter(d => d !== base && existsSync(path.join(d, 'installazione.json')));
const moduli = []; for (const d of [base, ...vicine]) { const f = path.join(d, 'modulo.mjs'); if (existsSync(f)) try { moduli.push(await import(pathToFileURL(f))); } catch (e) { log(`Modulo non caricato, ${d}: ${e.message}`); } }

const porta = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const provvisoria = pcraft.tipo === 'flatpak' ? path.join(homedir(), '.var/app', FLATPAK, 'cache') : tmpdir(); mkdirSync(provvisoria, { recursive: true });
const tmp = process.env.BN_PROVA || mkdtempSync(path.join(provvisoria, 'bn-photocraft-')), chiave = path.join(tmp, 'chiave'), scambio = mkdtempSync(path.join(tmp, 'scambio-')); // la chiave la crea PhotoCraft, leggibile solo da questo utente
for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => process.exit(0));
let attivi = []; process.on('exit', () => { for (const a of attivi) try { a.fine?.(); } catch {} try { rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch {} });
const app = spawn(pcraft.app[0], [...pcraft.app.slice(1), '--control', String(porta), '--control-token-file', chiave, '--automation-read-root', scambio, '--automation-write-root', scambio, ...process.argv.slice(2)], { stdio: process.env.BN_PROVA ? ['ignore', 'inherit', 'inherit'] : 'ignore' });
let pc, aperto = true; app.on('exit', codice => { if (codice === 2) avviso('PhotoCraft non ha accettato il collegamento con l\'assistente. Aprilo dalla sua icona normale: i filtri funzionano con valori standard.'); aperto = false; pc?.chiudi(); setTimeout(() => process.exit(0), 300); }); app.on('error', e => { avviso('Non riesco ad avviare PhotoCraft: ' + e.message); });

if (process.env.BN_PROVA) { writeFileSync(path.join(tmp, 'porta'), String(porta)); writeFileSync(path.join(tmp, 'pid'), String(app.pid)); }
// I moduli usano sempre questo: se il collegamento cade e si rifà, il lavoro in corso continua.
const chiama = async (...a) => { if (!pc) throw new Error('collegamento chiuso'); return pc.chiama(...a); }, stabile = { chiama, cmd: (command, params = {}) => chiama('engine.execute', { command, params }), vivo: () => !!pc?.vivo() };
let pronti = false, tentativi = 0;
while (aperto) {
  await dorme(!pc ? 700 : attivi.some(a => a.attento?.()) ? 100 : 350);
  try {
    if (!pc?.vivo()) { pc = null; if (!existsSync(chiave)) throw new Error('avvio in corso'); pc = await collega(porta, chiave); if (attivi.length) log('Ricollegato a PhotoCraft'); else { attivi = moduli.map(m => m.creaModulo({ pc: stabile, scambio, log, avviso })); log('Collegato a PhotoCraft'); } }
  } catch (e) { if (aperto && ++tentativi === 90) avviso('Non riesco a collegarmi a PhotoCraft: i cursori non si impostano da soli, i filtri usano valori standard. ' + e.message); continue; }
  for (const a of attivi) { // un modulo che sbaglia non ferma gli altri
    try { if (!a.pronto) { if (await a.avvia() === false) continue; a.pronto = true; } await a.giro(); a.ultimo = ''; tentativi = 0; }
    catch (e) { if (!aperto) break; if (/modal dialog/i.test(e.message)) continue; if (e.message !== a.ultimo) { a.ultimo = e.message; log(`${a.nome}, in attesa: ${e.message.slice(0, 300)}`); } }
  }
  if (!pronti && attivi.every(a => a.pronto)) { pronti = true; log('Pronto; moduli: ' + attivi.map(a => a.nome).join(', ')); }
}
