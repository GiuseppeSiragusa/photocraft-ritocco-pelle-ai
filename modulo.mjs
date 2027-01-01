// Modulo "Ritocco pelle AI": imposta i cursori e, dopo OK, sostituisce l'anteprima con un livello calcolato dalla rete neurale.
import { spawn } from 'node:child_process'; import { promises as fs, readFileSync } from 'node:fs'; import path from 'node:path';

const qui = import.meta.dirname, dati = n => JSON.parse(readFileSync(path.join(qui, 'plugin', n), 'utf8')), STILI = dati('stili.json'), MANIFEST = dati('manifest.json'), ID = MANIFEST.id, NOME = MANIFEST.name;
const CURSORI = Object.entries(MANIFEST.params).filter(([, p]) => p.type === 'number'), LIVELLO = 'Ritocco pelle AI';
const COMPONENTI = process.env.PELLE_COMPONENTI || qui, dorme = ms => new Promise(r => setTimeout(r, ms));
/** I valori che il plug-in usa davvero: con un profilo, un cursore non toccato prende il valore del profilo. */
export const effettivi = c => Object.fromEntries(CURSORI.map(([k, p]) => { const v = c[k] ?? p.default; return [k, v === p.default ? STILI[c.consiglio]?.[k] ?? v : v]; }));
/** Il contrario: cursori da mostrare perché valgano v. Se il valore coincide con quello iniziale ma il profilo ne ha un altro, lo sposta di uno. */
export const cursori = (stile, v) => Object.fromEntries(CURSORI.map(([k, p]) => [k, v[k] === p.default && (STILI[stile]?.[k] ?? p.default) !== p.default ? v[k] + (v[k] < p.max ? 1 : -1) : v[k] ?? p.default]));

/** Ripete le richieste che PhotoCraft dichiara di non avere eseguito: finestra ridotta a icona o finestra di dialogo aperta. */
export const insiste = (pc, pausa = 700) => { const chiama = async (...a) => { for (;;) try { return await pc.chiama(...a); } catch (e) { if (!/timeout: not run|modal dialog/i.test(e.message)) throw e; await dorme(pausa); } }; return { chiama, cmd: (command, params = {}) => chiama('engine.execute', { command, params }) }; };

export function creaModulo({ pc, scambio, log, avviso }) {
  const file = n => path.join(scambio, n), ispeziona = () => pc.cmd('document.inspect').catch(e => { if (/no document|no open/i.test(e.message)) return null; throw e; });
  const chi = t => `${t.path ?? ''}|${t.name}|${t.width}x${t.height}`;
  let finestra = null, attesa = null, lavoro = null, figlio = null, motore = process.env.AI_MOTORE || '', trovati = null, ultimo = null; // con una finestra aperta PhotoCraft non risponde sul documento: si usa l'ultima lettura

  const esegui = (tipo, valori, avanza) => new Promise(ok => {
    figlio = spawn(process.execPath, [path.join(qui, 'ai', 'lavoro.mjs'), COMPONENTI, tipo, file('pelle-entra.tif'), file('pelle-esce.tif'), file('pelle-memoria.bin'), JSON.stringify(valori)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); let fatto = false, errori = '', lenta = false;
    const limite = tipo === 'cpu' ? null : setTimeout(() => { lenta = true; figlio?.kill(); }, 60000); // motore grafico bloccato o emulato
    figlio.stdout.on('data', x => { for (const l of String(x).split('\n')) { if (l.startsWith('pronta')) clearTimeout(limite); if (l.startsWith('fatto')) fatto = true; const c = /^volti (\d+) (\d+) (\d+)/.exec(l); if (c) trovati = c.slice(1).map(Number); const q = /^avanzamento (\d+)/.exec(l); if (q) avanza(+q[1]); } }); figlio.stderr.on('data', x => { errori = (errori + x).slice(-1500); });
    figlio.on('error', e => { errori += e.message; }); figlio.on('close', codice => { figlio = null; clearTimeout(limite); ok(lenta ? 'scheda video assente o troppo lenta' : fatto && codice === 0 ? null : (errori.match(/Error: .*/)?.[0] ?? errori.trim().slice(-300)) || `motore ${tipo} interrotto (${codice})`); });
  });

  async function calcola({ campi, prima }) {
    return calcolaCon(insiste(pc), campi, prima);
  }
  async function calcolaCon(pc, campi, prima) {
    const ispeziona = () => pc.cmd('document.inspect').catch(e => { if (/no document|no open/i.test(e.message)) return null; throw e; });
    const t = await ispeziona(), v = { ...effettivi(campi), nei: campi.nei === 'togli' ? 'togli' : 'conserva' }, inizio = Date.now(); if (!t || chi(t) !== prima.chi) return;
    if (!/^(rgb|gr[ae]y)/i.test(t.mode) || ![8, 16].includes(t.depth)) { avviso('Il ritocco pelle AI lavora su foto RGB o in scala di grigio a 8 o 16 bit: qui resta la versione rapida.'); return; }
    // La foto senza l'anteprima: si annulla, si copia e si ripristina subito.
    await pc.cmd('history.undo'); try { await pc.chiama('app.save', { path: 'pelle-entra.tif', documentSave: false, tiffCompression: 'none', tiffLayers: false }); } finally { await pc.cmd('history.redo'); }
    const dopo = (await ispeziona()).revision; log(`${t.name}: ritocco AI su ${t.width}x${t.height}, ${JSON.stringify(v)}`);
    let errore, decina = 0; for (const tipo of motore ? [motore] : ['webgpu', 'cpu']) {
      errore = await esegui(tipo, v, q => { if (q >= decina + 10) { decina = q - q % 10; log(`  ${decina}%`); } }); if (!errore) { motore = tipo; break; } log(`Motore ${tipo}: ${errore}`); decina = 0; }
    if (errore) { avviso('Il calcolo AI non è riuscito: resta la versione rapida. ' + errore); return; }
    if (!trovati?.[0]) { avviso('Nessun volto trovato: resta solo la versione rapida, che puoi annullare con Ctrl+Z.'); return; }
    // Si torna alla foto giusta solo quando è quella attiva e nessuna finestra è aperta.
    for (;;) { try { if (!(await pc.chiama('ui.inspect')).dialogs?.length) { const a = await ispeziona(); if (a && chi(a) === prima.chi) break; } } catch {} await dorme(700); } // anche se il collegamento è caduto: si rifà da solo
    const ora = await ispeziona(); if (ora.revision === dopo && ora.history.at(-1) === NOME) await pc.cmd('history.undo'); // se hai già fatto altro, non tocca il tuo lavoro
    const { document: qua } = await pc.cmd('document.activate', { offset: 0 });
    await pc.chiama('app.open', { path: 'pelle-esce.tif' }); const { document: la } = await pc.cmd('document.activate', { offset: 0 });
    try { await pc.cmd('layer.copyToDocument', { document: qua, name: LIVELLO }); } finally { await pc.cmd('file.close', { document: la, save: 'discard' }).catch(() => {}); }
    await pc.cmd('document.activate', { document: qua }); const fine = await ispeziona(), nuovo = fine.layers.find(l => l.name.startsWith(LIVELLO));
    if (nuovo && fine.layers[0].id !== nuovo.id) await pc.cmd('layer.arrange.bringToFront', { layer: nuovo.id });
    if (fine.hasSelection) await pc.cmd('layer.layerMask.revealSelection', { layer: nuovo?.id });
    log(`${t.name}: livello "${LIVELLO}" pronto in ${Math.round((Date.now() - inizio) / 1000)} s (${motore}); volti ${trovati[0]}, difetti ${trovati[1]}, nei ${trovati[2]}`);
  }

  return { nome: 'Ritocco pelle AI', avvia: async () => true, attento: () => !!finestra, // finestra aperta: letture fitte, per non perdere l'ultimo ritocco prima di OK
    fine: () => figlio?.kill(),
    async giro() {
      if (lavoro) return;
      const d = ((await pc.chiama('ui.inspect')).dialogs ?? []).at(-1);
      if (d) {
        if (d.key !== 'plugin.run' || d.fields?.id !== ID) return;
        if (finestra?.id !== d.id) { const t = ultimo; if (!t) return; finestra = { id: d.id, stile: null, chi: chi(t), passi: t.history.length, rev: t.revision, t }; attesa = null; }
        finestra.campi = { ...d.fields }; const stile = d.fields.consiglio, nuovo = finestra.stile === null, toccati = CURSORI.some(([k, p]) => (d.fields[k] ?? p.default) !== p.default);
        if (stile === finestra.stile) return; finestra.stile = stile; if (!(stile in STILI) || (nuovo && toccati)) return;
        const v = cursori(stile, STILI[stile]);
        for (const [field, value] of Object.entries(v)) if (d.fields[field] !== value) await pc.chiama('ui.dialog.set', { dialog: d.id, field, value });
        finestra.campi = { ...finestra.campi, ...v }; log(`Finestra pelle, ${stile}: ${JSON.stringify(v)}`); return;
      }
      if (finestra) { attesa = { campi: finestra.campi, prima: finestra, fino: Date.now() + 120000 }; finestra = null; }
      const t = ultimo = await ispeziona();
      if (!attesa) return;
      if (!t || chi(t) !== attesa.prima.chi || Date.now() > attesa.fino) { attesa = null; return; }
      if (t.revision === attesa.prima.rev) { if (!attesa.visto) attesa.visto = Date.now(); else if (Date.now() - attesa.visto > 3000 && !((await pc.chiama('ui.inspect')).jobs ?? []).length) attesa = null; return; } // annullata, oppure PhotoCraft sta ancora applicando
      if (t.history.at(-1) !== NOME) { attesa = null; return; }
      const a = attesa; attesa = null; lavoro = calcola(a).catch(e => log('Calcolo AI non riuscito: ' + e.message)).finally(() => { lavoro = null; });
    } };
}
